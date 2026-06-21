import { useEffect, useState } from 'react'
import type { Partner } from '../../../../shared/types'
import { MONTH_NAMES } from '../../utils/format'

interface AddDueModalProps {
  partners: Partner[]
  initialPartnerId?: number
  onClose: () => void
  onSaved: () => void
}

export default function AddDueModal({
  partners,
  initialPartnerId,
  onClose,
  onSaved
}: AddDueModalProps): JSX.Element {
  const now = new Date()
  const [partnerId, setPartnerId] = useState<number | ''>(initialPartnerId ?? '')
  const [periodMonth, setPeriodMonth] = useState(now.getMonth() + 1)
  const [periodYear, setPeriodYear] = useState(now.getFullYear())
  const [amount, setAmount] = useState<number | ''>(4000)
  const [dueDate, setDueDate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (periodYear && periodMonth) {
      window.api.memberDebtTable.defaultDueDate(periodYear, periodMonth).then((res) => {
        if (res.success && res.data) setDueDate(res.data)
      })
    }
  }, [periodYear, periodMonth])

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!partnerId || amount === '' || Number(amount) <= 0) {
      setError('Üye, dönem ve tutar zorunludur')
      return
    }
    if (!dueDate) {
      setError('Son ödeme tarihi zorunludur')
      return
    }

    setSubmitting(true)
    setError('')
    const res = await window.api.memberDebtTable.createDue({
      partner_id: Number(partnerId),
      period_year: periodYear,
      period_month: periodMonth,
      amount: Number(amount),
      due_date: dueDate
    })
    setSubmitting(false)

    if (res.success) {
      onSaved()
      onClose()
    } else {
      setError(res.error ?? 'Aidat kaydedilemedi')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Aidat Gir</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <form className="modal-body" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}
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
              <label>Dönem Ayı *</label>
              <select
                value={periodMonth}
                onChange={(e) => setPeriodMonth(Number(e.target.value))}
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Dönem Yılı *</label>
              <input
                type="number"
                value={periodYear}
                onChange={(e) => setPeriodYear(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Aidat Tutarı *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Son Ödeme Tarihi *</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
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
