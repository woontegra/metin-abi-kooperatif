import { app } from 'electron'
import { cpSync, existsSync, mkdirSync } from 'fs'
import { join } from 'path'
import {
  DB_FILE_NAME,
  LEGACY_USER_DATA_DIRS,
  USER_DATA_DIR
} from '../shared/branding'

function copyDatabaseFiles(sourceDir: string, targetDir: string): void {
  const sourceDb = join(sourceDir, DB_FILE_NAME)
  const targetDb = join(targetDir, DB_FILE_NAME)

  cpSync(sourceDb, targetDb)

  for (const suffix of ['-wal', '-shm']) {
    const sourceSidecar = `${sourceDb}${suffix}`
    if (existsSync(sourceSidecar)) {
      cpSync(sourceSidecar, `${targetDb}${suffix}`)
    }
  }
}

/**
 * Sabit userData klasörü kullanır; eski geliştirme veritabanını bir kez taşır.
 * app.ready öncesinde çağrılmalıdır.
 */
export function configureUserDataPath(): void {
  const appData = app.getPath('appData')
  const targetUserData = join(appData, USER_DATA_DIR)
  const targetDataDir = join(targetUserData, 'data')
  const targetDb = join(targetDataDir, DB_FILE_NAME)

  if (!existsSync(targetDb)) {
    for (const legacyDir of LEGACY_USER_DATA_DIRS) {
      const legacyDb = join(appData, legacyDir, 'data', DB_FILE_NAME)
      if (existsSync(legacyDb)) {
        mkdirSync(targetDataDir, { recursive: true })
        copyDatabaseFiles(join(appData, legacyDir, 'data'), targetDataDir)
        break
      }
    }
  }

  app.setPath('userData', targetUserData)
}
