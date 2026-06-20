import type { LedgerEntry, Partner } from '../../../../shared/types'
import ManualEntryForm from './ManualEntryForm'

interface ManualEntryEditModalProps {
  partners: Partner[]
  entry: LedgerEntry
  onClose: () => void
  onSaved: () => void
}

export default function ManualEntryEditModal({
  partners,
  entry,
  onClose,
  onSaved
}: ManualEntryEditModalProps): JSX.Element {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Cari Hareket Düzenle</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">
          <ManualEntryForm
            partners={partners}
            initialPartnerId={entry.partner_id}
            lockPartner
            editEntry={entry}
            showCancel
            onCancel={onClose}
            onSaved={() => {
              onSaved()
              onClose()
            }}
          />
        </div>
      </div>
    </div>
  )
}
