import { test, expect } from 'vitest'
import { redactKey, validateBaseUrl, extractJson } from '../server/ai'

test('redactKey 替换消息中的 key', () => {
  const key = 'sk-test-secret-123456'
  expect(redactKey(`错误：${key} 无效`, key)).toBe('错误：*** 无效')
  expect(redactKey('消息含 sk-test-secret-123456', key)).toBe('消息含 ***')
  expect(redactKey('无密钥', key)).toBe('无密钥')
  expect(redactKey('无密钥', undefined)).toBe('无密钥')
  expect(redactKey('abc 短 key 不替换', 'abc')).toBe('abc 短 key 不替换')
})

test('validateBaseUrl 仅允许 https 或本机 http', () => {
  expect(validateBaseUrl('https://api.example.com/v1/')).toBe('https://api.example.com/v1')
  expect(validateBaseUrl('http://localhost:11434/v1')).toBe('http://localhost:11434/v1')
  expect(validateBaseUrl('http://127.0.0.1:11434/v1')).toBe('http://127.0.0.1:11434/v1')
  expect(() => validateBaseUrl('http://api.example.com')).toThrow(/https/)
  expect(() => validateBaseUrl('file:///etc/passwd')).toThrow()
  expect(() => validateBaseUrl('')).toThrow(/还没有配置模型/)
})

test('extractJson 解析纯 JSON、代码块和夹带说明的 JSON', () => {
  expect(extractJson('{"a":1}')).toEqual({ a: 1 })
  expect(extractJson('```json\n{"a":[1,2]}\n```')).toEqual({ a: [1, 2] })
  expect(extractJson('结果如下：{"ok":true} 完毕')).toEqual({ ok: true })
  expect(() => extractJson('不是 JSON')).toThrow(/有效 JSON/)
})

test('AI 调用失败时错误消息不回显 API Key', async () => {
  const { chat } = await import('../server/ai')
  const key = 'sk-super-secret-key-abcdef'
  const settings = { provider: '自定义', baseUrl: 'https://api.example.com/v1', model: 'm', apiKey: key }
  const realFetch = globalThis.fetch
  const errorOf = async (): Promise<Error> => {
    try {
      await chat(settings, [{ role: 'user', content: 'hi' }])
    } catch (e) {
      return e as Error
    }
    throw new Error('expected chat to reject')
  }
  try {
    globalThis.fetch = (async () => {
      throw new Error(`connect failed ${key}`)
    }) as typeof fetch
    const err1 = await errorOf()
    expect(err1.message).not.toContain(key)

    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: `invalid key ${key}` } }), { status: 401 })) as typeof fetch
    const err2 = await errorOf()
    expect(err2.message).not.toContain(key)
    expect(err2.message).toContain('401')

    globalThis.fetch = (async () => new Response(`upstream error for ${key}`, { status: 500 })) as typeof fetch
    const err3 = await errorOf()
    expect(err3.message).not.toContain(key)

    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: { code: 500, key } } }), { status: 502 })) as typeof fetch
    const err4 = await errorOf()
    expect(err4.message).toContain('502')
    expect(err4.message).not.toContain('split is not a function')
    expect(err4.message).not.toContain(key)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('streamChat 解析 OpenAI 兼容 SSE 增量并在 [DONE] 结束', async () => {
  const { streamChat } = await import('../server/ai')
  const encoder = new TextEncoder()
  const chunks = [
    'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"好"}}]}\n\n',
    'data: [DONE]\n\n',
    'data: {"choices":[{"delta":{"content":"不应出现"}}]}\n\n',
  ]
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  const realFetch = globalThis.fetch
  try {
    globalThis.fetch = (async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })) as typeof fetch
    const settings = { provider: '自定义', baseUrl: 'https://api.example.com/v1', model: 'm', apiKey: 'sk-stream-secret-key' }
    const out: string[] = []
    for await (const delta of streamChat(settings, [{ role: 'user', content: 'hi' }])) out.push(delta)
    expect(out).toEqual(['你', '好'])
  } finally {
    globalThis.fetch = realFetch
  }
})
