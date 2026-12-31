import { describe, test, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { makeTempDir, removeDir } from './helpers/temp-db'

const ai = vi.hoisted(() => ({ chat: vi.fn(), testConnection: vi.fn(), listModels: vi.fn() }))
vi.mock('../server/ai', async (importOriginal) => ({ ...(await importOriginal<typeof import('../server/ai')>()), ...ai }))

const KEY = 'sk-integration-secret-key-123456'
const SETTINGS = { provider: '自定义', baseUrl: 'https://api.example.com/v1', model: 'test-model', apiKey: KEY }

let server: Server
let baseUrl: string
let dataDir: string
let db: typeof import('../server/db')

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

beforeAll(async () => {
  dataDir = makeTempDir('ulh-api-test-')
  process.env.ULH_DATA_DIR = dataDir
  db = await import('../server/db')
  const { createApp } = await import('../server/app')
  db.seedIfEmpty()
  server = createApp().listen(0, '127.0.0.1')
  await new Promise<void>((resolve) => server.once('listening', () => resolve()))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  if (db.sqlite.open) db.sqlite.close()
  removeDir(dataDir)
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('API 集成', () => {
  test('完整学习流程：建课 → 加阶段/知识点 → 生成与完成 → 复习评分 → 出题/提交 → 错题 → 删除级联', async () => {
    ai.chat.mockRejectedValueOnce(new Error('上游超时'))
    const failedOutline = await api('POST', '/api/courses', { title: '大纲失败课程', withAiOutline: true, settings: SETTINGS })
    expect(failedOutline.status).toBe(200)
    expect(failedOutline.json).toMatchObject({ outlineGenerated: false, outlineError: '上游超时' })

    ai.chat.mockResolvedValueOnce('这不是 JSON')
    const badOutline = await api('POST', '/api/courses', { title: '大纲非法课程', withAiOutline: true, settings: SETTINGS })
    expect(badOutline.json.outlineGenerated).toBe(false)
    expect(badOutline.json.outlineError).toMatch(/有效 JSON/)

    ai.chat.mockResolvedValueOnce(JSON.stringify({ stages: [{ title: '阶段一', lessons: ['知识点 A', '知识点 B'] }] }))
    const created = await api('POST', '/api/courses', { title: '集成测试课程', category: '软件开发', withAiOutline: true, settings: SETTINGS })
    expect(created.json).toMatchObject({ outlineGenerated: true, outlineError: '' })
    const courseId = created.json.id as number

    const stage = await api('POST', `/api/courses/${courseId}/stages`, { title: '补充阶段' })
    expect(stage.json.id).toBeTypeOf('number')
    const lesson = await api('POST', `/api/stages/${stage.json.id}/lessons`, { title: '补充知识点' })
    expect(lesson.json.id).toBeTypeOf('number')
    const lessonId = lesson.json.id as number

    ai.chat.mockResolvedValueOnce('# 讲解内容')
    const generated = await api('POST', `/api/lessons/${lessonId}/generate`, { settings: SETTINGS })
    expect(generated.json).toMatchObject({ contentMd: '# 讲解内容', cached: false, modelLabel: '自定义 · test-model' })
    const cached = await api('POST', `/api/lessons/${lessonId}/generate`, { settings: SETTINGS })
    expect(cached.json).toMatchObject({ contentMd: '# 讲解内容', cached: true })
    expect(ai.chat).toHaveBeenCalledTimes(4)

    const done = await api('PATCH', `/api/lessons/${lessonId}`, { status: 'done' })
    expect(done.json.ok).toBe(true)
    let st = (await api('GET', '/api/state')).json
    let lessonRow = st.lessons.find((l: any) => l.id === lessonId)
    expect(lessonRow).toMatchObject({ status: 'done', mastery: 1 })
    expect(Date.parse(lessonRow.nextReviewAt)).toBeGreaterThan(Date.now())

    const ratings: [string, number, number, number][] = [
      ['hard', 0, 0.5, 1],
      ['good', 1, 3, 2],
      ['easy', 3, 15, 4],
      ['again', 0, 0.04, 0],
    ]
    for (const [rating, step, days, mastery] of ratings) {
      const r = await api('POST', `/api/lessons/${lessonId}/review`, { rating })
      expect(r.json).toEqual({ ok: true, nextReviewDays: days })
      lessonRow = (await api('GET', '/api/state')).json.lessons.find((l: any) => l.id === lessonId)
      expect(lessonRow).toMatchObject({ reviewStep: step, mastery })
      expect(Date.parse(lessonRow.nextReviewAt)).toBeGreaterThan(Date.now())
    }

    const questions = [
      { question: '1+1=?', options: ['1', '2', '3', '4'], answer: 1, explanation: '基础加法' },
      { question: '2+2=?', options: ['3', '4', '5', '6'], answer: 1, explanation: '基础加法' },
    ]
    ai.chat.mockResolvedValueOnce(JSON.stringify({ questions }))
    const quiz = await api('POST', '/api/quiz/generate', { courseId, settings: SETTINGS })
    expect(quiz.json.questions).toEqual(questions)

    ai.chat.mockResolvedValueOnce('继续加油，复习加法。')
    const submitted = await api('POST', '/api/quiz/submit', { courseId, questions, answers: [1, 0], settings: SETTINGS })
    expect(submitted.json).toMatchObject({ correct: 1, total: 2, analysis: '继续加油，复习加法。' })

    st = (await api('GET', '/api/state')).json
    const mistakes = st.mistakes.filter((m: any) => m.courseId === courseId)
    expect(mistakes).toHaveLength(1)
    expect(mistakes[0]).toMatchObject({ question: '2+2=?', userAnswer: '3', correctAnswer: '4', explanation: '基础加法' })
    const attempt = st.attempts.find((a: any) => a.courseId === courseId)
    expect(attempt).toMatchObject({ total: 2, correct: 1, score: 50 })

    ai.chat.mockRejectedValueOnce(new Error('analysis timeout'))
    const fallback = await api('POST', '/api/quiz/submit', { courseId, questions, answers: [0, 0], settings: SETTINGS })
    expect(fallback.json.correct).toBe(0)
    expect(fallback.json.analysis).toContain('错题已加入错题本')

    const removed = await api('DELETE', `/api/courses/${courseId}`)
    expect(removed.json.ok).toBe(true)
    const count = (table: string) => (db.sqlite.prepare(`SELECT COUNT(*) c FROM ${table} WHERE course_id=?`).get(courseId) as { c: number }).c
    for (const table of ['stages', 'lessons', 'mistakes', 'quiz_attempts', 'activity']) expect(count(table), table).toBe(0)
    st = (await api('GET', '/api/state')).json
    expect(st.courses.some((c: any) => c.id === courseId)).toBe(false)
  })

  test('AI 异常、超时与无效 JSON 返回可读错误且不泄露 Key', async () => {
    const course = await api('POST', '/api/courses', { title: '错误处理课程' })
    const courseId = course.json.id

    ai.chat.mockRejectedValueOnce(new Error(`请求超时 ${KEY}`))
    const timeout = await api('POST', '/api/quiz/generate', { courseId, settings: SETTINGS })
    expect(timeout.status).toBe(400)
    expect(timeout.json.error).toContain('请求超时')
    expect(timeout.json.error).not.toContain(KEY)

    ai.chat.mockResolvedValueOnce('oops')
    const invalid = await api('POST', '/api/quiz/generate', { courseId, settings: SETTINGS })
    expect(invalid.status).toBe(400)
    expect(invalid.json.error).toMatch(/有效 JSON/)

    ai.chat.mockRejectedValueOnce(new Error(`boom ${KEY}`))
    const lab = await api('POST', '/api/labs', { courseId, topic: '测试实验', settings: SETTINGS })
    expect(lab.status).toBe(400)
    expect(lab.json.error).not.toContain(KEY)

    ai.testConnection.mockResolvedValueOnce({ ok: true, reply: '正常', modelLabel: '自定义 · test-model' })
    const tested = await api('POST', '/api/ai/test', { settings: SETTINGS })
    expect(tested.json).toMatchObject({ ok: true, reply: '正常' })
  })
})
