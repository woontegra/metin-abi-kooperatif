import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type {
  GroupedInterestDisplayRow,
  LedgerEntry,
  Partner,
  PartnerInterestEntry,
  PaymentCreateResult,
  PaymentListItem
} from '../../../../shared/types'
import PaymentReceiptPrompt from '../payments/PaymentReceiptPrompt'
import { formatDate, formatMoney, formatPeriod } from '../../utils/format'
import GroupedInterestDetailModal from '../ledger/GroupedInterestDetailModal'
import {
  attachRunningBalance,
  buildLedgerDisplayRows
} from '../ledger/ledgerDisplayUtils'
import DesktopTabs from '../ui/DesktopTabs'
import StatusBadge from '../ui/StatusBadge'
import ManualEntryModal from '../ledger/ManualEntryModal'
import ManualEntryEditModal from '../ledger/ManualEntryEditModal'
import HistoricalInterestModal from '../interest/HistoricalInterestModal'
import PastDueInterestPrompt from '../interest/PastDueInterestPrompt'
import PartnerDebtSchedulePanel from '../ledger/PartnerDebtSchedulePanel'
import LedgerTable from './LedgerTable'

type TabKey = 'general' | 'ledger' | 'payments' | 'interest' | 'notes' | 'debt-schedule'

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'general', label: 'Genel Bilgiler' },
  { key: 'ledger', label: 'Cari Hareketler' },
  { key: 'debt-schedule', label: 'Borç Cetveli' },
  { key: 'payments', label: 'Ödemeler' },
  { key: 'interest', label: 'Faizler' },
  { key: 'notes', label: 'Notlar' }
]

interface PartnerDetailViewProps {
  partnerId: number
  compact?: boolean
  onEdit?: () => void
  onDeactivate?: () => void
  onRefresh?: () => void
}

