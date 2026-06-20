import type {
  GroupedInterestDisplayRow,
  LedgerDisplayRow,
  LedgerEntry,
  LedgerListItem
} from '../../../shared/types'
import { formatMonthYear, formatPeriodRange } from '../../utils/format'

type LedgerRow = LedgerListItem | LedgerEntry

function periodCode(year: number | null, month: number | null): number {
  if (!year || !month) return 0
  return year * 100 + month
}

function isInterestEntry(entry: LedgerRow): boolean {
  return entry.entry_type === 'Gecikme Faizi' && entry.related_ledger_entry_id != null
}

function buildGroupDescription(
  relatedId: number,
  parentMap: Map<number, LedgerRow>,
  startYear: number,
  startMonth: number,
  endYear: number,
  endMonth: number
): string {
  const parent = parentMap.get(relatedId)
  if (parent?.period_year && parent.period_month) {
    return `${formatMonthYear(parent.period_month, parent.period_year)} aidat borcuna işleyen faiz`
  }
  return `${formatPeriodRange(startYear, startMonth, endYear, endMonth)} gecikme faizi`
}

function groupInterestEntries(
  interestEntries: LedgerListItem[],
  parentMap: Map<number, LedgerRow>
): GroupedInterestDisplayRow[] {
  const buckets = new Map<string, LedgerListItem[]>()

  for (const entry of interestEntries) {
    if (!entry.related_ledger_entry_id) continue
    const key = `${entry.partner_id}-${entry.related_ledger_entry_id}`
    const list = buckets.get(key) ?? []
    list.push(entry)
    buckets.set(key, list)
  }

  const groups: GroupedInterestDisplayRow[] = []

  for (const [, items] of buckets) {
    const sorted = [...items].sort(
      (a, b) => periodCode(a.period_year, a.period_month) - periodCode(b.period_year, b.period_month)
    )
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const startYear = first.period_year ?? 0
    const startMonth = first.period_month ?? 0
    const endYear = last.period_year ?? 0
    const endMonth = last.period_month ?? 0
    const relatedId = first.related_ledger_entry_id!

    groups.push({
      kind: 'grouped-interest',
      id: `interest-group-${relatedId}`,
      partner_id: first.partner_id,
      partner_no: first.partner_no,
      full_name: first.full_name,
      related_ledger_entry_id: relatedId,
      entry_date: sorted.reduce(
        (latest, item) => (item.entry_date > latest ? item.entry_date : latest),
        first.entry_date
      ),
      period_start_year: startYear,
      period_start_month: startMonth,
      period_end_year: endYear,
      period_end_month: endMonth,
      description: buildGroupDescription(relatedId, parentMap, startYear, startMonth, endYear, endMonth),
      debit: roundMoney(sorted.reduce((sum, item) => sum + item.debit, 0)),
      credit: 0,
      entry_count: sorted.length,
      display_type: 'İşlemiş Faiz'
    })
  }

  return groups
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export function buildLedgerDisplayRows(
  entries: LedgerRow[],
  options: { showDetailedInterest?: boolean } = {}
): LedgerDisplayRow[] {
  if (options.showDetailedInterest) {
    return entries.map((entry) => ({ kind: 'entry', entry }))
  }

  const parentMap = new Map<number, LedgerRow>()
  for (const entry of entries) {
    if (!isInterestEntry(entry)) {
      parentMap.set(entry.id, entry)
    }
  }

  const interestEntries = entries.filter(isInterestEntry) as LedgerListItem[]
  const nonInterest = entries.filter((entry) => !isInterestEntry(entry))
  const groups = groupInterestEntries(interestEntries, parentMap)
  const groupByRelated = new Map(groups.map((group) => [group.related_ledger_entry_id, group]))
  const inserted = new Set<number>()
  const result: LedgerDisplayRow[] = []

  for (const entry of nonInterest) {
    result.push({ kind: 'entry', entry })
    const group = groupByRelated.get(entry.id)
    if (group) {
      result.push(group)
      inserted.add(entry.id)
    }
  }

  for (const group of groups) {
    if (!inserted.has(group.related_ledger_entry_id)) {
      result.push(group)
    }
  }

  return result
}

export function attachRunningBalance(displayRows: LedgerDisplayRow[]): Array<
  LedgerDisplayRow & { running_balance: number }
> {
  let balance = 0
  return displayRows.map((row) => {
    const debit = row.kind === 'entry' ? row.entry.debit : row.debit
    const credit = row.kind === 'entry' ? row.entry.credit : row.credit
    balance = roundMoney(balance + debit - credit)
    return { ...row, running_balance: balance }
  })
}

export function countDisplayRows(displayRows: LedgerDisplayRow[]): number {
  return displayRows.length
}
