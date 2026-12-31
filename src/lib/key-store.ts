import type { KeyStore } from '../../packages/core'

const REMEMBER_KEY = 'ulh-model-api-key'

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
