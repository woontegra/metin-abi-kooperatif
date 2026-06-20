import { getDatabase } from '../index'
import {
  buildInterestEntryDescription,
  repairInterestDescriptions
} from '../interestDescription'
import {
  auditInterestLinks,
  repairInterestLinks,
  softDeletePartnerInterestRecords
} from '../interestLinkRepair'
import { INTEREST_ELIGIBLE_DEBT_SQL } from '../ledgerSql'
import { requireAdmin } from './auth'

export { buildInterestEntryDescription, repairInterestDescriptions }
export { auditInterestLinks, repairInterestLinks }
import type {
  InterestPolicy,
  InterestPreviewResult,
  InterestPreviewRow,
  InterestPreviewStatus,
  InterestPreviewSummary,
  InterestRun,
  InterestRunDetail,
  InterestRunDetailItem,
  InterestRunListFilters,
  InterestRunPayload,
  InterestRunResult,
  PartnerInterestEntry,
  PartnerAccrualDebtOption,
  HistoricalInterestPayload,
  HistoricalInterestPreviewRow,
  HistoricalInterestPreviewResult,
  HistoricalInterestApplyResult,
  RangeInterestPayload,
  RangeInterestPreviewRow,
  RangeInterestPreviewResult,
  RangeInterestPreviewSummary,
  RangeInterestMonthDetail,
  RangeInterestStatus,
  SaveRangeInterestPolicyResult,
  InterestLinkAuditResult,
  InterestLinkRepairResult,
  PartnerInterestCleanupPayload,
  PartnerInterestCleanupResult
} from '../../../shared/types'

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

const STATUS_APPLICABLE: InterestPreviewStatus = 'Faiz hesaplanacak'
const STATUS_NO_POLICY: InterestPreviewStatus = 'Bu ay için faiz kararı tanımlı değil'
const STATUS_ALREADY: InterestPreviewStatus = 'Daha önce işlenmiş'
const STATUS_RANGE_APPLICABLE: RangeInterestStatus = 'Faiz uygulanacak'

const HISTORICAL_HELP_TEXT =
  'Faiz hesaplanabilmesi için ilgili ayı kapsayan aktif faiz kararı bulunmalıdır. Faiz kararı olmayan aylara faiz uygulanmaz.'

function formatMoneyTr(value: number): string {
  return `${new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ₺`
}

function monthPeriodCode(year: number, month: number): number {
  return year * 100 + month
}

function firstDayOfMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}-01`
}

function lastDayOfMonth(year: number, month: number): string {
  const day = new Date(year, month, 0).getDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function formatMonthYearLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1] ?? String(month)} ${year}`
}

function mergeMissingPolicyRanges(
  rows: HistoricalInterestPreviewRow[]
): HistoricalInterestPreviewResult['missing_policy_ranges'] {
  const missing = rows
    .filter((row) => row.status === STATUS_NO_POLICY && row.remaining_principal > EPSILON)
    .map((row) => ({ year: row.interest_period_year, month: row.interest_period_month }))
    .sort((a, b) => monthPeriodCode(a.year, a.month) - monthPeriodCode(b.year, b.month))

  if (missing.length === 0) return []

  const ranges: Array<{
    start_year: number
    start_month: number
    end_year: number
    end_month: number
  }> = []

  let start = missing[0]
  let end = missing[0]

  for (let index = 1; index < missing.length; index += 1) {
    const expectedNext =
      end.month === 12
        ? monthPeriodCode(end.year + 1, 1)
        : monthPeriodCode(end.year, end.month + 1)
    const nextCode = monthPeriodCode(missing[index].year, missing[index].month)

    if (nextCode === expectedNext) {
      end = missing[index]
    } else {
      ranges.push({
        start_year: start.year,
        start_month: start.month,
        end_year: end.year,
        end_month: end.month
      })
      start = missing[index]
      end = missing[index]
    }
  }

  ranges.push({
    start_year: start.year,
    start_month: start.month,
    end_year: end.year,
    end_month: end.month
  })

  return ranges.map((range) => ({
    ...range,
    label:
      range.start_year === range.end_year && range.start_month === range.end_month
        ? formatMonthYearLabel(range.start_year, range.start_month)
        : `${formatMonthYearLabel(range.start_year, range.start_month)} - ${formatMonthYearLabel(range.end_year, range.end_month)}`
  }))
}

function buildHistoricalPolicyGapWarning(
  totalMonths: number,
  applicableCount: number,
  missingPolicyCount: number
): string | null {
  if (missingPolicyCount <= 0 || totalMonths <= applicableCount) return null

  return `Bu borç için ${totalMonths} ay gecikme bulundu. Ancak ${missingPolicyCount} ay için faiz kararı olmadığı için sadece ${applicableCount} aya faiz hesaplandı. Eksik yıllar için Sistem Ayarları > Faiz Kararları bölümünden karar ekleyin.`
}

function extractMissingYears(rows: HistoricalInterestPreviewRow[]): number[] {
  const years = new Set<number>()
  for (const row of rows) {
    if (row.status === STATUS_NO_POLICY && row.remaining_principal > EPSILON) {
      years.add(row.interest_period_year)
    }
  }
  return [...years].sort((a, b) => a - b)
}

function rangesOverlap(start1: string, end1: string, start2: string, end2: string): boolean {
  return start1 <= end2 && start2 <= end1
}

function findOverlappingPolicies(
  startDate: string,
  endDate: string,
  excludeId?: number
): InterestPolicy[] {
  const db = getDatabase()
  const rows = db
    .prepare(
      `
      SELECT * FROM interest_policies
      WHERE start_date <= ? AND end_date >= ?
      ${excludeId ? 'AND id != ?' : ''}
      ORDER BY start_date DESC, id DESC
    `
    )
    .all(...(excludeId ? [endDate, startDate, excludeId] : [endDate, startDate])) as InterestPolicy[]

  return rows.filter((policy) =>
    rangesOverlap(startDate, endDate, policy.start_date, policy.end_date)
  )
}

function assertNoPolicyOverlap(
  startDate: string,
  endDate: string,
  excludeId?: number
): void {
  const overlaps = findOverlappingPolicies(startDate, endDate, excludeId).filter(
    (policy) => policy.is_active === 1
  )
  if (overlaps.length === 0) return

  const sample = overlaps[0]
  throw new Error(
    `Bu tarih aralığı için aktif faiz kararı zaten var (${formatDate(sample.start_date)} — ${formatDate(sample.end_date)}).`
  )
}

