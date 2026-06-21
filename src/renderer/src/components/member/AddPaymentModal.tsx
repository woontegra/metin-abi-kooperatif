import { useState } from 'react'
import type { MemberPaymentScope, Partner } from '../../../../shared/types'
import { todayISO } from '../../utils/format'

interface AddPaymentModalProps {
  partners: Partner[]
  initialPartnerId?: number
  onClose: () => void
  onSaved: () => void
}

export default function AddPaymentModal({
  partners,
  initialPartnerId,
  onClose,
  onSaved
}: AddPaymentModalProps): JSX.Element {
  const [partnerId, setPartnerId] = useState<number | ''>(initialPartnerId ?? '')
  const [paymentDate, setPaymentDate] = useState(todayISO())
  const [amount, setAmount] = useState<number | ''>('')
  const [paymentScope, setPaymentScope] = useState<MemberPaymentScope>('GENERAL')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!partnerId || amount === '' || Number(amount) <= 0) {
      setError('Üye, tarih ve tutar zorunludur')
      return
    }

    setSubmitting(true)
    setError('')
    const res = await window.api.memberDebtTable.createPayment({
      partner_id: Number(partnerId),
      payment_date: paymentDate,
      amount: Number(amount),
      payment_scope: paymentScope
    })
    setSubmitting(false)

    if (res.success) {
      onSaved()
      onClose()
    } else {
      setError(res.error ?? 'Ödeme kaydedilemedi')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Ödeme Gir</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <form className="modal-body" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}
          <p className="settings-hint">
            Genel ödemede önce aidat faiz/borçları, ardından ek borçlar kapatılır.
          </p>
          <div className="form-grid form-grid--2">
            <div className="form-group form-group--wide">
              <label>Üye *</label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(Number(e.target.value) || '')}
              >
                <option value="">Seçin...</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.partner_no} — {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Ödeme Tarihi *</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Ödenen Tutar *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Ödeme Türü</label>
              <select
                value={paymentScope}
                onChange={(e) => setPaymentScope(e.target.value as MemberPaymentScope)}
              >
                <option value="GENERAL">Genel Ödeme</option>
                <option value="AIDAT_ONLY">Sadece Aidat Borcuna</option>
                <option value="EXTRA_ONLY">Sadece Ek Borçlara</option>
              </select>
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
