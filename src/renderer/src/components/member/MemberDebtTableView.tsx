import type {
  MemberDebtTableReport,
  MemberDebtTableRow,
  MemberExtraDebtRow
} from '../../../../shared/types'
import { formatDate, formatMoney } from '../../utils/format'
import EmptyState from '../ui/EmptyState'

interface MemberDebtTableViewProps {
  report: MemberDebtTableReport | null
  loading?: boolean
  previewMode?: boolean
  previewCooperativeName?: string
  canWrite?: boolean
  onEditRow?: (row: MemberDebtTableRow) => void
  onDeleteRow?: (row: MemberDebtTableRow) => void
  onEditExtraDebt?: (row: MemberExtraDebtRow) => void
  onDeleteExtraDebt?: (row: MemberExtraDebtRow) => void
}

export default function MemberDebtTableView({
  report,
  loading = false,
  previewMode = false,
  previewCooperativeName,
  canWrite = true,
  onEditRow,
  onDeleteRow,
  onEditExtraDebt,
  onDeleteExtraDebt
}: MemberDebtTableViewProps): JSX.Element {
  if (loading) {
    return <div className="page-loading">Borç tablosu yükleniyor...</div>
  }

  if (!report) {
    return <EmptyState message="Üye seçin veya borç tablosunu yükleyin." compact />
  }

  const hasAidatRows = report.rows.length > 0
  const hasExtraDebts = (report.extra_debts?.length ?? 0) > 0
  const showRowActions = !previewMode && canWrite && (onEditRow || onDeleteRow)
  const showExtraActions = !previewMode && canWrite && (onEditExtraDebt || onDeleteExtraDebt)

  if (!hasAidatRows && !hasExtraDebts) {
    return (
      <EmptyState
        message="Bu üye için henüz aidat veya ek borç kaydı yok. Aidat Gir veya Ek Borç Gir ile kayıt ekleyin."
        compact
      />
    )
  }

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

      {hasAidatRows && (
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
                        >
                          Düzenle
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-danger-outline"
                          onClick={() => onDeleteRow?.(row)}
                          disabled={!row.can_delete}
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
            </tfoot>
          </table>
        </div>
      )}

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

      {hasExtraDebts && (
        <div className="member-extra-debts-section">
          <h4>Ek Borçlar</h4>
          <div className="table-wrap table-wrap--scroll">
            <table className="data-table member-extra-debts-table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>İşlem Türü</th>
                  <th>Açıklama</th>
                  <th>Son Ödeme Tarihi</th>
                  <th className="text-right">Faiz</th>
                  <th className="text-right">Borç</th>
                  <th className="text-right">Ödenen</th>
                  <th className="text-right">Kalan</th>
                  {showExtraActions && <th className="text-center">İşlem</th>}
                </tr>
              </thead>
              <tbody>
                {report.extra_debts.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDate(row.debt_date)}</td>
                    <td>{row.debt_type_label}</td>
                    <td>{row.description || '—'}</td>
                    <td>{row.due_date ? formatDate(row.due_date) : '—'}</td>
                    <td className="money debit text-right">{formatMoney(row.interest_amount)}</td>
                    <td className="money debit text-right">{formatMoney(row.amount)}</td>
                    <td className="money credit text-right">{formatMoney(row.paid_amount)}</td>
                    <td className="money debit text-right">{formatMoney(row.remaining_amount)}</td>
                    {showExtraActions && (
                      <td className="text-center">
                        <div className="member-debt-row-actions">
                          <button
                            type="button"
                            className="btn btn-xs"
                            onClick={() => onEditExtraDebt?.(row)}
                            disabled={!row.can_edit}
                          >
                            Düzenle
                          </button>
                          <button
                            type="button"
                            className="btn btn-xs btn-danger-outline"
                            onClick={() => onDeleteExtraDebt?.(row)}
                            disabled={!row.can_delete}
                          >
                            Sil
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="member-debt-summary-totals">
        <div>
          <strong>Kalan Aidat Borcu:</strong> {formatMoney(report.totals.grand_total)}
        </div>
        <div>
          <strong>Ek Borçlar:</strong> {formatMoney(report.totals.extra_debts_total ?? 0)}
        </div>
        <div className="member-debt-summary-totals__grand">
          <strong>Genel Toplam Borç:</strong>{' '}
          {formatMoney(report.totals.general_grand_total ?? report.totals.grand_total)}
        </div>
      </div>
    </div>
  )
}
