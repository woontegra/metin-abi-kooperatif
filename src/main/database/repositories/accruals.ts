import { getDatabase } from '../index'
import { listPartners } from './partners'
import type {
  AccrualBulkPayload,
  AccrualBulkResult,
  AccrualListFilters,
  AccrualListItem,
  AccrualPreviewRow,
  AccrualSummary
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

export function buildAccrualDescription(periodMonth: number, periodYear: number): string {
  const monthName = MONTH_NAMES[periodMonth - 1] ?? String(periodMonth)
  return `${monthName} ${periodYear} aidat tahakkuku`
}

function getExistingPartnerIds(periodYear: number, periodMonth: number): Set<number> {
  const db = getDatabase()
  const rows = db
    .prepare(
      `SELECT partner_id FROM accruals WHERE period_year = ? AND period_month = ?`
    )
    .all(periodYear, periodMonth) as Array<{ partner_id: number }>

  return new Set(rows.map((r) => r.partner_id))
}

export function getSummary(
  periodYear: number,
  periodMonth: number,
  amount: number
): AccrualSummary {
  const activePartners = listPartners({ is_active: 1 })
  const existingIds = getExistingPartnerIds(periodYear, periodMonth)

  const alreadyAmongActive = activePartners.filter((p) => existingIds.has(p.id)).length
  const toAccrue = activePartners.length - alreadyAmongActive

  return {
    active_partner_count: activePartners.length,
    already_accrued_count: alreadyAmongActive,
    to_accrue_count: toAccrue,
    amount_per_partner: amount,
    total_amount: toAccrue * amount
  }
}

export function preview(
  periodYear: number,
  periodMonth: number,
  amount: number
): AccrualPreviewRow[] {
  const activePartners = listPartners({ is_active: 1 })
  const existingIds = getExistingPartnerIds(periodYear, periodMonth)

  return activePartners.map((partner) => {
    const hasExisting = existingIds.has(partner.id)
    return {
      partner_id: partner.id,
      partner_no: partner.partner_no,
      full_name: partner.full_name,
      balance: partner.balance ?? 0,
      period_status: hasExisting ? 'existing' : 'new',
      accrual_amount: amount,
      action_status: hasExisting ? 'Zaten tahakkuk edilmiş' : 'Oluşturulacak'
    }
  })
}

export function createBulk(payload: AccrualBulkPayload): AccrualBulkResult {
  if (payload.amount <= 0) {
    throw new Error('Aidat tutarı sıfırdan büyük olmalıdır')
  }
  if (payload.period_month < 1 || payload.period_month > 12) {
    throw new Error('Geçersiz dönem ayı')
  }

  const db = getDatabase()
  const activePartners = listPartners({ is_active: 1 })
  const existingIds = getExistingPartnerIds(payload.period_year, payload.period_month)
  const description =
    payload.description?.trim() ||
    buildAccrualDescription(payload.period_month, payload.period_year)

  const insertAccrual = db.prepare(`
    INSERT INTO accruals (
      partner_id, period_year, period_month, amount, accrual_date, due_date, description
    ) VALUES (
      @partner_id, @period_year, @period_month, @amount, @accrual_date, @due_date, @description
    )
  `)

  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, source_id, source_type
    ) VALUES (
      @partner_id, @entry_date, 'Aidat Tahakkuku', @description, @amount, 0,
      @period_year, @period_month, @source_id, 'accrual'
    )
  `)

  let createdCount = 0
  let skippedCount = 0
  let totalAmount = 0
  const skippedPartners: string[] = []

  const transaction = db.transaction(() => {
    for (const partner of activePartners) {
      if (existingIds.has(partner.id)) {
        skippedCount++
        skippedPartners.push(`${partner.partner_no} — ${partner.full_name}`)
        continue
      }

      const accrualResult = insertAccrual.run({
        partner_id: partner.id,
        period_year: payload.period_year,
        period_month: payload.period_month,
        amount: payload.amount,
        accrual_date: payload.accrual_date,
        due_date: payload.due_date,
        description
      })

      const accrualId = Number(accrualResult.lastInsertRowid)

      insertLedger.run({
        partner_id: partner.id,
        entry_date: payload.accrual_date,
        description,
        amount: payload.amount,
        period_year: payload.period_year,
        period_month: payload.period_month,
        source_id: accrualId
      })

      createdCount++
      totalAmount += payload.amount
    }
  })

  transaction()

  return {
    created_count: createdCount,
    skipped_count: skippedCount,
    total_amount: totalAmount,
    skipped_partners: skippedPartners.slice(0, 10),
    message:
      createdCount > 0
        ? `${createdCount} ortağa tahakkuk oluşturuldu, toplam ${totalAmount.toFixed(2)} ₺`
        : skippedCount > 0
          ? 'Bu dönem için tüm aktif ortaklara zaten tahakkuk oluşturulmuş'
          : 'Tahakkuk oluşturulacak aktif ortak bulunamadı'
  }
}

export function listAccruals(filters: AccrualListFilters = {}): AccrualListItem[] {
  const db = getDatabase()
  let sql = `
    SELECT
      a.*,
      p.partner_no,
      p.full_name,
      p.is_active,
      COALESCE((
        SELECT SUM(debit - credit) FROM ledger_entries le WHERE le.partner_id = p.id AND COALESCE(le.is_deleted, 0) = 0
      ), 0) AS partner_balance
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
    sql += ` AND (p.partner_no LIKE @search OR p.full_name LIKE @search)`
    params.search = `%${filters.search.trim()}%`
  }

  sql += ' ORDER BY a.period_year DESC, a.period_month DESC, p.partner_no'

  let rows = db.prepare(sql).all(params) as AccrualListItem[]

  if (filters.status === 'pending') {
    rows = rows.filter((r) => (r.partner_balance ?? 0) > 0)
  } else if (filters.status === 'cleared') {
    rows = rows.filter((r) => (r.partner_balance ?? 0) <= 0)
  }

  return rows
}

export function countAccrualsForPeriod(periodYear: number, periodMonth: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT COUNT(*) as count
      FROM accruals a
      JOIN partners p ON p.id = a.partner_id
      WHERE a.period_year = ? AND a.period_month = ? AND p.is_active = 1
    `
    )
    .get(periodYear, periodMonth) as { count: number }

  return row.count
}
