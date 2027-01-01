import express from 'express'
import type { NextFunction, Request, Response } from 'express'
import path from 'node:path'
import fs from 'node:fs'
import type { z } from 'zod'
import { AppError, isAppError, redactKey } from '../packages/core'
import type { LearningService, TodoKind } from '../packages/core'
import {
  aiCompleteSchema,
  aiSettingsSchema,
  aiStreamSchema,
  createCourseSchema,
  createLabSchema,
  idParamSchema,
  importSchema,
  lessonGenerateSchema,
  mistakeResolvedSchema,
  noteSchema,
  quizGenerateSchema,
  quizSubmitSchema,
  reviewSchema,
  titleSchema,
  todoDoneSchema,
  tutorMessageSchema,
  tutorQuerySchema,
  updateCourseSchema,
  updateLabSchema,
  updateLessonSchema,
} from '../packages/contracts'
import { sqlite, dbPath, backupTo } from './db'
import { config } from './config'
import { SqliteRepository } from './repository'
import { createLearningService } from './services'

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    const issue = result.error.issues[0]
    const where = issue.path.length ? issue.path.join('.') : '请求'
    throw new AppError('VALIDATION', `参数校验失败：${where} ${issue.message}`)
  }
  return result.data
}

function normalizeError(e: unknown, apiKey?: unknown) {
  const err = isAppError(e) ? e : new AppError('INTERNAL', '服务器内部错误', { cause: e })
  return { status: err.status, code: err.code, message: redactKey(err.message, apiKey) }
}

