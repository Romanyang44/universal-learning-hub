import React, { useEffect, useMemo, useState } from 'react'
import {
  Home,
  BookOpen,
  FlaskConical,
  Library,
  RefreshCw,
  Bot,
  Sun,
  Moon,
  Search,
  Plus,
  Star,
  Trash2,
  Copy,
  Check,
  ChevronLeft,
  Send,
  Settings2,
  Archive,
  ArchiveRestore,
  Pencil,
  Target,
  ListTodo,
  X,
} from 'lucide-react'
import { renderMd } from './lib/markdown'
import { isDue, learningOverview, weekActivity } from './lib/learning'

type Any = any
const api = async (path: string, opts: Any = {}) => {
  const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `请求失败 ${r.status}`)
  return j
}
const PRESETS = [
  { provider: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-flash' },
  { provider: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { provider: 'Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { provider: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  { provider: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { provider: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat' },
  { provider: 'Ollama 本机', baseUrl: 'http://localhost:11434/v1', model: 'qwen3.5:9b' },
  { provider: '自定义', baseUrl: '', model: '' },
]
const REMEMBER_KEY = 'ulh-model-api-key'
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('ulh-model-settings') || 'null')
    const remembered = localStorage.getItem(REMEMBER_KEY) || ''
    if (saved && 'apiKey' in saved) {
      const { apiKey: savedKey, ...rest } = saved
      localStorage.setItem('ulh-model-settings', JSON.stringify(rest))
      return { ...rest, apiKey: remembered || savedKey || '' }
    }
    return { ...(saved || PRESETS[0]), apiKey: remembered }
  } catch {
    return { ...PRESETS[0], apiKey: '' }
  }
}
function useSettings() {
  const [s, setS] = useState<Any>(loadSettings)
  const save = (v: Any, remember: boolean) => {
    setS(v)
    const { apiKey, ...rest } = v
    localStorage.setItem('ulh-model-settings', JSON.stringify(rest))
    if (remember && apiKey) localStorage.setItem(REMEMBER_KEY, apiKey)
    else localStorage.removeItem(REMEMBER_KEY)
  }
  return [s, save] as const
}
function Md({ text }: { text: string }) {
  const html = useMemo(() => renderMd(text || ''), [text])
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
}
function Ring({ pct, color }: { pct: number; color: string }) {
  const r = 26,
    c = 2 * Math.PI * r
  return (
    <svg width="64" height="64">
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 32 32)" strokeLinecap="round" />
      <text x="32" y="37" textAnchor="middle" fontSize="14" fill="var(--text)" fontWeight="700">
        {Math.round(pct)}%
      </text>
    </svg>
  )
}

