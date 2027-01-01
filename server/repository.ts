import type Database from 'better-sqlite3'
import { SqlRepository } from '../packages/core'
import { betterSqliteDatabase } from './sql-adapter'

export class SqliteRepository extends SqlRepository {
  constructor(db: Database.Database) {
    super(betterSqliteDatabase(db))
  }
}
