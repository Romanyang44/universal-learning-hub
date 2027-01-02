import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import type { AddressInfo } from 'node:net'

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

test('hash 路由刷新后保持当前页面，返回键回到上一页', async ({ page }) => {
  await page.getByRole('button', { name: '课程中心' }).click()
  await expect(page).toHaveURL(/#\/courses$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: '课程中心' })).toBeVisible()
  await page.goBack()
  await expect(page.getByText('已完成知识点')).toBeVisible()
})

test('数据与备份：导出 JSON、校验失败回滚与导入恢复', async ({ page }) => {
  await page.getByRole('button', { name: '数据与备份' }).click()
  await expect(page.getByRole('heading', { name: '数据与备份' })).toBeVisible()

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 JSON 备份' }).click()])
  const filePath = await download.path()
  const exported = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  expect(exported.version).toBe(1)
  expect(exported.tables.lessons).toHaveLength(182)
  await expect(page.getByText(/已导出 JSON 备份/)).toBeVisible()

  page.on('dialog', (dialog) => void dialog.accept())
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 2, tables: {} })) })
  await expect(page.getByText('已选择：bad.json')).toBeVisible()
  await expect(page.getByText(/导入数据格式不正确/)).toBeVisible()

  await page.locator('input[type="file"]').first().setInputFiles(filePath)
  await expect(page.getByText(/导入成功/)).toBeVisible()
  await expect(page.getByText(/backups\/before-import-/)).toBeVisible()

  const [dbDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出数据库文件（.db）' }).click()])
  const dbPath = await dbDownload.path()
  const header = fs.readFileSync(dbPath).subarray(0, 15).toString()
  expect(header).toBe('SQLite format 3')
  await page.locator('input[type="file"]').nth(1).setInputFiles(dbPath)
  await expect(page.getByText('数据库恢复成功。')).toBeVisible()

  await page.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('heading', { name: '数据与备份' })).toBeHidden()
})

test('移动端视口：底部导航、安全区布局与无横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByText('已完成知识点')).toBeVisible()
  const nav = page.locator('nav.app-bottom-nav')
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('button', { name: '课程' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await nav.getByRole('button', { name: '课程' }).click()
  await expect(page.getByRole('heading', { name: '课程中心' })).toBeVisible()
})

test('PWA manifest/Service Worker 与离线本地流程，AI 离线给出提示', async ({ page, context }) => {
  await expect(page.getByText('已完成知识点')).toBeVisible()
  const manifestRes = await page.request.get('/manifest.webmanifest')
  expect(manifestRes.ok()).toBe(true)
  const manifest = await manifestRes.json()
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)

  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 15000 })
  await page.reload()
  await expect(page.getByText('已完成知识点')).toBeVisible()
  await page.waitForFunction(
    async () => {
      const keys = await caches.keys()
      const key = keys.find((k) => k.startsWith('ulh-shell-'))
      if (!key) return false
      const cache = await caches.open(key)
      const reqs = await cache.keys()
      return reqs.length >= 8 && reqs.some((r) => r.url.includes('sqlite3')) && reqs.some((r) => r.url.includes('db.worker'))
    },
    undefined,
    { timeout: 15000 }
  )

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('已完成知识点')).toBeVisible()
  await expect(page.getByText(/当前处于离线状态/)).toBeVisible()

  await page.getByPlaceholder('新任务，回车添加').fill('离线任务')
  await page.getByPlaceholder('新任务，回车添加').press('Enter')
  await expect(page.getByText('离线任务')).toBeVisible()

  await page.getByRole('button', { name: 'AI 导师' }).click()
  await page.getByPlaceholder('输入问题，Ctrl+Enter 发送').fill('测试离线')
  await page.getByRole('button', { name: '发送' }).click()
  await expect(page.getByText(/AI 功能暂不可用/)).toBeVisible()
  await context.setOffline(false)
})

test('AI 导师 SSE 流式输出并可停止生成', async ({ page }) => {
  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      req.resume()
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
        res.write('data: {"choices":[{"delta":{"content":"第一段"}}]}\n\n')
        const timer = setInterval(() => {
          if (res.writableEnded) return
          res.write('data: {"choices":[{"delta":{"content":"第二段"}}]}\n\n')
        }, 3000)
        res.on('close', () => clearInterval(timer))
      })
      return
    }
    res.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as AddressInfo).port
  try {
    await page.getByRole('button', { name: /deepseek/i }).click()
    const modal = page.locator('.fixed.inset-0')
    await modal.locator('select').selectOption({ label: '自定义' })
    await modal.getByPlaceholder('https://api.deepseek.com').fill(`http://localhost:${port}/v1`)
    await modal.getByPlaceholder('deepseek-v4-flash').fill('mock-model')
    await modal.getByPlaceholder('sk-...').fill('sk-e2e-mock-key')
    await modal.getByRole('button', { name: '保存' }).click()
    await expect(page.getByRole('heading', { name: 'AI 模型设置' })).toBeHidden()

    await page.getByRole('button', { name: 'AI 导师' }).click()
    await page.getByRole('button', { name: '给我出 3 道练习题并检查答案' }).click()
    await expect(page.getByPlaceholder('输入问题，Ctrl+Enter 发送')).toHaveValue('给我出 3 道练习题并检查答案')
    await page.getByPlaceholder('输入问题，Ctrl+Enter 发送').fill('你好')
    await page.getByRole('button', { name: '发送' }).click()
    await expect(page.getByText('第一段')).toBeVisible()
    const stop = page.getByRole('button', { name: '停止生成' })
    await stop.click()
    await expect(stop).toBeHidden()
    await page.waitForTimeout(600)
    await expect(page.getByText('第二段')).toBeHidden()
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }
})
