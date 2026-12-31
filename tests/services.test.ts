import { test, expect } from 'vitest'
import { openDatabase, seedIfEmpty } from '../server/db-core'
import { SqliteRepository } from '../server/repository'
import { createLearningService } from '../server/services'
import type { AiProvider, ChatMessage } from '../packages/core'
import { makeTempDir, removeDir } from './helpers/temp-db'

const SETTINGS = { provider: '测试', baseUrl: 'https://api.example.com/v1', model: 'fake-model', apiKey: 'sk-service-secret-xyz' }

test('核心服务可脱离 Express 运行：大纲、讲解缓存、复习、测验与流式中断落库', async ({ onTestFinished }) => {
  const dir = makeTempDir('ulh-service-test-')
  const opened = openDatabase(dir)
  let abortController: AbortController | null = null
  let chatCalls = 0
  const ai: AiProvider = {
    async chat(_settings, messages: ChatMessage[]) {
      chatCalls++
      const content = messages[messages.length - 1]?.content || ''
      if (content.includes('生成学习大纲')) return JSON.stringify({ stages: [{ title: 'AI 阶段', lessons: ['AI 知识点'] }] })
      if (content.includes('写一份讲解Markdown')) return '# 讲解内容'
      if (content.includes('出5道单选题')) return JSON.stringify({ questions: [{ question: '1+1=?', options: ['1', '2'], answer: 1 }] })
      return '导师点评'
    },
    async *stream() {
      yield '部分'
      abortController?.abort()
      throw new DOMException('The operation was aborted.', 'AbortError')
    },
    async test() {
      return { ok: true, reply: '正常', modelLabel: '测试 · fake-model' }
    },
    async listModels() {
      return { models: ['fake-model'] }
    },
  }
  onTestFinished(() => {
    if (opened.sqlite.open) opened.sqlite.close()
    removeDir(dir)
  })
  seedIfEmpty(opened.sqlite)
  const repo = new SqliteRepository(opened.sqlite)
  const service = createLearningService({ repository: repo, ai, dbPath: opened.dbPath })

  const created = await service.createCourse({ title: '服务层课程', withAiOutline: true, settings: SETTINGS })
  expect(created).toMatchObject({ outlineGenerated: true, outlineError: '' })
  const state = await service.getState()
  const course = state.courses.find((c) => c.id === created.id)!
  const stage = state.stages.find((s) => s.title === 'AI 阶段')!
  expect(stage.courseId).toBe(created.id)
  const lesson = state.lessons.find((l) => l.title === 'AI 知识点')!
  expect(lesson.courseId).toBe(created.id)

  const generated = await service.generateLesson(lesson.id, SETTINGS, false)
  expect(generated).toMatchObject({ contentMd: '# 讲解内容', cached: false, modelLabel: '测试 · fake-model' })
  const callsAfterGenerate = chatCalls
  const cached = await service.generateLesson(lesson.id, SETTINGS, false)
  expect(cached).toMatchObject({ contentMd: '# 讲解内容', cached: true })
  expect(chatCalls).toBe(callsAfterGenerate)

  await service.updateLesson(lesson.id, 'done')
  const reviewed = await service.reviewLesson(lesson.id, 'good')
  expect(reviewed).toEqual({ ok: true, nextReviewDays: 3 })

  const quiz = await service.generateQuiz(created.id, SETTINGS)
  expect(quiz.questions).toHaveLength(1)
  const result = await service.submitQuiz({ courseId: created.id, questions: quiz.questions, answers: [0], settings: SETTINGS })
  expect(result).toMatchObject({ correct: 0, total: 1, analysis: '导师点评' })
  const afterQuiz = await service.getState()
  const mistake = afterQuiz.mistakes.find((m) => m.courseId === created.id)!
  expect(mistake).toMatchObject({ question: '1+1=?', userAnswer: '1', correctAnswer: '2' })

  abortController = new AbortController()
  const deltas: string[] = []
  await expect(service.streamTutor({ message: '流式中断', settings: SETTINGS }, abortController.signal, (d) => deltas.push(d))).rejects.toMatchObject({ name: 'AbortError' })
  expect(deltas).toEqual(['部分'])
  const messages = await service.listTutor(null)
  expect(messages.messages.map((m) => [m.role, m.content])).toEqual([
    ['user', '流式中断'],
    ['assistant', '部分'],
  ])
  expect(course.id).toBe(created.id)
})
