import { useState } from 'react'
import type { ModelSettings } from '../../packages/core'
import { PRESETS } from '../config/models'
import { getRememberedKey, saveRememberedKey } from '../lib/key-store'

const SETTINGS_KEY = 'ulh-model-settings'

export function loadSettings(): ModelSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
    const remembered = getRememberedKey() || ''
    if (saved && 'apiKey' in saved) {
      const { apiKey: savedKey, ...rest } = saved
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(rest))
      return { ...rest, apiKey: remembered || savedKey || '' }
    }
    return { ...(saved || PRESETS[0]), apiKey: remembered }
  } catch {
    return { ...PRESETS[0], apiKey: '' }
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<ModelSettings>(loadSettings)
  const save = async (value: ModelSettings, remember: boolean) => {
    setSettings(value)
    const { apiKey, ...rest } = value
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(rest))
    await saveRememberedKey(remember && apiKey ? apiKey : null)
  }
  return [settings, save] as const
}
