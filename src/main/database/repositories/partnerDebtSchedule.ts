import { getDatabase } from '../index'
import { INTEREST_ELIGIBLE_DEBT_SQL, LEDGER_ACTIVE } from '../ledgerSql'
import { getActivePolicy } from './interest'
import type {
  PartnerDebtScheduleFilters,
  PartnerDebtScheduleInterestCell,
  PartnerDebtScheduleInterestColumn,
  PartnerDebtScheduleReport,
  PartnerDebtScheduleRow,
  PartnerDebtScheduleYearGroup
} from '../../shared/types'

const EPSILON = 0.005
const MONTH_NAMES = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık'
]

interface RawDebtRow {
  ledger_entry_id: number
  entry_type: string
  accrual_period_year: number | null
  accrual_period_month: number | null
  due_date: string | null
  principal_amount: number
  entry_date: string
}

interface PaymentAllocationRow {
  allocated_amount: number
  payment_date: string
}

interface RecordedInterestRow {
  period_year: number
  period_month: number
  debit: number
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function periodCode(year: number, month: number): number {
  return year * 100 + month
}

function validateFilters(filters: PartnerDebtScheduleFilters): void {
  if (!filters.partner_id) throw new Error('Ortak seçimi zorunludur')
  if (filters.start_month < 1 || filters.start_month > 12) throw new Error('Geçersiz başlangıç ayı')
  if (filters.end_month < 1 || filters.end_month > 12) throw new Error('Geçersiz bitiş ayı')
  if (periodCode(filters.start_year, filters.start_month) > periodCode(filters.end_year, filters.end_month)) {
    throw new Error('Başlangıç dönemi bitiş döneminden sonra olamaz')
  }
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

function loadPaymentAllocations(ledgerEntryId: number): PaymentAllocationRow[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT pa.allocated_amount, pay.payment_date
      FROM payment_allocations pa
      INNER JOIN payments pay ON pay.id = pa.payment_id
      WHERE COALESCE(pa.target_ledger_entry_id, pa.debit_ledger_entry_id) = ?
        AND COALESCE(pay.is_cancelled, 0) = 0
      ORDER BY pay.payment_date, pay.id
    `
    )
    .all(ledgerEntryId) as PaymentAllocationRow[]
}

function loadRecordedInterest(ledgerEntryId: number): RecordedInterestRow[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT period_year, period_month, debit
      FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND COALESCE(is_deleted, 0) = 0
    `
    )
    .all(ledgerEntryId) as RecordedInterestRow[]
}

function totalPaid(allocations: PaymentAllocationRow[]): number {
  return roundMoney(allocations.reduce((sum, row) => sum + row.allocated_amount, 0))
}

function cutoffDateBeforeInterestMonth(year: number, month: number): string {
  const d = new Date(year, month - 1, 0)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function paidUntilDate(allocations: PaymentAllocationRow[], cutoffDate: string): number {
  return roundMoney(
    allocations
      .filter((row) => row.payment_date <= cutoffDate)
      .reduce((sum, row) => sum + row.allocated_amount, 0)
  )
}

function firstInterestPeriod(dueDate: string): { year: number; month: number } | null {
  const [yearStr, monthStr] = dueDate.split('-')
  if (!yearStr || !monthStr) return null
  let year = Number(yearStr)
  let month = Number(monthStr) + 1
  if (month > 12) {
    month = 1
    year += 1
  }
  return { year, month }
}

function policyForMonth(year: number, month: number) {
  const lastDay = new Date(year, month, 0).getDate()
  const refDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return getActivePolicy(refDate)
}

function buildInterestColumns(
  filters: PartnerDebtScheduleFilters
): PartnerDebtScheduleInterestColumn[] {
  const multiYear = filters.start_year !== filters.end_year
  const columns: PartnerDebtScheduleInterestColumn[] = []

  for (const period of iterateMonths(
    filters.start_year,
    filters.start_month,
    filters.end_year,
    filters.end_month
  )) {
    const monthName = MONTH_NAMES[period.month - 1] ?? String(period.month)
    columns.push({
      year: period.year,
      month: period.month,
      key: `${period.year}-${String(period.month).padStart(2, '0')}`,
      label: multiYear ? `${period.year} ${monthName} Faizi` : `${monthName} Faizi`
    })
  }

  return columns
}

function periodInRange(
  year: number | null,
  month: number | null,
  filters: PartnerDebtScheduleFilters
): boolean {
  if (!year || !month) return false
  const code = periodCode(year, month)
  return (
    code >= periodCode(filters.start_year, filters.start_month) &&
    code <= periodCode(filters.end_year, filters.end_month)
  )
}

function loadPartnerDebts(partnerId: number): RawDebtRow[] {
  const db = getDatabase()
  const interestDebts = db
    .prepare(
      `
      SELECT
        le.id AS ledger_entry_id,
        le.entry_type,
        le.period_year AS accrual_period_year,
        le.period_month AS accrual_period_month,
        COALESCE(
          a.due_date,
          le.due_date,
          CASE WHEN le.entry_type = 'Aidat Tahakkuku' THEN le.entry_date ELSE NULL END
        ) AS due_date,
        le.debit AS principal_amount,
        le.entry_date
      FROM ledger_entries le
      LEFT JOIN accruals a ON le.source_type = 'accrual' AND le.source_id = a.id
      WHERE le.partner_id = ?
        AND ${INTEREST_ELIGIBLE_DEBT_SQL}
      ORDER BY le.period_year, le.period_month, le.entry_date, le.id
    `
    )
    .all(partnerId) as RawDebtRow[]

  const opening = db
    .prepare(
      `
      SELECT
        le.id AS ledger_entry_id,
        le.entry_type,
        le.period_year AS accrual_period_year,
        le.period_month AS accrual_period_month,
        le.due_date,
        le.debit AS principal_amount,
        le.entry_date
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND le.entry_type = 'Devreden Bakiye'
        AND le.debit > 0
        AND ${LEDGER_ACTIVE}
      ORDER BY le.entry_date, le.id
      LIMIT 1
    `
    )
    .get(partnerId) as RawDebtRow | undefined

  return opening ? [opening, ...interestDebts] : interestDebts
}

function calculatePreviewInterest(
  debt: RawDebtRow,
  interestYear: number,
  interestMonth: number,
  allocations: PaymentAllocationRow[],
  recordedMap: Map<string, number>
): number {
  if (debt.entry_type === 'Devreden Bakiye' || !debt.due_date) return 0

  const first = firstInterestPeriod(debt.due_date)
  if (!first) return 0

  const interestCode = periodCode(interestYear, interestMonth)
  const firstCode = periodCode(first.year, first.month)
  if (interestCode < firstCode) return 0

  const key = `${interestYear}-${String(interestMonth).padStart(2, '0')}`
  if (recordedMap.has(key)) return 0

  const cutoff = cutoffDateBeforeInterestMonth(interestYear, interestMonth)
  const remaining = roundMoney(debt.principal_amount - paidUntilDate(allocations, cutoff))
  if (remaining <= EPSILON) return 0

  const policy = policyForMonth(interestYear, interestMonth)
  if (!policy || policy.is_active !== 1 || policy.monthly_rate <= 0) return 0

  return roundMoney((remaining * policy.monthly_rate) / 100)
}

function buildScheduleRow(
  debt: RawDebtRow,
  filters: PartnerDebtScheduleFilters,
  columns: PartnerDebtScheduleInterestColumn[]
): PartnerDebtScheduleRow {
  const allocations = loadPaymentAllocations(debt.ledger_entry_id)
  const payment = totalPaid(allocations)
  const recorded = loadRecordedInterest(debt.ledger_entry_id)
  const recordedMap = new Map<string, number>()

  for (const item of recorded) {
    const key = `${item.period_year}-${String(item.period_month).padStart(2, '0')}`
    recordedMap.set(key, roundMoney((recordedMap.get(key) ?? 0) + item.debit))
  }

  const interest_cells: Record<string, PartnerDebtScheduleInterestCell> = {}
  let totalInterest = 0

  for (const column of columns) {
    const recordedAmount = recordedMap.get(column.key) ?? 0
    let amount = 0
    let is_preview = false

    if (recordedAmount > EPSILON) {
      amount = recordedAmount
    } else if (
      !filters.only_recorded_interest &&
      filters.include_calculated_interest_preview &&
      debt.entry_type !== 'Devreden Bakiye'
    ) {
      const preview = calculatePreviewInterest(
        debt,
        column.year,
        column.month,
        allocations,
        recordedMap
      )
      if (preview > EPSILON) {
        amount = preview
        is_preview = true
      }
    }

    if (amount > EPSILON) {
      interest_cells[column.key] = { amount, is_preview }
      totalInterest = roundMoney(totalInterest + amount)
    }
  }

  const aidat = roundMoney(debt.principal_amount)
  const remaining = roundMoney(aidat + totalInterest - payment)
  const is_opening_balance = debt.entry_type === 'Devreden Bakiye'
  const year_group =
    debt.accrual_period_year ??
    Number(debt.entry_date.split('-')[0]) ??
    filters.start_year
  const month_label = is_opening_balance
    ? 'Devreden Bakiye'
    : MONTH_NAMES[(debt.accrual_period_month ?? 1) - 1] ?? '—'

  return {
    ledger_entry_id: debt.ledger_entry_id,
    entry_type: debt.entry_type,
    accrual_year: debt.accrual_period_year,
    accrual_month: debt.accrual_period_month,
    year_group,
    month_label,
    aidat,
    interest_cells,
    payment,
    remaining,
    is_paid: remaining <= EPSILON,
    is_opening_balance
  }
}

function buildYearGroups(rows: PartnerDebtScheduleRow[]): PartnerDebtScheduleYearGroup[] {
  const groups: PartnerDebtScheduleYearGroup[] = []
  let index = 0

  while (index < rows.length) {
    const year = rows[index].year_group
    let count = 0
    while (index + count < rows.length && rows[index + count].year_group === year) {
      count += 1
    }
    groups.push({ year, row_start_index: index, row_count: count })
    index += count
  }

  return groups
}

function formatPeriodLabel(filters: PartnerDebtScheduleFilters): string {
  const start = `${MONTH_NAMES[filters.start_month - 1]} ${filters.start_year}`
  const end = `${MONTH_NAMES[filters.end_month - 1]} ${filters.end_year}`
  return `${start} — ${end}`
}

export function partnerDebtSchedule(
  filters: PartnerDebtScheduleFilters
): PartnerDebtScheduleReport {
  validateFilters(filters)

  const db = getDatabase()
  const partner = db
    .prepare('SELECT id, partner_no, full_name FROM partners WHERE id = ?')
    .get(filters.partner_id) as { id: number; partner_no: string; full_name: string } | undefined

  if (!partner) throw new Error('Ortak bulunamadı')

  const columns = buildInterestColumns(filters)
  const debts = loadPartnerDebts(partner.id)
  const rows: PartnerDebtScheduleRow[] = []

  for (const debt of debts) {
    if (debt.entry_type === 'Devreden Bakiye') {
      rows.push(buildScheduleRow(debt, filters, columns))
      continue
    }
    if (periodInRange(debt.accrual_period_year, debt.accrual_period_month, filters)) {
      rows.push(buildScheduleRow(debt, filters, columns))
    }
  }

  rows.sort((a, b) => {
    if (a.is_opening_balance && !b.is_opening_balance) return -1
    if (!a.is_opening_balance && b.is_opening_balance) return 1
    const ay = a.accrual_year ?? 0
    const by = b.accrual_year ?? 0
    if (ay !== by) return ay - by
    return (a.accrual_month ?? 0) - (b.accrual_month ?? 0)
  })

  const totals = rows.reduce(
    (acc, row) => ({
      total_aidat: roundMoney(acc.total_aidat + row.aidat),
      total_interest: roundMoney(
        acc.total_interest +
          Object.values(row.interest_cells).reduce((sum, cell) => sum + cell.amount, 0)
      ),
      total_payment: roundMoney(acc.total_payment + row.payment),
      total_remaining: roundMoney(acc.total_remaining + row.remaining)
    }),
    { total_aidat: 0, total_interest: 0, total_payment: 0, total_remaining: 0 }
  )

  return {
    partner_id: partner.id,
    partner_no: partner.partner_no,
    full_name: partner.full_name,
    filters,
    period_label: formatPeriodLabel(filters),
    interest_columns: columns,
    year_groups: buildYearGroups(rows),
    rows,
    totals,
    generated_at: new Date().toISOString().slice(0, 10)
  }
}

export { MONTH_NAMES as PARTNER_DEBT_SCHEDULE_MONTH_NAMES }
