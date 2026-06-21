import { useState } from 'react'
import type { MemberPaymentHistoryItem } from '../../../../shared/types'

interface EditPaymentModalProps {
  payment: MemberPaymentHistoryItem
  partnerId: number
  onClose: () => void
  onSaved: () => void
}

export default function EditPaymentModal({
  payment,
  partnerId,
  onClose,
  onSaved
}: EditPaymentModalProps): JSX.Element {
  const [paymentDate, setPaymentDate] = useState(payment.payment_date)
  const [amount, setAmount] = useState(payment.amount)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (amount <= 0) {
      setError('Geçerli bir tutar girin')
      return
    }

    setSubmitting(true)
    setError('')
    const res = await window.api.memberDebtTable.updatePayment(payment.payment_id, partnerId, {
      payment_date: paymentDate,
      amount
    })
    setSubmitting(false)

    if (res.success) {
      onSaved()
      onClose()
    } else {
      setError(res.error ?? 'Ödeme güncellenemedi')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Ödeme Düzenle</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <form className="modal-body" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-grid form-grid--2">
            <div className="form-group">
              <label>Ödeme Tarihi</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Ödeme Tutarı</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn btn-sm" onClick={onClose}>
              İptal
            </button>
            <button type="submit" className="btn btn-sm btn-primary" disabled={submitting}>
              {submitting ? 'Kaydediliyor...' : 'Kaydet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
