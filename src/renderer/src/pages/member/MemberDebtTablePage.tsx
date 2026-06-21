import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { MemberDebtTableReport, MemberDebtTableRow, MemberExtraDebtRow, Partner } from '../../../shared/types'
import AddDueModal from '../../components/member/AddDueModal'
import AddExtraDebtModal from '../../components/member/AddExtraDebtModal'
import AddPaymentModal from '../../components/member/AddPaymentModal'
import EditDueModal from '../../components/member/EditDueModal'
import EditExtraDebtModal from '../../components/member/EditExtraDebtModal'
import MemberDebtTablePrintPreviewModal from '../../components/member/MemberDebtTablePrintPreviewModal'
import MemberDebtTableView from '../../components/member/MemberDebtTableView'
import MemberInfoPanel from '../../components/member/MemberInfoPanel'
import PartnerFormModal from '../partners/PartnerFormModal'
import DataPanel from '../../components/ui/DataPanel'
import { useAuth } from '../../context/AuthContext'

const EXPORT_CANCEL_ERRORS = new Set(['Kayıt iptal edildi', 'Kayıt konumu seçilmedi'])

function isExportCancelled(error?: string): boolean {
  return !!error && EXPORT_CANCEL_ERRORS.has(error)
}

export default function MemberDebtTablePage(): JSX.Element {
  const { canWrite } = useAuth()
  const navigate = useNavigate()
  const { partnerId: routePartnerId } = useParams<{ partnerId?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const [partners, setPartners] = useState<Partner[]>([])
  const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null)
  const [partnerId, setPartnerId] = useState<number | ''>('')
  const [report, setReport] = useState<MemberDebtTableReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')
  const [showDueModal, setShowDueModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showExtraDebtModal, setShowExtraDebtModal] = useState(false)
  const [showMemberModal, setShowMemberModal] = useState(false)
  const [editRow, setEditRow] = useState<MemberDebtTableRow | null>(null)
  const [editExtraDebt, setEditExtraDebt] = useState<MemberExtraDebtRow | null>(null)
  const [showPrintPreview, setShowPrintPreview] = useState(false)

  const loadPartners = useCallback(async () => {
    const res = await window.api.partners.list({ is_active: 1 })
    if (res.success && res.data) {
      setPartners(res.data)
      const routeId = routePartnerId ? Number(routePartnerId) : null
      setPartnerId((prev) => {
        if (routeId && res.data!.some((p) => p.id === routeId)) return routeId
        if (prev && res.data!.some((p) => p.id === prev)) return prev
        if (routeId) {
          setError('Seçilen üye bulunamadı veya silinmiş.')
          return ''
        }
        return res.data!.length > 0 ? res.data![0].id : ''
      })
    }
  }, [routePartnerId])

  const loadSelectedPartner = useCallback(async (id: number): Promise<void> => {
    const res = await window.api.partners.get(id)
    if (res.success && res.data) setSelectedPartner(res.data)
    else setSelectedPartner(null)
  }, [])

  const loadTable = useCallback(async (id: number): Promise<void> => {
    setLoading(true)
    setError('')
    const res = await window.api.memberDebtTable.get(id)
    setLoading(false)
    if (res.success && res.data) setReport(res.data)
    else {
      setReport(null)
      setError(res.error ?? 'Tablo yüklenemedi')
    }
  }, [])

  useEffect(() => {
    loadPartners()
  }, [loadPartners])

  useEffect(() => {
    const action = searchParams.get('action')
    if (action === 'due') setShowDueModal(true)
    if (action === 'payment') setShowPaymentModal(true)
    if (action) setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => {
    if (!routePartnerId) return
    const id = Number(routePartnerId)
    if (id) setPartnerId(id)
  }, [routePartnerId])

  useEffect(() => {
    if (partnerId) {
      loadTable(Number(partnerId))
      loadSelectedPartner(Number(partnerId))
    } else {
      setReport(null)
      setSelectedPartner(null)
    }
  }, [partnerId, loadTable, loadSelectedPartner])

  const refresh = (): void => {
    if (partnerId) {
      loadTable(Number(partnerId))
      loadSelectedPartner(Number(partnerId))
    }
    loadPartners()
  }

  const requirePartner = (): number | null => {
    if (!partnerId) {
      setError('Lütfen önce bir üye seçin.')
      return null
    }
    return Number(partnerId)
  }

  const openPrintPreview = (): void => {
    const id = requirePartner()
    if (!id || !report) {
      if (id && !report) setError('Tablo yüklenemedi. Lütfen tekrar deneyin.')
      return
    }
    setShowPrintPreview(true)
  }

  const handlePrint = async (): Promise<void> => {
    const id = requirePartner()
    if (!id) return

    try {
      const res = await window.api.documents.printMemberDebtTable(id)
      if (res.success) {
        setSuccess('Yazdırma önizlemesi tarayıcıda açıldı.')
      } else {
        console.error('[memberDebtPrint] Yazdırma hatası:', res.error)
        alert(`Yazdırma başlatılamadı: ${res.error ?? 'Bilinmeyen hata'}`)
      }
    } catch (err) {
      console.error('[memberDebtPrint] Yazdırma hatası:', err)
      alert(`Yazdırma başlatılamadı: ${err instanceof Error ? err.message : 'Bilinmeyen hata'}`)
    }
  }

  const handleEditRow = (row: MemberDebtTableRow): void => {
    if (!row.can_edit) {
      alert('Bu aidat kaydı düzenlenemez.')
      return
    }
    setEditRow(row)
  }

  const handleDeleteRow = async (row: MemberDebtTableRow): Promise<void> => {
    if (!row.can_delete) {
      alert(
        'Bu aidata ödeme işlendiği için silinemez. Önce ilgili ödemeyi silmeniz gerekir.'
      )
      return
    }

    if (!confirm('Bu aidat kaydı silinecek. Devam etmek istiyor musunuz?')) {
      return
    }

    const res = await window.api.memberDebtTable.deleteDue(row.ledger_entry_id)
    if (res.success) {
      setSuccess(res.data?.message ?? 'Kayıt silindi.')
      refresh()
    } else {
      alert(res.error ?? 'Aidat kaydı silinemedi.')
    }
  }

  const handleDeleteExtraDebt = async (row: MemberExtraDebtRow): Promise<void> => {
    if (!row.can_delete) {
      alert('Ödemesi olan ek borç kaydı silinemez.')
      return
    }
    if (!confirm('Bu ek borç kaydı silinecek. Devam etmek istiyor musunuz?')) return

    const res = await window.api.memberExtraDebts.delete(row.id, row.partner_id)
    if (res.success) {
      setSuccess(res.data?.message ?? 'Ek borç silindi.')
      refresh()
    } else {
      alert(res.error ?? 'Ek borç silinemedi.')
    }
  }

  const handlePdf = async (): Promise<void> => {
    const id = requirePartner()
    if (!id) return

    try {
      const res = await window.api.documents.saveMemberDebtTablePdf(id)
      if (res.success) {
        setSuccess('PDF dosyası oluşturuldu.')
      } else if (!isExportCancelled(res.error)) {
        console.error('[memberDebtPdf] PDF oluşturma hatası:', res.error)
        alert(`PDF oluşturulamadı: ${res.error ?? 'Bilinmeyen hata'}`)
      }
    } catch (err) {
      console.error('[memberDebtPdf] PDF oluşturma hatası:', err)
      alert(`PDF oluşturulamadı: ${err instanceof Error ? err.message : 'Bilinmeyen hata'}`)
    }
  }

  const handleExcel = async (): Promise<void> => {
    const id = requirePartner()
    if (!id) return

    try {
      const res = await window.api.reports.exportMemberDebtTableExcel(id)
      if (res.success) {
        setSuccess('Excel dosyası oluşturuldu.')
      } else if (!isExportCancelled(res.error)) {
        console.error('[memberDebtExcel] Excel oluşturma hatası:', res.error)
        alert(`Excel dosyası oluşturulamadı: ${res.error ?? 'Bilinmeyen hata'}`)
      }
    } catch (err) {
      console.error('[memberDebtExcel] Excel oluşturma hatası:', err)
      alert(`Excel dosyası oluşturulamadı: ${err instanceof Error ? err.message : 'Bilinmeyen hata'}`)
    }
  }

  const handleBackup = async (): Promise<void> => {
    setSuccess('')
    setError('')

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
  }

  return (
    <div className="member-debt-page">
      {success && (
        <div className="alert alert-success" onAnimationEnd={() => setSuccess('')}>
          {success}
        </div>
      )}
      {error && <div className="alert alert-error">{error}</div>}

      <DataPanel title="Üye Borç Tablosu" subtitle="Aidat, ödeme ve faiz takibi" noPadding>
        <div className="member-debt-toolbar">
          <div className="member-debt-toolbar__select">
            <label>Üye</label>
            <select
              className="field-select"
              value={partnerId}
              onChange={(e) => {
                const nextId = Number(e.target.value) || ''
                setPartnerId(nextId)
                if (nextId) navigate(`/uye-borc-tablosu/${nextId}`)
                else navigate('/uye-borc-tablosu')
              }}
            >
              <option value="">Seçin...</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.partner_no} — {p.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="member-debt-toolbar__actions">
            <button type="button" className="btn btn-sm" onClick={() => setShowMemberModal(true)}>
              Yeni Üye
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                if (!requirePartner()) return
                setShowDueModal(true)
              }}
            >
              Aidat Gir
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!canWrite}
              onClick={() => {
                if (!requirePartner()) return
                setShowExtraDebtModal(true)
              }}
            >
              Ek Borç Gir
            </button>
            <button
              type="button"
              className="btn btn-sm btn-accent"
              disabled={!canWrite}
              onClick={() => {
                if (!requirePartner()) return
                const hasDebt =
                  (report?.rows.length ?? 0) > 0 || (report?.extra_debts?.length ?? 0) > 0
                if (!hasDebt) {
                  alert('Bu üyeye ödeme girebilmek için önce aidat veya ek borç kaydı ekleyin.')
                  return
                }
                setShowPaymentModal(true)
              }}
            >
              Ödeme Gir
            </button>
            <button type="button" className="btn btn-sm" onClick={openPrintPreview}>
              Önizle
            </button>
            <button type="button" className="btn btn-sm" onClick={handlePrint}>
              Yazdır
            </button>
            <button type="button" className="btn btn-sm" onClick={handlePdf}>
              PDF Al
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExcel}>
              Excel&apos;e Aktar
            </button>
            <button type="button" className="btn btn-sm" onClick={handleBackup}>
              Yedekle
            </button>
          </div>
        </div>

        {selectedPartner && (
          <div className="member-debt-member-info">
            <MemberInfoPanel partner={selectedPartner} variant="compact" />
            {report && (
              <div className="member-debt-member-info__report-meta">
                <span>Faiz oranı: %{report.interest_rate}</span>
                <span>Rapor tarihi: {new Date(report.as_of_date).toLocaleDateString('tr-TR')}</span>
              </div>
            )}
          </div>
        )}

        <MemberDebtTableView
          report={report}
          loading={loading}
          canWrite={canWrite}
          onEditRow={canWrite ? handleEditRow : undefined}
          onDeleteRow={canWrite ? handleDeleteRow : undefined}
          onEditExtraDebt={canWrite ? setEditExtraDebt : undefined}
          onDeleteExtraDebt={canWrite ? handleDeleteExtraDebt : undefined}
        />
      </DataPanel>

      {showDueModal && (
        <AddDueModal
          partners={partners}
          initialPartnerId={partnerId ? Number(partnerId) : undefined}
          onClose={() => setShowDueModal(false)}
          onSaved={() => {
            setSuccess('Aidat kaydedildi.')
            refresh()
          }}
        />
      )}

      {showPaymentModal && (
        <AddPaymentModal
          partners={partners}
          initialPartnerId={partnerId ? Number(partnerId) : undefined}
          onClose={() => setShowPaymentModal(false)}
          onSaved={() => {
            setSuccess('Ödeme kaydedildi.')
            refresh()
          }}
        />
      )}

      {showExtraDebtModal && (
        <AddExtraDebtModal
          partners={partners}
          initialPartnerId={partnerId ? Number(partnerId) : undefined}
          onClose={() => setShowExtraDebtModal(false)}
          onSaved={() => {
            setSuccess('Ek borç kaydedildi.')
            refresh()
          }}
        />
      )}

      {editExtraDebt && (
        <EditExtraDebtModal
          debt={editExtraDebt}
          onClose={() => setEditExtraDebt(null)}
          onSaved={() => {
            setSuccess('Ek borç güncellendi.')
            refresh()
          }}
        />
      )}

      {showMemberModal && (
        <PartnerFormModal
          partner={null}
          onClose={() => setShowMemberModal(false)}
          onSaved={() => {
            setShowMemberModal(false)
            setSuccess('Yeni üye eklendi.')
            loadPartners()
          }}
        />
      )}

      {editRow && partnerId && (
        <EditDueModal
          row={editRow}
          partnerId={Number(partnerId)}
          onClose={() => setEditRow(null)}
          onSaved={() => {
            setSuccess('Aidat güncellendi.')
            setEditRow(null)
            refresh()
          }}
        />
      )}

      {showPrintPreview && partnerId && (
        <MemberDebtTablePrintPreviewModal
          partnerId={Number(partnerId)}
          onClose={() => setShowPrintPreview(false)}
          onMessage={setSuccess}
        />
      )}
    </div>
  )
}
