import { parseSseBlock } from '../../packages/core'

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

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { body, ...rest } = opts
  const r = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...rest,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    const err = (j as { error?: { code?: string; message?: string } | string }).error
    const message = typeof err === 'string' ? err : err?.message || `请求失败 ${r.status}`
    throw new ApiError(message, r.status, typeof err === 'object' ? err?.code : undefined)
  }
  return j as T
}

export async function streamTutor(body: unknown, handlers: { onDelta: (delta: string) => void; onDone?: (modelLabel?: string) => void }, signal?: AbortSignal) {
  const res = await fetch('/api/tutor/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    const j = await res.json().catch(() => ({}))
    const err = (j as { error?: { code?: string; message?: string } }).error
    throw new ApiError(err?.message || `请求失败 ${res.status}`, res.status, err?.code)
  }
  const reader = res.body?.getReader()
  if (!reader) throw new ApiError('当前环境不支持流式响应')
  const decoder = new TextDecoder()
  let buffer = ''
  const handle = (block: string) => {
    const parsed = parseSseBlock(block)
    if (!parsed || parsed.data === '[DONE]') return
    let msg: { delta?: string; done?: boolean; modelLabel?: string; error?: { code?: string; message?: string } }
    try {
      msg = JSON.parse(parsed.data)
    } catch {
      return
    }
    if (msg.delta) handlers.onDelta(msg.delta)
    if (msg.done) handlers.onDone?.(msg.modelLabel)
    if (msg.error) throw new ApiError(msg.error.message || '生成失败', 502, msg.error.code)
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx = buffer.indexOf('\n\n')
      while (idx >= 0) {
        const block = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        handle(block)
        idx = buffer.indexOf('\n\n')
      }
    }
    if (buffer.trim()) handle(buffer)
  } catch (e) {
    await reader.cancel().catch(() => {})
    throw e
  } finally {
    reader.releaseLock()
  }
}
