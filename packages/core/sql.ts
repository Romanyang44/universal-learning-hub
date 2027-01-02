import { uuidv7 } from './uuid'
import type { ExportPayload } from './models'

export interface SyncDatabase {
  all(sql: string, params?: any[]): Record<string, unknown>[]
  get(sql: string, params?: any[]): Record<string, unknown> | undefined
  run(sql: string, params?: any[]): { lastInsertRowid: number }
  exec(sql: string): void
  transaction<T>(fn: () => T): T
}

export interface AsyncDatabase {
  all(sql: string, params?: any[]): Promise<Record<string, unknown>[]>
  get(sql: string, params?: any[]): Promise<Record<string, unknown> | undefined>
  run(sql: string, params?: any[]): Promise<{ lastInsertRowid: number }>
  exec(sql: string): Promise<void>
  transaction<T>(fn: () => Promise<T>): Promise<T>
}

export const now = () => new Date().toISOString()

export function camelize(o: Record<string, unknown>) {
  const r: Record<string, unknown> = {}
  for (const k in o) r[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = o[k]
  return r
}

function insertQuery(table: string, values: Record<string, unknown>) {
  const ts = now()
  const row: Record<string, unknown> = { uid: uuidv7(), created_at: ts, updated_at: ts, rev: 1, ...values }
  const keys = Object.keys(row)
  return {
    sql: `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
    params: keys.map((k) => row[k]),
  }
}

export function insertRow(db: SyncDatabase, table: string, values: Record<string, unknown>): number {
  const { sql, params } = insertQuery(table, values)
  return Number(db.run(sql, params).lastInsertRowid)
}

export async function insertRowAsync(db: AsyncDatabase, table: string, values: Record<string, unknown>): Promise<number> {
  const { sql, params } = insertQuery(table, values)
  return Number((await db.run(sql, params)).lastInsertRowid)
}

function updateQuery(table: string, id: number | string, values: Record<string, unknown>) {
  const keys = Object.keys(values)
  const sets = [...keys.map((k) => `${k}=?`), 'updated_at=?', 'rev=rev+1'].join(',')
  return { sql: `UPDATE ${table} SET ${sets} WHERE id=?`, params: [...keys.map((k) => values[k]), now(), id] }
}

export function updateRow(db: SyncDatabase, table: string, id: number | string, values: Record<string, unknown>) {
  const { sql, params } = updateQuery(table, id, values)
  db.run(sql, params)
}

export async function updateRowAsync(db: AsyncDatabase, table: string, id: number | string, values: Record<string, unknown>) {
  const { sql, params } = updateQuery(table, id, values)
  await db.run(sql, params)
}

export const TABLES = ['courses', 'stages', 'lessons', 'labs', 'activity', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals']

export const EXPORT_ORDER = ['courses', 'stages', 'lessons', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals', 'activity']

export function countRows(db: SyncDatabase) {
  return Object.fromEntries(TABLES.map((t) => [t, Number(db.get(`SELECT COUNT(*) c FROM ${t}`)?.c ?? 0)]))
}

export async function countRowsAsync(db: AsyncDatabase) {
  const entries: [string, number][] = []
  for (const t of TABLES) entries.push([t, Number((await db.get(`SELECT COUNT(*) c FROM ${t}`))?.c ?? 0)])
  return Object.fromEntries(entries)
}

export function exportJson(db: SyncDatabase): ExportPayload {
  return {
    version: 1,
    exported_at: now(),
    tables: Object.fromEntries(EXPORT_ORDER.map((t) => [t, db.all(`SELECT * FROM ${t} ORDER BY id`)])),
  }
}

export async function exportJsonAsync(db: AsyncDatabase): Promise<ExportPayload> {
  const tables: Record<string, Record<string, unknown>[]> = {}
  for (const t of EXPORT_ORDER) tables[t] = await db.all(`SELECT * FROM ${t} ORDER BY id`)
  return { version: 1, exported_at: now(), tables }
}

function validateImport(data: any) {
  if (!data || typeof data !== 'object' || data.version !== 1 || !data.tables || typeof data.tables !== 'object') {
    throw new Error('导入数据格式不正确')
  }
  for (const table of EXPORT_ORDER) {
    const rows = data.tables[table]
    if (rows === undefined) continue
    if (!Array.isArray(rows)) throw new Error(`导入数据表 ${table} 格式不正确`)
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`导入数据表 ${table} 含非法行`)
    }
  }
}

function validateRows(rows: Record<string, unknown>[], columns: Set<string>, table: string) {
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!columns.has(key)) throw new Error(`导入数据表 ${table} 含未知字段 ${key}`)
    }
  }
}

function insertRaw(db: SyncDatabase, table: string, row: Record<string, unknown>) {
  const keys = Object.keys(row)
  if (!keys.length) throw new Error(`导入数据表 ${table} 含空行`)
  db.run(
    `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
    keys.map((k) => row[k])
  )
}

async function insertRawAsync(db: AsyncDatabase, table: string, row: Record<string, unknown>) {
  const keys = Object.keys(row)
  if (!keys.length) throw new Error(`导入数据表 ${table} 含空行`)
  await db.run(
    `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
    keys.map((k) => row[k])
  )
}

export function importJson(db: SyncDatabase, data: any) {
  validateImport(data)
  const rowsByTable = new Map<string, Record<string, unknown>[]>()
  for (const table of EXPORT_ORDER) {
    const rows = data.tables[table]
    if (rows === undefined) continue
    const columns = new Set(db.all(`PRAGMA table_info(${table})`).map((c) => String(c.name)))
    validateRows(rows, columns, table)
    rowsByTable.set(table, rows as Record<string, unknown>[])
  }
  db.transaction(() => {
    for (const table of [...EXPORT_ORDER].reverse()) db.run(`DELETE FROM ${table}`)
    for (const table of EXPORT_ORDER) {
      for (const row of rowsByTable.get(table) || []) insertRaw(db, table, row)
    }
  })
  return countRows(db)
}

export async function importJsonAsync(db: AsyncDatabase, data: any) {
  validateImport(data)
  const rowsByTable = new Map<string, Record<string, unknown>[]>()
  for (const table of EXPORT_ORDER) {
    const rows = data.tables[table]
    if (rows === undefined) continue
    const columns = new Set((await db.all(`PRAGMA table_info(${table})`)).map((c) => String(c.name)))
    validateRows(rows, columns, table)
    rowsByTable.set(table, rows as Record<string, unknown>[])
  }
  await db.transaction(async () => {
    for (const table of [...EXPORT_ORDER].reverse()) await db.run(`DELETE FROM ${table}`)
    for (const table of EXPORT_ORDER) {
      for (const row of rowsByTable.get(table) || []) await insertRawAsync(db, table, row)
    }
  })
  return countRowsAsync(db)
}
