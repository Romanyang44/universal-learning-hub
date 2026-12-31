export interface ModelSettings {
  provider?: string
  baseUrl?: string
  model?: string
  apiKey?: string
}
export function redactKey(msg: string, apiKey?: unknown) {
  const key = typeof apiKey === 'string' ? apiKey : ''
  return key.length >= 4 ? msg.split(key).join('***') : msg
}
export const TUTOR_SYSTEM = `你是一位耐心的 AI 导师。用简体中文教学。教学风格：先原理后应用；术语用大白话解释；给真实例子和代码/命令示例；复杂概念可用文字图示；一次只讲一个知识单元；每个知识点配练习；不要直接给出全部答案，先提问检查理解，根据回答调整难度；针对薄弱点安排复习。假设学习者从基础学起。涉及 Linux 实验优先 Ubuntu 24.04 虚拟机，危险命令（删除、分区、格式化、改系统配置）先说明风险；网络实验仅限本人拥有或已获授权的环境。`

export function validateBaseUrl(raw?: string): string {
  if (!raw) throw new Error('还没有配置模型：请先在 AI 导师页点模型按钮，填入你自己的 API Key 并保存。')
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new Error('接口地址格式不对，请检查 Base URL。')
  }
  const local = ['localhost', '127.0.0.1', '::1'].includes(u.hostname)
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw new Error('接口地址必须是 https（本机 Ollama 可用 http://localhost）。')
  return raw.replace(/\/+$/, '')
}
function endpoint(base: string, path: string) {
  return base.endsWith('/v1') ? base + path : base + '/v1' + path
}
async function call(settings: ModelSettings, path: string, init: RequestInit) {
  const base = validateBaseUrl(settings.baseUrl)
  if (!settings.apiKey && !base.includes('localhost') && !base.includes('127.0.0.1')) throw new Error('还没有填 API Key：请先在 AI 导师页点模型按钮，填入你自己的 API Key 并保存。')
  let res: Response
  try {
    res = await fetch(endpoint(base, path), {
      ...init,
      signal: AbortSignal.timeout(120000),
      headers: { 'Content-Type': 'application/json', ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}), ...(init.headers || {}) },
    })
  } catch (e: any) {
    throw new Error(redactKey(`连不上模型接口（${base}）：${e?.cause?.message || e?.message || '网络错误'}。请检查地址、网络，或本机 Ollama 是否已启动。`, settings.apiKey), { cause: e })
  }
  const text = await res.text()
  let json: any = null
  try {
    json = JSON.parse(text)
  } catch {}
  if (!res.ok) {
    const rawMsg = typeof json?.error?.message === 'string' ? json.error.message : text.slice(0, 300)
    const msg = redactKey(rawMsg, settings.apiKey)
    if (res.status === 401 || res.status === 403) throw new Error(`API Key 无效或无权限（${res.status}）：${msg}`)
    if (res.status === 404) throw new Error(`接口或模型不存在（404）：请检查 Base URL 和模型名。${msg}`)
    if (res.status === 429) throw new Error(`请求太频繁或额度不足（429）：${msg}`)
    throw new Error(`模型接口返回错误（${res.status}）：${msg}`)
  }
  return json
}
export async function chat(settings: ModelSettings, messages: { role: string; content: string }[], jsonMode = false): Promise<string> {
  if (!settings.model) throw new Error('还没有选模型：请先在 AI 导师页点模型按钮完成配置。')
  const body: any = { model: settings.model, messages, temperature: 0.7 }
  if (jsonMode) body.response_format = { type: 'json_object' }
  try {
    const j = await call(settings, '/chat/completions', { method: 'POST', body: JSON.stringify(body) })
    const c = j?.choices?.[0]?.message?.content
    if (!c) throw new Error('模型没有返回内容，请重试。')
    return c
  } catch (e: any) {
    if (jsonMode && /response_format|json/i.test(e.message)) {
      delete body.response_format
      const j = await call(settings, '/chat/completions', { method: 'POST', body: JSON.stringify(body) })
      return j?.choices?.[0]?.message?.content || ''
    }
    throw e
  }
}
export function extractJson(s: string): any {
  const cleaned = s.replace(/```json|```/g, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {}
  const a = cleaned.indexOf('{'),
    b = cleaned.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(cleaned.slice(a, b + 1))
  throw new Error('模型返回的不是有效 JSON，请重试一次。')
}
export async function testConnection(settings: ModelSettings) {
  const reply = await chat(settings, [{ role: 'user', content: '只回复两个字：正常' }])
  return { ok: true, reply: reply.slice(0, 50), modelLabel: label(settings) }
}
export async function listModels(settings: ModelSettings) {
  const j = await call(settings, '/models', { method: 'GET' })
  return { models: (j?.data || []).map((m: any) => m.id).filter(Boolean) }
}
export function label(s: ModelSettings) {
  return s.provider && s.model ? `${s.provider} · ${s.model}` : s.model || '未配置模型'
}
