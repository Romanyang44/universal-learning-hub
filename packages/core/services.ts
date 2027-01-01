import { AppError, isAppError } from './errors'
import { TUTOR_SYSTEM, extractJson, label, redactKey } from './ai'
import { gradeQuiz } from './quiz'
import { reviewSchedule } from './srs'
import type { ReviewRating } from './srs'
import type { ChatMessage, ModelSettings } from './models'
import type {
  AiProvider,
  CreateCourseInput,
  CreateLabInput,
  GenerateLessonResult,
  LearningService,
  QuizResult,
  Repository,
  SaveNoteInput,
  SendTutorInput,
  SubmitQuizInput,
  TodoKind,
  UpdateCourseInput,
} from './interfaces'
import { labAiSchema, outlineAiSchema, quizAiSchema } from '../contracts/schemas'
import type { z } from 'zod'

function aiError(e: unknown): AppError {
  if (isAppError(e)) return e
  const message = e instanceof Error ? e.message : String(e)
  const code = /还没有配置模型|还没有填 API Key|还没有选模型|接口地址/.test(message) ? 'VALIDATION' : 'AI_UPSTREAM'
  return new AppError(code, message, { cause: e })
}

async function withAi<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    throw aiError(e)
  }
}

function parseAiJson<T>(text: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(extractJson(text))
  } catch (e) {
    if (isAppError(e)) throw e
    const message = e instanceof Error ? e.message : String(e)
    if (/有效 JSON/.test(message)) throw new AppError('AI_UPSTREAM', message, { cause: e })
    throw new AppError('AI_UPSTREAM', '模型返回的数据格式不正确，请重试。', { cause: e })
  }
}

export interface ServiceOptions {
  repository: Repository
  ai: AiProvider
  dbPath?: string
  backupBeforeImport?: () => Promise<string>
}

