import { AppError } from '../../packages/core'
import type { ErrorCode, Repository } from '../../packages/core'

const ERROR_CODES = new Set<ErrorCode>(['NOT_FOUND', 'VALIDATION', 'CONFLICT', 'AI_UPSTREAM', 'INTERNAL'])

export interface ClientRepository extends Repository {
  saveBackup(): Promise<string>
  exportBytes(): Promise<Uint8Array>
  importBytes(data: Uint8Array): Promise<void>
}

interface RpcResponse {
  id: number
  ok: boolean
  result?: unknown
  error?: { name?: string; message?: string; code?: string; status?: number }
}

const worker = new Worker(new URL('../workers/db.worker.ts', import.meta.url), { type: 'module' })
const pending = new Map<number, { resolve: (value: any) => void; reject: (reason: Error) => void }>()
let seq = 0

function toError(error: RpcResponse['error']): Error {
  const message = error?.message || '数据操作失败'
  if (error?.code && ERROR_CODES.has(error.code as ErrorCode)) return new AppError(error.code as ErrorCode, message)
  const err = new Error(message)
  if (error?.name) err.name = error.name
  return err
}

worker.onmessage = (event: MessageEvent<RpcResponse>) => {
  const { id, ok, result, error } = event.data
  const waiter = pending.get(id)
  if (!waiter) return
  pending.delete(id)
  if (ok) waiter.resolve(result)
  else waiter.reject(toError(error))
}

worker.onerror = (event) => {
  const err = new Error(event.message || '本地数据引擎启动失败')
  for (const waiter of pending.values()) waiter.reject(err)
  pending.clear()
}

function call(method: string, args: unknown[]): Promise<any> {
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker.postMessage({ id, method, args })
  })
}

const REPOSITORY_METHODS: (keyof Repository)[] = [
  'counts',
  'getState',
  'getCourse',
  'createCourse',
  'updateCourse',
  'deleteCourse',
  'createStage',
  'getStage',
  'createLesson',
  'addOutline',
  'getLesson',
  'updateLessonContent',
  'updateLessonStatus',
  'updateLessonReview',
  'deleteLesson',
  'getLab',
  'updateLabStatus',
  'createLab',
  'listNotes',
  'upsertNote',
  'deleteNote',
  'createTodo',
  'setTodoDone',
  'deleteTodo',
  'setMistakeResolved',
  'listTutorMessages',
  'clearTutorMessages',
  'addTutorMessage',
  'addTutorExchange',
  'logActivity',
  'lessonTitles',
  'saveQuizResults',
  'exportData',
  'importData',
]

export function createClientRepository(): ClientRepository {
  const repo = {} as ClientRepository
  for (const method of REPOSITORY_METHODS) {
    ;(repo as unknown as Record<string, unknown>)[method] = (...args: unknown[]) => call(method, args)
  }
  repo.saveBackup = () => call('saveBackup', [])
  repo.exportBytes = () => call('exportBytes', [])
  repo.importBytes = (data: Uint8Array) => call('importBytes', [data])
  return repo
}