function validateRangeInterestPayload(payload: RangeInterestPayload): void {
  if (!payload.start_date || !payload.end_date) {
    throw new Error('Başlangıç ve bitiş tarihi zorunludur')
  }
  if (payload.start_date > payload.end_date) {
    throw new Error('Bitiş tarihi başlangıç tarihinden küçük olamaz')
  }
  if (payload.monthly_rate == null || Number.isNaN(payload.monthly_rate) || payload.monthly_rate <= 0) {
    throw new Error('Faiz oranı 0\'dan büyük olmalıdır')
  }
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

export function yearHasPolicy(year: number): boolean {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT id FROM interest_policies
      WHERE start_date <= ? AND end_date >= ?
      LIMIT 1
    `
    )
    .get(`${year}-12-31`, `${year}-01-01`) as { id: number } | undefined
  return Boolean(row)
}

interface RawAccrualDebt {
  ledger_entry_id: number
  partner_id: number
  partner_no: string
  full_name: string
  accrual_period_year: number | null
  accrual_period_month: number | null
  due_date: string | null
  principal_amount: number
  paid_amount: number
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export function buildInterestDescription(periodMonth: number, periodYear: number): string {
  const monthName = MONTH_NAMES[periodMonth - 1] ?? String(periodMonth)
  return `${monthName} ${periodYear} gecikme faizi`
}

export function getActivePolicy(calculationDate: string): InterestPolicy | null {
  const db = getDatabase()
  const policy = db
    .prepare(
      `
      SELECT *
      FROM interest_policies
      WHERE is_active = 1
        AND monthly_rate > 0
        AND start_date <= ?
        AND end_date >= ?
      ORDER BY start_date DESC, id DESC
      LIMIT 1
    `
    )
    .get(calculationDate, calculationDate) as InterestPolicy | undefined

  return policy ?? null
}

function hasExistingInterest(
  relatedLedgerEntryId: number,
  interestPeriodYear: number,
  interestPeriodMonth: number
): boolean {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT id FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND period_year = ?
        AND period_month = ?
        AND COALESCE(is_deleted, 0) = 0
      LIMIT 1
    `
    )
    .get(relatedLedgerEntryId, interestPeriodYear, interestPeriodMonth)

  return !!row
}

function getAccrualDebts(): RawAccrualDebt[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT
        le.id AS ledger_entry_id,
        le.partner_id,
        p.partner_no,
        p.full_name,
        le.period_year AS accrual_period_year,
        le.period_month AS accrual_period_month,
        COALESCE(
          a.due_date,
          le.due_date,
          CASE WHEN le.entry_type = 'Aidat Tahakkuku' THEN le.entry_date ELSE NULL END
        ) AS due_date,
        le.debit AS principal_amount,
        COALESCE((
          SELECT SUM(pa.allocated_amount)
          FROM payment_allocations pa
          INNER JOIN payments pay ON pay.id = pa.payment_id
          WHERE pa.debit_ledger_entry_id = le.id
            AND COALESCE(pay.is_cancelled, 0) = 0
        ), 0) AS paid_amount
      FROM ledger_entries le
      INNER JOIN partners p ON p.id = le.partner_id
      LEFT JOIN accruals a ON le.source_type = 'accrual' AND le.source_id = a.id
      WHERE ${INTEREST_ELIGIBLE_DEBT_SQL}
      ORDER BY p.partner_no, le.period_year, le.period_month, le.id
    `
    )
    .all() as RawAccrualDebt[]
}

function evaluateRow(
  debt: RawAccrualDebt,
  policy: InterestPolicy | null,
  calculationDate: string,
  interestPeriodYear: number,
  interestPeriodMonth: number
): InterestPreviewRow {
  const remaining = roundMoney(debt.principal_amount - debt.paid_amount)
  const rate = policy?.monthly_rate ?? 0

  let status: InterestPreviewStatus = STATUS_APPLICABLE
  let calculatedInterest = 0

  if (!policy || policy.is_active !== 1 || rate <= 0) {
    status = STATUS_NO_POLICY
  } else if (remaining <= EPSILON) {
    status = 'Tamamen ödenmiş'
  } else if (!debt.due_date) {
    status = 'Son ödeme tarihi tanımlı değil'
  } else if (debt.due_date >= calculationDate) {
    status = 'Son ödeme tarihi geçmemiş'
  } else if (hasExistingInterest(debt.ledger_entry_id, interestPeriodYear, interestPeriodMonth)) {
    status = STATUS_ALREADY
  } else {
    calculatedInterest = roundMoney((remaining * rate) / 100)
    status = STATUS_APPLICABLE
  }

  return {
    partner_id: debt.partner_id,
    partner_no: debt.partner_no,
    full_name: debt.full_name,
    accrual_period_year: debt.accrual_period_year,
    accrual_period_month: debt.accrual_period_month,
    due_date: debt.due_date,
    principal_amount: roundMoney(debt.principal_amount),
    paid_amount: roundMoney(debt.paid_amount),
    remaining_principal: remaining,
    interest_rate: rate,
    calculated_interest: calculatedInterest,
    related_ledger_entry_id: debt.ledger_entry_id,
    status
  }
}

function buildSummary(
  rows: InterestPreviewRow[],
  policy: InterestPolicy | null
): InterestPreviewSummary {
  const applicable = rows.filter((r) => r.status === STATUS_APPLICABLE)
  const alreadyCount = rows.filter((r) => r.status === STATUS_ALREADY).length
  const partnerIds = new Set(applicable.map((r) => r.partner_id))

  return {
    policy,
    partner_count: partnerIds.size,
    accrual_count: applicable.length,
    total_remaining_principal: roundMoney(
      applicable.reduce((sum, r) => sum + r.remaining_principal, 0)
    ),
    monthly_rate: policy?.monthly_rate ?? 0,
    total_interest: roundMoney(applicable.reduce((sum, r) => sum + r.calculated_interest, 0)),
    already_interest_count: alreadyCount,
    applicable_count: applicable.length,
    skipped_count: rows.length - applicable.length
  }
}

export function preview(
  periodYear: number,
  periodMonth: number,
  calculationDate: string
): InterestPreviewResult {
  const policy = getActivePolicy(calculationDate)
  const debts = getAccrualDebts()
  const rows = debts.map((debt) =>
    evaluateRow(debt, policy, calculationDate, periodYear, periodMonth)
  )

  return {
    summary: buildSummary(rows, policy),
    rows
  }
}

export function createRun(payload: InterestRunPayload): InterestRunResult {
  const previewResult = preview(payload.period_year, payload.period_month, payload.calculation_date)
  const policy = previewResult.summary.policy

  if (!policy) {
    throw new Error('Bu hesaplama tarihi için aktif faiz politikası bulunamadı')
  }

  const applicable = previewResult.rows.filter((r) => r.status === STATUS_APPLICABLE)

  if (applicable.length === 0) {
    throw new Error('İşlenecek faiz kaydı bulunamadı')
  }

  const description =
    payload.description?.trim() ||
    buildInterestDescription(payload.period_month, payload.period_year)

  const totalPrincipal = roundMoney(
    applicable.reduce((sum, r) => sum + r.remaining_principal, 0)
  )
  const totalInterest = roundMoney(
    applicable.reduce((sum, r) => sum + r.calculated_interest, 0)
  )
  const partnerIds = new Set(applicable.map((r) => r.partner_id))

  const db = getDatabase()

  const insertRun = db.prepare(`
    INSERT INTO interest_runs (
      period_year, period_month, calculation_date, policy_id, interest_rate,
      total_principal, total_interest, affected_partner_count, affected_debt_count,
      range_start_date, range_end_date, description
    ) VALUES (
      @period_year, @period_month, @calculation_date, @policy_id, @interest_rate,
      @total_principal, @total_interest, @affected_partner_count, @affected_debt_count,
      @range_start_date, @range_end_date, @description
    )
  `)

  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id
    ) VALUES (
      @partner_id, @entry_date, 'Gecikme Faizi', @description, @debit, 0,
      @period_year, @period_month, @interest_rate, @principal_amount, @calculation_date,
      @source_id, 'interest_run', @related_ledger_entry_id
    )
  `)

  const transaction = db.transaction(() => {
    const runResult = insertRun.run({
      period_year: payload.period_year,
      period_month: payload.period_month,
      calculation_date: payload.calculation_date,
      policy_id: policy.id,
      interest_rate: policy.monthly_rate,
      total_principal: totalPrincipal,
      total_interest: totalInterest,
      affected_partner_count: partnerIds.size,
      affected_debt_count: applicable.length,
      range_start_date: null,
      range_end_date: null,
      description
    })

    const runId = Number(runResult.lastInsertRowid)

    for (const row of applicable) {
      const rowDescription = buildInterestEntryDescription(
        row.accrual_period_year,
        row.accrual_period_month,
        payload.period_year,
        payload.period_month
      )
      insertLedger.run({
        partner_id: row.partner_id,
        entry_date: payload.calculation_date,
        description: rowDescription,
        debit: row.calculated_interest,
        period_year: payload.period_year,
        period_month: payload.period_month,
        interest_rate: policy.monthly_rate,
        principal_amount: row.remaining_principal,
        calculation_date: payload.calculation_date,
        source_id: runId,
        related_ledger_entry_id: row.related_ledger_entry_id
      })
    }

    return runId
  })

  const runId = transaction()

  return {
    run_id: runId,
    processed_partner_count: partnerIds.size,
    processed_accrual_count: applicable.length,
    total_principal: totalPrincipal,
    total_interest: totalInterest,
    skipped_count: previewResult.summary.skipped_count,
    message: `${partnerIds.size} ortağa ${applicable.length} tahakkuk için toplam ${totalInterest.toFixed(2)} ₺ gecikme faizi işlendi.`
  }
}

