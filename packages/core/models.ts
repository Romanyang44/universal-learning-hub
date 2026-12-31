export interface ModelSettings {
  provider?: string
  baseUrl?: string
  model?: string
  apiKey?: string
}

export interface ChatMessage {
  role: string
  content: string
}

export type LessonStatus = 'todo' | 'learning' | 'done'

export interface Course {
  id: number
  uid?: string
  title: string
  category: string
  description: string
  goal: string
  color: string
  icon: string
  status: string
  createdAt?: string
  updatedAt?: string
  rev?: number
  totalLessons?: number
  doneLessons?: number
  learningLessons?: number
  totalLabs?: number
  doneLabs?: number
  nextLessonId?: number | null
  nextLessonTitle?: string | null
}

export interface Stage {
  id: number
  courseId: number
  title: string
  sort: number
  uid?: string
  createdAt?: string
  updatedAt?: string
  rev?: number
}

export interface Lesson {
  id: number
  courseId: number
  stageId: number
  title: string
  status: LessonStatus
  mastery: number
  lastStudiedAt?: string | null
  nextReviewAt?: string | null
  reviewStep: number
  sort: number
  hasContent?: boolean
}

export interface LessonDetail extends Lesson {
  contentMd: string | null
  courseTitle: string
  stageTitle: string
}

export interface Lab {
  id: number
  courseId: number
  title: string
  objective: string
  status: string
}

export interface LabDetail extends Lab {
  environment: string
  principle: string
  stepsMd: string
  commands: string
  expected: string
  commonErrors: string
  troubleshooting: string
  summary: string
  courseTitle: string
}

export interface Note {
  id: number
  courseId: number | null
  title: string
  contentMd: string
  tags: string
  favorite: number
  courseTitle?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface Mistake {
  id: number
  courseId: number
  question: string
  userAnswer: string
  correctAnswer: string
  explanation: string
  resolved: number
}

export interface QuizAttempt {
  id: number
  courseId: number
  total: number
  correct: number
  score: number
  createdAt: string
}

export interface TutorMessage {
  id: number
  courseId: number | null
  role: string
  content: string
  modelLabel?: string | null
  createdAt?: string
}

export interface Task {
  id: number
  title: string
  done: number
}

export type Goal = Task

export interface Activity {
  id: number
  courseId: number | null
  kind: string
  label: string
  createdAt: string
}

export interface AppState {
  courses: Course[]
  stages: Stage[]
  lessons: Lesson[]
  labs: Lab[]
  tasks: Task[]
  goals: Goal[]
  activity: Activity[]
  mistakes: Mistake[]
  attempts: QuizAttempt[]
}

export interface ExportPayload {
  version: 1
  exported_at: string
  tables: Record<string, Record<string, unknown>[]>
}
