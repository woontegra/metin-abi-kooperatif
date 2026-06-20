import type Database from 'better-sqlite3'
import { INTEREST_ELIGIBLE_DEBT_SQL } from './ledgerSql'
import { buildInterestEntryDescription } from './interestDescription'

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

const ACCRUAL_DESC_RE = /^(.+?)\s+(\d{4})\s+aidat borcu için/i

export interface InterestLinkAuditItem {
  interest_id: number
  partner_id: number
  partner_no: string
  interest_period_year: number | null
  interest_period_month: number | null
  related_ledger_entry_id: number | null
  linked_parent_period: string | null
  description: string | null
  issue: string
  suggested_parent_id: number | null
  suggested_parent_period: string | null
}

export interface InterestLinkAuditResult {
  partner_id: number | null
  total_interest_count: number
  eligible_debt_count: number
  wrong_link_count: number
  suspicious_cluster: boolean
  cluster_note: string | null
  items: InterestLinkAuditItem[]
  summary: string
}

export interface InterestLinkRepairResult {
  repaired_link_count: number
  repaired_description_count: number
  skipped_count: number
  skipped: Array<{ interest_id: number; reason: string }>
}

export interface PartnerInterestCleanupPayload {
  partner_id: number
  confirm_partner_no: string
  reason: string
  dry_run?: boolean
  reapply?: {
    start_date: string
    end_date: string
    monthly_rate?: number
  }
}

export interface PartnerInterestCleanupResult {
  dry_run: boolean
  deleted_count: number
  blocked_interest_ids: number[]
  audit_before: InterestLinkAuditResult
  audit_after: InterestLinkAuditResult | null
  reapply_message: string | null
  message: string
}

interface InterestRow {
  interest_id: number
  partner_id: number
  partner_no: string
  interest_period_year: number | null
  interest_period_month: number | null
  related_ledger_entry_id: number | null
  description: string | null
  parent_id: number | null
  parent_year: number | null
  parent_month: number | null
}

interface EligibleDebt {
  ledger_entry_id: number
  partner_id: number
  period_year: number | null
  period_month: number | null
}

function formatPeriod(year: number | null, month: number | null): string | null {
  if (!year || !month) return null
  return `${String(month).padStart(2, '0')}/${year}`
}

function parseAccrualFromDescription(
  description: string | null
): { year: number; month: number } | null {
  if (!description) return null
  const match = description.trim().match(ACCRUAL_DESC_RE)
  if (!match) return null

  const monthName = match[1].trim()
  const year = Number(match[2])
  const monthIndex = MONTH_NAMES.findIndex(
    (name) => name.localeCompare(monthName, 'tr', { sensitivity: 'base' }) === 0
  )
  if (monthIndex < 0 || !Number.isFinite(year)) return null
  return { year, month: monthIndex + 1 }
}

function loadEligibleDebts(db: Database.Database, partnerId?: number): EligibleDebt[] {
  const params: unknown[] = []
  let partnerClause = ''
  if (partnerId != null) {
    partnerClause = ' AND le.partner_id = ?'
    params.push(partnerId)
  }

  return db
    .prepare(
      `
      SELECT le.id AS ledger_entry_id, le.partner_id, le.period_year, le.period_month
      FROM ledger_entries le
      WHERE ${INTEREST_ELIGIBLE_DEBT_SQL}
        ${partnerClause}
      ORDER BY le.partner_id, le.period_year, le.period_month, le.id
    `
    )
    .all(...params) as EligibleDebt[]
}

function findDebtForPeriod(
  debts: EligibleDebt[],
  partnerId: number,
  year: number,
  month: number
): EligibleDebt | null {
  const matches = debts.filter(
    (debt) =>
      debt.partner_id === partnerId &&
      debt.period_year === year &&
      debt.period_month === month
  )
  if (matches.length !== 1) return null
  return matches[0]
}

