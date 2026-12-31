import { useEffect, useState } from 'react'
import { Check, ChevronLeft, Copy } from 'lucide-react'
import type { LabDetail } from '../../packages/core'
import { Md } from '../components/Md'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

export function LabView({ reload, go, id }: ViewProps & { id: number }) {
  const [l, setL] = useState<LabDetail | null>(null)
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    api<LabDetail>(`/api/labs/${id}`)
      .then(setL)
      .catch((e) => setMsg(e instanceof Error ? e.message : String(e)))
  }, [id])
  if (!l) return <p>{msg || '加载中…'}</p>
  const secs: [string, string][] = [
    ['实验目标', l.objective],
    ['环境', l.environment],
    ['原理', l.principle],
    ['步骤', l.stepsMd],
    ['预期结果', l.expected],
    ['常见错误', l.commonErrors],
    ['排查方法', l.troubleshooting],
    ['总结', l.summary],
  ]
  return (
    <div>
      <button className="btn-ghost mb-4 flex gap-1 items-center" onClick={() => go({ name: 'labs' })}>
        <ChevronLeft size={16} />
        实验中心
      </button>
      <div className="faint text-sm">{l.courseTitle}</div>
      <h1 className="text-2xl font-bold mt-1 mb-4">{l.title}</h1>
      {secs.slice(0, 4).map(([k, v]) => (
        <div key={k} className="card p-5 mb-3">
          <h3 className="font-bold mb-2">{k}</h3>
          <Md text={v || ''} />
        </div>
      ))}
      <div className="card p-5 mb-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="font-bold">命令</h3>
          <button
            className="btn-ghost text-sm flex gap-1 items-center"
            onClick={() => {
              navigator.clipboard.writeText(l.commands || '')
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>
        <pre className="p-4 rounded-xl overflow-x-auto text-sm" style={{ background: '#0a0f1e', color: '#dbeafe' }}>
          {l.commands}
        </pre>
      </div>
      {secs.slice(4).map(([k, v]) => (
        <div key={k} className="card p-5 mb-3">
          <h3 className="font-bold mb-2">{k}</h3>
          <Md text={v || ''} />
        </div>
      ))}
      <button
        className="btn"
        onClick={async () => {
          await api(`/api/labs/${id}`, { method: 'PATCH', body: { status: l.status === 'done' ? 'todo' : 'done' } })
          setL({ ...l, status: l.status === 'done' ? 'todo' : 'done' })
          reload()
        }}
      >
        {l.status === 'done' ? '标为未完成' : '完成实验'}
      </button>
    </div>
  )
}
