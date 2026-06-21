import { Routes, Route, Navigate } from 'react-router-dom'
import { SIMPLIFIED_UI } from '../../shared/appMode'
import { AuthProvider, useAuth } from './context/AuthContext'
import AppLayout from './components/layout/AppLayout'
import DashboardPage from './pages/DashboardPage'
import SimpleDashboardPage from './pages/member/SimpleDashboardPage'
import MemberDebtTablePage from './pages/member/MemberDebtTablePage'
import SimpleMemberDetailPage from './pages/member/SimpleMemberDetailPage'
import SimpleMembersPage from './pages/member/SimpleMembersPage'
import CooperativeCashPage from './pages/cash/CooperativeCashPage'
import PartnersPage from './pages/partners/PartnersPage'
import PartnerDetailPage from './pages/partners/PartnerDetailPage'
import AccrualsPage from './pages/accruals/AccrualsPage'
import PaymentsPage from './pages/payments/PaymentsPage'
import InterestPage from './pages/interest/InterestPage'
import SettingsPage from './pages/settings/SettingsPage'
import SimpleSettingsPage from './pages/settings/SimpleSettingsPage'
import BackupPage from './pages/backup/BackupPage'
import ReportsPage from './pages/reports/ReportsPage'
import LoginPage from './pages/auth/LoginPage'
import SetupPage from './pages/auth/SetupPage'
import LedgerPage from './pages/ledger/LedgerPage'

function AdminRoute({ children }: { children: JSX.Element }): JSX.Element {
  const { isAdmin } = useAuth()
  if (!isAdmin) return <Navigate to="/" replace />
  return children
}

function AppRoutes(): JSX.Element {
  const { phase } = useAuth()

  if (phase === 'loading') {
    return <div className="auth-loading">Program yükleniyor...</div>
  }

  if (phase === 'setup') {
    return <SetupPage />
  }

  if (phase === 'login') {
    return <LoginPage />
  }

  if (SIMPLIFIED_UI) {
    return (
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route index element={<SimpleDashboardPage />} />
          <Route path="uye-borc-tablosu/:partnerId?" element={<MemberDebtTablePage />} />
          <Route path="uyeler" element={<SimpleMembersPage />} />
          <Route path="uyeler/:id" element={<SimpleMemberDetailPage />} />
          <Route path="kooperatif-kasasi" element={<CooperativeCashPage />} />
          <Route
            path="faiz-isletme"
            element={
              <AdminRoute>
                <InterestPage />
              </AdminRoute>
            }
          />
          <Route path="ayarlar" element={<SimpleSettingsPage />} />
          <Route path="yedekleme" element={<BackupPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/" element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="ortaklar" element={<PartnersPage />} />
        <Route path="ortaklar/:id" element={<PartnerDetailPage />} />
        <Route path="tahakkuklar" element={<AccrualsPage />} />
        <Route path="odemeler" element={<PaymentsPage />} />
        <Route path="faiz-isletme" element={<InterestPage />} />
        <Route path="cari-hareketler" element={<LedgerPage />} />
        <Route path="raporlar" element={<ReportsPage />} />
        <Route path="ayarlar" element={<SettingsPage />} />
        <Route path="yedekleme" element={<BackupPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App(): JSX.Element {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
