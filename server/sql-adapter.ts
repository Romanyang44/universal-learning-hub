import type Database from 'better-sqlite3'
import type { AsyncDatabase, SyncDatabase } from '../packages/core'

export function betterSqliteDatabase(db: Database.Database): SyncDatabase {
  return {
    all(sql, params = []) {
      return db.prepare(sql).all(...(params as any[])) as Record<string, unknown>[]
    },
    get(sql, params = []) {
      return db.prepare(sql).get(...(params as any[])) as Record<string, unknown> | undefined
    },
    run(sql, params = []) {
      const info = db.prepare(sql).run(...(params as any[]))
      return { lastInsertRowid: Number(info.lastInsertRowid) }
    },
    exec(sql) {
      db.exec(sql)
    },
    transaction(fn) {
      return db.transaction(fn)()
    },
  }
}

export function betterSqliteAsyncDatabase(db: Database.Database): AsyncDatabase {
  return {
    async all(sql, params = []) {
      return db.prepare(sql).all(...(params as any[])) as Record<string, unknown>[]
    },
    async get(sql, params = []) {
      return db.prepare(sql).get(...(params as any[])) as Record<string, unknown> | undefined
    },
    async run(sql, params = []) {
      const info = db.prepare(sql).run(...(params as any[]))
      return { lastInsertRowid: Number(info.lastInsertRowid) }
    },
    async exec(sql) {
      db.exec(sql)
    },
    async transaction(fn) {
      db.exec('BEGIN IMMEDIATE')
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
}
