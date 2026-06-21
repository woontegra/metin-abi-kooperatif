import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { createInitialAdmin, login } from '../src/main/database/repositories/auth'
import { getDashboardSummary } from '../src/main/database/repositories/dashboard'
import {
  createMemberDue,
  createMemberPayment,
  defaultDueDateForPeriod
} from '../src/main/database/repositories/memberDebtTable'
import { updateSimpleSettings } from '../src/main/database/repositories/settings'

function setupDb(): { partnerId: number } {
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

  updateSimpleSettings({
    cooperative_name: 'Test Kooperatif',
    monthly_interest_rate: 5,
    last_payment_day: 28,
    use_end_of_month_due: true
  })

  db.prepare(
    `INSERT INTO interest_policies (start_date, end_date, is_active, monthly_rate, decision_description, decision_date)
     VALUES ('2020-01-01', '2030-12-31', 1, 5, 'Test', '2020-01-01')`
  ).run()

  const partnerId = Number(
    db
      .prepare(`INSERT INTO partners (partner_no, full_name, is_active) VALUES ('0001', 'Deneme Kullanıcı', 1)`)
      .run().lastInsertRowid
  )

  createMemberDue({
    partner_id: partnerId,
    period_year: 2025,
    period_month: 6,
    amount: 4000,
    due_date: defaultDueDateForPeriod(2025, 6)
  })

  createMemberPayment({
    partner_id: partnerId,
    payment_date: '2025-06-15',
    amount: 30000
  })

  return { partnerId }
}

try {
  setupDb()
  const summary = getDashboardSummary()
  console.log('OK')
  console.log('totalMembers', summary.totalMembers)
  console.log('periodSummaries keys', Object.keys(summary.periodSummaries))
  console.log('this_month', summary.periodSummaries.this_month)
} catch (error) {
  console.error('FAIL', error)
  process.exit(1)
}