async function streamSse(req: Request, res: Response, run: (signal: AbortSignal, write: (payload: unknown) => void) => Promise<void>) {
  const apiKey = (req.body as { settings?: { apiKey?: string } } | undefined)?.settings?.apiKey
  res.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' })
  res.flushHeaders()
  const controller = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) controller.abort()
  })
  const write = (payload: unknown) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`)
  }
  try {
    await run(controller.signal, write)
  } catch (e) {
    if (!controller.signal.aborted && !res.writableEnded) {
      const err = normalizeError(e, apiKey)
      write({ error: { code: err.code, message: err.message } })
    }
  } finally {
    if (!res.writableEnded) res.end()
  }
}

export function createApp(service?: LearningService) {
  const app = express()
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    next()
  })
  app.use(express.json({ limit: '2mb' }))
  const svc =
    service ??
    createLearningService({
      repository: new SqliteRepository(sqlite),
      dbPath,
      backupBeforeImport: () => backupTo(sqlite, path.resolve(path.dirname(dbPath), 'backups', `before-import-${Date.now()}.db`)),
    })

  app.get('/api/health', async (_req, res) => {
    res.json(await svc.health())
  })
  app.get('/api/state', async (_req, res) => {
    res.json(await svc.getState())
  })
  app.get('/api/export', async (_req, res) => {
    res.json(await svc.exportData())
  })
  app.post('/api/import', async (req, res) => {
    res.json(await svc.importData(parse(importSchema, req.body)))
  })

  app.post('/api/courses', async (req, res) => {
    res.json(await svc.createCourse(parse(createCourseSchema, req.body)))
  })
  app.patch('/api/courses/:id', async (req, res) => {
    res.json(await svc.updateCourse(parse(idParamSchema, req.params.id), parse(updateCourseSchema, req.body)))
  })
  app.delete('/api/courses/:id', async (req, res) => {
    res.json(await svc.deleteCourse(parse(idParamSchema, req.params.id)))
  })
  app.post('/api/courses/:id/stages', async (req, res) => {
    res.json(await svc.createStage(parse(idParamSchema, req.params.id), parse(titleSchema, req.body).title))
  })
  app.post('/api/stages/:id/lessons', async (req, res) => {
    res.json(await svc.createLesson(parse(idParamSchema, req.params.id), parse(titleSchema, req.body).title))
  })

  app.get('/api/lessons/:id', async (req, res) => {
    res.json(await svc.getLesson(parse(idParamSchema, req.params.id)))
  })
  app.post('/api/lessons/:id/generate', async (req, res) => {
    const { settings, force } = parse(lessonGenerateSchema, req.body)
    res.json(await svc.generateLesson(parse(idParamSchema, req.params.id), settings, !!force))
  })
  app.patch('/api/lessons/:id', async (req, res) => {
    res.json(await svc.updateLesson(parse(idParamSchema, req.params.id), parse(updateLessonSchema, req.body).status))
  })
  app.delete('/api/lessons/:id', async (req, res) => {
    res.json(await svc.deleteLesson(parse(idParamSchema, req.params.id)))
  })
  app.post('/api/lessons/:id/review', async (req, res) => {
    res.json(await svc.reviewLesson(parse(idParamSchema, req.params.id), parse(reviewSchema, req.body).rating))
  })

  app.get('/api/labs/:id', async (req, res) => {
    res.json(await svc.getLab(parse(idParamSchema, req.params.id)))
  })
  app.patch('/api/labs/:id', async (req, res) => {
    res.json(await svc.updateLab(parse(idParamSchema, req.params.id), parse(updateLabSchema, req.body).status))
  })
  app.post('/api/labs', async (req, res) => {
    res.json(await svc.createLab(parse(createLabSchema, req.body)))
  })

  app.get('/api/notes', async (_req, res) => {
    res.json(await svc.listNotes())
  })
  app.post('/api/notes', async (req, res) => {
    res.json(await svc.saveNote(parse(noteSchema, req.body)))
  })
  app.delete('/api/notes/:id', async (req, res) => {
    res.json(await svc.deleteNote(parse(idParamSchema, req.params.id)))
  })

  for (const t of ['tasks', 'goals'] as TodoKind[]) {
    app.post(`/api/${t}`, async (req, res) => {
      res.json(await svc.createTodo(t, parse(titleSchema, req.body).title))
    })
    app.patch(`/api/${t}/:id`, async (req, res) => {
      res.json(await svc.updateTodo(t, parse(idParamSchema, req.params.id), Boolean(parse(todoDoneSchema, req.body).done)))
    })
    app.delete(`/api/${t}/:id`, async (req, res) => {
      res.json(await svc.deleteTodo(t, parse(idParamSchema, req.params.id)))
    })
  }

  app.patch('/api/mistakes/:id', async (req, res) => {
    res.json(await svc.resolveMistake(parse(idParamSchema, req.params.id), Boolean(parse(mistakeResolvedSchema, req.body).resolved)))
  })

  app.get('/api/tutor', async (req, res) => {
    const query = parse(tutorQuerySchema, req.query)
    res.json(await svc.listTutor(query.courseId ?? null))
  })
  app.delete('/api/tutor', async (_req, res) => {
    res.json(await svc.clearTutor())
  })
  app.post('/api/tutor', async (req, res) => {
    const input = parse(tutorMessageSchema, req.body)
    res.json(await svc.sendTutor({ ...input, courseId: input.courseId ?? null }))
  })
  app.post('/api/tutor/stream', async (req, res) => {
    const input = parse(tutorMessageSchema, req.body)
    await streamSse(req, res, async (signal, write) => {
      const result = await svc.streamTutor({ ...input, courseId: input.courseId ?? null }, signal, (delta) => write({ delta }))
      write({ done: true, modelLabel: result.modelLabel })
    })
  })

  app.post('/api/quiz/generate', async (req, res) => {
    const { courseId, settings } = parse(quizGenerateSchema, req.body)
    res.json(await svc.generateQuiz(courseId, settings))
  })
  app.post('/api/quiz/submit', async (req, res) => {
    res.json(await svc.submitQuiz(parse(quizSubmitSchema, req.body)))
  })

  app.post('/api/ai/test', async (req, res) => {
    res.json(await svc.testAi(parse(aiSettingsSchema, req.body).settings))
  })
  app.post('/api/ai/models', async (req, res) => {
    res.json(await svc.listAiModels(parse(aiSettingsSchema, req.body).settings))
  })
  app.post('/api/ai/complete', async (req, res) => {
    const { settings, messages, jsonMode } = parse(aiCompleteSchema, req.body)
    res.json(await svc.completeAi(settings, messages, !!jsonMode))
  })
  app.post('/api/ai/stream', async (req, res) => {
    const { settings, messages } = parse(aiStreamSchema, req.body)
    await streamSse(req, res, async (signal, write) => {
      await svc.streamAi(settings, messages, signal, (delta) => write({ delta }))
      write({ done: true })
    })
  })

  const dist = config.distDir
  if (fs.existsSync(dist)) {
    app.use(express.static(dist))
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(dist, 'index.html'))
    })
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const apiKey = (req.body as { settings?: { apiKey?: string } } | undefined)?.settings?.apiKey
    const errInfo = normalizeError(err, apiKey)
    res.status(errInfo.status).json({ error: { code: errInfo.code, message: errInfo.message } })
  })

  return app
}
