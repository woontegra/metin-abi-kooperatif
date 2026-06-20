import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type {
  AccrualReportResult,
  DebtorPartnersReport,
  GeneralBalanceReport,
  InterestReportResult,
  LedgerEntryType,
  NonPayingReport,
  Partner,
  PartnerLedgerReport,
  PaymentReportResult,
  ReportFilters,
  ReportType
} from '../../../../shared/types'
import DataPanel from '../../components/ui/DataPanel'
import EmptyState from '../../components/ui/EmptyState'
import PartnerDebtSchedulePanel from '../../components/ledger/PartnerDebtSchedulePanel'
import StatPanel from '../../components/ui/StatPanel'
import TableToolbar from '../../components/ui/TableToolbar'
import { formatDate, formatMoney, MONTH_NAMES } from '../../utils/format'

const REPORT_ITEMS: Array<{ key: ReportType; label: string }> = [
  { key: 'general-balance', label: 'Genel Bakiye' },
  { key: 'debtor-partners', label: 'Borçlu Ortaklar' },
  { key: 'non-paying', label: 'Ödeme Yapmayanlar' },
  { key: 'accrual', label: 'Tahakkuk Raporu' },
  { key: 'payment', label: 'Tahsilat Raporu' },
  { key: 'interest', label: 'Faiz Raporu' },
  { key: 'partner-ledger', label: 'Ortak Cari Ekstresi' },
  { key: 'partner-debt-schedule', label: 'Ortak Borç Cetveli' }
]

const REPORT_TITLES: Record<ReportType, string> = {
  'general-balance': 'Genel Bakiye Raporu',
  'debtor-partners': 'Borçlu Ortaklar Raporu',
  'non-paying': 'Ödeme Yapmayan Ortaklar Raporu',
  accrual: 'Tahakkuk Raporu',
  payment: 'Tahsilat Raporu',
  interest: 'Faiz Raporu',
  'partner-ledger': 'Ortak Cari Ekstresi',
  'partner-debt-schedule': 'Ortak Borç Cetveli'
}

const ENTRY_TYPES: LedgerEntryType[] = [
  'Devreden Bakiye',
  'Aidat Tahakkuku',
  'Geçmiş Aidat Borcu',
  'Aidat Borcu',
  'Özel Tahakkuk',
  'Ek Aidat',
  'Ödeme',
  'Gecikme Faizi',
  'Düzeltme Borç',
  'Düzeltme Alacak',
  'Diğer'
]

type ReportData =
  | GeneralBalanceReport
  | DebtorPartnersReport
  | NonPayingReport
  | AccrualReportResult
  | PaymentReportResult
  | InterestReportResult
  | PartnerLedgerReport
  | null

