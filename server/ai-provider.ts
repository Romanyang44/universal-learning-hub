import { AppError, label, openAiDelta, redactKey, validateBaseUrl } from '../packages/core'
import type { AiProvider, ChatMessage, ModelSettings } from '../packages/core'

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

function endpoint(base: string, path: string) {
  return base.endsWith('/v1') ? base + path : base + '/v1' + path
}

function baseUrlOf(settings: ModelSettings) {
  try {
    return validateBaseUrl(settings.baseUrl)
  } catch (e) {
    throw new AppError('VALIDATION', e instanceof Error ? e.message : String(e), { cause: e })
  }
}

function headersOf(settings: ModelSettings) {
  return {
    'Content-Type': 'application/json',
    ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
  }
}

function checkKey(settings: ModelSettings, base: string) {
  if (!settings.apiKey && !base.includes('localhost') && !base.includes('127.0.0.1')) {
    throw new AppError('VALIDATION', '还没有填 API Key：请先在 AI 导师页点模型按钮，填入你自己的 API Key 并保存。')
  }
}

async function request(fetchImpl: FetchLike, settings: ModelSettings, path: string, init: RequestInit, signal?: AbortSignal) {
  const base = baseUrlOf(settings)
  checkKey(settings, base)
  const timeout = AbortSignal.timeout(120000)
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
  try {
    return await fetchImpl(endpoint(base, path), { ...init, signal: combined, headers: { ...headersOf(settings), ...(init.headers || {}) } })
  } catch (e) {
    if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError')
    const reason = timeout.aborted
      ? '请求超时（120 秒）'
      : (e as { cause?: { message?: string }; message?: string })?.cause?.message || (e as Error)?.message || (typeof e === 'string' && e ? e : '网络错误')
    throw new AppError('AI_UPSTREAM', redactKey(`连不上模型接口（${base}）：${reason}。请检查地址、网络，或本机 Ollama 是否已启动。`, settings.apiKey), { cause: e })
  }
}

async function errorFrom(res: Response, apiKey?: string) {
  const text = await res.text()
  let json: { error?: { message?: unknown } } | null = null
  try {
    json = JSON.parse(text)
  } catch {}
  const rawMsg = typeof json?.error?.message === 'string' ? json.error.message : text.slice(0, 300)
  const msg = redactKey(rawMsg, apiKey)
  if (res.status === 401 || res.status === 403) return new AppError('AI_UPSTREAM', `API Key 无效或无权限（${res.status}）：${msg}`)
  if (res.status === 404) return new AppError('AI_UPSTREAM', `接口或模型不存在（404）：请检查 Base URL 和模型名。${msg}`)
  if (res.status === 429) return new AppError('AI_UPSTREAM', `请求太频繁或额度不足（429）：${msg}`)
  return new AppError('AI_UPSTREAM', `模型接口返回错误（${res.status}）：${msg}`)
}

async function call(fetchImpl: FetchLike, settings: ModelSettings, path: string, init: RequestInit) {
  const res = await request(fetchImpl, settings, path, init)
  if (!res.ok) throw await errorFrom(res, settings.apiKey)
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new AppError('AI_UPSTREAM', '模型接口返回了无法解析的内容，请重试。')
  }
}

async function chat(fetchImpl: FetchLike, settings: ModelSettings, messages: ChatMessage[], jsonMode = false): Promise<string> {
  if (!settings.model) throw new AppError('VALIDATION', '还没有选模型：请先在 AI 导师页点模型按钮完成配置。')
  const body: Record<string, unknown> = { model: settings.model, messages, temperature: 0.7 }
  if (jsonMode) body.response_format = { type: 'json_object' }
  try {
    const j = await call(fetchImpl, settings, '/chat/completions', { method: 'POST', body: JSON.stringify(body) })
    const c = j?.choices?.[0]?.message?.content
    if (!c) throw new AppError('AI_UPSTREAM', '模型没有返回内容，请重试。')
    return c
  } catch (e) {
    if (jsonMode && /response_format|json/i.test(e instanceof Error ? e.message : String(e))) {
      delete body.response_format
      const j = await call(fetchImpl, settings, '/chat/completions', { method: 'POST', body: JSON.stringify(body) })
      const c = j?.choices?.[0]?.message?.content
      if (!c) throw new AppError('AI_UPSTREAM', '模型没有返回内容，请重试。')
      return c
    }
    throw e
  }
}

async function* stream(fetchImpl: FetchLike, settings: ModelSettings, messages: ChatMessage[], signal?: AbortSignal): AsyncIterable<string> {
  if (!settings.model) throw new AppError('VALIDATION', '还没有选模型：请先在 AI 导师页点模型按钮完成配置。')
  const res = await request(fetchImpl, settings, '/chat/completions', { method: 'POST', body: JSON.stringify({ model: settings.model, messages, temperature: 0.7, stream: true }) }, signal)
  if (!res.ok) throw await errorFrom(res, settings.apiKey)
  if (!res.body) throw new AppError('AI_UPSTREAM', '模型没有返回内容，请重试。')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let sep = buffer.indexOf('\n\n')
      while (sep >= 0) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        for (const line of block.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue
          const data = line.slice(5).trimStart()
          if (data === '[DONE]') return
          const delta = openAiDelta(data)
          if (delta) yield delta
        }
        sep = buffer.indexOf('\n\n')
      }
    }
  } catch (e) {
    if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError')
    if (e instanceof AppError) throw e
    throw new AppError('AI_UPSTREAM', redactKey(`模型流式响应中断：${e instanceof Error ? e.message : '未知错误'}`, settings.apiKey), { cause: e })
  } finally {
    reader.releaseLock()
  }
}

async function test(fetchImpl: FetchLike, settings: ModelSettings) {
  const reply = await chat(fetchImpl, settings, [{ role: 'user', content: '只回复两个字：正常' }])
  return { ok: true as const, reply: reply.slice(0, 50), modelLabel: label(settings) }
}

async function listModels(fetchImpl: FetchLike, settings: ModelSettings) {
  const j = await call(fetchImpl, settings, '/models', { method: 'GET' })
  return { models: (j?.data || []).map((m: { id?: string }) => m.id).filter((id: unknown): id is string => typeof id === 'string' && !!id) }
}

export function createOpenAiCompatibleProvider(fetchImpl: FetchLike = (input, init) => globalThis.fetch(input, init)): AiProvider {
  return {
    chat: (settings, messages, jsonMode) => chat(fetchImpl, settings, messages, jsonMode),
    stream: (settings, messages, signal) => stream(fetchImpl, settings, messages, signal),
    test: (settings) => test(fetchImpl, settings),
    listModels: (settings) => listModels(fetchImpl, settings),
  }
}
