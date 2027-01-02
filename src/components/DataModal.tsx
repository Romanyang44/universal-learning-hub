import { useEffect, useState } from 'react'
import { Upload, X } from 'lucide-react'
import { api, exportDatabaseFile, exportDatabaseFileTo, restoreDatabaseFile, restoreDatabaseFileFrom } from '../lib/api'
import { getLastExport, markExported } from '../lib/backup-meta'
import { isTauriRuntime } from '../lib/client-db'

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let n = value
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

function downloadBlob(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DataModal({ close, onChanged, onExported }: { close: () => void; onChanged: () => void; onExported: () => void }) {
  const desktop = isTauriRuntime()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [jsonName, setJsonName] = useState('')
  const [dbName, setDbName] = useState('')
  const [lastExport, setLastExport] = useState<string | null>(() => getLastExport())
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null)

  useEffect(() => {
    if (desktop) return
    ;(async () => {
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate()
          const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false
          setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted })
        }
      } catch {}
    })()
  }, [])

  const exportJson = async () => {
    setBusy(true)
    setMsg('')
    try {
      const data = await api('/api/export')
      downloadBlob(`ulh-backup-${stamp()}.json`, JSON.stringify(data, null, 2), 'application/json')
      markExported()
      setLastExport(getLastExport())
      onExported()
      setMsg('已导出 JSON 备份文件。')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  const importJson = async (file: File) => {
    setMsg('')
    let parsed: unknown
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      setMsg('JSON 文件解析失败，请选择本应用导出的备份文件。')
      return
    }
    if (!confirm(`导入会覆盖当前全部本地学习数据（导入前会自动在${desktop ? '应用数据目录' : ' OPFS '}保存备份），确定继续？`)) return
    setBusy(true)
    try {
      const r = await api<{ ok: true; counts: Record<string, number>; backupPath: string }>('/api/import', { method: 'POST', body: parsed })
      setMsg(`导入成功：${JSON.stringify(r.counts)}。导入前备份：${r.backupPath || '已保存'}`)
      onChanged()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  const exportDb = async () => {
    setBusy(true)
    setMsg('')
    try {
      if (desktop) {
        const { save } = await import('@tauri-apps/plugin-dialog')
        const path = await save({
          defaultPath: `ulh-${stamp()}.db`,
          filters: [{ name: 'SQLite 数据库', extensions: ['db'] }],
        })
        if (!path) return
        await exportDatabaseFileTo(path)
      } else {
        const bytes = await exportDatabaseFile()
        downloadBlob(`ulh-${stamp()}.db`, bytes as unknown as BlobPart, 'application/octet-stream')
      }
      markExported()
      setLastExport(getLastExport())
      onExported()
      setMsg('已导出 SQLite 数据库文件。')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const restoreDb = async (file: File) => {
    setMsg('')
    if (!confirm(`恢复数据库会覆盖当前全部本地学习数据（恢复前会自动在${desktop ? '应用数据目录' : ' OPFS '}保存 JSON 备份），确定继续？`)) return
    setBusy(true)
    try {
      await restoreDatabaseFile(new Uint8Array(await file.arrayBuffer()))
      setMsg('数据库恢复成功。')
      onChanged()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  const pickAndRestoreDb = async () => {
    setMsg('')
    try {
      const { open } = await import('@tauri-apps/plugin-dialog')
      const selected = await open({
        multiple: false,
        filters: [{ name: 'SQLite 数据库', extensions: ['db'] }],
      })
      if (!selected || Array.isArray(selected)) return
      if (!confirm('恢复数据库会覆盖当前全部本地学习数据（恢复前会自动在应用数据目录保存 JSON 备份），确定继续？')) return
      setBusy(true)
      await restoreDatabaseFileFrom(selected)
      setMsg('数据库恢复成功。')
      onChanged()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const requestPersist = async () => {
    if (!navigator.storage?.persist) return
    const ok = await navigator.storage.persist()
    setStorage((s) => (s ? { ...s, persisted: ok } : s))
    setMsg(ok ? '已启用持久化存储。' : '浏览器未授予持久化存储，请定期导出备份。')
  }

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,.55)' }}>
      <div className="card modal-panel p-6 w-full max-w-lg max-h-[90vh] overflow-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-bold text-lg">数据与备份</h2>
          <button onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        <p className="muted text-sm mb-4">
          {desktop
            ? '数据保存在系统应用数据目录的 SQLite 文件中，离线可用；建议定期导出备份。'
            : '数据保存在当前浏览器的 OPFS（SQLite WASM）。清理站点数据/浏览器数据会删除学习记录，建议定期导出备份。'}
        </p>
        {storage && (
          <div className="text-sm mb-4 p-3 rounded-xl" style={{ background: 'var(--surface2)' }}>
            <div>
              存储占用：{formatBytes(storage.usage)} / 配额 {formatBytes(storage.quota)}
            </div>
            <div className="mt-1">持久化存储：{storage.persisted ? '已启用' : '未启用'}</div>
            {!storage.persisted && (
              <button className="btn-ghost text-sm mt-2" onClick={requestPersist}>
                申请持久化存储
              </button>
            )}
          </div>
        )}
        <div className="text-sm muted mb-4">上次导出：{lastExport ? new Date(lastExport).toLocaleString('zh-CN') : '尚未导出'}</div>
        {msg && (
          <div className="text-sm mb-4 p-3 rounded-xl" style={{ background: 'var(--surface2)', wordBreak: 'break-word' }}>
            {msg}
          </div>
        )}
        <div className="flex flex-col gap-4">
          <section>
            <h3 className="text-xs font-semibold muted mb-2">导出备份</h3>
            <div className="flex gap-2 flex-wrap">
              <button className="btn" disabled={busy} onClick={exportJson}>
                导出 JSON 备份
              </button>
              <button className="btn-ghost" disabled={busy} onClick={exportDb}>
                导出数据库文件（.db）
              </button>
            </div>
          </section>
          <section className="pt-4" style={{ borderTop: '1px solid var(--border)' }}>
            <h3 className="text-xs font-semibold muted mb-2">导入 / 恢复</h3>
            <div className="mb-3">
              <label className="text-sm muted block mb-1">导入 JSON 备份（Zod 校验，事务写入）</label>
              <label className={`btn-ghost inline-flex items-center gap-2 text-sm ${busy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                <Upload size={15} />
                选择 JSON 备份文件…
                <input
                  type="file"
                  className="sr-only"
                  accept="application/json,.json"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) {
                      setJsonName(file.name)
                      void importJson(file)
                    }
                  }}
                />
              </label>
              {jsonName && <span className="faint text-xs mt-1 block truncate">已选择：{jsonName}</span>}
            </div>
            <div>
              <label className="text-sm muted block mb-1">{desktop ? '恢复数据库文件（仅桌面版导出的 .db，恢复前自动备份）' : '恢复数据库文件（.db，恢复前自动备份）'}</label>
              {desktop ? (
                <button className="btn-ghost" disabled={busy} onClick={() => void pickAndRestoreDb()}>
                  选择数据库备份文件…
                </button>
              ) : (
                <>
                  <label className={`btn-ghost inline-flex items-center gap-2 text-sm ${busy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
                    <Upload size={15} />
                    选择数据库备份文件…
                    <input
                      type="file"
                      className="sr-only"
                      accept=".db,application/octet-stream"
                      disabled={busy}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (file) {
                          setDbName(file.name)
                          void restoreDb(file)
                        }
                      }}
                    />
                  </label>
                  {dbName && <span className="faint text-xs mt-1 block truncate">已选择：{dbName}</span>}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
