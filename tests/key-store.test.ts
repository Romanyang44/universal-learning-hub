import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

const invokeMock = vi.mocked(invoke)

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
}

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
  vi.stubGlobal('localStorage', memoryStorage())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('desktop key store', () => {
  it('migrates legacy localStorage key to keyring once and strips localStorage', async () => {
    let stored: string | null = null
    invokeMock.mockImplementation(async (cmd, args?: any) => {
      if (cmd === 'get_api_key') return stored
      if (cmd === 'set_api_key') {
        stored = args.value
        return null
      }
      if (cmd === 'delete_api_key') {
        stored = null
        return null
      }
      throw new Error(`unexpected command ${cmd}`)
    })
    localStorage.setItem('ulh-model-api-key', 'sk-legacy-remembered-123')
    localStorage.setItem('ulh-model-settings', JSON.stringify({ provider: 'DeepSeek', apiKey: 'sk-legacy-embedded-999' }))

    const { initKeyStore, getRememberedKey, getKeyStoreError } = await import('../src/lib/key-store')
    await initKeyStore()

    expect(stored).toBe('sk-legacy-remembered-123')
    expect(getRememberedKey()).toBe('sk-legacy-remembered-123')
    expect(getKeyStoreError()).toBe('')
    expect(localStorage.getItem('ulh-model-api-key')).toBeNull()
    expect(JSON.parse(localStorage.getItem('ulh-model-settings') || '{}')).toEqual({ provider: 'DeepSeek' })
  })

  it('does not overwrite an existing keyring entry with legacy localStorage', async () => {
    let setCalls = 0
    invokeMock.mockImplementation(async (cmd) => {
      if (cmd === 'get_api_key') return 'sk-already-stored'
      if (cmd === 'set_api_key') {
        setCalls += 1
        return null
      }
      throw new Error(`unexpected command ${cmd}`)
    })
    localStorage.setItem('ulh-model-api-key', 'sk-old-legacy')

    const { initKeyStore, getRememberedKey } = await import('../src/lib/key-store')
    await initKeyStore()

    expect(setCalls).toBe(0)
    expect(getRememberedKey()).toBe('sk-already-stored')
    expect(localStorage.getItem('ulh-model-api-key')).toBeNull()
  })

  it('keeps legacy localStorage untouched when keyring read/write fails', async () => {
    invokeMock.mockRejectedValue('credential store unavailable')
    localStorage.setItem('ulh-model-api-key', 'sk-legacy-keep')
    localStorage.setItem('ulh-model-settings', JSON.stringify({ provider: 'DeepSeek', apiKey: 'sk-embedded-keep' }))

    const { initKeyStore, getRememberedKey, getKeyStoreError } = await import('../src/lib/key-store')
    await initKeyStore()

    expect(getKeyStoreError()).toBe('credential store unavailable')
    expect(getRememberedKey()).toBeNull()
    expect(localStorage.getItem('ulh-model-api-key')).toBe('sk-legacy-keep')
    expect(JSON.parse(localStorage.getItem('ulh-model-settings') || '{}').apiKey).toBe('sk-embedded-keep')
  })

  it('saves and deletes remembered key through keyring', async () => {
    let stored: string | null = null
    invokeMock.mockImplementation(async (cmd, args?: any) => {
      if (cmd === 'get_api_key') return stored
      if (cmd === 'set_api_key') {
        stored = args.value
        return null
      }
      if (cmd === 'delete_api_key') {
        stored = null
        return null
      }
      throw new Error(`unexpected command ${cmd}`)
    })

    const { initKeyStore, getRememberedKey, saveRememberedKey } = await import('../src/lib/key-store')
    await initKeyStore()
    await saveRememberedKey('sk-new')
    expect(stored).toBe('sk-new')
    expect(getRememberedKey()).toBe('sk-new')
    await saveRememberedKey(null)
    expect(stored).toBeNull()
    expect(getRememberedKey()).toBeNull()
  })
})