function loadInterestRows(db: Database.Database, partnerId?: number): InterestRow[] {
  const params: unknown[] = []
  let partnerClause = ''
  if (partnerId != null) {
    partnerClause = ' AND le.partner_id = ?'
    params.push(partnerId)
  }

  return db
    .prepare(
      `
      SELECT
        le.id AS interest_id,
        le.partner_id,
        p.partner_no,
        le.period_year AS interest_period_year,
        le.period_month AS interest_period_month,
        le.related_ledger_entry_id,
        le.description,
        src.id AS parent_id,
        src.period_year AS parent_year,
        src.period_month AS parent_month
      FROM ledger_entries le
      INNER JOIN partners p ON p.id = le.partner_id
      LEFT JOIN ledger_entries src ON src.id = le.related_ledger_entry_id
      WHERE le.entry_type = 'Gecikme Faizi'
        AND COALESCE(le.is_deleted, 0) = 0
        ${partnerClause}
      ORDER BY p.partner_no, le.period_year, le.period_month, le.id
    `
    )
    .all(...params) as InterestRow[]
}

function detectSuspiciousCluster(
  rows: InterestRow[],
  debts: EligibleDebt[],
  partnerId: number
): { suspicious: boolean; note: string | null } {
  const partnerDebts = debts.filter((debt) => debt.partner_id === partnerId)
  const partnerInterests = rows.filter((row) => row.partner_id === partnerId)

  if (partnerDebts.length < 2 || partnerInterests.length < 2) {
    return { suspicious: false, note: null }
  }

  const counts = new Map<number, number>()
  for (const row of partnerInterests) {
    if (!row.related_ledger_entry_id) continue
    counts.set(row.related_ledger_entry_id, (counts.get(row.related_ledger_entry_id) ?? 0) + 1)
  }

  if (counts.size === 0) {
    return { suspicious: false, note: null }
  }

  let maxDebtId = 0
  let maxCount = 0
  for (const [debtId, count] of counts) {
    if (count > maxCount) {
      maxCount = count
      maxDebtId = debtId
    }
  }

  const ratio = maxCount / partnerInterests.length
  if (ratio < 0.75) {
    return { suspicious: false, note: null }
  }

  const dominantDebt = partnerDebts.find((debt) => debt.ledger_entry_id === maxDebtId)
  const dominantPeriod = formatPeriod(dominantDebt?.period_year ?? null, dominantDebt?.period_month ?? null)

  if (counts.size === 1 && partnerDebts.length >= 2) {
    return {
      suspicious: true,
      note: `Ortak ${partnerId}: tüm ${partnerInterests.length} faiz kaydı tek ana borca (id=${maxDebtId}, dönem=${dominantPeriod ?? '?'}) bağlı; ortakta ${partnerDebts.length} ayrı borç var.`
    }
  }

  if (counts.size <= 1) {
    return { suspicious: false, note: null }
  }

  return {
    suspicious: true,
    note: `Ortak ${partnerId}: ${partnerInterests.length} faiz kaydının ${maxCount} tanesi (${Math.round(ratio * 100)}%) aynı ana borca (id=${maxDebtId}, dönem=${dominantPeriod ?? '?'}) bağlı; ${partnerDebts.length} ayrı borç var.`
  }
}

