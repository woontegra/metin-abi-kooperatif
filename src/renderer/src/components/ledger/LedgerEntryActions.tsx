import { useEffect, useState } from 'react'
import type { LedgerCanEditResult, LedgerEntry, LedgerListItem } from '../../../../shared/types'
import { isInterestEligibleDebt, isManualLedgerEntry } from './ledgerEntryUtils'

interface LedgerEntryActionsProps {
  entry: LedgerEntry | LedgerListItem
  onEdit: (entry: LedgerEntry | LedgerListItem) => void
  onDeleted: () => void
  onCalculateInterest?: (entry: LedgerEntry | LedgerListItem) => void
}

export default function LedgerEntryActions({
  entry,
  onEdit,
  onDeleted,
  onCalculateInterest
}: LedgerEntryActionsProps): JSX.Element {
  const [permissions, setPermissions] = useState<LedgerCanEditResult | null>(null)
  const [deleting, setDeleting] = useState(false)
  const isManual = isManualLedgerEntry(entry)
  const canCalculateInterest = isInterestEligibleDebt(entry)

  useEffect(() => {
    if (!isManual) {
      setPermissions(null)
      return
    }

    window.api.ledger.canEditEntry(entry.id).then((res) => {
      if (res.success && res.data) setPermissions(res.data)
    })
  }, [entry, isManual])

  if (!isManual && !canCalculateInterest) {
    return <span className="ledger-system-tag">Sistem kaydı</span>
  }

  const handleDelete = async (): Promise<void> => {
    if (!permissions?.can_delete) {
      if (permissions?.message) alert(permissions.message)
      return
    }

    if (!confirm('Bu cari hareket silinecek. Devam etmek istiyor musunuz?')) return

    setDeleting(true)
    const res = await window.api.ledger.deleteManual(entry.id)
    setDeleting(false)

    if (res.success) {
      onDeleted()
    } else {
      alert(res.error ?? 'Kayıt silinemedi')
    }
  }

  return (
    <div className="ledger-entry-actions">
      {isManual && (
        <>
          <button
            type="button"
            className="btn btn-xs"
            disabled={!permissions?.can_edit}
            onClick={() => onEdit(entry)}
          >
            Düzenle
          </button>
          <button
            type="button"
            className="btn btn-xs btn-danger"
            disabled={deleting || !permissions?.can_delete}
            title={permissions?.can_delete ? undefined : permissions?.message ?? undefined}
            onClick={handleDelete}
          >
            {deleting ? '...' : 'Sil'}
          </button>
        </>
      )}
      {canCalculateInterest && onCalculateInterest && (
        <button
          type="button"
          className="btn btn-xs btn-accent"
          onClick={() => onCalculateInterest(entry)}
        >
          Faiz Hesapla
        </button>
      )}
    </div>
  )
}
