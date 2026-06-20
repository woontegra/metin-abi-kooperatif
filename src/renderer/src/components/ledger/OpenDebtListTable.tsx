import type { OpenDebtSummaryRow } from '../../../../shared/types'
import { formatDate, formatMoney, formatPeriod } from '../../utils/format'
import EmptyState from '../ui/EmptyState'

interface OpenDebtListTableProps {
  rows: OpenDebtSummaryRow[]
  loading?: boolean
  showPartner?: boolean
  emptyMessage?: string
  onDetail?: (row: OpenDebtSummaryRow) => void
  onEdit?: (row: OpenDebtSummaryRow) => void
  onDelete?: (row: OpenDebtSummaryRow) => void
}

function displayDebtType(type: string): string {
  if (type === 'Düzeltme Borç' || type === 'Düzeltme Alacak') return 'Düzeltme'
  return type
}

export default function OpenDebtListTable({
  rows,
  loading = false,
  showPartner = true,
  emptyMessage = 'Borç kaydı bulunamadı.',
  onDetail,
  onEdit,
  onDelete
}: OpenDebtListTableProps): JSX.Element {
  if (loading) {
    return <div className="page-loading">Cari hareketler yükleniyor...</div>
  }

  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} compact />
  }

  return (
    <div className="table-wrap table-wrap--scroll">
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
            <th>Dönem</th>
            <th>İşlem Türü</th>
            <th>Açıklama</th>
            <th className="text-right">Ana Borç</th>
            <th className="text-right">İşlemiş Faiz</th>
            <th className="text-right">Masraf / İhtar</th>
            <th className="text-right">Toplam Borç</th>
            <th className="text-right">Ödenen</th>
            <th className="text-right">Kalan</th>
            <th className="text-center">İşlem</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.debt_ledger_entry_id}>
              <td>{formatDate(row.entry_date)}</td>
              {showPartner && (
                <>
                  <td className="cell-mono">{row.partner_no}</td>
                  <td className="cell-ellipsis">{row.full_name}</td>
                </>
              )}
              <td>{formatPeriod(row.period_year, row.period_month)}</td>
              <td>{displayDebtType(row.debt_type)}</td>
              <td className="cell-ellipsis">{row.description || '—'}</td>
              <td className="money debit text-right">{formatMoney(row.principal_amount)}</td>
              <td className="money debit text-right">{formatMoney(row.interest_amount)}</td>
              <td className="money debit text-right">{formatMoney(row.expense_amount)}</td>
              <td className="money debit text-right">{formatMoney(row.total_debt)}</td>
              <td className="money credit text-right">{formatMoney(row.paid_amount)}</td>
              <td className="money debit text-right">{formatMoney(row.remaining_debt)}</td>
              <td className="text-center">
                <div className="table-actions">
                  {onDetail && (
                    <button type="button" className="btn btn-xs" onClick={() => onDetail(row)}>
                      Detay
                    </button>
                  )}
                  {onEdit && (
                    <button type="button" className="btn btn-xs" onClick={() => onEdit(row)}>
                      Düzenle
                    </button>
                  )}
                  {onDelete && row.can_delete && (
                    <button
                      type="button"
                      className="btn btn-xs btn-danger"
                      onClick={() => onDelete(row)}
                    >
                      Sil
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
