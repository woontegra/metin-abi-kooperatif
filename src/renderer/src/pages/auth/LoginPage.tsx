import { useEffect, useState } from 'react'
import { APP_SUBTITLE, DEFAULT_COOPERATIVE_NAME } from '../../../../shared/branding'
import coopLogo from '../../../public/icon.png'
import ForgotPasswordModal from '../../components/auth/ForgotPasswordModal'
import { useAuth } from '../../context/AuthContext'

const LOGIN_FEATURES = [
  'Üye bazlı borç ve ödeme takibi',
  'Gecikme faizi ve ek borç yönetimi',
  'Kooperatif kasası gelir / gider takibi',
  'Raporlama, yazdırma ve yedekleme'
] as const

export default function LoginPage(): JSX.Element {
  const { login, rememberedUsername } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showForgotModal, setShowForgotModal] = useState(false)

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
    <div className="auth-screen auth-screen--login">
      <div className="auth-screen__panel auth-screen__panel--brand">
        <div className="auth-screen__brand-spotlight" aria-hidden />
        <div className="auth-screen__brand-vignette" aria-hidden />
        <div className="auth-screen__brand-hero">
          <div className="auth-screen__brand-block">
            <div className="auth-screen__logo-hero">
              <div className="auth-screen__logo-core">
                <span className="auth-screen__logo-glow auth-screen__logo-glow--halo" aria-hidden />
                <span className="auth-screen__orbit-ring-primary" aria-hidden>
                  <span className="auth-screen__orbit-ring-primary-track" />
                  <span className="auth-screen__orbit-ring-primary-sweep" />
                </span>
                <span className="auth-screen__orbit-ring-secondary" aria-hidden />
                <span className="auth-screen__orbit-ring-tertiary" aria-hidden />
                <span className="auth-screen__orbit-dot auth-screen__orbit-dot--gold" aria-hidden />
                <span className="auth-screen__orbit-dot auth-screen__orbit-dot--blue" aria-hidden />
                <span className="auth-screen__orbit-dot auth-screen__orbit-dot--soft" aria-hidden />
                <div className="auth-screen__logo-center">
                  <span className="auth-screen__logo-glow auth-screen__logo-glow--core" aria-hidden />
                  <span className="auth-screen__logo-plate" aria-hidden />
                  <span className="auth-screen__light-sweep" aria-hidden />
                  <div className="auth-screen__logo-emblem">
                    <img
                      src={coopLogo}
                      alt="Kooperatif logosu"
                      className="auth-screen__logo"
                      width={120}
                      height={120}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="auth-screen__brand-copy">
              <div className="auth-screen__title-block">
                <div className="auth-screen__coop-name">{DEFAULT_COOPERATIVE_NAME}</div>
                <div className="auth-screen__app-name">{APP_SUBTITLE}</div>
              </div>

              <p className="auth-screen__intro">
                Kooperatif aidat, ödeme, faiz, ek borç ve kasa takibini tek yerden yönetin.
              </p>

              <ul className="auth-screen__feature-list">
                {LOGIN_FEATURES.map((feature) => (
                  <li key={feature} className="auth-screen__feature-item">
                    <span className="auth-screen__feature-icon" aria-hidden>
                      <svg viewBox="0 0 16 16" focusable="false">
                        <path
                          fill="currentColor"
                          d="M6.5 11.5 2.5 7.5l1-1 3 3 6-6 1 1-7 7Z"
                        />
                      </svg>
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="auth-screen__brand-footnote">
            Yerel veritabanı ile güvenli masaüstü kullanım
          </p>
        </div>
      </div>

      <div className="auth-screen__panel auth-screen__panel--form auth-screen__panel--form-login">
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
          <button
            type="button"
            className="auth-form__forgot-link"
            onClick={() => setShowForgotModal(true)}
          >
            Şifremi Unuttum
          </button>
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

        {showForgotModal && <ForgotPasswordModal onClose={() => setShowForgotModal(false)} />}
      </div>
    </div>
  )
}
