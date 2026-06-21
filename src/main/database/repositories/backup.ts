import Database from 'better-sqlite3'
import { app, dialog, BrowserWindow } from 'electron'
import { copyFileSync, existsSync, statSync, unlinkSync } from 'fs'
import { basename, dirname, join } from 'path'
import { closeDatabase, getDatabase, getDatabasePath, initDatabase } from '../index'
import { getSettings, updateSettings } from './settings'
import type {
  BackupCreateResult,
  BackupInfo,
  BackupLog,
  BackupValidateResult
} from '../../../shared/types'

const REQUIRED_TABLES = [
  'partners',
  'accruals',
  'payments',
  'payment_allocations',
  'interest_policies',
  'interest_runs',
  'ledger_entries',
  'settings'
] as const

function formatTimestamp(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
}

function backupFileName(date = new Date()): string {
  return `ss-19-mayis-kooperatif-yedek-${formatTimestamp(date)}.db`
}

async function pickBackupFolder(
  window: BrowserWindow | null,
  title = 'Yedek Klasörü Seçin'
): Promise<string> {
  const result = await dialog.showOpenDialog(window ?? undefined, {
    title,
    properties: ['openDirectory', 'createDirectory']
  })

  if (result.canceled || result.filePaths.length === 0) {
    throw new Error('Klasör seçilmedi')
  }

  return result.filePaths[0]
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function insertBackupLog(
  type: 'BACKUP' | 'RESTORE',
  filePath: string,
  fileSize: number,
  note?: string | null
): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO backup_logs (type, file_path, file_size, note)
     VALUES (@type, @file_path, @file_size, @note)`
  ).run({
    type,
    file_path: filePath,
    file_size: fileSize,
    note: note ?? null
  })
}

function removeWalFiles(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    const extraPath = `${dbPath}${suffix}`
    if (existsSync(extraPath)) {
      unlinkSync(extraPath)
    }
  }
}

export function getBackupInfo(): BackupInfo {
  const dbPath = getDatabasePath()
  const db = getDatabase()
  const fileStats = statSync(dbPath)
  const settings = getSettings()

  const partnerRow = db.prepare('SELECT COUNT(*) AS count FROM partners').get() as { count: number }
  const ledgerRow = db
    .prepare('SELECT COUNT(*) AS count FROM ledger_entries')
    .get() as { count: number }

  return {
    database_path: dbPath,
    database_size: fileStats.size,
    database_size_label: formatFileSize(fileStats.size),
    backup_folder: settings.backup_folder || '—',
    last_backup_date: settings.last_backup_date || 'Henüz yedek alınmadı',
    last_backup_file: settings.last_backup_file || '—',
    user_data_path: app.getPath('userData'),
    partner_count: partnerRow.count,
    ledger_entry_count: ledgerRow.count
  }
}

export function listBackupLogs(): BackupLog[] {
  const db = getDatabase()
  return db
    .prepare('SELECT * FROM backup_logs ORDER BY created_at DESC, id DESC LIMIT 100')
    .all() as BackupLog[]
}

export function validateBackupFile(filePath: string): BackupValidateResult {
  try {
    if (!filePath?.trim()) {
      return { valid: false, file_path: filePath, file_size: 0, error: 'Dosya yolu belirtilmedi' }
    }

    if (!existsSync(filePath)) {
      return { valid: false, file_path: filePath, file_size: 0, error: 'Dosya bulunamadı' }
    }

    const fileSize = statSync(filePath).size
    if (fileSize === 0) {
      return { valid: false, file_path: filePath, file_size: 0, error: 'Dosya boş' }
    }

    let testDb: Database.Database | null = null
    try {
      testDb = new Database(filePath, { readonly: true, fileMustExist: true })
      for (const table of REQUIRED_TABLES) {
        const row = testDb
          .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`)
          .get(table)
        if (!row) {
          return {
            valid: false,
            file_path: filePath,
            file_size: fileSize,
            error: `Geçersiz yedek: "${table}" tablosu bulunamadı`
          }
        }
      }
    } finally {
      testDb?.close()
    }

    return { valid: true, file_path: filePath, file_size: fileSize }
  } catch (error) {
    return {
      valid: false,
      file_path: filePath,
      file_size: 0,
      error: error instanceof Error ? error.message : 'Doğrulama hatası'
    }
  }
}

