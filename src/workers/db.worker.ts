import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import migrationSql from '../../server/migrations/001_initial.sql?raw'
import lesson176 from '../../server/lesson176.md?raw'
import { COURSES, STAGES, LABS, ACTIVITY } from '../../server/seed-data'
import { AppError, SqlRepository, migrateDatabase, seedDatabase } from '../../packages/core'
import type { AsyncDatabase, SyncDatabase } from '../../packages/core'

const FILE = '/learning-hub.db'
let sqlite3: Awaited<ReturnType<typeof sqlite3InitModule>> | null = null
let db: any = null
let repo: SqlRepository | null = null

function all(sql: string, params: any[] = []) {
  const rows: any[] = []
  db.exec({ sql, bind: params, rowMode: 'object', resultRows: rows })
  return rows
}

function run(sql: string, params: any[] = []) {
  db.exec({ sql, bind: params })
  return { lastInsertRowid: Number(db.selectValue('SELECT last_insert_rowid()')) }
}

const adapter: SyncDatabase = {
  all,
  get(sql, params = []) {
    return all(sql, params)[0]
  },
  run,
  exec(sql) {
    db.exec(sql)
  },
  transaction(fn) {
    db.exec('BEGIN')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {}
      throw e
    }
  },
}

const asyncAdapter: AsyncDatabase = {
  async all(sql, params = []) {
    return all(sql, params)
  },
  async get(sql, params = []) {
    return all(sql, params)[0]
  },
  async run(sql, params = []) {
    return run(sql, params)
  },
  async exec(sql) {
    db.exec(sql)
  },
  async transaction(fn) {
    db.exec('BEGIN')
    try {
      const result = await fn()
      db.exec('COMMIT')
      return result
    } catch (e) {
      try {
        db.exec('ROLLBACK')
      } catch {}
      throw e
    }
  },
}

async function saveBackup() {
  const root = await navigator.storage.getDirectory()
  const dir = await root.getDirectoryHandle('backups', { create: true })
  const name = `before-import-${Date.now()}.json`
  const handle = await dir.getFileHandle(name, { create: true })
  const access = await (handle as any).createSyncAccessHandle()
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(await repo!.exportData()))
    access.truncate(0)
    access.write(bytes, { at: 0 })
    access.flush()
  } finally {
    access.close()
  }
  return `backups/${name}`
}

async function exportBytes() {
  return sqlite3!.capi.sqlite3_js_db_export(db.pointer)
}

async function importBytes(bytes: Uint8Array) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  const header = new TextDecoder().decode(data.slice(0, 16))
  if (header !== 'SQLite format 3\u0000') throw new AppError('VALIDATION', '不是有效的 SQLite 数据库文件')
  db.close()
  db = null
  await sqlite3!.oo1.OpfsDb.importDb(FILE, data)
  db = new sqlite3!.oo1.OpfsDb(FILE)
  db.exec('PRAGMA foreign_keys=ON')
  db.exec('PRAGMA busy_timeout=5000')
  if (db.selectValue('PRAGMA integrity_check') !== 'ok') throw new AppError('VALIDATION', '数据库完整性校验失败')
  db.selectValue('SELECT COUNT(*) FROM courses')
}

const extra: Record<string, (...args: any[]) => Promise<unknown>> = { saveBackup, exportBytes, importBytes }

async function ready() {
  sqlite3 = await sqlite3InitModule()
  db = new sqlite3.oo1.OpfsDb(FILE)
  db.exec('PRAGMA foreign_keys=ON')
  db.exec('PRAGMA busy_timeout=5000')
  migrateDatabase(adapter, [{ name: '001_initial.sql', sql: migrationSql }])
  seedDatabase(adapter, { courses: COURSES, stages: STAGES, labs: LABS, activity: ACTIVITY, lesson176 })
  repo = new SqlRepository(asyncAdapter)
}

const readyPromise = ready()

const scope = self as unknown as { onmessage: ((ev: MessageEvent) => void) | null; postMessage: (msg: unknown) => void }
let chain = Promise.resolve()
scope.onmessage = (ev: MessageEvent<{ id: number; method: string; args: unknown[] }>) => {
  chain = chain.then(() => handle(ev))
}

async function handle(ev: MessageEvent<{ id: number; method: string; args: unknown[] }>) {
  const { id, method, args } = ev.data
  try {
    await readyPromise
    let result: unknown
    if (method in extra) result = await extra[method](...args)
    else {
      const fn = repo ? (repo as unknown as Record<string, unknown>)[method] : undefined
      if (typeof fn !== 'function') throw new AppError('VALIDATION', `未知数据操作：${method}`)
      result = await (fn as (...a: unknown[]) => unknown).apply(repo, args)
    }
    scope.postMessage({ id, ok: true, result })
  } catch (e) {
    const err = e as { name?: string; message?: string; code?: string; status?: number }
    scope.postMessage({ id, ok: false, error: { name: err?.name || 'Error', message: err?.message || String(e), code: err?.code, status: err?.status } })
  }
}
