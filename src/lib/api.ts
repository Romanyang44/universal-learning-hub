import { AppError, isAppError } from '../../packages/core'
import type { LearningService, ModelSettings, TodoKind } from '../../packages/core'
import { createLearningService } from '../../packages/core'
import { importSchema } from '../../packages/contracts'
import { createClientRepository, isTauriRuntime } from './client-db'
import type { ClientRepository } from './client-db'
import { createProxyAiProvider } from './proxy-ai'

export interface RequestOptions {
  method?: string
  body?: unknown
  signal?: AbortSignal
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status = 0, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

interface LocalRuntime {
  service: LearningService
  repo: ClientRepository
}

let runtimePromise: Promise<LocalRuntime> | null = null

function getRuntime(): Promise<LocalRuntime> {
  runtimePromise ??= (async () => {
    const desktop = isTauriRuntime()
    const repo = await createClientRepository()
    const ai = desktop ? (await import('./tauri-ai')).createTauriAiProvider() : createProxyAiProvider()
    const service = createLearningService({
      repository: repo,
      ai,
      dbPath: desktop ? 'appdata:/learning-hub.db' : 'OPFS:/learning-hub.db',
      backupBeforeImport: () => repo.saveBackup(),
    })
    return { service, repo }
  })()
  return runtimePromise
}

function toApiError(e: unknown): Error {
  if (e instanceof Error && e.name === 'AbortError') return e
  if (isAppError(e)) return new ApiError(e.message, e.status, e.code)
  return e instanceof Error ? e : new Error(String(e))
}

function parseImport(body: unknown) {
  const result = importSchema.safeParse(body)
  if (!result.success) throw new AppError('VALIDATION', `导入数据格式不正确：${result.error.issues[0]?.message || '校验失败'}`)
  return result.data
}

async function dispatch(path: string, opts: RequestOptions): Promise<unknown> {
  const { service } = await getRuntime()
  const url = new URL(path, window.location.origin)
  const p = url.pathname
  const method = (opts.method || 'GET').toUpperCase()
  const body = (opts.body ?? {}) as any
  let m: RegExpMatchArray | null

  if (method === 'GET' && p === '/api/state') return service.getState()
  if (method === 'GET' && p === '/api/export') return service.exportData()
  if (method === 'POST' && p === '/api/import') return service.importData(parseImport(body))
  if (method === 'GET' && p === '/api/health') return service.health()

  if (method === 'POST' && p === '/api/courses') return service.createCourse(body)
  if ((m = p.match(/^\/api\/courses\/(\d+)$/))) {
    if (method === 'PATCH') return service.updateCourse(Number(m[1]), body)
    if (method === 'DELETE') return service.deleteCourse(Number(m[1]))
  }
  if ((m = p.match(/^\/api\/courses\/(\d+)\/stages$/)) && method === 'POST') return service.createStage(Number(m[1]), body.title)
  if ((m = p.match(/^\/api\/stages\/(\d+)\/lessons$/)) && method === 'POST') return service.createLesson(Number(m[1]), body.title)
  if ((m = p.match(/^\/api\/lessons\/(\d+)$/))) {
    if (method === 'GET') return service.getLesson(Number(m[1]))
    if (method === 'PATCH') return service.updateLesson(Number(m[1]), body.status)
    if (method === 'DELETE') return service.deleteLesson(Number(m[1]))
  }
  if ((m = p.match(/^\/api\/lessons\/(\d+)\/generate$/)) && method === 'POST') return service.generateLesson(Number(m[1]), body.settings, !!body.force)
  if ((m = p.match(/^\/api\/lessons\/(\d+)\/review$/)) && method === 'POST') return service.reviewLesson(Number(m[1]), body.rating)

  if (method === 'POST' && p === '/api/labs') return service.createLab(body)
  if ((m = p.match(/^\/api\/labs\/(\d+)$/))) {
    if (method === 'GET') return service.getLab(Number(m[1]))
    if (method === 'PATCH') return service.updateLab(Number(m[1]), body.status)
  }

  if (method === 'GET' && p === '/api/notes') return service.listNotes()
  if (method === 'POST' && p === '/api/notes') return service.saveNote(body)
  if ((m = p.match(/^\/api\/notes\/(\d+)$/)) && method === 'DELETE') return service.deleteNote(Number(m[1]))

  if ((m = p.match(/^\/api\/(tasks|goals)$/)) && method === 'POST') return service.createTodo(m[1] as TodoKind, body.title)
  if ((m = p.match(/^\/api\/(tasks|goals)\/(\d+)$/))) {
    if (method === 'PATCH') return service.updateTodo(m[1] as TodoKind, Number(m[2]), Boolean(body.done))
    if (method === 'DELETE') return service.deleteTodo(m[1] as TodoKind, Number(m[2]))
  }

  if ((m = p.match(/^\/api\/mistakes\/(\d+)$/)) && method === 'PATCH') return service.resolveMistake(Number(m[1]), Boolean(body.resolved))

  if (p === '/api/tutor') {
    if (method === 'GET') {
      const raw = url.searchParams.get('courseId')
      return service.listTutor(raw ? Number(raw) : null)
    }
    if (method === 'POST') return service.sendTutor({ ...body, courseId: body.courseId ?? null })
    if (method === 'DELETE') return service.clearTutor()
  }

  if (method === 'POST' && p === '/api/quiz/generate') return service.generateQuiz(body.courseId, body.settings)
  if (method === 'POST' && p === '/api/quiz/submit') return service.submitQuiz(body)
  if (method === 'POST' && p === '/api/ai/test') return service.testAi(body.settings)
  if (method === 'POST' && p === '/api/ai/models') return service.listAiModels(body.settings)
  if (method === 'POST' && p === '/api/ai/complete') return service.completeAi(body.settings, body.messages ?? [], !!body.jsonMode)
  if (method === 'POST' && p === '/api/ai/stream') return service.streamAi(body.settings, body.messages ?? [], opts.signal ?? new AbortController().signal, () => {})

  throw new ApiError(`未知接口：${method} ${p}`, 404, 'NOT_FOUND')
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  try {
    return (await dispatch(path, opts)) as T
  } catch (e) {
    throw toApiError(e)
  }
}

export async function streamTutor(
  body: { courseId?: number | null; message: string; settings: ModelSettings },
  handlers: { onDelta: (delta: string) => void; onDone?: (modelLabel?: string) => void },
  signal?: AbortSignal
) {
  try {
    const { service } = await getRuntime()
    const result = await service.streamTutor({ ...body, courseId: body.courseId ?? null }, signal ?? new AbortController().signal, (delta) => handlers.onDelta(delta))
    handlers.onDone?.(result.modelLabel)
  } catch (e) {
    throw toApiError(e)
  }
}

export async function exportDatabaseFile(): Promise<Uint8Array> {
  try {
    const { repo } = await getRuntime()
    if (!repo.exportBytes) throw new AppError('VALIDATION', '当前平台不支持直接导出字节，请使用本地文件导出。')
    return await repo.exportBytes()
  } catch (e) {
    throw toApiError(e)
  }
}

export async function restoreDatabaseFile(bytes: Uint8Array): Promise<void> {
  try {
    const { repo } = await getRuntime()
    if (!repo.importBytes) throw new AppError('VALIDATION', '当前平台不支持直接导入字节，请使用本地文件恢复。')
    await repo.saveBackup()
    await repo.importBytes(bytes)
  } catch (e) {
    throw toApiError(e)
  }
}

export async function exportDatabaseFileTo(path: string): Promise<void> {
  try {
    const { repo } = await getRuntime()
    if (!repo.exportDatabaseTo) throw new AppError('VALIDATION', '当前平台不支持导出到本地文件。')
    await repo.exportDatabaseTo(path)
  } catch (e) {
    throw toApiError(e)
  }
}

export async function restoreDatabaseFileFrom(path: string): Promise<void> {
  try {
    const { repo } = await getRuntime()
    if (!repo.restoreDatabaseFrom) throw new AppError('VALIDATION', '当前平台不支持从本地文件恢复。')
    await repo.saveBackup()
    await repo.restoreDatabaseFrom(path)
  } catch (e) {
    throw toApiError(e)
  }
}
