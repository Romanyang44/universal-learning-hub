import Database from '@tauri-apps/plugin-sql'
import { invoke } from '@tauri-apps/api/core'
import { SqlRepository, seedDatabaseAsync } from '../../packages/core'
import type { AsyncDatabase } from '../../packages/core'
import { ACTIVITY, COURSES, LABS, STAGES } from '../../server/seed-data'
import lesson176 from '../../server/lesson176.md?raw'
import type { ClientRepository } from './client-db'
import { createSqlitePluginDatabase } from './sql-plugin-adapter'
import type { SqlPluginDatabase } from './sql-plugin-adapter'

const DB_URL = 'sqlite:learning-hub.db'

class TauriSqlRepository extends SqlRepository implements ClientRepository {
  constructor(
    db: AsyncDatabase,
    private readonly plugin: SqlPluginDatabase
  ) {
    super(db)
  }

  async saveBackup(): Promise<string> {
    const content = JSON.stringify(await this.exportData(), null, 2)
    return invoke<string>('save_internal_backup', { content })
  }

  async exportDatabaseTo(path: string): Promise<void> {
    await this.exclusive(() => invoke('export_database', { dest: path }))
  }

  async restoreDatabaseFrom(path: string): Promise<void> {
    await this.exclusive(async () => {
      await this.plugin.close(DB_URL)
      try {
        await invoke('restore_database', { src: path })
      } finally {
        await Database.load(DB_URL)
      }
    })
  }

  async close(): Promise<void> {
    await this.exclusive(() => this.plugin.close(DB_URL))
  }
}

const SEED = { courses: COURSES, stages: STAGES, labs: LABS, activity: ACTIVITY, lesson176 }

let repoPromise: Promise<TauriSqlRepository> | null = null

async function init(): Promise<TauriSqlRepository> {
  const db = await Database.load(DB_URL)
  const adapter = createSqlitePluginDatabase(db)
  await seedDatabaseAsync(adapter, SEED)
  return new TauriSqlRepository(adapter, db)
}

export function createTauriClientRepository(): Promise<ClientRepository> {
  repoPromise ??= init()
  return repoPromise
}
