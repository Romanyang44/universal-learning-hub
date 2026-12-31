import { useEffect, useState } from 'react'
import { Pencil, Plus, Star, Trash2 } from 'lucide-react'
import type { Note } from '../../packages/core'
import { Md } from '../components/Md'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

interface NoteEdit {
  id?: number
  title: string
  contentMd: string
  tags: string
  courseId: number | null
  favorite: number
}

export function NotesView({ state }: ViewProps) {
  const [notes, setNotes] = useState<Note[]>([])
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<NoteEdit | null>(null)
  const [preview, setPreview] = useState(false)
  const [msg, setMsg] = useState('')
  const load = () =>
    api<{ notes: Note[] }>('/api/notes')
      .then((r) => setNotes(r.notes))
      .catch((e) => setMsg(e instanceof Error ? e.message : String(e)))
  useEffect(() => {
    load()
  }, [])
  const list = notes.filter((n) => (n.title + n.contentMd + n.tags).includes(q))
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">知识库</h1>
        <button
          className="btn flex gap-1 items-center"
          onClick={() => {
            setEdit({ title: '', contentMd: '', tags: '', courseId: null, favorite: 0 })
            setPreview(false)
          }}
        >
          <Plus size={17} />
          新建笔记
        </button>
      </div>
      <input className="input mb-4" placeholder="搜索标题 / 内容 / 标签" value={q} onChange={(e) => setQ(e.target.value)} />
      {msg && <div className="card p-3 mb-4 text-sm">{msg}</div>}
      {edit && (
        <div className="card p-5 mb-5">
          <input className="input mb-2" placeholder="标题" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          <div className="flex gap-2 mb-2">
            <select className="input" value={edit.courseId ?? ''} onChange={(e) => setEdit({ ...edit, courseId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">不关联课程</option>
              {state.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <input className="input" placeholder="标签，逗号分隔" value={edit.tags} onChange={(e) => setEdit({ ...edit, tags: e.target.value })} />
          </div>
          {preview ? (
            <div className="card p-4 mb-3">
              <Md text={edit.contentMd} />
            </div>
          ) : (
            <textarea className="input mb-3" rows={10} placeholder="Markdown 内容" value={edit.contentMd} onChange={(e) => setEdit({ ...edit, contentMd: e.target.value })} />
          )}
          <div className="flex gap-2">
            <button
              className="btn"
              onClick={async () => {
                try {
                  await api('/api/notes', { method: 'POST', body: edit })
                  setEdit(null)
                  load()
                } catch (e) {
                  setMsg(e instanceof Error ? e.message : String(e))
                }
              }}
            >
              保存
            </button>
            <button className="btn-ghost" onClick={() => setPreview(!preview)}>
              {preview ? '继续编辑' : '预览'}
            </button>
            <button className="btn-ghost" onClick={() => setEdit(null)}>
              取消
            </button>
          </div>
        </div>
      )}
      {list.length === 0 && <p className="muted">暂无笔记。学完知识点可一键存入，或新建一篇。</p>}
      {list.map((n) => (
        <div key={n.id} className="card p-5 mb-3">
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <div className="font-bold">{n.title}</div>
              <div className="faint text-xs mt-1">
                {n.courseTitle || ''} {n.tags && `· ${n.tags}`} · {new Date(n.updatedAt || '').toLocaleString('zh-CN')}
              </div>
            </div>
            <button
              onClick={async () => {
                await api('/api/notes', { method: 'POST', body: { ...n, favorite: n.favorite ? 0 : 1 } })
                load()
              }}
            >
              <Star size={18} fill={n.favorite ? '#f59e0b' : 'none'} color="#f59e0b" />
            </button>
            <button
              onClick={() => {
                setEdit({ id: n.id, title: n.title, contentMd: n.contentMd, tags: n.tags, courseId: n.courseId, favorite: n.favorite })
                setPreview(false)
              }}
            >
              <Pencil size={16} className="faint" />
            </button>
            <button
              onClick={async () => {
                if (confirm('删除这篇笔记？')) {
                  await api(`/api/notes/${n.id}`, { method: 'DELETE' })
                  load()
                }
              }}
            >
              <Trash2 size={16} className="faint" />
            </button>
          </div>
          <div className="mt-2">
            <Md text={(n.contentMd || '').slice(0, 600)} />
          </div>
        </div>
      ))}
    </div>
  )
}
