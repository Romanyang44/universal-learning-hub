const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (reason: Error) => void }>()
let seq = 0

worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: { name?: string; message?: string } }>) => {
  const waiter = pending.get(event.data.id)
  if (!waiter) return
  pending.delete(event.data.id)
  if (event.data.ok) waiter.resolve(event.data.result)
  else {
    const err = new Error(event.data.error?.message || 'worker error')
    if (event.data.error?.name) err.name = event.data.error.name
    waiter.reject(err)
  }
}

worker.onerror = (event) => {
  const err = new Error(event.message || 'worker failed')
  for (const waiter of pending.values()) waiter.reject(err)
  pending.clear()
}

function call(type: string, args: unknown = {}): Promise<unknown> {
  const id = ++seq
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    worker.postMessage({ id, type, args })
  })
}

async function capabilities() {
  const estimate = typeof navigator.storage?.estimate === 'function' ? await navigator.storage.estimate() : null
  const persisted = typeof navigator.storage?.persisted === 'function' ? await navigator.storage.persisted() : null
  return {
    crossOriginIsolated: window.crossOriginIsolated,
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    atomics: typeof Atomics !== 'undefined',
    opfs: typeof navigator.storage?.getDirectory === 'function',
    worker: typeof Worker !== 'undefined',
    indexedDB: typeof indexedDB !== 'undefined',
    estimate,
    persisted,
    userAgent: navigator.userAgent,
  }
}

;(window as unknown as { spike: { call: typeof call; capabilities: typeof capabilities } }).spike = { call, capabilities }
document.getElementById('status')!.textContent = 'ready'
