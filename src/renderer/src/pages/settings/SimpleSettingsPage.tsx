import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import type {
  AppSettingsAll,
  BackupInfo,
  ChangeOwnPasswordPayload,
  GeneralSettingsPayload
} from '../../../../shared/types'
import { useAuth } from '../../context/AuthContext'
import UsersSection from '../../components/settings/UsersSection'
import DataPanel from '../../components/ui/DataPanel'
import type { AppLayoutContext } from '../../components/layout/AppLayout'

type SettingsSection = 'general' | 'users' | 'password' | 'backup'

function CooperativeSection({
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
      <div className="form-grid form-grid--2">
        <div className="form-group form-group--wide">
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
        <div className="form-group form-group--wide">
          <label>Adres</label>
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>İl</label>
          <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </div>
        <div className="form-group">
          <label>İlçe</label>
          <input
            value={form.district}
            onChange={(e) => setForm({ ...form, district: e.target.value })}
          />
        </div>
      </div>
      <div className="settings-actions">
        <button type="button" className="btn btn-sm btn-primary" disabled={saving} onClick={handleSave}>
          {saving ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </div>
    </DataPanel>
  )
}

function PasswordSection(): JSX.Element {
  const [form, setForm] = useState<ChangeOwnPasswordPayload>({
    current_password: '',
    password: '',
    password_confirm: ''
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const handleSave = async (): Promise<void> => {
    setSaving(true)
    setError('')
    setMessage('')
    const res = await window.api.auth.changeOwnPassword(form)
    setSaving(false)
    if (res.success) {
      setMessage('Şifreniz güncellendi.')
      setForm({ current_password: '', password: '', password_confirm: '' })
    } else {
      setError(res.error ?? 'Şifre güncellenemedi')
    }
  }

  return (
    <DataPanel title="Şifre Değiştir" subtitle="Giriş şifrenizi güncelleyin">
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      <div className="form-grid form-grid--2">
        <div className="form-group form-group--wide">
          <label>Mevcut Şifre</label>
          <input
            type="password"
            autoComplete="current-password"
            value={form.current_password}
            onChange={(e) => setForm({ ...form, current_password: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>Yeni Şifre</label>
          <input
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <div className="form-group">
          <label>Yeni Şifre Tekrar</label>
          <input
            type="password"
            autoComplete="new-password"
            value={form.password_confirm}
            onChange={(e) => setForm({ ...form, password_confirm: e.target.value })}
          />
        </div>
      </div>
      <div className="settings-actions">
        <button type="button" className="btn btn-sm btn-primary" disabled={saving} onClick={handleSave}>
          {saving ? 'Kaydediliyor...' : 'Şifreyi Güncelle'}
        </button>
      </div>
    </DataPanel>
  )
}

function BackupSettingsSection({
  info,
  onRefresh
}: {
  info: BackupInfo | null
  onRefresh: () => void
}): JSX.Element {
  const { reloadSettings } = useOutletContext<AppLayoutContext>()
  const [changingFolder, setChangingFolder] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const handleChangeFolder = async (): Promise<void> => {
    setChangingFolder(true)
    setError('')
    setMessage('')
    const res = await window.api.backup.selectBackupFolder()
    setChangingFolder(false)
    if (res.success && res.data) {
      setMessage(`Yedekleme klasörü güncellendi: ${res.data.folder}`)
      reloadSettings()
      onRefresh()
    } else if (res.error !== 'Klasör seçilmedi') {
      setError(res.error ?? 'Yedekleme klasörü seçilemedi')
    }
  }

  return (
    <DataPanel
      title="Yedekleme Ayarları"
      subtitle="Yedek dosyalarının kaydedileceği klasör"
    >
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}
      <div className="form-grid">
        <div className="form-group form-group--wide">
          <label>Yedekleme Klasörü</label>
          <input readOnly value={info?.backup_folder || 'Henüz seçilmedi'} />
        </div>
      </div>
      <div className="settings-actions">
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={changingFolder}
          onClick={handleChangeFolder}
        >
          {changingFolder ? 'Seçiliyor...' : 'Klasör Değiştir'}
        </button>
        <Link to="/yedekleme" className="btn btn-sm">
          Yedekleme Sayfasına Git
        </Link>
      </div>
    </DataPanel>
  )
}

export default function SimpleSettingsPage(): JSX.Element {
  const { canManageUsers } = useAuth()
  const [section, setSection] = useState<SettingsSection>('general')
  const [loading, setLoading] = useState(true)
  const [settings, setSettings] = useState<AppSettingsAll | null>(null)
  const [backupInfo, setBackupInfo] = useState<BackupInfo | null>(null)

  const loadAll = useCallback(async () => {
    setLoading(true)
    const [settingsRes, backupRes] = await Promise.all([
      window.api.settings.getAll(),
      window.api.backup.getInfo()
    ])
    if (settingsRes.success && settingsRes.data) setSettings(settingsRes.data)
    if (backupRes.success && backupRes.data) setBackupInfo(backupRes.data)
    setLoading(false)
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const navItems = useMemo(() => {
    const items: Array<{ key: SettingsSection; label: string }> = [
      { key: 'general', label: 'Kooperatif Bilgileri' },
      { key: 'password', label: 'Şifre Değiştir' },
      { key: 'backup', label: 'Yedekleme Ayarları' }
    ]
    if (canManageUsers) {
      items.splice(1, 0, { key: 'users', label: 'Kullanıcılar ve Yetkiler' })
    }
    return items
  }, [canManageUsers])

  if (loading || !settings) {
    return <div className="page-loading">Ayarlar yükleniyor...</div>
  }

  return (
    <div className="settings-page simple-settings-page">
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
            <CooperativeSection
              initial={settings.general}
              onSaved={(data) => setSettings(data)}
            />
          )}
          {section === 'users' && canManageUsers && <UsersSection />}
          {section === 'password' && <PasswordSection />}
          {section === 'backup' && (
            <BackupSettingsSection info={backupInfo} onRefresh={loadAll} />
          )}
        </div>
      </div>
    </div>
  )
}
