import { useEffect, useState } from 'react'
import { Home, BookOpen, FlaskConical, Library, RefreshCw, Bot, Sun, Moon, Settings2, Database, Download } from 'lucide-react'
import type { AppState } from '../packages/core'
import { profile } from './config/profile'
import { ModelModal } from './components/ModelModal'
import { DataModal } from './components/DataModal'
import { useHashRoute } from './hooks/useHashRoute'
import { usePwa } from './hooks/usePwa'
import { useSettings } from './hooks/useSettings'
import { api } from './lib/api'
import { getLastExport, REMINDER_DISMISSED_KEY } from './lib/backup-meta'
import { HomeView } from './views/HomeView'
import { CoursesView } from './views/CoursesView'
import { CourseView } from './views/CourseView'
import { LessonView } from './views/LessonView'
import { LabsView } from './views/LabsView'
import { LabView } from './views/LabView'
import { NotesView } from './views/NotesView'
import { ReviewView } from './views/ReviewView'
import { TutorView } from './views/TutorView'

const nav = [
  { name: 'home', label: '学习首页', icon: Home },
  { name: 'courses', label: '课程中心', icon: BookOpen },
  { name: 'labs', label: '实验中心', icon: FlaskConical },
  { name: 'notes', label: '知识库', icon: Library },
  { name: 'review', label: '复习与测试', icon: RefreshCw },
  { name: 'tutor', label: 'AI 导师', icon: Bot },
] as const

