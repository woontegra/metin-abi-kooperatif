import { useCallback, useEffect, useMemo, useState, Fragment } from 'react'
import type {
  Partner,
  PartnerDebtScheduleFilters,
  PartnerDebtScheduleReport
} from '../../../../shared/types'
import DataPanel from '../ui/DataPanel'
import EmptyState from '../ui/EmptyState'
import { formatMoney, MONTH_NAMES } from '../../utils/format'

interface PartnerDebtSchedulePanelProps {
  /** Seçili ortak bağlamı (ortak detay, URL parametresi vb.) */
  partnerId?: number
  /** @deprecated partnerId kullanın */
  initialPartnerId?: number
  /** Ortak sabitlenmiş bağlamda seçim alanı gizlenir */
  lockPartner?: boolean
}

function buildDefaultFilters(partnerId: number): PartnerDebtScheduleFilters {
  const now = new Date()
  return {
    partner_id: partnerId,
    start_year: now.getFullYear() - 1,
    start_month: 1,
    end_year: now.getFullYear(),
    end_month: now.getMonth() + 1,
    include_calculated_interest_preview: true,
    only_recorded_interest: false
  }
}

function rowClassName(row: PartnerDebtScheduleReport['rows'][number]): string {
  const classes = ['debt-schedule-row']
  if (row.is_opening_balance) classes.push('debt-schedule-row--opening')
  else if (row.is_paid) classes.push('debt-schedule-row--paid')
  else if (row.remaining > 0) classes.push('debt-schedule-row--remaining')
  if (row.payment > 0 && !row.is_paid) classes.push('debt-schedule-row--partial')
  return classes.join(' ')
}

