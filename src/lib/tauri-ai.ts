import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { createOpenAiCompatibleProvider } from '../../server/ai-provider'

export function createTauriAiProvider() {
  return createOpenAiCompatibleProvider((input, init) => tauriFetch(input, init))
}
