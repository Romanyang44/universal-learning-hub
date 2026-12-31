import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as schema from './schema'
import { COURSES, STAGES, LABS, ACTIVITY } from './seed-data'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const dataDir = process.env.ULH_DATA_DIR || path.join(root, 'data')
fs.mkdirSync(dataDir, { recursive: true })
export const dbPath = path.join(dataDir, 'learning-hub.db')
export const sqlite = new Database(dbPath)
sqlite.pragma('journal_mode = WAL')
export const db = drizzle(sqlite, { schema })

sqlite.exec(`
CREATE TABLE IF NOT EXISTS courses(id INTEGER PRIMARY KEY,title TEXT,category TEXT,description TEXT,goal TEXT,color TEXT,icon TEXT,status TEXT DEFAULT 'active',created_at TEXT);
CREATE TABLE IF NOT EXISTS stages(id INTEGER PRIMARY KEY,course_id INTEGER,title TEXT,sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS lessons(id INTEGER PRIMARY KEY,course_id INTEGER,stage_id INTEGER,title TEXT,status TEXT DEFAULT 'todo',mastery INTEGER DEFAULT 0,content_md TEXT,last_studied_at TEXT,next_review_at TEXT,review_step INTEGER DEFAULT 0,sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS labs(id INTEGER PRIMARY KEY,course_id INTEGER,title TEXT,objective TEXT,environment TEXT,principle TEXT,steps_md TEXT,commands TEXT,expected TEXT,common_errors TEXT,troubleshooting TEXT,summary TEXT,status TEXT DEFAULT 'todo');
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY AUTOINCREMENT,course_id INTEGER,title TEXT,content_md TEXT,tags TEXT DEFAULT '',favorite INTEGER DEFAULT 0,created_at TEXT,updated_at TEXT);
CREATE TABLE IF NOT EXISTS mistakes(id INTEGER PRIMARY KEY AUTOINCREMENT,course_id INTEGER,lesson_id INTEGER,question TEXT,user_answer TEXT,correct_answer TEXT,explanation TEXT,resolved INTEGER DEFAULT 0,created_at TEXT);
CREATE TABLE IF NOT EXISTS quiz_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT,course_id INTEGER,total INTEGER,correct INTEGER,score REAL,created_at TEXT);
CREATE TABLE IF NOT EXISTS tutor_messages(id INTEGER PRIMARY KEY AUTOINCREMENT,course_id INTEGER,role TEXT,content TEXT,model_label TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,done INTEGER DEFAULT 0,due_date TEXT,created_at TEXT);
CREATE TABLE IF NOT EXISTS goals(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT,done INTEGER DEFAULT 0,created_at TEXT);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,course_id INTEGER,kind TEXT,label TEXT,created_at TEXT);
`)

export function seedIfEmpty() {
  const n = (sqlite.prepare('SELECT COUNT(*) c FROM courses').get() as any).c
  if (n > 0) return false
  const lesson176 = fs.readFileSync(path.join(root, 'server', 'lesson176.md'), 'utf8')
  const tx = sqlite.transaction(() => {
    const ic = sqlite.prepare('INSERT INTO courses VALUES (?,?,?,?,?,?,?,?,?)')
    for (const c of COURSES) ic.run(c.id, c.title, c.category, c.description, c.goal, c.color, c.icon, c.status, c.createdAt)
    const is = sqlite.prepare('INSERT INTO stages VALUES (?,?,?,?)')
    const il = sqlite.prepare('INSERT INTO lessons(id,course_id,stage_id,title,status,mastery,content_md,last_studied_at,next_review_at,review_step,sort) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    STAGES.forEach(([sid, cid, title, first, lessons], si) => {
      is.run(sid, cid, title, si)
      lessons.forEach((t, i) => {
        const id = first + i
        if (id === 176) il.run(id, cid, sid, t, 'learning', 0, lesson176, '2026-12-31T11:45:36.664Z', null, 0, i)
        else il.run(id, cid, sid, t, 'todo', 0, null, null, null, 0, i)
      })
    })
    const ib = sqlite.prepare('INSERT INTO labs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
    for (const l of LABS) ib.run(l.id, l.courseId, l.title, l.objective, l.environment, l.principle, l.stepsMd, l.commands, l.expected, l.commonErrors, l.troubleshooting, l.summary, 'todo')
    const ia = sqlite.prepare('INSERT INTO activity VALUES (?,?,?,?,?)')
    for (const a of ACTIVITY) ia.run(a.id, a.courseId, a.kind, a.label, a.createdAt)
  })
  tx()
  return true
}
export const now = () => new Date().toISOString()
export function logActivity(courseId: number | null, kind: string, label: string) {
  sqlite.prepare('INSERT INTO activity(course_id,kind,label,created_at) VALUES (?,?,?,?)').run(courseId, kind, label, now())
}
export function counts() {
  const t = ['courses', 'stages', 'lessons', 'labs', 'activity', 'notes', 'mistakes', 'quiz_attempts', 'tutor_messages', 'tasks', 'goals']
  return Object.fromEntries(t.map(x => [x, (sqlite.prepare(`SELECT COUNT(*) c FROM ${x}`).get() as any).c]))
}