export default function App() {
  const [state, setState] = useState<Any>(null)
  const [view, setView] = useState<Any>({ name: 'home' })
  const [theme, setTheme] = useState(localStorage.getItem('ulh-theme') || 'dark')
  const [settings, saveSettings] = useSettings()
  const [showModel, setShowModel] = useState(false)
  const [err, setErr] = useState('')
  const reload = () =>
    api('/api/state')
      .then(setState)
      .catch((e) => setErr(e.message))
  useEffect(() => {
    reload()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('ulh-theme', theme)
  }, [theme])
  if (!state) return <div style={{ padding: 40 }}>{err || '加载中…'}</div>
  const nav = [
    { name: 'home', label: '学习首页', icon: Home },
    { name: 'courses', label: '课程中心', icon: BookOpen },
    { name: 'labs', label: '实验中心', icon: FlaskConical },
    { name: 'notes', label: '知识库', icon: Library },
    { name: 'review', label: '复习与测试', icon: RefreshCw },
    { name: 'tutor', label: 'AI 导师', icon: Bot },
  ]
  const go = (v: Any) => setView(v)
  const ctx = { state, reload, go, settings, setShowModel }
  return (
    <div className="flex min-h-screen">
      <aside className="hidden md:flex flex-col w-60 shrink-0 p-5 gap-1 sticky top-0 h-screen" style={{ borderRight: '1px solid var(--border)' }}>
        <div className="font-bold text-lg mb-1">
          Universal
          <br />
          Learning Hub
        </div>
        <div className="faint text-xs mb-5">本机版 · 数据在自己电脑</div>
        {nav.map((n) => (
          <button
            key={n.name}
            onClick={() => go({ name: n.name })}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left"
            style={{
              background: view.name === n.name ? 'var(--surface2)' : 'transparent',
              color: view.name === n.name ? 'var(--accent)' : 'var(--text)',
              fontWeight: view.name === n.name ? 700 : 400,
            }}
          >
            <n.icon size={19} />
            {n.label}
          </button>
        ))}
        <div className="mt-auto flex flex-col gap-2">
          <button className="btn-ghost flex items-center gap-2 justify-center" onClick={() => setShowModel(true)}>
            <Settings2 size={16} />
            {settings.model ? `${settings.provider} · ${settings.model}` : '未配置模型'}
          </button>
          <button className="btn-ghost flex items-center gap-2 justify-center" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            {theme === 'dark' ? '浅色模式' : '深色模式'}
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 px-4 md:px-8 py-6 pb-24 md:pb-10 max-w-6xl mx-auto w-full">
        <div className="md:hidden flex justify-between items-center mb-4">
          <div className="font-bold">Learning Hub</div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setShowModel(true)}>
              <Settings2 size={16} />
            </button>
            <button className="btn-ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
        {view.name === 'home' && <HomeView {...ctx} />}
        {view.name === 'courses' && <CoursesView {...ctx} />}
        {view.name === 'course' && <CourseView {...ctx} id={view.id} />}
        {view.name === 'lesson' && <LessonView {...ctx} id={view.id} />}
        {view.name === 'labs' && <LabsView {...ctx} />}
        {view.name === 'lab' && <LabView {...ctx} id={view.id} />}
        {view.name === 'notes' && <NotesView {...ctx} />}
        {view.name === 'review' && <ReviewView {...ctx} />}
        {view.name === 'tutor' && <TutorView {...ctx} />}
      </main>
      <nav className="md:hidden fixed bottom-0 left-0 right-0 flex justify-around py-2" style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)' }}>
        {nav.map((n) => (
          <button
            key={n.name}
            onClick={() => go({ name: n.name })}
            className="flex flex-col items-center text-[11px] gap-0.5"
            style={{ color: view.name === n.name ? 'var(--accent)' : 'var(--muted)' }}
          >
            <n.icon size={20} />
            {n.label.replace('学习', '').replace('中心', '').replace('与测试', '')}
          </button>
        ))}
      </nav>
      {showModel && <ModelModal settings={settings} save={saveSettings} close={() => setShowModel(false)} />}
    </div>
  )
}

