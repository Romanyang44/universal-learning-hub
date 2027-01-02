import { invoke } from '@tauri-apps/api/core'
import type { KeyStore } from '../../packages/core'
import { isTauriRuntime } from './client-db'

const REMEMBER_KEY = 'ulh-model-api-key'
const SETTINGS_KEY = 'ulh-model-settings'

export const browserKeyStore: KeyStore = {
  get() {
    try {
      return localStorage.getItem(REMEMBER_KEY)
    } catch {
      return null
    }
  },
  set(value) {
    try {
      if (value) localStorage.setItem(REMEMBER_KEY, value)
      else localStorage.removeItem(REMEMBER_KEY)
    } catch {}
  },
}

let desktopKey: string | null = null
let desktopError = ''
let desktopInitialized = false

function legacySettings(): Record<string, unknown> | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
    return saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function stripLegacyApiKey(saved: Record<string, unknown>) {
  if (!('apiKey' in saved)) return
  const { apiKey: _legacy, ...rest } = saved
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(rest))
}

export async function initKeyStore(): Promise<void> {
  if (!isTauriRuntime() || desktopInitialized) return
  desktopInitialized = true
  try {
    let stored = await invoke<string | null>('get_api_key')
    let legacyRemembered: string | null = null
    try {
      legacyRemembered = localStorage.getItem(REMEMBER_KEY)
    } catch {}
    const saved = legacySettings()
    const legacyEmbedded = typeof saved?.apiKey === 'string' && saved.apiKey ? saved.apiKey : null
    const legacy = legacyRemembered || legacyEmbedded
    if (!stored && legacy) {
      await invoke('set_api_key', { value: legacy })
      stored = legacy
    }
    if (legacyRemembered !== null) {
      try {
        localStorage.removeItem(REMEMBER_KEY)
      } catch {}
    }
    if (saved) {
      try {
        stripLegacyApiKey(saved)
      } catch {}
    }
    desktopKey = stored
  } catch (e) {
    desktopError = e instanceof Error ? e.message : String(e)
  }
}

export function getKeyStoreError(): string {
  return desktopError
}

export function getRememberedKey(): string | null {
  return isTauriRuntime() ? desktopKey : browserKeyStore.get()
}

export async function saveRememberedKey(value: string | null): Promise<void> {
  if (!isTauriRuntime()) {
    browserKeyStore.set(value)
    return
  }
  if (value) await invoke('set_api_key', { value })
  else await invoke('delete_api_key')
  desktopKey = value
  desktopError = ''
}
