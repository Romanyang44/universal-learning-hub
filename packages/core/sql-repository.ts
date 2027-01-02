import { AppError } from './errors'
import { camelize, countRowsAsync, exportJsonAsync, importJsonAsync, insertRowAsync, now } from './sql'
import type { AsyncDatabase } from './sql'
import type { AppState, Course, ExportPayload, LabDetail, LessonDetail, LessonStatus, Note, Stage, TutorMessage } from './models'
import type { CourseCreateRepoInput, CoursePatch, LabCreateRepoInput, NoteUpsertInput, QuizResultInput, Repository, TodoKind, TutorExchangeInput, TutorMessageInput } from './interfaces'

export class SqlRepository implements Repository {
  private queue: Promise<void> = Promise.resolve()

  constructor(protected readonly db: AsyncDatabase) {}

  protected exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task)
    this.queue = run.then(
      () => undefined,
      () => undefined
    )
    return run
  }

  private serial<T>(task: () => Promise<T>): Promise<T> {
    return this.exclusive(task)
  }

  async counts() {
    return this.serial(() => countRowsAsync(this.db))
  }

  async getState(): Promise<AppState> {
    return this.serial(async () => {
      const courseRows = await this.db.all('SELECT * FROM courses ORDER BY id')
      const courses = []
      for (const c of courseRows) {
        const lessons = await this.db.all('SELECT * FROM lessons WHERE course_id=? ORDER BY sort,id', [c.id])
        const labs = await this.db.all('SELECT * FROM labs WHERE course_id=?', [c.id])
        const next = lessons.find((l) => l.status !== 'done')
        courses.push({
          ...camelize(c),
          totalLessons: lessons.length,
          doneLessons: lessons.filter((l) => l.status === 'done').length,
          learningLessons: lessons.filter((l) => l.status === 'learning').length,
          totalLabs: labs.length,
          doneLabs: labs.filter((l) => l.status === 'done').length,
          nextLessonId: next?.id ?? null,
          nextLessonTitle: next?.title ?? null,
        })
      }
      const lessonRows = await this.db.all(
        'SELECT id,course_id,stage_id,title,status,mastery,last_studied_at,next_review_at,review_step,sort,(content_md IS NOT NULL) AS has_content FROM lessons ORDER BY id'
      )
      const lessons = lessonRows.map((l) => ({
        ...camelize(l),
        hasContent: !!l.has_content,
      }))
      return {
        courses,
        stages: (await this.db.all('SELECT * FROM stages ORDER BY sort,id')).map(camelize),
        lessons,
        labs: (await this.db.all('SELECT id,course_id,title,objective,status FROM labs ORDER BY id')).map(camelize),
        tasks: (await this.db.all('SELECT * FROM tasks ORDER BY id DESC')).map(camelize),
        goals: (await this.db.all('SELECT * FROM goals ORDER BY id DESC')).map(camelize),
        activity: (await this.db.all('SELECT * FROM activity ORDER BY id DESC LIMIT 50')).map(camelize),
        mistakes: (await this.db.all('SELECT * FROM mistakes ORDER BY id DESC')).map(camelize),
        attempts: (await this.db.all('SELECT * FROM quiz_attempts ORDER BY id DESC LIMIT 20')).map(camelize),
      } as unknown as AppState
    })
  }

  async getCourse(id: number): Promise<Course | null> {
    return this.serial(async () => {
      const row = await this.db.get('SELECT * FROM courses WHERE id=?', [id])
      return row ? (camelize(row) as unknown as Course) : null
    })
  }

  async createCourse(input: CourseCreateRepoInput) {
    return this.serial(() => insertRowAsync(this.db, 'courses', { ...input }))
  }

  async updateCourse(id: number, patch: CoursePatch) {
    return this.serial(async () => {
      await this.db.run(
        'UPDATE courses SET title=COALESCE(?,title),category=COALESCE(?,category),description=COALESCE(?,description),goal=COALESCE(?,goal),status=COALESCE(?,status),updated_at=?,rev=rev+1 WHERE id=?',
        [patch.title ?? null, patch.category ?? null, patch.description ?? null, patch.goal ?? null, patch.status ?? null, now(), id]
      )
    })
  }

  async deleteCourse(id: number) {
    return this.serial(async () => {
      await this.db.run('DELETE FROM courses WHERE id=?', [id])
    })
  }

  async createStage(courseId: number, title: string, sort = 99) {
    return this.serial(() => insertRowAsync(this.db, 'stages', { course_id: courseId, title, sort }))
  }

  async getStage(id: number): Promise<Stage | null> {
    return this.serial(async () => {
      const row = await this.db.get('SELECT * FROM stages WHERE id=?', [id])
      return row ? (camelize(row) as unknown as Stage) : null
    })
  }

  async createLesson(input: { courseId: number; stageId: number; title: string; sort?: number }) {
    return this.serial(() => insertRowAsync(this.db, 'lessons', { course_id: input.courseId, stage_id: input.stageId, title: input.title, status: 'todo', sort: input.sort ?? 99 }))
  }

  async addOutline(courseId: number, stages: { title: string; lessons: string[] }[]) {
    return this.serial(async () => {
      await this.db.transaction(async () => {
        for (let si = 0; si < stages.length; si++) {
          const s = stages[si]
          const sid = await insertRowAsync(this.db, 'stages', { course_id: courseId, title: s.title, sort: si })
          for (let i = 0; i < s.lessons.length; i++) {
            await insertRowAsync(this.db, 'lessons', { course_id: courseId, stage_id: sid, title: s.lessons[i], status: 'todo', sort: i })
          }
        }
      })
    })
  }

  async getLesson(id: number): Promise<LessonDetail | null> {
    return this.serial(async () => {
      const row = await this.db.get('SELECT l.*,c.title course_title,s.title stage_title FROM lessons l JOIN courses c ON c.id=l.course_id JOIN stages s ON s.id=l.stage_id WHERE l.id=?', [id])
      return row ? (camelize(row) as unknown as LessonDetail) : null
    })
  }

  async updateLessonContent(id: number, contentMd: string) {
    return this.serial(async () => {
      const ts = now()
      await this.db.run("UPDATE lessons SET content_md=?,status=CASE WHEN status='todo' THEN 'learning' ELSE status END,last_studied_at=?,updated_at=?,rev=rev+1 WHERE id=?", [contentMd, ts, ts, id])
    })
  }

  async updateLessonStatus(id: number, status: LessonStatus, nextReviewAt: string | null) {
    return this.serial(async () => {
      const ts = now()
      await this.db.run("UPDATE lessons SET status=?,last_studied_at=?,next_review_at=?,mastery=CASE WHEN ?='done' AND mastery<1 THEN 1 ELSE mastery END,updated_at=?,rev=rev+1 WHERE id=?", [
        status,
        ts,
        nextReviewAt,
        status,
        ts,
        id,
      ])
    })
  }

  async updateLessonReview(id: number, step: number, mastery: number, nextReviewAt: string) {
    return this.serial(async () => {
      const ts = now()
      await this.db.run('UPDATE lessons SET review_step=?,mastery=?,next_review_at=?,last_studied_at=?,updated_at=?,rev=rev+1 WHERE id=?', [step, mastery, nextReviewAt, ts, ts, id])
    })
  }

  async deleteLesson(id: number) {
    return this.serial(async () => {
      await this.db.run('DELETE FROM lessons WHERE id=?', [id])
    })
  }

  async getLab(id: number): Promise<LabDetail | null> {
    return this.serial(async () => {
      const row = await this.db.get('SELECT b.*,c.title course_title FROM labs b JOIN courses c ON c.id=b.course_id WHERE b.id=?', [id])
      return row ? (camelize(row) as unknown as LabDetail) : null
    })
  }

  async updateLabStatus(id: number, status: string) {
    return this.serial(async () => {
      await this.db.run('UPDATE labs SET status=?,updated_at=?,rev=rev+1 WHERE id=?', [status, now(), id])
    })
  }

  async createLab(input: LabCreateRepoInput) {
    return this.serial(() =>
      insertRowAsync(this.db, 'labs', {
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
    )
  }

  async listNotes(): Promise<Note[]> {
    return this.serial(async () => {
      const rows = await this.db.all('SELECT n.*,c.title course_title FROM notes n LEFT JOIN courses c ON c.id=n.course_id ORDER BY n.favorite DESC,n.updated_at DESC')
      return rows.map(camelize) as unknown as Note[]
    })
  }

  async upsertNote(input: NoteUpsertInput) {
    return this.serial(async () => {
      const favorite = input.favorite ? 1 : 0
      if (input.id) {
        await this.db.run('UPDATE notes SET course_id=?,title=?,content_md=?,tags=?,favorite=?,updated_at=?,rev=rev+1 WHERE id=?', [
          input.courseId,
          input.title,
          input.contentMd,
          input.tags,
          favorite,
          now(),
          input.id,
        ])
        return input.id
      }
      return insertRowAsync(this.db, 'notes', { course_id: input.courseId, title: input.title, content_md: input.contentMd, tags: input.tags, favorite })
    })
  }

  async deleteNote(id: number) {
    return this.serial(async () => {
      await this.db.run('DELETE FROM notes WHERE id=?', [id])
    })
  }

  async createTodo(kind: TodoKind, title: string) {
    return this.serial(() => insertRowAsync(this.db, kind, { title, done: 0 }))
  }

  async setTodoDone(kind: TodoKind, id: number, done: boolean) {
    return this.serial(async () => {
      await this.db.run(`UPDATE ${kind} SET done=?,updated_at=?,rev=rev+1 WHERE id=?`, [done ? 1 : 0, now(), id])
    })
  }

  async deleteTodo(kind: TodoKind, id: number) {
    return this.serial(async () => {
      await this.db.run(`DELETE FROM ${kind} WHERE id=?`, [id])
    })
  }

  async setMistakeResolved(id: number, resolved: boolean) {
    return this.serial(async () => {
      await this.db.run('UPDATE mistakes SET resolved=?,updated_at=?,rev=rev+1 WHERE id=?', [resolved ? 1 : 0, now(), id])
    })
  }

  async listTutorMessages(courseId: number | null): Promise<TutorMessage[]> {
    return this.serial(async () => {
      const rows = await this.db.all('SELECT * FROM tutor_messages WHERE (? IS NULL OR course_id=?) ORDER BY id', [courseId, courseId])
      return rows.map(camelize) as unknown as TutorMessage[]
    })
  }

  async clearTutorMessages() {
    return this.serial(async () => {
      await this.db.run('DELETE FROM tutor_messages')
    })
  }

  async addTutorMessage(input: TutorMessageInput) {
    return this.serial(() => insertRowAsync(this.db, 'tutor_messages', { course_id: input.courseId, role: input.role, content: input.content, model_label: input.modelLabel ?? null }))
  }

  async addTutorExchange(input: TutorExchangeInput) {
    return this.serial(() =>
      this.db.transaction(async () => {
        await insertRowAsync(this.db, 'tutor_messages', { course_id: input.courseId, role: 'user', content: input.user, model_label: null })
        await insertRowAsync(this.db, 'tutor_messages', { course_id: input.courseId, role: 'assistant', content: input.reply, model_label: input.modelLabel })
      })
    )
  }

  async logActivity(courseId: number | null, kind: string, label: string) {
    return this.serial(async () => {
      await insertRowAsync(this.db, 'activity', { course_id: courseId, kind, label })
    })
  }

  async lessonTitles(courseId: number, learnedOnly: boolean, limit: number) {
    return this.serial(async () => {
      const rows = learnedOnly
        ? await this.db.all("SELECT title FROM lessons WHERE course_id=? AND status!='todo' ORDER BY id LIMIT ?", [courseId, limit])
        : await this.db.all('SELECT title FROM lessons WHERE course_id=? ORDER BY id LIMIT ?', [courseId, limit])
      return rows.map((r) => String(r.title))
    })
  }

  async saveQuizResults(input: QuizResultInput) {
    return this.serial(() =>
      this.db.transaction(async () => {
        for (const w of input.wrong) {
          await insertRowAsync(this.db, 'mistakes', {
            course_id: input.courseId,
            question: w.question,
            user_answer: w.userAnswer,
            correct_answer: w.correctAnswer,
            explanation: w.explanation,
          })
        }
        await insertRowAsync(this.db, 'quiz_attempts', { course_id: input.courseId, total: input.total, correct: input.correct, score: input.score })
      })
    )
  }

  async exportData(): Promise<ExportPayload> {
    return this.serial(() => exportJsonAsync(this.db))
  }

  async importData(data: unknown) {
    return this.serial(async () => {
      try {
        return await importJsonAsync(this.db, data)
      } catch (e) {
        if (e instanceof AppError) throw e
        throw new AppError('VALIDATION', e instanceof Error ? e.message : String(e), { cause: e })
      }
    })
  }
}
