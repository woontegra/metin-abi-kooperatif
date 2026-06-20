import { getDatabase } from '../index'
import type {
  AccrualReportFilters,
  AccrualReportResult,
  AccrualReportRow,
  AccrualReportSummary,
  DebtorPartnersFilters,
  DebtorPartnersReport,
  DebtorPartnersRow,
  DebtorPartnersSummary,
  GeneralBalanceFilters,
  GeneralBalanceReport,
  GeneralBalanceSummary,
  InterestReportFilters,
  InterestReportResult,
  InterestReportRow,
  InterestReportSummary,
  LedgerEntryType,
  NonPayingFilters,
  NonPayingReport,
  NonPayingRow,
  NonPayingSummary,
  PartnerLedgerFilters,
  PartnerLedgerReport,
  PartnerLedgerRow,
  PaymentReportFilters,
  PaymentReportResult,
  PaymentReportRow,
  PaymentReportSummary
} from '../../../shared/types'

const EPSILON = 0.005

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function balanceStatusLabel(balance: number): string {
  if (balance > EPSILON) return 'Borçlu'
  if (balance < -EPSILON) return 'Alacaklı'
  return 'Sıfır Bakiye'
}

function formatPeriod(year: number | null, month: number | null): string {
  if (!year || !month) return '—'
  return `${String(month).padStart(2, '0')}/${year}`
}

function partnerActiveClause(
  isActive: number | null | undefined,
  alias = 'p'
): { sql: string; params: Record<string, unknown> } {
  if (isActive === undefined || isActive === null) return { sql: '', params: {} }
  return {
    sql: ` AND ${alias}.is_active = @is_active`,
    params: { is_active: isActive }
  }
}

function partnerSearchClause(
  search: string | undefined,
  alias = 'p'
): { sql: string; params: Record<string, unknown> } {
  if (!search?.trim()) return { sql: '', params: {} }
  return {
    sql: ` AND (${alias}.partner_no LIKE @search OR ${alias}.full_name LIKE @search)`,
    params: { search: `%${search.trim()}%` }
  }
}

export function generalBalance(filters: GeneralBalanceFilters = {}): GeneralBalanceReport {
  const db = getDatabase()
  const active = partnerActiveClause(filters.is_active)
  const search = partnerSearchClause(filters.search)

  const rows = db
    .prepare(
      `
      SELECT
        p.partner_no,
        p.full_name,
        p.phone,
        COALESCE(SUM(le.debit), 0) AS total_debit,
        COALESCE(SUM(CASE WHEN le.entry_type = 'Ödeme' THEN le.credit ELSE 0 END), 0) AS total_payment,
        COALESCE(SUM(CASE WHEN le.entry_type = 'Gecikme Faizi' THEN le.debit ELSE 0 END), 0) AS total_interest,
        COALESCE(SUM(le.debit - le.credit), 0) AS balance
      FROM partners p
      LEFT JOIN ledger_entries le ON le.partner_id = p.id AND COALESCE(le.is_deleted, 0) = 0
      WHERE 1=1
      ${active.sql}
      ${search.sql}
      GROUP BY p.id
      ORDER BY CAST(p.partner_no AS INTEGER), p.partner_no
    `
    )
    .all({ ...active.params, ...search.params }) as Array<{
    partner_no: string
    full_name: string
    phone: string | null
    total_debit: number
    total_payment: number
    total_interest: number
    balance: number
  }>

  let filtered = rows.map((row) => ({
    ...row,
    total_debit: roundMoney(row.total_debit),
    total_payment: roundMoney(row.total_payment),
    total_interest: roundMoney(row.total_interest),
    balance: roundMoney(row.balance),
    status: balanceStatusLabel(row.balance)
  }))

  const status = filters.balance_status ?? 'all'
  if (status === 'debtor') {
    filtered = filtered.filter((r) => r.balance > EPSILON)
  } else if (status === 'creditor') {
    filtered = filtered.filter((r) => r.balance < -EPSILON)
  } else if (status === 'zero') {
    filtered = filtered.filter((r) => Math.abs(r.balance) <= EPSILON)
  }

  const summary: GeneralBalanceSummary = {
    total_partners: filtered.length,
    debtor_count: filtered.filter((r) => r.balance > EPSILON).length,
    total_debit: roundMoney(filtered.reduce((s, r) => s + r.total_debit, 0)),
    total_collected: roundMoney(filtered.reduce((s, r) => s + r.total_payment, 0)),
    total_remaining: roundMoney(filtered.reduce((s, r) => s + (r.balance > 0 ? r.balance : 0), 0))
  }

  return { summary, rows: filtered }
}

