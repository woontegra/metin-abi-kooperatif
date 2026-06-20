/**
 * Manuel borç silme + bağlı faiz temizliği testi.
 * Çalıştırma: npm run test:delete-manual
 */
import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { createInitialAdmin, login } from '../src/main/database/repositories/auth'
import { autoApplyHistoricalInterestForEntry } from '../src/main/database/repositories/interest'
import {
  deleteManualEntry,
  getManualDebtDeletePermission,
  getPartnerBalance
} from '../src/main/database/repositories/ledger'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

function countActiveInterestForDebt(db: Database.Database, debtId: number): number {
  const row = db
    .prepare(
      `
      SELECT COUNT(*) AS count
      FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(debtId) as { count: number }
  return row.count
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
          ?, '2026-06-20', 'Geçmiş Aidat Borcu', 'Eylül 2024 aidat borcu', 4000, 0,
          2024, 9, '2024-09-30', 'manual', 1
        )
      `
      )
      .run(partnerId).lastInsertRowid
  )

  autoApplyHistoricalInterestForEntry(debtId, partnerId, '2026-06-20')

  const interestCountBefore = countActiveInterestForDebt(db, debtId)
  assert(interestCountBefore > 0, 'Bağlı faiz kayıtları oluşmalı')

  const balanceBefore = getPartnerBalance(partnerId)
  assert(balanceBefore > 4000, 'Bakiye ana borç + faiz olmalı')

  const permission = getManualDebtDeletePermission(debtId)
  assert(permission.can_delete, 'Ödeme bağlı olmayan borç silinebilir olmalı')

  const deleteResult = deleteManualEntry(debtId)
  assert(deleteResult.deleted_entry_id === debtId, 'Silinen kayıt id eşleşmeli')
  assert(
    deleteResult.deleted_interest_count === interestCountBefore,
    'Silinen faiz sayısı bağlı faizlerle eşleşmeli'
  )

  const interestCountAfter = countActiveInterestForDebt(db, debtId)
  assert(interestCountAfter === 0, 'Bağlı faiz kayıtları silinmiş olmalı')

  const debtRow = db
    .prepare(`SELECT COALESCE(is_deleted, 0) AS is_deleted FROM ledger_entries WHERE id = ?`)
    .get(debtId) as { is_deleted: number }
  assert(debtRow.is_deleted === 1, 'Ana borç soft-delete olmalı')

  const balanceAfter = getPartnerBalance(partnerId)
  assert(Math.abs(balanceAfter) < 0.02, 'Silme sonrası bakiye sıfıra yakın olmalı')

  console.log('OK: Manuel borç silme testi geçti')
  console.log(`  Silinen faiz: ${deleteResult.deleted_interest_count}`)
  console.log(`  Bakiye önce: ${balanceBefore.toFixed(2)} ₺, sonra: ${balanceAfter.toFixed(2)} ₺`)
  console.log(`  Mesaj: ${deleteResult.message}`)
}

main()
