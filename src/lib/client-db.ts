import type { Repository } from '../../packages/core'

export interface ClientRepository extends Repository {
  saveBackup(): Promise<string>
  exportBytes?(): Promise<Uint8Array>
  importBytes?(data: Uint8Array): Promise<void>
  exportDatabaseTo?(path: string): Promise<void>
  restoreDatabaseFrom?(path: string): Promise<void>
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export async function createClientRepository(): Promise<ClientRepository> {
  if (isTauriRuntime()) {
    const { createTauriClientRepository } = await import('./client-db-tauri')
    return createTauriClientRepository()
  }
  const { createWorkerClientRepository } = await import('./client-db-worker')
  return createWorkerClientRepository()
}
