import { test, expect } from 'vitest'
import { reviewSchedule, gradeQuiz, weekActivity, learningOverview, isDue } from '../src/lib/learning'

const DAY = 86400000

test('SRS：四档评分步进、掌握度与下次复习时间', () => {
  const now = Date.UTC(2026, 0, 1, 0, 0, 0)

  const again = reviewSchedule(3, 'again', now)
  expect(again.step).toBe(0)
  expect(again.days).toBe(0.04)
  expect(again.mastery).toBe(0)
  expect(again.nextReviewAt).toBe(new Date(now + 0.04 * DAY).toISOString())

  const hard = reviewSchedule(2, 'hard', now)
  expect(hard.step).toBe(2)
  expect(hard.days).toBe(3.5)
  expect(hard.mastery).toBe(3)

  const good = reviewSchedule(2, 'good', now)
  expect(good.step).toBe(3)
  expect(good.days).toBe(15)
  expect(good.mastery).toBe(4)

  const easy = reviewSchedule(2, 'easy', now)
  expect(easy.step).toBe(4)
  expect(easy.days).toBe(30)
  expect(easy.mastery).toBe(5)

  expect(reviewSchedule(null, 'good', now)).toEqual({ step: 1, mastery: 2, days: 3, nextReviewAt: new Date(now + 3 * DAY).toISOString() })
  expect(reviewSchedule(undefined, 'easy', now).step).toBe(2)
})

test('SRS：步进与掌握度边界封顶', () => {
  expect(reviewSchedule(5, 'good')).toMatchObject({ step: 5, mastery: 5, days: 60 })
  expect(reviewSchedule(5, 'easy')).toMatchObject({ step: 5, mastery: 5, days: 60 })
  expect(reviewSchedule(4, 'easy')).toMatchObject({ step: 5, mastery: 5, days: 60 })
  expect(reviewSchedule(5, 'again')).toMatchObject({ step: 0, mastery: 0, days: 0.04 })
})

test('判分：正确/错误/未作答与得分', () => {
  const questions = [
    { question: 'q1', options: ['a', 'b', 'c', 'd'], answer: 0, explanation: 'e1' },
    { question: 'q2', options: ['a', 'b', 'c', 'd'], answer: 1 },
    { question: 'q3', options: ['a', 'b', 'c', 'd'], answer: 3 },
  ]
  const r = gradeQuiz(questions, [0, 0])
  expect(r.correct).toBe(1)
  expect(r.total).toBe(3)
  expect(r.score).toBeCloseTo(100 / 3)
  expect(r.wrong.map((w) => [w.question, w.userAnswer])).toEqual([
    ['q2', 0],
    ['q3', undefined],
  ])
  expect(gradeQuiz([], []).score).toBe(0)
  expect(gradeQuiz(questions, [0, 1, 3])).toMatchObject({ correct: 3, total: 3, score: 100, wrong: [] })
})

test('学习统计：本周按天计数并排除建课记录', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0)
  const activity = [
    { kind: 'lesson', createdAt: new Date(2026, 11, 28, 9, 0, 0).toISOString() },
    { kind: 'course', createdAt: new Date(2026, 11, 28, 10, 0, 0).toISOString() },
    { kind: 'lesson', createdAt: new Date(2026, 11, 27, 23, 0, 0).toISOString() },
    { kind: 'quiz', createdAt: new Date(2026, 11, 30, 8, 0, 0).toISOString() },
    { kind: 'lab', createdAt: new Date(2027, 0, 3, 20, 0, 0).toISOString() },
    { kind: 'lesson', createdAt: new Date(2027, 0, 4, 0, 0, 0).toISOString() },
  ]
  expect(weekActivity(activity, now)).toEqual([
    { d: '周一', n: 1 },
    { d: '周二', n: 0 },
    { d: '周三', n: 1 },
    { d: '周四', n: 0 },
    { d: '周五', n: 0 },
    { d: '周六', n: 0 },
    { d: '周日', n: 1 },
  ])
})

test('学习总览：完成数、到期复习、错题与进行中课程', () => {
  const now = new Date('2026-12-31T12:00:00.000Z')
  const lessons = [
    { status: 'done', nextReviewAt: '2026-12-30T00:00:00.000Z' },
    { status: 'done', nextReviewAt: '2027-01-01T00:00:00.000Z' },
    { status: 'done', nextReviewAt: null },
    { status: 'learning', nextReviewAt: '2026-12-01T00:00:00.000Z' },
    { status: 'todo', nextReviewAt: null },
  ]
  expect(isDue(lessons[0], now)).toBe(true)
  expect(isDue(lessons[1], now)).toBe(false)
  expect(isDue(lessons[3], now)).toBe(false)
  expect(
    learningOverview(
      {
        lessons,
        mistakes: [{ resolved: 0 }, { resolved: 1 }, {}],
        courses: [{ status: 'active' }, { status: 'archived' }, { status: 'active' }],
      },
      now
    )
  ).toEqual({ total: 5, done: 3, due: 1, openMistakes: 2, activeCourses: 2 })
})
