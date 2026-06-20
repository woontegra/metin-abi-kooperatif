import type { LedgerEntry, LedgerListItem } from '../../../../shared/types'

export function isManualLedgerEntry(
  entry: Pick<LedgerEntry | LedgerListItem, 'source_type'>
): boolean {
  return entry.source_type === 'manual'
}

const DELETABLE_MANUAL_DEBT_TYPES = new Set<string>(['Geçmiş Aidat Borcu', 'Aidat Borcu'])

export function isDeletableManualDebt(
  entry: Pick<LedgerEntry | LedgerListItem, 'source_type' | 'entry_type'>
): boolean {
  return isManualLedgerEntry(entry) && DELETABLE_MANUAL_DEBT_TYPES.has(entry.entry_type)
}

export function isInterestEligibleDebt(
  entry: Pick<LedgerEntry | LedgerListItem, 'entry_type' | 'debit' | 'is_interest_eligible'>
): boolean {
  if (entry.debit <= 0) return false
  if (entry.entry_type === 'Aidat Tahakkuku') return true
  if (entry.entry_type === 'Geçmiş Aidat Borcu' || entry.entry_type === 'Aidat Borcu') {
    return (entry.is_interest_eligible ?? 0) === 1
  }
  return false
}

export function entryToPayload(entry: LedgerEntry): {
  partner_id: number
  entry_date: string
  period_year: number | null
  period_month: number | null
  due_date: string | null
  entry_type: LedgerEntry['entry_type']
  debit: number
  credit: number
  description: string
} {
  return {
    partner_id: entry.partner_id,
    entry_date: entry.entry_date,
    period_year: entry.period_year,
    period_month: entry.period_month,
    due_date: entry.due_date,
    entry_type: entry.entry_type,
    debit: entry.debit,
    credit: entry.credit,
    description: entry.description ?? ''
  }
}
