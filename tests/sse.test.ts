import { test, expect } from 'vitest'
import { openAiDelta, parseSseBlock } from '../packages/core/sse'

test('SSE 块解析支持 data/event/注释与多行 data', () => {
  expect(parseSseBlock('event: done\ndata: {"a":1}\n')).toEqual({ event: 'done', data: '{"a":1}' })
  expect(parseSseBlock(': keepalive\n\ndata: hello\ndata: world')).toEqual({ event: undefined, data: 'hello\nworld' })
  expect(parseSseBlock(': only comment')).toBeNull()
})

test('OpenAI 增量解析忽略非内容块与非法 JSON', () => {
  expect(openAiDelta('{"choices":[{"delta":{"content":"你好"}}]}')).toBe('你好')
  expect(openAiDelta('{"choices":[{"delta":{}}]}')).toBeNull()
  expect(openAiDelta('not json')).toBeNull()
})