export function listRuns(filters: InterestRunListFilters = {}): InterestRun[] {
  const db = getDatabase()
  let sql = 'SELECT * FROM interest_runs WHERE 1=1'
  const params: Record<string, unknown> = {}

  if (filters.period_year) {
    sql += ' AND period_year = @period_year'
    params.period_year = filters.period_year
  }
  if (filters.period_month) {
    sql += ' AND period_month = @period_month'
    params.period_month = filters.period_month
  }

  sql += ' ORDER BY period_year DESC, period_month DESC, calculation_date DESC, id DESC'

  return db.prepare(sql).all(params) as InterestRun[]
}

export function getRunDetail(runId: number): InterestRunDetail {
  const db = getDatabase()

  const run = db.prepare('SELECT * FROM interest_runs WHERE id = ?').get(runId) as
    | InterestRun
    | undefined

  if (!run) throw new Error('Faiz işlem kaydı bulunamadı')

  const policy = db
    .prepare('SELECT * FROM interest_policies WHERE id = ?')
    .get(run.policy_id) as InterestPolicy | undefined

  const items = db
    .prepare(
      `
      SELECT
        le.id AS ledger_entry_id,
        le.partner_id,
        p.partner_no,
        p.full_name,
        src.period_year AS accrual_period_year,
        src.period_month AS accrual_period_month,
        le.related_ledger_entry_id,
        le.principal_amount AS remaining_principal,
        src.debit AS principal_amount,
        le.interest_rate,
        le.debit AS interest_amount,
        le.description
      FROM ledger_entries le
      INNER JOIN partners p ON p.id = le.partner_id
      LEFT JOIN ledger_entries src ON src.id = le.related_ledger_entry_id
      WHERE le.source_type = 'interest_run' AND le.source_id = ?
      ORDER BY p.partner_no, src.period_year, src.period_month
    `
    )
    .all(runId) as InterestRunDetailItem[]

  return {
    run,
    policy: policy ?? null,
    items
  }
}

export function listByPartner(partnerId: number): PartnerInterestEntry[] {
  const db = getDatabase()
  const rows = db
    .prepare(
      `
      SELECT
        le.*,
        src.period_year AS accrual_period_year,
        src.period_month AS accrual_period_month
      FROM ledger_entries le
      LEFT JOIN ledger_entries src ON src.id = le.related_ledger_entry_id
      WHERE le.partner_id = ? AND le.entry_type = 'Gecikme Faizi'
        AND COALESCE(le.is_deleted, 0) = 0
      ORDER BY le.entry_date DESC, le.id DESC
    `
    )
    .all(partnerId) as PartnerInterestEntry[]

  return rows.map((entry) => {
    if (
      entry.accrual_period_year &&
      entry.accrual_period_month &&
      entry.period_year &&
      entry.period_month
    ) {
      return {
        ...entry,
        description: buildInterestEntryDescription(
          entry.accrual_period_year,
          entry.accrual_period_month,
          entry.period_year,
          entry.period_month
        )
      }
    }
    return entry
  })
}

