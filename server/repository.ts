import { now, insertRow, countRows, exportJson, importJson, backupTo } from './db-core'
import type { Db } from './db-core'
import { AppError } from '../packages/core'
import type {
  AppState,
  Course,
  CourseCreateRepoInput,
  CoursePatch,
  ExportPayload,
  LabCreateRepoInput,
  LabDetail,
  LessonDetail,
  LessonStatus,
  Note,
  NoteUpsertInput,
  QuizResultInput,
  Repository,
  Stage,
  TodoKind,
  TutorExchangeInput,
  TutorMessage,
  TutorMessageInput,
} from '../packages/core'

function camelize(o: Record<string, unknown>) {
  const r: Record<string, unknown> = {}
  for (const k in o) r[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = o[k]
  return r
}

export class SqliteRepository implements Repository {
  constructor(private readonly db: Db) {}

  private all(sql: string, ...params: any[]): Record<string, unknown>[] {
    return this.db.prepare(sql).all(...params) as Record<string, unknown>[]
  }

  private one(sql: string, ...params: any[]): Record<string, unknown> | undefined {
    return this.db.prepare(sql).get(...params) as Record<string, unknown> | undefined
  }

  private run(sql: string, ...params: any[]) {
    return this.db.prepare(sql).run(...params)
  }

  async counts() {
    return countRows(this.db)
  }

  async getState(): Promise<AppState> {
    const courses = this.all('SELECT * FROM courses ORDER BY id').map((c) => {
      const lessons = this.all('SELECT * FROM lessons WHERE course_id=? ORDER BY sort,id', c.id)
      const labs = this.all('SELECT * FROM labs WHERE course_id=?', c.id)
      const next = lessons.find((l) => l.status !== 'done')
      return {
        ...camelize(c),
        totalLessons: lessons.length,
        doneLessons: lessons.filter((l) => l.status === 'done').length,
        learningLessons: lessons.filter((l) => l.status === 'learning').length,
        totalLabs: labs.length,
        doneLabs: labs.filter((l) => l.status === 'done').length,
        nextLessonId: next?.id ?? null,
        nextLessonTitle: next?.title ?? null,
      }
    })
    const lessons = this.all('SELECT id,course_id,stage_id,title,status,mastery,last_studied_at,next_review_at,review_step,sort,(content_md IS NOT NULL) AS has_content FROM lessons ORDER BY id').map(
      (l) => ({
        ...camelize(l),
        hasContent: !!l.has_content,
      })
    )
    return {
      courses,
      stages: this.all('SELECT * FROM stages ORDER BY sort,id').map(camelize),
      lessons,
      labs: this.all('SELECT id,course_id,title,objective,status FROM labs ORDER BY id').map(camelize),
      tasks: this.all('SELECT * FROM tasks ORDER BY id DESC').map(camelize),
      goals: this.all('SELECT * FROM goals ORDER BY id DESC').map(camelize),
      activity: this.all('SELECT * FROM activity ORDER BY id DESC LIMIT 50').map(camelize),
      mistakes: this.all('SELECT * FROM mistakes ORDER BY id DESC').map(camelize),
      attempts: this.all('SELECT * FROM quiz_attempts ORDER BY id DESC LIMIT 20').map(camelize),
    } as unknown as AppState
  }

  async getCourse(id: number): Promise<Course | null> {
    const row = this.one('SELECT * FROM courses WHERE id=?', id)
    return row ? (camelize(row) as unknown as Course) : null
  }

  async createCourse(input: CourseCreateRepoInput) {
    return insertRow(this.db, 'courses', { ...input })
  }

  async updateCourse(id: number, patch: CoursePatch) {
    this.run(
      'UPDATE courses SET title=COALESCE(?,title),category=COALESCE(?,category),description=COALESCE(?,description),goal=COALESCE(?,goal),status=COALESCE(?,status),updated_at=?,rev=rev+1 WHERE id=?',
      patch.title ?? null,
      patch.category ?? null,
      patch.description ?? null,
      patch.goal ?? null,
      patch.status ?? null,
      now(),
      id
    )
  }

  async deleteCourse(id: number) {
    this.run('DELETE FROM courses WHERE id=?', id)
  }

  async createStage(courseId: number, title: string, sort = 99) {
    return insertRow(this.db, 'stages', { course_id: courseId, title, sort })
  }

  async getStage(id: number): Promise<Stage | null> {
    const row = this.one('SELECT * FROM stages WHERE id=?', id)
    return row ? (camelize(row) as unknown as Stage) : null
  }

  async createLesson(input: { courseId: number; stageId: number; title: string; sort?: number }) {
    return insertRow(this.db, 'lessons', { course_id: input.courseId, stage_id: input.stageId, title: input.title, status: 'todo', sort: input.sort ?? 99 })
  }

  async addOutline(courseId: number, stages: { title: string; lessons: string[] }[]) {
    this.db.transaction(() => {
      stages.forEach((s, si) => {
        const sid = insertRow(this.db, 'stages', { course_id: courseId, title: s.title, sort: si })
        s.lessons.forEach((title, i) => insertRow(this.db, 'lessons', { course_id: courseId, stage_id: sid, title, status: 'todo', sort: i }))
      })
    })()
  }

  async getLesson(id: number): Promise<LessonDetail | null> {
    const row = this.one('SELECT l.*,c.title course_title,s.title stage_title FROM lessons l JOIN courses c ON c.id=l.course_id JOIN stages s ON s.id=l.stage_id WHERE l.id=?', id)
    return row ? (camelize(row) as unknown as LessonDetail) : null
  }

  async updateLessonContent(id: number, contentMd: string) {
    const ts = now()
    this.run("UPDATE lessons SET content_md=?,status=CASE WHEN status='todo' THEN 'learning' ELSE status END,last_studied_at=?,updated_at=?,rev=rev+1 WHERE id=?", contentMd, ts, ts, id)
  }

  async updateLessonStatus(id: number, status: LessonStatus, nextReviewAt: string | null) {
    this.run(
      "UPDATE lessons SET status=?,last_studied_at=?,next_review_at=?,mastery=CASE WHEN ?='done' AND mastery<1 THEN 1 ELSE mastery END,updated_at=?,rev=rev+1 WHERE id=?",
      status,
      now(),
      nextReviewAt,
      status,
      now(),
      id
    )
  }

  async updateLessonReview(id: number, step: number, mastery: number, nextReviewAt: string) {
    this.run('UPDATE lessons SET review_step=?,mastery=?,next_review_at=?,last_studied_at=?,updated_at=?,rev=rev+1 WHERE id=?', step, mastery, nextReviewAt, now(), now(), id)
  }

  async deleteLesson(id: number) {
    this.run('DELETE FROM lessons WHERE id=?', id)
  }

  async getLab(id: number): Promise<LabDetail | null> {
    const row = this.one('SELECT b.*,c.title course_title FROM labs b JOIN courses c ON c.id=b.course_id WHERE b.id=?', id)
    return row ? (camelize(row) as unknown as LabDetail) : null
  }

  async updateLabStatus(id: number, status: string) {
    this.run('UPDATE labs SET status=?,updated_at=?,rev=rev+1 WHERE id=?', status, now(), id)
  }

  async createLab(input: LabCreateRepoInput) {
    return insertRow(this.db, 'labs', {
      course_id: input.courseId,
      title: input.title,
      objective: input.objective,
      environment: input.environment,
      principle: input.principle,
      steps_md: input.stepsMd,
      commands: input.commands,
      expected: input.expected,
      common_errors: input.commonErrors,
      troubleshooting: input.troubleshooting,
      summary: input.summary,
      status: 'todo',
    })
  }

  async listNotes(): Promise<Note[]> {
    return this.all('SELECT n.*,c.title course_title FROM notes n LEFT JOIN courses c ON c.id=n.course_id ORDER BY n.favorite DESC,n.updated_at DESC').map(camelize) as unknown as Note[]
  }

  async upsertNote(input: NoteUpsertInput) {
    const favorite = input.favorite ? 1 : 0
    if (input.id) {
      this.run(
        'UPDATE notes SET course_id=?,title=?,content_md=?,tags=?,favorite=?,updated_at=?,rev=rev+1 WHERE id=?',
        input.courseId,
        input.title,
        input.contentMd,
        input.tags,
        favorite,
        now(),
        input.id
      )
      return input.id
    }
    return insertRow(this.db, 'notes', { course_id: input.courseId, title: input.title, content_md: input.contentMd, tags: input.tags, favorite })
  }

  async deleteNote(id: number) {
    this.run('DELETE FROM notes WHERE id=?', id)
  }

  async createTodo(kind: TodoKind, title: string) {
    return insertRow(this.db, kind, { title, done: 0 })
  }

  async setTodoDone(kind: TodoKind, id: number, done: boolean) {
    this.run(`UPDATE ${kind} SET done=?,updated_at=?,rev=rev+1 WHERE id=?`, done ? 1 : 0, now(), id)
  }

  async deleteTodo(kind: TodoKind, id: number) {
    this.run(`DELETE FROM ${kind} WHERE id=?`, id)
  }

  async setMistakeResolved(id: number, resolved: boolean) {
    this.run('UPDATE mistakes SET resolved=?,updated_at=?,rev=rev+1 WHERE id=?', resolved ? 1 : 0, now(), id)
  }

  async listTutorMessages(courseId: number | null): Promise<TutorMessage[]> {
    return this.all('SELECT * FROM tutor_messages WHERE (? IS NULL OR course_id=?) ORDER BY id', courseId, courseId).map(camelize) as unknown as TutorMessage[]
  }

  async clearTutorMessages() {
    this.run('DELETE FROM tutor_messages')
  }

  async addTutorMessage(input: TutorMessageInput) {
    return insertRow(this.db, 'tutor_messages', { course_id: input.courseId, role: input.role, content: input.content, model_label: input.modelLabel ?? null })
  }

  async addTutorExchange(input: TutorExchangeInput) {
    this.db.transaction(() => {
      insertRow(this.db, 'tutor_messages', { course_id: input.courseId, role: 'user', content: input.user, model_label: null })
      insertRow(this.db, 'tutor_messages', { course_id: input.courseId, role: 'assistant', content: input.reply, model_label: input.modelLabel })
    })()
  }

  async logActivity(courseId: number | null, kind: string, label: string) {
    insertRow(this.db, 'activity', { course_id: courseId, kind, label })
  }

  async lessonTitles(courseId: number, learnedOnly: boolean, limit: number) {
    const rows = learnedOnly
      ? this.all("SELECT title FROM lessons WHERE course_id=? AND status!='todo' ORDER BY id LIMIT ?", courseId, limit)
      : this.all('SELECT title FROM lessons WHERE course_id=? ORDER BY id LIMIT ?', courseId, limit)
    return rows.map((r) => String(r.title))
  }

  async saveQuizResults(input: QuizResultInput) {
    this.db.transaction(() => {
      for (const w of input.wrong) {
        insertRow(this.db, 'mistakes', {
          course_id: input.courseId,
          question: w.question,
          user_answer: w.userAnswer,
          correct_answer: w.correctAnswer,
          explanation: w.explanation,
        })
      }
      insertRow(this.db, 'quiz_attempts', { course_id: input.courseId, total: input.total, correct: input.correct, score: input.score })
    })()
  }

  async exportData(): Promise<ExportPayload> {
    return exportJson(this.db) as ExportPayload
  }

  async importData(data: unknown) {
    try {
      return importJson(this.db, data)
    } catch (e) {
      if (e instanceof AppError) throw e
      throw new AppError('VALIDATION', e instanceof Error ? e.message : String(e), { cause: e })
    }
  }

  async backupTo(destPath: string) {
    return backupTo(this.db, destPath)
  }
}
