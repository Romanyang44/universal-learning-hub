import { useState } from 'react'
import { isDue } from '../../packages/core'
import type { QuizQuestion } from '../../packages/core'
import { Md } from '../components/Md'
import { MistakeList } from '../components/MistakeList'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

interface QuizResult {
  correct: number
  total: number
  analysis: string
}

export function ReviewView({ state, reload, go, settings }: ViewProps) {
  const due = state.lessons.filter((l) => isDue(l))
  const [courseId, setCourseId] = useState<number | undefined>(state.courses[0]?.id)
  const [quiz, setQuiz] = useState<QuizQuestion[] | null>(null)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [result, setResult] = useState<QuizResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const rate = async (id: number, rating: string) => {
    await api(`/api/lessons/${id}/review`, { method: 'POST', body: { rating } })
    reload()
  }
  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">复习与测试</h1>
      <div className="card p-5 mb-5">
        <h3 className="font-bold mb-3">今日待复习（{due.length}）</h3>
        {due.length === 0 && <p className="muted text-sm">暂无到期复习。完成知识点后会按 1→3→7→15→30→60 天间隔排期。</p>}
        {due.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-2 py-2" style={{ borderTop: '1px solid var(--border)' }}>
            <button className="flex-1 text-left min-w-40" onClick={() => go({ name: 'lesson', id: l.id })}>
              {l.title}
            </button>
            {[
              ['again', '忘了'],
              ['hard', '吃力'],
              ['good', '记得'],
              ['easy', '熟练'],
            ].map(([k, v]) => (
              <button key={k} className="btn-ghost text-sm" onClick={() => rate(l.id, k)}>
                {v}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="card p-5 mb-5">
        <h3 className="font-bold mb-3">AI 出题测试</h3>
        <div className="flex gap-2 flex-wrap">
          <select className="input" style={{ width: 240 }} value={courseId} onChange={(e) => setCourseId(Number(e.target.value))}>
            {state.courses
              .filter((c) => c.status === 'active')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
          </select>
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setMsg('')
              setResult(null)
              setAnswers({})
              try {
                const r = await api<{ questions: QuizQuestion[]; modelLabel: string }>('/api/quiz/generate', { method: 'POST', body: { courseId, settings } })
                setQuiz(r.questions)
                setMsg(`由 ${r.modelLabel} 出题`)
              } catch (e) {
                setMsg(e instanceof Error ? e.message : String(e))
              }
              setBusy(false)
            }}
          >
            {busy ? '出题中…' : '出 5 道题'}
          </button>
        </div>
        {msg && <p className="muted text-sm mt-3">{msg}</p>}
        {quiz && (
          <div className="mt-4">
            {quiz.map((qq, i) => (
              <div key={i} className="mb-5">
                <div className="font-bold mb-2">
                  {i + 1}. {qq.question}
                </div>
                {qq.options.map((o, j) => (
                  <label
                    key={j}
                    className="flex gap-2 items-center py-1.5 px-3 rounded-xl cursor-pointer"
                    style={{ background: result ? (j === qq.answer ? 'rgba(52,211,153,.15)' : answers[i] === j ? 'rgba(248,113,113,.15)' : 'transparent') : 'transparent' }}
                  >
                    <input type="radio" name={`q${i}`} checked={answers[i] === j} disabled={!!result} onChange={() => setAnswers({ ...answers, [i]: j })} />
                    {String.fromCharCode(65 + j)}. {o}
                  </label>
                ))}
                {result && qq.explanation && <p className="muted text-sm mt-1">{qq.explanation}</p>}
              </div>
            ))}
            {!result && (
              <button
                className="btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    const r = await api<QuizResult>('/api/quiz/submit', { method: 'POST', body: { courseId, questions: quiz, answers: quiz.map((_, i) => answers[i] ?? -1), settings } })
                    setResult(r)
                    reload()
                  } catch (e) {
                    setMsg(e instanceof Error ? e.message : String(e))
                  }
                  setBusy(false)
                }}
              >
                提交判分
              </button>
            )}
            {result && (
              <div className="card p-4">
                <div className="font-bold">
                  得分 {result.correct}/{result.total}
                </div>
                <Md text={result.analysis} />
              </div>
            )}
          </div>
        )}
        {state.attempts.length > 0 && (
          <div className="mt-4">
            <h4 className="font-bold mb-2">最近测试</h4>
            {state.attempts.slice(0, 5).map((a) => (
              <div key={a.id} className="text-sm muted py-0.5">
                {new Date(a.createdAt).toLocaleString('zh-CN')} · {a.correct}/{a.total}（{Math.round(a.score)} 分）
              </div>
            ))}
          </div>
        )}
      </div>
      <h3 className="font-bold text-lg mb-3">错题本（未解决 {state.mistakes.filter((m) => !m.resolved).length}）</h3>
      <MistakeList mistakes={state.mistakes} reload={reload} />
    </div>
  )
}
