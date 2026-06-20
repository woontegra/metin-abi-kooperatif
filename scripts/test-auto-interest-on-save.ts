/**
 * Geçmiş Aidat Borcu kaydı sonrası otomatik faiz testi.
 * Çalıştırma: npm run test:auto-interest
 */
import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { autoApplyHistoricalInterestForEntry, listByPartner } from '../src/main/database/repositories/interest'
import { getPartnerBalance } from '../src/main/database/repositories/ledger'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

function main(): void {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  bindDatabase(db)

  const partnerId = Number(
    db
      .prepare(`INSERT INTO partners (partner_no, full_name, is_active) VALUES ('0001', 'Deneme', 1)`)
      .run().lastInsertRowid
  )

  db.prepare(
    `
    INSERT INTO interest_policies (
      start_date, end_date, is_active, monthly_rate, decision_description, decision_date
    ) VALUES ('2024-01-01', '2026-12-31', 1, 5, 'Test %5', '2024-01-01')
  `
  ).run()

  const debtId = Number(
    db
      .prepare(
        `
        INSERT INTO ledger_entries (
          partner_id, entry_date, entry_type, description, debit, credit,
          period_year, period_month, due_date, source_type, is_interest_eligible
        ) VALUES (
          ?, '2026-06-20', 'Geçmiş Aidat Borcu', 'Eylül 2024 aidat borcu', 4000, 0,
          2024, 9, '2024-09-30', 'manual', 1
        )
      `
      )
      .run(partnerId).lastInsertRowid
  )

  const result = autoApplyHistoricalInterestForEntry(debtId, partnerId, '2026-06-20')

  assert(result.applied, `Faiz otomatik uygulanmalı (${result.message})`)
  assert(result.message.includes('otomatik'), `Mesaj beklenen formatta değil: ${result.message}`)

  const interests = listByPartner(partnerId)
  assert(interests.length > 0, 'Faiz kayıtları oluşmalı')

  for (const interest of interests) {
    assert(
      interest.related_ledger_entry_id === debtId,
      `Faiz yanlış borca bağlı (related=${interest.related_ledger_entry_id}, debt=${debtId})`
    )
    assert(interest.accrual_period_month === 9, 'Tahakkuk dönemi Eylül olmalı')
  }

  const balance = getPartnerBalance(partnerId)
  const totalInterest = interests.reduce((sum, row) => sum + row.debit, 0)
  assert(balance > 4000, 'Bakiye ana borç + faiz olmalı')
  assert(Math.abs(balance - (4000 + totalInterest)) < 0.02, 'Bakiye tutarlı olmalı')

  console.log('OK: Otomatik faiz kaydı testi geçti')
  console.log(`  Mesaj: ${result.message}`)
  console.log(`  Faiz kaydı: ${interests.length}, toplam faiz: ${totalInterest.toFixed(2)} ₺`)
  console.log(`  Ortak bakiyesi: ${balance.toFixed(2)} ₺`)
}

main()
