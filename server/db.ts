import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDatabase, seedIfEmpty as seedDb, insertRow, updateRow, countRows, backupTo, restoreBackup, exportJson, importJson, now } from './db-core'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const dataDir = process.env.ULH_DATA_DIR || path.join(root, 'data')
const opened = openDatabase(dataDir)
export const legacyBackup = opened.legacyBackup
export const dbPath = opened.dbPath
export const sqlite = opened.sqlite
export { now, backupTo, restoreBackup }
export function exportData() {
  return exportJson(sqlite)
}
export function importData(data: unknown) {
  return importJson(sqlite, data)
}

export function seedIfEmpty() {
  return seedDb(sqlite)
}
export function insert(table: string, values: Record<string, unknown>) {
  return insertRow(sqlite, table, values)
}
export function update(table: string, id: number | string, values: Record<string, unknown>) {
  return updateRow(sqlite, table, id, values)
}
export function counts() {
  return countRows(sqlite)
}

export function logActivity(courseId: number | null, kind: string, label: string) {
  return insert('activity', { course_id: courseId, kind, label })
}
