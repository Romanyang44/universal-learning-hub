import { useState } from 'react'
import { ChevronLeft, Trash2 } from 'lucide-react'
import { MistakeList } from '../components/MistakeList'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

type Tab = 'route' | 'labs' | 'mistakes'

export function CourseView({ state, reload, go, id, settings }: ViewProps & { id: number }) {
  const c = state.courses.find((x) => x.id === id)
  const [tab, setTab] = useState<Tab>('route')
  const [newStage, setNewStage] = useState('')
  const [newLesson, setNewLesson] = useState<Record<number, string>>({})
  const [labTopic, setLabTopic] = useState('')
  const [msg, setMsg] = useState('')
  if (!c) return <p>课程不存在</p>
  const stages = state.stages.filter((s) => s.courseId === id)
  const labs = state.labs.filter((l) => l.courseId === id)
  const mistakes = state.mistakes.filter((m) => m.courseId === id)
  return (
    <div>
      <button className="btn-ghost mb-4 flex gap-1 items-center" onClick={() => go({ name: 'courses' })}>
        <ChevronLeft size={16} />
        课程中心
      </button>
      <h1 className="text-2xl font-bold">{c.title}</h1>
      <p className="muted mt-2">{c.description}</p>
      <p className="mt-2 text-sm">
        <span className="chip">目标</span> {c.goal}
      </p>
      <div className="flex gap-2 mt-5 mb-4">
        {(
          [
            ['route', '学习路线'],
            ['labs', `实验（${labs.length}）`],
            ['mistakes', `错题（${mistakes.filter((m) => !m.resolved).length}）`],
          ] as [Tab, string][]
        ).map(([k, v]) => (
          <button key={k} className={tab === k ? 'btn' : 'btn-ghost'} onClick={() => setTab(k)}>
            {v}
          </button>
        ))}
      </div>
      {msg && <div className="card p-3 mb-4 text-sm">{msg}</div>}
      {tab === 'route' && (
        <div>
          {stages.map((s) => (
            <div key={s.id} className="card p-5 mb-4">
              <h3 className="font-bold mb-3">{s.title}</h3>
              {state.lessons
                .filter((l) => l.stageId === s.id)
                .map((l) => (
                  <div key={l.id} className="flex items-center gap-3 py-2" style={{ borderTop: '1px solid var(--border)' }}>
                    <span>{l.status === 'done' ? '✅' : l.status === 'learning' ? '🔵' : '⚪'}</span>
                    <button className="flex-1 text-left" onClick={() => go({ name: 'lesson', id: l.id })}>
                      {l.title}
                    </button>
                    {l.hasContent && <span className="chip">有讲解</span>}
                    {l.mastery > 0 && <span className="chip">掌握度 {l.mastery}/5</span>}
                    <button
                      onClick={async () => {
                        if (confirm('删除这个知识点？')) {
                          await api(`/api/lessons/${l.id}`, { method: 'DELETE' })
                          reload()
                        }
                      }}
                    >
                      <Trash2 size={15} className="faint" />
                    </button>
                  </div>
                ))}
              <div className="flex gap-2 mt-3">
                <input className="input" placeholder="新增知识点" value={newLesson[s.id] || ''} onChange={(e) => setNewLesson({ ...newLesson, [s.id]: e.target.value })} />
                <button
                  className="btn-ghost shrink-0"
                  onClick={async () => {
                    if (newLesson[s.id]?.trim()) {
                      await api(`/api/stages/${s.id}/lessons`, { method: 'POST', body: { title: newLesson[s.id] } })
                      setNewLesson({ ...newLesson, [s.id]: '' })
                      reload()
                    }
                  }}
                >
                  添加
                </button>
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <input className="input" placeholder="新增阶段名" value={newStage} onChange={(e) => setNewStage(e.target.value)} />
            <button
              className="btn shrink-0"
              onClick={async () => {
                if (newStage.trim()) {
                  await api(`/api/courses/${id}/stages`, { method: 'POST', body: { title: newStage } })
                  setNewStage('')
                  reload()
                }
              }}
            >
              加阶段
            </button>
          </div>
        </div>
      )}
      {tab === 'labs' && (
        <div>
          {labs.length === 0 && <p className="muted mb-4">这门课暂无实验，可让 AI 生成一个。</p>}
          {labs.map((l) => (
            <div key={l.id} className="card p-4 mb-3 cursor-pointer" onClick={() => go({ name: 'lab', id: l.id })}>
              <div className="font-bold">
                {l.status === 'done' ? '✅ ' : ''}
                {l.title}
              </div>
              <div className="muted text-sm mt-1">{l.objective}</div>
            </div>
          ))}
          <div className="flex gap-2 mt-4">
            <input className="input" placeholder="实验主题，如：用 Wireshark 抓一次 DNS" value={labTopic} onChange={(e) => setLabTopic(e.target.value)} />
            <button
              className="btn shrink-0"
              onClick={async () => {
                try {
                  setMsg('AI 生成实验中…')
                  await api('/api/labs', { method: 'POST', body: { courseId: id, topic: labTopic, settings } })
                  setMsg('')
                  reload()
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : String(e))
                }
              }}
            >
              AI 生成实验
            </button>
          </div>
        </div>
      )}
      {tab === 'mistakes' && <MistakeList mistakes={mistakes} reload={reload} />}
    </div>
  )
}
