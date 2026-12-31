export const REVIEW_STEPS = [1, 3, 7, 15, 30, 60]
export type ReviewRating = 'again' | 'hard' | 'good' | 'easy'

export function reviewSchedule(currentStep: number | null | undefined, rating: string, nowMs = Date.now()) {
  let step = currentStep || 0
  if (rating === 'again') step = 0
  else if (rating === 'hard') step = Math.max(0, step)
  else if (rating === 'good') step = Math.min(REVIEW_STEPS.length - 1, step + 1)
  else step = Math.min(REVIEW_STEPS.length - 1, step + 2)
  const days = rating === 'again' ? 0.04 : REVIEW_STEPS[step] * (rating === 'hard' ? 0.5 : 1)
  const mastery = Math.min(5, step + (rating === 'again' ? 0 : 1))
  return { step, mastery, days, nextReviewAt: new Date(nowMs + days * 86400000).toISOString() }
}

export interface QuizQuestion {
  question: string
  options: string[]
  answer: number
  explanation?: string
  lessonTitle?: string
}

export function gradeQuiz(questions: QuizQuestion[], answers: number[]) {
  let correct = 0
  const wrong: (QuizQuestion & { userAnswer: number | undefined })[] = []
  questions.forEach((qq, i) => {
    if (answers[i] === qq.answer) correct++
    else wrong.push({ ...qq, userAnswer: answers[i] })
  })
  const total = questions.length
  return { correct, total, score: total ? (correct / total) * 100 : 0, wrong }
}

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
