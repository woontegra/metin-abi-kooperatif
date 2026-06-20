import type { DebtAllocationPreviewRow } from '../../../../shared/types'
import { formatMoney, formatPeriod } from '../../utils/format'

interface PaymentAllocationPreviewProps {
  rows: DebtAllocationPreviewRow[]
  loading?: boolean
  emptyMessage?: string
}

export default function PaymentAllocationPreview({
  rows,
  loading = false,
  emptyMessage = 'Ödeme tutarı girildiğinde dağılım önizlemesi burada görünür.'
}: PaymentAllocationPreviewProps): JSX.Element | null {
  if (loading) {
    return <div className="payment-allocation-preview payment-allocation-preview--loading">Dağılım hesaplanıyor...</div>
  }

  if (rows.length === 0) {
    return (
      <div className="payment-allocation-preview">
        <div className="payment-allocation-preview__title">Ödeme Dağılımı Önizleme</div>
        <p className="settings-hint">{emptyMessage}</p>
      </div>
    )
  }

  return (
    <div className="payment-allocation-preview">
      <div className="payment-allocation-preview__title">Ödeme Dağılımı Önizleme</div>
      <div className="table-wrap table-wrap--compact">
        <table className="data-table">
          <thead>
            <tr>
              <th>Borç Dönemi</th>
              <th>Borç Türü</th>
              <th className="text-right">Faizden Düşen</th>
              <th className="text-right">Masraf/İhtardan Düşen</th>
              <th className="text-right">Ana Borçtan Düşen</th>
              <th className="text-right">Kalan Borç</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.debt_ledger_entry_id}>
                <td>{formatPeriod(row.period_year, row.period_month)}</td>
                <td>{row.debt_type}</td>
                <td className="money debit text-right">
                  {row.interest_allocated > 0 ? formatMoney(row.interest_allocated) : '—'}
                </td>
                <td className="money debit text-right">
                  {row.expense_allocated > 0 ? formatMoney(row.expense_allocated) : '—'}
                </td>
                <td className="money debit text-right">
                  {row.principal_allocated > 0 ? formatMoney(row.principal_allocated) : '—'}
                </td>
                <td className="money debit text-right">{formatMoney(row.remaining_debt)}</td>
                <td>{row.final_status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
