import type { ViewProps } from '../types'

export function LabsView({ state, go }: ViewProps) {
  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">实验中心</h1>
      <p className="muted text-sm mb-4">安全守则：实验优先在 Ubuntu 24.04 虚拟机；删除、分区、格式化、改系统配置前先确认风险；网络实验仅限本人拥有或已获授权的环境。</p>
      {state.courses.map((c) => {
        const labs = state.labs.filter((l) => l.courseId === c.id)
        if (!labs.length) return null
        return (
          <div key={c.id} className="mb-6">
            <h3 className="font-bold mb-2">{c.title}</h3>
            {labs.map((l) => (
              <div key={l.id} className="card p-4 mb-2 cursor-pointer" onClick={() => go({ name: 'lab', id: l.id })}>
                <div className="font-bold">
                  {l.status === 'done' ? '✅ ' : ''}
                  {l.title}
                </div>
                <div className="muted text-sm mt-1">{l.objective}</div>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
