import type { LedgerEntry, Partner, PaymentCreateResult } from '../../../../shared/types'
import ManualEntryForm from './ManualEntryForm'

interface ManualEntryModalProps {
  partners: Partner[]
  partnerId: number
  onClose: () => void
  onSaved: () => void
  onPaymentSaved?: (result: PaymentCreateResult) => void
  onPastDueSaved?: (entry: LedgerEntry) => void
}

export default function ManualEntryModal({
  partners,
  partnerId,
  onClose,
  onSaved,
  onPaymentSaved,
  onPastDueSaved
}: ManualEntryModalProps): JSX.Element {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Cari Hareket Ekle</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">
          <ManualEntryForm
            partners={partners}
            initialPartnerId={partnerId}
            lockPartner
            showCancel
            onCancel={onClose}
            onSaved={() => {
              onSaved()
              onClose()
            }}
            onPaymentSaved={(result) => {
              onPaymentSaved?.(result)
              onClose()
            }}
            onPastDueSaved={(entry) => {
              onPastDueSaved?.(entry)
            }}
          />
        </div>
      </div>
    </div>
  )
}