function ModelModal({ settings, save, close }: Any) {
  const [s, setS] = useState({ ...settings })
  const [msg, setMsg] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [remember, setRemember] = useState(() => !!localStorage.getItem(REMEMBER_KEY))
  const act = async (fn: () => Promise<string>) => {
    setBusy(true)
    setMsg('')
    try {
      setMsg(await fn())
    } catch (e: Any) {
      setMsg(e.message)
    }
    setBusy(false)
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,.55)' }}>
      <div className="card p-6 w-full max-w-md max-h-[90vh] overflow-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="font-bold text-lg">AI 模型设置</h2>
          <button onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        <p className="muted text-sm mb-4">独立版没有内置模型，AI 功能走你自己的 API。Key 默认只存在本次会话内存，勾选“记住”才写入本机浏览器 localStorage；调用时转发、不落库。</p>
        <label className="text-sm muted">服务商</label>
        <select
          className="input mb-3"
          value={s.provider}
          onChange={(e) => {
            const p = PRESETS.find((x) => x.provider === e.target.value)!
            setS({ ...s, ...p })
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.provider}>{p.provider}</option>
          ))}
        </select>
        <label className="text-sm muted">Base URL</label>
        <input className="input mb-3" value={s.baseUrl} onChange={(e) => setS({ ...s, baseUrl: e.target.value })} placeholder="https://api.deepseek.com" />
        <label className="text-sm muted">模型名</label>
        <input className="input mb-3" value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })} list="model-list" placeholder="deepseek-v4-flash" />
        <datalist id="model-list">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <label className="text-sm muted">API Key{s.provider?.includes('Ollama') ? '（本机 Ollama 可不填）' : ''}</label>
        <input className="input mb-3" type="password" value={s.apiKey || ''} onChange={(e) => setS({ ...s, apiKey: e.target.value })} placeholder="sk-..." />
        <label className="flex items-center gap-2 text-sm muted mb-4">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          记住 API Key（明文保存到本机浏览器，公共电脑勿勾选）
        </label>
        {msg && (
          <div className="text-sm mb-3 p-3 rounded-xl" style={{ background: 'var(--surface2)' }}>
            {msg}
          </div>
        )}
        <div className="flex gap-2 flex-wrap">
          <button
            className="btn-ghost"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const r = await api('/api/ai/test', { method: 'POST', body: { settings: s } })
                return `连接正常，模型回复：${r.reply}`
              })
            }
          >
            测试连接
          </button>
          <button
            className="btn-ghost"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const r = await api('/api/ai/models', { method: 'POST', body: { settings: s } })
                setModels(r.models)
                return `获取到 ${r.models.length} 个模型，点模型名输入框可选择`
              })
            }
          >
            获取模型列表
          </button>
          <button
            className="btn"
            onClick={() => {
              if (!s.baseUrl || !s.model || (!s.apiKey && !s.provider?.includes('Ollama'))) {
                setMsg('地址、模型名、API Key 三项都要填（Ollama 除外）')
                return
              }
              save(s, remember)
              close()
            }}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  )
}

