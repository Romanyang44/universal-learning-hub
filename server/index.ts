import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sqlite, seedIfEmpty, now, logActivity, counts, dbPath } from './db'
import { chat, extractJson, testConnection, listModels, label, redactKey, TUTOR_SYSTEM } from './ai'

seedIfEmpty()
const app = express()
app.use(express.json({ limit: '2mb' }))
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const q = (sql: string, ...p: any[]) => sqlite.prepare(sql).all(...p) as any[]
const one = (sql: string, ...p: any[]) => sqlite.prepare(sql).get(...p) as any
const run = (sql: string, ...p: any[]) => sqlite.prepare(sql).run(...p)
const wrap = (fn: any) => async (req: any, res: any) => { try { res.json(await fn(req)) } catch (e: any) { res.status(400).json({ error: redactKey(String(e?.message || '出错了'), req.body?.settings?.apiKey) }) } }

function state() {
  const courses = q('SELECT * FROM courses ORDER BY id').map((c: any) => {
    const lessons = q('SELECT * FROM lessons WHERE course_id=? ORDER BY sort,id', c.id)
    const labs = q('SELECT * FROM labs WHERE course_id=?', c.id)
    const next = lessons.find((l: any) => l.status !== 'done')
    return { ...camelize(c), totalLessons: lessons.length, doneLessons: lessons.filter((l: any) => l.status === 'done').length, learningLessons: lessons.filter((l: any) => l.status === 'learning').length, totalLabs: labs.length, doneLabs: labs.filter((l: any) => l.status === 'done').length, nextLessonId: next?.id ?? null, nextLessonTitle: next?.title ?? null }
  })
  return {
    courses,
    stages: q('SELECT * FROM stages ORDER BY sort,id').map(camelize),
    lessons: q('SELECT id,course_id,stage_id,title,status,mastery,last_studied_at,next_review_at,review_step,sort,(content_md IS NOT NULL) AS has_content FROM lessons ORDER BY id').map((l: any) => ({ ...camelize(l), hasContent: !!l.has_content })),
    labs: q('SELECT id,course_id,title,objective,status FROM labs ORDER BY id').map(camelize),
    tasks: q('SELECT * FROM tasks ORDER BY id DESC').map(camelize),
    goals: q('SELECT * FROM goals ORDER BY id DESC').map(camelize),
    activity: q('SELECT * FROM activity ORDER BY id DESC LIMIT 50').map(camelize),
    mistakes: q('SELECT * FROM mistakes ORDER BY id DESC').map(camelize),
    attempts: q('SELECT * FROM quiz_attempts ORDER BY id DESC LIMIT 20').map(camelize),
  }
}
function camelize(o: any) { const r: any = {}; for (const k in o) r[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = o[k]; return r }

app.get('/api/health', wrap(() => ({ ok: true, counts: counts(), dbPath })))
app.get('/api/state', wrap(() => state()))

app.post('/api/courses', wrap(async (req: any) => {
  const { title, category, description, goal, withAiOutline, settings } = req.body
  if (!title?.trim()) throw new Error('课程名不能为空')
  const colors = ['#34d399', '#22d3ee', '#f59e0b', '#f472b6', '#a78bfa', '#60a5fa']
  const color = colors[(one('SELECT COUNT(*) c FROM courses').c) % colors.length]
  const info = run('INSERT INTO courses(title,category,description,goal,color,icon,status,created_at) VALUES (?,?,?,?,?,?,?,?)', title.trim(), category || '自定义课程', description || '', goal || '', color, 'book', 'active', now())
  const id = Number(info.lastInsertRowid)
  let outlineGenerated = false, outlineError = ''
  if (withAiOutline) {
    try {
      const txt = await chat(settings, [{ role: 'system', content: TUTOR_SYSTEM }, { role: 'user', content: `为课程《${title}》生成学习大纲。分类：${category || ''}。简介：${description || ''}。目标：${goal || ''}。只输出JSON：{"stages":[{"title":"阶段名","lessons":["知识点1","知识点2"]}]}，5-6个阶段，每阶段5-7个知识点，从基础到进阶。` }], true)
      const data = extractJson(txt)
      data.stages?.forEach((s: any, si: number) => {
        const sid = Number(run('INSERT INTO stages(course_id,title,sort) VALUES (?,?,?)', id, s.title, si).lastInsertRowid)
        ;(s.lessons || []).forEach((t: string, i: number) => run('INSERT INTO lessons(course_id,stage_id,title,status,sort) VALUES (?,?,?,?,?)', id, sid, t, 'todo', i))
      })
      outlineGenerated = true
    } catch (e: any) { outlineError = e.message }
  }
  logActivity(id, 'course', `新增课程《${title.trim()}》`)
  return { id, outlineGenerated, outlineError }
}))
app.patch('/api/courses/:id', wrap((req: any) => { const { title, category, description, goal, status } = req.body; run('UPDATE courses SET title=COALESCE(?,title),category=COALESCE(?,category),description=COALESCE(?,description),goal=COALESCE(?,goal),status=COALESCE(?,status) WHERE id=?', title ?? null, category ?? null, description ?? null, goal ?? null, status ?? null, req.params.id); return { ok: true } }))
app.delete('/api/courses/:id', wrap((req: any) => { const id = req.params.id; for (const t of ['lessons', 'stages', 'labs', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'activity']) run(`DELETE FROM ${t} WHERE course_id=?`, id); run('DELETE FROM courses WHERE id=?', id); return { ok: true } }))
app.post('/api/courses/:id/stages', wrap((req: any) => ({ id: Number(run('INSERT INTO stages(course_id,title,sort) VALUES (?,?,?)', req.params.id, req.body.title, 99).lastInsertRowid) })))
app.post('/api/stages/:id/lessons', wrap((req: any) => { const st = one('SELECT * FROM stages WHERE id=?', req.params.id); return { id: Number(run('INSERT INTO lessons(course_id,stage_id,title,status,sort) VALUES (?,?,?,?,99)', st.course_id, st.id, req.body.title, 'todo').lastInsertRowid) } }))

app.get('/api/lessons/:id', wrap((req: any) => { const l = one('SELECT l.*,c.title course_title,s.title stage_title FROM lessons l JOIN courses c ON c.id=l.course_id JOIN stages s ON s.id=l.stage_id WHERE l.id=?', req.params.id); if (!l) throw new Error('知识点不存在'); return camelize(l) }))
app.post('/api/lessons/:id/generate', wrap(async (req: any) => {
  const l = one('SELECT l.*,c.title course_title,s.title stage_title FROM lessons l JOIN courses c ON c.id=l.course_id JOIN stages s ON s.id=l.stage_id WHERE l.id=?', req.params.id)
  if (l.content_md && !req.body.force) return { contentMd: l.content_md, cached: true, modelLabel: '缓存' }
  const content = await chat(req.body.settings, [{ role: 'system', content: TUTOR_SYSTEM }, { role: 'user', content: `课程《${l.course_title}》阶段「${l.stage_title}」知识点「${l.title}」。写一份讲解Markdown，结构：## 这是什么（大白话+生活类比）## 原理 ## 实际应用（真实例子+代码/命令示例并逐段解释）## 常见误区 ## 动手练习（1动手+1思考，不要给答案）## 检查理解（2个问题，不要给答案，提醒答完发给AI导师点评）。一次只讲这一个单元。` }])
  run("UPDATE lessons SET content_md=?,status=CASE WHEN status='todo' THEN 'learning' ELSE status END,last_studied_at=? WHERE id=?", content, now(), l.id)
  logActivity(l.course_id, 'lesson', `学习《${l.course_title}》· ${l.title}`)
  return { contentMd: content, cached: false, modelLabel: label(req.body.settings) }
}))
app.patch('/api/lessons/:id', wrap((req: any) => {
  const l = one('SELECT * FROM lessons WHERE id=?', req.params.id); const status = req.body.status
  const review = status === 'done' ? new Date(Date.now() + 86400000).toISOString() : l.next_review_at
  run('UPDATE lessons SET status=?,last_studied_at=?,next_review_at=?,mastery=CASE WHEN ?=\'done\' AND mastery<1 THEN 1 ELSE mastery END WHERE id=?', status, now(), review, status, l.id)
  if (status === 'done') { const c = one('SELECT title FROM courses WHERE id=?', l.course_id); logActivity(l.course_id, 'lesson', `完成《${c.title}》· ${l.title}`) }
  return { ok: true }
}))
app.delete('/api/lessons/:id', wrap((req: any) => { run('DELETE FROM lessons WHERE id=?', req.params.id); return { ok: true } }))
app.post('/api/lessons/:id/review', wrap((req: any) => {
  const l = one('SELECT * FROM lessons WHERE id=?', req.params.id); const rating = req.body.rating // again|hard|good|easy
  const steps = [1, 3, 7, 15, 30, 60]
  let step = l.review_step || 0
  if (rating === 'again') step = 0; else if (rating === 'hard') step = Math.max(0, step); else if (rating === 'good') step = Math.min(steps.length - 1, step + 1); else step = Math.min(steps.length - 1, step + 2)
  const days = rating === 'again' ? 0.04 : steps[step] * (rating === 'hard' ? 0.5 : 1)
  run('UPDATE lessons SET review_step=?,mastery=?,next_review_at=?,last_studied_at=? WHERE id=?', step, Math.min(5, step + (rating === 'again' ? 0 : 1)), new Date(Date.now() + days * 86400000).toISOString(), now(), l.id)
  return { ok: true, nextReviewDays: days }
}))

app.get('/api/labs/:id', wrap((req: any) => { const l = one('SELECT b.*,c.title course_title FROM labs b JOIN courses c ON c.id=b.course_id WHERE b.id=?', req.params.id); if (!l) throw new Error('实验不存在'); return camelize(l) }))
app.patch('/api/labs/:id', wrap((req: any) => { run('UPDATE labs SET status=? WHERE id=?', req.body.status, req.params.id); const l = one('SELECT * FROM labs WHERE id=?', req.params.id); if (req.body.status === 'done') logActivity(l.course_id, 'lab', `完成实验《${l.title}》`); return { ok: true } }))
app.post('/api/labs', wrap(async (req: any) => {
  const { courseId, topic, settings } = req.body; const c = one('SELECT * FROM courses WHERE id=?', courseId); if (!c) throw new Error('课程不存在')
  const txt = await chat(settings, [{ role: 'system', content: TUTOR_SYSTEM }, { role: 'user', content: `为课程《${c.title}》设计一个实验，主题：${topic}。只输出JSON：{"title":"","objective":"","environment":"Ubuntu 24.04（优先虚拟机）","principle":"","stepsMd":"1. ...\\n2. ...","commands":"命令每行一条","expected":"","commonErrors":"","troubleshooting":"","summary":""}。summary末尾加安全提醒：实验优先虚拟机，删除/分区/格式化/改系统配置先确认风险，网络实验仅限本人拥有或已获授权环境。` }], true)
  const d = extractJson(txt)
  const id = Number(run('INSERT INTO labs(course_id,title,objective,environment,principle,steps_md,commands,expected,common_errors,troubleshooting,summary,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', courseId, d.title || topic, d.objective || '', d.environment || '', d.principle || '', d.stepsMd || '', d.commands || '', d.expected || '', d.commonErrors || '', d.troubleshooting || '', d.summary || '', 'todo').lastInsertRowid)
  return { id, modelLabel: label(settings) }
}))

app.get('/api/notes', wrap(() => ({ notes: q('SELECT n.*,c.title course_title FROM notes n LEFT JOIN courses c ON c.id=n.course_id ORDER BY n.favorite DESC,n.updated_at DESC').map(camelize) })))
app.post('/api/notes', wrap((req: any) => { const { id, courseId, title, contentMd, tags, favorite } = req.body; if (id) { run('UPDATE notes SET course_id=?,title=?,content_md=?,tags=?,favorite=?,updated_at=? WHERE id=?', courseId ?? null, title, contentMd, tags || '', favorite ? 1 : 0, now(), id); return { id } } return { id: Number(run('INSERT INTO notes(course_id,title,content_md,tags,favorite,created_at,updated_at) VALUES (?,?,?,?,?,?,?)', courseId ?? null, title, contentMd, tags || '', favorite ? 1 : 0, now(), now()).lastInsertRowid) } }))
app.delete('/api/notes/:id', wrap((req: any) => { run('DELETE FROM notes WHERE id=?', req.params.id); return { ok: true } }))

for (const t of ['tasks', 'goals']) {
  app.post(`/api/${t}`, wrap((req: any) => ({ id: Number(run(`INSERT INTO ${t}(title,done,created_at) VALUES (?,0,?)`, req.body.title, now()).lastInsertRowid) })))
  app.patch(`/api/${t}/:id`, wrap((req: any) => { run(`UPDATE ${t} SET done=? WHERE id=?`, req.body.done ? 1 : 0, req.params.id); return { ok: true } }))
  app.delete(`/api/${t}/:id`, wrap((req: any) => { run(`DELETE FROM ${t} WHERE id=?`, req.params.id); return { ok: true } }))
}
app.patch('/api/mistakes/:id', wrap((req: any) => { run('UPDATE mistakes SET resolved=? WHERE id=?', req.body.resolved ? 1 : 0, req.params.id); return { ok: true } }))

app.get('/api/tutor', wrap((req: any) => ({ messages: q('SELECT * FROM tutor_messages WHERE (? IS NULL OR course_id=?) ORDER BY id', req.query.courseId || null, req.query.courseId || null).map(camelize) })))
app.delete('/api/tutor', wrap(() => { run('DELETE FROM tutor_messages'); return { ok: true } }))
app.post('/api/tutor', wrap(async (req: any) => {
  const { courseId, message, settings } = req.body
  const c = courseId ? one('SELECT * FROM courses WHERE id=?', courseId) : null
  const history = q('SELECT role,content FROM tutor_messages WHERE (? IS NULL OR course_id=?) ORDER BY id DESC LIMIT 20', courseId || null, courseId || null).reverse()
  const reply = await chat(settings, [{ role: 'system', content: TUTOR_SYSTEM + (c ? `\n当前课程：《${c.title}》，目标：${c.goal}` : '') }, ...history, { role: 'user', content: message }])
  const ml = label(settings)
  sqlite.transaction(() => {
    run('INSERT INTO tutor_messages(course_id,role,content,created_at) VALUES (?,?,?,?)', courseId ?? null, 'user', message, now())
    run('INSERT INTO tutor_messages(course_id,role,content,model_label,created_at) VALUES (?,?,?,?,?)', courseId ?? null, 'assistant', reply, ml, now())
  })()
  logActivity(courseId ?? null, 'tutor', 'AI 导师对话')
  return { reply, modelLabel: ml }
}))

app.post('/api/quiz/generate', wrap(async (req: any) => {
  const { courseId, settings } = req.body; const c = one('SELECT * FROM courses WHERE id=?', courseId)
  const learned = q("SELECT title FROM lessons WHERE course_id=? AND status!='todo' ORDER BY id LIMIT 30", courseId).map((x: any) => x.title)
  const pool = learned.length ? learned : q('SELECT title FROM lessons WHERE course_id=? ORDER BY id LIMIT 12', courseId).map((x: any) => x.title)
  const txt = await chat(settings, [{ role: 'system', content: TUTOR_SYSTEM }, { role: 'user', content: `课程《${c.title}》，围绕这些知识点出5道单选题：${pool.join('、')}。只输出JSON：{"questions":[{"question":"","options":["A选项","B选项","C选项","D选项"],"answer":0,"explanation":"","lessonTitle":""}]}。answer是正确选项下标0-3。题目考理解不考死记，干扰项要合理。` }], true)
  const d = extractJson(txt)
  return { questions: d.questions || [], modelLabel: label(settings) }
}))
app.post('/api/quiz/submit', wrap(async (req: any) => {
  const { courseId, questions, answers, settings } = req.body
  let correct = 0; const wrong: any[] = []
  questions.forEach((qq: any, i: number) => { if (answers[i] === qq.answer) correct++; else wrong.push({ ...qq, userAnswer: answers[i] }) })
  for (const w of wrong) run('INSERT INTO mistakes(course_id,question,user_answer,correct_answer,explanation,created_at) VALUES (?,?,?,?,?,?)', courseId, w.question, w.options[w.userAnswer] ?? '未作答', w.options[w.answer], w.explanation || '', now())
  run('INSERT INTO quiz_attempts(course_id,total,correct,score,created_at) VALUES (?,?,?,?,?)', courseId, questions.length, correct, questions.length ? correct / questions.length * 100 : 0, now())
  let analysis = ''
  try { analysis = await chat(settings, [{ role: 'system', content: TUTOR_SYSTEM }, { role: 'user', content: `学生刚做完《${one('SELECT title FROM courses WHERE id=?', courseId).title}》测试，得分${correct}/${questions.length}。错题：${JSON.stringify(wrong.map((w: any) => w.question))}。用简体中文简短点评：薄弱点在哪、建议重学哪些知识点、下一步做什么。不要逐题公布答案。` }]) } catch { analysis = wrong.length ? `错题已加入错题本，建议回看对应知识点后再测一次。` : '全部答对，继续推进下一个知识单元。' }
  logActivity(courseId, 'quiz', `完成测试 ${correct}/${questions.length}`)
  return { correct, total: questions.length, analysis, modelLabel: label(settings) }
}))

app.post('/api/ai/test', wrap((req: any) => testConnection(req.body.settings)))
app.post('/api/ai/models', wrap((req: any) => listModels(req.body.settings)))

const dist = path.join(root, 'dist')
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html'))) }
const port = Number(process.env.PORT || 8787)
app.listen(port, '127.0.0.1', () => console.log(`Universal Learning Hub 本机版: http://127.0.0.1:${port}  数据文件: ${dbPath}  行数: ${JSON.stringify(counts())}`))
