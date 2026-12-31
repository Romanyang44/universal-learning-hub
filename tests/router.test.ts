import { test, expect } from 'vitest'
import { parseHash, routeToHash } from '../src/lib/router'

test('hash 路由解析与生成：普通页面、详情页与非法路径', () => {
  expect(parseHash('')).toEqual({ name: 'home' })
  expect(parseHash('#/review')).toEqual({ name: 'review' })
  expect(parseHash('#/course/12')).toEqual({ name: 'course', id: 12 })
  expect(parseHash('#/lesson/abc')).toEqual({ name: 'home' })
  expect(parseHash('#/unknown')).toEqual({ name: 'home' })
  expect(routeToHash({ name: 'home' })).toBe('#/home')
  expect(routeToHash({ name: 'lesson', id: 176 })).toBe('#/lesson/176')
  expect(parseHash(routeToHash({ name: 'lab', id: 3 }))).toEqual({ name: 'lab', id: 3 })
})
