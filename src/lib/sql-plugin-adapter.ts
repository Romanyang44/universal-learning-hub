import type { AsyncDatabase } from '../../packages/core'

export interface SqlPluginDatabase {
  select<T>(query: string, bindValues?: unknown[]): Promise<T>
  execute(query: string, bindValues?: unknown[]): Promise<{ rowsAffected: number; lastInsertId?: number }>
  close(db?: string): Promise<boolean>
}

export function createSqlitePluginDatabase(db: SqlPluginDatabase): AsyncDatabase {
  return {
    async all(sql, params = []) {
      return db.select<Record<string, unknown>[]>(sql, params)
    },
    async get(sql, params = []) {
      const rows = await db.select<Record<string, unknown>[]>(sql, params)
      return rows[0]
    },
    async run(sql, params = []) {
      const result = await db.execute(sql, params)
      return { lastInsertRowid: Number(result.lastInsertId ?? 0) }
    },
    async exec(sql) {
      await db.execute(sql)
    },
    async transaction(fn) {
      await db.execute('BEGIN IMMEDIATE')
      try {
        const result = await fn()
        await db.execute('COMMIT')
        return result
      } catch (e) {
        try {
          await db.execute('ROLLBACK')
        } catch {}
        throw e
      }
    },
  }
}
