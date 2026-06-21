import type { MemberDebtTableReport, MemberDebtTableRow } from '../../../../shared/types'
import { formatDate, formatMoney } from '../../utils/format'
import EmptyState from '../ui/EmptyState'

interface MemberDebtTableViewProps {
  report: MemberDebtTableReport | null
  loading?: boolean
  previewMode?: boolean
  previewCooperativeName?: string
  onEditRow?: (row: MemberDebtTableRow) => void
  onDeleteRow?: (row: MemberDebtTableRow) => void
}

export default function MemberDebtTableView({
  report,
  loading = false,
  previewMode = false,
  previewCooperativeName,
  onEditRow,
  onDeleteRow
}: MemberDebtTableViewProps): JSX.Element {
  if (loading) {
    return <div className="page-loading">Borç tablosu yükleniyor...</div>
  }

  if (!report || report.rows.length === 0) {
    return (
      <EmptyState
        message="Bu üye için henüz aidat kaydı yok. Aidat Gir butonu ile ilk aidatı ekleyin."
        compact
      />
    )
  }

  const showRowActions = !previewMode && (onEditRow || onDeleteRow)

  return (
    <div className="member-debt-table-wrap">
      {previewMode && (
        <div className="member-debt-preview-header">
          <div className="member-debt-preview-header__coop">{previewCooperativeName}</div>
          <div className="member-debt-preview-header__subtitle">Aidat Takip Sistemi</div>
          <div className="member-debt-preview-header__meta">
            <span>
              Üye: {report.partner_no} — {report.full_name}
            </span>
            <span>Rapor tarihi: {formatDate(report.as_of_date)}</span>
          </div>
        </div>
      )}

      <div className="table-wrap table-wrap--scroll">
        <table className="data-table member-debt-table">
          <thead>
            <tr>
              <th>Aylar</th>
              <th className="text-right">Aylık Aidat</th>
              <th className="text-right">Faiz Oranı</th>
              <th>Ödenmesi Gereken Tarih</th>
              <th>Ödeme Yapılan Tarih</th>
              <th className="text-right">Ödenen Tutar</th>
              <th className="text-right">Kalan Aidat</th>
              <th className="text-right">Kalan Borç</th>
              <th className="text-right">Aylık Faiz</th>
              <th className="text-right">Gecikme Ayı</th>
              <th className="text-right">Gecikme Faizi</th>
              {showRowActions && <th className="text-center member-debt-table__actions-col">İşlem</th>}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr
                key={row.ledger_entry_id}
                onDoubleClick={() => !row.is_payment_only && onEditRow?.(row)}
                title={!row.is_payment_only && onEditRow ? 'Düzenlemek için çift tıklayın' : undefined}
              >
                <td>{row.period_label}</td>
                <td className="money debit text-right">{formatMoney(row.monthly_due)}</td>
                <td className="text-right">%{row.interest_rate}</td>
                <td>{formatDate(row.due_date)}</td>
                <td>{row.payment_date || '—'}</td>
                <td className="money credit text-right">
                  {row.paid_amount > 0 ? formatMoney(row.paid_amount) : '—'}
                </td>
                <td className="money debit text-right">{formatMoney(row.remaining_due)}</td>
                <td className="money debit text-right">{formatMoney(row.running_debt)}</td>
                <td className="money debit text-right">{formatMoney(row.monthly_interest)}</td>
                <td className="text-right">{row.delay_month_count || '—'}</td>
                <td className="money debit text-right">{formatMoney(row.delay_interest)}</td>
                {showRowActions && !row.is_payment_only && (
                  <td className="text-center">
                    <div className="member-debt-row-actions">
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={() => onEditRow?.(row)}
                        disabled={!row.can_edit}
                        title={row.can_edit ? 'Aidat kaydını düzenle' : 'Bu kayıt düzenlenemez'}
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-danger-outline"
                        onClick={() => onDeleteRow?.(row)}
                        disabled={!row.can_delete}
                        title={row.can_delete ? 'Aidat kaydını sil' : 'Bu kayıt silinemez'}
                      >
                        Sil
                      </button>
                    </div>
                  </td>
                )}
                {showRowActions && row.is_payment_only && <td />}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="member-debt-table__totals">
              <td>
                <strong>TOPLAM</strong>
              </td>
              <td className="money debit text-right">
                <strong>{formatMoney(report.totals.total_due)}</strong>
              </td>
              <td colSpan={3} />
              <td className="money credit text-right">
                <strong>{formatMoney(report.totals.total_paid)}</strong>
              </td>
              <td className="money debit text-right">
                <strong>{formatMoney(report.totals.remaining_principal)}</strong>
              </td>
              <td className="money debit text-right">
                <strong>{formatMoney(report.totals.grand_total)}</strong>
              </td>
              <td />
              <td />
              <td className="money debit text-right">
                <strong>{formatMoney(report.totals.total_delay_interest)}</strong>
              </td>
              {showRowActions && <td />}
            </tr>
            <tr className="member-debt-table__grand">
              <td colSpan={showRowActions ? 12 : 11}>
                <strong>Genel Toplam Borç: {formatMoney(report.totals.grand_total)}</strong>
                <span className="settings-hint" style={{ marginLeft: 12 }}>
                  (Kalan ana borç + toplam gecikme faizi)
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {report.payment_history.length > 0 && (
        <div className="member-payment-history">
          <h4>Ödeme Geçmişi</h4>
          <ul className="member-payment-history__list">
            {report.payment_history.map((item) => (
              <li key={item.payment_id} className="member-payment-history__item">
                {formatDate(item.payment_date)} — {formatMoney(item.amount)}
              </li>
            ))}
          </ul>
        </div>
      )}

    </div>
  )
}