export function auditInterestLinks(
  db: Database.Database,
  partnerId?: number
): InterestLinkAuditResult {
  const rows = loadInterestRows(db, partnerId)
  const debts = loadEligibleDebts(db, partnerId)
  const items: InterestLinkAuditItem[] = []

  for (const row of rows) {
    const linkedParentPeriod = formatPeriod(row.parent_year, row.parent_month)
    const parsed = parseAccrualFromDescription(row.description)
    let issue = ''
    let suggestedParentId: number | null = null
    let suggestedParentPeriod: string | null = null

    if (!row.related_ledger_entry_id) {
      issue = 'related_ledger_entry_id boş'
    } else if (!row.parent_id) {
      issue = `Ana borç bulunamadı (related_ledger_entry_id=${row.related_ledger_entry_id})`
    } else if (!row.parent_year || !row.parent_month) {
      issue = 'Bağlı ana borcun dönem bilgisi eksik'
    } else if (parsed) {
      if (parsed.year !== row.parent_year || parsed.month !== row.parent_month) {
        const candidate = findDebtForPeriod(debts, row.partner_id, parsed.year, parsed.month)
        issue = `Açıklama ${formatPeriod(parsed.year, parsed.month)} ana borcunu gösteriyor; bağlantı ${linkedParentPeriod} borcuna işaret ediyor`
        if (candidate) {
          suggestedParentId = candidate.ledger_entry_id
          suggestedParentPeriod = formatPeriod(candidate.period_year, candidate.period_month)
        } else {
          issue += ' — eşleşen ana borç bulunamadı'
        }
      }
    }

    if (issue) {
      items.push({
        interest_id: row.interest_id,
        partner_id: row.partner_id,
        partner_no: row.partner_no,
        interest_period_year: row.interest_period_year,
        interest_period_month: row.interest_period_month,
        related_ledger_entry_id: row.related_ledger_entry_id,
        linked_parent_period: linkedParentPeriod,
        description: row.description,
        issue,
        suggested_parent_id: suggestedParentId,
        suggested_parent_period: suggestedParentPeriod
      })
    }
  }

  const partnerIds =
    partnerId != null ? [partnerId] : [...new Set(rows.map((row) => row.partner_id))]

  let suspiciousCluster = false
  let clusterNote: string | null = null
  for (const pid of partnerIds) {
    const cluster = detectSuspiciousCluster(rows, debts, pid)
    if (cluster.suspicious) {
      suspiciousCluster = true
      clusterNote = cluster.note
      break
    }
  }

  if (suspiciousCluster && clusterNote) {
    for (const row of rows) {
      if (items.some((item) => item.interest_id === row.interest_id)) continue
      if (!row.related_ledger_entry_id || !row.parent_year || !row.parent_month) continue

      const partnerDebtPeriods = debts
        .filter((debt) => debt.partner_id === row.partner_id && debt.period_year && debt.period_month)
        .map((debt) => `${debt.period_year}-${debt.period_month}`)

      const parentKey = `${row.parent_year}-${row.parent_month}`
      const sameParentCount = rows.filter(
        (other) =>
          other.partner_id === row.partner_id &&
          other.related_ledger_entry_id === row.related_ledger_entry_id
      ).length

      if (partnerDebtPeriods.length >= 2 && sameParentCount >= 2 && partnerDebtPeriods.includes(parentKey)) {
        items.push({
          interest_id: row.interest_id,
          partner_id: row.partner_id,
          partner_no: row.partner_no,
          interest_period_year: row.interest_period_year,
          interest_period_month: row.interest_period_month,
          related_ledger_entry_id: row.related_ledger_entry_id,
          linked_parent_period: formatPeriod(row.parent_year, row.parent_month),
          description: row.description,
          issue: `Şüpheli küme: faiz ${formatPeriod(row.interest_period_year, row.interest_period_month)} dönemi, tahakkuk ${formatPeriod(row.parent_year, row.parent_month)} borcuna bağlı (ortakta ${partnerDebtPeriods.length} borç var)`,
          suggested_parent_id: null,
          suggested_parent_period: null
        })
      }
    }
  }

  const uniqueItems = [...new Map(items.map((item) => [item.interest_id, item])).values()]
  const wrongLinkCount = uniqueItems.length
  const eligibleDebtCount =
    partnerId != null
      ? debts.filter((debt) => debt.partner_id === partnerId).length
      : debts.length

  let summary = `${rows.length} faiz kaydı incelendi`
  if (partnerId != null) summary += ` (ortak id=${partnerId})`
  if (wrongLinkCount === 0 && !suspiciousCluster) {
    summary += ' — tahakkuk bağlantısı sorunu bulunamadı'
  } else {
    summary += ` — ${wrongLinkCount} kayıtta sorun`
    if (suspiciousCluster) summary += '; şüpheli küme tespit edildi'
  }

  return {
    partner_id: partnerId ?? null,
    total_interest_count: rows.length,
    eligible_debt_count: eligibleDebtCount,
    wrong_link_count: wrongLinkCount,
    suspicious_cluster: suspiciousCluster,
    cluster_note: clusterNote,
    items: uniqueItems,
    summary
  }
}

function hasConflictingInterest(
  db: Database.Database,
  parentId: number,
  periodYear: number,
  periodMonth: number,
  excludeInterestId: number
): boolean {
  const row = db
    .prepare(
      `
      SELECT id FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND period_year = ?
        AND period_month = ?
        AND id != ?
        AND COALESCE(is_deleted, 0) = 0
      LIMIT 1
    `
    )
    .get(parentId, periodYear, periodMonth, excludeInterestId) as { id: number } | undefined

  return !!row
}

