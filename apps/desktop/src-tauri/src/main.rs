#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use keyring::{Entry, Error as KeyringError};
use sqlx::sqlite::SqliteConnectOptions;
use sqlx::{Connection, SqliteConnection};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_sql::{DbInstances, DbPool, Migration, MigrationKind};

const DB_URL: &str = "sqlite:learning-hub.db";
const DB_FILE: &str = "learning-hub.db";
const KEYRING_SERVICE: &str = "com.ulh.learninghub";
const KEYRING_ACCOUNT: &str = "ai-api-key";
const MIGRATION_SQL: &str = include_str!("../../../../server/migrations/001_initial.sql");

fn keyring_entry() -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, KEYRING_ACCOUNT).map_err(|e| format!("无法访问系统凭据：{e}"))
}

#[tauri::command]
fn get_api_key() -> Result<Option<String>, String> {
    match keyring_entry()?.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(KeyringError::NoEntry) => Ok(None),
        Err(e) => Err(format!("读取系统凭据失败：{e}")),
    }
}

#[tauri::command]
fn set_api_key(value: String) -> Result<(), String> {
    if value.is_empty() {
        return delete_api_key();
    }
    keyring_entry()?
        .set_password(&value)
        .map_err(|e| format!("保存系统凭据失败：{e}"))
}

#[tauri::command]
fn delete_api_key() -> Result<(), String> {
    match keyring_entry()?.delete_credential() {
        Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
        Err(e) => Err(format!("删除系统凭据失败：{e}")),
    }
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or_default()
}

fn normalize_for_compare(path: &Path) -> PathBuf {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        std::env::current_dir()
            .unwrap_or_default()
            .join(path)
    };
    match (
        absolute.parent().and_then(|p| fs::canonicalize(p).ok()),
        absolute.file_name(),
    ) {
        (Some(parent), Some(name)) => parent.join(name),
        _ => absolute,
    }
}

fn paths_equal(a: &Path, b: &Path) -> bool {
    normalize_for_compare(a)
        .to_string_lossy()
        .to_lowercase()
        == normalize_for_compare(b)
            .to_string_lossy()
            .to_lowercase()
}

fn app_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join(DB_FILE))
        .map_err(|e| format!("无法定位应用数据目录：{e}"))
}

#[tauri::command]
async fn save_internal_backup(app: AppHandle, content: String) -> Result<String, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("无法定位应用数据目录：{e}"))?
        .join("backups");
    fs::create_dir_all(&dir).map_err(|e| format!("创建备份目录失败：{e}"))?;
    let path = dir.join(format!("before-import-{}.json", now_millis()));
    fs::write(&path, content.as_bytes()).map_err(|e| format!("写入导入前备份失败：{e}"))?;
    Ok(path.to_string_lossy().into_owned())
}

async fn validate_database(path: &Path) -> Result<(), String> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .read_only(true);
    let mut conn = SqliteConnection::connect_with(&options)
        .await
        .map_err(|e| format!("无法打开数据库文件：{e}"))?;
    let result = async {
        let integrity: String = sqlx::query_scalar("PRAGMA integrity_check")
            .fetch_one(&mut conn)
            .await
            .map_err(|e| format!("数据库完整性校验失败：{e}"))?;
        if !integrity.eq_ignore_ascii_case("ok") {
            return Err(format!("数据库完整性校验失败：{integrity}"));
        }
        let tables: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('courses', 'stages', 'lessons', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals', 'activity')",
        )
        .fetch_one(&mut conn)
        .await
        .map_err(|e| format!("无法读取数据库结构：{e}"))?;
        if tables != 11 {
            return Err("不是本应用导出的数据库文件（缺少必要数据表）".into());
        }
        let version: i64 = sqlx::query_scalar(
            "SELECT COALESCE(MAX(version), 0) FROM _sqlx_migrations WHERE success = 1",
        )
        .fetch_one(&mut conn)
        .await
        .map_err(|_| "数据库缺少版本信息，不是桌面版导出的文件".to_string())?;
        if version < 1 {
            return Err("数据库版本过旧或不完整".into());
        }
        Ok(())
    }
    .await;
    let _ = conn.close().await;
    result
}

