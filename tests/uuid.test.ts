import test from 'node:test'
import assert from 'node:assert/strict'
import { uuidv7 } from '../server/uuid'

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

test('uuidv7 格式与版本/变体位正确', () => {
  for (let i = 0; i < 100; i++) assert.match(uuidv7(), V7)
})

test('uuidv7 唯一且时间前缀递增', () => {
  const a = uuidv7(1000)
  const b = uuidv7(2000)
  assert.notEqual(a, b)
  assert.ok(a < b, `${a} < ${b}`)
  const set = new Set(Array.from({ length: 1000 }, () => uuidv7()))
  assert.equal(set.size, 1000)
})
