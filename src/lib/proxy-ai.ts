import { AppError, parseSseBlock } from '../../packages/core'
import type { AiProvider, ChatMessage, ErrorCode, ModelSettings } from '../../packages/core'

const ERROR_CODES = new Set<ErrorCode>(['NOT_FOUND', 'VALIDATION', 'CONFLICT', 'AI_UPSTREAM', 'INTERNAL'])

function toAppError(error: { code?: string; message?: string } | undefined, status: number) {
  const message = error?.message || `请求失败 ${status}`
  const code = error?.code && ERROR_CODES.has(error.code as ErrorCode) ? (error.code as ErrorCode) : 'AI_UPSTREAM'
  return new AppError(code, message)
}

async function post(path: string, body: unknown, signal?: AbortSignal) {
  try {
    return await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
  } catch (e) {
    if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError')
    throw new AppError('AI_UPSTREAM', '离线或无法连接本地服务，AI 功能暂不可用；本地学习功能不受影响。', { cause: e })
  }
}

async function readError(res: Response) {
  const data = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }
  return toAppError(data.error, res.status)
}

export function createProxyAiProvider(): AiProvider {
  return {
    async chat(settings: ModelSettings, messages: ChatMessage[], jsonMode = false) {
      const res = await post('/api/ai/complete', { settings, messages, jsonMode })
      if (!res.ok) throw await readError(res)
      const data = (await res.json()) as { content: string }
      return data.content
    },

    async *stream(settings: ModelSettings, messages: ChatMessage[], signal?: AbortSignal): AsyncIterable<string> {
      const res = await post('/api/ai/stream', { settings, messages }, signal)
      if (!res.ok) throw await readError(res)
      if (!res.body) throw new AppError('AI_UPSTREAM', '当前环境不支持流式响应')
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let idx = buffer.indexOf('\n\n')
          while (idx >= 0) {
            const block = buffer.slice(0, idx)
            buffer = buffer.slice(idx + 2)
            const parsed = parseSseBlock(block)
            if (parsed && parsed.data !== '[DONE]') {
              let msg: { delta?: string; done?: boolean; error?: { code?: string; message?: string } }
              try {
                msg = JSON.parse(parsed.data)
              } catch {
                msg = {}
              }
              if (msg.error) throw toAppError(msg.error, 502)
              if (msg.delta) yield msg.delta
              if (msg.done) return
            }
            idx = buffer.indexOf('\n\n')
          }
        }
      } catch (e) {
        if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError')
        if (e instanceof AppError) throw e
        throw new AppError('AI_UPSTREAM', 'AI 流式响应中断，请重试。', { cause: e })
      } finally {
        reader.releaseLock()
      }
    },

    async test(settings: ModelSettings) {
      const res = await post('/api/ai/test', { settings })
      if (!res.ok) throw await readError(res)
      return (await res.json()) as { ok: true; reply: string; modelLabel: string }
    },

    async listModels(settings: ModelSettings) {
      const res = await post('/api/ai/models', { settings })
      if (!res.ok) throw await readError(res)
      return (await res.json()) as { models: string[] }
    },
  }
}
