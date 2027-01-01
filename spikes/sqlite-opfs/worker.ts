import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import migrationSql from '../../server/migrations/001_initial.sql?raw'
import lesson176 from '../../server/lesson176.md?raw'
import { COURSES, STAGES, LABS, ACTIVITY } from '../../server/seed-data'

type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>

let sqlite3: Sqlite3 | null = null
let db: any = null
let pool: any = null
let currentMode = ''
let currentFile = ''
const SEED_TS = '2026-12-31T00:00:00.000Z'

function query(sql: string, params: any[] = []): any[] {
  const resultRows: any[] = []
  db.exec({ sql, bind: params, rowMode: 'object', resultRows })
  return resultRows
}

function run(sql: string, params: any[] = []) {
  db.exec({ sql, bind: params })
}

function insertRow(table: string, values: Record<string, any>) {
  const row: Record<string, any> = { uid: crypto.randomUUID(), created_at: SEED_TS, updated_at: SEED_TS, rev: 1, ...values }
  const keys = Object.keys(row)
  run(
    `INSERT INTO ${table}(${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
    keys.map((k) => row[k])
  )
}

async function init(args: { mode: string; file: string; wipe?: boolean }) {
  if (db) {
    db.close()
    db = null
  }
  const t0 = performance.now()
  if (!sqlite3) sqlite3 = await sqlite3InitModule()
  currentMode = args.mode
  currentFile = args.file
  let vfsName: string
  if (args.mode === 'sahpool') {
    if (!pool) pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'ulh-spike', directory: '.ulh-spike', initialCapacity: 8 })
    if (args.wipe) await pool.wipeFiles()
    vfsName = pool.vfsName
    db = new pool.OpfsSAHPoolDb(args.file)
  } else if (args.mode === 'opfs') {
    vfsName = 'opfs'
    db = new sqlite3.oo1.OpfsDb(args.file)
  } else {
    throw new Error(`unknown mode ${args.mode}`)
  }
  db.exec('PRAGMA foreign_keys=ON')
  return {
    version: sqlite3.version.libVersion,
    mode: args.mode,
    file: args.file,
    vfsName,
    foreignKeys: db.selectValue('PRAGMA foreign_keys'),
    initMs: Math.round((performance.now() - t0) * 100) / 100,
  }
}

function migrate() {
  const t0 = performance.now()
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)')
  const applied = query('SELECT name FROM schema_migrations').length > 0
  if (!applied) {
    run('BEGIN')
    try {
      db.exec(migrationSql)
      run('INSERT INTO schema_migrations(name, applied_at) VALUES (?,?)', ['001_initial.sql', new Date().toISOString()])
      run('COMMIT')
    } catch (e) {
      run('ROLLBACK')
      throw e
    }
  }
  return { applied, migrationMs: Math.round((performance.now() - t0) * 100) / 100 }
}

function seed() {
  const t0 = performance.now()
  run('BEGIN')
  try {
    for (const c of COURSES) {
      insertRow('courses', {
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
    STAGES.forEach(([sid, cid, title, first, lessons], si) => {
      insertRow('stages', { id: sid, course_id: cid, title, sort: si })
      lessons.forEach((t, i) => {
        const id = first + i
        const values: Record<string, any> = { id, course_id: cid, stage_id: sid, title: t, status: 'todo', sort: i }
        if (id === 176) Object.assign(values, { status: 'learning', content_md: lesson176, last_studied_at: '2026-12-31T11:45:36.664Z' })
        insertRow('lessons', values)
      })
    })
    for (const l of LABS) {
      insertRow('labs', {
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
      })
    }
    for (const a of ACTIVITY) {
      insertRow('activity', {
        id: a.id,
        course_id: a.courseId,
        kind: a.kind,
        label: a.label,
        created_at: a.createdAt,
        updated_at: a.createdAt,
      })
    }
    run('COMMIT')
  } catch (e) {
    run('ROLLBACK')
    throw e
  }
  db.exec('CREATE TABLE IF NOT EXISTS spike_meta(key TEXT PRIMARY KEY, value TEXT)')
  return { seedMs: Math.round((performance.now() - t0) * 100) / 100 }
}

function facts() {
  const tables = (query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name") as { name: string }[]).map((r) => r.name)
  const counts: Record<string, number> = {}
  for (const t of ['courses', 'stages', 'lessons', 'labs', 'activity']) {
    counts[t] = query(`SELECT COUNT(*) AS c FROM ${t}`)[0].c
  }
  const compileOptions = (query('PRAGMA compile_options') as Record<string, string>[]).map((r) => Object.values(r)[0])
  const l176 = query('SELECT status, length(content_md) AS len FROM lessons WHERE id=176')[0]
  const integrity = query('PRAGMA integrity_check')[0]
  const exportSize = sqlite3!.capi.sqlite3_js_db_export(db.pointer).byteLength
  return {
    tables,
    counts,
    fts5CompileOption: compileOptions.some((o) => /FTS5/i.test(o)),
    compileOptions: compileOptions.filter((o) => /FTS|OPFS|OMIT/i.test(o)),
    lesson176: l176,
    integrity: Object.values(integrity)[0],
    exportBytes: exportSize,
  }
}

function fts() {
  const t0 = performance.now()
  db.exec('CREATE VIRTUAL TABLE IF NOT EXISTS spike_fts USING fts5(title, body)')
  run('INSERT INTO spike_fts(title, body) VALUES (?,?)', ['SQLite', 'OPFS full text search support'])
  run('INSERT INTO spike_fts(title, body) VALUES (?,?)', ['SQLite', 'another row about wasm'])
  const matches = query("SELECT title, snippet(spike_fts, 1, '[', ']', '...', 8) AS s FROM spike_fts WHERE spike_fts MATCH ?", ['"full text"'])
  db.exec('DROP TABLE spike_fts')
  return { matches, ftsMs: Math.round((performance.now() - t0) * 100) / 100 }
}

function transactionRollback() {
  const before = query('SELECT COUNT(*) AS c FROM tasks')[0].c
  run('BEGIN')
  run('INSERT INTO tasks(uid, title, done, created_at, updated_at, rev) VALUES (?,?,?,?,?,?)', [crypto.randomUUID(), 'rollback-me', 0, SEED_TS, SEED_TS, 1])
  run('ROLLBACK')
  const afterRollback = query('SELECT COUNT(*) AS c FROM tasks')[0].c
  run('BEGIN')
  run('INSERT INTO tasks(uid, title, done, created_at, updated_at, rev) VALUES (?,?,?,?,?,?)', [crypto.randomUUID(), 'commit-me', 0, SEED_TS, SEED_TS, 1])
  run('COMMIT')
  const afterCommit = query('SELECT COUNT(*) AS c FROM tasks')[0].c
  return { before, afterRollback, afterCommit }
}

function fkCascade() {
  insertRow('courses', { id: 9001, title: 'spike temp', category: '', description: '', goal: '', color: '', icon: 'book', status: 'active' })
  insertRow('stages', { id: 9001, course_id: 9001, title: 'stage', sort: 0 })
  insertRow('lessons', { id: 9001, course_id: 9001, stage_id: 9001, title: 'lesson', status: 'todo', sort: 0 })
  const before = {
    stages: query('SELECT COUNT(*) AS c FROM stages WHERE course_id=9001')[0].c,
    lessons: query('SELECT COUNT(*) AS c FROM lessons WHERE course_id=9001')[0].c,
  }
  run('DELETE FROM courses WHERE id=9001')
  return {
    before,
    after: {
      stages: query('SELECT COUNT(*) AS c FROM stages WHERE course_id=9001')[0].c,
      lessons: query('SELECT COUNT(*) AS c FROM lessons WHERE course_id=9001')[0].c,
    },
    foreignKeys: db.selectValue('PRAGMA foreign_keys'),
  }
}

function perf() {
  const t0 = performance.now()
  let rows = 0
  for (let i = 0; i < 100; i++) rows += query('SELECT id,title,status FROM lessons WHERE course_id=? ORDER BY sort,id', [(i % 5) + 1]).length
  const query100Ms = Math.round((performance.now() - t0) * 100) / 100
  const exportT0 = performance.now()
  const bytes = sqlite3!.capi.sqlite3_js_db_export(db.pointer)
  const exportMs = Math.round((performance.now() - exportT0) * 100) / 100
  return { rowsScanned: rows, query100Ms, exportMs, exportBytes: bytes.byteLength }
}

async function exportImport() {
  const before = query('SELECT COUNT(*) AS c FROM lessons')[0].c
  const bytes = sqlite3!.capi.sqlite3_js_db_export(db.pointer)
  run('DELETE FROM lessons')
  const mutated = query('SELECT COUNT(*) AS c FROM lessons')[0].c
  db.close()
  db = null
  if (currentMode === 'sahpool') {
    await pool.importDb(currentFile, bytes)
    db = new pool.OpfsSAHPoolDb(currentFile)
  } else {
    await sqlite3!.oo1.OpfsDb.importDb(currentFile, bytes)
    db = new sqlite3!.oo1.OpfsDb(currentFile)
  }
  db.exec('PRAGMA foreign_keys=ON')
  const restored = query('SELECT COUNT(*) AS c FROM lessons')[0].c
  return { before, mutated, restored, byteLength: bytes.byteLength, header: new TextDecoder().decode(bytes.slice(0, 15)) }
}

const handlers: Record<string, (args: any) => unknown> = {
  init,
  migrate,
  seed,
  facts,
  fts,
  transactionRollback,
  fkCascade,
  perf,
  exportImport,
  query: (args) => query(args.sql, args.params),
  exec: (args) => {
    run(args.sql, args.params)
    return { ok: true }
  },
}

const scope = self as unknown as { onmessage: ((ev: MessageEvent) => void) | null; postMessage: (msg: unknown) => void }
scope.onmessage = async (ev: MessageEvent<{ id: number; type: string; args: any }>) => {
  const { id, type, args } = ev.data
  try {
    const result = await handlers[type]?.(args)
    scope.postMessage({ id, ok: true, result })
  } catch (e) {
    const err = e as { name?: string; message?: string }
    scope.postMessage({ id, ok: false, error: { name: err?.name, message: err?.message } })
  }
}