export function countInterestForPeriod(periodYear: number, periodMonth: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count FROM interest_runs WHERE period_year = ? AND period_month = ?`
    )
    .get(periodYear, periodMonth) as { count: number }

  return row.count
}

export function listPolicies(): InterestPolicy[] {
  const db = getDatabase()
  return db
    .prepare('SELECT * FROM interest_policies ORDER BY start_date DESC, id DESC')
    .all() as InterestPolicy[]
}

export function createPolicy(input: {
  start_date: string
  end_date: string
  is_active: number
  monthly_rate: number
  decision_description?: string | null
  decision_date: string
}): InterestPolicy {
  if (input.start_date > input.end_date) {
    throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz')
  }
  assertNoPolicyOverlap(input.start_date, input.end_date)

  const db = getDatabase()
  const result = db
    .prepare(
      `
      INSERT INTO interest_policies (
        start_date, end_date, is_active, monthly_rate, decision_description, decision_date
      ) VALUES (
        @start_date, @end_date, @is_active, @monthly_rate, @decision_description, @decision_date
      )
    `
    )
    .run({
      start_date: input.start_date,
      end_date: input.end_date,
      is_active: input.is_active,
      monthly_rate: input.monthly_rate,
      decision_description: input.decision_description ?? null,
      decision_date: input.decision_date
    })

  const policy = db
    .prepare('SELECT * FROM interest_policies WHERE id = ?')
    .get(result.lastInsertRowid) as InterestPolicy

  return policy
}

export function updatePolicy(
  id: number,
  input: {
    start_date: string
    end_date: string
    is_active: number
    monthly_rate: number
    decision_description?: string | null
    decision_date: string
  }
): InterestPolicy {
  const db = getDatabase()
  const existing = db.prepare('SELECT id FROM interest_policies WHERE id = ?').get(id)
  if (!existing) throw new Error('Faiz kararı bulunamadı')

  if (input.start_date > input.end_date) {
    throw new Error('Başlangıç tarihi bitiş tarihinden sonra olamaz')
  }
  assertNoPolicyOverlap(input.start_date, input.end_date, id)

  db.prepare(
    `
    UPDATE interest_policies SET
      start_date = @start_date,
      end_date = @end_date,
      is_active = @is_active,
      monthly_rate = @monthly_rate,
      decision_description = @decision_description,
      decision_date = @decision_date
    WHERE id = @id
  `
  ).run({
    id,
    start_date: input.start_date,
    end_date: input.end_date,
    is_active: input.is_active,
    monthly_rate: input.monthly_rate,
    decision_description: input.decision_description ?? null,
    decision_date: input.decision_date
  })

  return db.prepare('SELECT * FROM interest_policies WHERE id = ?').get(id) as InterestPolicy
}

export function setPolicyActive(id: number, isActive: number): InterestPolicy {
  const db = getDatabase()
  const existing = db.prepare('SELECT id FROM interest_policies WHERE id = ?').get(id)
  if (!existing) throw new Error('Faiz kararı bulunamadı')

  db.prepare('UPDATE interest_policies SET is_active = ? WHERE id = ?').run(isActive, id)
  return db.prepare('SELECT * FROM interest_policies WHERE id = ?').get(id) as InterestPolicy
}

export function deletePolicy(id: number): void {
  const db = getDatabase()
  const existing = db.prepare('SELECT id FROM interest_policies WHERE id = ?').get(id)
  if (!existing) throw new Error('Faiz kararı bulunamadı')

  const used = db.prepare('SELECT id FROM interest_runs WHERE policy_id = ? LIMIT 1').get(id)
  if (used) {
    throw new Error(
      'Bu faiz kararı geçmiş faiz işlemlerinde kullanıldığı için silinemez. Pasif yapabilirsiniz.'
    )
  }

  db.prepare('DELETE FROM interest_policies WHERE id = ?').run(id)
}

export function createYearlyPolicy(input: {
  year: number
  monthly_rate: number
  is_active: number
  decision_date: string
  decision_description?: string | null
}): InterestPolicy {
  const startDate = `${input.year}-01-01`
  const endDate = `${input.year}-12-31`
  const rate = input.is_active ? input.monthly_rate : 0
  const description =
    input.decision_description?.trim() ||
    `${input.year} Yönetim Kurulu Kararı - Aylık %${rate}`

  return createPolicy({
    start_date: startDate,
    end_date: endDate,
    is_active: input.is_active,
    monthly_rate: rate,
    decision_date: input.decision_date,
    decision_description: description
  })
}

export function createYearPoliciesForYears(input: {
  years: number[]
  monthly_rate?: number
  is_active?: number
  description_prefix?: string | null
}): { created_count: number; skipped_years: number[]; message: string } {
  const monthlyRate = input.monthly_rate ?? 5
  const isActive = input.is_active ?? 1
  const today = new Date().toISOString().slice(0, 10)
  const skippedYears: number[] = []
  let createdCount = 0
  const uniqueYears = [...new Set(input.years)].sort((a, b) => a - b)

  for (const year of uniqueYears) {
    if (yearHasPolicy(year)) {
      skippedYears.push(year)
      continue
    }

    const prefix = input.description_prefix?.trim()
    createYearlyPolicy({
      year,
      monthly_rate: monthlyRate,
      is_active: isActive,
      decision_date: today,
      decision_description:
        prefix != null && prefix.length > 0
          ? `${prefix} — ${year} Yönetim Kurulu Kararı - Aylık %${monthlyRate}`
          : undefined
    })
    createdCount += 1
  }

  if (createdCount === 0) {
    throw new Error('Seçilen yılların tamamında zaten faiz kararı bulunuyor.')
  }

  return {
    created_count: createdCount,
    skipped_years: skippedYears,
    message: `${createdCount} yıllık faiz kararı eklendi.${
      skippedYears.length > 0 ? ` Atlanan yıllar: ${skippedYears.join(', ')}.` : ''
    }`
  }
}

export function createBulkYearPolicies(input: {
  start_year: number
  end_year: number
  monthly_rate?: number
  is_active?: number
}): { created_count: number; skipped_years: number[]; message: string } {
  if (input.start_year > input.end_year) {
    throw new Error('Başlangıç yılı bitiş yılından büyük olamaz')
  }

  const years: number[] = []
  for (let year = input.start_year; year <= input.end_year; year += 1) {
    years.push(year)
  }

  return createYearPoliciesForYears({
    years,
    monthly_rate: input.monthly_rate,
    is_active: input.is_active
  })
}

export function seedDefaultPolicyIfEmpty(): void {
  const db = getDatabase()
  const row = db.prepare('SELECT COUNT(*) AS count FROM interest_policies').get() as {
    count: number
  }

  if (row.count > 0) return

  const year = new Date().getFullYear()
  createPolicy({
    start_date: `${year}-01-01`,
    end_date: `${year}-12-31`,
    is_active: 1,
    monthly_rate: 5,
    decision_description: `${year} Yönetim Kurulu Kararı - Aylık %5`,
    decision_date: `${year}-01-01`
  })
}

interface PaymentAllocationRow {
  allocated_amount: number
  payment_date: string
}

function loadPaymentAllocations(ledgerEntryId: number): PaymentAllocationRow[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT pa.allocated_amount, pay.payment_date
      FROM payment_allocations pa
      INNER JOIN payments pay ON pay.id = pa.payment_id
      WHERE pa.debit_ledger_entry_id = ?
        AND COALESCE(pay.is_cancelled, 0) = 0
      ORDER BY pay.payment_date, pay.id
    `
    )
    .all(ledgerEntryId) as PaymentAllocationRow[]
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

