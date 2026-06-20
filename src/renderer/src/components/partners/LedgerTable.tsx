import type {
  GroupedInterestDisplayRow,
  LedgerDisplayRow,
  LedgerEntry
} from '../../../../shared/types'
import { formatDate, formatMoney, formatPeriod, formatPeriodRange } from '../../utils/format'
import EmptyState from '../ui/EmptyState'
import LedgerEntryActions from '../ledger/LedgerEntryActions'

interface LedgerTableProps {
  displayRows: Array<LedgerDisplayRow & { running_balance?: number }>
  emptyMessage: string
  showPeriod?: boolean
  showPartner?: boolean
  showRunningBalance?: boolean
  compact?: boolean
  showActions?: boolean
  onEdit?: (entry: LedgerEntry) => void
  onDeleted?: () => void
  onCalculateInterest?: (entry: LedgerEntry) => void
  onGroupedInterestDetail?: (group: GroupedInterestDisplayRow) => void
}

export default function LedgerTable({
  displayRows,
  emptyMessage,
  showPeriod = true,
  showPartner = false,
  showRunningBalance = true,
  compact = true,
  showActions = false,
  onEdit,
  onDeleted,
  onCalculateInterest,
  onGroupedInterestDetail
}: LedgerTableProps): JSX.Element {
  if (displayRows.length === 0) {
    return <EmptyState message={emptyMessage} compact />
  }

  return (
    <div className={`table-wrap${compact ? ' table-wrap--compact' : ''}`}>
      <table className="data-table">
        <thead>
          <tr>
            <th>Tarih</th>
            {showPartner && (
              <>
                <th>Ortak No</th>
                <th>Ad Soyad / Ünvan</th>
              </>
            )}
            <th>İşlem Tipi</th>
            {showPeriod && <th>Dönem</th>}
            <th>Açıklama</th>
            <th className="text-right">Borç</th>
            <th className="text-right">Alacak</th>
            {showRunningBalance && <th className="text-right">Bakiye</th>}
            {showActions && <th className="text-center">İşlem</th>}
          </tr>
        </thead>
        <tbody>
          {displayRows.map((row) => {
            if (row.kind === 'grouped-interest') {
              return (
                <tr key={row.id} className="row-muted">
                  <td>{formatDate(row.entry_date)}</td>
                  {showPartner && (
                    <>
                      <td className="cell-mono">{row.partner_no}</td>
                      <td className="cell-ellipsis">{row.full_name}</td>
                    </>
                  )}
                  <td>
                    <span className="entry-type entry-type--interest">{row.display_type}</span>
                  </td>
                  {showPeriod && (
                    <td>
                      {formatPeriodRange(
                        row.period_start_year,
                        row.period_start_month,
                        row.period_end_year,
                        row.period_end_month
                      )}
                    </td>
                  )}
                  <td className="cell-ellipsis">{row.description}</td>
                  <td className="money debit">{formatMoney(row.debit)}</td>
                  <td className="money credit">—</td>
                  {showRunningBalance && (
                    <td className="money">{formatMoney(row.running_balance ?? 0)}</td>
                  )}
                  {showActions && (
                    <td className="text-center">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onGroupedInterestDetail?.(row)}
                      >
                        Detay
                      </button>
                    </td>
                  )}
                </tr>
              )
            }

            const entry = row.entry as LedgerEntry
            return (
              <tr key={entry.id}>
                <td>{formatDate(entry.entry_date)}</td>
                {showPartner && (
                  <>
                    <td className="cell-mono">{(entry as LedgerEntry & { partner_no?: string }).partner_no ?? '—'}</td>
                    <td className="cell-ellipsis">{(entry as LedgerEntry & { full_name?: string }).full_name ?? '—'}</td>
                  </>
                )}
                <td>
                  <span className={`entry-type entry-type--${entryTypeClass(entry.entry_type)}`}>
                    {entry.entry_type}
                  </span>
                </td>
                {showPeriod && <td>{formatPeriod(entry.period_year, entry.period_month)}</td>}
                <td className="cell-ellipsis">{entry.description || '—'}</td>
                <td className="money debit">{entry.debit > 0 ? formatMoney(entry.debit) : '—'}</td>
                <td className="money credit">{entry.credit > 0 ? formatMoney(entry.credit) : '—'}</td>
                {showRunningBalance && (
                  <td className="money">{formatMoney(row.running_balance ?? entry.running_balance ?? 0)}</td>
                )}
                {showActions && onDeleted && (
                  <td className="text-center">
                    <LedgerEntryActions
                      entry={entry}
                      onEdit={onEdit ?? (() => undefined)}
                      onDeleted={onDeleted}
                      onCalculateInterest={onCalculateInterest}
                    />
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function entryTypeClass(type: string): string {
  const map: Record<string, string> = {
    'Devreden Bakiye': 'opening',
    'Aidat Tahakkuku': 'accrual',
    'Geçmiş Aidat Borcu': 'accrual',
    'Aidat Borcu': 'accrual',
    Ödeme: 'payment',
    'Gecikme Faizi': 'interest',
    'Düzeltme Borç': 'adjust',
    'Düzeltme Alacak': 'adjust'
  }
  return map[type] ?? 'default'
}
