import type { AppState, ChatMessage, Course, ExportPayload, LabDetail, LessonDetail, LessonStatus, ModelSettings, Note, Stage, TutorMessage } from './models'
import type { ReviewRating } from './srs'
import type { QuizQuestion } from './quiz'

export interface AiProvider {
  chat(settings: ModelSettings, messages: ChatMessage[], jsonMode?: boolean): Promise<string>
  stream(settings: ModelSettings, messages: ChatMessage[], signal?: AbortSignal): AsyncIterable<string>
  test(settings: ModelSettings): Promise<{ ok: true; reply: string; modelLabel: string }>
  listModels(settings: ModelSettings): Promise<{ models: string[] }>
}

export interface KeyStore {
  get(): string | null
  set(value: string | null): void
}

export interface CourseCreateRepoInput {
  title: string
  category: string
  description: string
  goal: string
  color: string
  icon: string
  status: string
}

export interface CoursePatch {
  title?: string
  category?: string
  description?: string
  goal?: string
  status?: string
}

export interface LabCreateRepoInput {
  courseId: number
  title: string
  objective: string
  environment: string
  principle: string
  stepsMd: string
  commands: string
  expected: string
  commonErrors: string
  troubleshooting: string
  summary: string
}

export interface NoteUpsertInput {
  id?: number
  courseId: number | null
  title: string
  contentMd: string
  tags: string
  favorite: boolean | number | undefined
}

export interface TutorExchangeInput {
  courseId: number | null
  user: string
  reply: string
  modelLabel: string
}

export interface TutorMessageInput {
  courseId: number | null
  role: string
  content: string
  modelLabel?: string | null
}

export interface QuizResultInput {
  courseId: number
  total: number
  correct: number
  score: number
  wrong: MistakeInput[]
}

export interface MistakeInput {
  question: string
  userAnswer: string
  correctAnswer: string
  explanation: string
}

export type TodoKind = 'tasks' | 'goals'

export interface Repository {
  counts(): Promise<Record<string, number>>
  getState(): Promise<AppState>
  getCourse(id: number): Promise<Course | null>
  createCourse(input: CourseCreateRepoInput): Promise<number>
  updateCourse(id: number, patch: CoursePatch): Promise<void>
  deleteCourse(id: number): Promise<void>
  createStage(courseId: number, title: string, sort?: number): Promise<number>
  getStage(id: number): Promise<Stage | null>
  createLesson(input: { courseId: number; stageId: number; title: string; sort?: number }): Promise<number>
  addOutline(courseId: number, stages: { title: string; lessons: string[] }[]): Promise<void>
  getLesson(id: number): Promise<LessonDetail | null>
  updateLessonContent(id: number, contentMd: string): Promise<void>
  updateLessonStatus(id: number, status: LessonStatus, nextReviewAt: string | null): Promise<void>
  updateLessonReview(id: number, step: number, mastery: number, nextReviewAt: string): Promise<void>
  deleteLesson(id: number): Promise<void>
  getLab(id: number): Promise<LabDetail | null>
  updateLabStatus(id: number, status: string): Promise<void>
  createLab(input: LabCreateRepoInput): Promise<number>
  listNotes(): Promise<Note[]>
  upsertNote(input: NoteUpsertInput): Promise<number>
  deleteNote(id: number): Promise<void>
  createTodo(kind: TodoKind, title: string): Promise<number>
  setTodoDone(kind: TodoKind, id: number, done: boolean): Promise<void>
  deleteTodo(kind: TodoKind, id: number): Promise<void>
  setMistakeResolved(id: number, resolved: boolean): Promise<void>
  listTutorMessages(courseId: number | null): Promise<TutorMessage[]>
  clearTutorMessages(): Promise<void>
  addTutorMessage(input: TutorMessageInput): Promise<number>
  addTutorExchange(input: TutorExchangeInput): Promise<void>
  logActivity(courseId: number | null, kind: string, label: string): Promise<void>
  lessonTitles(courseId: number, learnedOnly: boolean, limit: number): Promise<string[]>
  saveQuizResults(input: QuizResultInput): Promise<void>
  exportData(): Promise<ExportPayload>
  importData(data: unknown): Promise<Record<string, number>>
}