function periodFromDate(dateStr: string): { year: number; month: number } {
  const [yearStr, monthStr] = dateStr.split('-')
  return { year: Number(yearStr), month: Number(monthStr) }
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

function policyForMonth(year: number, month: number): InterestPolicy | null {
  const lastDay = new Date(year, month, 0).getDate()
  const refDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return getActivePolicy(refDate)
}

function getAccrualDebtByLedgerEntry(
  ledgerEntryId: number,
  partnerId?: number
): (RawAccrualDebt & { entry_type: string; entry_date: string; description: string | null }) | null {
  const db = getDatabase()
  const params: unknown[] = [ledgerEntryId]
  let partnerClause = ''
  if (partnerId) {
    partnerClause = ' AND le.partner_id = ?'
    params.push(partnerId)
  }

  return (
    db
      .prepare(
        `
        SELECT
          le.id AS ledger_entry_id,
          le.partner_id,
          p.partner_no,
          p.full_name,
          le.period_year AS accrual_period_year,
          le.period_month AS accrual_period_month,
          COALESCE(
            a.due_date,
            le.due_date,
            CASE WHEN le.entry_type = 'Aidat Tahakkuku' THEN le.entry_date ELSE NULL END
          ) AS due_date,
          le.debit AS principal_amount,
          COALESCE((
            SELECT SUM(pa.allocated_amount)
            FROM payment_allocations pa
            INNER JOIN payments pay ON pay.id = pa.payment_id
            WHERE pa.debit_ledger_entry_id = le.id
              AND COALESCE(pay.is_cancelled, 0) = 0
          ), 0) AS paid_amount,
          le.entry_type,
          le.entry_date,
          le.description
        FROM ledger_entries le
        INNER JOIN partners p ON p.id = le.partner_id
        LEFT JOIN accruals a ON le.source_type = 'accrual' AND le.source_id = a.id
        WHERE ${INTEREST_ELIGIBLE_DEBT_SQL}
          AND le.id = ?
          ${partnerClause}
      `
      )
      .get(...params) as
      | (RawAccrualDebt & { entry_type: string; entry_date: string; description: string | null })
      | undefined
  ) ?? null
}

function buildHistoricalInterestRows(
  debt: RawAccrualDebt & { entry_type: string },
  endDate: string
): HistoricalInterestPreviewRow[] {
  if (!debt.due_date) {
    throw new Error('Seçilen borç için son ödeme tarihi tanımlı değil')
  }

  const start = firstInterestPeriod(debt.due_date)
  const end = periodFromDate(endDate)
  if (
    end.year < start.year ||
    (end.year === start.year && end.month < start.month)
  ) {
    throw new Error('Bitiş tarihi, son ödeme tarihinden sonraki ilk faiz ayından önce olamaz')
  }

  const allocations = loadPaymentAllocations(debt.ledger_entry_id)
  const rows: HistoricalInterestPreviewRow[] = []

  for (const period of iterateMonths(start.year, start.month, end.year, end.month)) {
    const cutoff = cutoffDateBeforeInterestMonth(period.year, period.month)
    const paidUntilMonth = paidUntilDate(allocations, cutoff)
    const remaining = roundMoney(debt.principal_amount - paidUntilMonth)
    const policy = policyForMonth(period.year, period.month)
    const rate = policy?.monthly_rate ?? 0

    let status: InterestPreviewStatus = STATUS_APPLICABLE
    let calculatedInterest = 0

    if (remaining <= EPSILON) {
      status = 'Tamamen ödenmiş'
    } else if (hasExistingInterest(debt.ledger_entry_id, period.year, period.month)) {
      status = STATUS_ALREADY
    } else if (!policy || policy.is_active !== 1 || rate <= 0) {
      status = STATUS_NO_POLICY
    } else {
      calculatedInterest = roundMoney((remaining * rate) / 100)
      status = STATUS_APPLICABLE
    }

    rows.push({
      interest_period_year: period.year,
      interest_period_month: period.month,
      principal_amount: roundMoney(debt.principal_amount),
      paid_until_month: paidUntilMonth,
      remaining_principal: remaining,
      interest_rate: rate,
      calculated_interest: calculatedInterest,
      status
    })
  }

  return rows
}

export function listPartnerAccrualDebts(partnerId: number): PartnerAccrualDebtOption[] {
  const db = getDatabase()
  const rows = db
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
        le.entry_date,
        le.debit AS principal_amount,
        COALESCE((
          SELECT SUM(pa.allocated_amount)
          FROM payment_allocations pa
          INNER JOIN payments pay ON pay.id = pa.payment_id
          WHERE pa.debit_ledger_entry_id = le.id
            AND COALESCE(pay.is_cancelled, 0) = 0
        ), 0) AS paid_amount,
        le.description
      FROM ledger_entries le
      LEFT JOIN accruals a ON le.source_type = 'accrual' AND le.source_id = a.id
      WHERE le.partner_id = ?
        AND ${INTEREST_ELIGIBLE_DEBT_SQL}
      ORDER BY le.period_year DESC, le.period_month DESC, le.entry_date DESC, le.id DESC
    `
    )
    .all(partnerId) as Array<{
    ledger_entry_id: number
    entry_type: PartnerAccrualDebtOption['entry_type']
    accrual_period_year: number | null
    accrual_period_month: number | null
    due_date: string | null
    entry_date: string
    principal_amount: number
    paid_amount: number
    description: string | null
  }>

  return rows.map((row) => ({
    ...row,
    principal_amount: roundMoney(row.principal_amount),
    paid_amount: roundMoney(row.paid_amount),
    remaining_principal: roundMoney(row.principal_amount - row.paid_amount)
  }))
}

export function previewHistoricalInterest(
  payload: HistoricalInterestPayload
): HistoricalInterestPreviewResult {
  const debt = getAccrualDebtByLedgerEntry(payload.ledger_entry_id, payload.partner_id)
  if (!debt) throw new Error('Ana borç kaydı bulunamadı veya faiz hesabına uygun değil')
  if (!debt.due_date) throw new Error('Son ödeme tarihi tanımlı olmayan borca geçmiş faiz hesaplanamaz')

  const rows = buildHistoricalInterestRows(debt, payload.end_date)
  const applicable = rows.filter((row) => row.status === STATUS_APPLICABLE)
  const totalInterest = roundMoney(applicable.reduce((sum, row) => sum + row.calculated_interest, 0))
  const principalAmount = roundMoney(debt.principal_amount)
  const noPolicyRows = rows.filter((row) => row.status === STATUS_NO_POLICY)
  const missingPolicyCount = noPolicyRows.filter((row) => row.remaining_principal > EPSILON).length
  const missingPolicyRanges = mergeMissingPolicyRanges(rows)
  const missingPolicyYears = extractMissingYears(rows)
  const missingPolicyPeriodLabel =
    missingPolicyRanges.length > 0
      ? missingPolicyRanges.map((range) => range.label).join('; ')
      : null
  const policyGapWarning = buildHistoricalPolicyGapWarning(
    rows.length,
    applicable.length,
    missingPolicyCount
  )

  return {
    ledger_entry_id: debt.ledger_entry_id,
    partner_id: debt.partner_id,
    partner_no: debt.partner_no,
    full_name: debt.full_name,
    accrual_period_year: debt.accrual_period_year,
    accrual_period_month: debt.accrual_period_month,
    due_date: debt.due_date,
    end_date: payload.end_date,
    principal_amount: principalAmount,
    total_debt: roundMoney(principalAmount + totalInterest),
    policy_warning: policyGapWarning,
    policy_gap_warning: policyGapWarning,
    missing_policy_period_label: missingPolicyPeriodLabel,
    missing_policy_ranges: missingPolicyRanges,
    missing_policy_years: missingPolicyYears,
    help_text: HISTORICAL_HELP_TEXT,
    rows,
    summary: {
      applicable_count: applicable.length,
      skipped_count: rows.length - applicable.length,
      total_months: rows.length,
      missing_policy_count: missingPolicyCount,
      total_interest: totalInterest,
      avg_remaining_principal:
        applicable.length > 0
          ? roundMoney(
              applicable.reduce((sum, row) => sum + row.remaining_principal, 0) / applicable.length
            )
          : 0
    }
  }
}

export function createMissingPoliciesForHistoricalPreview(
  payload: HistoricalInterestPayload & { monthly_rate?: number }
): { created_count: number; message: string } {
  const preview = previewHistoricalInterest(payload)
  const monthlyRate = payload.monthly_rate ?? 5

  if (preview.missing_policy_years.length === 0) {
    throw new Error('Eksik faiz kararı bulunan yıl yok')
  }

  const today = new Date().toISOString().slice(0, 10)
  const result = createYearPoliciesForYears({
    years: preview.missing_policy_years,
    monthly_rate: monthlyRate,
    is_active: 1,
    description_prefix: 'Geçmiş gecikme faizi'
  })

  return {
    created_count: result.created_count,
    message: result.message
  }
}

export function applyHistoricalInterest(
  payload: HistoricalInterestPayload
): HistoricalInterestApplyResult {
  const preview = previewHistoricalInterest(payload)
  const applicable = preview.rows.filter((row) => row.status === STATUS_APPLICABLE)

  if (applicable.length === 0) {
    throw new Error('İşlenecek geçmiş dönem faiz kaydı bulunamadı')
  }

  const debt = getAccrualDebtByLedgerEntry(payload.ledger_entry_id, payload.partner_id)
  if (!debt) throw new Error('Ana borç kaydı bulunamadı')

  const endPeriod = periodFromDate(payload.end_date)
  const lastApplicable = applicable[applicable.length - 1]
  const refPolicy = policyForMonth(
    lastApplicable.interest_period_year,
    lastApplicable.interest_period_month
  )
  if (!refPolicy) {
    throw new Error('İşlenecek faiz ayları için aktif faiz politikası bulunamadı')
  }

  const description =
    payload.description?.trim() ||
    `Geçmiş dönem faiz — ${String(debt.accrual_period_month).padStart(2, '0')}/${debt.accrual_period_year} tahakkuk`

  const totalInterest = roundMoney(applicable.reduce((sum, row) => sum + row.calculated_interest, 0))
  const totalPrincipal = roundMoney(
    applicable.reduce((sum, row) => sum + row.remaining_principal, 0)
  )

  const db = getDatabase()
  const insertRun = db.prepare(`
    INSERT INTO interest_runs (
      period_year, period_month, calculation_date, policy_id, interest_rate,
      total_principal, total_interest, affected_partner_count, affected_debt_count,
      range_start_date, range_end_date, description
    ) VALUES (
      @period_year, @period_month, @calculation_date, @policy_id, @interest_rate,
      @total_principal, @total_interest, @affected_partner_count, @affected_debt_count,
      @range_start_date, @range_end_date, @description
    )
  `)

  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id
    ) VALUES (
      @partner_id, @entry_date, 'Gecikme Faizi', @description, @debit, 0,
      @period_year, @period_month, @interest_rate, @principal_amount, @calculation_date,
      @source_id, 'interest_run', @related_ledger_entry_id
    )
  `)

  const runId = db.transaction(() => {
    const runResult = insertRun.run({
      period_year: endPeriod.year,
      period_month: endPeriod.month,
      calculation_date: payload.end_date,
      policy_id: refPolicy.id,
      interest_rate: refPolicy.monthly_rate,
      total_principal: totalPrincipal,
      total_interest: totalInterest,
      affected_partner_count: 1,
      affected_debt_count: 1,
      range_start_date: null,
      range_end_date: payload.end_date,
      description
    })

    const newRunId = Number(runResult.lastInsertRowid)

    for (const row of applicable) {
      insertLedger.run({
        partner_id: debt.partner_id,
        entry_date: payload.end_date,
        description: buildInterestEntryDescription(
          debt.accrual_period_year,
          debt.accrual_period_month,
          row.interest_period_year,
          row.interest_period_month
        ),
        debit: row.calculated_interest,
        period_year: row.interest_period_year,
        period_month: row.interest_period_month,
        interest_rate: row.interest_rate,
        principal_amount: row.remaining_principal,
        calculation_date: payload.end_date,
        source_id: newRunId,
        related_ledger_entry_id: debt.ledger_entry_id
      })
    }

    return newRunId
  })()

  return {
    run_id: runId,
    processed_count: applicable.length,
    total_interest: totalInterest,
    total_principal: totalPrincipal,
    skipped_count: preview.summary.skipped_count,
    message: `${applicable.length} ay için toplam ${totalInterest.toFixed(2)} ₺ geçmiş dönem faizi işlendi.`
  }
}