function HomeView({ state, reload, go }: Any) {
  const hour = new Date().getHours()
  const greet = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'
  const overview = learningOverview(state)
  const due = state.lessons.filter((l: Any) => isDue(l))
  const [taskTitle, setTaskTitle] = useState('')
  const [goalTitle, setGoalTitle] = useState('')
  const week = useMemo(() => weekActivity(state.activity), [state])
  const maxWeek = Math.max(1, ...week.map((w) => w.n))
  return (
    <div>
      <h1 className="text-2xl font-bold">{greet}</h1>
      <p className="muted mt-1 mb-5">今天推进一个知识单元</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {[
          ['已完成知识点', `${overview.done}/${overview.total}`],
          ['待复习', overview.due],
          ['未解决错题', overview.openMistakes],
          ['课程', overview.activeCourses],
        ].map(([k, v]: Any) => (
          <div key={k} className="card p-4">
            <div className="text-2xl font-bold">{v}</div>
            <div className="muted text-sm mt-1">{k}</div>
          </div>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4 mb-5">
        <div className="card p-5">
          <h3 className="font-bold flex gap-2 items-center mb-3">
            <ListTodo size={18} />
            今日任务
          </h3>
          {state.tasks.length === 0 && <p className="muted text-sm">暂无任务，加一条吧。</p>}
          {state.tasks.map((t: Any) => (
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
        <div className="card p-5">
          <h3 className="font-bold mb-3">本周学习统计</h3>
          <div className="flex items-end gap-2 h-24">
            {week.map((w) => (
              <div key={w.d} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-xs muted">{w.n || ''}</span>
                <div style={{ height: `${Math.max(4, (w.n / maxWeek) * 64)}px`, background: 'var(--accent)', width: '70%', borderRadius: 6 }} />
                <span className="text-xs faint">{w.d}</span>
              </div>
            ))}
          </div>
          <h3 className="font-bold flex gap-2 items-center mt-5 mb-2">
            <Target size={18} />
            学习目标
          </h3>
          {state.goals.length === 0 && <p className="muted text-sm">暂无目标。</p>}
          {state.goals.map((g: Any) => (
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
        <div className="card p-5 mb-5">
          <h3 className="font-bold mb-2">待复习（{due.length}）</h3>
          {due.slice(0, 8).map((l: Any) => (
            <button key={l.id} className="block py-1 text-left" onClick={() => go({ name: 'review' })}>
              {l.title}
            </button>
          ))}
        </div>
      )}
      <h3 className="font-bold text-lg mb-3">正在学习的课程</h3>
      <div className="grid md:grid-cols-2 gap-4 mb-5">
        {state.courses
          .filter((c: Any) => c.status === 'active')
          .map((c: Any) => (
            <CourseCard key={c.id} c={c} go={go} />
          ))}
      </div>
      <div className="card p-5">
        <h3 className="font-bold mb-3">最近记录</h3>
        {state.activity.length === 0 && <p className="muted text-sm">暂无记录。</p>}
        {state.activity.slice(0, 10).map((a: Any) => (
          <div key={a.id} className="flex justify-between gap-3 py-1.5 text-sm">
            <span>{a.label}</span>
            <span className="faint shrink-0">{new Date(a.createdAt).toLocaleString('zh-CN')}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
function CourseCard({ c, go }: Any) {
  const pct = c.totalLessons ? (c.doneLessons / c.totalLessons) * 100 : 0
  return (
    <div className="card p-5 flex gap-4 cursor-pointer" onClick={() => go({ name: 'course', id: c.id })}>
      <Ring pct={pct} color={c.color} />
      <div className="min-w-0">
        <div className="font-bold flex items-center gap-2">
          <span style={{ width: 10, height: 10, borderRadius: 3, background: c.color, display: 'inline-block' }} />
          {c.title}
        </div>
        <div className="muted text-sm mt-1 line-clamp-2">{c.description}</div>
        <div className="text-sm mt-2">
          下一课：{c.nextLessonTitle || '已全部完成'} · 知识点 {c.doneLessons}/{c.totalLessons}
          {c.totalLabs ? ` · 实验 ${c.doneLabs}/${c.totalLabs}` : ''}
        </div>
      </div>
    </div>
  )
}
const CATEGORIES = ['计算机基础', 'Linux 与系统运维', '计算机网络', '编程语言', '软件开发', '数据库', 'AI 与人工智能', '云计算与 DevOps', '网络安全', '英语与语言学习', '自定义课程']
function CoursesView({ state, reload, go, settings }: Any) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('全部')
  const [showArchived, setShowArchived] = useState(false)
  const [form, setForm] = useState<Any>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const list = state.courses.filter((c: Any) => (showArchived ? c.status === 'archived' : c.status === 'active') && (cat === '全部' || c.category === cat) && (c.title + c.description).includes(q))
  const submit = async () => {
    setBusy(true)
    setMsg('')
    try {
      if (form.id) await api(`/api/courses/${form.id}`, { method: 'PATCH', body: form })
      else {
        const r = await api('/api/courses', { method: 'POST', body: { ...form, settings } })
        if (r.outlineError) setMsg(`课程已建，但 AI 大纲生成失败：${r.outlineError}`)
      }
      setForm(null)
      reload()
    } catch (e: Any) {
      setMsg(e.message)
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
        {list.map((c: Any) => (
          <div key={c.id}>
            <CourseCard c={c} go={go} />
            <div className="flex gap-2 mt-2">
              <button className="btn-ghost text-sm flex gap-1 items-center" onClick={() => setForm({ ...c })}>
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
function CourseView({ state, reload, go, id, settings }: Any) {
  const c = state.courses.find((x: Any) => x.id === id)
  const [tab, setTab] = useState('route')
  const [newStage, setNewStage] = useState('')
  const [newLesson, setNewLesson] = useState<Any>({})
  const [labTopic, setLabTopic] = useState('')
  const [msg, setMsg] = useState('')
  if (!c) return <p>课程不存在</p>
  const stages = state.stages.filter((s: Any) => s.courseId === id)
  const labs = state.labs.filter((l: Any) => l.courseId === id)
  const mistakes = state.mistakes.filter((m: Any) => m.courseId === id)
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
        {[
          ['route', '学习路线'],
          ['labs', `实验（${labs.length}）`],
          ['mistakes', `错题（${mistakes.filter((m: Any) => !m.resolved).length}）`],
        ].map(([k, v]) => (
          <button key={k} className={tab === k ? 'btn' : 'btn-ghost'} onClick={() => setTab(k)}>
            {v}
          </button>
        ))}
      </div>
      {msg && <div className="card p-3 mb-4 text-sm">{msg}</div>}
      {tab === 'route' && (
        <div>
          {stages.map((s: Any) => (
            <div key={s.id} className="card p-5 mb-4">
              <h3 className="font-bold mb-3">{s.title}</h3>
              {state.lessons
                .filter((l: Any) => l.stageId === s.id)
                .map((l: Any) => (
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
          {labs.map((l: Any) => (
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
                } catch (e: Any) {
                  setMsg(e.message)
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
function MistakeList({ mistakes, reload }: Any) {
  if (!mistakes.length) return <p className="muted">暂无错题。</p>
  return (
    <div>
      {mistakes.map((m: Any) => (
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
function LessonView({ reload, go, id, settings, setShowModel }: Any) {
  const [l, setL] = useState<Any>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [answer, setAnswer] = useState('')
  useEffect(() => {
    api(`/api/lessons/${id}`)
      .then(setL)
      .catch((e) => setMsg(e.message))
  }, [id])
  if (!l) return <p>{msg || '加载中…'}</p>
  const gen = async (force = false) => {
    setBusy(true)
    setMsg('')
    try {
      const r = await api(`/api/lessons/${id}/generate`, { method: 'POST', body: { settings, force } })
      setL({ ...l, contentMd: r.contentMd, status: l.status === 'todo' ? 'learning' : l.status })
      setMsg(r.cached ? '已用缓存讲解（不消耗额度）' : `由 ${r.modelLabel} 生成并已缓存`)
      reload()
    } catch (e: Any) {
      setMsg(e.message)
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
            } catch (e: Any) {
              setMsg(e.message)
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
function LabsView({ state, go }: Any) {
  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">实验中心</h1>
      <p className="muted text-sm mb-4">安全守则：实验优先在 Ubuntu 24.04 虚拟机；删除、分区、格式化、改系统配置前先确认风险；网络实验仅限本人拥有或已获授权的环境。</p>
      {state.courses.map((c: Any) => {
        const labs = state.labs.filter((l: Any) => l.courseId === c.id)
        if (!labs.length) return null
        return (
          <div key={c.id} className="mb-6">
            <h3 className="font-bold mb-2">{c.title}</h3>
            {labs.map((l: Any) => (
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
function LabView({ reload, go, id }: Any) {
  const [l, setL] = useState<Any>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    api(`/api/labs/${id}`).then(setL)
  }, [id])
  if (!l) return <p>加载中…</p>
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
function NotesView({ state }: Any) {
  const [notes, setNotes] = useState<Any[]>([])
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Any>(null)
  const [preview, setPreview] = useState(false)
  const load = () => api('/api/notes').then((r) => setNotes(r.notes))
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
      {edit && (
        <div className="card p-5 mb-5">
          <input className="input mb-2" placeholder="标题" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
          <div className="flex gap-2 mb-2">
            <select className="input" value={edit.courseId ?? ''} onChange={(e) => setEdit({ ...edit, courseId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">不关联课程</option>
              {state.courses.map((c: Any) => (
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
                await api('/api/notes', { method: 'POST', body: edit })
                setEdit(null)
                load()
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
                {n.courseTitle || ''} {n.tags && `· ${n.tags}`} · {new Date(n.updatedAt).toLocaleString('zh-CN')}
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
                setEdit({ ...n })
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
function ReviewView({ state, reload, go, settings }: Any) {
  const due = state.lessons.filter((l: Any) => isDue(l))
  const [courseId, setCourseId] = useState(state.courses[0]?.id)
  const [quiz, setQuiz] = useState<Any>(null)
  const [answers, setAnswers] = useState<Any>({})
  const [result, setResult] = useState<Any>(null)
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
        {due.map((l: Any) => (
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
              .filter((c: Any) => c.status === 'active')
              .map((c: Any) => (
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
                const r = await api('/api/quiz/generate', { method: 'POST', body: { courseId, settings } })
                setQuiz(r.questions)
                setMsg(`由 ${r.modelLabel} 出题`)
              } catch (e: Any) {
                setMsg(e.message)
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
            {quiz.map((qq: Any, i: number) => (
              <div key={i} className="mb-5">
                <div className="font-bold mb-2">
                  {i + 1}. {qq.question}
                </div>
                {qq.options.map((o: string, j: number) => (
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
                    const r = await api('/api/quiz/submit', { method: 'POST', body: { courseId, questions: quiz, answers: quiz.map((_: Any, i: number) => answers[i] ?? -1), settings } })
                    setResult(r)
                    reload()
                  } catch (e: Any) {
                    setMsg(e.message)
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
            {state.attempts.slice(0, 5).map((a: Any) => (
              <div key={a.id} className="text-sm muted py-0.5">
                {new Date(a.createdAt).toLocaleString('zh-CN')} · {a.correct}/{a.total}（{Math.round(a.score)} 分）
              </div>
            ))}
          </div>
        )}
      </div>
      <h3 className="font-bold text-lg mb-3">错题本（未解决 {state.mistakes.filter((m: Any) => !m.resolved).length}）</h3>
      <MistakeList mistakes={state.mistakes} reload={reload} />
    </div>
  )
}
function TutorView({ state, settings, setShowModel }: Any) {
  const [courseId, setCourseId] = useState<Any>('')
  const [msgs, setMsgs] = useState<Any[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const load = () => api(`/api/tutor${courseId ? `?courseId=${courseId}` : ''}`).then((r) => setMsgs(r.messages))
  useEffect(() => {
    load()
  }, [courseId])
  const send = async () => {
    if (!input.trim()) return
    setBusy(true)
    setMsg('')
    const text = input
    setInput('')
    setMsgs([...msgs, { role: 'user', content: text }])
    try {
      const r = await api('/api/tutor', { method: 'POST', body: { courseId: courseId || null, message: text, settings } })
      setMsgs((m) => [...m, { role: 'assistant', content: r.reply, modelLabel: r.modelLabel }])
    } catch (e: Any) {
      setMsg(e.message)
      load()
    }
    setBusy(false)
  }
  return (
    <div>
      <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
        <h1 className="text-2xl font-bold">AI 导师</h1>
        <button className="btn-ghost flex gap-2 items-center" onClick={() => setShowModel(true)}>
          <Settings2 size={16} />
          当前模型：{settings.model ? `${settings.provider} · ${settings.model}` : '未配置，点此填 Key'}
        </button>
      </div>
      <div className="flex gap-2 mb-4">
        <select className="input" style={{ width: 260 }} value={courseId} onChange={(e) => setCourseId(e.target.value ? Number(e.target.value) : '')}>
          <option value="">通用对话</option>
          {state.courses
            .filter((c: Any) => c.status === 'active')
            .map((c: Any) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
        </select>
        <button
          className="btn-ghost"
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
        {msgs.length === 0 && <p className="muted">问点什么吧。导师会先讲原理、一次一个单元，并用提问检查你的理解。</p>}
        {msgs.map((m, i) => (
          <div key={i} className="card p-4" style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%', background: m.role === 'user' ? 'var(--surface2)' : 'var(--surface)' }}>
            <Md text={m.content} />
            {m.modelLabel && <div className="faint text-xs mt-2">{m.modelLabel}</div>}
          </div>
        ))}
        {busy && <p className="muted text-sm">导师思考中…</p>}
      </div>
      <div className="flex gap-2 sticky bottom-20 md:bottom-4">
        <textarea
          className="input"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入问题，Ctrl+Enter 发送"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send()
          }}
        />
        <button className="btn shrink-0 flex items-center gap-1" disabled={busy} onClick={send}>
          <Send size={16} />
          发送
        </button>
      </div>
    </div>
  )
}
