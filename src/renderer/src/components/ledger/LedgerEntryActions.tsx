import { useEffect, useState } from 'react'
import type { LedgerCanEditResult, LedgerEntry, LedgerListItem } from '../../../../shared/types'
import { isDeletableManualDebt, isManualLedgerEntry } from './ledgerEntryUtils'

interface LedgerEntryActionsProps {
  entry: LedgerEntry | LedgerListItem
  onEdit: (entry: LedgerEntry | LedgerListItem) => void
  onDeleted: (message?: string) => void
}

export default function LedgerEntryActions({
  entry,
  onEdit,
  onDeleted
}: LedgerEntryActionsProps): JSX.Element {
  const [permissions, setPermissions] = useState<LedgerCanEditResult | null>(null)
  const [deleting, setDeleting] = useState(false)
  const isManual = isManualLedgerEntry(entry)
  const isDeletableDebt = isDeletableManualDebt(entry)

  useEffect(() => {
    if (!isManual) {
      setPermissions(null)
      return
    }

    window.api.ledger.canEditEntry(entry.id).then((res) => {
      if (res.success && res.data) setPermissions(res.data)
    })
  }, [entry, isManual])

  if (!isManual) {
    return <span className="ledger-system-tag">Sistem kaydı</span>
  }

  const handleDelete = async (): Promise<void> => {
    if (!permissions?.can_delete) {
      if (permissions?.message) alert(permissions.message)
      return
    }

    if (
      !confirm(
        'Bu borç kaydı ve bu borca bağlı işlemiş faiz kayıtları silinecek. Devam etmek istiyor musunuz?'
      )
    ) {
      return
    }

    setDeleting(true)
    const res = await window.api.ledger.deleteManual(entry.id)
    setDeleting(false)

    if (res.success) {
      onDeleted(res.data?.message)
    } else {
      alert(res.error ?? 'Kayıt silinemedi')
    }
  }

  return (
    <div className="ledger-entry-actions">
      <button
        type="button"
        className="btn btn-xs"
        disabled={!permissions?.can_edit}
        onClick={() => onEdit(entry)}
      >
        Düzenle
      </button>
      {isDeletableDebt && (
        <button
          type="button"
          className="btn btn-xs btn-danger"
          disabled={deleting || !permissions?.can_delete}
          title={permissions?.can_delete ? undefined : permissions?.message ?? undefined}
          onClick={handleDelete}
        >
          {deleting ? '...' : 'Sil'}
        </button>
      )}
    </div>
  )
}
