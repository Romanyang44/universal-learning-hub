import { test, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { openDatabase, migrate, seedIfEmpty, insertRow, updateRow, countRows, backupTo, restoreBackup, exportJson, importJson, dbPathFor } from '../server/db-core'
import { COURSES, STAGES, LABS, ACTIVITY } from '../server/seed-data'
import { uuidv7 } from '../server/uuid'
import { makeTempDir, removeDir } from './helpers/temp-db'

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const EXPECTED = {
  courses: COURSES.length,
  stages: STAGES.length,
  lessons: STAGES.reduce((n, s) => n + s[4].length, 0),
  labs: LABS.length,
  activity: ACTIVITY.length,
  notes: 0,
  mistakes: 0,
  quiz_attempts: 0,
  tutor_messages: 0,
  tasks: 0,
  goals: 0,
}

function openTemp() {
  const dir = makeTempDir('ulh-db-test-')
  const opened = openDatabase(dir)
  const cleanup = () => {
    if (opened.sqlite.open) opened.sqlite.close()
    removeDir(dir)
  }
  return { ...opened, dir, cleanup }
}

function snapshot(sqlite: Database.Database) {
  return {
    counts: countRows(sqlite),
    tables: exportJson(sqlite).tables,
    integrity: sqlite.pragma('integrity_check', { simple: true }),
  }
}

test('迁移从零建库、可重复执行、开启外键', ({ onTestFinished }) => {
  const { sqlite, cleanup } = openTemp()
  onTestFinished(cleanup)
  expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1)
  const tables = (sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map((r) => r.name)
  for (const name of ['courses', 'stages', 'lessons', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals', 'activity', 'schema_migrations']) {
    expect(tables).toContain(name)
  }
  const before = (sqlite.prepare('SELECT name, applied_at FROM schema_migrations ORDER BY name').all() as unknown[]).length
  migrate(sqlite)
  const after = (sqlite.prepare('SELECT name, applied_at FROM schema_migrations ORDER BY name').all() as unknown[]).length
  expect(after).toBe(before)
  expect(sqlite.pragma('integrity_check', { simple: true })).toBe('ok')
})

test('种子数据完整、幂等、元字段齐全且 uid 唯一', ({ onTestFinished }) => {
  const { sqlite, cleanup } = openTemp()
  onTestFinished(cleanup)
  expect(seedIfEmpty(sqlite)).toBe(true)
  expect(countRows(sqlite)).toEqual(EXPECTED)
  expect(seedIfEmpty(sqlite)).toBe(false)
  expect(countRows(sqlite)).toEqual(EXPECTED)

  const l176 = sqlite.prepare('SELECT * FROM lessons WHERE id=176').get() as any
  expect(l176.status).toBe('learning')
  expect(l176.content_md && l176.content_md.length > 1000).toBeTruthy()

  for (const table of ['courses', 'stages', 'lessons', 'labs', 'activity']) {
    const rows = sqlite.prepare(`SELECT uid, created_at, updated_at, rev FROM ${table}`).all() as any[]
    expect(new Set(rows.map((r) => r.uid)).size, table).toBe(rows.length)
    for (const r of rows) {
      expect(r.uid, `${table} uid`).toMatch(V7)
      expect(r.created_at && r.updated_at, `${table} timestamps`).toBeTruthy()
      expect(r.rev, `${table} rev`).toBe(1)
    }
  }
  expect(sqlite.pragma('integrity_check', { simple: true })).toBe('ok')
})

test('外键级联、约束与事务回滚', ({ onTestFinished }) => {
  const { sqlite, cleanup } = openTemp()
  onTestFinished(cleanup)
  seedIfEmpty(sqlite)
  expect(() => insertRow(sqlite, 'lessons', { course_id: 9999, stage_id: 9999, title: 'bad' })).toThrow(/FOREIGN KEY/)
  const noteUnsaved = insertRow(sqlite, 'notes', { course_id: null, title: '独立笔记', content_md: 'x' })
  const child = sqlite.prepare('SELECT id FROM stages WHERE course_id=1').get() as { id: number }
  insertRow(sqlite, 'notes', { course_id: 1, title: '课程笔记', content_md: 'x' })
  sqlite.prepare('DELETE FROM courses WHERE id=?').run(1)
  expect((sqlite.prepare('SELECT COUNT(*) c FROM courses WHERE id=1').get() as any).c).toBe(0)
  for (const table of ['stages', 'lessons', 'labs', 'activity']) {
    expect((sqlite.prepare(`SELECT COUNT(*) c FROM ${table} WHERE course_id=1`).get() as any).c, table).toBe(0)
  }
  expect((sqlite.prepare('SELECT COUNT(*) c FROM notes WHERE course_id=1').get() as any).c).toBe(0)
  expect((sqlite.prepare('SELECT COUNT(*) c FROM notes WHERE id=?').get(noteUnsaved) as any).c).toBe(1)
  expect((sqlite.prepare('SELECT COUNT(*) c FROM lessons WHERE stage_id=?').get(child.id) as any).c).toBe(0)

  const taskBefore = countRows(sqlite).tasks
  expect(() => {
    sqlite.transaction(() => {
      insertRow(sqlite, 'tasks', { title: '将被回滚' })
      throw new Error('boom')
    })()
  }).toThrow(/boom/)
  expect(countRows(sqlite).tasks).toBe(taskBefore)

  const id = insertRow(sqlite, 'tasks', { title: '保留' })
  updateRow(sqlite, 'tasks', id, { done: 1 })
  const row = sqlite.prepare('SELECT done, rev, updated_at FROM tasks WHERE id=?').get(id) as any
  expect(row.done).toBe(1)
  expect(row.rev).toBe(2)
  const created = (sqlite.prepare('SELECT created_at FROM tasks WHERE id=?').get(id) as any).created_at
  expect(row.updated_at >= created).toBe(true)
})

test('在线备份 → 改库 → 恢复后行数与内容一致', async ({ onTestFinished }) => {
  const dir = makeTempDir()
  const backupDir = makeTempDir()
  const backupPath = path.join(backupDir, 'backup.db')
  const opened = openDatabase(dir)
  seedIfEmpty(opened.sqlite)
  const before = snapshot(opened.sqlite)
  await backupTo(opened.sqlite, backupPath)

  opened.sqlite.prepare("UPDATE courses SET title='已修改' WHERE id=1").run()
  opened.sqlite.prepare('DELETE FROM courses WHERE id=2').run()
  expect(snapshot(opened.sqlite)).not.toEqual(before)
  opened.sqlite.close()

  onTestFinished(() => {
    removeDir(dir)
    removeDir(backupDir)
  })

  restoreBackup(backupPath, dir)
  const reopened = openDatabase(dir)
  const after = snapshot(reopened.sqlite)
  reopened.sqlite.close()
  expect(after).toEqual(before)
  expect(after.integrity).toBe('ok')

  expect(() => restoreBackup(path.join(backupDir, 'missing.db'), dir)).toThrow(/不存在/)
})

test('JSON 导出 → 改库 → 导入可往返且非法数据不破坏现有数据', ({ onTestFinished }) => {
  const { sqlite, cleanup } = openTemp()
  onTestFinished(cleanup)
  seedIfEmpty(sqlite)
  insertRow(sqlite, 'tasks', { title: '导出任务' })
  const exported = exportJson(sqlite)
  const before = snapshot(sqlite)
  sqlite.prepare('DELETE FROM courses').run()
  sqlite.prepare('DELETE FROM tasks').run()
  expect(snapshot(sqlite)).not.toEqual(before)
  const importedCounts = importJson(sqlite, exported)
  expect(importedCounts).toEqual(before.counts)
  expect(snapshot(sqlite)).toEqual(before)

  const bad = { version: 1, tables: { courses: [{ id: 1, uid: uuidv7(), title: 'x', created_at: 't', updated_at: 't', evil: 1 }] } }
  expect(() => importJson(sqlite, bad)).toThrow(/未知字段/)
  const brokenFk = { version: 1, tables: { stages: [{ id: 1, uid: uuidv7(), course_id: 999, title: 'x', created_at: 't', updated_at: 't' }] } }
  expect(() => importJson(sqlite, brokenFk)).toThrow(/FOREIGN KEY/)
  expect(snapshot(sqlite)).toEqual(before)
})

test('旧版无版本表数据库会被备份并重建新结构', ({ onTestFinished }) => {
  const dir = makeTempDir()
  const legacy = new Database(dbPathFor(dir))
  legacy.pragma('journal_mode = WAL')
  legacy.exec("CREATE TABLE courses(id INTEGER PRIMARY KEY,title TEXT); INSERT INTO courses(id,title) VALUES (1,'old');")
  legacy.close()
  const { sqlite, legacyBackup } = openDatabase(dir)
  onTestFinished(() => {
    if (sqlite.open) sqlite.close()
    removeDir(dir)
  })
  expect(legacyBackup && fs.existsSync(legacyBackup)).toBeTruthy()
  const old = new Database(legacyBackup!, { readonly: true })
  expect((old.prepare('SELECT title FROM courses WHERE id=1').get() as any).title).toBe('old')
  old.close()
  const cols = (sqlite.prepare('PRAGMA table_info(courses)').all() as { name: string }[]).map((c) => c.name)
  expect(cols.includes('uid') && cols.includes('deleted_at') && cols.includes('rev')).toBe(true)
  expect((sqlite.prepare('SELECT COUNT(*) c FROM courses').get() as any).c).toBe(0)
})

test('uuidv7 可独立生成', () => {
  expect(uuidv7()).toMatch(V7)
})