function monthCode(year: number, month: number): number {
  return year * 100 + month
}

function buildRangeInterestForDebt(
  debt: RawAccrualDebt,
  startDate: string,
  endDate: string,
  monthlyRate: number
): { row: RangeInterestPreviewRow; months: RangeInterestMonthDetail[] } {
  const rangeStart = periodFromDate(startDate)
  const rangeEnd = periodFromDate(endDate)
  const remainingNow = roundMoney(debt.principal_amount - debt.paid_amount)
  const principalAmount = roundMoney(debt.principal_amount)
  const paidAmount = roundMoney(debt.paid_amount)

  const baseRow = {
    partner_id: debt.partner_id,
    partner_no: debt.partner_no,
    full_name: debt.full_name,
    accrual_period_year: debt.accrual_period_year,
    accrual_period_month: debt.accrual_period_month,
    due_date: debt.due_date,
    principal_amount: principalAmount,
    paid_amount: paidAmount,
    remaining_principal: remainingNow,
    interest_rate: monthlyRate,
    related_ledger_entry_id: debt.ledger_entry_id
  }

  if (!debt.due_date) {
    return {
      row: {
        ...baseRow,
        interest_month_count: 0,
        calculated_interest: 0,
        status: 'Son ödeme tarihi tanımlı değil'
      },
      months: []
    }
  }

  if (remainingNow <= EPSILON) {
    return {
      row: {
        ...baseRow,
        interest_month_count: 0,
        calculated_interest: 0,
        status: 'Tamamen ödenmiş'
      },
      months: []
    }
  }

  if (debt.due_date > endDate) {
    return {
      row: {
        ...baseRow,
        interest_month_count: 0,
        calculated_interest: 0,
        status: 'Vadesi geçmemiş'
      },
      months: []
    }
  }

  const firstPeriod = firstInterestPeriod(debt.due_date)
  const allocations = loadPaymentAllocations(debt.ledger_entry_id)
  const months: RangeInterestMonthDetail[] = []
  let alreadyCount = 0
  let skippedInRange = 0

  for (const period of iterateMonths(
    rangeStart.year,
    rangeStart.month,
    rangeEnd.year,
    rangeEnd.month
  )) {
    if (monthCode(period.year, period.month) < monthCode(firstPeriod.year, firstPeriod.month)) {
      skippedInRange += 1
      continue
    }

    const cutoff = cutoffDateBeforeInterestMonth(period.year, period.month)
    const paidUntilMonth = paidUntilDate(allocations, cutoff)
    const remaining = roundMoney(debt.principal_amount - paidUntilMonth)

    if (remaining <= EPSILON) {
      break
    }

    if (hasExistingInterest(debt.ledger_entry_id, period.year, period.month)) {
      alreadyCount += 1
      continue
    }

    if (monthlyRate <= 0) {
      skippedInRange += 1
      continue
    }

    const calculatedInterest = roundMoney((remaining * monthlyRate) / 100)
    months.push({
      interest_period_year: period.year,
      interest_period_month: period.month,
      remaining_principal: remaining,
      calculated_interest: calculatedInterest
    })
  }

  const totalInterest = roundMoney(months.reduce((sum, row) => sum + row.calculated_interest, 0))

  let status: RangeInterestStatus = 'Bu aralıkta faiz yok'
  if (months.length > 0) {
    status = STATUS_RANGE_APPLICABLE
  } else if (alreadyCount > 0) {
    status = 'Daha önce işlenmiş'
  } else if (skippedInRange > 0 && monthCode(firstPeriod.year, firstPeriod.month) > monthCode(rangeEnd.year, rangeEnd.month)) {
    status = 'Bu aralıkta faiz yok'
  }

  return {
    row: {
      ...baseRow,
      interest_month_count: months.length,
      calculated_interest: totalInterest,
      status
    },
    months
  }
}

function buildRangeInterestDescription(
  startDate: string,
  endDate: string,
  monthlyRate: number
): string {
  return `${formatDate(startDate)} - ${formatDate(endDate)} arası aylık %${monthlyRate} gecikme faizi`
}

