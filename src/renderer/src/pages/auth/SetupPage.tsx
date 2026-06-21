import { useState } from 'react'
import { APP_FULL_NAME, DEVELOPER_CREDIT } from '../../../../shared/branding'
import { useAuth } from '../../context/AuthContext'
import SecurityQuestionFields, {
  EMPTY_SECURITY_QUESTION_FORM,
  type SecurityQuestionFormValues
} from '../../components/auth/SecurityQuestionFields'

export default function SetupPage(): JSX.Element {
  const { createInitialAdmin } = useAuth()
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [security, setSecurity] = useState<SecurityQuestionFormValues>(EMPTY_SECURITY_QUESTION_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    setMessage('')
    try {
      await createInitialAdmin({
        full_name: fullName,
        username,
        password,
        password_confirm: passwordConfirm,
        security_question: security.security_question,
        security_question_custom: security.security_question_custom,
        security_answer: security.security_answer
      })
      setMessage('Yönetici hesabı oluşturuldu. Giriş ekranına yönlendiriliyorsunuz...')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kurulum başarısız')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-screen auth-screen--setup">
      <div className="auth-screen__panel auth-screen__panel--brand">
        <div className="auth-screen__brand-inner">
          <h1>{APP_FULL_NAME}</h1>
          <h2 className="auth-screen__setup-title">İlk Kurulum</h2>
          <p>Sistem ilk kez hazırlanıyor. Bu bilgisayarda kullanılacak yönetici hesabını oluşturun.</p>
          <ul className="auth-screen__features">
            <li>İlk kullanıcı otomatik yönetici olur</li>
            <li>Şifreler ve güvenlik cevapları hashlenerek saklanır</li>
            <li>Şifre kurtarma güvenlik sorusu ile yapılır</li>
          </ul>
        </div>
      </div>

      <div className="auth-screen__panel auth-screen__panel--form">
        <form className="auth-form" onSubmit={handleSubmit}>
          <h2>Yönetici Hesabı Oluştur</h2>
          <p className="auth-form__subtitle">Programı kullanmaya başlamak için bir yönetici tanımlayın.</p>

          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}

          <div className="form-group">
            <label>Ad Soyad</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
          </div>
          <div className="form-group">
            <label>Kullanıcı Adı</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="form-group">
            <label>Şifre</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div className="form-group">
            <label>Şifre Tekrar</label>
            <input
              type="password"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <SecurityQuestionFields values={security} onChange={setSecurity} />

          <button type="submit" className="btn btn-primary auth-form__submit" disabled={submitting}>
            {submitting ? 'Oluşturuluyor...' : 'Yöneticiyi Oluştur ve Devam Et'}
          </button>
        </form>

        <p className="auth-screen__credit">{DEVELOPER_CREDIT}</p>
      </div>
    </div>
  )
}
