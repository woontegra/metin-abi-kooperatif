import { getDatabase } from '../index'
import { LEDGER_ACTIVE } from '../ledgerSql'
import { requireSession, requireWriteAccess } from './auth'
import { createManualEntry, deleteManualEntry, getManualDebtDeletePermission, updateManualEntry } from './ledger'
import { createPayment, createBarePayment } from './payments'
import {
  applyExtraDebtPayment,
  listMemberExtraDebts,
  reverseExtraDebtPayment,
  summarizeExtraDebts
} from './memberExtraDebts'
import { createCashEntryFromMemberPayment, softDeleteCashEntryByPayment } from './cashEntries'
import { getSettings } from './settings'
import { getActivePolicy } from './interest'
import type {
  ManualLedgerCreateResult,
  ManualLedgerDeleteResult,
  MemberDebtTableReport,
  MemberDebtTableRow,
  MemberDebtTableTotals,
  MemberDuePayload,
  MemberDueUpdatePayload,
  MemberExtraDebtRow,
  MemberPaymentHistoryItem,
  MemberPaymentPayload,
  MemberPaymentScope,
  PaymentCreateResult
} from '../../../shared/types'

const EPSILON = 0.005
const MONTH_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function periodLabel(month: number, year: number): string {
  return `${MONTH_SHORT[month - 1] ?? month}.${String(year).slice(-2)}`
}

function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

function periodCode(year: number, month: number): number {
  return year * 100 + month
}