export default function ReportsPage(): JSX.Element {
  const [searchParams] = useSearchParams()
  const now = new Date()

  const initialReport = (searchParams.get('report') as ReportType) || 'general-balance'
  const initialPartnerId = Number(searchParams.get('partnerId')) || 0

  const [reportType, setReportType] = useState<ReportType>(
    REPORT_ITEMS.some((r) => r.key === initialReport) ? initialReport : 'general-balance'
  )
  const [partners, setPartners] = useState<Partner[]>([])
  const [activePeriod, setActivePeriod] = useState({ month: now.getMonth() + 1, year: now.getFullYear() })

  const [gbFilters, setGbFilters] = useState({
    is_active: null as number | null,
    balance_status: 'all' as 'all' | 'debtor' | 'creditor' | 'zero',
    search: ''
  })
  const [debtorFilters, setDebtorFilters] = useState({
    min_balance: 0,
    is_active: null as number | null,
    search: ''
  })
  const [nonPayingFilters, setNonPayingFilters] = useState({
    period_month: now.getMonth() + 1,
    period_year: now.getFullYear(),
    is_active: null as number | null
  })
  const [accrualFilters, setAccrualFilters] = useState({
    period_month: 0,
    period_year: 0,
    search: ''
  })
  const [paymentFilters, setPaymentFilters] = useState({
    date_from: '',
    date_to: '',
    payment_method: '' as '' | 'Nakit' | 'Banka' | 'POS' | 'Diğer',
    search: '',
    receipt_no: ''
  })
  const [interestFilters, setInterestFilters] = useState({
    period_month: 0,
    period_year: 0,
    date_from: '',
    date_to: '',
    search: ''
  })
  const [ledgerFilters, setLedgerFilters] = useState({
    partner_id: initialPartnerId,
    date_from: '',
    date_to: '',
    entry_type: '' as LedgerEntryType | ''
  })

  const [data, setData] = useState<ReportData>(null)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    Promise.all([
      window.api.partners.list(),
      window.api.settings.getActivePeriod()
    ]).then(([partnersRes, periodRes]) => {
      if (partnersRes.success && partnersRes.data) setPartners(partnersRes.data)
      if (periodRes.success && periodRes.data) {
        setActivePeriod({ month: periodRes.data.month, year: periodRes.data.year })
        setNonPayingFilters((f) => ({
          ...f,
          period_month: periodRes.data!.month,
          period_year: periodRes.data!.year
        }))
        setAccrualFilters((f) => ({
          ...f,
          period_month: periodRes.data!.month,
          period_year: periodRes.data!.year
        }))
        setInterestFilters((f) => ({
          ...f,
          period_month: periodRes.data!.month,
          period_year: periodRes.data!.year
        }))
      }
    })
  }, [])

  useEffect(() => {
    if (initialPartnerId > 0) {
      setLedgerFilters((f) => ({ ...f, partner_id: initialPartnerId }))
      if (initialReport === 'partner-debt-schedule') {
        setReportType('partner-debt-schedule')
      } else {
        setReportType('partner-ledger')
      }
    }
  }, [initialPartnerId, initialReport])

  const currentFilters = useMemo((): ReportFilters => {
    switch (reportType) {
      case 'general-balance':
        return gbFilters
      case 'debtor-partners':
        return debtorFilters
      case 'non-paying':
        return nonPayingFilters
      case 'accrual':
        return {
          period_month: accrualFilters.period_month || undefined,
          period_year: accrualFilters.period_year || undefined,
          search: accrualFilters.search || undefined
        }
      case 'payment':
        return {
          date_from: paymentFilters.date_from || undefined,
          date_to: paymentFilters.date_to || undefined,
          payment_method: paymentFilters.payment_method || undefined,
          search: paymentFilters.search || undefined,
          receipt_no: paymentFilters.receipt_no || undefined
        }
      case 'interest':
        return {
          period_month: interestFilters.period_month || undefined,
          period_year: interestFilters.period_year || undefined,
          date_from: interestFilters.date_from || undefined,
          date_to: interestFilters.date_to || undefined,
          search: interestFilters.search || undefined
        }
      case 'partner-ledger':
        return ledgerFilters
      default:
        return gbFilters
    }
  }, [
    reportType,
    gbFilters,
    debtorFilters,
    nonPayingFilters,
    accrualFilters,
    paymentFilters,
    interestFilters,
    ledgerFilters
  ])

  const loadReport = useCallback(async () => {
    if (reportType === 'partner-debt-schedule') {
      setData(null)
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    try {
      if (reportType === 'partner-ledger' && !ledgerFilters.partner_id) {
        setData(null)
        setLoading(false)
        return
      }

      let res: { success: boolean; data?: ReportData; error?: string }

      switch (reportType) {
        case 'general-balance':
          res = await window.api.reports.generalBalance(gbFilters)
          break
        case 'debtor-partners':
          res = await window.api.reports.debtorPartners(debtorFilters)
          break
        case 'non-paying':
          res = await window.api.reports.nonPayingPartners(nonPayingFilters)
          break
        case 'accrual':
          res = await window.api.reports.accrualReport({
            period_month: accrualFilters.period_month || undefined,
            period_year: accrualFilters.period_year || undefined,
            search: accrualFilters.search || undefined
          })
          break
        case 'payment':
          res = await window.api.reports.paymentReport({
            date_from: paymentFilters.date_from || undefined,
            date_to: paymentFilters.date_to || undefined,
            payment_method: paymentFilters.payment_method || undefined,
            search: paymentFilters.search || undefined,
            receipt_no: paymentFilters.receipt_no || undefined
          })
          break
        case 'interest':
          res = await window.api.reports.interestReport({
            period_month: interestFilters.period_month || undefined,
            period_year: interestFilters.period_year || undefined,
            date_from: interestFilters.date_from || undefined,
            date_to: interestFilters.date_to || undefined,
            search: interestFilters.search || undefined
          })
          break
        case 'partner-ledger':
          res = await window.api.reports.partnerLedger(ledgerFilters)
          break
        default:
          res = { success: false, error: 'Geçersiz rapor' }
      }

      if (res.success && res.data) {
        setData(res.data)
      } else {
        setError(res.error ?? 'Rapor yüklenemedi')
        setData(null)
      }
    } catch {
      setError('Rapor yüklenemedi')
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [
    reportType,
    gbFilters,
    debtorFilters,
    nonPayingFilters,
    accrualFilters,
    paymentFilters,
    interestFilters,
    ledgerFilters
  ])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const handleExport = async (): Promise<void> => {
    if (reportType === 'partner-debt-schedule') {
      setError('Ortak borç cetveli Excel dışa aktarımı rapor ekranındaki panelden yapılır.')
      return
    }
    if (reportType === 'partner-ledger' && !ledgerFilters.partner_id) {
      setError('Excel aktarımı için ortak seçin.')
      return
    }
    setExporting(true)
    setError('')
    setMessage('')
    const res = await window.api.reports.exportExcel(reportType, currentFilters)
    setExporting(false)
    if (res.success && res.data) {
      setMessage(`Excel dosyası kaydedildi: ${res.data.file_path}`)
    } else if (res.error !== 'Kayıt konumu seçilmedi') {
      setError(res.error ?? 'Excel aktarımı başarısız')
    }
  }

  const handleExportPdf = async (): Promise<void> => {
    if (reportType !== 'partner-ledger' || !ledgerFilters.partner_id) {
      setError('PDF almak için ortak cari ekstresi raporunda ortak seçin.')
      return
    }
    setExportingPdf(true)
    setError('')
    setMessage('')
    const res = await window.api.documents.savePartnerLedgerPdf(ledgerFilters)
    setExportingPdf(false)
    if (res.success && res.data) {
      setMessage(`PDF kaydedildi: ${res.data.file_path}`)
    } else if (res.error !== 'Kayıt iptal edildi') {
      setError(res.error ?? 'PDF aktarımı başarısız')
    }
  }

  const yearOptions = [activePeriod.year - 1, activePeriod.year, activePeriod.year + 1]

  return (
    <div className="reports-page">
      <div className="reports-page__layout">
        <nav className="settings-nav reports-nav">
          {REPORT_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`settings-nav__item${reportType === item.key ? ' settings-nav__item--active' : ''}`}
              onClick={() => setReportType(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="reports-page__content">
          <div className="reports-page__header">
            <div>
              <h2 className="reports-page__title">{REPORT_TITLES[reportType]}</h2>
              <p className="reports-page__subtitle">Gerçek zamanlı veritabanı raporu</p>
            </div>
            <div className="reports-page__actions">
              {reportType === 'partner-ledger' && (
                <button
                  type="button"
                  className="btn"
                  onClick={handleExportPdf}
                  disabled={exportingPdf || loading || !ledgerFilters.partner_id}
                >
                  {exportingPdf ? 'PDF Hazırlanıyor...' : 'PDF Al'}
                </button>
              )}
              {reportType !== 'partner-debt-schedule' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleExport}
                disabled={exporting || loading}
              >
                {exporting ? 'Aktarılıyor...' : "Excel'e Aktar"}
              </button>
              )}
            </div>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}

          {reportType === 'partner-debt-schedule' ? (
            <PartnerDebtSchedulePanel
              key={initialPartnerId > 0 ? initialPartnerId : 'reports'}
              partnerId={initialPartnerId > 0 ? initialPartnerId : undefined}
              lockPartner={initialPartnerId > 0}
            />
          ) : (
            <>
          <DataPanel title="Filtreler" noPadding>
            <TableToolbar meta="">
              {reportType === 'general-balance' && (
                <>
                  <select
                    className="field-select"
                    value={gbFilters.is_active ?? ''}
                    onChange={(e) =>
                      setGbFilters({
                        ...gbFilters,
                        is_active: e.target.value === '' ? null : Number(e.target.value)
                      })
                    }
                  >
                    <option value="">Tüm Ortaklar</option>
                    <option value="1">Aktif</option>
                    <option value="0">Pasif</option>
                  </select>
                  <select
                    className="field-select"
                    value={gbFilters.balance_status}
                    onChange={(e) =>
                      setGbFilters({
                        ...gbFilters,
                        balance_status: e.target.value as typeof gbFilters.balance_status
                      })
                    }
                  >
                    <option value="all">Tüm Bakiyeler</option>
                    <option value="debtor">Borçlu</option>
                    <option value="creditor">Alacaklı</option>
                    <option value="zero">Sıfır Bakiye</option>
                  </select>
                  <input
                    className="field-input field-input--search"
                    placeholder="Ortak no veya ad..."
                    value={gbFilters.search}
                    onChange={(e) => setGbFilters({ ...gbFilters, search: e.target.value })}
                  />
                </>
              )}

              {reportType === 'debtor-partners' && (
                <>
                  <input
                    className="field-input"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Min. bakiye"
                    value={debtorFilters.min_balance}
                    onChange={(e) =>
                      setDebtorFilters({ ...debtorFilters, min_balance: Number(e.target.value) })
                    }
                  />
                  <select
                    className="field-select"
                    value={debtorFilters.is_active ?? ''}
                    onChange={(e) =>
                      setDebtorFilters({
                        ...debtorFilters,
                        is_active: e.target.value === '' ? null : Number(e.target.value)
                      })
                    }
                  >
                    <option value="">Tüm Ortaklar</option>
                    <option value="1">Aktif</option>
                    <option value="0">Pasif</option>
                  </select>
                  <input
                    className="field-input field-input--search"
                    placeholder="Ortak no veya ad..."
                    value={debtorFilters.search}
                    onChange={(e) => setDebtorFilters({ ...debtorFilters, search: e.target.value })}
                  />
                </>
              )}

              {reportType === 'non-paying' && (
                <>
                  <select
                    className="field-select"
                    value={nonPayingFilters.period_month}
                    onChange={(e) =>
                      setNonPayingFilters({
                        ...nonPayingFilters,
                        period_month: Number(e.target.value)
                      })
                    }
                  >
                    {MONTH_NAMES.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="field-select"
                    value={nonPayingFilters.period_year}
                    onChange={(e) =>
                      setNonPayingFilters({
                        ...nonPayingFilters,
                        period_year: Number(e.target.value)
                      })
                    }
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <select
                    className="field-select"
                    value={nonPayingFilters.is_active ?? ''}
                    onChange={(e) =>
                      setNonPayingFilters({
                        ...nonPayingFilters,
                        is_active: e.target.value === '' ? null : Number(e.target.value)
                      })
                    }
                  >
                    <option value="">Tüm Ortaklar</option>
                    <option value="1">Aktif</option>
                    <option value="0">Pasif</option>
                  </select>
                </>
              )}

              {reportType === 'accrual' && (
                <>
                  <select
                    className="field-select"
                    value={accrualFilters.period_month || ''}
                    onChange={(e) =>
                      setAccrualFilters({
                        ...accrualFilters,
                        period_month: e.target.value ? Number(e.target.value) : 0
                      })
                    }
                  >
                    <option value="">Tüm Aylar</option>
                    {MONTH_NAMES.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="field-select"
                    value={accrualFilters.period_year || ''}
                    onChange={(e) =>
                      setAccrualFilters({
                        ...accrualFilters,
                        period_year: e.target.value ? Number(e.target.value) : 0
                      })
                    }
                  >
                    <option value="">Tüm Yıllar</option>
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <input
                    className="field-input field-input--search"
                    placeholder="Ortak no veya ad..."
                    value={accrualFilters.search}
                    onChange={(e) => setAccrualFilters({ ...accrualFilters, search: e.target.value })}
                  />
                </>
              )}

              {reportType === 'payment' && (
                <>
                  <input
                    type="date"
                    className="field-input"
                    value={paymentFilters.date_from}
                    onChange={(e) =>
                      setPaymentFilters({ ...paymentFilters, date_from: e.target.value })
                    }
                  />
                  <input
                    type="date"
                    className="field-input"
                    value={paymentFilters.date_to}
                    onChange={(e) =>
                      setPaymentFilters({ ...paymentFilters, date_to: e.target.value })
                    }
                  />
                  <select
                    className="field-select"
                    value={paymentFilters.payment_method}
                    onChange={(e) =>
                      setPaymentFilters({
                        ...paymentFilters,
                        payment_method: e.target.value as typeof paymentFilters.payment_method
                      })
                    }
                  >
                    <option value="">Tüm Yöntemler</option>
                    <option value="Nakit">Nakit</option>
                    <option value="Banka">Banka</option>
                    <option value="POS">POS</option>
                    <option value="Diğer">Diğer</option>
                  </select>
                  <input
                    className="field-input field-input--search"
                    placeholder="Ortak no veya ad..."
                    value={paymentFilters.search}
                    onChange={(e) => setPaymentFilters({ ...paymentFilters, search: e.target.value })}
                  />
                  <input
                    className="field-input"
                    placeholder="Makbuz no"
                    value={paymentFilters.receipt_no}
                    onChange={(e) =>
                      setPaymentFilters({ ...paymentFilters, receipt_no: e.target.value })
                    }
                  />
                </>
              )}

              {reportType === 'interest' && (
                <>
                  <select
                    className="field-select"
                    value={interestFilters.period_month || ''}
                    onChange={(e) =>
                      setInterestFilters({
                        ...interestFilters,
                        period_month: e.target.value ? Number(e.target.value) : 0
                      })
                    }
                  >
                    <option value="">Tüm Aylar</option>
                    {MONTH_NAMES.map((name, i) => (
                      <option key={name} value={i + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="field-select"
                    value={interestFilters.period_year || ''}
                    onChange={(e) =>
                      setInterestFilters({
                        ...interestFilters,
                        period_year: e.target.value ? Number(e.target.value) : 0
                      })
                    }
                  >
                    <option value="">Tüm Yıllar</option>
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    className="field-input"
                    value={interestFilters.date_from}
                    onChange={(e) =>
                      setInterestFilters({ ...interestFilters, date_from: e.target.value })
                    }
                  />
                  <input
                    type="date"
                    className="field-input"
                    value={interestFilters.date_to}
                    onChange={(e) =>
                      setInterestFilters({ ...interestFilters, date_to: e.target.value })
                    }
                  />
                  <input
                    className="field-input field-input--search"
                    placeholder="Ortak no veya ad..."
                    value={interestFilters.search}
                    onChange={(e) => setInterestFilters({ ...interestFilters, search: e.target.value })}
                  />
                </>
              )}

              {reportType === 'partner-ledger' && (
                <>
                  <select
                    className="field-select"
                    value={ledgerFilters.partner_id || ''}
                    onChange={(e) =>
                      setLedgerFilters({ ...ledgerFilters, partner_id: Number(e.target.value) })
                    }
                  >
                    <option value="">Ortak seçin...</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.partner_no} — {p.full_name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    className="field-input"
                    value={ledgerFilters.date_from}
                    onChange={(e) =>
                      setLedgerFilters({ ...ledgerFilters, date_from: e.target.value })
                    }
                  />
                  <input
                    type="date"
                    className="field-input"
                    value={ledgerFilters.date_to}
                    onChange={(e) =>
                      setLedgerFilters({ ...ledgerFilters, date_to: e.target.value })
                    }
                  />
                  <select
                    className="field-select"
                    value={ledgerFilters.entry_type}
                    onChange={(e) =>
                      setLedgerFilters({
                        ...ledgerFilters,
                        entry_type: e.target.value as LedgerEntryType | ''
                      })
                    }
                  >
                    <option value="">Tüm İşlemler</option>
                    {ENTRY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <button type="button" className="btn btn-sm" onClick={loadReport}>
                Yenile
              </button>
            </TableToolbar>
          </DataPanel>

          {loading ? (
            <div className="page-loading">Rapor yükleniyor...</div>
          ) : (
            <ReportResultView reportType={reportType} data={data} />
          )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function ReportResultView({
  reportType,
  data
}: {
  reportType: ReportType
  data: ReportData
}): JSX.Element {
  if (!data) {
    if (reportType === 'partner-ledger') {
      return (
        <EmptyState
          title="Ortak seçilmedi"
          message="Cari ekstre raporu için filtrelerden bir ortak seçin."
          compact
        />
      )
    }
    return <EmptyState message="Rapor verisi bulunamadı." compact />
  }

  switch (reportType) {
    case 'general-balance': {
      const d = data as GeneralBalanceReport
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Toplam Ortak" value={d.summary.total_partners} />
            <StatPanel label="Borçlu Ortak" value={d.summary.debtor_count} variant="accent" />
            <StatPanel label="Toplam Borç" value={formatMoney(d.summary.total_debit)} variant="debit" />
            <StatPanel label="Toplam Tahsilat" value={formatMoney(d.summary.total_collected)} variant="credit" />
            <StatPanel label="Kalan Bakiye" value={formatMoney(d.summary.total_remaining)} variant="debit" />
          </div>
          <ReportTable
            emptyMessage="Seçilen filtrelere uygun ortak bulunamadı."
            count={d.rows.length}
            headers={[
              'Ortak No',
              'Ad Soyad / Ünvan',
              'Telefon',
              'Toplam Borç',
              'Toplam Ödeme',
              'Toplam Faiz',
              'Güncel Bakiye',
              'Durum'
            ]}
            rows={d.rows.map((r) => [
              r.partner_no,
              r.full_name,
              r.phone || '—',
              formatMoney(r.total_debit),
              formatMoney(r.total_payment),
              formatMoney(r.total_interest),
              formatMoney(r.balance),
              r.status
            ])}
          />
        </>
      )
    }
    case 'debtor-partners': {
      const d = data as DebtorPartnersReport
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Borçlu Ortak" value={d.summary.debtor_count} variant="accent" />
            <StatPanel label="Toplam Borç" value={formatMoney(d.summary.total_debt)} variant="debit" />
          </div>
          <ReportTable
            emptyMessage="Borçlu ortak bulunamadı."
            count={d.rows.length}
            headers={[
              'Ortak No',
              'Ad Soyad / Ünvan',
              'Telefon',
              'E-posta',
              'Adres',
              'Güncel Bakiye',
              'En Eski Borç Dönemi',
              'Son Ödeme'
            ]}
            rows={d.rows.map((r) => [
              r.partner_no,
              r.full_name,
              r.phone || '—',
              r.email || '—',
              r.address || '—',
              formatMoney(r.balance),
              r.oldest_debt_period || '—',
              formatDate(r.last_payment_date)
            ])}
          />
        </>
      )
    }
    case 'non-paying': {
      const d = data as NonPayingReport
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Tahakkuk Yapılan" value={d.summary.accrued_partner_count} />
            <StatPanel label="Tam Ödeyen" value={d.summary.fully_paid_count} variant="credit" />
            <StatPanel label="Eksik/Ödemeyen" value={d.summary.unpaid_or_partial_count} variant="accent" />
            <StatPanel label="Toplam Kalan" value={formatMoney(d.summary.total_remaining)} variant="debit" />
          </div>
          <ReportTable
            emptyMessage="Seçilen dönemde eksik veya hiç ödeme yapmayan ortak bulunamadı."
            count={d.rows.length}
            headers={[
              'Ortak No',
              'Ad Soyad / Ünvan',
              'Dönem',
              'Tahakkuk',
              'Ödenen',
              'Kalan',
              'Son Ödeme',
              'Gecikme'
            ]}
            rows={d.rows.map((r) => [
              r.partner_no,
              r.full_name,
              r.period,
              formatMoney(r.accrual_amount),
              formatMoney(r.paid_amount),
              formatMoney(r.remaining_amount),
              formatDate(r.due_date),
              r.delay_status
            ])}
          />
        </>
      )
    }
    case 'accrual': {
      const d = data as AccrualReportResult
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Tahakkuk Adedi" value={d.summary.accrual_count} />
            <StatPanel label="Toplam Tutar" value={formatMoney(d.summary.total_amount)} variant="debit" />
          </div>
          <ReportTable
            emptyMessage="Seçilen filtrelere uygun tahakkuk bulunamadı."
            count={d.rows.length}
            headers={[
              'Dönem',
              'Tahakkuk Tarihi',
              'Son Ödeme',
              'Ortak No',
              'Ad Soyad / Ünvan',
              'Tutar',
              'Açıklama'
            ]}
            rows={d.rows.map((r) => [
              r.period,
              formatDate(r.accrual_date),
              formatDate(r.due_date),
              r.partner_no,
              r.full_name,
              formatMoney(r.amount),
              r.description || '—'
            ])}
          />
        </>
      )
    }
    case 'payment': {
      const d = data as PaymentReportResult
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Toplam Tahsilat" value={formatMoney(d.summary.total_collected)} variant="credit" />
            <StatPanel label="Nakit" value={formatMoney(d.summary.cash_total)} />
            <StatPanel label="Banka" value={formatMoney(d.summary.bank_total)} />
            <StatPanel label="POS" value={formatMoney(d.summary.pos_total)} />
            <StatPanel label="Diğer" value={formatMoney(d.summary.other_total)} />
          </div>
          <ReportTable
            emptyMessage="Seçilen filtrelere uygun tahsilat bulunamadı."
            count={d.rows.length}
            headers={[
              'Tarih',
              'Ortak No',
              'Ad Soyad / Ünvan',
              'Yöntem',
              'Makbuz No',
              'Açıklama',
              'Tutar'
            ]}
            rows={d.rows.map((r) => [
              formatDate(r.payment_date),
              r.partner_no,
              r.full_name,
              r.payment_method,
              r.receipt_no || '—',
              r.description || '—',
              formatMoney(r.amount)
            ])}
          />
        </>
      )
    }
    case 'interest': {
      const d = data as InterestReportResult
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Ortak Sayısı" value={d.summary.partner_count} />
            <StatPanel label="Toplam Ana Borç" value={formatMoney(d.summary.total_principal)} variant="debit" />
            <StatPanel label="Toplam Faiz" value={formatMoney(d.summary.total_interest)} variant="accent" />
          </div>
          <ReportTable
            emptyMessage="Seçilen filtrelere uygun faiz kaydı bulunamadı."
            count={d.rows.length}
            headers={[
              'Dönem',
              'Hesaplama Tarihi',
              'Ortak No',
              'Ad Soyad / Ünvan',
              'Ana Borç',
              'Oran %',
              'Faiz Tutarı',
              'Açıklama'
            ]}
            rows={d.rows.map((r) => [
              r.period,
              formatDate(r.calculation_date),
              r.partner_no,
              r.full_name,
              r.principal_amount != null ? formatMoney(r.principal_amount) : '—',
              r.interest_rate != null ? `%${r.interest_rate}` : '—',
              formatMoney(r.interest_amount),
              r.description || '—'
            ])}
          />
        </>
      )
    }
    case 'partner-ledger': {
      const d = data as PartnerLedgerReport
      return (
        <>
          <div className="reports-summary">
            <StatPanel label="Ortak No" value={d.partner_no} />
            <StatPanel label="Ad Soyad / Ünvan" value={d.partner_name} />
            <StatPanel label="Kayıt Sayısı" value={d.rows.length} />
          </div>
          <ReportTable
            emptyMessage="Seçilen ortak için cari hareket bulunamadı."
            count={d.rows.length}
            headers={['Tarih', 'İşlem Türü', 'Dönem', 'Açıklama', 'Borç', 'Alacak', 'Bakiye']}
            rows={d.rows.map((r) => [
              formatDate(r.entry_date),
              r.entry_type,
              r.period,
              r.description || '—',
              r.debit > 0 ? formatMoney(r.debit) : '—',
              r.credit > 0 ? formatMoney(r.credit) : '—',
              formatMoney(r.running_balance)
            ])}
          />
        </>
      )
    }
    default:
      return <EmptyState message="Rapor türü tanınmadı." compact />
  }
}

function ReportTable({
  headers,
  rows,
  count,
  emptyMessage
}: {
  headers: string[]
  rows: string[][]
  count: number
  emptyMessage: string
}): JSX.Element {
  const moneyColumnStart = headers.findIndex((h) =>
    ['Toplam Borç', 'Toplam Ödeme', 'Toplam Faiz', 'Güncel Bakiye', 'Tahakkuk', 'Ödenen', 'Kalan', 'Tutar', 'Borç', 'Alacak', 'Bakiye', 'Ana Borç', 'Faiz Tutarı'].includes(h)
  )

  return (
    <DataPanel title="Rapor Sonucu" subtitle={`${count} kayıt`} noPadding>
      {count === 0 ? (
        <EmptyState message={emptyMessage} compact />
      ) : (
        <div className="table-wrap table-wrap--scroll-tall">
          <table className="data-table">
            <thead>
              <tr>
                {headers.map((h) => (
                  <th
                    key={h}
                    className={
                      moneyColumnStart >= 0 && headers.indexOf(h) >= moneyColumnStart
                        ? 'text-right'
                        : undefined
                    }
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td
                      key={j}
                      className={
                        moneyColumnStart >= 0 && j >= moneyColumnStart ? 'money' : undefined
                      }
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DataPanel>
  )
}