export function createLearningService(options: ServiceOptions): LearningService {
  const repo = options.repository
  const ai = options.ai
  const dbPath = options.dbPath ?? ''

  async function requireCourse(id: number) {
    const course = await repo.getCourse(id)
    if (!course) throw new AppError('NOT_FOUND', '课程不存在')
    return course
  }

  async function requireLesson(id: number) {
    const lesson = await repo.getLesson(id)
    if (!lesson) throw new AppError('NOT_FOUND', '知识点不存在')
    return lesson
  }

  async function requireLab(id: number) {
    const lab = await repo.getLab(id)
    if (!lab) throw new AppError('NOT_FOUND', '实验不存在')
    return lab
  }

  async function tutorMessages(courseId: number | null, message: string, settings: ModelSettings): Promise<{ messages: ChatMessage[]; modelLabel: string }> {
    const course = courseId == null ? null : await requireCourse(courseId)
    const history = (await repo.listTutorMessages(courseId)).slice(-20).map((m) => ({ role: m.role, content: m.content }))
    return {
      messages: [{ role: 'system', content: TUTOR_SYSTEM + (course ? `\n当前课程：《${course.title}》，目标：${course.goal}` : '') }, ...history, { role: 'user', content: message }],
      modelLabel: label(settings),
    }
  }

  return {
    async health() {
      return { ok: true, counts: await repo.counts(), dbPath }
    },

    async getState() {
      return repo.getState()
    },

    async exportData() {
      return repo.exportData()
    },

    async importData(data: unknown) {
      const backupPath = options.backupBeforeImport ? await options.backupBeforeImport() : ''
      return { ok: true, counts: await repo.importData(data), backupPath }
    },

    async createCourse(input: CreateCourseInput) {
      const title = input.title.trim()
      const colors = ['#34d399', '#22d3ee', '#f59e0b', '#f472b6', '#a78bfa', '#60a5fa']
      const count = (await repo.counts()).courses ?? 0
      const id = await repo.createCourse({
        title,
        category: input.category || '自定义课程',
        description: input.description || '',
        goal: input.goal || '',
        color: colors[count % colors.length],
        icon: 'book',
        status: 'active',
      })
      let outlineGenerated = false
      let outlineError = ''
      const settings = input.settings ?? {}
      if (input.withAiOutline) {
        try {
          const txt = await withAi(() =>
            ai.chat(
              settings,
              [
                { role: 'system', content: TUTOR_SYSTEM },
                {
                  role: 'user',
                  content: `为课程《${title}》生成学习大纲。分类：${input.category || ''}。简介：${input.description || ''}。目标：${input.goal || ''}。只输出JSON：{"stages":[{"title":"阶段名","lessons":["知识点1","知识点2"]}]}，5-6个阶段，每阶段5-7个知识点，从基础到进阶。`,
                },
              ],
              true
            )
          )
          const data = parseAiJson(txt, outlineAiSchema)
          await repo.addOutline(
            id,
            data.stages.map((s) => ({ title: s.title, lessons: s.lessons || [] }))
          )
          outlineGenerated = true
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e)
          outlineError = redactKey(message, settings.apiKey)
        }
      }
      await repo.logActivity(id, 'course', `新增课程《${title}》`)
      return { id, outlineGenerated, outlineError }
    },

    async updateCourse(id: number, patch: UpdateCourseInput) {
      await repo.updateCourse(id, patch)
      return { ok: true }
    },

    async deleteCourse(id: number) {
      await repo.deleteCourse(id)
      return { ok: true }
    },

    async createStage(courseId: number, title: string) {
      await requireCourse(courseId)
      return { id: await repo.createStage(courseId, title, 99) }
    },

    async createLesson(stageId: number, title: string) {
      const stage = await repo.getStage(stageId)
      if (!stage) throw new AppError('NOT_FOUND', '阶段不存在')
      return { id: await repo.createLesson({ courseId: stage.courseId, stageId: stage.id, title, sort: 99 }) }
    },

    async getLesson(id: number) {
      return requireLesson(id)
    },

    async generateLesson(id: number, settings: ModelSettings, force: boolean): Promise<GenerateLessonResult> {
      const l = await requireLesson(id)
      if (l.contentMd && !force) return { contentMd: l.contentMd, cached: true, modelLabel: '缓存' }
      const content = await withAi(() =>
        ai.chat(settings, [
          { role: 'system', content: TUTOR_SYSTEM },
          {
            role: 'user',
            content: `课程《${l.courseTitle}》阶段「${l.stageTitle}」知识点「${l.title}」。写一份讲解Markdown，结构：## 这是什么（大白话+生活类比）## 原理 ## 实际应用（真实例子+代码/命令示例并逐段解释）## 常见误区 ## 动手练习（1动手+1思考，不要给答案）## 检查理解（2个问题，不要给答案，提醒答完发给AI导师点评）。一次只讲这一个单元。`,
          },
        ])
      )
      await repo.updateLessonContent(l.id, content)
      await repo.logActivity(l.courseId, 'lesson', `学习《${l.courseTitle}》· ${l.title}`)
      return { contentMd: content, cached: false, modelLabel: label(settings) }
    },

    async updateLesson(id: number, status) {
      const l = await requireLesson(id)
      const review = status === 'done' ? new Date(Date.now() + 86400000).toISOString() : (l.nextReviewAt ?? null)
      await repo.updateLessonStatus(l.id, status, review)
      if (status === 'done') await repo.logActivity(l.courseId, 'lesson', `完成《${l.courseTitle}》· ${l.title}`)
      return { ok: true }
    },

    async deleteLesson(id: number) {
      await requireLesson(id)
      await repo.deleteLesson(id)
      return { ok: true }
    },

    async reviewLesson(id: number, rating: ReviewRating) {
      const l = await requireLesson(id)
      const r = reviewSchedule(l.reviewStep, rating)
      await repo.updateLessonReview(l.id, r.step, r.mastery, r.nextReviewAt)
      return { ok: true, nextReviewDays: r.days }
    },

    async getLab(id: number) {
      return requireLab(id)
    },

    async updateLab(id: number, status: string) {
      const l = await requireLab(id)
      await repo.updateLabStatus(l.id, status)
      if (status === 'done') await repo.logActivity(l.courseId, 'lab', `完成实验《${l.title}》`)
      return { ok: true }
    },

    async createLab(input: CreateLabInput) {
      const course = await requireCourse(input.courseId)
      const txt = await withAi(() =>
        ai.chat(
          input.settings,
          [
            { role: 'system', content: TUTOR_SYSTEM },
            {
              role: 'user',
              content: `为课程《${course.title}》设计一个实验，主题：${input.topic}。只输出JSON：{"title":"","objective":"","environment":"Ubuntu 24.04（优先虚拟机）","principle":"","stepsMd":"1. ...\\n2. ...","commands":"命令每行一条","expected":"","commonErrors":"","troubleshooting":"","summary":""}。summary末尾加安全提醒：实验优先虚拟机，删除/分区/格式化/改系统配置先确认风险，网络实验仅限本人拥有或已获授权环境。`,
            },
          ],
          true
        )
      )
      const d = parseAiJson(txt, labAiSchema)
      const id = await repo.createLab({
        courseId: input.courseId,
        title: d.title || input.topic,
        objective: d.objective || '',
        environment: d.environment || '',
        principle: d.principle || '',
        stepsMd: d.stepsMd || '',
        commands: d.commands || '',
        expected: d.expected || '',
        commonErrors: d.commonErrors || '',
        troubleshooting: d.troubleshooting || '',
        summary: d.summary || '',
      })
      return { id, modelLabel: label(input.settings) }
    },

    async listNotes() {
      return { notes: await repo.listNotes() }
    },

    async saveNote(input: SaveNoteInput) {
      const courseId = input.courseId ?? null
      if (courseId != null) await requireCourse(courseId)
      const id = await repo.upsertNote({
        id: input.id,
        courseId,
        title: input.title,
        contentMd: input.contentMd ?? '',
        tags: input.tags ?? '',
        favorite: input.favorite,
      })
      return { id }
    },

    async deleteNote(id: number) {
      await repo.deleteNote(id)
      return { ok: true }
    },

    async createTodo(kind: TodoKind, title: string) {
      return { id: await repo.createTodo(kind, title) }
    },

    async updateTodo(kind: TodoKind, id: number, done: boolean) {
      await repo.setTodoDone(kind, id, done)
      return { ok: true }
    },

    async deleteTodo(kind: TodoKind, id: number) {
      await repo.deleteTodo(kind, id)
      return { ok: true }
    },

    async resolveMistake(id: number, resolved: boolean) {
      await repo.setMistakeResolved(id, resolved)
      return { ok: true }
    },

    async listTutor(courseId: number | null) {
      if (courseId != null) await requireCourse(courseId)
      return { messages: await repo.listTutorMessages(courseId) }
    },

    async clearTutor() {
      await repo.clearTutorMessages()
      return { ok: true }
    },

    async sendTutor(input: SendTutorInput) {
      const { messages, modelLabel } = await tutorMessages(input.courseId ?? null, input.message, input.settings)
      const reply = await withAi(() => ai.chat(input.settings, messages))
      await repo.addTutorExchange({ courseId: input.courseId ?? null, user: input.message, reply, modelLabel })
      await repo.logActivity(input.courseId ?? null, 'tutor', 'AI 导师对话')
      return { reply, modelLabel }
    },

    async streamTutor(input: SendTutorInput, signal: AbortSignal, onDelta: (delta: string) => void) {
      const { messages, modelLabel } = await tutorMessages(input.courseId ?? null, input.message, input.settings)
      let reply = ''
      try {
        for await (const delta of ai.stream(input.settings, messages, signal)) {
          reply += delta
          onDelta(delta)
        }
      } catch (e) {
        if (reply) await repo.addTutorExchange({ courseId: input.courseId ?? null, user: input.message, reply, modelLabel })
        if (signal.aborted) throw e
        throw aiError(e)
      }
      await repo.addTutorExchange({ courseId: input.courseId ?? null, user: input.message, reply, modelLabel })
      await repo.logActivity(input.courseId ?? null, 'tutor', 'AI 导师对话')
      return { reply, modelLabel }
    },

    async generateQuiz(courseId: number, settings: ModelSettings) {
      const course = await requireCourse(courseId)
      const learned = await repo.lessonTitles(courseId, true, 30)
      const pool = learned.length ? learned : await repo.lessonTitles(courseId, false, 12)
      const txt = await withAi(() =>
        ai.chat(
          settings,
          [
            { role: 'system', content: TUTOR_SYSTEM },
            {
              role: 'user',
              content: `课程《${course.title}》，围绕这些知识点出5道单选题：${pool.join('、')}。只输出JSON：{"questions":[{"question":"","options":["A选项","B选项","C选项","D选项"],"answer":0,"explanation":"","lessonTitle":""}]}。answer是正确选项下标0-3。题目考理解不考死记，干扰项要合理。`,
            },
          ],
          true
        )
      )
      const d = parseAiJson(txt, quizAiSchema)
      return { questions: d.questions, modelLabel: label(settings) }
    },

    async submitQuiz(input: SubmitQuizInput): Promise<QuizResult> {
      const course = await requireCourse(input.courseId)
      const graded = gradeQuiz(input.questions, input.answers)
      const { correct, total, score, wrong } = graded
      await repo.saveQuizResults({
        courseId: input.courseId,
        total,
        correct,
        score,
        wrong: wrong.map((w) => ({
          question: w.question,
          userAnswer: w.options[w.userAnswer ?? -1] ?? '未作答',
          correctAnswer: w.options[w.answer],
          explanation: w.explanation || '',
        })),
      })
      const settings = input.settings ?? {}
      let analysis: string
      try {
        analysis = await ai.chat(settings, [
          { role: 'system', content: TUTOR_SYSTEM },
          {
            role: 'user',
            content: `学生刚做完《${course.title}》测试，得分${correct}/${total}。错题：${JSON.stringify(wrong.map((w) => w.question))}。用简体中文简短点评：薄弱点在哪、建议重学哪些知识点、下一步做什么。不要逐题公布答案。`,
          },
        ])
      } catch {
        analysis = wrong.length ? `错题已加入错题本，建议回看对应知识点后再测一次。` : '全部答对，继续推进下一个知识单元。'
      }
      await repo.logActivity(input.courseId, 'quiz', `完成测试 ${correct}/${total}`)
      return { correct, total, analysis, modelLabel: label(settings) }
    },

    async testAi(settings: ModelSettings) {
      return withAi(() => ai.test(settings))
    },

    async listAiModels(settings: ModelSettings) {
      return withAi(() => ai.listModels(settings))
    },

    async completeAi(settings: ModelSettings, messages: ChatMessage[], jsonMode = false) {
      const content = await withAi(() => ai.chat(settings, messages, jsonMode))
      return { content }
    },

    async streamAi(settings: ModelSettings, messages: ChatMessage[], signal: AbortSignal, onDelta: (delta: string) => void) {
      try {
        for await (const delta of ai.stream(settings, messages, signal)) onDelta(delta)
      } catch (e) {
        if (signal.aborted) throw e
        throw aiError(e)
      }
      return { done: true as const }
    },
  }
}
