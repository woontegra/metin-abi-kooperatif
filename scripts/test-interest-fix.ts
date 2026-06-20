/**
 * Yanlış related_ledger_entry_id senaryosu + temizlik/yeniden işletme testi.
 * Çalıştırma: npm run test:interest
 */
import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { buildInterestEntryDescription } from '../src/main/database/interestDescription'
import {
  auditInterestLinks,
  repairInterestLinks,
  softDeletePartnerInterestRecords
} from '../src/main/database/interestLinkRepair'
import {
  applyHistoricalInterest,
  listByPartner,
  listPartnerAccrualDebts
} from '../src/main/database/repositories/interest'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

function setupTestDatabase(): Database.Database {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  bindDatabase(db)
  return db
}

function insertPartner(db: Database.Database): number {
  const result = db
    .prepare(
      `INSERT INTO partners (partner_no, full_name, is_active) VALUES ('0001', 'Test Ortak', 1)`
    )
    .run()
  return Number(result.lastInsertRowid)
}

function insertDebt(
  db: Database.Database,
  partnerId: number,
  year: number,
  month: number,
  amount: number
): number {
  const dueDate = `${year}-${String(month).padStart(2, '0')}-15`
  const result = db
    .prepare(
      `
      INSERT INTO ledger_entries (
        partner_id, entry_date, entry_type, description, debit, credit,
        period_year, period_month, due_date, source_type, is_interest_eligible
      ) VALUES (
        ?, ?, 'Aidat Borcu', ?, ?, 0,
        ?, ?, ?, 'manual', 1
      )
    `
    )
    .run(partnerId, dueDate, `${month}/${year} aidat borcu`, amount, year, month, dueDate)
  return Number(result.lastInsertRowid)
}

function insertWrongInterest(
  db: Database.Database,
  partnerId: number,
  wrongParentId: number,
  parentYear: number,
  parentMonth: number,
  interestYear: number,
  interestMonth: number,
  amount: number
): void {
  db.prepare(
    `
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, source_type, related_ledger_entry_id
    ) VALUES (
      ?, '2024-09-01', 'Gecikme Faizi', ?, ?, 0,
      ?, ?, 'interest_run', ?
    )
  `
  ).run(
    partnerId,
    buildInterestEntryDescription(parentYear, parentMonth, interestYear, interestMonth),
    amount,
    interestYear,
    interestMonth,
    wrongParentId
  )
}

function main(): void {
  const db = setupTestDatabase()
  const partnerId = insertPartner(db)

  const juneDebtId = insertDebt(db, partnerId, 2024, 6, 4000)
  const julyDebtId = insertDebt(db, partnerId, 2024, 7, 4000)
  const augustDebtId = insertDebt(db, partnerId, 2024, 8, 4000)

  db.prepare(
    `
    INSERT INTO interest_policies (
      start_date, end_date, is_active, monthly_rate, decision_description, decision_date
    ) VALUES ('2024-01-01', '2026-12-31', 1, 5, 'Test %5', '2024-01-01')
  `
  ).run()

  // Hatalı senaryo: Temmuz/Ağustos faizleri Haziran borcuna bağlı (açıklama da Haziran)
  insertWrongInterest(db, partnerId, juneDebtId, 6, 2024, 2024, 8, 200)
  insertWrongInterest(db, partnerId, juneDebtId, 6, 2024, 2024, 9, 200)
  insertWrongInterest(db, partnerId, juneDebtId, 6, 2024, 2024, 10, 200)

  const auditWrong = auditInterestLinks(db, partnerId)
  assert(auditWrong.suspicious_cluster, 'Şüpheli küme tespit edilmeli')
  assert(auditWrong.wrong_link_count >= 3, 'Yanlış bağlantılar raporlanmalı')
  console.log('OK: Yanlış bağlantı denetimi —', auditWrong.summary)

  const repair = repairInterestLinks(db, partnerId)
  assert(repair.repaired_link_count === 0, 'Açıklama eşleştiğinde otomatik bağlantı onarımı yapılmamalı')

  softDeletePartnerInterestRecords(db, partnerId, 'Test temizliği', false)
  assert(listByPartner(partnerId).length === 0, 'Faiz kayıtları silinmeli')

  for (const debt of listPartnerAccrualDebts(partnerId)) {
    applyHistoricalInterest({
      partner_id: partnerId,
      ledger_entry_id: debt.ledger_entry_id,
      end_date: '2024-11-30'
    })
  }

  const entries = listByPartner(partnerId)
  assert(entries.length > 0, 'Yeniden faiz oluşturulmalı')

  const byParent = new Map<number, typeof entries>()
  for (const entry of entries) {
    const key = entry.related_ledger_entry_id!
    if (!byParent.has(key)) byParent.set(key, [])
    byParent.get(key)!.push(entry)
  }

  assert(byParent.has(juneDebtId), 'Haziran borcuna faiz bağlanmalı')
  assert(byParent.has(julyDebtId), 'Temmuz borcuna faiz bağlanmalı')
  assert(byParent.has(augustDebtId), 'Ağustos borcuna faiz bağlanmalı')

  for (const entry of entries) {
    assert(entry.accrual_period_month != null, 'Tahakkuk ayı olmalı')
    if (entry.related_ledger_entry_id === julyDebtId) {
      assert(entry.accrual_period_month === 7, 'Temmuz tahakkuk 07 olmalı')
    }
    if (entry.related_ledger_entry_id === augustDebtId) {
      assert(entry.accrual_period_month === 8, 'Ağustos tahakkuk 08 olmalı')
    }
    const expected = buildInterestEntryDescription(
      entry.accrual_period_year,
      entry.accrual_period_month,
      entry.period_year,
      entry.period_month
    )
    assert(entry.description === expected, `Açıklama hatalı: ${entry.description}`)
  }

  const auditAfter = auditInterestLinks(db, partnerId)
  assert(!auditAfter.suspicious_cluster, 'Temizlik sonrası şüpheli küme olmamalı')
  assert(auditAfter.wrong_link_count === 0, 'Temizlik sonrası yanlış bağlantı olmamalı')

  console.log('OK: Temizlik + yeniden faiz testi geçti')
  console.log(`  Toplam faiz: ${entries.length}`)
  console.log(
    `  Borç başına: Haziran=${byParent.get(juneDebtId)!.length}, Temmuz=${byParent.get(julyDebtId)!.length}, Ağustos=${byParent.get(augustDebtId)!.length}`
  )
}

main()
