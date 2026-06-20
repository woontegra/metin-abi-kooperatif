import type { DashboardStats, LedgerEntry, Partner } from '../../../shared/types'

export interface DashboardTaskItem {
  id: string
  level: 'warning' | 'info' | 'ok'
  title: string
  detail: string
}

export interface RecentLedgerRow extends LedgerEntry {
  partner_no: string
  partner_name: string
}

export interface DashboardData {
  stats: DashboardStats
  topDebtors: Partner[]
  recentEntries: RecentLedgerRow[]
  tasks: DashboardTaskItem[]
}

export async function loadDashboardData(): Promise<DashboardData> {
  const periodRes = await window.api.settings.getActivePeriod()
  const now = new Date()
  const year =
    periodRes.success && periodRes.data ? periodRes.data.year : now.getFullYear()
  const month =
    periodRes.success && periodRes.data ? periodRes.data.month : now.getMonth() + 1

  const [statsResult, partnersResult, accrualCountResult, interestRunCountResult, backupInfoResult] =
    await Promise.all([
      window.api.dashboard.stats(),
      window.api.partners.list({ is_active: 1 }),
      window.api.accruals.countForPeriod(year, month),
      window.api.interest.countForPeriod(year, month),
      window.api.backup.getInfo()
    ])

  const stats = statsResult.success && statsResult.data
    ? statsResult.data
    : {
        total_partners: 0,
        active_partners: 0,
        total_receivable: 0,
        total_collected_this_month: 0,
        overdue_count: 0
      }

  const partners = partnersResult.success && partnersResult.data ? partnersResult.data : []
  const accrualCount =
    accrualCountResult.success && accrualCountResult.data != null ? accrualCountResult.data : 0
  const interestRunCount =
    interestRunCountResult.success && interestRunCountResult.data != null
      ? interestRunCountResult.data
      : 0

  const topDebtors = [...partners]
    .filter((p) => (p.balance ?? 0) > 0)
    .sort((a, b) => (b.balance ?? 0) - (a.balance ?? 0))
    .slice(0, 8)

  const ledgerResults = await Promise.all(
    partners.slice(0, 50).map(async (partner) => {
      const result = await window.api.ledger.listByPartner(partner.id)
      return {
        partner,
        entries: result.success && result.data ? result.data : []
      }
    })
  )

  const recentEntries: RecentLedgerRow[] = []

  for (const { partner, entries } of ledgerResults) {
    for (const entry of entries) {
      recentEntries.push({
        ...entry,
        partner_no: partner.partner_no,
        partner_name: partner.full_name
      })
    }
  }

  recentEntries.sort((a, b) => {
    const dateCmp = b.entry_date.localeCompare(a.entry_date)
    if (dateCmp !== 0) return dateCmp
    return b.id - a.id
  })

  const activeCount = partners.length
  const tasks: DashboardTaskItem[] = []

  if (activeCount === 0) {
    tasks.push({
      id: 'no-partners',
      level: 'warning',
      title: 'Aktif ortak kaydı yok',
      detail: 'Aidat takibine başlamak için önce ortak kartı oluşturun.'
    })
  } else if (accrualCount === 0) {
    tasks.push({
      id: 'no-accrual',
      level: 'warning',
      title: 'Bu ay tahakkuk oluşturulmadı',
      detail: `${String(month).padStart(2, '0')}/${year} dönemi için aidat tahakkuku oluşturulmamış.`
    })
  } else {
    tasks.push({
      id: 'accrual-ok',
      level: 'ok',
      title: 'Bu ay tahakkuk oluşturuldu',
      detail: `${accrualCount} aktif ortağa ${String(month).padStart(2, '0')}/${year} dönemi tahakkuku işlendi.`
    })
  }

  if (interestRunCount === 0 && stats.overdue_count > 0) {
    tasks.push({
      id: 'no-interest',
      level: 'warning',
      title: 'Bu ay faiz işletilmedi',
      detail: 'Gecikmiş borçlar için Faiz İşlemleri modülünden faiz işletin.'
    })
  } else if (interestRunCount > 0) {
    tasks.push({
      id: 'interest-ok',
      level: 'ok',
      title: 'Bu ay faiz işletildi',
      detail: `${String(month).padStart(2, '0')}/${year} dönemi için ${interestRunCount} faiz işlem kaydı mevcut.`
    })
  }

  if (stats.overdue_count > 0) {
    tasks.push({
      id: 'overdue',
      level: 'info',
      title: 'Ödeme bekleyen ortaklar',
      detail: `${stats.overdue_count} ortağın borç bakiyesi bulunuyor.`
    })
  } else if (activeCount > 0) {
    tasks.push({
      id: 'no-overdue',
      level: 'ok',
      title: 'Borçlu ortak bulunmuyor',
      detail: 'Tüm ortak cari bakiyeleri dengede veya alacaklı.'
    })
  }

  const backupInfo =
    backupInfoResult.success && backupInfoResult.data ? backupInfoResult.data : null
  const lastBackupDate = backupInfo?.last_backup_date
  const backupIsStale =
    !lastBackupDate ||
    lastBackupDate === 'Henüz yedek alınmadı' ||
    (() => {
      const parsed = new Date(lastBackupDate)
      if (Number.isNaN(parsed.getTime())) return true
      const days = Math.floor((Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24))
      return days > 30
    })()

  if (backupIsStale) {
    tasks.push({
      id: 'backup-stale',
      level: 'warning',
      title: 'Uzun süredir yedek alınmadı',
      detail: 'Verilerinizi korumak için Yedekleme modülünden düzenli yedek alın.'
    })
  } else if (backupInfo) {
    tasks.push({
      id: 'backup-ok',
      level: 'ok',
      title: 'Son yedekleme kaydı mevcut',
      detail: `Son yedek: ${lastBackupDate ? new Date(lastBackupDate).toLocaleString('tr-TR') : '—'}`
    })
  }

  return {
    stats,
    topDebtors,
    recentEntries: recentEntries.slice(0, 10),
    tasks
  }
}
