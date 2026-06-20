import type { InterestRunDetail } from '../../../../shared/types'
import { formatDate, formatMoney, formatPeriod } from '../../utils/format'
import DataPanel from '../ui/DataPanel'
import EmptyState from '../ui/EmptyState'

interface InterestRunDetailModalProps {
  detail: InterestRunDetail
  onClose: () => void
}

export default function InterestRunDetailModal({
  detail,
  onClose
}: InterestRunDetailModalProps): JSX.Element {
  const { run, policy, items } = detail

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            Faiz İşlem Detayı — {formatPeriod(run.period_year, run.period_month)}
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Kapat
          </button>
        </div>
        <div className="modal-body">
          <div className="detail-grid">
            <div className="detail-field">
              <span className="detail-field__label">Hesaplama Tarihi</span>
              <span className="detail-field__value">{formatDate(run.calculation_date)}</span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Faiz Oranı</span>
              <span className="detail-field__value">%{run.interest_rate}</span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Ortak Sayısı</span>
              <span className="detail-field__value">{run.affected_partner_count}</span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Toplam Ana Borç</span>
              <span className="detail-field__value money debit">
                {formatMoney(run.total_principal)}
              </span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Toplam Faiz</span>
              <span className="detail-field__value money debit">
                {formatMoney(run.total_interest)}
              </span>
            </div>
            <div className="detail-field detail-field--wide">
              <span className="detail-field__label">Politika</span>
              <span className="detail-field__value">
                {policy
                  ? `${formatDate(policy.start_date)} — ${formatDate(policy.end_date)} | %${policy.monthly_rate}`
                  : '—'}
              </span>
            </div>
            <div className="detail-field detail-field--wide">
              <span className="detail-field__label">Açıklama</span>
              <span className="detail-field__value">{run.description || '—'}</span>
            </div>
          </div>

          <DataPanel title="İşlenen Faiz Satırları" noPadding>
            {items.length === 0 ? (
              <EmptyState message="Detay satırı bulunamadı." compact />
            ) : (
              <div className="table-wrap table-wrap--compact">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Ortak</th>
                      <th>Tahakkuk Dönemi</th>
                      <th className="text-right">Ana Borç</th>
                      <th className="text-right">Kalan Borç</th>
                      <th className="text-right">Oran</th>
                      <th className="text-right">Faiz</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.ledger_entry_id}>
                        <td>
                          {item.partner_no} — {item.full_name}
                        </td>
                        <td>
                          {formatPeriod(item.accrual_period_year, item.accrual_period_month)}
                        </td>
                        <td className="money debit">{formatMoney(item.principal_amount)}</td>
                        <td className="money debit">{formatMoney(item.remaining_principal)}</td>
                        <td className="text-right">%{item.interest_rate}</td>
                        <td className="money debit">{formatMoney(item.interest_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataPanel>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Tamam
          </button>
        </div>
      </div>
    </div>
  )
}
