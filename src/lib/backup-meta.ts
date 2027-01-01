export const LAST_EXPORT_KEY = 'ulh-last-export'
export const REMINDER_DISMISSED_KEY = 'ulh-export-reminder-dismissed'

export function getLastExport(): string | null {
  try {
    return localStorage.getItem(LAST_EXPORT_KEY)
  } catch {
    return null
  }
}

export function markExported() {
  try {
    localStorage.setItem(LAST_EXPORT_KEY, new Date().toISOString())
  } catch {}
}
