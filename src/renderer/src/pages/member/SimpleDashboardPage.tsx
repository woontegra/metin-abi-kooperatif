import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { DashboardPeriodFilter, DashboardSummary, Partner } from '../../../../shared/types'
import AddDueModal from '../../components/member/AddDueModal'
import AddPaymentModal from '../../components/member/AddPaymentModal'
import DataPanel from '../../components/ui/DataPanel'
import EmptyState from '../../components/ui/EmptyState'
import StatPanel from '../../components/ui/StatPanel'
import { formatDate, formatMoney } from '../../utils/format'

const PERIOD_OPTIONS: Array<{ value: DashboardPeriodFilter; label: string }> = [
  { value: 'this_month', label: 'Bu Ay' },
  { value: 'last_month', label: 'Geçen Ay' },
  { value: 'last_3_months', label: 'Son 3 Ay' },
  { value: 'last_12_months', label: 'Son 12 Ay' },
  { value: 'this_year', label: 'Bu Yıl' }
]

export default function SimpleDashboardPage(): JSX.Element {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [partners, setPartners] = useState<Partner[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [periodFilter, setPeriodFilter] = useState<DashboardPeriodFilter>('this_month')
  const [showDueModal, setShowDueModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [summaryRes, partnersRes] = await Promise.all([
        window.api.dashboard.getSummary(),
        window.api.partners.list({ is_active: 1 })
      ])
      if (summaryRes.success && summaryRes.data) {
        setSummary(summaryRes.data)
      } else {
        setSummary(null)
        setError(summaryRes.error ?? 'Yönetim paneli verileri yüklenemedi')
      }
      if (partnersRes.success && partnersRes.data) setPartners(partnersRes.data)
    } catch (err) {
      setSummary(null)
      setError(err instanceof Error ? err.message : 'Yönetim paneli verileri yüklenemedi')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleBackup = useCallback(async (): Promise<void> => {
    setError('')
    setSuccess('')
    try {
      const res = await window.api.backup.createBackup()
      if (res.success && res.data) {
        setSuccess(`Yedek oluşturuldu: ${res.data.file_path}`)
      } else if (res.error !== 'Klasör seçilmedi') {
        setError(res.error ?? 'Yedekleme başarısız')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yedekleme başarısız')
    }
  }, [])

  useEffect(() => {
    if (loading) return

    const action = searchParams.get('action')
    if (action === 'due') setShowDueModal(true)
    if (action === 'payment') setShowPaymentModal(true)
    if (action === 'backup') void handleBackup()
    if (action) setSearchParams({}, { replace: true })
  }, [loading, searchParams, setSearchParams, handleBackup])

  const periodSummary = useMemo(() => {
    if (!summary) return null
    return summary.periodSummaries[periodFilter] ?? null
  }, [summary, periodFilter])

  const openDebtTable = (partnerId?: number): void => {
    if (partnerId) {
      navigate(`/uye-borc-tablosu/${partnerId}`)
      return
    }
    navigate('/uye-borc-tablosu')
  }

  if (loading) {
    return <div className="page-loading">Yönetim paneli yükleniyor...</div>
  }

  if (error && !summary) {
    return (
      <div className="dashboard dashboard--simple">
        <div className="alert alert-error">{error}</div>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => loadData()}>
          Tekrar Dene
        </button>
      </div>
    )
  }

  if (!summary || !periodSummary) {
    return (
      <div className="dashboard dashboard--simple">
        <div className="alert alert-error">Yönetim paneli verileri okunamadı.</div>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => loadData()}>
          Tekrar Dene
        </button>
      </div>
    )
  }

  const periodEmptyMessage =
    periodSummary.enteredDue === 0 && periodSummary.collectedPayment === 0
      ? 'Seçilen dönemde aidat veya ödeme kaydı bulunmuyor.'
      : ''

  return (
    <div className="dashboard dashboard--simple">
      {error && <div className="alert alert-error">{error}</div>}
      {success && (
        <div className="alert alert-success" onAnimationEnd={() => setSuccess('')}>
          {success}
        </div>
      )}

      <div className="dashboard__summary-row">
        <StatPanel
          label="Toplam Üye"
          value={summary.totalMembers}
          hint="Aktif kayıtlı üye"
          variant="info"
          size="hero"
        />
        <StatPanel
          label="Toplam Aidat Borcu"
          value={formatMoney(summary.totalPrincipal)}
          hint="Ana aidat toplamı"
          variant="debit"
          size="hero"
        />
        <StatPanel
          label="Toplam Ödenen"
          value={formatMoney(summary.totalPaid)}
          hint="Tahsil edilen toplam"
          variant="credit"
          size="hero"
        />
        <StatPanel
          label="Güncel Kalan Borç"
          value={formatMoney(summary.totalRemainingDebt)}
          hint="Ana borç + kalan faiz"
          variant="accent"
          size="hero"
        />
      </div>

      <div className="dashboard__middle-row">
        <DataPanel
          title="En Borçlu Üyeler"
          subtitle="Toplam borca göre sıralı"
          className="dashboard__panel--wide"
          noPadding
        >
          {summary.topDebtors.length === 0 ? (
            <EmptyState message="Borçlu üye bulunmuyor." compact />
          ) : (
            <div className="table-wrap table-wrap--dashboard">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Üye No</th>
                    <th>Ad Soyad / Ünvan</th>
                    <th className="text-right">Kalan Ana Borç</th>
                    <th className="text-right">Kalan Faiz</th>
                    <th className="text-right">Toplam Borç</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {summary.topDebtors.map((row) => (
                    <tr key={row.partnerId}>
                      <td>{row.partnerNo}</td>
                      <td>{row.name}</td>
                      <td className="money">{formatMoney(row.remainingPrincipal)}</td>
                      <td className="money">{formatMoney(row.remainingInterest)}</td>
                      <td className="money debit">{formatMoney(row.totalDebt)}</td>
                      <td className="dashboard-table-action">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openDebtTable(row.partnerId)}
                        >
                          Aç
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataPanel>

        <DataPanel
          title="Son Ödemeler"
          subtitle="Son tahsilat kayıtları"
          className="dashboard__panel--narrow"
          noPadding
        >
          {summary.recentPayments.length === 0 ? (
            <EmptyState message="Henüz ödeme kaydı bulunmuyor." compact />
          ) : (
            <div className="table-wrap table-wrap--dashboard">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Üye</th>
                    <th className="text-right">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDate(payment.date)}</td>
                      <td className="cell-ellipsis" title={`${payment.partnerNo} — ${payment.partnerName}`}>
                        {payment.partnerNo} — {payment.partnerName}
                      </td>
                      <td className="money credit">{formatMoney(payment.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataPanel>
      </div>

      <DataPanel
        title="Dönem Özeti"
        subtitle={`Aktif dönem: ${summary.activePeriodLabel}`}
        className="dashboard__period-panel"
      >
        <div className="dashboard-period-filters">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`btn btn-sm${periodFilter === option.value ? ' btn-primary' : ''}`}
              onClick={() => setPeriodFilter(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {periodEmptyMessage && <div className="dashboard-period-empty">{periodEmptyMessage}</div>}

        <div className="dashboard-period-grid">
          <StatPanel
            label="Girilen Aidat"
            value={formatMoney(periodSummary.enteredDue)}
            hint={
              periodSummary.enteredDue === 0 ? 'Seçilen dönemde aidat kaydı bulunmuyor.' : undefined
            }
          />
          <StatPanel
            label="Alınan Ödeme"
            value={formatMoney(periodSummary.collectedPayment)}
            variant="credit"
            hint={
              periodSummary.collectedPayment === 0
                ? 'Seçilen dönemde ödeme kaydı bulunmuyor.'
                : undefined
            }
          />
          <StatPanel label="Ödeme Yapan Üye" value={periodSummary.payerCount} variant="info" />
          <StatPanel label="Yeni Borçlanan Üye" value={periodSummary.newlyDebtorMembers} />
          <StatPanel label="Kapanan Borç Tutarı" value={formatMoney(periodSummary.closedDebtAmount)} />
          <StatPanel
            label="Kalan Borç Değişimi"
            value={formatMoney(periodSummary.remainingDebtChange)}
            variant="accent"
          />
        </div>
      </DataPanel>

      <DataPanel
        title="Son 12 Ay Aidat / Tahsilat Özeti"
        subtitle={`${summary.activePeriodLabel} dahil son 12 ay`}
        noPadding
      >
        {summary.monthlySummary.length === 0 ? (
          <EmptyState message="Seçilen dönemde aidat kaydı bulunmuyor." compact />
        ) : (
          <div className="table-wrap table-wrap--dashboard">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Dönem</th>
                  <th className="text-right">Girilen Aidat</th>
                  <th className="text-right">Alınan Ödeme</th>
                  <th className="text-right">Dönem Kalanı</th>
                </tr>
              </thead>
              <tbody>
                {summary.monthlySummary.map((row) => (
                  <tr key={`${row.year}-${row.month}`}>
                    <td>{row.label}</td>
                    <td className="money">{formatMoney(row.enteredDue)}</td>
                    <td className="money credit">{formatMoney(row.collectedPayment)}</td>
                    <td className={`money${row.periodBalance > 0 ? ' debit' : row.periodBalance < 0 ? ' credit' : ''}`}>
                      {formatMoney(row.periodBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataPanel>

      {showDueModal && (
        <AddDueModal
          partners={partners}
          onClose={() => setShowDueModal(false)}
          onSaved={() => {
            setShowDueModal(false)
            loadData()
          }}
        />
      )}

      {showPaymentModal && (
        <AddPaymentModal
          partners={partners}
          onClose={() => setShowPaymentModal(false)}
          onSaved={() => {
            setShowPaymentModal(false)
            loadData()
          }}
        />
      )}
    </div>
  )
}
