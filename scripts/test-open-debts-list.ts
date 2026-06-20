/**
 * Cari Defter listOpenDebts — faizli borç sonrası liste testi.
 * Çalıştırma: npm run test:open-debts-list
 */
import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { createInitialAdmin, login } from '../src/main/database/repositories/auth'
import { autoApplyHistoricalInterestForEntry } from '../src/main/database/repositories/interest'
import { getInterestGroupDetail } from '../src/main/database/repositories/ledger'
import { listOpenDebts } from '../src/main/database/repositories/payments'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

function main(): void {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  bindDatabase(db)

  createInitialAdmin({
    username: 'admin',
    full_name: 'Test Admin',
    password: 'test123',
    password_confirm: 'test123'
  })
  login('admin', 'test123')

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
          ?, '2026-06-20', 'Geçmiş Aidat Borcu', 'Haziran 2024 aidat borcu', 4000, 0,
          2024, 6, '2024-06-30', 'manual', 1
        )
      `
      )
      .run(partnerId).lastInsertRowid
  )

  autoApplyHistoricalInterestForEntry(debtId, partnerId, '2026-06-20')

  const rows = listOpenDebts({ include_closed: true })
  assert(rows.length > 0, 'listOpenDebts boş dönmemeli')
  const row = rows.find((r) => r.debt_ledger_entry_id === debtId)
  assert(!!row, 'Yeni borç listede görünmeli')
  assert(row!.principal_amount === 4000, 'Ana borç tutarı doğru olmalı')
  assert(row!.interest_amount > 0, 'İşlemiş faiz tutarı listede olmalı')

  const detail = getInterestGroupDetail(debtId)
  assert(detail.interest_entries.length > 0, 'Faiz detayı yüklenmeli')
  assert(detail.total_interest > 0, 'Toplam faiz hesaplanmalı')

  console.log('OK: listOpenDebts + faiz detay testi geçti')
  console.log(`  Liste satırı: ${rows.length}, ana borç: ${row!.principal_amount} ₺, faiz: ${row!.interest_amount} ₺`)
  console.log(`  Faiz detay kaydı: ${detail.interest_entries.length}`)
}

main()
