import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Partner } from '../../../../shared/types'
import PartnerDetailView from '../../components/partners/PartnerDetailView'
import DataPanel from '../../components/ui/DataPanel'
import EmptyState from '../../components/ui/EmptyState'
import StatusBadge from '../../components/ui/StatusBadge'
import TableToolbar from '../../components/ui/TableToolbar'
import { formatMoney } from '../../utils/format'
import PartnerFormModal from './PartnerFormModal'

export default function PartnersPage(): JSX.Element {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [partners, setPartners] = useState<Partner[]>([])
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<string>('all')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editPartner, setEditPartner] = useState<Partner | null>(null)

  const loadPartners = useCallback(async () => {
    setLoading(true)
    const filters: { search?: string; is_active?: number } = {}
    if (search.trim()) filters.search = search.trim()
    if (activeFilter === '1') filters.is_active = 1
    if (activeFilter === '0') filters.is_active = 0

    const result = await window.api.partners.list(filters)
    setLoading(false)

    if (result.success && result.data) {
      setPartners(result.data)
      setError('')
      setSelectedId((prev) => {
        if (prev && result.data!.some((p) => p.id === prev)) return prev
        return result.data!.length > 0 ? result.data![0].id : null
      })
    } else {
      setError(result.error ?? 'Ortaklar yüklenemedi')
    }
  }, [search, activeFilter])

  useEffect(() => {
    loadPartners()
  }, [loadPartners])

  useEffect(() => {
    if (searchParams.get('action') === 'new') {
      setEditPartner(null)
      setShowModal(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const selectedPartner = partners.find((p) => p.id === selectedId) ?? null

  const openNewPartner = (): void => {
    setEditPartner(null)
    setShowModal(true)
  }

  const handleDeactivate = async (partner: Partner): Promise<void> => {
    if (!confirm(`${partner.full_name} pasif yapılacak. Devam edilsin mi?`)) return
    const result = await window.api.partners.deactivate(partner.id)
    if (result.success) {
      loadPartners()
    } else {
      alert(result.error ?? 'İşlem başarısız')
    }
  }

  return (
    <div className="master-detail">
      <DataPanel
        title="Ortak Listesi"
        subtitle="Kayıtlı ortaklar ve cari bakiyeler"
        actions={
          <button type="button" className="btn btn-sm btn-primary" onClick={openNewPartner}>
            + Yeni Ortak
          </button>
        }
        noPadding
        className="master-detail__list"
      >
        <TableToolbar meta={`${partners.length} kayıt`}>
          <input
            className="field-input field-input--search"
            placeholder="Ortak no, ad, telefon..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="field-select"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
          >
            <option value="all">Tüm Durumlar</option>
            <option value="1">Aktif</option>
            <option value="0">Pasif</option>
          </select>
        </TableToolbar>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="table-wrap table-wrap--compact table-wrap--scroll">
          <table className="data-table data-table--selectable">
            <thead>
              <tr>
                <th>No</th>
                <th>Ad Soyad / Ünvan</th>
                <th>Telefon</th>
                <th className="text-center">Durum</th>
                <th className="text-right">Bakiye</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center">
                    Yükleniyor...
                  </td>
                </tr>
              ) : partners.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyState message="Kayıt bulunamadı. Yeni ortak ekleyerek başlayın." compact />
                  </td>
                </tr>
              ) : (
                partners.map((partner) => (
                  <tr
                    key={partner.id}
                    className={`clickable${selectedId === partner.id ? ' selected' : ''}`}
                    onClick={() => setSelectedId(partner.id)}
                    onDoubleClick={() => navigate(`/ortaklar/${partner.id}`)}
                  >
                    <td className="cell-mono">{partner.partner_no}</td>
                    <td>{partner.full_name}</td>
                    <td>{partner.phone || '—'}</td>
                    <td className="text-center">
                      <StatusBadge active={partner.is_active === 1} />
                    </td>
                    <td className={`money ${balanceClass(partner.balance ?? 0)}`}>
                      {formatMoney(partner.balance ?? 0)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </DataPanel>

      <DataPanel
        title="Ortak Kartı"
        subtitle={selectedPartner ? `${selectedPartner.partner_no} — ${selectedPartner.full_name}` : 'Seçim yapın'}
        actions={
          selectedPartner && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setEditPartner(selectedPartner)
                  setShowModal(true)
                }}
              >
                Düzenle
              </button>
              <button
                type="button"
                className="btn btn-sm btn-accent"
                onClick={() => navigate(`/ortaklar/${selectedPartner.id}`)}
              >
                Tam Ekran Detay
              </button>
            </>
          )
        }
        noPadding
        className="master-detail__detail"
      >
        {selectedId ? (
          <PartnerDetailView
            key={selectedId}
            partnerId={selectedId}
            compact
            onEdit={() => {
              if (selectedPartner) {
                setEditPartner(selectedPartner)
                setShowModal(true)
              }
            }}
            onDeactivate={() => selectedPartner && handleDeactivate(selectedPartner)}
            onRefresh={loadPartners}
          />
        ) : (
          <EmptyState
            title="Ortak seçilmedi"
            message="Sol listeden bir ortak seçin veya yeni ortak ekleyin."
          />
        )}
      </DataPanel>

      {showModal && (
        <PartnerFormModal
          partner={editPartner}
          onClose={() => setShowModal(false)}
          onSaved={loadPartners}
        />
      )}
    </div>
  )
}

function balanceClass(balance: number): string {
  if (balance > 0) return 'debit'
  if (balance < 0) return 'credit'
  return ''
}
