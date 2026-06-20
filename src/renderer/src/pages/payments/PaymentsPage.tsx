import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type {
  DebtAllocationPreviewRow,
  Partner,
  PartnerPaymentBalance,
  PaymentCreateResult,
  PaymentDetail,
  PaymentListItem,
  PaymentMethod
} from '../../../shared/types'
import PaymentAllocationPreview from '../../components/payments/PaymentAllocationPreview'
import PaymentDetailModal from '../../components/payments/PaymentDetailModal'
import PaymentReceiptPrompt from '../../components/payments/PaymentReceiptPrompt'
import DataPanel from '../../components/ui/DataPanel'
import EmptyState from '../../components/ui/EmptyState'
import StatPanel from '../../components/ui/StatPanel'
import TableToolbar from '../../components/ui/TableToolbar'
import { formatDate, formatMoney, formatPeriod, todayISO } from '../../utils/format'

const PAYMENT_METHODS: PaymentMethod[] = ['Nakit', 'Banka', 'POS', 'Diğer']

export default function PaymentsPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams()
  const [partners, setPartners] = useState<Partner[]>([])
  const [partnerId, setPartnerId] = useState<number | ''>('')
  const [paymentDate, setPaymentDate] = useState(todayISO())
  const [amount, setAmount] = useState<number | ''>('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Nakit')
  const [receiptNo, setReceiptNo] = useState('')
  const [description, setDescription] = useState('')

  const [balance, setBalance] = useState<PartnerPaymentBalance | null>(null)
  const [allocationPreview, setAllocationPreview] = useState<DebtAllocationPreviewRow[]>([])
  const [history, setHistory] = useState<PaymentListItem[]>([])

  const [listDateFrom, setListDateFrom] = useState('')
  const [listDateTo, setListDateTo] = useState('')
  const [listSearch, setListSearch] = useState('')
  const [listMethod, setListMethod] = useState<PaymentMethod | ''>('')
  const [listReceipt, setListReceipt] = useState('')

  const [loadingPreview, setLoadingPreview] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<PaymentCreateResult | null>(null)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<PaymentDetail | null>(null)
  const [receiptPromptId, setReceiptPromptId] = useState<number | null>(null)

  useEffect(() => {
    window.api.partners.list({ is_active: 1 }).then((res) => {
      if (res.success && res.data) setPartners(res.data)
    })
  }, [])

  useEffect(() => {
    const partnerParam = searchParams.get('partnerId')
    if (partnerParam) {
      setPartnerId(Number(partnerParam))
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const loadPartnerData = useCallback(async () => {
    if (!partnerId) {
      setBalance(null)
      setAllocationPreview([])
      return
    }

    const balanceRes = await window.api.payments.getPartnerBalance(Number(partnerId))
    if (balanceRes.success && balanceRes.data) setBalance(balanceRes.data)

    const numericAmount = typeof amount === 'number' ? amount : 0
    if (numericAmount > 0) {
      setLoadingPreview(true)
      const previewRes = await window.api.payments.previewAllocation(
        Number(partnerId),
        numericAmount
      )
      setLoadingPreview(false)
      if (previewRes.success && previewRes.data) setAllocationPreview(previewRes.data)
    } else {
      setAllocationPreview([])
    }
  }, [partnerId, amount])

  const loadHistory = useCallback(async () => {
    const filters: {
      date_from?: string
      date_to?: string
      search?: string
      payment_method?: PaymentMethod
      receipt_no?: string
    } = {}
    if (listDateFrom) filters.date_from = listDateFrom
    if (listDateTo) filters.date_to = listDateTo
    if (listSearch.trim()) filters.search = listSearch.trim()
    if (listMethod) filters.payment_method = listMethod
    if (listReceipt.trim()) filters.receipt_no = listReceipt.trim()

    const res = await window.api.payments.list(filters)
    if (res.success && res.data) setHistory(res.data)
  }, [listDateFrom, listDateTo, listSearch, listMethod, listReceipt])

  useEffect(() => {
    loadPartnerData()
  }, [loadPartnerData])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const handleSave = async (): Promise<void> => {
    if (!partnerId) {
      setError('Lütfen ortak seçin.')
      return
    }
    const numericAmount = typeof amount === 'number' ? amount : 0
    if (numericAmount <= 0) {
      setError('Geçerli bir ödeme tutarı girin.')
      return
    }

    const partner = partners.find((p) => p.id === Number(partnerId))
    const confirmMsg = [
      `${partner?.full_name ?? 'Ortak'} için ${formatMoney(numericAmount)} tahsilat kaydedilecek.`,
      `Yöntem: ${paymentMethod}`,
      '',
      'Onaylıyor musunuz?'
    ].join('\n')

    if (!confirm(confirmMsg)) return

    setSubmitting(true)
    setError('')
    setResult(null)

    const res = await window.api.payments.create({
      partner_id: Number(partnerId),
      payment_date: paymentDate,
      amount: numericAmount,
      payment_method: paymentMethod,
      receipt_no: receiptNo.trim() || null,
      description: description.trim() || null
    })

    setSubmitting(false)

    if (res.success && res.data) {
      setResult(res.data)
      setReceiptPromptId(res.data.payment_id)
      setAmount('')
      setReceiptNo('')
      setDescription('')
      loadPartnerData()
      loadHistory()
    } else {
      setError(res.error ?? 'Ödeme kaydedilemedi')
    }
  }

  const openDetail = async (paymentId: number): Promise<void> => {
    const res = await window.api.payments.getDetail(paymentId)
    if (res.success && res.data) setDetail(res.data)
    else alert(res.error ?? 'Detay yüklenemedi')
  }

  const selectedPartner = partners.find((p) => p.id === Number(partnerId))

  return (
    <div className="payments-page">
      {error && <div className="alert alert-error">{error}</div>}
      {result && <div className="alert alert-success">{result.message}</div>}

      <div className="payments-page__top">
        <DataPanel title="Ödeme Al" subtitle="Tahsilat kaydı oluştur">
          <div className="form-grid">
            <div className="form-group full-width">
              <label>Ortak *</label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">Ortak seçin...</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.partner_no} — {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Ödeme Tarihi</label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Ödeme Tutarı *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) =>
                  setAmount(e.target.value === '' ? '' : Number(e.target.value))
                }
                placeholder="0,00"
              />
            </div>
            <div className="form-group">
              <label>Ödeme Yöntemi</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Makbuz No</label>
              <input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Açıklama</label>
              <input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          <div className="accruals-form__actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSave}
              disabled={submitting || !partnerId}
            >
              {submitting ? 'Kaydediliyor...' : 'Ödeme Kaydet'}
            </button>
          </div>
        </DataPanel>

        <DataPanel
          title="Seçili Ortak Borç Özeti"
          subtitle={selectedPartner ? selectedPartner.full_name : 'Ortak seçilmedi'}
        >
          {!partnerId || !balance ? (
            <EmptyState message="Borç özeti için ortak seçin." compact />
          ) : (
            <div className="stat-stack">
              <StatPanel label="Toplam Borç" value={formatMoney(balance.total_debt)} variant="debit" />
              <StatPanel
                label="Toplam Ödeme"
                value={formatMoney(balance.total_payments)}
                variant="credit"
              />
              <StatPanel
                label="Güncel Bakiye"
                value={formatMoney(balance.current_balance)}
                variant={balance.current_balance > 0 ? 'debit' : 'credit'}
              />
              <StatPanel
                label="Vadesi Geçmiş"
                value={formatMoney(balance.overdue_amount)}
                variant="debit"
                hint="Son ödeme tarihi geçmiş borç"
              />
              <StatPanel
                label="Ödenmemiş Tahakkuk"
                value={balance.unpaid_accrual_count}
                hint="Kapanmamış aidat borcu"
              />
            </div>
          )}
        </DataPanel>
      </div>

      <DataPanel
        title="Kapatılacak Borçlar Ön İzleme"
        subtitle={
          partnerId
            ? typeof amount === 'number' && amount > 0
              ? `${formatMoney(amount)} dağıtım simülasyonu`
              : 'Ödeme tutarı girildiğinde dağılım gösterilir'
            : 'Ortak seçin'
        }
        noPadding
      >
        {!partnerId ? (
          <EmptyState message="Ön izleme için ortak seçin." compact />
        ) : (
          <PaymentAllocationPreview
            rows={allocationPreview}
            loading={loadingPreview}
            emptyMessage={
              typeof amount === 'number' && amount > 0
                ? 'Kapatılacak açık borç satırı bulunmuyor.'
                : 'Ödeme tutarı girildiğinde dağılım gösterilir.'
            }
          />
        )}
      </DataPanel>

      <DataPanel title="Geçmiş Ödemeler" subtitle="Tahsilat kayıtları" noPadding>
        <TableToolbar meta={`${history.length} kayıt`}>
          <input
            type="date"
            className="field-input"
            value={listDateFrom}
            onChange={(e) => setListDateFrom(e.target.value)}
            title="Başlangıç tarihi"
          />
          <input
            type="date"
            className="field-input"
            value={listDateTo}
            onChange={(e) => setListDateTo(e.target.value)}
            title="Bitiş tarihi"
          />
          <input
            className="field-input field-input--search"
            placeholder="Ortak no veya ad..."
            value={listSearch}
            onChange={(e) => setListSearch(e.target.value)}
          />
          <select
            className="field-select"
            value={listMethod}
            onChange={(e) => setListMethod(e.target.value as PaymentMethod | '')}
          >
            <option value="">Tüm Yöntemler</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <input
            className="field-input"
            placeholder="Makbuz no..."
            value={listReceipt}
            onChange={(e) => setListReceipt(e.target.value)}
          />
        </TableToolbar>

        {history.length === 0 ? (
          <EmptyState message="Filtrelere uygun ödeme kaydı bulunamadı." compact />
        ) : (
          <div className="table-wrap table-wrap--compact">
            <table className="data-table data-table--selectable">
              <thead>
                <tr>
                  <th>Ödeme Tarihi</th>
                  <th>Ortak No</th>
                  <th>Ad Soyad / Ünvan</th>
                  <th>Yöntem</th>
                  <th>Makbuz No</th>
                  <th>Açıklama</th>
                  <th className="text-right">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id} className="clickable" onClick={() => openDetail(row.id)}>
                    <td>{formatDate(row.payment_date)}</td>
                    <td className="cell-mono">{row.partner_no}</td>
                    <td>{row.full_name}</td>
                    <td>{row.payment_method}</td>
                    <td>{row.receipt_no || '—'}</td>
                    <td className="cell-ellipsis">{row.description || '—'}</td>
                    <td className="money credit">{formatMoney(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DataPanel>

      {detail && <PaymentDetailModal detail={detail} onClose={() => setDetail(null)} />}
      {receiptPromptId && (
        <PaymentReceiptPrompt
          paymentId={receiptPromptId}
          onClose={() => setReceiptPromptId(null)}
        />
      )}
    </div>
  )
}
