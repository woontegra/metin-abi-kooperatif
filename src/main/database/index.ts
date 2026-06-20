import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { DB_FILE_NAME } from '../../shared/branding'
import { runMigrations } from './migrations'
import { seedDefaultPolicyIfEmpty } from './repositories/interest'

let db: Database.Database | null = null

export function getDatabase(): Database.Database {
  if (!db) {
    throw new Error('Veritabanı başlatılmadı')
  }
  return db
}

export function initDatabase(): Database.Database {
  const userDataPath = app.getPath('userData')
  const dbDir = join(userDataPath, 'data')

  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true })
  }

  const dbPath = join(dbDir, DB_FILE_NAME)
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  runMigrations(db)
  seedDefaultPolicyIfEmpty()
  return db
}

export function closeDatabase(): void {
  if (db) {
    db.close()
    db = null
  }
}

/** Test/script kullanımı — Electron dışında bellek içi veya dosya tabanlı DB bağlar. */
export function bindDatabase(instance: Database.Database): void {
  db = instance
}

export function getDatabasePath(): string {
  const userDataPath = app.getPath('userData')
  return join(userDataPath, 'data', DB_FILE_NAME)
}
