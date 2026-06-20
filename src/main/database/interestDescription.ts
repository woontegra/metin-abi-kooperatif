import type Database from 'better-sqlite3'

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

export interface InterestDescriptionRepairResult {
  repaired_count: number
  invalid_links: Array<{ id: number; reason: string }>
}

export function buildInterestEntryDescription(
  accrualPeriodYear: number | null | undefined,
  accrualPeriodMonth: number | null | undefined,
  interestPeriodYear: number | null | undefined,
  interestPeriodMonth: number | null | undefined
): string {
  const accrualLabel =
    accrualPeriodYear && accrualPeriodMonth
      ? `${MONTH_NAMES[accrualPeriodMonth - 1] ?? accrualPeriodMonth} ${accrualPeriodYear} aidat borcu`
      : 'aidat borcu'
  const interestMonthName =
    interestPeriodMonth != null
      ? MONTH_NAMES[interestPeriodMonth - 1] ?? String(interestPeriodMonth)
      : '?'
  const interestYear = interestPeriodYear ?? '?'
  return `${accrualLabel} için ${interestMonthName} ${interestYear} gecikme faizi`
}

export function repairInterestDescriptions(db: Database.Database): InterestDescriptionRepairResult {
  const rows = db
    .prepare(
      `
      SELECT
        le.id,
        le.description,
        le.related_ledger_entry_id,
        le.period_year,
        le.period_month,
        src.id AS parent_id,
        src.period_year AS parent_year,
        src.period_month AS parent_month
      FROM ledger_entries le
      LEFT JOIN ledger_entries src ON src.id = le.related_ledger_entry_id
      WHERE le.entry_type = 'Gecikme Faizi'
        AND COALESCE(le.is_deleted, 0) = 0
    `
    )
    .all() as Array<{
    id: number
    description: string | null
    related_ledger_entry_id: number | null
    period_year: number | null
    period_month: number | null
    parent_id: number | null
    parent_year: number | null
    parent_month: number | null
  }>

  const update = db.prepare(`UPDATE ledger_entries SET description = ? WHERE id = ?`)
  let repairedCount = 0
  const invalidLinks: Array<{ id: number; reason: string }> = []

  const repairMany = db.transaction(() => {
    for (const row of rows) {
      if (!row.related_ledger_entry_id) {
        invalidLinks.push({ id: row.id, reason: 'related_ledger_entry_id boş' })
        continue
      }
      if (!row.parent_id) {
        invalidLinks.push({
          id: row.id,
          reason: `Ana borç bulunamadı (related_ledger_entry_id=${row.related_ledger_entry_id})`
        })
        continue
      }
      if (!row.parent_year || !row.parent_month) {
        invalidLinks.push({
          id: row.id,
          reason: `Ana borcun dönem bilgisi eksik (ledger_entry_id=${row.parent_id})`
        })
        continue
      }
      if (!row.period_year || !row.period_month) {
        invalidLinks.push({ id: row.id, reason: 'Faiz kaydının dönem bilgisi eksik' })
        continue
      }

      const expected = buildInterestEntryDescription(
        row.parent_year,
        row.parent_month,
        row.period_year,
        row.period_month
      )

      if (row.description !== expected) {
        update.run(expected, row.id)
        repairedCount += 1
      }
    }
  })

  repairMany()

  if (invalidLinks.length > 0) {
    console.warn(
      `[repairInterestDescriptions] ${invalidLinks.length} faiz kaydı otomatik düzeltilemedi:`,
      invalidLinks
    )
  }
  if (repairedCount > 0) {
    console.info(`[repairInterestDescriptions] ${repairedCount} faiz açıklaması güncellendi.`)
  }

  return { repaired_count: repairedCount, invalid_links: invalidLinks }
}