export default function PartnerDetailView({
  partnerId,
  compact = false,
  onEdit,
  onDeactivate,
  onRefresh
}: PartnerDetailViewProps): JSX.Element {
  const [partner, setPartner] = useState<Partner | null>(null)
  const [ledger, setLedger] = useState<LedgerEntry[]>([])
  const [paymentRecords, setPaymentRecords] = useState<PaymentListItem[]>([])
  const [interestRecords, setInterestRecords] = useState<PartnerInterestEntry[]>([])
  const [activeTab, setActiveTab] = useState<TabKey>('general')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [showManualModal, setShowManualModal] = useState(false)
  const [editEntry, setEditEntry] = useState<LedgerEntry | null>(null)
  const [success, setSuccess] = useState('')
  const [pastDueEntry, setPastDueEntry] = useState<LedgerEntry | null>(null)
  const [interestTarget, setInterestTarget] = useState<{
    partnerId: number
    ledgerEntryId: number
  } | null>(null)
  const [showDetailedInterest, setShowDetailedInterest] = useState(false)
  const [groupedInterestTarget, setGroupedInterestTarget] =
    useState<GroupedInterestDisplayRow | null>(null)
  const [receiptPromptId, setReceiptPromptId] = useState<number | null>(null)

  const displayRows = useMemo(() => {
    return attachRunningBalance(buildLedgerDisplayRows(ledger, { showDetailedInterest }))
  }, [ledger, showDetailedInterest])

  const load = useCallback(async () => {
    if (!partnerId || !Number.isFinite(partnerId) || partnerId <= 0) {
      setPartner(null)
      setLoadError('Geçersiz ortak kimliği.')
      setLoading(false)
      return
    }

    setLoading(true)
    setLoadError('')

    try {
      const [partnerResult, ledgerResult, paymentsResult, partnerInterestResult] =
        await Promise.all([
          window.api.partners.get(partnerId),
          window.api.ledger.listByPartner(partnerId),
          window.api.payments.listByPartner(partnerId),
          window.api.interest.listByPartner(partnerId)
        ])

      if (partnerResult.success && partnerResult.data) {
        setPartner(partnerResult.data)
      } else {
        setPartner(null)
        setLoadError(partnerResult.error ?? 'Ortak kaydı bulunamadı.')
      }

      if (ledgerResult.success && ledgerResult.data) {
        setLedger(ledgerResult.data)
      } else {
        setLedger([])
      }

      if (paymentsResult.success && paymentsResult.data) {
        setPaymentRecords(paymentsResult.data)
      } else {
        setPaymentRecords([])
      }

      if (partnerInterestResult.success && partnerInterestResult.data) {
        setInterestRecords(partnerInterestResult.data)
      } else {
        setInterestRecords([])
      }
    } catch (err) {
      console.error('Partner detail load failed:', err)
      setPartner(null)
      setLoadError('Ortak bilgileri yüklenirken hata oluştu.')
    } finally {
      setLoading(false)
    }
  }, [partnerId])

  const reload = useCallback(async (): Promise<void> => {
    await load()
    onRefresh?.()
  }, [load, onRefresh])

  useEffect(() => {
    load()
  }, [load])

  if (loading && !partner) {
    return <div className="partner-detail-loading">Ortak bilgileri yükleniyor...</div>
  }

  if (!partner) {
    return (
      <div className="alert alert-error">
        {loadError || 'Ortak kaydı bulunamadı.'}
      </div>
    )
  }

  const balance = partner.balance ?? 0

  return (
    <div className={`partner-detail${compact ? ' partner-detail--compact' : ''}`}>
      <div className="partner-detail__summary">
        <div className="partner-detail__identity">
          <div className="partner-detail__no">{partner.partner_no}</div>
          <div className="partner-detail__name">{partner.full_name}</div>
          <StatusBadge active={partner.is_active === 1} />
        </div>
        <div className="partner-detail__metrics">
          <div className="partner-metric">
            <span className="partner-metric__label">Cari Bakiye</span>
            <span className={`partner-metric__value money ${balanceClass(balance)}`}>
              {formatMoney(balance)}
            </span>
          </div>
          <div className="partner-metric">
            <span className="partner-metric__label">Telefon</span>
            <span className="partner-metric__value">{partner.phone || '—'}</span>
          </div>
          <div className="partner-metric">
            <span className="partner-metric__label">Giriş Tarihi</span>
            <span className="partner-metric__value">{formatDate(partner.join_date)}</span>
          </div>
        </div>
        <div className="partner-detail__actions">
          {onEdit && (
            <button type="button" className="btn btn-sm" onClick={onEdit}>
              Düzenle
            </button>
          )}
          {compact && (
            <Link to={`/ortaklar/${partner.id}`} className="btn btn-sm btn-accent">
              Tam Ekran
            </Link>
          )}
          <Link
            to={`/raporlar?report=partner-ledger&partnerId=${partner.id}`}
            className="btn btn-sm"
          >
            Cari Ekstre
          </Link>
          <Link
            to={`/raporlar?report=partner-debt-schedule&partnerId=${partner.id}`}
            className="btn btn-sm"
          >
            Borç Cetveli
          </Link>
          {partner.is_active === 1 && onDeactivate && (
            <button type="button" className="btn btn-sm btn-danger" onClick={onDeactivate}>
              Pasif Yap
            </button>
          )}
        </div>
      </div>

      <DesktopTabs tabs={tabs} active={activeTab} onChange={setActiveTab} />

      <div className="partner-detail__tab-content">
        {activeTab === 'general' && (
          <div className="detail-grid">
            <DetailField label="T.C. / Vergi No" value={partner.tax_id} />
            <DetailField label="E-posta" value={partner.email} />
            <DetailField label="Devreden Bakiye" value={formatMoney(partner.opening_balance)} money />
            <DetailField
              label="İl / İlçe"
              value={[partner.city, partner.district].filter(Boolean).join(' / ') || null}
            />
            <DetailField label="Adres" value={partner.address} wide />
          </div>
        )}

        {activeTab === 'ledger' && (
          <>
            {success && <div className="alert alert-success">{success}</div>}
            <div className="partner-detail__tab-actions">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setShowManualModal(true)}
              >
                + Hareket Ekle
              </button>
              <label className="settings-hint ledger-filter-toggle">
                <input
                  type="checkbox"
                  checked={showDetailedInterest}
                  onChange={(e) => setShowDetailedInterest(e.target.checked)}
                />
                Detaylı faiz kayıtlarını göster
              </label>
            </div>
            <LedgerTable
              displayRows={displayRows}
              emptyMessage="Henüz cari hareket kaydı bulunmuyor."
              showActions
              onEdit={(entry) => setEditEntry(entry)}
              onDeleted={() => {
                setSuccess('Cari hareket silindi.')
                reload()
              }}
              onCalculateInterest={(entry) =>
                setInterestTarget({ partnerId: entry.partner_id, ledgerEntryId: entry.id })
              }
              onGroupedInterestDetail={setGroupedInterestTarget}
            />
          </>
        )}

        {activeTab === 'debt-schedule' && (
          <PartnerDebtSchedulePanel key={partnerId} partnerId={partnerId} lockPartner />
        )}

        {activeTab === 'payments' && (
          <PartnerPaymentsTable payments={paymentRecords} />
        )}

        {activeTab === 'interest' && (
          <PartnerInterestTable entries={interestRecords} />
        )}

        {activeTab === 'notes' && (
          <div className="partner-notes">
            {partner.notes ? (
              <pre className="partner-notes__text">{partner.notes}</pre>
            ) : (
              <p className="partner-notes__empty">Bu ortak için not girilmemiş.</p>
            )}
          </div>
        )}
      </div>

      {showManualModal && partner && (
        <ManualEntryModal
          partners={[partner]}
          partnerId={partner.id}
          onClose={() => setShowManualModal(false)}
          onSaved={() => {
            setSuccess('Cari hareket kaydedildi.')
            reload()
          }}
          onPaymentSaved={(result) => {
            setShowManualModal(false)
            setSuccess(result.message)
            reload()
            setReceiptPromptId(result.payment_id)
          }}
          onPastDueSaved={(entry) => {
            setShowManualModal(false)
            setPastDueEntry(entry)
          }}
        />
      )}

      {receiptPromptId && (
        <PaymentReceiptPrompt
          paymentId={receiptPromptId}
          onClose={() => setReceiptPromptId(null)}
        />
      )}

      {pastDueEntry && (
        <PastDueInterestPrompt
          onLater={() => {
            setPastDueEntry(null)
            setSuccess('Geçmiş aidat borcu kaydedildi.')
            reload()
          }}
          onCalculate={() => {
            setInterestTarget({
              partnerId: pastDueEntry.partner_id,
              ledgerEntryId: pastDueEntry.id
            })
            setPastDueEntry(null)
            setSuccess('Geçmiş aidat borcu kaydedildi.')
            reload()
          }}
        />
      )}

      {interestTarget && (
        <HistoricalInterestModal
          partnerId={interestTarget.partnerId}
          ledgerEntryId={interestTarget.ledgerEntryId}
          onClose={() => setInterestTarget(null)}
          onApplied={() => {
            setSuccess('Geçmiş dönem faizleri işlendi.')
            reload()
          }}
        />
      )}

      {editEntry && partner && (
        <ManualEntryEditModal
          partners={[partner]}
          entry={editEntry}
          onClose={() => setEditEntry(null)}
          onSaved={() => {
            setSuccess('Cari hareket güncellendi.')
            reload()
          }}
        />
      )}

      {groupedInterestTarget && (
        <GroupedInterestDetailModal
          group={groupedInterestTarget}
          onClose={() => setGroupedInterestTarget(null)}
        />
      )}
    </div>
  )
}