export default function App() {
  const [state, setState] = useState<AppState | null>(null)
  const { route, go } = useHashRoute()
  const [theme, setTheme] = useState(localStorage.getItem('ulh-theme') || 'dark')
  const [settings, saveSettings] = useSettings()
  const [showModel, setShowModel] = useState(false)
  const [showData, setShowData] = useState(false)
  const [err, setErr] = useState('')
  const [lastExport, setLastExport] = useState<string | null>(() => getLastExport())
  const [reminderDismissed, setReminderDismissed] = useState(() => {
    try {
      return localStorage.getItem(REMINDER_DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  })
  const { offline, updateReady, applyUpdate, canInstall, install } = usePwa()
  const reload = () =>
    api<AppState>('/api/state')
      .then(setState)
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)))
  useEffect(() => {
    reload()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('ulh-theme', theme)
  }, [theme])
  if (!state) return <div style={{ padding: 40 }}>{err || '加载中…'}</div>
  const ctx = { state, reload, go, settings, setShowModel }
  const hasProgress = state.lessons.some((l) => l.status === 'done')
  const showReminder = hasProgress && !lastExport && !reminderDismissed
  const dismissReminder = () => {
    try {
      localStorage.setItem(REMINDER_DISMISSED_KEY, '1')
    } catch {}
    setReminderDismissed(true)
  }
  return (
    <div className="flex min-h-screen">
      <aside className="hidden md:flex flex-col w-60 shrink-0 p-5 gap-1 sticky top-0 h-screen" style={{ borderRight: '1px solid var(--border)' }}>
        <div className="font-bold text-lg mb-1">
          Universal
          <br />
          Learning Hub
        </div>
        <div className="faint text-xs mb-5">{profile.appSubtitle}</div>
        {nav.map((n) => (
          <button
            key={n.name}
            onClick={() => go({ name: n.name })}
            className={`nav-item nav-item-desktop flex items-center gap-3 px-3 py-2.5 rounded-xl text-left ${route.name === n.name ? 'nav-item-active' : ''}`}
          >
            <n.icon size={19} />
            {n.label}
          </button>
        ))}
        <div className="mt-auto flex flex-col gap-2">
          <button className="btn-ghost flex items-center gap-2 justify-center" onClick={() => setShowData(true)}>
            <Database size={16} />
            数据与备份
          </button>
          {canInstall && (
            <button className="btn-ghost flex items-center gap-2 justify-center" onClick={install}>
              <Download size={16} />
              安装应用
            </button>
          )}
          <button
            className="btn-ghost flex items-center gap-2.5 justify-start text-left"
            title={settings.model ? `${settings.provider} · ${settings.model}` : '未配置模型'}
            onClick={() => setShowModel(true)}
          >
            <Settings2 size={16} className="shrink-0" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[11px] muted truncate">{settings.model ? settings.provider : '当前模型'}</span>
              <span className="block text-sm truncate">{settings.model || '未配置'}</span>
            </span>
          </button>
          <button className="btn-ghost flex items-center gap-2 justify-center" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            {theme === 'dark' ? '浅色模式' : '深色模式'}
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 px-4 md:px-8 py-6 max-w-6xl mx-auto w-full">
        <div className="md:hidden app-mobile-top flex justify-between items-center mb-4">
          <div className="font-bold">Learning Hub</div>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setShowData(true)} aria-label="数据与备份">
              <Database size={16} />
            </button>
            {canInstall && (
              <button className="btn-ghost" onClick={install} aria-label="安装应用">
                <Download size={16} />
              </button>
            )}
            <button className="btn-ghost" onClick={() => setShowModel(true)} aria-label="模型设置">
              <Settings2 size={16} />
            </button>
            <button className="btn-ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="切换主题">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
        {offline && (
          <div className="card p-3 mb-4 text-sm" role="status">
            当前处于离线状态：课程阅读、笔记、学习进度、复习等本地功能可用；AI 功能需要本地服务与网络。
          </div>
        )}
        {updateReady && (
          <div className="card p-3 mb-4 text-sm flex flex-wrap items-center gap-2" role="status">
            发现新版本，更新后刷新页面生效。
            <button className="btn-ghost text-sm" onClick={applyUpdate}>
              立即更新
            </button>
          </div>
        )}
        {showReminder && (
          <div className="card p-3 mb-4 text-sm flex flex-wrap items-center gap-2" role="status">
            本地数据仅保存在当前浏览器，清理站点数据会丢失；建议定期导出备份。
            <button className="btn-ghost text-sm" onClick={() => setShowData(true)}>
              导出备份
            </button>
            <button className="btn-ghost text-sm" onClick={dismissReminder}>
              稍后
            </button>
          </div>
        )}
        <div key={`${route.name}:${route.id ?? ''}`} className="view-enter">
          {route.name === 'home' && <HomeView {...ctx} />}
          {route.name === 'courses' && <CoursesView {...ctx} />}
          {route.name === 'course' && route.id != null && <CourseView {...ctx} id={route.id} />}
          {route.name === 'lesson' && route.id != null && <LessonView {...ctx} id={route.id} />}
          {route.name === 'labs' && <LabsView {...ctx} />}
          {route.name === 'lab' && route.id != null && <LabView {...ctx} id={route.id} />}
          {route.name === 'notes' && <NotesView {...ctx} />}
          {route.name === 'review' && <ReviewView {...ctx} />}
          {route.name === 'tutor' && <TutorView {...ctx} />}
        </div>
      </main>
      <nav className="md:hidden app-bottom-nav fixed bottom-0 left-0 right-0 flex justify-around py-2" style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)' }}>
        {nav.map((n) => (
          <button
            key={n.name}
            onClick={() => go({ name: n.name })}
            className="nav-item flex flex-col items-center text-[11px] gap-0.5"
            style={{ color: route.name === n.name ? 'var(--accent)' : 'var(--muted)' }}
          >
            <n.icon size={20} />
            {n.label.replace('学习', '').replace('中心', '').replace('与测试', '')}
          </button>
        ))}
      </nav>
      {showModel && <ModelModal settings={settings} save={saveSettings} close={() => setShowModel(false)} />}
      {showData && <DataModal close={() => setShowData(false)} onChanged={reload} onExported={() => setLastExport(getLastExport())} />}
    </div>
  )
}
