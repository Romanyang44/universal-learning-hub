import { extractJson, label, redactKey, TUTOR_SYSTEM, validateBaseUrl } from '../packages/core'
import { createOpenAiCompatibleProvider } from './ai-provider'

const provider = createOpenAiCompatibleProvider()

export { extractJson, label, redactKey, TUTOR_SYSTEM, validateBaseUrl }

export const chat = provider.chat
export const streamChat = provider.stream
export const testConnection = provider.test
export const listModels = provider.listModels
