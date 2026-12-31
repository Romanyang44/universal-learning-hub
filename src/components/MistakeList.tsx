import type { Mistake } from '../../packages/core'
import { api } from '../lib/api'

export function MistakeList({ mistakes, reload }: { mistakes: Mistake[]; reload: () => void }) {
  if (!mistakes.length) return <p className="muted">暂无错题。</p>
  return (
    <div>
      {mistakes.map((m) => (
        <div key={m.id} className="card p-4 mb-3" style={{ opacity: m.resolved ? 0.55 : 1 }}>
          <div className="font-bold">{m.question}</div>
          <div className="text-sm mt-2">
            你的答案：<span style={{ color: '#f87171' }}>{m.userAnswer}</span> · 正确答案：<span style={{ color: '#34d399' }}>{m.correctAnswer}</span>
          </div>
          {m.explanation && <p className="muted text-sm mt-1">{m.explanation}</p>}
          <button
            className="btn-ghost text-sm mt-2"
            onClick={async () => {
              await api(`/api/mistakes/${m.id}`, { method: 'PATCH', body: { resolved: !m.resolved } })
              reload()
            }}
          >
            {m.resolved ? '标为未解决' : '已弄懂'}
          </button>
        </div>
      ))}
    </div>
  )
}