async function backupDatabaseToPath(targetPath: string): Promise<number> {
  const db = getDatabase()
  await db.backup(targetPath)
  return statSync(targetPath).size
}

export async function createBackup(
  window: BrowserWindow | null,
  targetFolder?: string
): Promise<BackupCreateResult> {
  let folder = targetFolder?.trim()
  const settings = getSettings()
  const savedFolder = settings.backup_folder?.trim()

  if (!folder) {
    if (savedFolder && existsSync(savedFolder)) {
      folder = savedFolder
    } else if (savedFolder) {
      await dialog.showMessageBox(window ?? undefined, {
        type: 'warning',
        title: 'Yedekleme Klasörü',
        message: 'Kayıtlı yedekleme klasörü bulunamadı. Lütfen yeni bir yedekleme klasörü seçin.',
        buttons: ['Tamam']
      })
    }
  }

  if (!folder) {
    folder = await pickBackupFolder(
      window,
      savedFolder ? 'Yeni Yedek Klasörü Seçin' : 'Yedek Klasörü Seçin'
    )
  }

  const targetPath = join(folder, backupFileName())

  try {
    const fileSize = await backupDatabaseToPath(targetPath)
    const now = new Date()

    updateSettings({
      last_backup_date: now.toISOString(),
      last_backup_file: targetPath,
      backup_folder: folder
    })

    insertBackupLog('BACKUP', targetPath, fileSize, 'Manuel yedekleme')

    return { file_path: targetPath, file_size: fileSize }
  } catch (error) {
    if (existsSync(targetPath)) {
      try {
        unlinkSync(targetPath)
      } catch {
        // ignore partial file cleanup errors
      }
    }
    throw error
  }
}

export async function selectBackupFolder(window: BrowserWindow | null): Promise<string> {
  const folder = await pickBackupFolder(window, 'Yedekleme Klasörünü Seçin')
  updateSettings({ backup_folder: folder })
  return folder
}

export async function selectBackupFile(window: BrowserWindow | null): Promise<BackupValidateResult> {
  const result = await dialog.showOpenDialog(window ?? undefined, {
    title: 'Yedek Dosyası Seçin',
    filters: [{ name: 'SQLite Veritabanı', extensions: ['db'] }],
    properties: ['openFile']
  })

  if (result.canceled || result.filePaths.length === 0) {
    throw new Error('Dosya seçilmedi')
  }

  const filePath = result.filePaths[0]
  const validation = validateBackupFile(filePath)
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Geçersiz yedek dosyası')
  }

  return validation
}

export async function restoreBackup(filePath: string): Promise<void> {
  const validation = validateBackupFile(filePath)
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Geçersiz yedek dosyası')
  }

  const dbPath = getDatabasePath()
  const dataDir = dirname(dbPath)
  const safetyPath = join(dataDir, `before-restore-${formatTimestamp()}.db`)

  let safetyCreated = false

  try {
    const safetySize = await backupDatabaseToPath(safetyPath)
    safetyCreated = true
    insertBackupLog(
      'BACKUP',
      safetyPath,
      safetySize,
      'Geri yükleme öncesi otomatik güvenlik yedeği'
    )

    closeDatabase()

    copyFileSync(filePath, dbPath)
    removeWalFiles(dbPath)

    initDatabase()

    insertBackupLog(
      'RESTORE',
      filePath,
      statSync(dbPath).size,
      `Güvenlik yedeği: ${basename(safetyPath)}`
    )

    app.relaunch()
    app.exit()
  } catch (error) {
    if (safetyCreated && existsSync(safetyPath)) {
      try {
        closeDatabase()
      } catch {
        // database may already be closed
      }

      try {
        copyFileSync(safetyPath, dbPath)
        removeWalFiles(dbPath)
      } catch {
        // ignore rollback copy errors
      }
    }

    try {
      initDatabase()
    } catch {
      // ignore re-init errors during failure handling
    }

    throw error instanceof Error ? error : new Error('Geri yükleme başarısız')
  }
}

export function daysSinceBackup(lastBackupDate: string): number | null {
  if (!lastBackupDate || lastBackupDate === 'Henüz yedek alınmadı') return null
  const parsed = new Date(lastBackupDate)
  if (Number.isNaN(parsed.getTime())) return null
  const diffMs = Date.now() - parsed.getTime()
  return Math.floor(diffMs / (1000 * 60 * 60 * 24))
}
