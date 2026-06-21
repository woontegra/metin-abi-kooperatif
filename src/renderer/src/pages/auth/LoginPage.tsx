import { useEffect, useState } from 'react'
import { APP_FULL_NAME, DEVELOPER_CREDIT } from '../../../../shared/branding'
import { SIMPLIFIED_UI } from '../../../../shared/appMode'
import { useAuth } from '../../context/AuthContext'

export default function LoginPage(): JSX.Element {
  const { login, rememberedUsername } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (rememberedUsername) {
      setUsername(rememberedUsername)
      setRemember(true)
    }
  }, [rememberedUsername])

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await login(username, password, remember)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş başarısız')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-screen__panel auth-screen__panel--brand">
        <div className="auth-screen__brand-inner">
          <h1>{APP_FULL_NAME}</h1>
          <p>
            Kooperatif aidat tahakkuku, tahsilat, faiz işlemleri ve cari takibi için yerel masaüstü
            program.
          </p>
          <ul className="auth-screen__features">
            <li>{SIMPLIFIED_UI ? 'Üye yönetimi ve borç takibi' : 'Ortak ve cari yönetimi'}</li>
            <li>Tahakkuk / tahsilat / faiz işlemleri</li>
            <li>Raporlar ve yedekleme</li>
          </ul>
        </div>
      </div>

      <div className="auth-screen__panel auth-screen__panel--form">
        <form className="auth-form" onSubmit={handleSubmit}>
          <h2>Giriş Yap</h2>
          <p className="auth-form__subtitle">Devam etmek için kullanıcı bilgilerinizi girin.</p>

          {error && <div className="alert alert-error">{error}</div>}

          <div className="form-group">
            <label>Kullanıcı Adı</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Şifre</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <label className="auth-form__remember">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Beni hatırla
          </label>

          <button type="submit" className="btn btn-primary auth-form__submit" disabled={submitting}>
            {submitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>

        <p className="auth-screen__credit">{DEVELOPER_CREDIT}</p>
      </div>
    </div>
  )
}
