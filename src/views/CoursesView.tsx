import { useState } from 'react'
import { Archive, ArchiveRestore, Pencil, Plus, Search } from 'lucide-react'
import { CourseCard } from '../components/CourseCard'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

const CATEGORIES = ['计算机基础', 'Linux 与系统运维', '计算机网络', '编程语言', '软件开发', '数据库', 'AI 与人工智能', '云计算与 DevOps', '网络安全', '英语与语言学习', '自定义课程']

interface CourseForm {
  id?: number
  title: string
  category: string
  description: string
  goal: string
  withAiOutline: boolean
}

export function CoursesView({ state, reload, go, settings }: ViewProps) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('全部')
  const [showArchived, setShowArchived] = useState(false)
  const [form, setForm] = useState<CourseForm | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const list = state.courses.filter((c) => (showArchived ? c.status === 'archived' : c.status === 'active') && (cat === '全部' || c.category === cat) && (c.title + c.description).includes(q))
  const submit = async () => {
    if (!form) return
    setBusy(true)
    setMsg('')
    try {
      if (form.id) await api(`/api/courses/${form.id}`, { method: 'PATCH', body: form })
      else {
        const r = await api<{ outlineError?: string }>('/api/courses', { method: 'POST', body: { ...form, settings } })
        if (r.outlineError) setMsg(`课程已建，但 AI 大纲生成失败：${r.outlineError}`)
      }
      setForm(null)
      reload()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">课程中心</h1>
        <button className="btn flex gap-1 items-center" onClick={() => setForm({ title: '', category: '自定义课程', description: '', goal: '', withAiOutline: true })}>
          <Plus size={17} />
          添加课程
        </button>
      </div>
      <div className="flex gap-2 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={16} className="absolute left-3 top-3 faint" />
          <input className="input" style={{ paddingLeft: 36 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索课程" />
        </div>
        <select className="input" style={{ width: 180 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option>全部</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button className="btn-ghost" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? '看进行中' : '看已归档'}
        </button>
      </div>
      {msg && <div className="card p-3 mb-4 text-sm">{msg}</div>}
      {form && (
        <div className="card p-5 mb-5">
          <h3 className="font-bold mb-3">{form.id ? '编辑课程' : '添加课程'}</h3>
          <input className="input mb-2" placeholder="课程名，如 Python" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select className="input mb-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <textarea className="input mb-2" placeholder="简介 / 想学到什么程度" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <textarea className="input mb-3" placeholder="学习目标" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} />
          {!form.id && (
            <label className="flex gap-2 items-center text-sm mb-3">
              <input type="checkbox" checked={form.withAiOutline} onChange={(e) => setForm({ ...form, withAiOutline: e.target.checked })} />用 AI 生成阶段大纲（走你配置的模型）
            </label>
          )}
          <div className="flex gap-2">
            <button className="btn" disabled={busy} onClick={submit}>
              {busy ? '处理中…' : '保存'}
            </button>
            <button className="btn-ghost" onClick={() => setForm(null)}>
              取消
            </button>
          </div>
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        {list.map((c) => (
          <div key={c.id}>
            <CourseCard c={c} go={go} />
            <div className="flex gap-2 mt-2">
              <button
                className="btn-ghost text-sm flex gap-1 items-center"
                onClick={() => setForm({ id: c.id, title: c.title, category: c.category, description: c.description, goal: c.goal, withAiOutline: false })}
              >
                <Pencil size={14} />
                编辑
              </button>
              <button
                className="btn-ghost text-sm flex gap-1 items-center"
                onClick={async () => {
                  await api(`/api/courses/${c.id}`, { method: 'PATCH', body: { status: c.status === 'archived' ? 'active' : 'archived' } })
                  reload()
                }}
              >
                {c.status === 'archived' ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                {c.status === 'archived' ? '恢复' : '归档'}
              </button>
              <button
                className="btn-danger text-sm"
                onClick={async () => {
                  if (confirm(`永久删除《${c.title}》及其全部数据？`)) {
                    await api(`/api/courses/${c.id}`, { method: 'DELETE' })
                    reload()
                  }
                }}
              >
                删除
              </button>
            </div>
          </div>
        ))}
        {list.length === 0 && <p className="muted">没有符合条件的课程。</p>}
      </div>
    </div>
  )
}
