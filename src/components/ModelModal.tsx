import { useState } from 'react'
import { X } from 'lucide-react'
import type { ModelSettings } from '../../packages/core'
import { PRESETS } from '../config/models'
import { api } from '../lib/api'
import { isTauriRuntime } from '../lib/client-db'
import { getKeyStoreError, getRememberedKey } from '../lib/key-store'

export function ModelModal({ settings, save, close }: { settings: ModelSettings; save: (v: ModelSettings, remember: boolean) => Promise<void>; close: () => void }) {
  const [s, setS] = useState<ModelSettings>({ ...settings })
  const [msg, setMsg] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [remember, setRemember] = useState(() => !!getRememberedKey())
  const [keyError] = useState(() => getKeyStoreError())
  const desktop = isTauriRuntime()
  const act = async (fn: () => Promise<string>) => {
    setBusy(true)
    setMsg('')
    try {
      setMsg(await fn())
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,.55)' }}>
      <div className="card modal-panel p-6 w-full max-w-md max-h-[90vh] overflow-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-bold text-lg">AI 模型设置</h2>
          <button onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        <p className="muted text-sm mb-4">
          独立版没有内置模型，AI 功能走你自己的 API。Key 默认只存在本次会话内存，勾选“记住”才
          {desktop ? '写入 Windows 凭据管理器；调用时直连模型接口，不落库。' : '写入本机浏览器 localStorage；调用时转发、不落库。'}
        </p>
        {keyError && (
          <div className="text-sm mb-3 p-3 rounded-xl" style={{ background: 'var(--surface2)' }}>
            系统凭据暂不可用：{keyError}
          </div>
        )}
        <label className="text-sm muted">服务商</label>
        <select
          className="input mb-3"
          value={s.provider}
          onChange={(e) => {
            const p = PRESETS.find((x) => x.provider === e.target.value)!
            setS({ ...s, ...p })
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.provider}>{p.provider}</option>
          ))}
        </select>
        <label className="text-sm muted">Base URL</label>
        <input className="input mb-3" value={s.baseUrl} onChange={(e) => setS({ ...s, baseUrl: e.target.value })} placeholder="https://api.deepseek.com" />
        <label className="text-sm muted">模型名</label>
        <input className="input mb-3" value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })} list="model-list" placeholder="deepseek-v4-flash" />
        <datalist id="model-list">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <label className="text-sm muted">API Key{s.provider?.includes('Ollama') ? '（本机 Ollama 可不填）' : ''}</label>
        <input className="input mb-3" type="password" value={s.apiKey || ''} onChange={(e) => setS({ ...s, apiKey: e.target.value })} placeholder="sk-..." />
        <label className="flex items-center gap-2 text-sm muted mb-4">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          {desktop ? '记住 API Key（保存到 Windows 凭据管理器，公共电脑勿勾选）' : '记住 API Key（明文保存到本机浏览器，公共电脑勿勾选）'}
        </label>
        {msg && (
          <div className="text-sm mb-3 p-3 rounded-xl" style={{ background: 'var(--surface2)' }}>
            {msg}
          </div>
        )}
        <div className="flex gap-2 flex-wrap">
          <button
            className="btn-ghost"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const r = await api<{ reply: string }>('/api/ai/test', { method: 'POST', body: { settings: s } })
                return `连接正常，模型回复：${r.reply}`
              })
            }
          >
            测试连接
          </button>
          <button
            className="btn-ghost"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const r = await api<{ models: string[] }>('/api/ai/models', { method: 'POST', body: { settings: s } })
                setModels(r.models)
                return `获取到 ${r.models.length} 个模型，点模型名输入框可选择`
              })
            }
          >
            获取模型列表
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              if (!s.baseUrl || !s.model || (!s.apiKey && !s.provider?.includes('Ollama'))) {
                setMsg('地址、模型名、API Key 三项都要填（Ollama 除外）')
                return
              }
              setBusy(true)
              setMsg('')
              void save(s, remember).then(close, (e) => {
                setMsg(e instanceof Error ? e.message : String(e))
                setBusy(false)
              })
            }}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
