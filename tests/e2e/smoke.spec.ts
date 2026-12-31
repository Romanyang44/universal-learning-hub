import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('已完成知识点')).toBeVisible()
})

test('加载首页、主题切换与模型设置弹窗', async ({ page }) => {
  await expect(page.getByRole('button', { name: '学习首页' })).toBeVisible()

  const deepLink = await page.request.get('/some/deep/path')
  expect(deepLink.status()).toBe(200)
  expect(await deepLink.text()).toContain('id="root"')

  await page.getByRole('button', { name: '浅色模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: '深色模式' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: /deepseek/i }).click()
  await expect(page.getByRole('heading', { name: 'AI 模型设置' })).toBeVisible()
  await page.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('heading', { name: 'AI 模型设置' })).toBeHidden()
})

test('建课、加阶段和知识点、完成知识点并进入复习页', async ({ page }) => {
  await page.getByRole('button', { name: '课程中心' }).click()
  await expect(page.getByRole('heading', { name: '课程中心' })).toBeVisible()

  await page.getByRole('button', { name: '添加课程' }).click()
  await page.getByPlaceholder('课程名，如 Python').fill('E2E 冒烟课程')
  await page.getByLabel(/用 AI 生成阶段大纲/).uncheck()
  await page.getByRole('button', { name: '保存' }).click()
  await expect(page.getByText('E2E 冒烟课程', { exact: true })).toBeVisible()

  await page.getByText('E2E 冒烟课程', { exact: true }).click()
  await expect(page.getByRole('heading', { name: 'E2E 冒烟课程' })).toBeVisible()

  await page.getByPlaceholder('新增阶段名').fill('阶段一')
  await page.getByRole('button', { name: '加阶段' }).click()
  await expect(page.getByRole('heading', { name: '阶段一' })).toBeVisible()

  await page.getByPlaceholder('新增知识点').fill('知识点一')
  await page.getByRole('button', { name: '添加', exact: true }).click()
  await page.getByRole('button', { name: '知识点一' }).click()
  await expect(page.getByRole('heading', { name: '知识点一' })).toBeVisible()
  await expect(page.getByText('还没有讲解')).toBeVisible()

  await page.getByRole('button', { name: '标记完成（明天复习）' }).click()
  await expect(page.locator('span.chip', { hasText: '已完成' })).toBeVisible()

  await page.getByRole('button', { name: '复习与测试' }).click()
  await expect(page.getByRole('heading', { name: '复习与测试' })).toBeVisible()
  await expect(page.getByText(/今日待复习/)).toBeVisible()
})