#[tauri::command]
async fn export_database(
    app: AppHandle,
    dest: String,
    instances: State<'_, DbInstances>,
) -> Result<(), String> {
    let dest = PathBuf::from(dest);
    let file_name = dest
        .file_name()
        .ok_or_else(|| "导出路径无效".to_string())?
        .to_os_string();
    let db_path = app_db_path(&app)?;
    if paths_equal(&dest, &db_path) {
        return Err("不能覆盖当前正在使用的数据库文件".into());
    }
    let parent = dest
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("."));
    if !parent.is_dir() {
        return Err("导出目录不存在".into());
    }
    let parent = fs::canonicalize(&parent).map_err(|e| format!("无法访问导出目录：{e}"))?;
    let dest = parent.join(file_name);

    let pool = {
        let guard = instances.0.read().await;
        match guard.get(DB_URL) {
            Some(DbPool::Sqlite(pool)) => pool.clone(),
            _ => return Err("数据库尚未加载".into()),
        }
    };

    let temp = parent.join(format!(
        ".ulh-export-{}.tmp",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or_default()
    ));
    let temp_string = temp
        .to_str()
        .ok_or_else(|| "导出路径包含无效字符".to_string())?
        .to_string();

    if let Err(e) = sqlx::query("VACUUM INTO ?")
        .bind(&temp_string)
        .execute(&pool)
        .await
    {
        let _ = fs::remove_file(&temp);
        return Err(format!("生成数据库备份失败：{e}"));
    }
    if let Err(e) = validate_database(&temp).await {
        let _ = fs::remove_file(&temp);
        return Err(e);
    }
    if let Err(e) = fs::rename(&temp, &dest) {
        let _ = fs::remove_file(&temp);
        return Err(format!("保存备份文件失败：{e}"));
    }
    Ok(())
}

#[tauri::command]
async fn restore_database(app: AppHandle, src: String) -> Result<(), String> {
    let src = PathBuf::from(src);
    if !src.is_file() {
        return Err("备份文件不存在".into());
    }
    let db_path = app_db_path(&app)?;
    if paths_equal(&src, &db_path) {
        return Err("不能从当前正在使用的数据库文件恢复".into());
    }
    let src = fs::canonicalize(&src).map_err(|e| format!("无法读取备份文件：{e}"))?;
    validate_database(&src).await?;

    let parent = db_path.parent().ok_or_else(|| "无法定位应用数据目录".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("创建应用数据目录失败：{e}"))?;
    let temp = parent.join(format!(
        ".learning-hub-restore-{}.tmp",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or_default()
    ));
    fs::copy(&src, &temp).map_err(|e| {
        let _ = fs::remove_file(&temp);
        format!("复制备份文件失败：{e}")
    })?;

    for suffix in ["-wal", "-shm", "-journal"] {
        let mut os = db_path.as_os_str().to_os_string();
        os.push(suffix);
        let side = PathBuf::from(os);
        if side.exists() {
            if let Err(e) = fs::remove_file(&side) {
                let _ = fs::remove_file(&temp);
                return Err(format!("清理数据库附属文件失败：{e}"));
            }
        }
    }
    if let Err(e) = fs::rename(&temp, &db_path) {
        let _ = fs::remove_file(&temp);
        return Err(format!("恢复数据库失败：{e}"));
    }
    Ok(())
}

fn main() {
    let migrations = vec![Migration {
        version: 1,
        description: "001_initial",
        sql: MIGRATION_SQL,
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_http::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations(DB_URL, migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            get_api_key,
            set_api_key,
            delete_api_key,
            save_internal_backup,
            export_database,
            restore_database
        ])
        .run(tauri::generate_context!())
        .expect("启动 Universal Learning Hub 失败");
}
