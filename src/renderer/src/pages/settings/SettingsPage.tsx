import { useCallback, useEffect, useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import {
  APP_FULL_NAME,
  APP_VERSION,
  DEVELOPER_CREDIT
} from '../../../../shared/branding'
import type {
  AppSettingsAll,
  DataInfo,
  GeneralSettingsPayload,
  AccrualSettingsPayload,
  InterestPolicy,
  InterestPolicyInput,
  YearlyInterestPolicyInput
} from '../../../../shared/types'
import { useAuth } from '../../context/AuthContext'
import UsersSection from '../../components/settings/UsersSection'
import DemoDataSection from '../../components/settings/DemoDataSection'
import DataPanel from '../../components/ui/DataPanel'
import EmptyState from '../../components/ui/EmptyState'
import StatusBadge from '../../components/ui/StatusBadge'
import {
  formatDate,
  formatDateTime,
  MONTH_NAMES,
  todayISO
} from '../../utils/format'

type SettingsSection = 'general' | 'accrual' | 'interest' | 'data' | 'users' | 'about'

interface LayoutContext {
  reloadSettings?: () => void
}

const EMPTY_POLICY_FORM: InterestPolicyInput = {
  start_date: `${new Date().getFullYear()}-01-01`,
  end_date: `${new Date().getFullYear()}-12-31`,
  is_active: 1,
  monthly_rate: 5,
  decision_date: todayISO(),
  decision_description: ''
}

export default function SettingsPage(): JSX.Element {
  const { reloadSettings } = useOutletContext<LayoutContext>()
  const { isAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialSection = (searchParams.get('section') as SettingsSection) || 'general'
  const [section, setSection] = useState<SettingsSection>(
    ['general', 'accrual', 'interest', 'data', 'users', 'about'].includes(initialSection)
      ? initialSection
      : 'general'
  )
  const [loading, setLoading] = useState(true)
  const [settings, setSettings] = useState<AppSettingsAll | null>(null)
  const [dataInfo, setDataInfo] = useState<DataInfo | null>(null)
  const [policies, setPolicies] = useState<InterestPolicy[]>([])

  const loadAll = useCallback(async () => {
    setLoading(true)
    const [settingsRes, dataRes, policiesRes] = await Promise.all([
      window.api.settings.getAll(),
      window.api.settings.getDataInfo(),
      window.api.interestPolicies.list()
    ])
    if (settingsRes.success && settingsRes.data) setSettings(settingsRes.data)
    if (dataRes.success && dataRes.data) setDataInfo(dataRes.data)
    if (policiesRes.success && policiesRes.data) setPolicies(policiesRes.data)
    setLoading(false)
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    const sectionParam = searchParams.get('section') as SettingsSection | null
    if (
      sectionParam &&
      ['general', 'accrual', 'interest', 'data', 'users', 'about'].includes(sectionParam)
    ) {
      setSection(sectionParam)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear()
    return [y - 1, y, y + 1, y + 2]
  }, [])

  const navItems = useMemo(() => {
    const items: Array<{ key: SettingsSection; label: string }> = [
      { key: 'general', label: 'Kooperatif Bilgileri' },
      { key: 'accrual', label: 'Aidat / Tahakkuk' },
      { key: 'interest', label: 'Faiz Kararları' },
      { key: 'data', label: 'Veri / Yedekleme' }
    ]
    if (isAdmin) items.push({ key: 'users', label: 'Kullanıcılar' })
    items.push({ key: 'about', label: 'Hakkında' })
    return items
  }, [isAdmin])

  if (loading || !settings) {
    return <div className="page-loading">Ayarlar yükleniyor...</div>
  }

  return (
    <div className="settings-page">
      <div className="settings-page__layout">
        <nav className="settings-nav">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`settings-nav__item${section === item.key ? ' settings-nav__item--active' : ''}`}
              onClick={() => setSection(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="settings-page__content">
          {section === 'general' && (
            <GeneralSection
              initial={settings.general}
              onSaved={(data) => {
                setSettings(data)
                reloadSettings?.()
              }}
            />
          )}
          {section === 'accrual' && (
            <AccrualSection
              initial={settings.accrual}
              yearOptions={yearOptions}
              onSaved={(data) => {
                setSettings(data)
                reloadSettings?.()
              }}
            />
          )}
          {section === 'interest' && (
            <InterestSection
              policies={policies}
              onRefresh={loadAll}
            />
          )}
          {section === 'data' && dataInfo && (
            <>
              <DataSection info={dataInfo} />
              {isAdmin && <DemoDataSection onCreated={() => reloadSettings?.()} />}
            </>
          )}
          {section === 'users' && isAdmin && <UsersSection />}
          {section === 'about' && <AboutSection />}
        </div>
      </div>
    </div>
  )
}

function GeneralSection({
  initial,
  onSaved
}: {
  initial: AppSettingsAll['general']
  onSaved: (data: AppSettingsAll) => void
}): JSX.Element {
  const [form, setForm] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setForm(initial)
  }, [initial])

  const handleSave = async (): Promise<void> => {
    if (!form.cooperative_name.trim()) {
      setError('Kooperatif adı zorunludur.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    const payload: GeneralSettingsPayload = { ...form }
    const res = await window.api.settings.updateGeneral(payload)
    setSaving(false)
    if (res.success && res.data) {
      setMessage('Kooperatif bilgileri kaydedildi.')
      onSaved(res.data)
    } else {
      setError(res.error ?? 'Kayıt başarısız')
    }
  }

  return (
    <DataPanel title="Kooperatif Bilgileri" subtitle="Rapor ve çıktılarda kullanılacak bilgiler">
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      <div className="form-grid">
        <div className="form-group">
          <label>Kooperatif Adı *</label>
          <input
            value={form.cooperative_name}
            onChange={(e) => setForm({ ...form, cooperative_name: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>Yetkili Kişi</label>
          <input
            value={form.authorized_person}
            onChange={(e) => setForm({ ...form, authorized_person: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>Telefon</label>
          <input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>E-posta</label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div className="form-group full-width">
          <label>Adres</label>
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>İl</label>
          <input
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>İlçe</label>
          <input
            value={form.district}
            onChange={(e) => setForm({ ...form, district: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>Vergi No / Sicil No</label>
          <input
            value={form.tax_id}
            onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
          />
        </div>
        <div className="form-group full-width">
          <label>Açıklama</label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </div>
      </div>
      <div className="settings-form__actions">
        <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </div>
    </DataPanel>
  )
}

function AccrualSection({
  initial,
  yearOptions,
  onSaved
}: {
  initial: AppSettingsAll['accrual']
  yearOptions: number[]
  onSaved: (data: AppSettingsAll) => void
}): JSX.Element {
  const [form, setForm] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setForm(initial)
  }, [initial])

  const handleSave = async (): Promise<void> => {
    const amount = Number(form.default_monthly_dues)
    const lastDay = Number(form.last_payment_day)
    if (Number.isNaN(amount) || amount < 0) {
      setError('Varsayılan aidat tutarı geçerli bir değer olmalıdır.')
      return
    }
    if (Number.isNaN(lastDay) || lastDay < 1 || lastDay > 28) {
      setError('Son ödeme günü 1–28 arasında olmalıdır.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    const payload: AccrualSettingsPayload = { ...form }
    const res = await window.api.settings.updateAccrualSettings(payload)
    setSaving(false)
    if (res.success && res.data) {
      setMessage('Aidat / tahakkuk ayarları kaydedildi.')
      onSaved(res.data)
    } else {
      setError(res.error ?? 'Kayıt başarısız')
    }
  }

  return (
    <DataPanel title="Aidat / Tahakkuk Ayarları" subtitle="Tahakkuk ekranı varsayılan değerleri">
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      <div className="form-grid">
        <div className="form-group">
          <label>Varsayılan Aylık Aidat Tutarı</label>
          <div className="input-money">
            <input
              type="number"
              step="0.01"
              min="0"
              className="input-money__field"
              value={form.default_monthly_dues}
              onChange={(e) => setForm({ ...form, default_monthly_dues: e.target.value })}
            />
            <span className="input-money__suffix">₺</span>
          </div>
        </div>
        <div className="form-group">
          <label>Varsayılan Son Ödeme Günü</label>
          <input
            type="number"
            min="1"
            max="28"
            value={form.last_payment_day}
            onChange={(e) => setForm({ ...form, last_payment_day: e.target.value })}
          />
        </div>
        <div className="form-group full-width">
          <label>Varsayılan Tahakkuk Açıklaması</label>
          <input
            value={form.default_accrual_description}
            placeholder="Örn: Ocak 2026 aidat tahakkuku"
            onChange={(e) => setForm({ ...form, default_accrual_description: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>Aktif Dönem Ayı</label>
          <select
            value={form.active_period_month}
            onChange={(e) => setForm({ ...form, active_period_month: e.target.value })}
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={String(i + 1)}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Aktif Dönem Yılı</label>
          <select
            value={form.active_period_year}
            onChange={(e) => setForm({ ...form, active_period_year: e.target.value })}
          >
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="settings-hint">
        Aktif dönem; üst başlık, yönetim paneli kontrolleri ve tahakkuk/faiz dönem varsayılanlarında
        kullanılır.
      </p>
      <div className="settings-form__actions">
        <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </div>
    </DataPanel>
  )
}

function InterestSection({
  policies,
  onRefresh
}: {
  policies: InterestPolicy[]
  onRefresh: () => Promise<void>
}): JSX.Element {
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<InterestPolicy | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [yearlySaving, setYearlySaving] = useState(false)
  const [bulkSaving, setBulkSaving] = useState(false)
  const currentYear = new Date().getFullYear()
  const [yearlyForm, setYearlyForm] = useState<YearlyInterestPolicyInput>({
    year: currentYear,
    monthly_rate: 5,
    is_active: 1,
    decision_date: todayISO(),
    decision_description: ''
  })

  const yearOptions = useMemo(() => {
    const years: number[] = []
    for (let y = currentYear - 5; y <= currentYear + 3; y += 1) years.push(y)
    return years
  }, [currentYear])

  const sortedPolicies = useMemo(
    () => [...policies].sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [policies]
  )

  const openNew = (): void => {
    setEditing(null)
    setShowModal(true)
  }

  const openEdit = (policy: InterestPolicy): void => {
    setEditing(policy)
    setShowModal(true)
  }

  const handleToggleActive = async (policy: InterestPolicy): Promise<void> => {
    setError('')
    setMessage('')
    const next = policy.is_active ? 0 : 1
    const res = await window.api.interestPolicies.setActive(policy.id, next)
    if (res.success) {
      setMessage(next ? 'Faiz kararı aktif yapıldı.' : 'Faiz kararı pasif yapıldı.')
      await onRefresh()
    } else {
      setError(res.error ?? 'Durum güncellenemedi')
    }
  }

  const handleDelete = async (policy: InterestPolicy): Promise<void> => {
    if (!confirm(`"${policy.decision_description ?? 'Faiz kararı'}" silinsin mi?`)) return
    setError('')
    setMessage('')
    const res = await window.api.interestPolicies.delete(policy.id)
    if (res.success) {
      setMessage('Faiz kararı silindi.')
      await onRefresh()
    } else {
      setError(res.error ?? 'Silme işlemi başarısız')
    }
  }

  const handleCreateYearly = async (): Promise<void> => {
    setError('')
    setMessage('')
    setYearlySaving(true)
    const res = await window.api.interestPolicies.createYearly({
      ...yearlyForm,
      decision_description:
        yearlyForm.decision_description?.trim() ||
        `${yearlyForm.year} Yönetim Kurulu Kararı - Aylık %${yearlyForm.is_active ? yearlyForm.monthly_rate : 0}`
    })
    setYearlySaving(false)
    if (res.success) {
      setMessage(`${yearlyForm.year} yılı faiz kararı eklendi.`)
      await onRefresh()
    } else {
      setError(res.error ?? 'Yıllık faiz kararı eklenemedi')
    }
  }

  const handleBulkCreate = async (): Promise<void> => {
    const confirmMsg =
      '2024, 2025 ve 2026 yılları için aylık %5 aktif faiz kararı oluşturulacak. Devam edilsin mi?'
    if (!confirm(confirmMsg)) return

    setError('')
    setMessage('')
    setBulkSaving(true)
    const res = await window.api.interestPolicies.createBulkYears({
      start_year: 2024,
      end_year: 2026,
      monthly_rate: 5,
      is_active: 1
    })
    setBulkSaving(false)
    if (res.success && res.data) {
      setMessage(res.data.message)
      await onRefresh()
    } else {
      setError(res.error ?? 'Toplu faiz kararı eklenemedi')
    }
  }

  return (
    <>
      <DataPanel title="Yıllık Faiz Kararı Oluştur" subtitle="01.01 — 31.12 aralığı otomatik tanımlanır">
        <div className="form-grid">
          <div className="form-group">
            <label>Yıl</label>
            <select
              value={yearlyForm.year}
              onChange={(e) => setYearlyForm({ ...yearlyForm, year: Number(e.target.value) })}
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Aylık Faiz Oranı (%)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={yearlyForm.monthly_rate}
              disabled={yearlyForm.is_active !== 1}
              onChange={(e) =>
                setYearlyForm({ ...yearlyForm, monthly_rate: Number(e.target.value) })
              }
            />
          </div>
          <div className="form-group">
            <label>Aktif / Pasif</label>
            <select
              value={yearlyForm.is_active}
              onChange={(e) =>
                setYearlyForm({ ...yearlyForm, is_active: Number(e.target.value) })
              }
            >
              <option value={1}>Aktif</option>
              <option value={0}>Pasif (%0)</option>
            </select>
          </div>
          <div className="form-group">
            <label>Karar Tarihi</label>
            <input
              type="date"
              value={yearlyForm.decision_date}
              onChange={(e) => setYearlyForm({ ...yearlyForm, decision_date: e.target.value })}
            />
          </div>
          <div className="form-group form-group--wide">
            <label>Açıklama</label>
            <input
              value={yearlyForm.decision_description ?? ''}
              placeholder={`${yearlyForm.year} Yönetim Kurulu Kararı - Aylık %5`}
              onChange={(e) =>
                setYearlyForm({ ...yearlyForm, decision_description: e.target.value })
              }
            />
          </div>
        </div>
        <div className="settings-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleCreateYearly}
            disabled={yearlySaving}
          >
            {yearlySaving ? 'Ekleniyor...' : 'Yıllık Kararı Ekle'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleBulkCreate}
            disabled={bulkSaving}
          >
            {bulkSaving ? 'Oluşturuluyor...' : '2024-2026 arası %5 faiz kararlarını oluştur'}
          </button>
        </div>
        <p className="settings-hint">
          Her yıl için ayrı karar tanımlayabilirsiniz. Tarih aralıkları çakışıyorsa kayıt
          engellenir.
        </p>
      </DataPanel>

      <DataPanel
        title="Faiz Kararları Yönetimi"
        subtitle="Yıl / dönem bazlı faiz oranı tanımları"
        actions={
          <button type="button" className="btn btn-sm btn-primary" onClick={openNew}>
            Gelişmiş Karar Ekle
          </button>
        }
        noPadding
      >
        <div className="settings-policy-warning">
          Faiz kararı değişiklikleri geçmişte işlenmiş faiz kayıtlarını değiştirmez.
        </div>

        {error && <div className="alert alert-error settings-alert-inset">{error}</div>}
        {message && <div className="alert alert-success settings-alert-inset">{message}</div>}

        {sortedPolicies.length === 0 ? (
          <EmptyState
            message="Henüz faiz kararı tanımlanmamış. Yıllık karar ekleyerek başlayın."
            compact
          />
        ) : (
          <div className="table-wrap table-wrap--compact">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Yıl</th>
                  <th>Başlangıç</th>
                  <th>Bitiş</th>
                  <th>Durum</th>
                  <th className="text-right">Aylık Oran</th>
                  <th>Karar Tarihi</th>
                  <th>Açıklama</th>
                  <th>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {sortedPolicies.map((p) => (
                  <tr key={p.id}>
                    <td>{p.start_date.slice(0, 4)}</td>
                    <td>{formatDate(p.start_date)}</td>
                    <td>{formatDate(p.end_date)}</td>
                    <td>
                      <StatusBadge active={p.is_active === 1} />
                    </td>
                    <td className="text-right">%{p.monthly_rate}</td>
                    <td>{formatDate(p.decision_date)}</td>
                    <td className="cell-ellipsis">{p.decision_description || '—'}</td>
                    <td>
                      <div className="settings-row-actions">
                        <button type="button" className="btn btn-sm" onClick={() => openEdit(p)}>
                          Düzenle
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => handleToggleActive(p)}
                        >
                          {p.is_active ? 'Pasif Yap' : 'Aktif Yap'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(p)}
                        >
                          Sil
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataPanel>

      {showModal && (
        <InterestPolicyModal
          policy={editing}
          onClose={() => setShowModal(false)}
          onSaved={async () => {
            setShowModal(false)
            setMessage(editing ? 'Faiz kararı güncellendi.' : 'Yeni faiz kararı eklendi.')
            await onRefresh()
          }}
        />
      )}
    </>
  )
}

function InterestPolicyModal({
  policy,
  onClose,
  onSaved
}: {
  policy: InterestPolicy | null
  onClose: () => void
  onSaved: () => void
}): JSX.Element {
  const [form, setForm] = useState<InterestPolicyInput>(() =>
    policy
      ? {
          start_date: policy.start_date,
          end_date: policy.end_date,
          is_active: policy.is_active,
          monthly_rate: policy.monthly_rate,
          decision_date: policy.decision_date,
          decision_description: policy.decision_description ?? ''
        }
      : { ...EMPTY_POLICY_FORM }
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async (): Promise<void> => {
    if (!form.start_date || !form.end_date || !form.decision_date) {
      setError('Tarih alanları zorunludur.')
      return
    }
    if (form.start_date > form.end_date) {
      setError('Başlangıç tarihi bitiş tarihinden sonra olamaz.')
      return
    }
    setSaving(true)
    setError('')
    const res = policy
      ? await window.api.interestPolicies.update(policy.id, form)
      : await window.api.interestPolicies.create(form)
    setSaving(false)
    if (res.success) {
      onSaved()
    } else {
      setError(res.error ?? 'Kayıt başarısız')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{policy ? 'Faiz Kararı Düzenle' : 'Yeni Faiz Kararı'}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Kapat
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-grid">
            <div className="form-group">
              <label>Başlangıç Tarihi</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Bitiş Tarihi</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Karar Tarihi</label>
              <input
                type="date"
                value={form.decision_date}
                onChange={(e) => setForm({ ...form, decision_date: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Aylık Faiz Oranı (%)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.monthly_rate}
                onChange={(e) => setForm({ ...form, monthly_rate: Number(e.target.value) })}
              />
            </div>
            <div className="form-group">
              <label>Durum</label>
              <select
                value={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: Number(e.target.value) })}
              >
                <option value={1}>Aktif</option>
                <option value={0}>Pasif</option>
              </select>
            </div>
            <div className="form-group full-width">
              <label>Karar Açıklaması</label>
              <input
                value={form.decision_description ?? ''}
                placeholder="Örn: 2026 Yönetim Kurulu Kararı - Aylık %5"
                onChange={(e) => setForm({ ...form, decision_description: e.target.value })}
              />
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-sm" onClick={onClose}>
            İptal
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  )
}

function DataSection({ info }: { info: DataInfo }): JSX.Element {
  return (
    <DataPanel title="Veri / Yedekleme Bilgileri" subtitle="Salt okunur sistem bilgileri">
      <div className="detail-grid detail-grid--single">
        <div className="detail-field detail-field--wide">
          <span className="detail-field__label">Veritabanı Konumu</span>
          <span className="detail-field__value cell-mono">{info.database_path}</span>
        </div>
        <div className="detail-field detail-field--wide">
          <span className="detail-field__label">Program Veri Klasörü</span>
          <span className="detail-field__value cell-mono">{info.user_data_path}</span>
        </div>
        <div className="detail-field">
          <span className="detail-field__label">Son Yedekleme Tarihi</span>
          <span className="detail-field__value">{formatDateTime(info.last_backup_date)}</span>
        </div>
        <div className="detail-field detail-field--wide">
          <span className="detail-field__label">Son Yedekleme Dosyası</span>
          <span className="detail-field__value cell-mono">{info.last_backup_file || '—'}</span>
        </div>
      </div>
      <p className="settings-hint">
        Yedekleme ve geri yükleme işlemleri Yedekleme modülünden yapılır.
      </p>
    </DataPanel>
  )
}

function AboutSection(): JSX.Element {
  return (
    <DataPanel title="Hakkında" subtitle={APP_FULL_NAME}>
      <div className="about-panel">
        <dl className="about-list">
          <div className="about-list__row">
            <dt>Program Adı</dt>
            <dd>{APP_FULL_NAME}</dd>
          </div>
          <div className="about-list__row">
            <dt>Sürüm</dt>
            <dd>v{APP_VERSION}</dd>
          </div>
          <div className="about-list__row">
            <dt>Veritabanı</dt>
            <dd>Yerel SQLite</dd>
          </div>
        </dl>
        <p className="about-panel__note">{DEVELOPER_CREDIT}</p>
      </div>
    </DataPanel>
  )
}
