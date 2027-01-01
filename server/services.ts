import { createLearningService as createCoreLearningService } from '../packages/core'
import type { AiProvider, LearningService, Repository } from '../packages/core'
import { chat, listModels, streamChat, testConnection } from './ai'

const defaultAi: AiProvider = {
  chat,
  stream: streamChat,
  test: testConnection,
  listModels,
}

export interface ServerServiceOptions {
  repository: Repository
  ai?: AiProvider
  dbPath: string
  backupBeforeImport?: () => Promise<string>
}

export function createLearningService(options: ServerServiceOptions): LearningService {
  return createCoreLearningService({
    repository: options.repository,
    ai: options.ai ?? defaultAi,
    dbPath: options.dbPath,
    backupBeforeImport: options.backupBeforeImport,
  })
}
