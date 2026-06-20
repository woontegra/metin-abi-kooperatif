import { useParams, Link } from 'react-router-dom'
import { useState } from 'react'
import type { Partner } from '../../../../shared/types'
import PartnerDetailView from '../../components/partners/PartnerDetailView'
import DataPanel from '../../components/ui/DataPanel'
import PartnerFormModal from './PartnerFormModal'

export default function PartnerDetailPage(): JSX.Element {
  const { id } = useParams()
  const partnerId = Number(id)
  const [showEditModal, setShowEditModal] = useState(false)
  const [editPartner, setEditPartner] = useState<Partner | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  if (!id || !Number.isFinite(partnerId) || partnerId <= 0) {
    return <div className="alert alert-error">Geçersiz ortak numarası.</div>
  }

  const openEdit = async (): Promise<void> => {
    const result = await window.api.partners.get(partnerId)
    if (result.success && result.data) {
      setEditPartner(result.data)
      setShowEditModal(true)
    }
  }

  return (
    <div className="partner-full-page">
      <div className="page-toolbar">
        <Link to="/ortaklar" className="btn btn-sm">
          ← Ortak Yönetimi
        </Link>
      </div>

      <DataPanel title="Ortak Kartı — Tam Detay" noPadding>
        <PartnerDetailView
          key={`${partnerId}-${refreshKey}`}
          partnerId={partnerId}
          onEdit={openEdit}
          onDeactivate={async () => {
            const result = await window.api.partners.get(partnerId)
            if (!result.success || !result.data) return
            if (!confirm(`${result.data.full_name} pasif yapılacak. Devam?`)) return
            const deactivate = await window.api.partners.deactivate(partnerId)
            if (deactivate.success) {
              setRefreshKey((k) => k + 1)
            } else {
              alert(deactivate.error)
            }
          }}
        />
      </DataPanel>

      {showEditModal && editPartner && (
        <PartnerFormModal
          partner={editPartner}
          onClose={() => setShowEditModal(false)}
          onSaved={() => {
            setRefreshKey((k) => k + 1)
            setShowEditModal(false)
          }}
        />
      )}
    </div>
  )
}
