/**
 * Faiz tahakkuk bağlantı denetimi (geliştirme/test).
 *
 * Kullanım:
 *   npm run audit:interest -- --partner 0001
 *   npm run audit:interest -- --partner 0001 --db "C:\path\to\kooperatif.db"
 *   npm run audit:interest -- --partner 0001 --repair
 *   npm run audit:interest -- --partner 0001 --cleanup --reapply-end 2026-12-31
 *
 * Dikkat: --db ile doğrudan okuma yapılır; Electron rebuild gerekmez.
 */
import Database from 'better-sqlite3'
import { existsSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import { runMigrations } from '../src/main/database/migrations'
import {
  auditInterestLinks,
  repairInterestLinks,
  softDeletePartnerInterestRecords
} from '../src/main/database/interestLinkRepair'
import { USER_DATA_DIR, LEGACY_USER_DATA_DIRS, DB_FILE_NAME } from '../src/shared/branding'

function resolveDefaultDbPath(): string {
  const candidates = [
    join(homedir(), 'AppData', 'Roaming', USER_DATA_DIR, 'data', DB_FILE_NAME),
    ...LEGACY_USER_DATA_DIRS.map((dir) =>
      join(homedir(), 'AppData', 'Roaming', dir, 'data', DB_FILE_NAME)
    )
  ]
  for (const path of candidates) {
    if (existsSync(path)) return path
  }
  return candidates[0]
}

function parseArgs(argv: string[]): {
  partnerNo: string | null
  dbPath: string
  repair: boolean
  cleanup: boolean
  dryRun: boolean
  reapplyEnd: string | null
} {
  let partnerNo: string | null = null
  let dbPath = resolveDefaultDbPath()
  let repair = false
  let cleanup = false
  let dryRun = false
  let reapplyEnd: string | null = null

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--partner' && argv[i + 1]) {
      partnerNo = argv[i + 1]
      i += 1
    } else if (arg === '--db' && argv[i + 1]) {
      dbPath = argv[i + 1]
      i += 1
    } else if (arg === '--repair') {
      repair = true
    } else if (arg === '--cleanup') {
      cleanup = true
    } else if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--reapply-end' && argv[i + 1]) {
      reapplyEnd = argv[i + 1]
      i += 1
    }
  }

  return { partnerNo, dbPath, repair, cleanup, dryRun, reapplyEnd }
}

function printAudit(audit: ReturnType<typeof auditInterestLinks>, label: string): void {
  console.log(`\n=== ${label} ===`)
  console.log(audit.summary)
  if (audit.cluster_note) console.log(`Küme: ${audit.cluster_note}`)
  if (audit.items.length === 0) {
    console.log('Sorunlu kayıt yok.')
    return
  }
  for (const item of audit.items) {
    console.log(
      [
        `#${item.interest_id}`,
        `ortak=${item.partner_no}`,
        `faiz=${item.interest_period_month}/${item.interest_period_year}`,
        `bağlı=${item.linked_parent_period ?? '?'}`,
        `related_id=${item.related_ledger_entry_id ?? 'null'}`,
        item.suggested_parent_period ? `öneri=${item.suggested_parent_period}` : null,
        `→ ${item.issue}`
      ]
        .filter(Boolean)
        .join(' | ')
    )
  }
}

function main(): void {
  const args = parseArgs(process.argv.slice(2))

  if (!existsSync(args.dbPath)) {
    console.error(`Veritabanı bulunamadı: ${args.dbPath}`)
    process.exit(1)
  }

  const db = new Database(args.dbPath, { readonly: !args.repair && !args.cleanup })
  db.pragma('foreign_keys = ON')

  let partnerId: number | undefined
  if (args.partnerNo) {
    const partner = db
      .prepare('SELECT id, partner_no, full_name FROM partners WHERE partner_no = ?')
      .get(args.partnerNo) as { id: number; partner_no: string; full_name: string } | undefined
    if (!partner) {
      console.error(`Ortak bulunamadı: ${args.partnerNo}`)
      process.exit(1)
    }
    partnerId = partner.id
    console.log(`Ortak: ${partner.partner_no} — ${partner.full_name} (id=${partner.id})`)
  }

  console.log(`DB: ${args.dbPath}`)

  const auditBefore = auditInterestLinks(db, partnerId)
  printAudit(auditBefore, 'Denetim')

  if (args.repair) {
    const repair = repairInterestLinks(db, partnerId)
    console.log('\n=== Bağlantı onarımı ===')
    console.log(
      `Bağlantı: ${repair.repaired_link_count}, açıklama: ${repair.repaired_description_count}, atlanan: ${repair.skipped_count}`
    )
    for (const skip of repair.skipped) {
      console.log(`  atlandı #${skip.interest_id}: ${skip.reason}`)
    }
    printAudit(auditInterestLinks(db, partnerId), 'Denetim (onarım sonrası)')
  }

  if (args.cleanup && partnerId != null && args.partnerNo) {
    if (!args.dryRun) {
      runMigrations(db)
    }
    const result = softDeletePartnerInterestRecords(
      db,
      partnerId,
      'CLI test temizliği — faiz yeniden işlenecek',
      args.dryRun
    )
    console.log('\n=== Temizlik ===')
    console.log(
      args.dryRun
        ? `Önizleme: ${result.deleted_count} kayıt silinebilir`
        : `${result.deleted_count} faiz kaydı pasifleştirildi`
    )
    if (result.blocked_interest_ids.length > 0) {
      console.log(`Ödeme dağılımı olan korunan kayıtlar: ${result.blocked_interest_ids.join(', ')}`)
    }
    if (args.reapplyEnd && !args.dryRun) {
      console.log(
        `\nYeniden faiz işletme için uygulamada cleanupPartnerForRetest API kullanın (reapply.end_date=${args.reapplyEnd}).`
      )
      console.log('CLI salt okunur modda geçmiş faiz insert yapmaz; Electron üzerinden çalıştırın.')
    }
    if (!args.dryRun) {
      printAudit(auditInterestLinks(db, partnerId), 'Denetim (temizlik sonrası)')
    }
  }
}

main()
