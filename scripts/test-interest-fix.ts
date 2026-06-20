import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { buildInterestEntryDescription } from '../src/main/database/interestDescription'
import { applyRangeInterest, listByPartner } from '../src/main/database/repositories/interest'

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
    .run(
      partnerId,
      dueDate,
      `${month}/${year} aidat borcu`,
      amount,
      year,
      month,
      dueDate
    )
  return Number(result.lastInsertRowid)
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

  const applyResult = applyRangeInterest({
    start_date: '2024-07-01',
    end_date: '2024-09-30',
    monthly_rate: 5,
    description: 'Test aralık faizi'
  })

  assert(applyResult.processed_month_count > 0, 'Faiz kaydı oluşturulmadı')

  const entries = listByPartner(partnerId)
  assert(entries.length > 0, 'Faiz listesi boş')

  const byParent = new Map<number, typeof entries>()
  for (const entry of entries) {
    const parentId = entry.related_ledger_entry_id!
    if (!byParent.has(parentId)) byParent.set(parentId, [])
    byParent.get(parentId)!.push(entry)
  }

  assert(byParent.has(juneDebtId), 'Haziran borcuna faiz bağlanmadı')
  assert(byParent.has(julyDebtId), 'Temmuz borcuna faiz bağlanmadı')
  assert(byParent.has(augustDebtId), 'Ağustos borcuna faiz bağlanmadı')

  for (const entry of entries) {
    assert(entry.accrual_period_month != null, `Tahakkuk ayı eksik (id=${entry.id})`)
    assert(entry.period_month != null, `Faiz ayı eksik (id=${entry.id})`)

    const expectedDescription = buildInterestEntryDescription(
      entry.accrual_period_year,
      entry.accrual_period_month,
      entry.period_year,
      entry.period_month
    )
    assert(
      entry.description === expectedDescription,
      `Açıklama hatalı (id=${entry.id}): ${entry.description}`
    )

    if (entry.related_ledger_entry_id === juneDebtId) {
      assert(entry.accrual_period_month === 6, 'Haziran borcu tahakkuk ayı 6 olmalı')
    }
    if (entry.related_ledger_entry_id === julyDebtId) {
      assert(entry.accrual_period_month === 7, 'Temmuz borcu tahakkuk ayı 7 olmalı')
    }
    if (entry.related_ledger_entry_id === augustDebtId) {
      assert(entry.accrual_period_month === 8, 'Ağustos borcu tahakkuk ayı 8 olmalı')
    }
  }

  const allJuneDescriptions = entries.every((entry) =>
    entry.description?.startsWith('Haziran 2024 aidat borcu')
  )
  assert(!allJuneDescriptions, 'Tüm açıklamalar Haziran borcuna ait olmamalı')

  console.log('OK: 3 borçlu faiz testi geçti')
  console.log(`  Toplam faiz kaydı: ${entries.length}`)
  console.log(
    `  Borç başına: Haziran=${byParent.get(juneDebtId)!.length}, Temmuz=${byParent.get(julyDebtId)!.length}, Ağustos=${byParent.get(augustDebtId)!.length}`
  )
}

main()
