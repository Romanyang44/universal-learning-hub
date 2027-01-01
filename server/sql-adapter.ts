import type Database from 'better-sqlite3'
import type { SyncDatabase } from '../packages/core'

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
