import { test, expect } from 'vitest'
import { createCourseSchema, importSchema, outlineAiSchema, quizSubmitSchema, reviewSchema } from '../packages/contracts'

test('创建课程校验：空标题被拒绝，有效输入被规范化', () => {
  expect(createCourseSchema.safeParse({ title: '   ' }).success).toBe(false)
  expect(createCourseSchema.parse({ title: '  Python  ', extra: 'ignored' })).toEqual({ title: 'Python' })
})

test('复习评分仅接受四档', () => {
  expect(reviewSchema.parse({ rating: 'good' })).toEqual({ rating: 'good' })
  expect(reviewSchema.safeParse({ rating: 'perfect' }).success).toBe(false)
})

test('quiz 提交校验题面、答案数组与未作答 -1', () => {
  const valid = quizSubmitSchema.safeParse({
    courseId: 1,
    questions: [{ question: '1+1', options: ['1', '2'], answer: 1 }],
    answers: [-1],
  })
  expect(valid.success).toBe(true)
  expect(quizSubmitSchema.safeParse({ courseId: 1, questions: [{ question: 'x', options: ['a'], answer: 0 }], answers: [0] }).success).toBe(false)
  expect(quizSubmitSchema.safeParse({ courseId: 1, questions: [], answers: [] }).success).toBe(false)
  expect(quizSubmitSchema.safeParse({ courseId: 1, questions: [{ question: 'x', options: ['a', 'b'], answer: 2 }], answers: [0] }).success).toBe(false)
  expect(quizSubmitSchema.safeParse({ courseId: 1, questions: [{ question: 'x', options: ['a', 'b'], answer: 0 }], answers: [0, 1] }).success).toBe(false)
})

test('大纲 AI 输出校验要求阶段标题', () => {
  expect(outlineAiSchema.safeParse({ stages: [{ title: '基础', lessons: ['A'] }] }).success).toBe(true)
  expect(outlineAiSchema.safeParse({ stages: [{ title: '', lessons: [] }] }).success).toBe(false)
  expect(outlineAiSchema.safeParse({}).success).toBe(false)
})

test('导入格式校验保留行内未知字段交由仓储检查', () => {
  const parsed = importSchema.parse({ version: 1, tables: { courses: [{ id: 1, evil: 1 }] } })
  expect(parsed.tables.courses[0].evil).toBe(1)
  expect(importSchema.safeParse({ version: 2, tables: {} }).success).toBe(false)
})
