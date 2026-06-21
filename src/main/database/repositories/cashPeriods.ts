import { getDatabase } from '../index'
import { getSession, requireWriteAccess } from './auth'
import { getActivePeriod } from './settings'
import { CASH_CARRY_FORWARD_CATEGORY } from '../../../shared/cashCategories'
import type {
  CashClosePeriodResult,
  CashEntryType,
  CashPeriodClosedCheck,
  CashPeriodSummary
} from '../../../shared/types'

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

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export function periodCode(year: number, month: number): number {
  return year * 100 + month
}

export function periodRange(year: number, month: number): { from: string; to: string } {
  const from = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { from, to }
}

export function nextPeriod(year: number, month: number): { year: number; month: number } {
  if (month >= 12) return { year: year + 1, month: 1 }
  return { year, month: month + 1 }
}

export function formatPeriodLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1] ?? month} ${year}`
}

export function getDefaultCashPeriod(): { year: number; month: number } {
  return getActivePeriod()
}

export function resolvePeriodFilters(
  filters: { period_year?: number; period_month?: number; date_from?: string; date_to?: string } = {}
): { year: number; month: number; from: string; to: string } {
  if (filters.period_year && filters.period_month) {
    const range = periodRange(filters.period_year, filters.period_month)
    return {
      year: filters.period_year,
      month: filters.period_month,
      from: range.from,
      to: range.to
    }
  }
  if (filters.date_from && filters.date_to) {
    const fromDate = new Date(filters.date_from)
    return {
      year: fromDate.getFullYear(),
      month: fromDate.getMonth() + 1,
      from: filters.date_from,
      to: filters.date_to
    }
  }
  const active = getDefaultCashPeriod()
  const range = periodRange(active.year, active.month)
  return { year: active.year, month: active.month, from: range.from, to: range.to }
}

function getCarryForwardEntryId(fromYear: number, fromMonth: number): number | null {
  const db = getDatabase()
  const next = nextPeriod(fromYear, fromMonth)
  const nextRange = periodRange(next.year, next.month)
  const row = db
    .prepare(
      `
      SELECT id
      FROM cash_entries
      WHERE source_type = 'CARRY_FORWARD'
        AND source_id = @source_id
        AND entry_date >= @from
        AND entry_date <= @to
        AND COALESCE(is_deleted, 0) = 0
      ORDER BY id ASC
      LIMIT 1
    `
    )
    .get({
      source_id: periodCode(fromYear, fromMonth),
      from: nextRange.from,
      to: nextRange.to
    }) as { id: number } | undefined

  return row?.id ?? null
}

function calculatePeriodEndBalance(year: number, month: number): number {
  const db = getDatabase()
  const { from, to } = periodRange(year, month)
  const row = db
    .prepare(
      `
      SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'INCOME' THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' THEN amount ELSE 0 END), 0) AS total_expense
      FROM cash_entries
      WHERE COALESCE(is_deleted, 0) = 0
        AND entry_date >= @from
        AND entry_date <= @to
    `
    )
    .get({ from, to }) as { total_income: number; total_expense: number }

  return roundMoney(row.total_income - row.total_expense)
}

function getOpeningBalance(year: number, month: number): number {
  const db = getDatabase()
  const { from, to } = periodRange(year, month)
  const row = db
    .prepare(
      `
      SELECT entry_type, amount
      FROM cash_entries
      WHERE source_type = 'CARRY_FORWARD'
        AND entry_date >= @from
        AND entry_date <= @to
        AND COALESCE(is_deleted, 0) = 0
      ORDER BY entry_date ASC, id ASC
      LIMIT 1
    `
    )
    .get({ from, to }) as { entry_type: CashEntryType; amount: number } | undefined

  if (!row) return 0
  return row.entry_type === 'INCOME' ? roundMoney(row.amount) : roundMoney(-row.amount)
}

export function isPeriodClosed(year: number, month: number): boolean {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT id FROM cash_period_closures
      WHERE period_year = @year AND period_month = @month
    `
    )
    .get({ year, month })
  return !!row
}

export function checkPeriodClosedForDate(entryDate: string): CashPeriodClosedCheck {
  const date = new Date(entryDate)
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  return {
    is_closed: isPeriodClosed(year, month),
    period_year: year,
    period_month: month,
    period_label: formatPeriodLabel(year, month)
  }
}

export function getCashPeriodSummary(year: number, month: number): CashPeriodSummary {
  const db = getDatabase()
  const { from, to } = periodRange(year, month)
  const opening_balance = getOpeningBalance(year, month)

  const totals = db
    .prepare(
      `
      SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'INCOME' AND source_type != 'CARRY_FORWARD' THEN amount ELSE 0 END), 0) AS period_income,
        COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' AND source_type != 'CARRY_FORWARD' THEN amount ELSE 0 END), 0) AS period_expense
      FROM cash_entries
      WHERE COALESCE(is_deleted, 0) = 0
        AND entry_date >= @from
        AND entry_date <= @to
    `
    )
    .get({ from, to }) as { period_income: number; period_expense: number }

  const period_income = roundMoney(totals.period_income)
  const period_expense = roundMoney(totals.period_expense)
  const period_end_balance = calculatePeriodEndBalance(year, month)

  return {
    period_year: year,
    period_month: month,
    period_label: formatPeriodLabel(year, month),
    opening_balance,
    period_income,
    period_expense,
    period_end_balance,
    is_closed: isPeriodClosed(year, month)
  }
}

