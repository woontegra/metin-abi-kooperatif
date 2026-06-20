import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { GroupedInterestDisplayRow, InterestGroupDetail } from '../../../../shared/types'
import {
  buildDebtScheduleFilters,
  exportInterestGroupDetailCsv,
  parentPeriodLabel
} from './interestDetailExport'
import { formatDate, formatMoney, formatPeriodRange, MONTH_NAMES } from '../../utils/format'

interface GroupedInterestDetailModalProps {
  group: GroupedInterestDisplayRow
  onClose: () => void
}

export default function GroupedInterestDetailModal({
  group,
  onClose
}: GroupedInterestDetailModalProps): JSX.Element {
  const navigate = useNavigate()
  const [detail, setDetail] = useState<InterestGroupDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionMessage, setActionMessage] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    window.api.ledger.getInterestGroupDetail(group.related_ledger_entry_id).then((res) => {
      setLoading(false)
      if (res.success && res.data) {
        setDetail(res.data)
      } else {
        setError(res.error ?? 'Faiz detayı yüklenemedi')
      }
    })
  }, [group.related_ledger_entry_id])

  const debtScheduleFilters =
    detail != null
      ? buildDebtScheduleFilters(
          detail,
          group.period_start_year,
          group.period_start_month,
          group.period_end_year,
          group.period_end_month
        )
      : null

  const handleOpenDebtSchedule = (): void => {
    navigate(`/raporlar?report=partner-debt-schedule&partnerId=${group.partner_id}`)
    onClose()
  }

  const handlePrint = async (): Promise<void> => {
    if (!debtScheduleFilters) return
    setActionMessage('')
    const res = await window.api.documents.printPartnerDebtSchedule(debtScheduleFilters)
    if (res.success) setActionMessage('Borç cetveli yazdırma penceresi açıldı.')
    else setActionMessage(res.error ?? 'Yazdırma başarısız')
  }

  const handlePdf = async (): Promise<void> => {
    if (!debtScheduleFilters) return
    setActionMessage('')
    const res = await window.api.documents.savePartnerDebtSchedulePdf(debtScheduleFilters)
    if (res.success && res.data) setActionMessage(`PDF kaydedildi: ${res.data.filePath}`)
    else setActionMessage(res.error ?? 'PDF oluşturulamadı')
  }

  const handleExcel = async (): Promise<void> => {
    if (!debtScheduleFilters) return
    setActionMessage('')
    const res = await window.api.reports.exportPartnerDebtScheduleExcel(debtScheduleFilters)
    if (res.success && res.data) setActionMessage(`Excel kaydedildi: ${res.data.filePath}`)
    else setActionMessage(res.error ?? 'Excel dışa aktarılamadı')
  }

  const handleDetailExcel = (): void => {
    if (!detail) return
    exportInterestGroupDetailCsv(
      detail,
      `faiz-detay-${group.partner_no}-${group.period_start_year}${String(group.period_start_month).padStart(2, '0')}.csv`
    )
    setActionMessage('Faiz detayı Excel dosyası indirildi.')
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--wide modal--tall" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>İşlemiş Faiz Detayı</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">
          {error && <div className="alert alert-error">{error}</div>}
          {actionMessage && <div className="alert alert-success">{actionMessage}</div>}

          <div className="interest-modal-summary">
            <div className="interest-modal-summary__item">
              <span>Ortak</span>
              <strong>
                {group.partner_no} — {group.full_name}
              </strong>
            </div>
            <div className="interest-modal-summary__item">
              <span>Ana borç dönemi</span>
              <strong>{detail ? parentPeriodLabel(detail) : '—'}</strong>
            </div>
            <div className="interest-modal-summary__item">
              <span>Faiz dönemi</span>
              <strong>
                {formatPeriodRange(
                  group.period_start_year,
                  group.period_start_month,
                  group.period_end_year,
                  group.period_end_month
                )}
              </strong>
            </div>
            <div className="interest-modal-summary__item">
              <span>Toplam faiz</span>
              <strong>{formatMoney(group.debit)}</strong>
            </div>
          </div>

          <div className="alert-policy-gap__actions" style={{ marginBottom: 12 }}>
            <button type="button" className="btn btn-sm" onClick={handleOpenDebtSchedule}>
              Borç Cetveli Aç
            </button>
            <button type="button" className="btn btn-sm" onClick={handlePrint} disabled={!detail}>
              Yazdır
            </button>
            <button type="button" className="btn btn-sm" onClick={handlePdf} disabled={!detail}>
              PDF Al
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExcel} disabled={!detail}>
              Excel&apos;e Aktar
            </button>
            <button type="button" className="btn btn-sm" onClick={handleDetailExcel} disabled={!detail}>
              Faiz Detayı Excel
            </button>
          </div>

          {loading ? (
            <div className="page-loading">Faiz detayı yükleniyor...</div>
          ) : !detail || detail.interest_entries.length === 0 ? (
            <p className="settings-hint">Aylık faiz kaydı bulunamadı.</p>
          ) : (
            <div className="table-wrap table-wrap--compact table-wrap--scroll-tall">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Faiz Ayı</th>
                    <th>Faiz Yılı</th>
                    <th className="text-right">Ana Borç</th>
                    <th className="text-right">Kalan Ana Borç</th>
                    <th className="text-right">Faiz Oranı</th>
                    <th className="text-right">Faiz Tutarı</th>
                    <th>Açıklama</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.interest_entries.map((entry) => (
                    <tr key={entry.id}>
                      <td>{entry.period_month ? MONTH_NAMES[entry.period_month - 1] : '—'}</td>
                      <td>{entry.period_year ?? '—'}</td>
                      <td className="money debit">
                        {entry.principal_amount != null ? formatMoney(entry.principal_amount) : '—'}
                      </td>
                      <td className="money debit">
                        {entry.principal_amount != null ? formatMoney(entry.principal_amount) : '—'}
                      </td>
                      <td className="text-right">
                        {entry.interest_rate != null ? `%${entry.interest_rate}` : '—'}
                      </td>
                      <td className="money debit">{formatMoney(entry.debit)}</td>
                      <td className="cell-ellipsis">{entry.description || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="settings-actions">
            <button type="button" className="btn btn-sm" onClick={onClose}>
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
