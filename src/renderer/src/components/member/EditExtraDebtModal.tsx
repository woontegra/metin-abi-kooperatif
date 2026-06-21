import { useEffect, useState } from 'react'
import type { MemberExtraDebtRow, MemberExtraDebtType } from '../../../../shared/types'
import { MEMBER_EXTRA_DEBT_TYPE_LABELS } from '../../../../shared/cashCategories'

const DEBT_TYPES: MemberExtraDebtType[] = ['NOTARY_NOTICE', 'SEREFIYE', 'OTHER']

interface EditExtraDebtModalProps {
  debt: MemberExtraDebtRow
  onClose: () => void
  onSaved: () => void
}

export default function EditExtraDebtModal({
  debt,
  onClose,
  onSaved
}: EditExtraDebtModalProps): JSX.Element {
  const [debtType, setDebtType] = useState<MemberExtraDebtType>(debt.debt_type)
  const [debtDate, setDebtDate] = useState(debt.debt_date)
  const [amount, setAmount] = useState(debt.amount)
  const [dueDate, setDueDate] = useState(debt.due_date ?? '')
  const [interestEnabled, setInterestEnabled] = useState(debt.interest_enabled === 1)
  const [description, setDescription] = useState(debt.description ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (debtType === 'NOTARY_NOTICE') {
      setInterestEnabled(false)
    }
  }, [debtType])

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (amount <= 0) {
      setError('Tutar sıfırdan büyük olmalıdır')
      return
    }

    setSubmitting(true)
    setError('')
    const res = await window.api.memberExtraDebts.update(debt.id, debt.partner_id, {
      debt_date: debtDate,
      debt_type: debtType,
      amount,
      due_date: dueDate || null,
      interest_enabled: debtType === 'NOTARY_NOTICE' ? 0 : interestEnabled ? 1 : 0,
      description: description.trim() || null
    })
    setSubmitting(false)

    if (res.success) {
      onSaved()
      onClose()
    } else {
      setError(res.error ?? 'Ek borç güncellenemedi')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Ek Borç Düzenle</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Kapat
          </button>
        </div>
        <form className="modal-body" onSubmit={handleSubmit}>
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-grid form-grid--2">
            <div className="form-group">
              <label>İşlem Türü *</label>
              <select
                value={debtType}
                onChange={(e) => setDebtType(e.target.value as MemberExtraDebtType)}
              >
                {DEBT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {MEMBER_EXTRA_DEBT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Tarih *</label>
              <input type="date" value={debtDate} onChange={(e) => setDebtDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Tutar *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label>Son Ödeme Tarihi</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Faiz İşlesin mi?</label>
              <select
                value={interestEnabled ? '1' : '0'}
                disabled={debtType === 'NOTARY_NOTICE'}
                onChange={(e) => setInterestEnabled(e.target.value === '1')}
              >
                <option value="0">Hayır</option>
                <option value="1">Evet</option>
              </select>
            </div>
            <div className="form-group form-group--wide">
              <label>Açıklama</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          <div className="modal-footer">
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