function upsertCarryForwardEntry(
  fromYear: number,
  fromMonth: number,
  closingBalance: number,
  existingEntryId: number | null
): number {
  const db = getDatabase()
  const session = getSession()
  const next = nextPeriod(fromYear, fromMonth)
  const nextRange = periodRange(next.year, next.month)
  const entryDate = nextRange.from
  const fromLabel = formatPeriodLabel(fromYear, fromMonth)
  const description = `${fromLabel} döneminden devreden kasa bakiyesi`
  const entryType: CashEntryType = closingBalance >= 0 ? 'INCOME' : 'EXPENSE'
  const amount = roundMoney(Math.abs(closingBalance))

  if (existingEntryId) {
    db.prepare(
      `
      UPDATE cash_entries SET
        entry_date = @entry_date,
        entry_type = @entry_type,
        category = @category,
        description = @description,
        amount = @amount,
        updated_at = datetime('now', 'localtime')
      WHERE id = @id
    `
    ).run({
      id: existingEntryId,
      entry_date: entryDate,
      entry_type: entryType,
      category: CASH_CARRY_FORWARD_CATEGORY,
      description,
      amount
    })
    return existingEntryId
  }

  const result = db
    .prepare(
      `
      INSERT INTO cash_entries (
        entry_date, entry_type, category, description, amount,
        source_type, source_id, is_locked, created_by
      ) VALUES (
        @entry_date, @entry_type, @category, @description, @amount,
        'CARRY_FORWARD', @source_id, 1, @created_by
      )
    `
    )
    .run({
      entry_date: entryDate,
      entry_type: entryType,
      category: CASH_CARRY_FORWARD_CATEGORY,
      description,
      amount,
      source_id: periodCode(fromYear, fromMonth),
      created_by: session?.id ?? null
    })

  return Number(result.lastInsertRowid)
}

export function closeCashPeriod(
  year: number,
  month: number,
  options: { update?: boolean } = {}
): CashClosePeriodResult {
  requireWriteAccess()

  const db = getDatabase()
  const session = getSession()
  const closingBalance = calculatePeriodEndBalance(year, month)
  const fromLabel = formatPeriodLabel(year, month)
  const next = nextPeriod(year, month)
  const toLabel = formatPeriodLabel(next.year, next.month)
  const existingClosure = db
    .prepare(
      `
      SELECT id, carry_forward_entry_id
      FROM cash_period_closures
      WHERE period_year = @year AND period_month = @month
    `
    )
    .get({ year, month }) as { id: number; carry_forward_entry_id: number | null } | undefined

  const existingCarryId =
    existingClosure?.carry_forward_entry_id ?? getCarryForwardEntryId(year, month)

  if (existingClosure && !options.update) {
    return {
      status: 'already_closed',
      message: `Bu dönem için hesap kesimi daha önce yapılmış. Devreden bakiye güncellensin mi?`,
      closing_balance: closingBalance,
      from_period_label: fromLabel,
      to_period_label: toLabel,
      carry_forward_entry_id: existingCarryId ?? undefined
    }
  }

  const carryId = upsertCarryForwardEntry(year, month, closingBalance, existingCarryId)

  if (existingClosure) {
    db.prepare(
      `
      UPDATE cash_period_closures SET
        closing_balance = @closing_balance,
        carry_forward_entry_id = @carry_forward_entry_id,
        closed_at = datetime('now', 'localtime'),
        closed_by = @closed_by
      WHERE id = @id
    `
    ).run({
      id: existingClosure.id,
      closing_balance: closingBalance,
      carry_forward_entry_id: carryId,
      closed_by: session?.id ?? null
    })
  } else {
    db.prepare(
      `
      INSERT INTO cash_period_closures (
        period_year, period_month, closing_balance, carry_forward_entry_id, closed_by
      ) VALUES (
        @year, @month, @closing_balance, @carry_forward_entry_id, @closed_by
      )
    `
    ).run({
      year,
      month,
      closing_balance: closingBalance,
      carry_forward_entry_id: carryId,
      closed_by: session?.id ?? null
    })
  }

  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(closingBalance))

  const amountText = `${closingBalance < 0 ? '-' : ''}${formatted} ₺`

  return {
    status: 'success',
    message: options.update
      ? `Hesap kesimi güncellendi. ${amountText} ${toLabel} dönemine devredildi.`
      : `Hesap kesildi. ${amountText} ${toLabel} dönemine devredildi.`,
    closing_balance: closingBalance,
    from_period_label: fromLabel,
    to_period_label: toLabel,
    carry_forward_entry_id: carryId
  }
}
