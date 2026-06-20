import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  AccrualBulkResult,
  AccrualListItem,
  AccrualPreviewRow,
  AccrualSummary
} from '../../../shared/types'
import DataPanel from '../../components/ui/DataPanel'
import EmptyState from '../../components/ui/EmptyState'
import StatPanel from '../../components/ui/StatPanel'
import TableToolbar from '../../components/ui/TableToolbar'
import {
  computeDueDate,
  formatDate,
  formatMoney,
  formatMonthYear,
  formatPeriod,
  MONTH_NAMES,
  todayISO
} from '../../utils/format'

export default function AccrualsPage(): JSX.Element {
  const now = new Date()
  const [periodMonth, setPeriodMonth] = useState(now.getMonth() + 1)
  const [periodYear, setPeriodYear] = useState(now.getFullYear())
  const [accrualDate, setAccrualDate] = useState(todayISO())
  const [dueDate, setDueDate] = useState(todayISO())
  const [amount, setAmount] = useState(500)
  const [description, setDescription] = useState('')
  const [defaultAccrualDescription, setDefaultAccrualDescription] = useState('')
  const [lastPaymentDay, setLastPaymentDay] = useState(15)

  const [summary, setSummary] = useState<AccrualSummary | null>(null)
  const [preview, setPreview] = useState<AccrualPreviewRow[]>([])
  const [history, setHistory] = useState<AccrualListItem[]>([])

  const [listYear, setListYear] = useState<number | ''>('')
  const [listMonth, setListMonth] = useState<number | ''>('')
  const [listSearch, setListSearch] = useState('')
  const [listStatus, setListStatus] = useState<'all' | 'pending' | 'cleared'>('all')

  const [loadingPreview, setLoadingPreview] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<AccrualBulkResult | null>(null)
  const [error, setError] = useState('')

  const yearOptions = useMemo(() => {
    const current = now.getFullYear()
    return [current - 1, current, current + 1]
  }, [])

  const defaultDescription = useMemo(() => {
    if (defaultAccrualDescription.trim()) return defaultAccrualDescription.trim()
    return `${formatMonthYear(periodMonth, periodYear)} aidat tahakkuku`
  }, [defaultAccrualDescription, periodMonth, periodYear])

  useEffect(() => {
    window.api.settings.getAll().then((res) => {
      if (res.success && res.data) {
        const { accrual } = res.data
        const defaultAmount = Number(accrual.default_monthly_dues) || 500
        setAmount(defaultAmount)
        const month = Number(accrual.active_period_month) || now.getMonth() + 1
        const year = Number(accrual.active_period_year) || now.getFullYear()
        setPeriodMonth(month)
        setPeriodYear(year)
        const lastDay = Number(accrual.last_payment_day) || 15
        setLastPaymentDay(lastDay)
        setDueDate(computeDueDate(year, month, lastDay))
        setDefaultAccrualDescription(accrual.default_accrual_description ?? '')
      }
    })
  }, [])

  useEffect(() => {
    setDueDate(computeDueDate(periodYear, periodMonth, lastPaymentDay))
  }, [periodYear, periodMonth, lastPaymentDay])

  const loadPreview = useCallback(async () => {
    setLoadingPreview(true)
    setError('')
    const [summaryRes, previewRes] = await Promise.all([
      window.api.accruals.getSummary(periodYear, periodMonth, amount),
      window.api.accruals.preview(periodYear, periodMonth, amount)
    ])
    setLoadingPreview(false)

    if (summaryRes.success && summaryRes.data) setSummary(summaryRes.data)
    if (previewRes.success && previewRes.data) setPreview(previewRes.data)
    if (!summaryRes.success) setError(summaryRes.error ?? 'Özet yüklenemedi')
  }, [periodYear, periodMonth, amount])

  const loadHistory = useCallback(async () => {
    const filters: {
      period_year?: number
      period_month?: number
      search?: string
      status?: 'all' | 'pending' | 'cleared'
    } = { status: listStatus }
    if (listYear) filters.period_year = listYear
    if (listMonth) filters.period_month = listMonth
    if (listSearch.trim()) filters.search = listSearch.trim()

    const res = await window.api.accruals.list(filters)
    if (res.success && res.data) setHistory(res.data)
  }, [listYear, listMonth, listSearch, listStatus])

  useEffect(() => {
    loadPreview()
  }, [loadPreview])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const handleCreate = async (): Promise<void> => {
    if (amount <= 0) {
      setError('Aidat tutarı sıfırdan büyük olmalıdır.')
      return
    }

    if (summary && summary.to_accrue_count === 0) {
      setError('Bu dönem için tüm aktif ortaklara zaten tahakkuk oluşturulmuş.')
      return
    }

    const confirmMsg = [
      `${formatPeriod(periodYear, periodMonth)} dönemi için ${summary?.to_accrue_count ?? 0} ortağa tahakkuk oluşturulacak.`,
      `Kişi başı: ${formatMoney(amount)}`,
      `Toplam: ${formatMoney(summary?.total_amount ?? 0)}`,
      '',
      'Devam edilsin mi?'
    ].join('\n')

    if (!confirm(confirmMsg)) return

    setSubmitting(true)
    setError('')
    setResult(null)

    const res = await window.api.accruals.createBulk({
      period_year: periodYear,
      period_month: periodMonth,
      accrual_date: accrualDate,
      due_date: dueDate,
      amount,
      description: description.trim() || defaultDescription
    })

    setSubmitting(false)

    if (res.success && res.data) {
      setResult(res.data)
      loadPreview()
      loadHistory()
    } else {
      setError(res.error ?? 'Tahakkuk oluşturulamadı')
    }
  }

  return (
    <div className="accruals-page">
      {error && <div className="alert alert-error">{error}</div>}
      {result && (
        <div className={`alert ${result.created_count > 0 ? 'alert-success' : 'alert-info'}`}>
          {result.message}
          {result.skipped_count > 0 && (
            <span>
              {' '}
              ({result.skipped_count} ortak atlandı — bu dönem için zaten tahakkuk mevcut)
            </span>
          )}
        </div>
      )}

      <div className="accruals-page__top">
        <DataPanel title="Tahakkuk Oluştur" subtitle={formatPeriod(periodYear, periodMonth)}>
          <div className="form-grid accruals-form">
            <div className="form-group">
              <label>Dönem Ayı</label>
              <select
                value={periodMonth}
                onChange={(e) => setPeriodMonth(Number(e.target.value))}
              >
                {MONTH_NAMES.map((name, i) => (
                  <option key={name} value={i + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Dönem Yılı</label>
              <select
                value={periodYear}
                onChange={(e) => setPeriodYear(Number(e.target.value))}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Tahakkuk Tarihi</label>
              <input
                type="date"
                value={accrualDate}
                onChange={(e) => setAccrualDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Son Ödeme Tarihi</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Aidat Tutarı</label>
              <div className="input-money">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="input-money__field"
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                />
                <span className="input-money__suffix">₺</span>
              </div>
            </div>
            <div className="form-group">
              <label>Açıklama</label>
              <input
                value={description}
                placeholder={defaultDescription}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
          <div className="accruals-form__actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCreate}
              disabled={submitting || loadingPreview || (summary?.to_accrue_count ?? 0) === 0}
            >
              {submitting ? 'Oluşturuluyor...' : 'Aktif Ortaklara Tahakkuk Oluştur'}
            </button>
            <button type="button" className="btn btn-sm" onClick={loadPreview}>
              Önizlemeyi Yenile
            </button>
          </div>
        </DataPanel>

        <DataPanel title="Ön Kontrol / Özet" subtitle="Seçili dönem tahakkuk durumu">
          <div className="stat-stack">
            <StatPanel
              label="Aktif Ortak"
              value={summary?.active_partner_count ?? '—'}
              hint="Tahakkuk yapılabilir ortak"
            />
            <StatPanel
              label="Tahakkuk Edilmiş"
              value={summary?.already_accrued_count ?? '—'}
              hint="Bu dönemde kayıt mevcut"
              variant="accent"
            />
            <StatPanel
              label="Oluşturulacak"
              value={summary?.to_accrue_count ?? '—'}
              hint="Yeni tahakkuk yapılacak ortak"
            />
            <StatPanel
              label="Kişi Başı Tutar"
              value={formatMoney(summary?.amount_per_partner ?? amount)}
            />
            <StatPanel
              label="Toplam Tahakkuk"
              value={formatMoney(summary?.total_amount ?? 0)}
              variant="debit"
            />
          </div>
        </DataPanel>
      </div>

      <DataPanel
        title="Tahakkuk Ön İzleme"
        subtitle={`${preview.length} aktif ortak`}
        noPadding
      >
        {loadingPreview ? (
          <div className="page-loading">Ön izleme yükleniyor...</div>
        ) : preview.length === 0 ? (
          <EmptyState message="Aktif ortak bulunamadı. Önce ortak kaydı oluşturun." compact />
        ) : (
          <div className="table-wrap table-wrap--compact">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ortak No</th>
                  <th>Ad Soyad / Ünvan</th>
                  <th className="text-right">Mevcut Bakiye</th>
                  <th>Bu Dönem Durumu</th>
                  <th className="text-right">Tahakkuk Tutarı</th>
                  <th>İşlem Durumu</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.partner_id} className={row.period_status === 'existing' ? 'row-muted' : ''}>
                    <td className="cell-mono">{row.partner_no}</td>
                    <td>{row.full_name}</td>
                    <td className={`money ${row.balance > 0 ? 'debit' : row.balance < 0 ? 'credit' : ''}`}>
                      {formatMoney(row.balance)}
                    </td>
                    <td>
                      <span
                        className={`period-badge period-badge--${row.period_status === 'existing' ? 'existing' : 'new'}`}
                      >
                        {row.period_status === 'existing' ? 'Tahakkuk var' : 'Yeni tahakkuk'}
                      </span>
                    </td>
                    <td className="money debit">{formatMoney(row.accrual_amount)}</td>
                    <td>{row.action_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataPanel>

      <DataPanel title="Geçmiş Tahakkuklar" subtitle="Oluşturulmuş tahakkuk kayıtları" noPadding>
        <TableToolbar meta={`${history.length} kayıt`}>
          <select
            className="field-select"
            value={listYear}
            onChange={(e) => setListYear(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Tüm Yıllar</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            className="field-select"
            value={listMonth}
            onChange={(e) => setListMonth(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">Tüm Aylar</option>
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <input
            className="field-input field-input--search"
            placeholder="Ortak no veya ad..."
            value={listSearch}
            onChange={(e) => setListSearch(e.target.value)}
          />
          <select
            className="field-select"
            value={listStatus}
            onChange={(e) => setListStatus(e.target.value as 'all' | 'pending' | 'cleared')}
          >
            <option value="all">Tüm Durumlar</option>
            <option value="pending">Borçlu</option>
            <option value="cleared">Borç Kapalı</option>
          </select>
        </TableToolbar>

        {history.length === 0 ? (
          <EmptyState message="Seçilen filtrelere uygun tahakkuk kaydı bulunamadı." compact />
        ) : (
          <div className="table-wrap table-wrap--compact">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Dönem</th>
                  <th>Ortak No</th>
                  <th>Ad Soyad / Ünvan</th>
                  <th>Tahakkuk Tarihi</th>
                  <th>Son Ödeme</th>
                  <th className="text-right">Tutar</th>
                  <th>Açıklama</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id}>
                    <td>{formatPeriod(row.period_year, row.period_month)}</td>
                    <td className="cell-mono">{row.partner_no}</td>
                    <td>{row.full_name}</td>
                    <td>{formatDate(row.accrual_date)}</td>
                    <td>{formatDate(row.due_date)}</td>
                    <td className="money debit">{formatMoney(row.amount)}</td>
                    <td className="cell-ellipsis">{row.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataPanel>
    </div>
  )
}
