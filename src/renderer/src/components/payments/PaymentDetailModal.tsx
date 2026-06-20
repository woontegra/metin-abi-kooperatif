import { useState } from 'react'
import type { PaymentDetail } from '../../../../shared/types'
import { formatDate, formatMoney, formatPeriod } from '../../utils/format'
import DataPanel from '../ui/DataPanel'
import EmptyState from '../ui/EmptyState'

interface PaymentDetailModalProps {
  detail: PaymentDetail
  onClose: () => void
}

function isCancelledMessage(message?: string): boolean {
  return message === 'Kayıt iptal edildi'
}

export default function PaymentDetailModal({
  detail,
  onClose
}: PaymentDetailModalProps): JSX.Element {
  const { payment, ledger_entry, allocations } = detail
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const runDocumentAction = async (
    action: 'create' | 'print' | 'save'
  ): Promise<void> => {
    setBusy(true)
    setError('')
    setMessage('')

    let res
    if (action === 'create') {
      res = await window.api.documents.createPaymentReceipt(payment.id)
    } else if (action === 'print') {
      res = await window.api.documents.printPaymentReceipt(payment.id)
    } else {
      res = await window.api.documents.savePaymentReceipt(payment.id)
    }

    setBusy(false)

    if (res.success && res.data) {
      if (action === 'print') {
        setMessage('Makbuz yazdırma penceresi açıldı.')
      } else if (action === 'save') {
        setMessage(`PDF kaydedildi: ${res.data.file_path}`)
      } else {
        setMessage(`PDF makbuz oluşturuldu: ${res.data.file_path}`)
      }
    } else if (!isCancelledMessage(res.error)) {
      setError(res.error ?? 'İşlem başarısız')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Ödeme Detayı — {payment.partner_no} {payment.full_name}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Kapat
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}

          <div className="detail-grid">
            <div className="detail-field">
              <span className="detail-field__label">Ödeme Tarihi</span>
              <span className="detail-field__value">{formatDate(payment.payment_date)}</span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Tutar</span>
              <span className="detail-field__value money credit">{formatMoney(payment.amount)}</span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Yöntem</span>
              <span className="detail-field__value">{payment.payment_method}</span>
            </div>
            <div className="detail-field">
              <span className="detail-field__label">Makbuz No</span>
              <span className="detail-field__value">{payment.receipt_no || '—'}</span>
            </div>
            <div className="detail-field detail-field--wide">
              <span className="detail-field__label">Açıklama</span>
              <span className="detail-field__value">{payment.description || '—'}</span>
            </div>
          </div>

          {ledger_entry && (
            <div className="payment-detail-section">
              <DataPanel title="Cari Hareket Kaydı" noPadding>
                <div className="table-wrap table-wrap--compact">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tarih</th>
                        <th>Tip</th>
                        <th>Açıklama</th>
                        <th className="text-right">Alacak</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{formatDate(ledger_entry.entry_date)}</td>
                        <td>{ledger_entry.entry_type}</td>
                        <td>{ledger_entry.description || '—'}</td>
                        <td className="money credit">{formatMoney(ledger_entry.credit)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </DataPanel>
            </div>
          )}

          <DataPanel title="Borç Dağılımı" subtitle="Ödemenin kapattığı borç satırları" noPadding>
            {allocations.length === 0 ? (
              <EmptyState
                message="Bu ödeme herhangi bir borç satırına dağıtılmadı (fazla ödeme/alacak)."
                compact
              />
            ) : (
              <div className="table-wrap table-wrap--compact">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Borç Dönemi</th>
                      <th>Dağıtım</th>
                      <th>İşlem Tipi</th>
                      <th>Açıklama</th>
                      <th className="text-right">Borç</th>
                      <th className="text-right">Dağıtılan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocations.map((row) => (
                      <tr key={row.id}>
                        <td>
                          {formatPeriod(
                            row.debt_period_year ?? row.period_year,
                            row.debt_period_month ?? row.period_month
                          )}
                        </td>
                        <td>
                          {row.allocation_type === 'INTEREST'
                            ? 'Faiz'
                            : row.allocation_type === 'EXPENSE'
                              ? 'Masraf/İhtar'
                              : row.allocation_type === 'PRINCIPAL'
                                ? 'Ana Borç'
                                : '—'}
                        </td>
                        <td>{row.entry_type}</td>
                        <td className="cell-ellipsis">{row.description || '—'}</td>
                        <td className="money debit">{formatMoney(row.debit_amount)}</td>
                        <td className="money credit">{formatMoney(row.allocated_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataPanel>
        </div>
        <div className="modal-footer modal-footer--split">
          <div className="modal-footer__left">
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => runDocumentAction('create')}
            >
              PDF Makbuz Oluştur
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => runDocumentAction('print')}
            >
              Yazdır
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => runDocumentAction('save')}
            >
              Klasöre Kaydet
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Tamam
          </button>
        </div>
      </div>
    </div>
  )
}