export function debtorPartners(filters: DebtorPartnersFilters = {}): DebtorPartnersReport {
  const db = getDatabase()
  const active = partnerActiveClause(filters.is_active)
  const search = partnerSearchClause(filters.search)
  const minBalance = filters.min_balance ?? 0

  const rows = db
    .prepare(
      `
      SELECT
        p.partner_no,
        p.full_name,
        p.phone,
        p.email,
        p.address,
        COALESCE(SUM(le.debit - le.credit), 0) AS balance,
        (
          SELECT MIN(printf('%04d-%02d', le2.period_year, le2.period_month))
          FROM ledger_entries le2
          WHERE le2.partner_id = p.id
            AND COALESCE(le2.is_deleted, 0) = 0
            AND le2.debit > 0
            AND le2.period_year IS NOT NULL
            AND le2.period_month IS NOT NULL
            AND (
              le2.debit - COALESCE((
                SELECT SUM(pa.allocated_amount)
                FROM payment_allocations pa
                INNER JOIN payments pay ON pay.id = pa.payment_id
                WHERE pa.debit_ledger_entry_id = le2.id
                  AND COALESCE(pay.is_cancelled, 0) = 0
              ), 0)
            ) > ${EPSILON}
        ) AS oldest_debt_period,
        (
          SELECT MAX(pay.payment_date)
          FROM payments pay
          WHERE pay.partner_id = p.id AND COALESCE(pay.is_cancelled, 0) = 0
        ) AS last_payment_date
      FROM partners p
      LEFT JOIN ledger_entries le ON le.partner_id = p.id AND COALESCE(le.is_deleted, 0) = 0
      WHERE 1=1
      ${active.sql}
      ${search.sql}
      GROUP BY p.id
      HAVING balance > @min_balance
      ORDER BY balance DESC, p.partner_no
    `
    )
    .all({ ...active.params, ...search.params, min_balance: minBalance }) as DebtorPartnersRow[]

  const normalized = rows.map((row) => {
    let oldestPeriod: string | null = null
    if (row.oldest_debt_period) {
      const year = Number(String(row.oldest_debt_period).slice(0, 4))
      const month = Number(String(row.oldest_debt_period).slice(5, 7))
      oldestPeriod = formatPeriod(year, month)
    }
    return {
      ...row,
      balance: roundMoney(row.balance),
      oldest_debt_period: oldestPeriod
    }
  })

  const summary: DebtorPartnersSummary = {
    debtor_count: normalized.length,
    total_debt: roundMoney(normalized.reduce((s, r) => s + r.balance, 0))
  }

  return { summary, rows: normalized }
}

export function nonPayingPartners(filters: NonPayingFilters): NonPayingReport {
  const db = getDatabase()
  const active = partnerActiveClause(filters.is_active, 'p')

  const rawRows = db
    .prepare(
      `
      SELECT
        p.partner_no,
        p.full_name,
        a.period_year,
        a.period_month,
        a.amount AS accrual_amount,
        a.due_date,
        COALESCE((
          SELECT SUM(pa.allocated_amount)
          FROM payment_allocations pa
          INNER JOIN payments pay ON pay.id = pa.payment_id
          INNER JOIN ledger_entries le ON le.id = pa.debit_ledger_entry_id AND COALESCE(le.is_deleted, 0) = 0
          WHERE le.source_type = 'accrual'
            AND le.source_id = a.id
            AND COALESCE(pay.is_cancelled, 0) = 0
        ), 0) AS paid_amount
      FROM accruals a
      JOIN partners p ON p.id = a.partner_id
      WHERE a.period_year = @period_year
        AND a.period_month = @period_month
        ${active.sql}
      ORDER BY p.partner_no
    `
    )
    .all({
      period_year: filters.period_year,
      period_month: filters.period_month,
      ...active.params
    }) as Array<{
      partner_no: string
      full_name: string
      period_year: number
      period_month: number
      accrual_amount: number
      paid_amount: number
      due_date: string | null
    }>

  const today = new Date().toISOString().slice(0, 10)
  const rows: NonPayingRow[] = rawRows
    .map((row) => {
      const paid = roundMoney(row.paid_amount)
      const accrual = roundMoney(row.accrual_amount)
      const remaining = roundMoney(accrual - paid)
      let delay_status = 'Ödendi'
      if (remaining > EPSILON) {
        delay_status =
          row.due_date && row.due_date < today ? 'Gecikmiş' : 'Eksik / ödenmedi'
      }
      return {
        partner_no: row.partner_no,
        full_name: row.full_name,
        period: formatPeriod(row.period_year, row.period_month),
        accrual_amount: accrual,
        paid_amount: paid,
        remaining_amount: remaining > EPSILON ? remaining : 0,
        due_date: row.due_date,
        delay_status
      }
    })
    .filter((row) => row.remaining_amount > EPSILON)

  const fullyPaidCount = rawRows.filter(
    (r) => roundMoney(r.accrual_amount - r.paid_amount) <= EPSILON
  ).length

  const summary: NonPayingSummary = {
    accrued_partner_count: rawRows.length,
    fully_paid_count: fullyPaidCount,
    unpaid_or_partial_count: rows.length,
    total_remaining: roundMoney(rows.reduce((s, r) => s + r.remaining_amount, 0))
  }

  return { summary, rows }
}

