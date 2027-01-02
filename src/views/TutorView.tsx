import { useEffect, useRef, useState } from 'react'
import { Send, Settings2, Sparkles } from 'lucide-react'
import { Md } from '../components/Md'
import { api, streamTutor } from '../lib/api'
import type { ViewProps } from '../types'

interface ChatItem {
  role: string
  content: string
  modelLabel?: string | null
}

const suggestions = ['帮我梳理这门课的学习路线', '用一个例子解释一个容易混淆的概念', '给我出 3 道练习题并检查答案']

export function TutorView({ state, settings, setShowModel }: ViewProps) {
  const [courseId, setCourseId] = useState<number | ''>('')
  const [msgs, setMsgs] = useState<ChatItem[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const abortRef = useRef<AbortController | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const load = () =>
    api<{ messages: ChatItem[] }>(`/api/tutor${courseId ? `?courseId=${courseId}` : ''}`)
      .then((r) => setMsgs(r.messages))
      .catch((e) => setMsg(e instanceof Error ? e.message : String(e)))
  useEffect(() => {
    load()
  }, [courseId])
  useEffect(() => () => abortRef.current?.abort(), [])
  const send = async () => {
    if (!input.trim() || busy) return
    setBusy(true)
    setMsg('')
    const text = input
    setInput('')
    setMsgs((m) => [...m, { role: 'user', content: text }, { role: 'assistant', content: '' }])
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamTutor(
        { courseId: courseId || null, message: text, settings },
        {
          onDelta: (delta) =>
            setMsgs((m) => {
              const copy = [...m]
              const last = copy[copy.length - 1]
              if (last && last.role === 'assistant') copy[copy.length - 1] = { ...last, content: last.content + delta }
              return copy
            }),
          onDone: (modelLabel) =>
            setMsgs((m) => {
              const copy = [...m]
              const last = copy[copy.length - 1]
              if (last && last.role === 'assistant') copy[copy.length - 1] = { ...last, modelLabel }
              return copy
            }),
        },
        controller.signal
      )
    } catch (e) {
      const aborted = typeof e === 'object' && e !== null && 'name' in e && (e as { name?: string }).name === 'AbortError'
      if (!aborted) {
        setMsg(e instanceof Error ? e.message : String(e))
        load()
      }
    } finally {
      abortRef.current = null
      setBusy(false)
    }
  }
  const stop = () => abortRef.current?.abort()
  return (
    <div>
      <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
        <h1 className="text-2xl font-bold">AI 导师</h1>
        <button className="btn-ghost flex gap-2 items-center max-w-full min-w-0" onClick={() => setShowModel(true)}>
          <Settings2 size={16} className="shrink-0" />
          <span className="truncate">当前模型：{settings.model ? `${settings.provider} · ${settings.model}` : '未配置，点此填 Key'}</span>
        </button>
      </div>
      <div className="flex gap-2 mb-4">
        <select className="input flex-1 max-w-[260px] min-w-0" value={courseId} onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">通用对话</option>
          {state.courses
            .filter((c) => c.status === 'active')
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
        </select>
        <button
          className="btn-ghost shrink-0 whitespace-nowrap"
          onClick={async () => {
            if (confirm('清空全部导师对话？')) {
              await api('/api/tutor', { method: 'DELETE' })
              load()
            }
          }}
        >
          清空对话
        </button>
      </div>
      {msg && <div className="card p-3 mb-4 text-sm">{msg}</div>}
      <div className="flex flex-col gap-3 mb-4">
        {msgs.length === 0 && (
          <div className="card p-6 text-center">
            <Sparkles size={26} className="mx-auto mb-3" style={{ color: 'var(--accent)' }} />
            <h2 className="font-bold text-lg">今天想学点什么？</h2>
            <p className="muted text-sm mt-1 max-w-md mx-auto">
              {courseId ? '导师会结合所选课程的上下文' : '选择一门课程可获得更贴合进度的回答'}；导师会先讲原理、一次一个单元，并用提问检查你的理解。
            </p>
            <div className="flex flex-wrap gap-2 justify-center mt-4">
              {suggestions.map((q) => (
                <button
                  key={q}
                  className="btn-ghost text-sm"
                  onClick={() => {
                    setInput(q)
                    inputRef.current?.focus()
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className="card p-4" style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%', background: m.role === 'user' ? 'var(--surface2)' : 'var(--surface)' }}>
            <Md text={m.content} />
            {m.modelLabel && <div className="faint text-xs mt-2">{m.modelLabel}</div>}
          </div>
        ))}
        {busy && <p className="muted text-sm">导师思考中…</p>}
      </div>
      <div className="card p-2 flex items-end gap-2 sticky bottom-20 md:bottom-4">
        <textarea
          ref={inputRef}
          className="input flex-1 min-w-0"
          rows={3}
          style={{ resize: 'none' }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入问题，Ctrl+Enter 发送"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send()
          }}
        />
        {busy ? (
          <button className="btn-ghost shrink-0 flex items-center gap-1 whitespace-nowrap" onClick={stop}>
            停止生成
          </button>
        ) : (
          <button className="btn shrink-0 flex items-center gap-1 whitespace-nowrap" disabled={!input.trim()} onClick={send}>
            <Send size={16} />
            发送
          </button>
        )}
      </div>
    </div>
  )
}
