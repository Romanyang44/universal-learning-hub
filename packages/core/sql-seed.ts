import { insertRow, now } from './sql'
import type { SyncDatabase } from './sql'

export interface SeedCourse {
  id: number
  title: string
  category: string
  description: string
  goal: string
  color: string
  icon: string
  status: string
  createdAt: string
}

export type SeedStage = [number, number, string, number, string[]]

export interface SeedLab {
  id: number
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

export interface SeedActivity {
  id: number
  courseId: number | null
  kind: string
  label: string
  createdAt: string
}

export interface SeedData {
  courses: SeedCourse[]
  stages: SeedStage[]
  labs: SeedLab[]
  activity: SeedActivity[]
  lesson176: string
}

const SEED_TS = '2026-12-31T00:00:00.000Z'

export function migrateDatabase(db: SyncDatabase, migrations: { name: string; sql: string }[]) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)')
  const applied = new Set(db.all('SELECT name FROM schema_migrations').map((r) => String(r.name)))
  for (const migration of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
    if (applied.has(migration.name)) continue
    db.transaction(() => {
      db.exec(migration.sql)
      db.run('INSERT INTO schema_migrations(name, applied_at) VALUES (?,?)', [migration.name, now()])
    })
  }
}

export function seedDatabase(db: SyncDatabase, data: SeedData): boolean {
  const count = Number(db.get('SELECT COUNT(*) c FROM courses')?.c ?? 0)
  if (count > 0) return false
  db.transaction(() => {
    for (const c of data.courses) {
      insertRow(db, 'courses', {
        id: c.id,
        title: c.title,
        category: c.category,
        description: c.description,
        goal: c.goal,
        color: c.color,
        icon: c.icon,
        status: c.status,
        created_at: c.createdAt,
        updated_at: c.createdAt,
      })
    }
    data.stages.forEach(([sid, cid, title, first, lessons], si) => {
      insertRow(db, 'stages', { id: sid, course_id: cid, title, sort: si, created_at: SEED_TS, updated_at: SEED_TS })
      lessons.forEach((t, i) => {
        const id = first + i
        const values: Record<string, unknown> = { id, course_id: cid, stage_id: sid, title: t, status: 'todo', sort: i, created_at: SEED_TS, updated_at: SEED_TS }
        if (id === 176) Object.assign(values, { status: 'learning', content_md: data.lesson176, last_studied_at: '2026-12-31T11:45:36.664Z' })
        insertRow(db, 'lessons', values)
      })
    })
    for (const l of data.labs) {
      insertRow(db, 'labs', {
        id: l.id,
        course_id: l.courseId,
        title: l.title,
        objective: l.objective,
        environment: l.environment,
        principle: l.principle,
        steps_md: l.stepsMd,
        commands: l.commands,
        expected: l.expected,
        common_errors: l.commonErrors,
        troubleshooting: l.troubleshooting,
        summary: l.summary,
        status: 'todo',
        created_at: SEED_TS,
        updated_at: SEED_TS,
      })
    }
    for (const a of data.activity) {
      insertRow(db, 'activity', {
        id: a.id,
        course_id: a.courseId,
        kind: a.kind,
        label: a.label,
        created_at: a.createdAt,
        updated_at: a.createdAt,
      })
    }
  })
  return true
}