export default function PartnerDebtSchedulePanel({
  partnerId: partnerIdProp,
  initialPartnerId,
  lockPartner = false
}: PartnerDebtSchedulePanelProps): JSX.Element {
  const contextPartnerId = partnerIdProp ?? initialPartnerId ?? 0

  const [partners, setPartners] = useState<Partner[]>([])
  const [partnersLoading, setPartnersLoading] = useState(true)
  const [filters, setFilters] = useState<PartnerDebtScheduleFilters>(() =>
    buildDefaultFilters(lockPartner ? contextPartnerId : contextPartnerId)
  )
  const [report, setReport] = useState<PartnerDebtScheduleReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const resolvedPartnerId = lockPartner
    ? contextPartnerId
    : filters.partner_id || contextPartnerId

  const selectedPartner = useMemo(() => {
    if (resolvedPartnerId <= 0) return null
    return partners.find((partner) => partner.id === resolvedPartnerId) ?? null
  }, [partners, resolvedPartnerId])

  const activeFilters = useMemo(
    (): PartnerDebtScheduleFilters => ({
      ...filters,
      partner_id: resolvedPartnerId
    }),
    [filters, resolvedPartnerId]
  )

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear()
    return [current - 5, current - 4, current - 3, current - 2, current - 1, current, current + 1]
  }, [])

  useEffect(() => {
    let cancelled = false
    setPartnersLoading(true)

    const loadPartners = window.api.partners.list().then((res) => {
      if (!cancelled && res.success && res.data) {
        setPartners(res.data)
      }
    })

    const loadContextPartner =
      contextPartnerId > 0
        ? window.api.partners.get(contextPartnerId).then((res) => {
            if (!cancelled && res.success && res.data) {
              setPartners((current) => {
                if (current.some((partner) => partner.id === res.data!.id)) return current
                return [...current, res.data!]
              })
            }
          })
        : Promise.resolve()

    Promise.all([loadPartners, loadContextPartner]).finally(() => {
      if (!cancelled) setPartnersLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [contextPartnerId])

  useEffect(() => {
    if (contextPartnerId <= 0) return

    setFilters((current) => ({
      ...current,
      partner_id: contextPartnerId
    }))
    setReport(null)
    setError('')
  }, [contextPartnerId])

  const validateFilters = useCallback((): string | null => {
    if (partnersLoading && contextPartnerId > 0 && lockPartner) {
      return null
    }

    if (!resolvedPartnerId) {
      return 'Lütfen bir ortak seçin.'
    }

    const startIndex = filters.start_year * 12 + filters.start_month
    const endIndex = filters.end_year * 12 + filters.end_month
    if (startIndex > endIndex) {
      return 'Başlangıç dönemi bitiş döneminden sonra olamaz.'
    }

    return null
  }, [partnersLoading, contextPartnerId, lockPartner, resolvedPartnerId, filters])

  const loadPreview = useCallback(async (): Promise<PartnerDebtScheduleReport | null> => {
    const validationError = validateFilters()
    if (validationError) {
      setError(validationError)
      setReport(null)
      return null
    }

    if (partnersLoading && lockPartner && contextPartnerId > 0) {
      return null
    }

    setLoading(true)
    setError('')
    setMessage('')
    const res = await window.api.reports.partnerDebtSchedule(activeFilters)
    setLoading(false)

    if (res.success && res.data) {
      setReport(res.data)
      return res.data
    }

    setReport(null)
    setError(res.error ?? 'Borç cetveli yüklenemedi')
    return null
  }, [activeFilters, validateFilters, partnersLoading, lockPartner, contextPartnerId])

  const handlePreview = async (): Promise<void> => {
    await loadPreview()
  }

  const handlePrint = async (): Promise<void> => {
    const validationError = validateFilters()
    if (validationError) {
      setError(validationError)
      return
    }

    setPrinting(true)
    setError('')
    setMessage('')
    const res = await window.api.documents.printPartnerDebtSchedule(activeFilters)
    setPrinting(false)

    if (res.success) {
      setMessage('Yazdırma işlemi başlatıldı.')
    } else {
      setError(res.error ?? 'Yazdırma başarısız')
    }
  }

  const handleExportPdf = async (): Promise<void> => {
    const validationError = validateFilters()
    if (validationError) {
      setError(validationError)
      return
    }

    setExportingPdf(true)
    setError('')
    setMessage('')
    const res = await window.api.documents.savePartnerDebtSchedulePdf(activeFilters)
    setExportingPdf(false)

    if (res.success && res.data) {
      setMessage(`PDF kaydedildi: ${res.data.file_path}`)
    } else if (res.error !== 'Kayıt iptal edildi') {
      setError(res.error ?? 'PDF aktarımı başarısız')
    }
  }

  const handleExportExcel = async (): Promise<void> => {
    const validationError = validateFilters()
    if (validationError) {
      setError(validationError)
      return
    }

    setExportingExcel(true)
    setError('')
    setMessage('')
    const res = await window.api.reports.exportPartnerDebtScheduleExcel(activeFilters)
    setExportingExcel(false)

    if (res.success && res.data) {
      setMessage(`Excel dosyası kaydedildi: ${res.data.file_path}`)
    } else if (res.error !== 'Kayıt konumu seçilmedi') {
      setError(res.error ?? 'Excel aktarımı başarısız')
    }
  }

  const colSpan = report ? 3 + report.interest_columns.length : 3
  const partnerInfoLabel = selectedPartner
    ? `Ortak: ${selectedPartner.partner_no} — ${selectedPartner.full_name}`
    : partnersLoading && contextPartnerId > 0
      ? 'Ortak bilgisi yükleniyor...'
      : null

  const actionsDisabled =
    loading ||
    (partnersLoading && lockPartner && contextPartnerId > 0 && !selectedPartner)

  return (
    <div className="debt-schedule-panel">
      <DataPanel title="Ortak Borç Cetveli" subtitle="Aidat borçları, aylık faizler, ödemeler ve kalan bakiye" noPadding>
        <div className="debt-schedule-toolbar">
          <div className="debt-schedule-toolbar__filters">
            {lockPartner ? (
              partnerInfoLabel && (
                <div className="debt-schedule-toolbar__partner-info">{partnerInfoLabel}</div>
              )
            ) : (
              <select
                className="field-select debt-schedule-toolbar__partner"
                value={resolvedPartnerId || ''}
                onChange={(e) => {
                  const nextPartnerId = Number(e.target.value)
                  setFilters({
                    ...filters,
                    partner_id: nextPartnerId > 0 ? nextPartnerId : 0
                  })
                  setReport(null)
                  setError('')
                }}
              >
                <option value="">Ortak seçin...</option>
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {partner.partner_no} — {partner.full_name}
                  </option>
                ))}
              </select>
            )}

            <div className="debt-schedule-toolbar__period-group">
              <select
                className="field-select"
                value={filters.start_month}
                onChange={(e) =>
                  setFilters({ ...filters, start_month: Number(e.target.value) })
                }
                title="Başlangıç ayı"
                aria-label="Başlangıç ayı"
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                className="field-select debt-schedule-toolbar__year"
                value={filters.start_year}
                onChange={(e) =>
                  setFilters({ ...filters, start_year: Number(e.target.value) })
                }
                title="Başlangıç yılı"
                aria-label="Başlangıç yılı"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <span className="debt-schedule-toolbar__separator" aria-hidden="true">
              —
            </span>

            <div className="debt-schedule-toolbar__period-group">
              <select
                className="field-select"
                value={filters.end_month}
                onChange={(e) =>
                  setFilters({ ...filters, end_month: Number(e.target.value) })
                }
                title="Bitiş ayı"
                aria-label="Bitiş ayı"
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                className="field-select debt-schedule-toolbar__year"
                value={filters.end_year}
                onChange={(e) =>
                  setFilters({ ...filters, end_year: Number(e.target.value) })
                }
                title="Bitiş yılı"
                aria-label="Bitiş yılı"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="debt-schedule-toolbar__footer">
            <div className="debt-schedule-toolbar__options">
              <label className="field-checkbox">
                <input
                  type="checkbox"
                  checked={filters.include_calculated_interest_preview}
                  onChange={(e) =>
                    setFilters({
                      ...filters,
                      include_calculated_interest_preview: e.target.checked
                    })
                  }
                />
                Faizleri ön izlemede hesapla
              </label>

              <label className="field-checkbox">
                <input
                  type="checkbox"
                  checked={filters.only_recorded_interest}
                  onChange={(e) =>
                    setFilters({ ...filters, only_recorded_interest: e.target.checked })
                  }
                />
                Sadece kayıtlı faizleri göster
              </label>
            </div>

            <div className="debt-schedule-toolbar__actions">
              <button
                type="button"
                className="btn btn-sm btn-primary debt-schedule-toolbar__btn"
                onClick={handlePreview}
                disabled={actionsDisabled}
              >
                {loading ? 'Yükleniyor...' : 'Önizle'}
              </button>
              <button
                type="button"
                className="btn btn-sm debt-schedule-toolbar__btn"
                onClick={handlePrint}
                disabled={actionsDisabled || printing}
              >
                {printing ? 'Yazdırılıyor...' : 'Yazdır'}
              </button>
              <button
                type="button"
                className="btn btn-sm debt-schedule-toolbar__btn"
                onClick={handleExportPdf}
                disabled={actionsDisabled || exportingPdf}
                title="PDF Al"
              >
                {exportingPdf ? 'PDF...' : 'PDF Al'}
              </button>
              <button
                type="button"
                className="btn btn-sm debt-schedule-toolbar__btn"
                onClick={handleExportExcel}
                disabled={actionsDisabled || exportingExcel}
                title="Excel'e Aktar"
              >
                {exportingExcel ? 'Excel...' : "Excel'e Aktar"}
              </button>
            </div>
          </div>

          {report && (
            <div className="debt-schedule-toolbar__meta">{report.period_label}</div>
          )}
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {partnersLoading && lockPartner && contextPartnerId > 0 && !report && (
          <div className="page-loading">Ortak bilgisi yükleniyor...</div>
        )}

        {!report && !loading && !(partnersLoading && lockPartner && contextPartnerId > 0) && (
          <EmptyState
            title="Borç cetveli henüz oluşturulmadı"
            message={
              lockPartner
                ? 'Dönem aralığını seçip Önizle butonuna tıklayın.'
                : 'Ortak ve dönem aralığını seçip Önizle butonuna tıklayın.'
            }
            compact
          />
        )}

        {loading && <div className="page-loading">Borç cetveli hazırlanıyor...</div>}

        {report && !loading && (
          <>
            <div className="debt-schedule-meta">
              <span>
                <strong>{report.partner_no}</strong> — {report.full_name}
              </span>
              {filters.include_calculated_interest_preview && (
                <span className="debt-schedule-legend">
                  <span className="debt-schedule-legend__swatch debt-schedule-legend__swatch--preview" />
                  Henüz işlenmemiş hesaplanan faiz
                </span>
              )}
            </div>

            {report.rows.length === 0 ? (
              <EmptyState
                message="Seçilen dönem aralığında borç cetveli satırı bulunamadı."
                compact
              />
            ) : (
              <div className="table-wrap debt-schedule-table-wrap">
                <table className="data-table debt-schedule-table">
                  <thead>
                    <tr>
                      <th>Yıl / Ay</th>
                      <th className="text-right">Aidat</th>
                      {report.interest_columns.map((column) => (
                        <th key={column.key} className="text-right">
                          {column.label}
                        </th>
                      ))}
                      <th className="text-right">Ödeme</th>
                      <th className="text-right">Kalan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.year_groups.map((group) => (
                      <Fragment key={`group-${group.year}`}>
                        <tr className="debt-schedule-year-row">
                          <td colSpan={colSpan}>{group.year}</td>
                        </tr>
                        {Array.from({ length: group.row_count }, (_, index) => {
                          const row = report.rows[group.row_start_index + index]
                          return (
                            <tr key={row.ledger_entry_id} className={rowClassName(row)}>
                              <td>{row.month_label}</td>
                              <td className="money debit">{formatMoney(row.aidat)}</td>
                              {report.interest_columns.map((column) => {
                                const cell = row.interest_cells[column.key]
                                if (!cell?.amount) {
                                  return <td key={column.key} className="text-muted">—</td>
                                }
                                return (
                                  <td
                                    key={column.key}
                                    className={`money${cell.is_preview ? ' debt-schedule-cell--preview' : ''}`}
                                  >
                                    {formatMoney(cell.amount)}
                                  </td>
                                )
                              })}
                              <td className="money credit">
                                {row.payment > 0 ? formatMoney(row.payment) : '—'}
                              </td>
                              <td
                                className={`money${row.remaining > 0 ? ' debit' : row.remaining < 0 ? ' credit' : ''}`}
                              >
                                {formatMoney(row.remaining)}
                              </td>
                            </tr>
                          )
                        })}
                      </Fragment>
                    ))}
                    <tr className="debt-schedule-totals-row">
                      <td>TOPLAM</td>
                      <td className="money debit">{formatMoney(report.totals.total_aidat)}</td>
                      {report.interest_columns.map((column) => (
                        <td key={column.key} />
                      ))}
                      <td className="money credit">{formatMoney(report.totals.total_payment)}</td>
                      <td className="money debit">{formatMoney(report.totals.total_remaining)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </DataPanel>
    </div>
  )
}
