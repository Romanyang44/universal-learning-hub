import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import type { LessonDetail } from '../../packages/core'
import { Md } from '../components/Md'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

export function LessonView({ reload, go, id, settings, setShowModel }: ViewProps & { id: number }) {
  const [l, setL] = useState<LessonDetail | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [answer, setAnswer] = useState('')
  useEffect(() => {
    api<LessonDetail>(`/api/lessons/${id}`)
      .then(setL)
      .catch((e) => setMsg(e instanceof Error ? e.message : String(e)))
  }, [id])
  if (!l) return <p>{msg || '加载中…'}</p>
  const gen = async (force = false) => {
    setBusy(true)
    setMsg('')
    try {
      const r = await api<{ contentMd: string; cached: boolean; modelLabel: string }>(`/api/lessons/${id}/generate`, { method: 'POST', body: { settings, force } })
      setL({ ...l, contentMd: r.contentMd, status: l.status === 'todo' ? 'learning' : l.status })
      setMsg(r.cached ? '已用缓存讲解（不消耗额度）' : `由 ${r.modelLabel} 生成并已缓存`)
      reload()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  return (
    <div>
      <button className="btn-ghost mb-4 flex gap-1 items-center" onClick={() => go({ name: 'course', id: l.courseId })}>
        <ChevronLeft size={16} />
        {l.courseTitle}
      </button>
      <div className="faint text-sm">{l.stageTitle}</div>
      <h1 className="text-2xl font-bold mt-1 mb-4">{l.title}</h1>
      {msg && (
        <div className="card p-3 mb-4 text-sm">
          {msg}{' '}
          <button className="underline ml-2" onClick={() => setShowModel(true)}>
            模型设置
          </button>
        </div>
      )}
      {!l.contentMd && (
        <div className="card p-6 text-center">
          <p className="muted mb-4">还没有讲解。生成后会缓存，下次打开不重复消耗额度。</p>
          <button className="btn" disabled={busy} onClick={() => gen()}>
            {busy ? '生成中…' : `用 ${settings.provider} 生成讲解`}
          </button>
        </div>
      )}
      {l.contentMd && (
        <div className="card p-6">
          <Md text={l.contentMd} />
        </div>
      )}
      <div className="flex gap-2 mt-5 flex-wrap">
        {l.status !== 'done' ? (
          <button
            className="btn"
            onClick={async () => {
              await api(`/api/lessons/${id}`, { method: 'PATCH', body: { status: 'done' } })
              setL({ ...l, status: 'done' })
              reload()
            }}
          >
            标记完成（明天复习）
          </button>
        ) : (
          <span className="chip">✅ 已完成{l.nextReviewAt ? ` · 下次复习 ${new Date(l.nextReviewAt).toLocaleDateString('zh-CN')}` : ''}</span>
        )}
        {l.contentMd && (
          <button className="btn-ghost" disabled={busy} onClick={() => gen(true)}>
            重新生成讲解
          </button>
        )}
        {l.contentMd && (
          <button
            className="btn-ghost"
            onClick={async () => {
              await api('/api/notes', { method: 'POST', body: { courseId: l.courseId, title: l.title, contentMd: l.contentMd, tags: l.courseTitle } })
              setMsg('已存入知识库')
            }}
          >
            存入知识库
          </button>
        )}
      </div>
      <div className="card p-5 mt-5">
        <h3 className="font-bold mb-2">提交你的回答</h3>
        <p className="muted text-sm mb-3">把练习/检查理解的答案写在这里，发送给 AI 导师点评（不会直接给标准答案）。</p>
        <textarea className="input mb-3" rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="我的回答…" />
        <button
          className="btn"
          disabled={busy || !answer.trim()}
          onClick={async () => {
            setBusy(true)
            try {
              await api('/api/tutor', {
                method: 'POST',
                body: { courseId: l.courseId, settings, message: `知识点「${l.title}」我的回答：\n${answer}\n请逐条点评，指出知识漏洞，用提问引导我补齐，不要直接公布全部答案。` },
              })
              go({ name: 'tutor' })
            } catch (e) {
              setMsg(e instanceof Error ? e.message : String(e))
            }
            setBusy(false)
          }}
        >
          发给 AI 导师点评
        </button>
      </div>
    </div>
  )
}
