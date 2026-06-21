import { getDatabase } from '../index'
import { getMemberDebtTable } from './memberDebtTable'
import * as partnersRepo from './partners'
import { getActivePeriod } from './settings'
import type {
  DashboardMonthlySummaryRow,
  DashboardPeriodFilter,
  DashboardPeriodSummary,
  DashboardSummary
} from '../../../shared/types'

const MONTH_LABELS = [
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

const PERIOD_FILTERS: DashboardPeriodFilter[] = [
  'this_month',
  'last_month',
  'last_3_months',
  'last_12_months',
  'this_year'
]

interface PeriodMonth {
  year: number
  month: number
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function monthLabel(year: number, month: number): string {
  return `${MONTH_LABELS[month - 1] ?? month} ${year}`
}

function addMonths(year: number, month: number, delta: number): PeriodMonth {
  const date = new Date(year, month - 1 + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

function buildMonthRange(endYear: number, endMonth: number, count: number): PeriodMonth[] {
  const months: PeriodMonth[] = []
  for (let index = count - 1; index >= 0; index -= 1) {
    months.push(addMonths(endYear, endMonth, -index))
  }
  return months
}

function getMonthsForFilter(
  filter: DashboardPeriodFilter,
  activeYear: number,
  activeMonth: number
): PeriodMonth[] {
  switch (filter) {
    case 'this_month':
      return [{ year: activeYear, month: activeMonth }]
    case 'last_month':
      return [addMonths(activeYear, activeMonth, -1)]
    case 'last_3_months':
      return buildMonthRange(activeYear, activeMonth, 3)
    case 'last_12_months':
      return buildMonthRange(activeYear, activeMonth, 12)
    case 'this_year': {
      const months: PeriodMonth[] = []
      for (let month = 1; month <= activeMonth; month += 1) {
        months.push({ year: activeYear, month })
      }
      return months
    }
    default:
      return [{ year: activeYear, month: activeMonth }]
  }
}

function sumAidatForMonths(months: PeriodMonth[]): number {
  if (months.length === 0) return 0

  const db = getDatabase()
  const stmt = db.prepare(
    `
    SELECT COALESCE(SUM(debit), 0) AS total
    FROM ledger_entries
    WHERE COALESCE(is_deleted, 0) = 0
      AND entry_type IN ('Geçmiş Aidat Borcu', 'Aidat Borcu')
      AND period_year = @year
      AND period_month = @month
  `
  )

  let total = 0
  for (const item of months) {
    const row = stmt.get(item) as { total: number }
    total += row.total
  }

  return roundMoney(total)
}

function sumPaymentsForMonths(months: PeriodMonth[]): { total: number; payerCount: number } {
  if (months.length === 0) {
    return { total: 0, payerCount: 0 }
  }

  const db = getDatabase()
  const stmt = db.prepare(
    `
    SELECT
      COALESCE(SUM(amount), 0) AS total,
      partner_id
    FROM payments
    WHERE COALESCE(is_cancelled, 0) = 0
      AND payment_date LIKE @prefix || '%'
    GROUP BY partner_id
  `
  )

  let total = 0
  const partnerIds = new Set<number>()

  for (const item of months) {
    const prefix = `${item.year}-${String(item.month).padStart(2, '0')}`
    const rows = stmt.all({ prefix }) as Array<{ total: number; partner_id: number }>
    for (const row of rows) {
      total += row.total
      partnerIds.add(row.partner_id)
    }
  }

  return { total: roundMoney(total), payerCount: partnerIds.size }
}

function countNewlyDebtorMembers(months: PeriodMonth[]): number {
  if (months.length === 0) return 0

  const db = getDatabase()
  const conditions = months
    .map((_, index) => `(period_year = @y${index} AND period_month = @m${index})`)
    .join(' OR ')
  const params: Record<string, number> = {}
  months.forEach((item, index) => {
    params[`y${index}`] = item.year
    params[`m${index}`] = item.month
  })

  const row = db
    .prepare(
      `
      SELECT COUNT(DISTINCT partner_id) AS count
      FROM ledger_entries
      WHERE COALESCE(is_deleted, 0) = 0
        AND entry_type IN ('Geçmiş Aidat Borcu', 'Aidat Borcu')
        AND (${conditions})
    `
    )
    .get(params) as { count: number }

  return row.count
}

function buildPeriodSummary(months: PeriodMonth[]): DashboardPeriodSummary {
  const enteredDue = sumAidatForMonths(months)
  const paymentStats = sumPaymentsForMonths(months)

  return {
    enteredDue,
    collectedPayment: paymentStats.total,
    payerCount: paymentStats.payerCount,
    newlyDebtorMembers: countNewlyDebtorMembers(months),
    closedDebtAmount: 0,
    remainingDebtChange: 0
  }
}

export function getDashboardSummary(): DashboardSummary {
  const db = getDatabase()
  const activePartners = partnersRepo.listPartners({ is_active: 1 })
  const { year: activeYear, month: activeMonth } = getActivePeriod()

  let totalPrincipal = 0
  let totalPaid = 0
  let totalRemainingDebt = 0

  const debtorCandidates: DashboardSummary['topDebtors'] = []

  for (const partner of activePartners) {
    try {
      const report = getMemberDebtTable(partner.id)
      totalPrincipal = roundMoney(totalPrincipal + report.totals.total_due)
      totalPaid = roundMoney(totalPaid + report.totals.total_paid)
      totalRemainingDebt = roundMoney(totalRemainingDebt + report.totals.grand_total)

      if (report.totals.grand_total > 0) {
        debtorCandidates.push({
          partnerId: partner.id,
          partnerNo: partner.partner_no,
          name: partner.full_name,
          remainingPrincipal: report.totals.remaining_principal,
          remainingInterest: report.totals.total_delay_interest,
          totalDebt: report.totals.grand_total
        })
      }
    } catch {
      // Üyenin borç tablosu hesaplanamazsa panelin tamamını düşürme
    }
  }

  const topDebtors = debtorCandidates
    .sort((a, b) => b.totalDebt - a.totalDebt || a.partnerNo.localeCompare(b.partnerNo, 'tr'))
    .slice(0, 10)

  const recentPaymentRows = db
    .prepare(
      `
      SELECT
        p.id,
        p.payment_date AS date,
        p.amount,
        pt.partner_no AS partnerNo,
        pt.full_name AS partnerName
      FROM payments p
      INNER JOIN partners pt ON pt.id = p.partner_id
      WHERE COALESCE(p.is_cancelled, 0) = 0
      ORDER BY p.payment_date DESC, p.id DESC
      LIMIT 10
    `
    )
    .all() as Array<{
      id: number
      date: string
      amount: number
      partnerNo: string
      partnerName: string
    }>

  const periodSummaries = {} as Record<DashboardPeriodFilter, DashboardPeriodSummary>
  for (const filter of PERIOD_FILTERS) {
    periodSummaries[filter] = buildPeriodSummary(
      getMonthsForFilter(filter, activeYear, activeMonth)
    )
  }

  const monthlySummary: DashboardMonthlySummaryRow[] = buildMonthRange(activeYear, activeMonth, 12).map(
    (item) => {
      const enteredDue = sumAidatForMonths([item])
      const collectedPayment = sumPaymentsForMonths([item]).total
      return {
        year: item.year,
        month: item.month,
        label: monthLabel(item.year, item.month),
        enteredDue,
        collectedPayment,
        periodBalance: roundMoney(enteredDue - collectedPayment)
      }
    }
  )

  return {
    totalMembers: activePartners.length,
    totalPrincipal: roundMoney(totalPrincipal),
    totalPaid: roundMoney(totalPaid),
    totalRemainingDebt: roundMoney(totalRemainingDebt),
    activePeriodLabel: monthLabel(activeYear, activeMonth),
    periodSummaries,
    topDebtors,
    recentPayments: recentPaymentRows.map((row) => ({
      id: row.id,
      date: row.date,
      partnerNo: row.partnerNo,
      partnerName: row.partnerName,
      amount: roundMoney(row.amount)
    })),
    monthlySummary
  }
}
