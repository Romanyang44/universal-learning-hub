import { z } from 'zod'

export const modelSettingsSchema = z.object({
  provider: z.string().optional(),
  baseUrl: z.string().optional(),
  model: z.string().optional(),
  apiKey: z.string().optional(),
})

export const idParamSchema = z.coerce.number().int().positive()

export const courseIdSchema = z.coerce.number().int().positive()

export const createCourseSchema = z.object({
  title: z.string().trim().min(1),
  category: z.string().optional(),
  description: z.string().optional(),
  goal: z.string().optional(),
  withAiOutline: z.boolean().optional(),
  settings: modelSettingsSchema.optional(),
})

export const updateCourseSchema = z.object({
  title: z.string().trim().min(1).optional(),
  category: z.string().optional(),
  description: z.string().optional(),
  goal: z.string().optional(),
  status: z.enum(['active', 'archived']).optional(),
})

export const titleSchema = z.object({ title: z.string().trim().min(1) })

export const updateLessonSchema = z.object({ status: z.enum(['todo', 'learning', 'done']) })

export const lessonGenerateSchema = z.object({
  settings: modelSettingsSchema,
  force: z.boolean().optional(),
})

export const reviewSchema = z.object({ rating: z.enum(['again', 'hard', 'good', 'easy']) })

export const updateLabSchema = z.object({ status: z.enum(['todo', 'done']) })

export const createLabSchema = z.object({
  courseId: courseIdSchema,
  topic: z.string().trim().min(1),
  settings: modelSettingsSchema,
})

export const noteSchema = z.object({
  id: idParamSchema.optional(),
  courseId: z.union([courseIdSchema, z.null()]).optional(),
  title: z.string().trim().min(1),
  contentMd: z.string().optional(),
  tags: z.string().optional(),
  favorite: z.union([z.boolean(), z.number()]).optional(),
})

export const todoDoneSchema = z.object({ done: z.union([z.boolean(), z.number()]) })

export const mistakeResolvedSchema = z.object({ resolved: z.union([z.boolean(), z.number()]) })

export const tutorMessageSchema = z.object({
  courseId: z.union([courseIdSchema, z.null()]).optional(),
  message: z.string().trim().min(1),
  settings: modelSettingsSchema,
})

export const tutorQuerySchema = z.object({ courseId: courseIdSchema.optional() })

export const quizQuestionSchema = z
  .object({
    question: z.string(),
    options: z.array(z.string()).min(2),
    answer: z.number().int().min(0),
    explanation: z.string().optional(),
    lessonTitle: z.string().optional(),
  })
  .refine((q) => q.answer < q.options.length, { message: 'answer 超出选项范围', path: ['answer'] })

export const quizGenerateSchema = z.object({
  courseId: courseIdSchema,
  settings: modelSettingsSchema,
})

export const quizSubmitSchema = z
  .object({
    courseId: courseIdSchema,
    questions: z.array(quizQuestionSchema).min(1),
    answers: z.array(z.number().int().min(-1)).min(1),
    settings: modelSettingsSchema.optional(),
  })
  .refine((v) => v.answers.length === v.questions.length, { message: 'answers 数量需与 questions 一致', path: ['answers'] })

export const aiSettingsSchema = z.object({ settings: modelSettingsSchema })

export const chatMessageSchema = z.object({ role: z.string(), content: z.string() })

export const aiCompleteSchema = z.object({
  settings: modelSettingsSchema,
  messages: z.array(chatMessageSchema).min(1),
  jsonMode: z.boolean().optional(),
})

export const aiStreamSchema = z.object({
  settings: modelSettingsSchema,
  messages: z.array(chatMessageSchema).min(1),
})

export const importSchema = z.object({
  version: z.literal(1),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
})

export const outlineAiSchema = z.object({
  stages: z.array(
    z.object({
      title: z.string().trim().min(1),
      lessons: z.array(z.string().trim().min(1)).optional(),
    })
  ),
})

export const labAiSchema = z.object({
  title: z.string().optional(),
  objective: z.string().optional(),
  environment: z.string().optional(),
  principle: z.string().optional(),
  stepsMd: z.string().optional(),
  commands: z.string().optional(),
  expected: z.string().optional(),
  commonErrors: z.string().optional(),
  troubleshooting: z.string().optional(),
  summary: z.string().optional(),
})

export const quizAiSchema = z.object({ questions: z.array(quizQuestionSchema) })
