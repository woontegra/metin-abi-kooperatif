import { useState } from 'react'

interface PaymentReceiptPromptProps {
  paymentId: number
  onClose: () => void
}

function isCancelledMessage(message?: string): boolean {
  return message === 'Kayıt iptal edildi'
}

export default function PaymentReceiptPrompt({
  paymentId,
  onClose
}: PaymentReceiptPromptProps): JSX.Element {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const handlePrint = async (): Promise<void> => {
    setBusy(true)
    setError('')
    setMessage('')
    const res = await window.api.documents.printPaymentReceipt(paymentId)
    setBusy(false)
    if (res.success) {
      setMessage('Makbuz yazdırma penceresi açıldı.')
    } else {
      setError(res.error ?? 'Yazdırma başarısız')
    }
  }

  const handleSave = async (): Promise<void> => {
    setBusy(true)
    setError('')
    setMessage('')
    const res = await window.api.documents.savePaymentReceipt(paymentId)
    setBusy(false)
    if (res.success && res.data) {
      setMessage(`PDF kaydedildi: ${res.data.file_path}`)
    } else if (!isCancelledMessage(res.error)) {
      setError(res.error ?? 'PDF kaydedilemedi')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Ödeme Kaydedildi</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Kapat
          </button>
        </div>
        <div className="modal-body">
          <p className="settings-hint">Tahsilat makbuzunu şimdi almak ister misiniz?</p>
          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-sm" onClick={onClose} disabled={busy}>
            Kapat
          </button>
          <button type="button" className="btn btn-sm" onClick={handleSave} disabled={busy}>
            PDF Kaydet
          </button>
          <button type="button" className="btn btn-primary" onClick={handlePrint} disabled={busy}>
            {busy ? 'İşleniyor...' : 'Makbuz Yazdır'}
          </button>
        </div>
      </div>
    </div>
  )
}
