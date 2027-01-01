import { uuidv7 } from './uuid'
import type { ExportPayload } from './models'

export interface SyncDatabase {
  all(sql: string, params?: any[]): Record<string, unknown>[]
  get(sql: string, params?: any[]): Record<string, unknown> | undefined
  run(sql: string, params?: any[]): { lastInsertRowid: number }
  exec(sql: string): void
  transaction<T>(fn: () => T): T
}

export const now = () => new Date().toISOString()

export function camelize(o: Record<string, unknown>) {
  const r: Record<string, unknown> = {}
  for (const k in o) r[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = o[k]
  return r
}

export function insertRow(db: SyncDatabase, table: string, values: Record<string, unknown>): number {
  const ts = now()
  const row: Record<string, unknown> = { uid: uuidv7(), created_at: ts, updated_at: ts, rev: 1, ...values }
  const keys = Object.keys(row)
  return Number(
    db.run(
      `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
      keys.map((k) => row[k])
    ).lastInsertRowid
  )
}

export function updateRow(db: SyncDatabase, table: string, id: number | string, values: Record<string, unknown>) {
  const keys = Object.keys(values)
  const sets = [...keys.map((k) => `${k}=?`), 'updated_at=?', 'rev=rev+1'].join(',')
  db.run(`UPDATE ${table} SET ${sets} WHERE id=?`, [...keys.map((k) => values[k]), now(), id])
}

export const TABLES = ['courses', 'stages', 'lessons', 'labs', 'activity', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals']

export const EXPORT_ORDER = ['courses', 'stages', 'lessons', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals', 'activity']

export function countRows(db: SyncDatabase) {
  return Object.fromEntries(TABLES.map((t) => [t, Number(db.get(`SELECT COUNT(*) c FROM ${t}`)?.c ?? 0)]))
}

export function exportJson(db: SyncDatabase): ExportPayload {
  return {
    version: 1,
    exported_at: now(),
    tables: Object.fromEntries(EXPORT_ORDER.map((t) => [t, db.all(`SELECT * FROM ${t} ORDER BY id`)])),
  }
}

export function importJson(db: SyncDatabase, data: any) {
  if (!data || typeof data !== 'object' || data.version !== 1 || !data.tables || typeof data.tables !== 'object') {
    throw new Error('导入数据格式不正确')
  }
  const rowsByTable = new Map<string, Record<string, unknown>[]>()
  for (const table of EXPORT_ORDER) {
    const rows = data.tables[table]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) throw new Error(`导入数据表 ${table} 格式不正确`)
    const columns = new Set(db.all(`PRAGMA table_info(${table})`).map((c) => String(c.name)))
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`导入数据表 ${table} 含非法行`)
      for (const key of Object.keys(row)) {
        if (!columns.has(key)) throw new Error(`导入数据表 ${table} 含未知字段 ${key}`)
      }
    }
    rowsByTable.set(table, rows as Record<string, unknown>[])
  }
  db.transaction(() => {
    for (const table of [...EXPORT_ORDER].reverse()) db.run(`DELETE FROM ${table}`)
    for (const table of EXPORT_ORDER) {
      for (const row of rowsByTable.get(table) || []) {
        const keys = Object.keys(row)
        if (!keys.length) throw new Error(`导入数据表 ${table} 含空行`)
        db.run(
          `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
          keys.map((k) => row[k])
        )
      }
    }
  })
  return countRows(db)
}
