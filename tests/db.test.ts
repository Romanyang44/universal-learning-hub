import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { openDatabase, migrate, seedIfEmpty, insertRow, updateRow, countRows, backupTo, restoreBackup, exportJson, importJson, dbPathFor } from '../server/db-core'
import { COURSES, STAGES, LABS, ACTIVITY } from '../server/seed-data'
import { uuidv7 } from '../server/uuid'

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const EXPECTED = {
  courses: COURSES.length,
  stages: STAGES.length,
  lessons: STAGES.reduce((n, s) => n + s[4].length, 0),
  labs: LABS.length,
  activity: ACTIVITY.length,
  notes: 0, mistakes: 0, quiz_attempts: 0, tutor_messages: 0, tasks: 0, goals: 0,
}

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ulh-db-test-'))
}

function openTemp(t: test.TestContext) {
  const dir = tmpDir()
  const opened = openDatabase(dir)
  t.after(() => {
    if (opened.sqlite.open) opened.sqlite.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  return { ...opened, dir }
}

function snapshot(sqlite: Database.Database) {
  return {
    counts: countRows(sqlite),
    tables: exportJson(sqlite).tables,
    integrity: sqlite.pragma('integrity_check', { simple: true }),
  }
}

test('迁移从零建库、可重复执行、开启外键', (t) => {
  const { sqlite } = openTemp(t)
  assert.equal(sqlite.pragma('foreign_keys', { simple: true }), 1)
  const tables = (sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[]).map(r => r.name)
  for (const name of ['courses', 'stages', 'lessons', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals', 'activity', 'schema_migrations']) {
    assert.ok(tables.includes(name), name)
  }
  const before = (sqlite.prepare('SELECT name, applied_at FROM schema_migrations ORDER BY name').all() as unknown[]).length
  migrate(sqlite)
  const after = (sqlite.prepare('SELECT name, applied_at FROM schema_migrations ORDER BY name').all() as unknown[]).length
  assert.equal(after, before)
  assert.equal(sqlite.pragma('integrity_check', { simple: true }), 'ok')
})

test('种子数据完整、幂等、元字段齐全且 uid 唯一', (t) => {
  const { sqlite } = openTemp(t)
  assert.equal(seedIfEmpty(sqlite), true)
  assert.deepEqual(countRows(sqlite), EXPECTED)
  assert.equal(seedIfEmpty(sqlite), false)
  assert.deepEqual(countRows(sqlite), EXPECTED)

  const l176 = sqlite.prepare('SELECT * FROM lessons WHERE id=176').get() as any
  assert.equal(l176.status, 'learning')
  assert.ok(l176.content_md && l176.content_md.length > 1000)

  for (const table of ['courses', 'stages', 'lessons', 'labs', 'activity']) {
    const rows = sqlite.prepare(`SELECT uid, created_at, updated_at, rev FROM ${table}`).all() as any[]
    assert.equal(new Set(rows.map(r => r.uid)).size, rows.length, table)
    for (const r of rows) {
      assert.match(r.uid, V7, `${table} uid`)
      assert.ok(r.created_at && r.updated_at, `${table} timestamps`)
      assert.equal(r.rev, 1, `${table} rev`)
    }
  }
  assert.equal(sqlite.pragma('integrity_check', { simple: true }), 'ok')
})

test('外键级联、约束与事务回滚', (t) => {
  const { sqlite } = openTemp(t)
  seedIfEmpty(sqlite)
  assert.throws(() => insertRow(sqlite, 'lessons', { course_id: 9999, stage_id: 9999, title: 'bad' }), /FOREIGN KEY/)
  const noteUnsaved = insertRow(sqlite, 'notes', { course_id: null, title: '独立笔记', content_md: 'x' })
  const child = sqlite.prepare('SELECT id FROM stages WHERE course_id=1').get() as { id: number }
  insertRow(sqlite, 'notes', { course_id: 1, title: '课程笔记', content_md: 'x' })
  sqlite.prepare('DELETE FROM courses WHERE id=?').run(1)
  assert.equal((sqlite.prepare('SELECT COUNT(*) c FROM courses WHERE id=1').get() as any).c, 0)
  for (const table of ['stages', 'lessons', 'labs', 'activity']) {
    assert.equal((sqlite.prepare(`SELECT COUNT(*) c FROM ${table} WHERE course_id=1`).get() as any).c, 0, table)
  }
  assert.equal((sqlite.prepare('SELECT COUNT(*) c FROM notes WHERE course_id=1').get() as any).c, 0)
  assert.equal((sqlite.prepare('SELECT COUNT(*) c FROM notes WHERE id=?').get(noteUnsaved) as any).c, 1)
  assert.equal((sqlite.prepare('SELECT COUNT(*) c FROM lessons WHERE stage_id=?').get(child.id) as any).c, 0)

  const taskBefore = countRows(sqlite).tasks
  assert.throws(() => {
    sqlite.transaction(() => {
      insertRow(sqlite, 'tasks', { title: '将被回滚' })
      throw new Error('boom')
    })()
  }, /boom/)
  assert.equal(countRows(sqlite).tasks, taskBefore)

  const id = insertRow(sqlite, 'tasks', { title: '保留' })
  updateRow(sqlite, 'tasks', id, { done: 1 })
  const row = sqlite.prepare('SELECT done, rev, updated_at FROM tasks WHERE id=?').get(id) as any
  assert.equal(row.done, 1)
  assert.equal(row.rev, 2)
  const created = (sqlite.prepare('SELECT created_at FROM tasks WHERE id=?').get(id) as any).created_at
  assert.ok(row.updated_at >= created)
})

test('在线备份 → 改库 → 恢复后行数与内容一致', async (t) => {
  const dir = tmpDir()
  const backupDir = tmpDir()
  const backupPath = path.join(backupDir, 'backup.db')
  const opened = openDatabase(dir)
  seedIfEmpty(opened.sqlite)
  const before = snapshot(opened.sqlite)
  await backupTo(opened.sqlite, backupPath)

  opened.sqlite.prepare("UPDATE courses SET title='已修改' WHERE id=1").run()
  opened.sqlite.prepare('DELETE FROM courses WHERE id=2').run()
  assert.notDeepEqual(snapshot(opened.sqlite), before)
  opened.sqlite.close()

  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.rmSync(backupDir, { recursive: true, force: true })
  })

  restoreBackup(backupPath, dir)
  const reopened = openDatabase(dir)
  const after = snapshot(reopened.sqlite)
  reopened.sqlite.close()
  assert.deepEqual(after, before)
  assert.equal(after.integrity, 'ok')

  assert.throws(() => restoreBackup(path.join(backupDir, 'missing.db'), dir), /不存在/)
})

test('JSON 导出 → 改库 → 导入可往返且非法数据不破坏现有数据', (t) => {
  const { sqlite } = openTemp(t)
  seedIfEmpty(sqlite)
  insertRow(sqlite, 'tasks', { title: '导出任务' })
  const exported = exportJson(sqlite)
  const before = snapshot(sqlite)
  sqlite.prepare('DELETE FROM courses').run()
  sqlite.prepare('DELETE FROM tasks').run()
  assert.notDeepEqual(snapshot(sqlite), before)
  const importedCounts = importJson(sqlite, exported)
  assert.deepEqual(importedCounts, before.counts)
  assert.deepEqual(snapshot(sqlite), before)

  const bad = { version: 1, tables: { courses: [{ id: 1, uid: uuidv7(), title: 'x', created_at: 't', updated_at: 't', evil: 1 }] } }
  assert.throws(() => importJson(sqlite, bad), /未知字段/)
  const brokenFk = { version: 1, tables: { stages: [{ id: 1, uid: uuidv7(), course_id: 999, title: 'x', created_at: 't', updated_at: 't' }] } }
  assert.throws(() => importJson(sqlite, brokenFk), /FOREIGN KEY/)
  assert.deepEqual(snapshot(sqlite), before)
})

test('旧版无版本表数据库会被备份并重建新结构', (t) => {
  const dir = tmpDir()
  const legacy = new Database(dbPathFor(dir))
  legacy.pragma('journal_mode = WAL')
  legacy.exec("CREATE TABLE courses(id INTEGER PRIMARY KEY,title TEXT); INSERT INTO courses(id,title) VALUES (1,'old');")
  legacy.close()
  const { sqlite, legacyBackup } = openDatabase(dir)
  t.after(() => { if (sqlite.open) sqlite.close(); fs.rmSync(dir, { recursive: true, force: true }) })
  assert.ok(legacyBackup && fs.existsSync(legacyBackup))
  const old = new Database(legacyBackup, { readonly: true })
  assert.equal((old.prepare('SELECT title FROM courses WHERE id=1').get() as any).title, 'old')
  old.close()
  const cols = (sqlite.prepare('PRAGMA table_info(courses)').all() as { name: string }[]).map(c => c.name)
  assert.ok(cols.includes('uid') && cols.includes('deleted_at') && cols.includes('rev'))
  assert.equal((sqlite.prepare('SELECT COUNT(*) c FROM courses').get() as any).c, 0)
})

test('uuidv7 可独立生成', () => {
  assert.match(uuidv7(), V7)
})