function ensurePolicyForRange(payload: RangeInterestPayload): InterestPolicy {
  const today = new Date().toISOString().slice(0, 10)
  const description =
    payload.description?.trim() ||
    buildRangeInterestDescription(payload.start_date, payload.end_date, payload.monthly_rate)
  const overlaps = findOverlappingPolicies(payload.start_date, payload.end_date)

  if (overlaps.length > 0) {
    const existing = overlaps[0]
    return updatePolicy(existing.id, {
      start_date: existing.start_date,
      end_date: existing.end_date,
      is_active: 1,
      monthly_rate: payload.monthly_rate,
      decision_date: today,
      decision_description: description
    })
  }

  return createPolicy({
    start_date: payload.start_date,
    end_date: payload.end_date,
    is_active: 1,
    monthly_rate: payload.monthly_rate,
    decision_date: today,
    decision_description: description
  })
}

export function saveRangeInterestPolicy(
  payload: RangeInterestPayload
): SaveRangeInterestPolicyResult {
  validateRangeInterestPayload(payload)

  const description =
    payload.description?.trim() ||
    buildRangeInterestDescription(payload.start_date, payload.end_date, payload.monthly_rate)
  const today = new Date().toISOString().slice(0, 10)

  const policy = createPolicy({
    start_date: payload.start_date,
    end_date: payload.end_date,
    is_active: 1,
    monthly_rate: payload.monthly_rate,
    decision_date: today,
    decision_description: description
  })

  return {
    policy,
    message: 'Faiz kararı kaydedildi.'
  }
}

export function previewRangeInterest(payload: RangeInterestPayload): RangeInterestPreviewResult {
  validateRangeInterestPayload(payload)
  const debts = getAccrualDebts()
  const rows: RangeInterestPreviewRow[] = []

  for (const debt of debts) {
    const { row } = buildRangeInterestForDebt(
      debt,
      payload.start_date,
      payload.end_date,
      payload.monthly_rate
    )
    rows.push(row)
  }

  const applicable = rows.filter((row) => row.status === STATUS_RANGE_APPLICABLE)
  const partnerIds = new Set(applicable.map((row) => row.partner_id))
  const totalInterest = roundMoney(applicable.reduce((sum, row) => sum + row.calculated_interest, 0))
  const totalPrincipal = roundMoney(applicable.reduce((sum, row) => sum + row.remaining_principal, 0))

  const summary: RangeInterestPreviewSummary = {
    partner_count: partnerIds.size,
    debt_count: applicable.length,
    total_principal: totalPrincipal,
    total_interest: totalInterest,
    grand_total: roundMoney(totalPrincipal + totalInterest),
    skipped_count: rows.length - applicable.length,
    monthly_rate: payload.monthly_rate,
    start_date: payload.start_date,
    end_date: payload.end_date
  }

  return { summary, rows }
}

