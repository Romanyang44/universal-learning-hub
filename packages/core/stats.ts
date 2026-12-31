export function isDue(lesson: { status?: string; nextReviewAt?: string | null }, now = new Date()) {
  return lesson.status === 'done' && !!lesson.nextReviewAt && new Date(lesson.nextReviewAt) <= now
}

export function weekActivity(activity: { kind: string; createdAt: string }[], now = new Date()) {
  const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  const counts = Array(7).fill(0)
  const monday = new Date(now.getTime())
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
  monday.setHours(0, 0, 0, 0)
  for (const a of activity) {
    const d = new Date(a.createdAt)
    const i = Math.floor((d.getTime() - monday.getTime()) / 86400000)
    if (i >= 0 && i < 7 && a.kind !== 'course') counts[i]++
  }
  return days.map((d, i) => ({ d, n: counts[i] }))
}

export function learningOverview(state: { lessons: { status?: string; nextReviewAt?: string | null }[]; mistakes: { resolved?: unknown }[]; courses: { status?: string }[] }, now = new Date()) {
  return {
    total: state.lessons.length,
    done: state.lessons.filter((l) => l.status === 'done').length,
    due: state.lessons.filter((l) => isDue(l, now)).length,
    openMistakes: state.mistakes.filter((m) => !m.resolved).length,
    activeCourses: state.courses.filter((c) => c.status === 'active').length,
  }
}