function comparePeriod(yearA: number, monthA: number, yearB: number, monthB: number): number {
  return periodCode(yearA, monthA) - periodCode(yearB, monthB)
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

function endOfMonth(year: number, month: number): string {
  const lastDay = new Date(year, month, 0).getDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

function formatDateTr(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('tr-TR')
}

function periodFromDate(dateStr: string): { year: number; month: number } {
  const [yearStr, monthStr] = dateStr.split('-')
  return { year: Number(yearStr), month: Number(monthStr) }
}

function monthBefore(year: number, month: number): { year: number; month: number } {
  let by = year
  let bm = month - 1
  if (bm < 1) {
    bm = 12
    by -= 1
  }
  return { year: by, month: bm }
}

function* iterateMonths(
  startYear: number,
  startMonth: number,
  endYear: number,
  endMonth: number
): Generator<{ year: number; month: number }> {
  let year = startYear
  let month = startMonth
  while (year < endYear || (year === endYear && month <= endMonth)) {
    yield { year, month }
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }
}

function cutoffDateBeforeInterestMonth(year: number, month: number): string {
  const d = new Date(year, month - 1, 0)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function firstInterestPeriod(dueDate: string): { year: number; month: number } {
  const [yearStr, monthStr] = dueDate.split('-')
  let year = Number(yearStr)
  let month = Number(monthStr) + 1
  if (month > 12) {
    month = 1
    year += 1
  }
  return { year, month }
}

export function getSimpleMonthlyInterestRate(asOfDate: string): number {
  const policy = getActivePolicy(asOfDate)
  if (policy && policy.is_active === 1 && policy.monthly_rate > 0) {
    return policy.monthly_rate
  }
  const settings = getSettings()
  const fromSettings = Number(settings.monthly_interest_rate)
  if (Number.isFinite(fromSettings) && fromSettings > 0) {
    return fromSettings
  }
  return 5
}

interface RawPaymentRow {
  id: number
  payment_date: string
  amount: number
}

interface RawDueRow {
  id: number
  period_year: number | null
  period_month: number | null
  due_date: string | null
  debit: number
  entry_date: string
}

interface PrincipalPaymentRecord {
  payment_date: string
  amount: number
}

export interface SimulatedDebtState {
  ledger_entry_id: number
  period_year: number
  period_month: number
  monthly_due: number
  due_date: string
  remaining_principal: number
  outstanding_interest: number
  interest_paid: number
  principal_paid: number
  principal_payments: PrincipalPaymentRecord[]
}

export interface EventBasedDebtMilestone {
  event_date: string
  payment_amount: number | null
  principal_total: number
  interest_total: number
  remaining_interest: number
  remaining_principal: number
}

export interface EventBasedDebtResult {
  debts: SimulatedDebtState[]
  milestones: EventBasedDebtMilestone[]
}

interface AccrualCursor {
  year: number
  month: number
  initialized: boolean
}

interface PaymentPeriod {
  year: number
  month: number
}

function loadPartnerPayments(partnerId: number): RawPaymentRow[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT id, payment_date, amount
      FROM payments
      WHERE partner_id = ?
        AND COALESCE(is_cancelled, 0) = 0
      ORDER BY payment_date, id
    `
    )
    .all(partnerId) as RawPaymentRow[]
}

function loadMemberDues(partnerId: number): RawDueRow[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT le.id, le.period_year, le.period_month, le.due_date, le.debit, le.entry_date
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND le.entry_type IN ('Geçmiş Aidat Borcu', 'Aidat Borcu')
        AND le.debit > 0
        AND le.source_type = 'manual'
        AND ${LEDGER_ACTIVE}
      ORDER BY le.period_year, le.period_month, le.entry_date, le.id
    `
    )
    .all(partnerId) as RawDueRow[]
}

function createInitialDebtStates(dues: RawDueRow[]): SimulatedDebtState[] {
  return dues.map((due) => {
    const periodYear = due.period_year ?? Number(due.entry_date.split('-')[0])
    const periodMonth = due.period_month ?? Number(due.entry_date.split('-')[1])
    const dueDate = due.due_date ?? endOfMonth(periodYear, periodMonth)
    return {
      ledger_entry_id: due.id,
      period_year: periodYear,
      period_month: periodMonth,
      monthly_due: roundMoney(due.debit),
      due_date: dueDate,
      remaining_principal: roundMoney(due.debit),
      outstanding_interest: 0,
      interest_paid: 0,
      principal_paid: 0,
      principal_payments: []
    }
  })
}

function initializeAccrualCursor(debts: SimulatedDebtState[]): AccrualCursor {
  let earliest: { year: number; month: number } | null = null
  for (const debt of debts) {
    const first = firstInterestPeriod(debt.due_date)
    if (!earliest || periodCode(first.year, first.month) < periodCode(earliest.year, earliest.month)) {
      earliest = first
    }
  }
  if (!earliest) {
    return { year: 0, month: 0, initialized: false }
  }
  const before = monthBefore(earliest.year, earliest.month)
  return { year: before.year, month: before.month, initialized: true }
}

function totalRemainingThroughPeriod(debts: SimulatedDebtState[], year: number, month: number): number {
  return roundMoney(
    debts
      .filter((d) => comparePeriod(d.period_year, d.period_month, year, month) <= 0)
      .reduce((sum, d) => sum + d.remaining_principal, 0)
  )
}

function isMonthBeforePayment(
  interestYear: number,
  interestMonth: number,
  nextPayment: PaymentPeriod
): boolean {
  const before = monthBefore(nextPayment.year, nextPayment.month)
  return interestYear === before.year && interestMonth === before.month
}

function monthsBetweenPeriods(from: PaymentPeriod, to: PaymentPeriod): number {
  return (to.year - from.year) * 12 + (to.month - from.month)
}

function computePoolBaseForMonth(
  debts: SimulatedDebtState[],
  interestYear: number,
  interestMonth: number
): number {
  const prev = monthBefore(interestYear, interestMonth)
  return totalRemainingThroughPeriod(debts, prev.year, prev.month)
}

function computeMonthlyInterest(
  debts: SimulatedDebtState[],
  interestYear: number,
  interestMonth: number,
  interestRate: number,
  lastPayment: PaymentPeriod | null,
  nextPayment: PaymentPeriod | null,
  nextPaymentDay: number
): number {
  const pool = computePoolBaseForMonth(debts, interestYear, interestMonth)
  let interest = roundMoney((pool * interestRate) / 100)

  if (lastPayment && nextPayment && isMonthBeforePayment(interestYear, interestMonth, nextPayment)) {
    const gap = monthsBetweenPeriods(lastPayment, nextPayment)
    if (gap >= 6) {
      const prev = monthBefore(interestYear, interestMonth)
      const prev2 = monthBefore(prev.year, prev.month)
      const pool2 = totalRemainingThroughPeriod(debts, prev2.year, prev2.month)
      const delta = roundMoney(pool - pool2)
      const reduction = Math.floor((delta * interestRate * (31 - (nextPaymentDay - 13))) / 3100)
      interest = roundMoney(Math.max(0, interest - reduction))
    }
  }

  return interest
}

function accrueInterestFromPool(poolBase: number, interestRate: number): number {
  if (poolBase <= EPSILON) return 0
  return roundMoney((poolBase * interestRate) / 100)
}

function roundBonusInterest(rawBonus: number): number {
  return Math.ceil(rawBonus / 2.5) * 2.5
}

function allocateAmountProportionally(
  debts: SimulatedDebtState[],
  totalAmount: number,
  weight: (debt: SimulatedDebtState) => number,
  apply: (debt: SimulatedDebtState, amount: number) => void
): void {
  const active = debts.filter((d) => weight(d) > EPSILON)
  const totalWeight = roundMoney(active.reduce((sum, d) => sum + weight(d), 0))
  if (totalWeight <= EPSILON || totalAmount <= EPSILON) return

  let allocated = 0
  for (let i = 0; i < active.length; i += 1) {
    const debt = active[i]
    const share =
      i === active.length - 1
        ? roundMoney(totalAmount - allocated)
        : roundMoney(totalAmount * (weight(debt) / totalWeight))
    apply(debt, share)
    allocated = roundMoney(allocated + share)
  }
}

function syncOutstandingInterestToDebts(debts: SimulatedDebtState[], aggregateInterest: number): void {
  for (const debt of debts) {
    debt.outstanding_interest = 0
  }
  if (aggregateInterest <= EPSILON) return

  allocateAmountProportionally(
    debts,
    aggregateInterest,
    (debt) => debt.remaining_principal,
    (debt, share) => {
      debt.outstanding_interest = roundMoney(debt.outstanding_interest + share)
    }
  )
}

function accruePartialMonthBonus(
  debts: SimulatedDebtState[],
  throughYear: number,
  throughMonth: number,
  paymentYear: number,
  paymentMonth: number,
  paymentDay: number,
  interestRate: number,
  lastPayment: PaymentPeriod | null,
  aggregateInterest: number
): number {
  if (!lastPayment || paymentDay <= 16) return aggregateInterest
  const daysInMonth = new Date(paymentYear, paymentMonth, 0).getDate()
  const bonusFactor = (paymentDay / daysInMonth) * 0.19
  const pool = totalRemainingThroughPeriod(debts, throughYear, throughMonth)
  const rawBonus = accrueInterestFromPool(roundMoney(pool * bonusFactor), interestRate)
  return roundMoney(aggregateInterest + roundBonusInterest(rawBonus))
}

function accrueInterestThroughMonth(
  debts: SimulatedDebtState[],
  cursor: AccrualCursor,
  endYear: number,
  endMonth: number,
  interestRate: number,
  lastPayment: PaymentPeriod | null,
  nextPayment: PaymentPeriod | null,
  nextPaymentDay: number,
  aggregateInterest: number
): number {
  if (!cursor.initialized) return aggregateInterest

  let startYear = cursor.year
  let startMonth = cursor.month + 1
  if (startMonth > 12) {
    startMonth = 1
    startYear += 1
  }

  if (periodCode(startYear, startMonth) > periodCode(endYear, endMonth)) {
    return aggregateInterest
  }

  let accrued = aggregateInterest
  for (const period of iterateMonths(startYear, startMonth, endYear, endMonth)) {
    accrued = roundMoney(
      accrued +
        computeMonthlyInterest(
          debts,
          period.year,
          period.month,
          interestRate,
          lastPayment,
          nextPayment,
          nextPaymentDay
        )
    )
  }

  if (nextPayment) {
    accrued = accruePartialMonthBonus(
      debts,
      endYear,
      endMonth,
      nextPayment.year,
      nextPayment.month,
      nextPaymentDay,
      interestRate,
      lastPayment,
      accrued
    )
  }

  cursor.year = endYear
  cursor.month = endMonth
  return accrued
}

function principalTotalThroughMonth(debts: SimulatedDebtState[], year: number, month: number): number {
  return totalRemainingThroughPeriod(debts, year, month)
}

function applyPaymentInterestFirst(
  debts: SimulatedDebtState[],
  amount: number,
  paymentDate: string,
  aggregateInterest: number
): number {
  let remaining = roundMoney(amount)
  let outstandingInterest = aggregateInterest

  const interestPay = roundMoney(Math.min(remaining, outstandingInterest))
  if (interestPay > EPSILON) {
    allocateAmountProportionally(
      debts,
      interestPay,
      (debt) => debt.remaining_principal,
      (debt, share) => {
        debt.interest_paid = roundMoney(debt.interest_paid + share)
      }
    )
    outstandingInterest = roundMoney(outstandingInterest - interestPay)
    remaining = roundMoney(remaining - interestPay)
  }

  for (const debt of debts) {
    if (remaining <= EPSILON) break
    if (debt.remaining_principal <= EPSILON) continue
    const pay = roundMoney(Math.min(remaining, debt.remaining_principal))
    debt.remaining_principal = roundMoney(debt.remaining_principal - pay)
    debt.principal_paid = roundMoney(debt.principal_paid + pay)
    debt.principal_payments.push({ payment_date: paymentDate, amount: pay })
    remaining = roundMoney(remaining - pay)
  }

  return outstandingInterest
}

function buildMilestone(
  eventDate: string,
  paymentAmount: number | null,
  debts: SimulatedDebtState[],
  aggregateInterest: number
): EventBasedDebtMilestone {
  const { year, month } = periodFromDate(eventDate)
  return {
    event_date: eventDate,
    payment_amount: paymentAmount,
    principal_total: principalTotalThroughMonth(debts, year, month),
    interest_total: aggregateInterest,
    remaining_interest: aggregateInterest,
    remaining_principal: principalTotalThroughMonth(debts, year, month)
  }
}

/** Olay bazlı faiz-öncelikli borç tablosu (payment_allocations kullanılmaz). */
export function calculateEventBasedDebtTable(
  partnerId: number,
  reportDate: string,
  interestRate?: number
): EventBasedDebtResult {
  const rate = interestRate ?? getSimpleMonthlyInterestRate(reportDate)
  const dues = loadMemberDues(partnerId)
  const payments = loadPartnerPayments(partnerId)
  const debts = createInitialDebtStates(dues)
  const cursor = initializeAccrualCursor(debts)
  const milestones: EventBasedDebtMilestone[] = []

  if (debts.length === 0) {
    throw new Error('Simülasyon borcu bulunamadı: aidat kaydı yok')
  }
  if (!cursor.initialized) {
    throw new Error('Faiz hesaplama başlangıcı oluşturulamadı')
  }

  let lastPayment: PaymentPeriod | null = null
  let aggregateInterest = 0

  for (let i = 0; i < payments.length; i += 1) {
    const payment = payments[i]
    const { year, month } = periodFromDate(payment.payment_date)
    const paymentDay = Number(payment.payment_date.split('-')[2])
    const accrueThrough = monthBefore(year, month)
    const nextPayment: PaymentPeriod = { year, month }

    aggregateInterest = accrueInterestThroughMonth(
      debts,
      cursor,
      accrueThrough.year,
      accrueThrough.month,
      rate,
      lastPayment,
      nextPayment,
      paymentDay,
      aggregateInterest
    )

    const beforePay = buildMilestone(payment.payment_date, payment.amount, debts, aggregateInterest)
    aggregateInterest = applyPaymentInterestFirst(debts, payment.amount, payment.payment_date, aggregateInterest)
    milestones.push({
      ...beforePay,
      remaining_interest: aggregateInterest,
      remaining_principal: principalTotalThroughMonth(debts, year, month)
    })
    lastPayment = nextPayment
  }

  const reportPeriod = periodFromDate(reportDate)
  const accrueThrough = monthBefore(reportPeriod.year, reportPeriod.month)
  aggregateInterest = accrueInterestThroughMonth(
    debts,
    cursor,
    accrueThrough.year,
    accrueThrough.month,
    rate,
    lastPayment,
    null,
    1,
    aggregateInterest
  )

  syncOutstandingInterestToDebts(debts, aggregateInterest)

  return { debts, milestones }
}

/** @deprecated calculateEventBasedDebtTable kullanın */
export function calculateDebtTableWithInterestFirstPayments(
  partnerId: number,
  reportDate: string,
  interestRate?: number
): SimulatedDebtState[] {
  return calculateEventBasedDebtTable(partnerId, reportDate, interestRate).debts
}

interface PaymentMonthBucket {
  year: number
  month: number
  dates: string[]
  total: number
}

function groupPaymentsByCalendarMonth(payments: RawPaymentRow[]): Map<string, PaymentMonthBucket> {
  const map = new Map<string, PaymentMonthBucket>()

  for (const payment of payments) {
    const [yearStr, monthStr] = payment.payment_date.split('-')
    const year = Number(yearStr)
    const month = Number(monthStr)
    if (!year || !month) continue

    const key = periodKey(year, month)
    const bucket = map.get(key) ?? { year, month, dates: [], total: 0 }
    bucket.dates.push(payment.payment_date)
    bucket.total = roundMoney(bucket.total + payment.amount)
    map.set(key, bucket)
  }

  return map
}

function countDelayMonths(dueDate: string, asOfDate: string): number {
  const [dy, dm] = dueDate.split('-').map(Number)
  const [ay, am] = asOfDate.split('-').map(Number)
  if (!dy || !dm || !ay || !am) return 0
  if (asOfDate <= dueDate) return 0

  let year = dm === 12 ? dy + 1 : dy
  let month = dm === 12 ? 1 : dm + 1

  let count = 0
  while (year < ay || (year === ay && month <= am)) {
    count += 1
    month += 1
    if (month > 12) {
      month = 1
      year += 1
    }
  }

  return count
}

function buildDebtRowFromSimulation(
  debt: SimulatedDebtState,
  due: RawDueRow,
  interestRate: number,
  reportDate: string
): MemberDebtTableRow {
  const remainingDue = debt.remaining_principal
  const delayMonthCount =
    remainingDue > EPSILON ? countDelayMonths(debt.due_date, reportDate) : 0
  const monthlyInterest =
    remainingDue > EPSILON ? roundMoney((remainingDue * interestRate) / 100) : 0
  const delayInterest = remainingDue > EPSILON ? roundMoney(debt.outstanding_interest) : 0
  const runningDebt = roundMoney(remainingDue + delayInterest)
  const permission = getManualDebtDeletePermission(due.id)

  return {
    ledger_entry_id: debt.ledger_entry_id,
    period_label: periodLabel(debt.period_month, debt.period_year),
    period_month: debt.period_month,
    period_year: debt.period_year,
    monthly_due: debt.monthly_due,
    interest_rate: interestRate,
    due_date: debt.due_date,
    payment_date: null,
    paid_amount: 0,
    remaining_due: remainingDue,
    running_debt: runningDebt,
    monthly_interest: monthlyInterest,
    delay_month_count: delayMonthCount,
    delay_interest: delayInterest,
    can_edit: permission.can_edit,
    can_delete: permission.can_delete,
    is_payment_only: false
  }
}

function buildPaymentOnlyRow(
  bucket: PaymentMonthBucket,
  interestRate: number
): MemberDebtTableRow {
  const paymentDateLabel = bucket.dates.map(formatDateTr).join(', ')
  return {
    ledger_entry_id: -(bucket.year * 100 + bucket.month),
    period_label: periodLabel(bucket.month, bucket.year),
    period_month: bucket.month,
    period_year: bucket.year,
    monthly_due: 0,
    interest_rate: interestRate,
    due_date: endOfMonth(bucket.year, bucket.month),
    payment_date: paymentDateLabel,
    paid_amount: bucket.total,
    remaining_due: 0,
    running_debt: 0,
    monthly_interest: 0,
    delay_month_count: 0,
    delay_interest: 0,
    can_edit: false,
    can_delete: false,
    is_payment_only: true
  }
}

function applyPaymentDisplay(
  rows: MemberDebtTableRow[],
  paymentBuckets: Map<string, PaymentMonthBucket>,
  interestRate: number
): MemberDebtTableRow[] {
  const rowByPeriod = new Map<string, MemberDebtTableRow>()
  for (const row of rows) {
    rowByPeriod.set(periodKey(row.period_year, row.period_month), row)
  }

  for (const [, bucket] of paymentBuckets) {
    const key = periodKey(bucket.year, bucket.month)
    const existing = rowByPeriod.get(key)
    const paymentDateLabel = bucket.dates.map(formatDateTr).join(', ')

    if (existing) {
      existing.payment_date = paymentDateLabel
      existing.paid_amount = bucket.total
    } else {
      const paymentRow = buildPaymentOnlyRow(bucket, interestRate)
      rows.push(paymentRow)
      rowByPeriod.set(key, paymentRow)
    }
  }

  return rows.sort((a, b) => {
    if (a.period_year !== b.period_year) return a.period_year - b.period_year
    return a.period_month - b.period_month
  })
}

function buildTotals(
  rows: MemberDebtTableRow[],
  paymentHistory: MemberPaymentHistoryItem[]
): MemberDebtTableTotals {
  const debtRows = rows.filter((row) => !row.is_payment_only)
  const total_due = roundMoney(debtRows.reduce((sum, row) => sum + row.monthly_due, 0))
  const total_paid = roundMoney(paymentHistory.reduce((sum, item) => sum + item.amount, 0))
  const remaining_principal = roundMoney(debtRows.reduce((sum, row) => sum + row.remaining_due, 0))
  const total_delay_interest = roundMoney(
    debtRows.reduce((sum, row) => sum + row.delay_interest, 0)
  )
  const grand_total = roundMoney(remaining_principal + total_delay_interest)

  return {
    total_due,
    total_paid,
    remaining_principal,
    total_delay_interest,
    grand_total,
    extra_debts_total: 0,
    general_grand_total: grand_total
  }
}

function enrichTotalsWithExtraDebts(
  totals: MemberDebtTableTotals,
  extraDebts: MemberExtraDebtRow[]
): MemberDebtTableTotals {
  const extraSummary = summarizeExtraDebts(extraDebts)
  return {
    ...totals,
    extra_debts_total: extraSummary.remaining_total,
    general_grand_total: roundMoney(totals.grand_total + extraSummary.remaining_total)
  }
}

export function getMemberDebtTable(partnerId: number, asOfDate?: string): MemberDebtTableReport {
  const db = getDatabase()
  const partner = db
    .prepare('SELECT id, partner_no, full_name FROM partners WHERE id = ? AND COALESCE(is_deleted, 0) = 0')
    .get(partnerId) as { id: number; partner_no: string; full_name: string } | undefined

  if (!partner) throw new Error('Üye bulunamadı')

  const reportDate = asOfDate ?? todayISO()
  const interestRate = getSimpleMonthlyInterestRate(reportDate)
  const payments = loadPartnerPayments(partnerId)
  const paymentHistory: MemberPaymentHistoryItem[] = payments.map((p) => ({
    payment_id: p.id,
    payment_date: p.payment_date,
    amount: roundMoney(p.amount)
  }))
  const paymentBuckets = groupPaymentsByCalendarMonth(payments)
  const extraDebts = listMemberExtraDebts(partnerId, reportDate, interestRate)

  const dues = loadMemberDues(partnerId)
  if (dues.length === 0) {
    const totals = enrichTotalsWithExtraDebts(buildTotals([], paymentHistory), extraDebts)
    return {
      partner_id: partner.id,
      partner_no: partner.partner_no,
      full_name: partner.full_name,
      interest_rate: interestRate,
      as_of_date: reportDate,
      rows: [],
      totals,
      extra_debts: extraDebts,
      payment_history: paymentHistory
    }
  }

  const { debts: simulatedDebts } = calculateEventBasedDebtTable(partnerId, reportDate, interestRate)
  const debtById = new Map(simulatedDebts.map((d) => [d.ledger_entry_id, d]))

  let rows = dues.map((due) => {
    const simulated = debtById.get(due.id)
    if (!simulated) {
      throw new Error(`Simülasyon borcu bulunamadı: ${due.id}`)
    }
    return buildDebtRowFromSimulation(simulated, due, interestRate, reportDate)
  })

  rows = applyPaymentDisplay(rows, paymentBuckets, interestRate)

  const totals = enrichTotalsWithExtraDebts(buildTotals(rows, paymentHistory), extraDebts)

  return {
    partner_id: partner.id,
    partner_no: partner.partner_no,
    full_name: partner.full_name,
    interest_rate: interestRate,
    as_of_date: reportDate,
    rows,
    totals,
    extra_debts: extraDebts,
    payment_history: paymentHistory
  }
}

export function createMemberDue(payload: MemberDuePayload): ManualLedgerCreateResult {
  const entryDate = todayISO()
  return createManualEntry({
    partner_id: payload.partner_id,
    entry_date: entryDate,
    entry_type: 'Geçmiş Aidat Borcu',
    period_year: payload.period_year,
    period_month: payload.period_month,
    due_date: payload.due_date,
    debit: payload.amount,
    credit: 0,
    description: payload.description?.trim() || null
  })
}

export function updateMemberDue(
  entryId: number,
  partnerId: number,
  payload: MemberDueUpdatePayload
): void {
  updateManualEntry(entryId, {
    partner_id: partnerId,
    entry_date: todayISO(),
    entry_type: 'Geçmiş Aidat Borcu',
    period_year: payload.period_year,
    period_month: payload.period_month,
    due_date: payload.due_date,
    debit: payload.amount,
    credit: 0,
    description: payload.description?.trim() || null
  })
}

export function deleteMemberDue(entryId: number): ManualLedgerDeleteResult {
  return deleteManualEntry(entryId)
}

export function createMemberPayment(payload: MemberPaymentPayload): PaymentCreateResult {
  requireWriteAccess()

  const scope: MemberPaymentScope = payload.payment_scope ?? 'GENERAL'
  const partner = getDatabase()
    .prepare('SELECT id, partner_no, full_name FROM partners WHERE id = ?')
    .get(payload.partner_id) as
    | { id: number; partner_no: string; full_name: string }
    | undefined

  if (!partner) throw new Error('Üye bulunamadı')

  let result: PaymentCreateResult

  if (scope === 'EXTRA_ONLY') {
    result = createBarePayment({
      partner_id: payload.partner_id,
      payment_date: payload.payment_date,
      amount: payload.amount,
      payment_method: 'Nakit',
      receipt_no: null,
      description: null
    })
    applyExtraDebtPayment(payload.partner_id, result.payment_id, payload.amount)
  } else {
    result = createPayment({
      partner_id: payload.partner_id,
      payment_date: payload.payment_date,
      amount: payload.amount,
      payment_method: 'Nakit',
      receipt_no: null,
      description: null
    })

    if (scope === 'GENERAL' && result.unallocated_amount > EPSILON) {
      applyExtraDebtPayment(payload.partner_id, result.payment_id, result.unallocated_amount)
    }
  }

  createCashEntryFromMemberPayment({
    payment_id: result.payment_id,
    payment_date: payload.payment_date,
    amount: payload.amount,
    partner_no: partner.partner_no,
    partner_name: partner.full_name
  })

  return result
}

export function updateMemberPayment(
  paymentId: number,
  partnerId: number,
  payload: { payment_date: string; amount: number }
): void {
  requireSession()

  if (payload.amount <= 0) {
    throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır')
  }

  const db = getDatabase()
  const payment = db
    .prepare(
      `
      SELECT id
      FROM payments
      WHERE id = ?
        AND partner_id = ?
        AND COALESCE(is_cancelled, 0) = 0
    `
    )
    .get(paymentId, partnerId) as { id: number } | undefined

  if (!payment) {
    throw new Error('Ödeme kaydı bulunamadı')
  }

  const description = 'Nakit ile tahsilat'

  db.transaction(() => {
    db.prepare(
      `
      UPDATE payments
      SET payment_date = @payment_date,
          amount = @amount
      WHERE id = @id
    `
    ).run({
      id: paymentId,
      payment_date: payload.payment_date,
      amount: payload.amount
    })

    db.prepare(
      `
      UPDATE ledger_entries
      SET entry_date = @entry_date,
          credit = @credit,
          description = @description
      WHERE source_type = 'payment'
        AND source_id = @source_id
        AND COALESCE(is_deleted, 0) = 0
    `
    ).run({
      entry_date: payload.payment_date,
      credit: payload.amount,
      description,
      source_id: paymentId
    })

    db.prepare('DELETE FROM payment_allocations WHERE payment_id = ?').run(paymentId)
  })()
}

export function deleteMemberPayment(
  paymentId: number,
  partnerId: number
): { message: string } {
  requireSession()

  const db = getDatabase()
  const payment = db
    .prepare(
      `
      SELECT id
      FROM payments
      WHERE id = ?
        AND partner_id = ?
        AND COALESCE(is_cancelled, 0) = 0
    `
    )
    .get(paymentId, partnerId) as { id: number } | undefined

  if (!payment) {
    throw new Error('Ödeme kaydı bulunamadı')
  }

  db.transaction(() => {
    db.prepare('UPDATE payments SET is_cancelled = 1 WHERE id = ?').run(paymentId)

    db.prepare(
      `
      UPDATE ledger_entries
      SET is_deleted = 1,
          deleted_at = datetime('now', 'localtime'),
          deleted_reason = @reason
      WHERE source_type = 'payment'
        AND source_id = @source_id
        AND COALESCE(is_deleted, 0) = 0
    `
    ).run({
      source_id: paymentId,
      reason: 'Ödeme silindi'
    })

    db.prepare('DELETE FROM payment_allocations WHERE payment_id = ?').run(paymentId)
    reverseExtraDebtPayment(paymentId)
    softDeleteCashEntryByPayment(paymentId)
  })()

  return { message: 'Ödeme kaydı silindi.' }
}

export function defaultDueDateForPeriod(year: number, month: number): string {
  const settings = getSettings()
  const useEndOfMonth = settings.use_end_of_month_due !== '0'
  if (useEndOfMonth) {
    return endOfMonth(year, month)
  }
  const day = Math.min(Math.max(Number(settings.last_payment_day) || 28, 1), 28)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Test yardımcısı — simülasyon sonrası faiz/anapara tahsilat toplamları */
export function getSimulatedPaymentBreakdown(partnerId: number, reportDate: string): {
  total_interest_paid: number
  total_principal_paid: number
} {
  const debts = calculateEventBasedDebtTable(partnerId, reportDate).debts
  return {
    total_interest_paid: roundMoney(debts.reduce((sum, d) => sum + d.interest_paid, 0)),
    total_principal_paid: roundMoney(debts.reduce((sum, d) => sum + d.principal_paid, 0))
  }
}