export function applyRangeInterest(payload: RangeInterestPayload): RangeInterestApplyResult {
  validateRangeInterestPayload(payload)

  const policy = ensurePolicyForRange(payload)
  const preview = previewRangeInterest(payload)
  const applicableRows = preview.rows.filter((row) => row.status === STATUS_RANGE_APPLICABLE)

  if (applicableRows.length === 0) {
    return {
      run_id: 0,
      policy_id: policy.id,
      processed_debt_count: 0,
      processed_month_count: 0,
      processed_partner_count: 0,
      total_principal: 0,
      total_interest: 0,
      skipped_count: preview.summary.skipped_count,
      message: 'Faiz kararı kaydedildi. Seçilen aralıkta uygulanacak faiz bulunamadı.'
    }
  }

  const description =
    payload.description?.trim() ||
    buildRangeInterestDescription(payload.start_date, payload.end_date, payload.monthly_rate)
  const endPeriod = periodFromDate(payload.end_date)

  const debtMap = new Map(getAccrualDebts().map((debt) => [debt.ledger_entry_id, debt]))
  const ledgerRows: Array<{
    debt: RawAccrualDebt
    month: RangeInterestMonthDetail
  }> = []

  for (const row of applicableRows) {
    const debt = debtMap.get(row.related_ledger_entry_id)
    if (!debt) continue
    const { months } = buildRangeInterestForDebt(
      debt,
      payload.start_date,
      payload.end_date,
      payload.monthly_rate
    )
    for (const month of months) {
      ledgerRows.push({ debt, month })
    }
  }

  if (ledgerRows.length === 0) {
    throw new Error('İşlenecek faiz kaydı bulunamadı')
  }

  const totalInterest = roundMoney(
    ledgerRows.reduce((sum, item) => sum + item.month.calculated_interest, 0)
  )
  const totalPrincipal = roundMoney(
    applicableRows.reduce((sum, row) => sum + row.remaining_principal, 0)
  )
  const partnerIds = new Set(applicableRows.map((row) => row.partner_id))

  const db = getDatabase()
  const insertRun = db.prepare(`
    INSERT INTO interest_runs (
      period_year, period_month, calculation_date, policy_id, interest_rate,
      total_principal, total_interest, affected_partner_count, affected_debt_count,
      range_start_date, range_end_date, description
    ) VALUES (
      @period_year, @period_month, @calculation_date, @policy_id, @interest_rate,
      @total_principal, @total_interest, @affected_partner_count, @affected_debt_count,
      @range_start_date, @range_end_date, @description
    )
  `)

  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id
    ) VALUES (
      @partner_id, @entry_date, 'Gecikme Faizi', @description, @debit, 0,
      @period_year, @period_month, @interest_rate, @principal_amount, @calculation_date,
      @source_id, 'interest_run', @related_ledger_entry_id
    )
  `)

  const runId = db.transaction(() => {
    const runResult = insertRun.run({
      period_year: endPeriod.year,
      period_month: endPeriod.month,
      calculation_date: payload.end_date,
      policy_id: policy.id,
      interest_rate: payload.monthly_rate,
      total_principal: totalPrincipal,
      total_interest: totalInterest,
      affected_partner_count: partnerIds.size,
      affected_debt_count: applicableRows.length,
      range_start_date: payload.start_date,
      range_end_date: payload.end_date,
      description
    })

    const newRunId = Number(runResult.lastInsertRowid)

    for (const item of ledgerRows) {
      const { debt, month } = item
      const parentDebtId = debt.ledger_entry_id

      insertLedger.run({
        partner_id: debt.partner_id,
        entry_date: payload.end_date,
        description: buildInterestEntryDescription(
          debt.accrual_period_year,
          debt.accrual_period_month,
          month.interest_period_year,
          month.interest_period_month
        ),
        debit: month.calculated_interest,
        period_year: month.interest_period_year,
        period_month: month.interest_period_month,
        interest_rate: payload.monthly_rate,
        principal_amount: month.remaining_principal,
        calculation_date: payload.end_date,
        source_id: newRunId,
        related_ledger_entry_id: parentDebtId
      })
    }

    return newRunId
  })()

  return {
    run_id: runId,
    policy_id: policy.id,
    processed_debt_count: applicableRows.length,
    processed_month_count: ledgerRows.length,
    processed_partner_count: partnerIds.size,
    total_principal: totalPrincipal,
    total_interest: totalInterest,
    skipped_count: preview.summary.skipped_count,
    message: `${partnerIds.size} ortak, ${applicableRows.length} borç ve ${ledgerRows.length} ay için toplam ${totalInterest.toFixed(2)} ₺ faiz uygulandı.`
  }
}

export interface AutoHistoricalInterestResult {
  applied: boolean
  processed_count: number
  total_interest: number
  missing_policy_count: number
  message: string
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

const AUTO_INTEREST_ENTRY_TYPES = new Set(['Geçmiş Aidat Borcu', 'Aidat Borcu', 'Aidat Tahakkuku'])

export function autoApplyHistoricalInterestForEntry(
  ledgerEntryId: number,
  partnerId: number,
  endDate?: string
): AutoHistoricalInterestResult {
  const calculationDate = endDate ?? todayISO()
  const debt = getAccrualDebtByLedgerEntry(ledgerEntryId, partnerId)

  if (!debt || !AUTO_INTEREST_ENTRY_TYPES.has(debt.entry_type)) {
    return {
      applied: false,
      processed_count: 0,
      total_interest: 0,
      missing_policy_count: 0,
      message: ''
    }
  }

  if (!debt.due_date || debt.due_date >= calculationDate) {
    return {
      applied: false,
      processed_count: 0,
      total_interest: 0,
      missing_policy_count: 0,
      message: ''
    }
  }

  let preview: HistoricalInterestPreviewResult
  try {
    preview = previewHistoricalInterest({
      partner_id: partnerId,
      ledger_entry_id: ledgerEntryId,
      end_date: calculationDate
    })
  } catch {
    return {
      applied: false,
      processed_count: 0,
      total_interest: 0,
      missing_policy_count: 0,
      message: 'Hareket kaydedildi. Bu borç için hesaplanacak gecikme faizi bulunamadı.'
    }
  }

  const applicable = preview.rows.filter((row) => row.status === STATUS_APPLICABLE)
  const missingPolicyCount = preview.summary.missing_policy_count

  if (applicable.length === 0) {
    return {
      applied: false,
      processed_count: 0,
      total_interest: 0,
      missing_policy_count: missingPolicyCount,
      message:
        missingPolicyCount > 0
          ? 'Hareket kaydedildi. Bazı aylar için faiz kararı bulunamadığı için bu aylara faiz hesaplanmadı.'
          : 'Hareket kaydedildi. Bu borç için hesaplanacak gecikme faizi bulunamadı.'
    }
  }

  try {
    const result = applyHistoricalInterest({
      partner_id: partnerId,
      ledger_entry_id: ledgerEntryId,
      end_date: calculationDate
    })

    return {
      applied: true,
      processed_count: result.processed_count,
      total_interest: result.total_interest,
      missing_policy_count: missingPolicyCount,
      message:
        missingPolicyCount > 0
          ? 'Hareket kaydedildi. Bazı aylar için faiz kararı bulunamadığı için eksik faiz hesaplanmış olabilir.'
          : 'Hareket kaydedildi. Gecikme faizi otomatik hesaplandı.'
    }
  } catch {
    return {
      applied: false,
      processed_count: 0,
      total_interest: 0,
      missing_policy_count: missingPolicyCount,
      message:
        missingPolicyCount > 0
          ? 'Hareket kaydedildi. Bazı aylar için faiz kararı bulunamadığı için bu aylara faiz hesaplanmadı.'
          : 'Hareket kaydedildi. Bu borç için hesaplanacak gecikme faizi bulunamadı.'
    }
  }
}

export function auditPartnerInterestLinks(partnerId: number): InterestLinkAuditResult {
  const db = getDatabase()
  const partner = db
    .prepare('SELECT id FROM partners WHERE id = ?')
    .get(partnerId) as { id: number } | undefined
  if (!partner) throw new Error('Ortak bulunamadı')
  return auditInterestLinks(db, partnerId)
}

export function repairPartnerInterestLinks(partnerId?: number): InterestLinkRepairResult {
  return repairInterestLinks(getDatabase(), partnerId)
}

export function cleanupPartnerInterestForRetest(
  payload: PartnerInterestCleanupPayload
): PartnerInterestCleanupResult {
  requireAdmin()

  const db = getDatabase()
  const partner = db
    .prepare('SELECT id, partner_no FROM partners WHERE id = ?')
    .get(payload.partner_id) as { id: number; partner_no: string } | undefined

  if (!partner) throw new Error('Ortak bulunamadı')

  const confirmNo = payload.confirm_partner_no.trim()
  if (confirmNo !== partner.partner_no) {
    throw new Error('Onay için ortak numarası eşleşmiyor')
  }

  if (!payload.reason?.trim()) {
    throw new Error('Temizlik nedeni zorunludur')
  }

  const dryRun = payload.dry_run === true
  const auditBefore = auditInterestLinks(db, payload.partner_id)

  const { deleted_count, blocked_interest_ids } = softDeletePartnerInterestRecords(
    db,
    payload.partner_id,
    payload.reason.trim(),
    dryRun
  )

  let reapplyMessage: string | null = null
  if (!dryRun && payload.reapply) {
    const endDate = payload.reapply.end_date
    const debts = listPartnerAccrualDebts(payload.partner_id)
    let processedMonths = 0
    let totalInterest = 0

    for (const debt of debts) {
      if (!debt.due_date || debt.due_date >= endDate || debt.remaining_principal <= 0.005) {
        continue
      }
      try {
        const preview = previewHistoricalInterest({
          partner_id: payload.partner_id,
          ledger_entry_id: debt.ledger_entry_id,
          end_date: endDate
        })
        if (preview.summary.applicable_count <= 0) continue

        const result = applyHistoricalInterest({
          partner_id: payload.partner_id,
          ledger_entry_id: debt.ledger_entry_id,
          end_date: endDate
        })
        processedMonths += result.processed_count
        totalInterest += result.total_interest
      } catch {
        // Bu borç için uygulanacak faiz yoksa atla
      }
    }

    reapplyMessage =
      processedMonths > 0
        ? `${partner.partner_no} için ${processedMonths} ay geçmiş faiz yeniden işlendi (toplam ${totalInterest.toFixed(2)} ₺)`
        : `${partner.partner_no} için yeniden işlenecek faiz bulunamadı`
  }

  const auditAfter = dryRun ? null : auditInterestLinks(db, payload.partner_id)

  const parts = [
    dryRun
      ? `Önizleme: ${deleted_count} faiz kaydı silinebilir`
      : `${deleted_count} faiz kaydı pasifleştirildi`
  ]
  if (blocked_interest_ids.length > 0) {
    parts.push(`${blocked_interest_ids.length} kayıt ödeme dağılımı nedeniyle korundu`)
  }
  if (reapplyMessage) parts.push(reapplyMessage)
  if (auditAfter && auditAfter.wrong_link_count === 0 && !auditAfter.suspicious_cluster) {
    parts.push('Yeniden işletme sonrası tahakkuk bağlantıları doğru görünüyor')
  } else if (auditAfter && (auditAfter.wrong_link_count > 0 || auditAfter.suspicious_cluster)) {
    parts.push('Yeniden işletme sonrası hâlâ şüpheli kayıtlar var — denetim raporunu kontrol edin')
  }

  return {
    dry_run: dryRun,
    deleted_count,
    blocked_interest_ids,
    audit_before: auditBefore,
    audit_after: auditAfter,
    reapply_message: reapplyMessage,
    message: parts.join('. ')
  }
}
