import test from 'node:test'
import assert from 'node:assert/strict'
import { redactKey, validateBaseUrl } from '../server/ai'

test('redactKey 替换消息中的 key', () => {
  const key = 'sk-test-secret-123456'
  assert.equal(redactKey(`错误：${key} 无效`, key), '错误：*** 无效')
  assert.equal(redactKey('消息含 sk-test-secret-123456', key), '消息含 ***')
  assert.equal(redactKey('无密钥', key), '无密钥')
  assert.equal(redactKey('无密钥', undefined), '无密钥')
  assert.equal(redactKey('abc 短 key 不替换', 'abc'), 'abc 短 key 不替换')
})

test('validateBaseUrl 仅允许 https 或本机 http', () => {
  assert.equal(validateBaseUrl('https://api.example.com/v1/'), 'https://api.example.com/v1')
  assert.equal(validateBaseUrl('http://localhost:11434/v1'), 'http://localhost:11434/v1')
  assert.equal(validateBaseUrl('http://127.0.0.1:11434/v1'), 'http://127.0.0.1:11434/v1')
  assert.throws(() => validateBaseUrl('http://api.example.com'), /https/)
  assert.throws(() => validateBaseUrl('file:///etc/passwd'))
  assert.throws(() => validateBaseUrl(''), /还没有配置模型/)
})

test('AI 调用失败时错误消息不回显 API Key', async () => {
  const { chat } = await import('../server/ai')
  const key = 'sk-super-secret-key-abcdef'
  const settings = { provider: '自定义', baseUrl: 'https://api.example.com/v1', model: 'm', apiKey: key }
  const realFetch = globalThis.fetch
  try {
    globalThis.fetch = (async () => { throw new Error(`connect failed ${key}`) }) as typeof fetch
    await assert.rejects(() => chat(settings, [{ role: 'user', content: 'hi' }]), (e: Error) => {
      assert.ok(!e.message.includes(key), e.message)
      return true
    })
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: `invalid key ${key}` } }), { status: 401 })) as typeof fetch
    await assert.rejects(() => chat(settings, [{ role: 'user', content: 'hi' }]), (e: Error) => {
      assert.ok(!e.message.includes(key), e.message)
      assert.ok(e.message.includes('401'))
      return true
    })
    globalThis.fetch = (async () => new Response(`upstream error for ${key}`, { status: 500 })) as typeof fetch
    await assert.rejects(() => chat(settings, [{ role: 'user', content: 'hi' }]), (e: Error) => {
      assert.ok(!e.message.includes(key), e.message)
      return true
    })
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: { code: 500, key } } }), { status: 502 })) as typeof fetch
    await assert.rejects(() => chat(settings, [{ role: 'user', content: 'hi' }]), (e: Error) => {
      assert.ok(e.message.includes('502'), e.message)
      assert.ok(!e.message.includes('split is not a function'), e.message)
      assert.ok(!e.message.includes(key), e.message)
      return true
    })
  } finally {
    globalThis.fetch = realFetch
  }
})
