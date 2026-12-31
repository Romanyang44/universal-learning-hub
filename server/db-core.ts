import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { uuidv7 } from './uuid'
import { COURSES, STAGES, LABS, ACTIVITY } from './seed-data'

export type Db = Database.Database

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDir = path.join(root, 'server', 'migrations')
const SEED_TS = '2026-12-31T00:00:00.000Z'

export const now = () => new Date().toISOString()

function hasTable(sqlite: Db, name: string) {
  return !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
}

function configure(sqlite: Db) {
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
}

export function dbPathFor(dataDir: string) {
  return path.join(dataDir, 'learning-hub.db')
}

export function migrate(sqlite: Db) {
  sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)')
  const applied = new Set((sqlite.prepare('SELECT name FROM schema_migrations').all() as { name: string }[]).map((r) => r.name))
  for (const file of fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (applied.has(file)) continue
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
    sqlite.transaction(() => {
      sqlite.exec(sql)
      sqlite.prepare('INSERT INTO schema_migrations(name, applied_at) VALUES (?,?)').run(file, now())
    })()
  }
}

export function openDatabase(dataDir: string) {
  fs.mkdirSync(dataDir, { recursive: true })
  const dbPath = dbPathFor(dataDir)
  let sqlite = new Database(dbPath)
  configure(sqlite)
  let legacyBackup: string | null = null
  if (!hasTable(sqlite, 'schema_migrations') && hasTable(sqlite, 'courses')) {
    // 旧版无版本表的结构：改名保留原文件后按新结构重建，不做旧结构兼容
    sqlite.close()
    legacyBackup = `${dbPath}.legacy-${Date.now()}.bak`
    fs.renameSync(dbPath, legacyBackup)
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(dbPath + suffix)) fs.renameSync(dbPath + suffix, legacyBackup + suffix)
    }
    sqlite = new Database(dbPath)
    configure(sqlite)
  }
  migrate(sqlite)
  return { sqlite, dbPath, legacyBackup }
}

export function insertRow(sqlite: Db, table: string, values: Record<string, unknown>): number {
  const ts = now()
  const row: Record<string, unknown> = { uid: uuidv7(), created_at: ts, updated_at: ts, rev: 1, ...values }
  const keys = Object.keys(row)
  const info = sqlite.prepare(`INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]))
  return Number(info.lastInsertRowid)
}

export function updateRow(sqlite: Db, table: string, id: number | string, values: Record<string, unknown>) {
  const keys = Object.keys(values)
  const sets = [...keys.map((k) => `${k}=?`), 'updated_at=?', 'rev=rev+1'].join(',')
  return sqlite.prepare(`UPDATE ${table} SET ${sets} WHERE id=?`).run(...keys.map((k) => values[k]), now(), id)
}

export function seedIfEmpty(sqlite: Db): boolean {
  const n = (sqlite.prepare('SELECT COUNT(*) c FROM courses').get() as { c: number }).c
  if (n > 0) return false
  const lesson176 = fs.readFileSync(path.join(root, 'server', 'lesson176.md'), 'utf8')
  sqlite.transaction(() => {
    for (const c of COURSES)
      insertRow(sqlite, 'courses', {
        id: c.id,
        title: c.title,
        category: c.category,
        description: c.description,
        goal: c.goal,
        color: c.color,
        icon: c.icon,
        status: c.status,
        created_at: c.createdAt,
        updated_at: c.createdAt,
      })
    STAGES.forEach(([sid, cid, title, first, lessons], si) => {
      insertRow(sqlite, 'stages', { id: sid, course_id: cid, title, sort: si, created_at: SEED_TS, updated_at: SEED_TS })
      lessons.forEach((t, i) => {
        const id = first + i
        const values: Record<string, unknown> = { id, course_id: cid, stage_id: sid, title: t, status: 'todo', sort: i, created_at: SEED_TS, updated_at: SEED_TS }
        if (id === 176) Object.assign(values, { status: 'learning', content_md: lesson176, last_studied_at: '2026-12-31T11:45:36.664Z' })
        insertRow(sqlite, 'lessons', values)
      })
    })
    for (const l of LABS)
      insertRow(sqlite, 'labs', {
        id: l.id,
        course_id: l.courseId,
        title: l.title,
        objective: l.objective,
        environment: l.environment,
        principle: l.principle,
        steps_md: l.stepsMd,
        commands: l.commands,
        expected: l.expected,
        common_errors: l.commonErrors,
        troubleshooting: l.troubleshooting,
        summary: l.summary,
        status: 'todo',
        created_at: SEED_TS,
        updated_at: SEED_TS,
      })
    for (const a of ACTIVITY)
      insertRow(sqlite, 'activity', {
        id: a.id,
        course_id: a.courseId,
        kind: a.kind,
        label: a.label,
        created_at: a.createdAt,
        updated_at: a.createdAt,
      })
  })()
  return true
}

const TABLES = ['courses', 'stages', 'lessons', 'labs', 'activity', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals']

export function countRows(sqlite: Db) {
  return Object.fromEntries(TABLES.map((t) => [t, (sqlite.prepare(`SELECT COUNT(*) c FROM ${t}`).get() as { c: number }).c]))
}

const EXPORT_ORDER = ['courses', 'stages', 'lessons', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals', 'activity']

export function exportJson(sqlite: Db) {
  return {
    version: 1,
    exported_at: now(),
    tables: Object.fromEntries(EXPORT_ORDER.map((t) => [t, sqlite.prepare(`SELECT * FROM ${t} ORDER BY id`).all()])),
  }
}

export function importJson(sqlite: Db, data: any) {
  if (!data || typeof data !== 'object' || data.version !== 1 || !data.tables || typeof data.tables !== 'object') {
    throw new Error('导入数据格式不正确')
  }
  const rowsByTable = new Map<string, Record<string, unknown>[]>()
  for (const table of EXPORT_ORDER) {
    const rows = data.tables[table]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) throw new Error(`导入数据表 ${table} 格式不正确`)
    const columns = new Set((sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name))
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`导入数据表 ${table} 含非法行`)
      for (const key of Object.keys(row)) {
        if (!columns.has(key)) throw new Error(`导入数据表 ${table} 含未知字段 ${key}`)
      }
    }
    rowsByTable.set(table, rows as Record<string, unknown>[])
  }
  sqlite.transaction(() => {
    for (const table of [...EXPORT_ORDER].reverse()) sqlite.prepare(`DELETE FROM ${table}`).run()
    for (const table of EXPORT_ORDER) {
      for (const row of rowsByTable.get(table) || []) {
        const keys = Object.keys(row)
        if (!keys.length) throw new Error(`导入数据表 ${table} 含空行`)
        sqlite.prepare(`INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map((k) => row[k]))
      }
    }
  })()
  return countRows(sqlite)
}

export async function backupTo(sqlite: Db, destPath: string) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  await sqlite.backup(destPath)
  return destPath
}

export function restoreBackup(backupPath: string, dataDir: string) {
  if (!fs.existsSync(backupPath)) throw new Error('备份文件不存在')
  const check = new Database(backupPath, { readonly: true })
  let integrity: unknown
  try {
    integrity = check.pragma('integrity_check', { simple: true })
  } finally {
    check.close()
  }
  if (integrity !== 'ok') throw new Error('备份文件校验失败')
  const dbPath = dbPathFor(dataDir)
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(dbPath + suffix)) fs.rmSync(dbPath + suffix)
  }
  // 仅在数据库连接已关闭时调用
  fs.copyFileSync(backupPath, dbPath)
  return dbPath
}
