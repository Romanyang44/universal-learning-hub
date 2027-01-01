import { test, expect } from '@playwright/test'

async function waitSpike(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => Boolean((window as unknown as { spike?: unknown }).spike))
}

function call(page: import('@playwright/test').Page, type: string, args: unknown = {}) {
  return page.evaluate(({ type, args }) => (window as unknown as { spike: { call: (t: string, a: unknown) => Promise<unknown> } }).spike.call(type, args), { type, args })
}

async function tryCall(page: import('@playwright/test').Page, type: string, args: unknown = {}) {
  try {
    return { ok: true as const, result: await call(page, type, args) }
  } catch (e) {
    const err = e as { name?: string; message?: string }
    return { ok: false as const, error: { name: err?.name, message: err?.message } }
  }
}

async function tryCallTimed(page: import('@playwright/test').Page, type: string, args: unknown, ms: number) {
  try {
    const result = await page.evaluate(
      async ({ type, args, ms }) => {
        const spike = (window as unknown as { spike: { call: (t: string, a: unknown) => Promise<unknown> } }).spike
        return await Promise.race([spike.call(type, args), new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), ms))])
      },
      { type, args, ms }
    )
    return { ok: true as const, result }
  } catch (e) {
    const err = e as { name?: string; message?: string }
    return { ok: false as const, error: { name: err?.name, message: err?.message } }
  }
}

async function runMode(page: import('@playwright/test').Page, mode: 'sahpool' | 'opfs', file: string) {
  const caps = await page.evaluate(() => (window as unknown as { spike: { capabilities: () => Promise<unknown> } }).spike.capabilities())
  const init = await tryCall(page, 'init', { mode, file, wipe: true })
  if (!init.ok) return { mode, caps, init }
  const migrated = await call(page, 'migrate')
  const seeded = await call(page, 'seed')
  const facts = await call(page, 'facts')
  const fts = await call(page, 'fts')
  const txn = await call(page, 'transactionRollback')
  const fk = await call(page, 'fkCascade')
  const perf = await call(page, 'perf')
  const exportImport = await tryCall(page, 'exportImport')

  await call(page, 'exec', { sql: 'INSERT OR REPLACE INTO spike_meta(key,value) VALUES(?,?)', params: ['marker', `persist-${mode}`] })
  const beforeReload = await call(page, 'query', { sql: "SELECT value FROM spike_meta WHERE key='marker'" })
  await page.reload()
  await waitSpike(page)
  const reinit = await tryCall(page, 'init', { mode, file })
  let migrationIdempotent: unknown = null
  let afterReload: unknown = null
  if (reinit.ok) {
    migrationIdempotent = await call(page, 'migrate')
    afterReload = await call(page, 'query', { sql: "SELECT value FROM spike_meta WHERE key='marker'" })
  }

  const p2 = await page.context().newPage()
  await p2.goto(page.url())
  await waitSpike(p2)
  const p2Init = await tryCallTimed(p2, 'init', { mode, file }, 8000)
  let p2Write: Awaited<ReturnType<typeof tryCallTimed>> | null = null
  let mainSeesP2: unknown = null
  if (p2Init.ok) {
    p2Write = await tryCallTimed(p2, 'exec', { sql: 'INSERT OR REPLACE INTO spike_meta(key,value) VALUES(?,?)', params: ['p2', 'written-by-tab2'] }, 8000)
    if (p2Write.ok) mainSeesP2 = await tryCallTimed(page, 'query', { sql: "SELECT value FROM spike_meta WHERE key='p2'" }, 8000)
  }
  await p2.close()

  return {
    mode,
    caps,
    init: init.result,
    migrated,
    seeded,
    facts,
    fts,
    txn,
    fk,
    perf,
    exportImport,
    persistence: { beforeReload, reinit, migrationIdempotent, afterReload },
    multiTab: { p2Init, p2Write, mainSeesP2 },
  }
}

test('SAH pool：能力、迁移复用、种子导入、FTS5、事务、外键、导出恢复、持久化与多标签', async ({ page }) => {
  await page.goto('/')
  await waitSpike(page)
  const result = await runMode(page, 'sahpool', '/spike-sah.db')
  console.log('SPIKE_SAH', JSON.stringify(result, null, 2))
  expect(result.init).toBeTruthy()
  expect((result.facts as { counts: Record<string, number> }).counts).toEqual({ courses: 5, stages: 29, lessons: 182, labs: 11, activity: 4 })
  expect((result.fts as { matches: unknown[] }).matches).toHaveLength(1)
  expect(result.txn).toEqual({ before: 0, afterRollback: 0, afterCommit: 1 })
  expect(result.fk).toMatchObject({ before: { stages: 1, lessons: 1 }, after: { stages: 0, lessons: 0 }, foreignKeys: 1 })
})

test('标准 opfs VFS（COOP/COEP 跨源隔离）：核心流程、持久化与多标签', async ({ page }) => {
  await page.goto('/')
  await waitSpike(page)
  const result = await runMode(page, 'opfs', '/spike-opfs.db')
  console.log('SPIKE_OPFS', JSON.stringify(result, null, 2))
  expect(result.init).toBeTruthy()
})

test('无 COOP/COEP：能力探测 + sahpool 与 opfs 表现', async ({ page }) => {
  await page.goto('http://127.0.0.1:8902/')
  await waitSpike(page)
  const caps = await page.evaluate(() => (window as unknown as { spike: { capabilities: () => Promise<unknown> } }).spike.capabilities())
  const sah = await tryCallTimed(page, 'init', { mode: 'sahpool', file: '/noiso-sah.db' }, 10000)
  let sahDetails: unknown = null
  if (sah.ok) {
    sahDetails = {
      migrate: await tryCall(page, 'migrate'),
      seed: await tryCall(page, 'seed'),
      facts: await tryCall(page, 'facts'),
    }
  }
  const opfs = await tryCallTimed(page, 'init', { mode: 'opfs', file: '/noiso-opfs.db' }, 10000)
  const result = { caps, sah, sahDetails, opfs }
  console.log('SPIKE_NO_ISO', JSON.stringify(result, null, 2))
  expect((caps as { crossOriginIsolated: boolean }).crossOriginIsolated).toBe(false)
})
