import { useMemo, useState } from 'react'
import { ListTodo, Target, Trash2 } from 'lucide-react'
import { isDue, learningOverview, weekActivity } from '../../packages/core'
import { profile } from '../config/profile'
import { CourseCard } from '../components/CourseCard'
import { api } from '../lib/api'
import type { ViewProps } from '../types'

export function HomeView({ state, reload, go }: ViewProps) {
  const hour = new Date().getHours()
  const greet = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'
  const overview = learningOverview(state)
  const due = state.lessons.filter((l) => isDue(l))
  const [taskTitle, setTaskTitle] = useState('')
  const [goalTitle, setGoalTitle] = useState('')
  const week = useMemo(() => weekActivity(state.activity), [state])
  const maxWeek = Math.max(1, ...week.map((w) => w.n))
  return (
    <div>
      <h1 className="text-2xl font-bold">{profile.displayName ? `${greet}，${profile.displayName}` : greet}</h1>
      <p className="muted mt-1 mb-4">{profile.homeSubtitle}</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {[
          ['已完成知识点', `${overview.done}/${overview.total}`],
          ['待复习', overview.due],
          ['未解决错题', overview.openMistakes],
          ['课程', overview.activeCourses],
        ].map(([k, v]) => (
          <div key={k} className="card p-3.5">
            <div className="text-2xl font-bold">{v}</div>
            <div className="muted text-sm mt-0.5">{k}</div>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4 items-start mb-4">
        <div className="card p-4">
          <h3 className="font-bold flex gap-2 items-center mb-3">
            <ListTodo size={18} />
            今日任务
          </h3>
          {state.tasks.length === 0 && <p className="muted text-sm">暂无任务，加一条吧。</p>}
          {state.tasks.map((t) => (
            <div key={t.id} className="flex items-center gap-2 py-1.5">
              <input
                type="checkbox"
                checked={!!t.done}
                onChange={async (e) => {
                  await api(`/api/tasks/${t.id}`, { method: 'PATCH', body: { done: e.target.checked } })
                  reload()
                }}
              />
              <span className="flex-1" style={{ textDecoration: t.done ? 'line-through' : 'none' }}>
                {t.title}
              </span>
              <button
                onClick={async () => {
                  await api(`/api/tasks/${t.id}`, { method: 'DELETE' })
                  reload()
                }}
              >
                <Trash2 size={15} className="faint" />
              </button>
            </div>
          ))}
          <div className="flex gap-2 mt-3">
            <input
              className="input"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="新任务，回车添加"
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && taskTitle.trim()) {
                  await api('/api/tasks', { method: 'POST', body: { title: taskTitle } })
                  setTaskTitle('')
                  reload()
                }
              }}
            />
          </div>
        </div>
        <div className="card p-4">
          <h3 className="font-bold mb-3">本周学习统计</h3>
          <div className="flex items-end gap-2 h-20">
            {week.map((w) => (
              <div key={w.d} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs muted">{w.n || ''}</span>
                <div style={{ height: `${Math.max(4, (w.n / maxWeek) * 48)}px`, background: 'var(--accent)', width: '70%', borderRadius: 6 }} />
                <span className="text-xs faint">{w.d}</span>
              </div>
            ))}
          </div>
          <h3 className="font-bold flex gap-2 items-center mt-4 mb-2">
            <Target size={18} />
            学习目标
          </h3>
          {state.goals.length === 0 && <p className="muted text-sm">暂无目标。</p>}
          {state.goals.map((g) => (
            <div key={g.id} className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                checked={!!g.done}
                onChange={async (e) => {
                  await api(`/api/goals/${g.id}`, { method: 'PATCH', body: { done: e.target.checked } })
                  reload()
                }}
              />
              <span className="flex-1" style={{ textDecoration: g.done ? 'line-through' : 'none' }}>
                {g.title}
              </span>
              <button
                onClick={async () => {
                  await api(`/api/goals/${g.id}`, { method: 'DELETE' })
                  reload()
                }}
              >
                <Trash2 size={15} className="faint" />
              </button>
            </div>
          ))}
          <input
            className="input mt-2"
            value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            placeholder="新目标，回车添加"
            onKeyDown={async (e) => {
              if (e.key === 'Enter' && goalTitle.trim()) {
                await api('/api/goals', { method: 'POST', body: { title: goalTitle } })
                setGoalTitle('')
                reload()
              }
            }}
          />
        </div>
      </div>
      {due.length > 0 && (
        <div className="card p-4 mb-4">
          <h3 className="font-bold mb-2">待复习（{due.length}）</h3>
          {due.slice(0, 8).map((l) => (
            <button key={l.id} className="block py-1 text-left" onClick={() => go({ name: 'review' })}>
              {l.title}
            </button>
          ))}
        </div>
      )}
      <h3 className="font-bold text-lg mb-3">正在学习的课程</h3>
      <div className="grid md:grid-cols-2 gap-4 mb-4">
        {state.courses
          .filter((c) => c.status === 'active')
          .map((c) => (
            <CourseCard key={c.id} c={c} go={go} />
          ))}
      </div>
      <div className="card p-4">
        <h3 className="font-bold mb-3">最近记录</h3>
        {state.activity.length === 0 && <p className="muted text-sm">暂无记录。</p>}
        {state.activity.slice(0, 10).map((a) => (
          <div key={a.id} className="flex justify-between gap-3 py-1.5 text-sm">
            <span>{a.label}</span>
            <span className="faint shrink-0">{new Date(a.createdAt).toLocaleString('zh-CN')}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
