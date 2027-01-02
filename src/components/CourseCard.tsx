import type { Course } from '../../packages/core'
import type { Route } from '../lib/router'
import { Ring } from './Ring'

export function CourseCard({ c, go }: { c: Course; go: (route: Route) => void }) {
  const pct = c.totalLessons ? ((c.doneLessons ?? 0) / c.totalLessons) * 100 : 0
  return (
    <div className="card course-card p-5 flex gap-4 cursor-pointer" onClick={() => go({ name: 'course', id: c.id })}>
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
