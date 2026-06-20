import type { Partner, PaymentCreateResult } from '../../../../shared/types'
import ManualEntryForm from './ManualEntryForm'

interface ManualEntryModalProps {
  partners: Partner[]
  partnerId: number
  onClose: () => void
  onSaved: (message?: string) => void
  onPaymentSaved?: (result: PaymentCreateResult) => void
}

export default function ManualEntryModal({
  partners,
  partnerId,
  onClose,
  onSaved,
  onPaymentSaved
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
            onSaved={(message) => {
              onSaved(message)
              onClose()
            }}
            onPaymentSaved={(result) => {
              onPaymentSaved?.(result)
              onClose()
            }}
          />
        </div>
      </div>
    </div>
  )
}
