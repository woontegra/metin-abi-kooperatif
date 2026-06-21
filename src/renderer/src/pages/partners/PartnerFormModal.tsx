import { useEffect, useState } from 'react'
import type { Partner, PartnerInput } from '../../../../shared/types'
import { SIMPLIFIED_UI } from '../../../../shared/appMode'
import { entityNoLabel, entitySingular } from '../../utils/entityLabels'
import { todayISO } from '../../utils/format'

interface PartnerFormModalProps {
  partner?: Partner | null
  onClose: () => void
  onSaved: () => void
}

const emptyForm: PartnerInput = {
  partner_no: '',
  full_name: '',
  tax_id: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  district: '',
  join_date: todayISO(),
  is_active: 1,
  opening_balance: 0,
  notes: ''
}

export default function PartnerFormModal({
  partner,
  onClose,
  onSaved
}: PartnerFormModalProps): JSX.Element {
  const isEdit = !!partner
  const [form, setForm] = useState<PartnerInput>(emptyForm)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (partner) {
      setForm({
        partner_no: partner.partner_no,
        full_name: partner.full_name,
        tax_id: partner.tax_id ?? '',
        phone: partner.phone ?? '',
        email: partner.email ?? '',
        address: partner.address ?? '',
        city: partner.city ?? '',
        district: partner.district ?? '',
        join_date: partner.join_date ?? todayISO(),
        is_active: partner.is_active,
        opening_balance: partner.opening_balance,
        notes: partner.notes ?? ''
      })
    } else {
      window.api.partners.nextNo().then((result) => {
        if (result.success && result.data) {
          setForm((prev) => ({ ...prev, partner_no: result.data! }))
        }
      })
    }
  }, [partner])

  const updateField = <K extends keyof PartnerInput>(key: K, value: PartnerInput[K]): void => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const handleSubmit = async (): Promise<void> => {
    if (!form.partner_no.trim() || !form.full_name.trim()) {
      setError(`${entityNoLabel} ve ad soyad zorunludur.`)
      return
    }

    setSaving(true)
    setError('')

    const payload: PartnerInput = {
      ...form,
      partner_no: form.partner_no.trim(),
      full_name: form.full_name.trim(),
      tax_id: form.tax_id?.trim() || null,
      phone: form.phone?.trim() || null,
      email: form.email?.trim() || null,
      address: form.address?.trim() || null,
      city: form.city?.trim() || null,
      district: form.district?.trim() || null,
      join_date: form.join_date || null,
      notes: form.notes?.trim() || null
    }

    const result = isEdit
      ? await window.api.partners.update(partner!.id, payload)
      : await window.api.partners.create(payload)

    setSaving(false)

    if (result.success) {
      onSaved()
      onClose()
    } else {
      setError(result.error ?? 'Kayıt sırasında hata oluştu')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{isEdit ? `${entitySingular} Düzenle` : `Yeni ${entitySingular}`}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Kapat
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-grid">
            <div className="form-group">
              <label>{entityNoLabel} *</label>
              <input
                value={form.partner_no}
                onChange={(e) => updateField('partner_no', e.target.value)}
                disabled={isEdit && !SIMPLIFIED_UI}
              />
            </div>
            <div className="form-group">
              <label>Ad Soyad / Ünvan *</label>
              <input
                value={form.full_name}
                onChange={(e) => updateField('full_name', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>T.C. / Vergi No</label>
              <input
                value={form.tax_id ?? ''}
                onChange={(e) => updateField('tax_id', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Telefon</label>
              <input
                value={form.phone ?? ''}
                onChange={(e) => updateField('phone', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>E-posta</label>
              <input
                type="email"
                value={form.email ?? ''}
                onChange={(e) => updateField('email', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Giriş Tarihi</label>
              <input
                type="date"
                value={form.join_date ?? ''}
                onChange={(e) => updateField('join_date', e.target.value)}
              />
            </div>
            <div className="form-group full-width">
              <label>Ev Adresi</label>
              <input
                value={form.address ?? ''}
                onChange={(e) => updateField('address', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>İl</label>
              <input
                value={form.city ?? ''}
                onChange={(e) => updateField('city', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>İlçe</label>
              <input
                value={form.district ?? ''}
                onChange={(e) => updateField('district', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Devreden Bakiye</label>
              <input
                type="number"
                step="0.01"
                value={form.opening_balance ?? 0}
                onChange={(e) => updateField('opening_balance', Number(e.target.value))}
                disabled={isEdit}
              />
            </div>
            <div className="form-group">
              <label>Durum</label>
              <select
                value={form.is_active ?? 1}
                onChange={(e) => updateField('is_active', Number(e.target.value))}
              >
                <option value={1}>Aktif</option>
                <option value={0}>Pasif</option>
              </select>
            </div>
            <div className="form-group full-width">
              <label>Açıklama / Not</label>
              <textarea
                value={form.notes ?? ''}
                onChange={(e) => updateField('notes', e.target.value)}
              />
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            İptal
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  )
}