export function accrualReport(filters: AccrualReportFilters = {}): AccrualReportResult {
  const db = getDatabase()
  let sql = `
    SELECT
      a.period_year,
      a.period_month,
      a.accrual_date,
      a.due_date,
      p.partner_no,
      p.full_name,
      a.amount,
      a.description
    FROM accruals a
    JOIN partners p ON p.id = a.partner_id
    WHERE 1=1
  `
  const params: Record<string, unknown> = {}

  if (filters.period_year) {
    sql += ' AND a.period_year = @period_year'
    params.period_year = filters.period_year
  }
  if (filters.period_month) {
    sql += ' AND a.period_month = @period_month'
    params.period_month = filters.period_month
  }
  if (filters.search?.trim()) {
    sql += ' AND (p.partner_no LIKE @search OR p.full_name LIKE @search)'
    params.search = `%${filters.search.trim()}%`
  }

  sql += ' ORDER BY a.period_year DESC, a.period_month DESC, p.partner_no'

  const raw = db.prepare(sql).all(params) as Array<{
    period_year: number
    period_month: number
    accrual_date: string
    due_date: string | null
    partner_no: string
    full_name: string
    amount: number
    description: string | null
  }>

  const rows: AccrualReportRow[] = raw.map((r) => ({
    period: formatPeriod(r.period_year, r.period_month),
    accrual_date: r.accrual_date,
    due_date: r.due_date,
    partner_no: r.partner_no,
    full_name: r.full_name,
    amount: roundMoney(r.amount),
    description: r.description
  }))

  const summary: AccrualReportSummary = {
    accrual_count: rows.length,
    total_amount: roundMoney(rows.reduce((s, r) => s + r.amount, 0))
  }

  return { summary, rows }
}

export function paymentReport(filters: PaymentReportFilters = {}): PaymentReportResult {
  const db = getDatabase()
  let sql = `
    SELECT
      p.payment_date,
      pt.partner_no,
      pt.full_name,
      p.payment_method,
      p.receipt_no,
      p.description,
      p.amount
    FROM payments p
    JOIN partners pt ON pt.id = p.partner_id
    WHERE COALESCE(p.is_cancelled, 0) = 0
  `
  const params: Record<string, unknown> = {}

  if (filters.date_from) {
    sql += ' AND p.payment_date >= @date_from'
    params.date_from = filters.date_from
  }
  if (filters.date_to) {
    sql += ' AND p.payment_date <= @date_to'
    params.date_to = filters.date_to
  }
  if (filters.payment_method) {
    sql += ' AND p.payment_method = @payment_method'
    params.payment_method = filters.payment_method
  }
  if (filters.search?.trim()) {
    sql += ' AND (pt.partner_no LIKE @search OR pt.full_name LIKE @search)'
    params.search = `%${filters.search.trim()}%`
  }
  if (filters.receipt_no?.trim()) {
    sql += ' AND p.receipt_no LIKE @receipt_no'
    params.receipt_no = `%${filters.receipt_no.trim()}%`
  }

  sql += ' ORDER BY p.payment_date DESC, p.id DESC'

  const rows = (db.prepare(sql).all(params) as PaymentReportRow[]).map((r) => ({
    ...r,
    amount: roundMoney(r.amount)
  }))

  const summary: PaymentReportSummary = {
    total_collected: roundMoney(rows.reduce((s, r) => s + r.amount, 0)),
    cash_total: roundMoney(
      rows.filter((r) => r.payment_method === 'Nakit').reduce((s, r) => s + r.amount, 0)
    ),
    bank_total: roundMoney(
      rows.filter((r) => r.payment_method === 'Banka').reduce((s, r) => s + r.amount, 0)
    ),
    pos_total: roundMoney(
      rows.filter((r) => r.payment_method === 'POS').reduce((s, r) => s + r.amount, 0)
    ),
    other_total: roundMoney(
      rows.filter((r) => r.payment_method === 'Diğer').reduce((s, r) => s + r.amount, 0)
    )
  }

  return { summary, rows }
}

