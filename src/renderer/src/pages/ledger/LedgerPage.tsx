import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type {
  GroupedInterestDisplayRow,
  LedgerEntry,
  LedgerEntryType,
  OpenDebtSummaryRow,
  Partner,
  PaymentCreateResult
} from '../../../shared/types'
import HistoricalInterestModal from '../../components/interest/HistoricalInterestModal'
import PastDueInterestPrompt from '../../components/interest/PastDueInterestPrompt'
import GroupedInterestDetailModal from '../../components/ledger/GroupedInterestDetailModal'
import ManualEntryEditModal from '../../components/ledger/ManualEntryEditModal'
import ManualEntryForm from '../../components/ledger/ManualEntryForm'
import OpenDebtListTable from '../../components/ledger/OpenDebtListTable'
import PaymentReceiptPrompt from '../../components/payments/PaymentReceiptPrompt'
import DataPanel from '../../components/ui/DataPanel'
import TableToolbar from '../../components/ui/TableToolbar'

const FILTER_ENTRY_TYPES: LedgerEntryType[] = [
  'Geçmiş Aidat Borcu',
  'Aidat Borcu',
  'Aidat Tahakkuku',
  'Devreden Bakiye',
  'Düzeltme Borç'
]

export default function LedgerPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams()
  const [partners, setPartners] = useState<Partner[]>([])
  const [rows, setRows] = useState<OpenDebtSummaryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [success, setSuccess] = useState('')
  const [initialPartnerId, setInitialPartnerId] = useState<number | undefined>()
  const [editEntry, setEditEntry] = useState<LedgerEntry | null>(null)
  const [receiptPromptId, setReceiptPromptId] = useState<number | null>(null)
  const [pastDueEntry, setPastDueEntry] = useState<LedgerEntry | null>(null)
  const [interestTarget, setInterestTarget] = useState<{
    partnerId: number
    ledgerEntryId: number
  } | null>(null)
  const [groupedInterestTarget, setGroupedInterestTarget] =
    useState<GroupedInterestDisplayRow | null>(null)

  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [entryType, setEntryType] = useState<LedgerEntryType | ''>('')

  useEffect(() => {
    window.api.partners.list().then((res) => {
      if (res.success && res.data) setPartners(res.data)
    })
  }, [])

  useEffect(() => {
    const partnerParam = searchParams.get('partnerId')
    if (partnerParam) {
      const parsedPartnerId = Number(partnerParam)
      if (parsedPartnerId > 0) setInitialPartnerId(parsedPartnerId)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const loadRows = useCallback(async () => {
    setLoading(true)
    const res = await window.api.payments.listOpenDebts({
      partner_id: initialPartnerId,
      search: search.trim() || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      entry_type: entryType || undefined,
      include_closed: true
    })
    setLoading(false)
    if (res.success && res.data) setRows(res.data)
    else setRows([])
  }, [initialPartnerId, search, dateFrom, dateTo, entryType])

  useEffect(() => {
    loadRows()
  }, [loadRows])

  const refresh = (): void => {
    loadRows()
    window.api.dashboard.stats()
  }

  const handleSaved = (): void => {
    setSuccess('İşlem başarıyla tamamlandı.')
    refresh()
  }

  const handlePaymentSaved = (result: PaymentCreateResult): void => {
    setSuccess(result.message)
    refresh()
    setReceiptPromptId(result.payment_id)
  }

  const handleInterestApplied = (): void => {
    setSuccess('Geçmiş dönem faizleri işlendi.')
    refresh()
  }

  const handleDeleted = (): void => {
    setSuccess('Kayıt silindi.')
    refresh()
  }

  const openEdit = async (row: OpenDebtSummaryRow): Promise<void> => {
    const res = await window.api.ledger.listByPartner(row.partner_id)
    if (res.success && res.data) {
      const entry = res.data.find((e) => e.id === row.debt_ledger_entry_id)
      if (entry) {
        setEditEntry(entry)
        return
      }
    }
    alert('Kayıt yüklenemedi')
  }

  const openDetail = (row: OpenDebtSummaryRow): void => {
    setGroupedInterestTarget({
      kind: 'grouped-interest',
      id: `debt-detail-${row.debt_ledger_entry_id}`,
      partner_id: row.partner_id,
      partner_no: row.partner_no,
      full_name: row.full_name,
      related_ledger_entry_id: row.debt_ledger_entry_id,
      entry_date: row.entry_date,
      period_start_year: row.period_year ?? 0,
      period_start_month: row.period_month ?? 0,
      period_end_year: row.period_year ?? 0,
      period_end_month: row.period_month ?? 0,
      description: row.description ?? '',
      debit: row.interest_amount,
      credit: 0,
      entry_count: 0,
      display_type: 'İşlemiş Faiz'
    })
  }

  const deleteRow = async (row: OpenDebtSummaryRow): Promise<void> => {
    if (!confirm('Bu borç kaydını silmek istediğinize emin misiniz?')) return
    const res = await window.api.ledger.deleteManual(row.debt_ledger_entry_id)
    if (res.success) handleDeleted()
    else alert(res.error ?? 'Silinemedi')
  }

  return (
    <div className="ledger-page">
      {success && (
        <div className="alert alert-success" onAnimationEnd={() => setSuccess('')}>
          {success}
        </div>
      )}

      <DataPanel title="Cari Hareket Ekle" subtitle="Borç girişi veya ödeme alma">
        <ManualEntryForm
          partners={partners.filter((p) => p.is_active === 1)}
          initialPartnerId={initialPartnerId}
          onSaved={handleSaved}
          onPaymentSaved={handlePaymentSaved}
          onPastDueSaved={(entry) => setPastDueEntry(entry)}
        />
      </DataPanel>

      <DataPanel title="Cari Hareketler" subtitle="Ana borç özeti — faiz ve masraflar birleşik" noPadding>
        <TableToolbar meta={`${rows.length} satır`}>
          <input
            className="field-input field-input--search"
            placeholder="Ortak no, ad, açıklama..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <input
            type="date"
            className="field-input"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Başlangıç tarihi"
          />
          <input
            type="date"
            className="field-input"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Bitiş tarihi"
          />
          <select
            className="field-select"
            value={entryType}
            onChange={(e) => setEntryType(e.target.value as LedgerEntryType | '')}
          >
            <option value="">Tüm İşlem Türleri</option>
            {FILTER_ENTRY_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === 'Düzeltme Borç' ? 'Düzeltme' : type}
              </option>
            ))}
          </select>
        </TableToolbar>

        <OpenDebtListTable
          rows={rows}
          loading={loading}
          showPartner
          emptyMessage="Filtrelere uygun borç kaydı bulunamadı."
          onDetail={openDetail}
          onEdit={openEdit}
          onDelete={deleteRow}
        />
      </DataPanel>

      {editEntry && (
        <ManualEntryEditModal
          partners={partners.filter((p) => p.id === editEntry.partner_id)}
          entry={editEntry}
          onClose={() => setEditEntry(null)}
          onSaved={handleSaved}
        />
      )}

      {pastDueEntry && (
        <PastDueInterestPrompt
          onLater={() => {
            setPastDueEntry(null)
            handleSaved()
          }}
          onCalculate={() => {
            setInterestTarget({
              partnerId: pastDueEntry.partner_id,
              ledgerEntryId: pastDueEntry.id
            })
            setPastDueEntry(null)
            handleSaved()
          }}
        />
      )}

      {interestTarget && (
        <HistoricalInterestModal
          partnerId={interestTarget.partnerId}
          ledgerEntryId={interestTarget.ledgerEntryId}
          onClose={() => setInterestTarget(null)}
          onApplied={handleInterestApplied}
        />
      )}

      {groupedInterestTarget && (
        <GroupedInterestDetailModal
          group={groupedInterestTarget}
          onClose={() => setGroupedInterestTarget(null)}
        />
      )}

      {receiptPromptId && (
        <PaymentReceiptPrompt
          paymentId={receiptPromptId}
          onClose={() => setReceiptPromptId(null)}
        />
      )}
    </div>
  )
}
