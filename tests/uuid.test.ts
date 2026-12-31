import { test, expect } from 'vitest'
import { uuidv7 } from '../server/uuid'

const V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

test('uuidv7 格式、版本/变体位正确', () => {
  for (let i = 0; i < 100; i++) expect(uuidv7()).toMatch(V7)
})

test('uuidv7 唯一且时间前缀有序', () => {
  const a = uuidv7(1000)
  const b = uuidv7(2000)
  expect(a).not.toBe(b)
  expect(a < b, `${a} < ${b}`).toBe(true)
  expect(new Set(Array.from({ length: 1000 }, () => uuidv7())).size).toBe(1000)
})