function DetailField({
  label,
  value,
  money,
  wide
}: {
  label: string
  value: string | null | undefined
  money?: boolean
  wide?: boolean
}): JSX.Element {
  return (
    <div className={`detail-field${wide ? ' detail-field--wide' : ''}`}>
      <span className="detail-field__label">{label}</span>
      <span className={`detail-field__value${money ? ' money' : ''}`}>{value || '—'}</span>
    </div>
  )
}

function balanceClass(balance: number): string {
  if (balance > 0) return 'debit'
  if (balance < 0) return 'credit'
  return ''
}

function PartnerInterestTable({ entries }: { entries: PartnerInterestEntry[] }): JSX.Element {
  if (entries.length === 0) {
    return (
      <div className="empty-state empty-state--compact">
        <div className="empty-state__message">Henüz gecikme faizi kaydı bulunmuyor.</div>
      </div>
    )
  }

  return (
    <div className="table-wrap table-wrap--compact">
      <table className="data-table">
        <thead>
          <tr>
            <th>Tarih</th>
            <th>Faiz Dönemi</th>
            <th>Tahakkuk Dönemi</th>
            <th className="text-right">Oran</th>
            <th className="text-right">Ana Borç</th>
            <th className="text-right">Faiz</th>
            <th>Açıklama</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td>{formatDate(e.entry_date)}</td>
              <td>{formatPeriod(e.period_year, e.period_month)}</td>
              <td>{formatPeriod(e.accrual_period_year ?? null, e.accrual_period_month ?? null)}</td>
              <td className="text-right">{e.interest_rate != null ? `%${e.interest_rate}` : '—'}</td>
              <td className="money debit">
                {e.principal_amount != null ? formatMoney(e.principal_amount) : '—'}
              </td>
              <td className="money debit">{formatMoney(e.debit)}</td>
              <td className="cell-ellipsis">{e.description || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function PartnerPaymentsTable({ payments }: { payments: PaymentListItem[] }): JSX.Element {
  if (payments.length === 0) {
    return (
      <div className="empty-state empty-state--compact">
        <div className="empty-state__message">Henüz ödeme kaydı bulunmuyor.</div>
      </div>
    )
  }

  return (
    <div className="table-wrap table-wrap--compact">
      <table className="data-table">
        <thead>
          <tr>
            <th>Tarih</th>
            <th>Yöntem</th>
            <th>Makbuz No</th>
            <th>Açıklama</th>
            <th className="text-right">Tutar</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.payment_date)}</td>
              <td>{p.payment_method}</td>
              <td>{p.receipt_no || '—'}</td>
              <td className="cell-ellipsis">{p.description || '—'}</td>
              <td className="money credit">{formatMoney(p.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