export function repairInterestLinks(
  db: Database.Database,
  partnerId?: number
): InterestLinkRepairResult {
  const audit = auditInterestLinks(db, partnerId)
  const updateLink = db.prepare(
    `UPDATE ledger_entries SET related_ledger_entry_id = ? WHERE id = ?`
  )
  const updateDescription = db.prepare(`UPDATE ledger_entries SET description = ? WHERE id = ?`)

  let repairedLinkCount = 0
  let repairedDescriptionCount = 0
  const skipped: Array<{ interest_id: number; reason: string }> = []

  const repairMany = db.transaction(() => {
    for (const item of audit.items) {
      if (!item.suggested_parent_id) {
        if (item.issue.includes('Şüpheli küme') || item.issue.includes('Açıklama')) {
          skipped.push({
            interest_id: item.interest_id,
            reason: 'Otomatik ana borç eşlemesi yok — test temizliği + yeniden faiz işletme gerekir'
          })
        }
        continue
      }

      if (!item.interest_period_year || !item.interest_period_month) {
        skipped.push({ interest_id: item.interest_id, reason: 'Faiz dönemi eksik' })
        continue
      }

      if (
        hasConflictingInterest(
          db,
          item.suggested_parent_id,
          item.interest_period_year,
          item.interest_period_month,
          item.interest_id
        )
      ) {
        skipped.push({
          interest_id: item.interest_id,
          reason: `Hedef borçta ${formatPeriod(item.interest_period_year, item.interest_period_month)} faizi zaten var`
        })
        continue
      }

      updateLink.run(item.suggested_parent_id, item.interest_id)
      repairedLinkCount += 1

      const parent = db
        .prepare(`SELECT period_year, period_month FROM ledger_entries WHERE id = ?`)
        .get(item.suggested_parent_id) as
        | { period_year: number | null; period_month: number | null }
        | undefined

      if (parent?.period_year && parent.period_month) {
        const description = buildInterestEntryDescription(
          parent.period_year,
          parent.period_month,
          item.interest_period_year,
          item.interest_period_month
        )
        updateDescription.run(description, item.interest_id)
        repairedDescriptionCount += 1
      }
    }
  })

  repairMany()

  return {
    repaired_link_count: repairedLinkCount,
    repaired_description_count: repairedDescriptionCount,
    skipped_count: skipped.length,
    skipped
  }
}

export function softDeletePartnerInterestRecords(
  db: Database.Database,
  partnerId: number,
  reason: string,
  dryRun: boolean
): { deleted_count: number; blocked_interest_ids: number[] } {
  const blocked = db
    .prepare(
      `
      SELECT DISTINCT le.id
      FROM ledger_entries le
      INNER JOIN payment_allocations pa ON pa.debit_ledger_entry_id = le.id
      INNER JOIN payments pay ON pay.id = pa.payment_id
      WHERE le.partner_id = ?
        AND le.entry_type = 'Gecikme Faizi'
        AND COALESCE(le.is_deleted, 0) = 0
        AND COALESCE(pay.is_cancelled, 0) = 0
    `
    )
    .all(partnerId) as Array<{ id: number }>

  const blockedIds = blocked.map((row) => row.id)

  const countRow = db
    .prepare(
      `
      SELECT COUNT(*) AS count
      FROM ledger_entries
      WHERE partner_id = ?
        AND entry_type = 'Gecikme Faizi'
        AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(partnerId) as { count: number }

  const deletableCount = countRow.count - blockedIds.length

  if (dryRun || deletableCount <= 0) {
    return { deleted_count: deletableCount > 0 ? deletableCount : 0, blocked_interest_ids: blockedIds }
  }

  db.prepare(
    `
    UPDATE ledger_entries
    SET
      is_deleted = 1,
      deleted_at = datetime('now', 'localtime'),
      deleted_reason = @reason
    WHERE partner_id = @partner_id
      AND entry_type = 'Gecikme Faizi'
      AND COALESCE(is_deleted, 0) = 0
      AND id NOT IN (
        SELECT le.id
        FROM ledger_entries le
        INNER JOIN payment_allocations pa ON pa.debit_ledger_entry_id = le.id
        INNER JOIN payments pay ON pay.id = pa.payment_id
        WHERE le.partner_id = @partner_id
          AND le.entry_type = 'Gecikme Faizi'
          AND COALESCE(pay.is_cancelled, 0) = 0
      )
  `
  ).run({
    partner_id: partnerId,
    reason: reason.trim() || 'Test temizliği — faiz yeniden işlenecek'
  })

  return { deleted_count: deletableCount, blocked_interest_ids: blockedIds }
}
