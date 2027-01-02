import { test, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { AppError, SqlRepository, migrateDatabase, seedDatabase } from '../packages/core'
import type { AsyncDatabase } from '../packages/core'
import { betterSqliteAsyncDatabase, betterSqliteDatabase } from '../server/sql-adapter'
import { COURSES, STAGES, LABS, ACTIVITY } from '../server/seed-data'
import { makeTempDir, removeDir } from './helpers/temp-db'

function setup(wrapAdapter?: (base: AsyncDatabase) => AsyncDatabase) {
  const dir = makeTempDir('ulh-sqlrepo-test-')
  const db = new Database(path.join(dir, 'test.db'))
  db.pragma('foreign_keys = ON')
  const adapter = betterSqliteDatabase(db)
  const sql = fs.readFileSync(path.join(process.cwd(), 'server', 'migrations', '001_initial.sql'), 'utf8')
  migrateDatabase(adapter, [{ name: '001_initial.sql', sql }])
  seedDatabase(adapter, {
    courses: COURSES,
    stages: STAGES,
    labs: LABS,
    activity: ACTIVITY,
    lesson176: fs.readFileSync(path.join(process.cwd(), 'server', 'lesson176.md'), 'utf8'),
  })
  const baseAdapter = betterSqliteAsyncDatabase(db)
  const repo = new SqlRepository(wrapAdapter ? wrapAdapter(baseAdapter) : baseAdapter)
  const cleanup = () => {
    if (db.open) db.close()
    removeDir(dir)
  }
  return { repo, cleanup }
}

test('共享 SqlRepository：迁移/种子/CRUD/事务与导入回滚（sqlite-node 适配路径）', async ({ onTestFinished }) => {
  const { repo, cleanup } = setup()
  onTestFinished(cleanup)
  const state = await repo.getState()
  expect(state.courses).toHaveLength(5)
  expect(state.lessons).toHaveLength(182)
  expect(state.activity).toHaveLength(4)
  expect(state.lessons.find((l) => l.id === 176)).toMatchObject({ status: 'learning', hasContent: true })

  const courseId = await repo.createCourse({ title: '共享仓储课程', category: '测试', description: '', goal: '', color: '#000', icon: 'book', status: 'active' })
  const stageId = await repo.createStage(courseId, '阶段一')
  const lessonId = await repo.createLesson({ courseId, stageId, title: '知识点一' })
  await repo.updateLessonContent(lessonId, '# 内容')
  const detail = await repo.getLesson(lessonId)
  expect(detail).toMatchObject({ title: '知识点一', courseTitle: '共享仓储课程', contentMd: '# 内容' })

  const before = await repo.exportData()
  const invalid = { version: 1, tables: { courses: [{ id: 1, uid: 'u', title: 'x', created_at: 't', updated_at: 't', evil: 1 }] } }
  await expect(repo.importData(invalid)).rejects.toBeInstanceOf(AppError)
  await expect(repo.importData(invalid)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/未知字段/) })
  expect(await repo.exportData()).toMatchObject({ tables: { courses: before.tables.courses } })

  await repo.deleteCourse(courseId)
  expect((await repo.getState()).lessons.some((l) => l.id === lessonId)).toBe(false)

  const exported = await repo.exportData()
  const count = await repo.importData(exported)
  expect(count.lessons).toBe(182)
  expect((await repo.getState()).courses).toHaveLength(5)
})

test('共享 SqlRepository：并发调用按队列串行执行，事务不交叠', async ({ onTestFinished }) => {
  let activeTransactions = 0
  let maxActiveTransactions = 0
  const { repo, cleanup } = setup((base) => ({
    ...base,
    async transaction(fn) {
      activeTransactions++
      maxActiveTransactions = Math.max(maxActiveTransactions, activeTransactions)
      try {
        await new Promise((resolve) => setTimeout(resolve, 5))
        return await base.transaction(fn)
      } finally {
        activeTransactions--
      }
    },
  }))
  onTestFinished(cleanup)

  const [courseA, courseB] = await Promise.all([
    repo.createCourse({ title: '并发课程 A', category: '测试', description: '', goal: '', color: '#000', icon: 'book', status: 'active' }),
    repo.createCourse({ title: '并发课程 B', category: '测试', description: '', goal: '', color: '#000', icon: 'book', status: 'active' }),
  ])
  await Promise.all([repo.addOutline(courseA, [{ title: 'A 阶段', lessons: ['A1', 'A2'] }]), repo.addOutline(courseB, [{ title: 'B 阶段', lessons: ['B1'] }])])

  expect(maxActiveTransactions).toBe(1)
  const state = await repo.getState()
  expect(state.courses).toHaveLength(7)
  expect(state.stages.filter((s) => s.courseId === courseA || s.courseId === courseB)).toHaveLength(2)
  expect(state.lessons.filter((l) => l.courseId === courseA || l.courseId === courseB)).toHaveLength(3)
})
