import { test, expect } from 'vitest'
import { createSqlitePluginDatabase } from '../src/lib/sql-plugin-adapter'
import type { SqlPluginDatabase } from '../src/lib/sql-plugin-adapter'

function fakePlugin() {
  const calls: { query: string; values: unknown[] }[] = []
  let failCommit = false
  const rows: Record<string, unknown>[] = [{ id: 1, title: '课程' }]
  const db: SqlPluginDatabase = {
    async select(query, bindValues = []) {
      calls.push({ query, values: bindValues })
      return rows as never
    },
    async execute(query, bindValues = []) {
      calls.push({ query, values: bindValues })
      if (failCommit && query === 'COMMIT') throw new Error('commit failed')
      return { rowsAffected: 1, lastInsertId: 42 }
    },
    async close() {
      return true
    },
  }
  return { db, calls, failOnCommit: () => (failCommit = true) }
}

test('plugin-sql 适配器：查询/返回行/影响行数映射', async () => {
  const { db, calls } = fakePlugin()
  const adapter = createSqlitePluginDatabase(db)
  expect(await adapter.all('SELECT * FROM courses WHERE id=?', [7])).toEqual([{ id: 1, title: '课程' }])
  expect(await adapter.get('SELECT * FROM courses WHERE id=?', [7])).toEqual({ id: 1, title: '课程' })
  expect(await adapter.run('UPDATE courses SET title=? WHERE id=?', ['x', 7])).toEqual({ lastInsertRowid: 42 })
  expect(calls).toEqual([
    { query: 'SELECT * FROM courses WHERE id=?', values: [7] },
    { query: 'SELECT * FROM courses WHERE id=?', values: [7] },
    { query: 'UPDATE courses SET title=? WHERE id=?', values: ['x', 7] },
  ])
})

test('plugin-sql 适配器：事务提交与失败回滚', async () => {
  const { db, calls } = fakePlugin()
  const adapter = createSqlitePluginDatabase(db)
  expect(await adapter.transaction(async () => 'ok')).toBe('ok')
  expect(calls.slice(-2).map((c) => c.query)).toEqual(['BEGIN IMMEDIATE', 'COMMIT'])

  calls.length = 0
  await expect(
    adapter.transaction(async () => {
      await adapter.run('INSERT INTO courses(title) VALUES (?)', ['x'])
      throw new Error('插入失败')
    })
  ).rejects.toThrow('插入失败')
  expect(calls.map((c) => c.query)).toEqual(['BEGIN IMMEDIATE', 'INSERT INTO courses(title) VALUES (?)', 'ROLLBACK'])
})
