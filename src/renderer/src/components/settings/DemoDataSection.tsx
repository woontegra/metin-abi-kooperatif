import { useCallback, useEffect, useState } from 'react'
import type { DemoDataStatus } from '../../../../shared/types'
import DataPanel from '../ui/DataPanel'

export default function DemoDataSection({ onCreated }: { onCreated?: () => void }): JSX.Element {
  const [status, setStatus] = useState<DemoDataStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadStatus = useCallback(async () => {
    setLoading(true)
    const res = await window.api.demo.getStatus()
    if (res.success && res.data) setStatus(res.data)
    else setError(res.error ?? 'Demo veri durumu alınamadı')
    setLoading(false)
  }, [])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  const handleCreate = async (): Promise<void> => {
    if (status?.exists) {
      setError('Demo veri zaten oluşturulmuş. Mevcut kayıtlar korunmaktadır.')
      return
    }

    const confirmed = window.confirm(
      'Demo veri oluşturulsun mu?\n\n' +
        '• Mevcut gerçek verileriniz silinmez\n' +
        '• 10 demo ortak, 2026 tahakkuk/tahsilat örnekleri eklenir\n' +
        '• Kayıtlar [DEMO] etiketi taşır\n\n' +
        'Devam etmek istiyor musunuz?'
    )
    if (!confirmed) return

    setCreating(true)
    setError('')
    setMessage('')
    const res = await window.api.demo.create()
    if (res.success && res.data) {
      setMessage(res.data.message)
      onCreated?.()
      await loadStatus()
    } else {
      setError(res.error ?? 'Demo veri oluşturulamadı')
    }
    setCreating(false)
  }

  return (
    <DataPanel
      title="Demo Veri (Test / Sunum)"
      subtitle="Müşteri demosu için örnek ortak, tahakkuk, tahsilat ve faiz kayıtları"
    >
      {loading && <p className="settings-hint">Demo veri durumu kontrol ediliyor...</p>}
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {status && !loading && (
        <>
          <div className="detail-grid detail-grid--single">
            <div className="detail-field">
              <span className="detail-field__label">Demo Durumu</span>
              <span className="detail-field__value">
                {status.exists ? 'Oluşturulmuş' : 'Henüz oluşturulmamış'}
              </span>
            </div>
            {status.exists && (
              <>
                <div className="detail-field">
                  <span className="detail-field__label">Demo Ortak</span>
                  <span className="detail-field__value">{status.partner_count}</span>
                </div>
                <div className="detail-field">
                  <span className="detail-field__label">Tahakkuk</span>
                  <span className="detail-field__value">{status.accrual_count}</span>
                </div>
                <div className="detail-field">
                  <span className="detail-field__label">Tahsilat</span>
                  <span className="detail-field__value">{status.payment_count}</span>
                </div>
                <div className="detail-field">
                  <span className="detail-field__label">Faiz İşlemi</span>
                  <span className="detail-field__value">{status.interest_run_count}</span>
                </div>
              </>
            )}
          </div>

          <p className="settings-hint">
            Demo kayıtlar ortak notu ve açıklama alanlarında <strong>[DEMO]</strong> etiketi
            taşır. D001–D010 numaralı ortaklar demo veridir. Pasif ortaklara tahakkuk yazılmaz.
          </p>

          <div className="settings-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCreate}
              disabled={creating || status.exists}
            >
              {creating ? 'Oluşturuluyor...' : 'Demo Veri Oluştur'}
            </button>
          </div>
        </>
      )}
    </DataPanel>
  )
}