export function interestReport(filters: InterestReportFilters = {}): InterestReportResult {
  const db = getDatabase()
  let sql = `
    SELECT
      le.period_year,
      le.period_month,
      le.calculation_date,
      p.partner_no,
      p.full_name,
      le.principal_amount,
      le.interest_rate,
      le.debit AS interest_amount,
      le.description
    FROM ledger_entries le
    JOIN partners p ON p.id = le.partner_id
    WHERE le.entry_type = 'Gecikme Faizi'
      AND COALESCE(le.is_deleted, 0) = 0
  `
  const params: Record<string, unknown> = {}

  if (filters.period_year) {
    sql += ' AND le.period_year = @period_year'
    params.period_year = filters.period_year
  }
  if (filters.period_month) {
    sql += ' AND le.period_month = @period_month'
    params.period_month = filters.period_month
  }
  if (filters.date_from) {
    sql += ' AND COALESCE(le.calculation_date, le.entry_date) >= @date_from'
    params.date_from = filters.date_from
  }
  if (filters.date_to) {
    sql += ' AND COALESCE(le.calculation_date, le.entry_date) <= @date_to'
    params.date_to = filters.date_to
  }
  if (filters.search?.trim()) {
    sql += ' AND (p.partner_no LIKE @search OR p.full_name LIKE @search)'
    params.search = `%${filters.search.trim()}%`
  }

  sql += ' ORDER BY le.period_year DESC, le.period_month DESC, le.entry_date DESC, le.id DESC'

  const raw = db.prepare(sql).all(params) as Array<{
    period_year: number | null
    period_month: number | null
    calculation_date: string | null
    partner_no: string
    full_name: string
    principal_amount: number | null
    interest_rate: number | null
    interest_amount: number
    description: string | null
  }>

  const rows: InterestReportRow[] = raw.map((r) => ({
    period: formatPeriod(r.period_year, r.period_month),
    calculation_date: r.calculation_date ?? null,
    partner_no: r.partner_no,
    full_name: r.full_name,
    principal_amount: r.principal_amount != null ? roundMoney(r.principal_amount) : null,
    interest_rate: r.interest_rate,
    interest_amount: roundMoney(r.interest_amount),
    description: r.description
  }))

  const partnerSet = new Set(rows.map((r) => r.partner_no))
  const summary: InterestReportSummary = {
    partner_count: partnerSet.size,
    total_principal: roundMoney(rows.reduce((s, r) => s + (r.principal_amount ?? 0), 0)),
    total_interest: roundMoney(rows.reduce((s, r) => s + r.interest_amount, 0))
  }

  return { summary, rows }
}

export function partnerLedger(filters: PartnerLedgerFilters): PartnerLedgerReport {
  const db = getDatabase()

  const partner = db
    .prepare('SELECT partner_no, full_name FROM partners WHERE id = ?')
    .get(filters.partner_id) as { partner_no: string; full_name: string } | undefined

  if (!partner) throw new Error('Ortak bulunamadı')

  let sql = `
    SELECT *
    FROM ledger_entries
    WHERE partner_id = @partner_id
      AND COALESCE(is_deleted, 0) = 0
  `
  const params: Record<string, unknown> = { partner_id: filters.partner_id }

  if (filters.date_from) {
    sql += ' AND entry_date >= @date_from'
    params.date_from = filters.date_from
  }
  if (filters.date_to) {
    sql += ' AND entry_date <= @date_to'
    params.date_to = filters.date_to
  }
  if (filters.entry_type) {
    sql += ' AND entry_type = @entry_type'
    params.entry_type = filters.entry_type
  }

  sql += ' ORDER BY entry_date ASC, id ASC'

  const entries = db.prepare(sql).all(params) as Array<{
    entry_date: string
    entry_type: LedgerEntryType
    period_year: number | null
    period_month: number | null
    description: string | null
    debit: number
    credit: number
  }>

  let runningBalance = 0
  const rows: PartnerLedgerRow[] = entries.map((entry) => {
    runningBalance += entry.debit - entry.credit
    return {
      entry_date: entry.entry_date,
      entry_type: entry.entry_type,
      period: formatPeriod(entry.period_year, entry.period_month),
      description: entry.description,
      debit: roundMoney(entry.debit),
      credit: roundMoney(entry.credit),
      running_balance: roundMoney(runningBalance)
    }
  })

  return {
    partner_no: partner.partner_no,
    partner_name: partner.full_name,
    rows
  }
}