export interface CreateCourseInput {
  title: string
  category?: string
  description?: string
  goal?: string
  withAiOutline?: boolean
  settings?: ModelSettings
}

export type UpdateCourseInput = CoursePatch

export interface GenerateLessonResult {
  contentMd: string
  cached: boolean
  modelLabel: string
}

export interface ReviewResult {
  ok: true
  nextReviewDays: number
}

export interface CreateLabInput {
  courseId: number
  topic: string
  settings: ModelSettings
}

export interface SendTutorInput {
  courseId?: number | null
  message: string
  settings: ModelSettings
}

export interface SubmitQuizInput {
  courseId: number
  questions: QuizQuestion[]
  answers: number[]
  settings?: ModelSettings
}

export interface QuizResult {
  correct: number
  total: number
  analysis: string
  modelLabel: string
}

export interface SaveNoteInput {
  id?: number
  courseId?: number | null
  title: string
  contentMd?: string
  tags?: string
  favorite?: boolean | number
}

export interface LearningService {
  health(): Promise<{ ok: true; counts: Record<string, number>; dbPath: string }>
  getState(): Promise<AppState>
  exportData(): Promise<ExportPayload>
  importData(data: unknown): Promise<{ ok: true; counts: Record<string, number>; backupPath: string }>
  createCourse(input: CreateCourseInput): Promise<{ id: number; outlineGenerated: boolean; outlineError: string }>
  updateCourse(id: number, patch: UpdateCourseInput): Promise<{ ok: true }>
  deleteCourse(id: number): Promise<{ ok: true }>
  createStage(courseId: number, title: string): Promise<{ id: number }>
  createLesson(stageId: number, title: string): Promise<{ id: number }>
  getLesson(id: number): Promise<LessonDetail>
  generateLesson(id: number, settings: ModelSettings, force: boolean): Promise<GenerateLessonResult>
  updateLesson(id: number, status: LessonStatus): Promise<{ ok: true }>
  deleteLesson(id: number): Promise<{ ok: true }>
  reviewLesson(id: number, rating: ReviewRating): Promise<ReviewResult>
  getLab(id: number): Promise<LabDetail>
  updateLab(id: number, status: string): Promise<{ ok: true }>
  createLab(input: CreateLabInput): Promise<{ id: number; modelLabel: string }>
  listNotes(): Promise<{ notes: Note[] }>
  saveNote(input: SaveNoteInput): Promise<{ id: number }>
  deleteNote(id: number): Promise<{ ok: true }>
  createTodo(kind: TodoKind, title: string): Promise<{ id: number }>
  updateTodo(kind: TodoKind, id: number, done: boolean): Promise<{ ok: true }>
  deleteTodo(kind: TodoKind, id: number): Promise<{ ok: true }>
  resolveMistake(id: number, resolved: boolean): Promise<{ ok: true }>
  listTutor(courseId: number | null): Promise<{ messages: TutorMessage[] }>
  clearTutor(): Promise<{ ok: true }>
  sendTutor(input: SendTutorInput): Promise<{ reply: string; modelLabel: string }>
  streamTutor(input: SendTutorInput, signal: AbortSignal, onDelta: (delta: string) => void): Promise<{ reply: string; modelLabel: string }>
  generateQuiz(courseId: number, settings: ModelSettings): Promise<{ questions: QuizQuestion[]; modelLabel: string }>
  submitQuiz(input: SubmitQuizInput): Promise<QuizResult>
  testAi(settings: ModelSettings): Promise<{ ok: true; reply: string; modelLabel: string }>
  listAiModels(settings: ModelSettings): Promise<{ models: string[] }>
  completeAi(settings: ModelSettings, messages: ChatMessage[], jsonMode?: boolean): Promise<{ content: string }>
  streamAi(settings: ModelSettings, messages: ChatMessage[], signal: AbortSignal, onDelta: (delta: string) => void): Promise<{ done: true }>
}

export type { Course, LessonDetail, ModelSettings, Note, TutorMessage }
