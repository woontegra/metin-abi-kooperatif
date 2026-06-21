/**
 * Üye Borç Tablosu — olay bazlı faiz-öncelikli ödeme mahsup testi
 * npm run test:member-debt-table
 */
import Database from 'better-sqlite3'
import { bindDatabase } from '../src/main/database/index'
import { runMigrations } from '../src/main/database/migrations'
import { createInitialAdmin, login } from '../src/main/database/repositories/auth'
import {
  calculateEventBasedDebtTable,
  createMemberDue,
  createMemberPayment,
  defaultDueDateForPeriod,
  getMemberDebtTable
} from '../src/main/database/repositories/memberDebtTable'
import { updateSimpleSettings } from '../src/main/database/repositories/settings'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

function assertNear(actual: number, expected: number, message: string, tolerance = 0.02): void {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`${message} (beklenen ${expected}, gelen ${actual})`)
  }
}

function setupDb(): { db: Database.Database; partnerId: number } {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  runMigrations(db)
  bindDatabase(db)

  createInitialAdmin({
    username: 'admin',
    full_name: 'Test Admin',
    password: 'test123',
    password_confirm: 'test123',
    security_question: 'Doğduğunuz şehir nedir?',
    security_answer: 'istanbul'
  })
  login('admin', 'test123')

  updateSimpleSettings({
    cooperative_name: 'Test Kooperatif',
    monthly_interest_rate: 5,
    last_payment_day: 28,
    use_end_of_month_due: true
  })

  db.prepare(
    `
    INSERT INTO interest_policies (
      start_date, end_date, is_active, monthly_rate, decision_description, decision_date
    ) VALUES ('2020-01-01', '2030-12-31', 1, 5, 'Test %5', '2020-01-01')
  `
  ).run()

  const partnerId = Number(
    db
      .prepare(`INSERT INTO partners (partner_no, full_name, is_active) VALUES ('0001', 'Deneme Kullanıcı', 1)`)
      .run().lastInsertRowid
  )

  return { db, partnerId }
}

function createReferenceAidats(partnerId: number): void {
  const specs: Array<{ y: number; m: number; amount: number }> = []
  for (let month = 6; month <= 12; month++) specs.push({ y: 2024, m: month, amount: 4000 })
  for (let month = 1; month <= 6; month++) specs.push({ y: 2025, m: month, amount: 4000 })
  for (let month = 7; month <= 12; month++) specs.push({ y: 2025, m: month, amount: 3850 })
  for (let month = 1; month <= 6; month++) specs.push({ y: 2026, m: month, amount: 3850 })

  for (const spec of specs) {
    createMemberDue({
      partner_id: partnerId,
      period_year: spec.y,
      period_month: spec.m,
      amount: spec.amount,
      due_date: defaultDueDateForPeriod(spec.y, spec.m)
    })
  }
}

function testSimpleScenario(partnerId: number): void {
  const reportDate = '2026-06-20'
  const rate = 5

  for (let month = 6; month <= 12; month++) {
    createMemberDue({
      partner_id: partnerId,
      period_year: 2024,
      period_month: month,
      amount: 4000,
      due_date: defaultDueDateForPeriod(2024, month)
    })
  }

  createMemberPayment({ partner_id: partnerId, payment_date: '2025-08-15', amount: 15000 })

  const report = getMemberDebtTable(partnerId, reportDate)
  const result = calculateEventBasedDebtTable(partnerId, reportDate, rate)

  assert(report.totals.total_paid === 15000, 'TOPLAM ödenen 15000 olmalı')

  const totalInterestPaid = result.debts.reduce((s, d) => s + d.interest_paid, 0)
  const totalPrincipalPaid = result.debts.reduce((s, d) => s + d.principal_paid, 0)
  assert(totalInterestPaid > 0, 'Ödeme önce faize uygulanmalı')
  assertNear(totalInterestPaid + totalPrincipalPaid, 15000, 'Ödeme dağılım toplamı')
  assert(totalPrincipalPaid === 0 || totalInterestPaid >= totalPrincipalPaid, 'Faiz önceliği')

  const sep = result.debts.find((d) => d.period_year === 2024 && d.period_month === 9)!
  assert(sep.remaining_principal === 4000, 'Eylül anaparası faizler bitmeden kapanmamalı')
  assert(sep.interest_paid > 0, 'Eylül faiz tahsilatı olmalı')
}

function testReferenceScenario(partnerId: number): void {
  const reportDate = '2026-06-20'
  const rate = 5

  createReferenceAidats(partnerId)

  createMemberPayment({ partner_id: partnerId, payment_date: '2025-08-15', amount: 15000 })
  createMemberPayment({ partner_id: partnerId, payment_date: '2026-02-15', amount: 18000 })
  createMemberPayment({ partner_id: partnerId, payment_date: '2026-06-20', amount: 30000 })

  const result = calculateEventBasedDebtTable(partnerId, reportDate, rate)
  const report = getMemberDebtTable(partnerId, reportDate)

  assert(result.milestones.length === 3, '3 ödeme kilometre taşı olmalı')

  assert(result.milestones[0].interest_total === 18200, '1. ödeme öncesi faiz 18200')
  assert(result.milestones[0].remaining_interest === 3200, '1. ödeme sonrası kalan faiz 3200')
  assert(result.milestones[0].remaining_principal === 59700, '1. ödeme sonrası ana para 59700')

  assertNear(result.milestones[1].remaining_interest, 4662.5, '2. ödeme sonrası kalan faiz')
  assert(result.milestones[1].remaining_principal === 82800, '2. ödeme sonrası ana para 82800')

  assertNear(result.milestones[2].remaining_interest, 0, '3. ödeme sonrası kalan faiz 0')
  assertNear(result.milestones[2].remaining_principal, 90407.5, '3. ödeme sonrası kalan ana para')

  assert(report.totals.total_paid === 63000, 'Toplam ödenen 63000')
  assertNear(report.totals.remaining_principal, 90407.5, 'Kalan aidat toplamı')
  assertNear(report.totals.total_delay_interest, 0, 'Gecikme faizi toplamı')
  assertNear(report.totals.grand_total, 90407.5, 'Genel toplam borç')

  const june = result.debts.find((d) => d.period_year === 2024 && d.period_month === 6)!
  const july = result.debts.find((d) => d.period_year === 2024 && d.period_month === 7)!
  assert(june.remaining_principal === 0, 'Haziran 2024 kapanmış olmalı')
  assertNear(july.remaining_principal, 207.5, 'Temmuz 2024 kalan ana para')
}

function main(): void {
  const { partnerId: refPartner } = setupDb()
  testReferenceScenario(refPartner)
  console.log('OK: Referans olay bazlı mahsup testi')
}

main()
