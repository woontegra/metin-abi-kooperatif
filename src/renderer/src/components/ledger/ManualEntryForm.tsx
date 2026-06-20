import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  DebtAllocationPreviewRow,
  LedgerEntry,
  ManualFormEntryType,
  ManualLedgerEntryPayload,
  ManualLedgerEntryType,
  Partner,
  PaymentCreateResult,
  PaymentMethod
} from '../../../../shared/types'
import PaymentAllocationPreview from '../payments/PaymentAllocationPreview'
import { MONTH_NAMES, computeDueDate, formatPeriod, todayISO } from '../../utils/format'
import { entryToPayload } from './ledgerEntryUtils'

const FORM_TYPES: ManualFormEntryType[] = [
  'Geçmiş Aidat Borcu',
  'Aidat Borcu',
  'İhtar Ücreti',
  'Masraf',
  'Ödeme Al',
  'Devreden Bakiye',
  'Düzeltme'
]

const PAYMENT_METHODS: PaymentMethod[] = ['Nakit', 'Banka', 'POS', 'Diğer']

const AIDAT_DEBT_TYPES: ManualFormEntryType[] = ['Geçmiş Aidat Borcu', 'Aidat Borcu']
const EXPENSE_TYPES: ManualFormEntryType[] = ['İhtar Ücreti', 'Masraf']

function buildPastDueDescription(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1] ?? month} ${year} aidat borcu`
}

function mapFormTypeToLedgerType(
  formType: ManualFormEntryType,
  debit: number,
  credit: number
): ManualLedgerEntryType {
  if (formType === 'Düzeltme') {
    return debit > 0 ? 'Düzeltme Borç' : 'Düzeltme Alacak'
  }
  return formType as ManualLedgerEntryType
}

function ledgerTypeToFormType(entryType: string): ManualFormEntryType {
  if (entryType === 'Düzeltme Borç' || entryType === 'Düzeltme Alacak') return 'Düzeltme'
  if (FORM_TYPES.includes(entryType as ManualFormEntryType)) {
    return entryType as ManualFormEntryType
  }
  return 'Düzeltme'
}

interface PrincipalDebtOption {
  id: number
  entry_type: string
  period_year: number | null
  period_month: number | null
  description: string | null
  debit: number
}

interface ManualEntryFormProps {
  partners: Partner[]
  initialPartnerId?: number
  lockPartner?: boolean
  editEntry?: LedgerEntry | null
  onSaved?: (message?: string, partnerId?: number) => void
  onPaymentSaved?: (result: PaymentCreateResult) => void
  onCancel?: () => void
  showCancel?: boolean
}

export default function ManualEntryForm({
  partners,
  initialPartnerId,
  lockPartner = false,
  editEntry = null,
  onSaved,
  onPaymentSaved,
  onCancel,
  showCancel = false
}: ManualEntryFormProps): JSX.Element {
  const now = new Date()
  const isEdit = !!editEntry

  const [partnerId, setPartnerId] = useState<number | ''>(
    editEntry?.partner_id ?? initialPartnerId ?? ''
  )
  const [entryDate, setEntryDate] = useState(editEntry?.entry_date ?? todayISO())
  const [periodMonth, setPeriodMonth] = useState<number | ''>(
    editEntry?.period_month ?? now.getMonth() + 1
  )
  const [periodYear, setPeriodYear] = useState<number | ''>(
    editEntry?.period_year ?? now.getFullYear()
  )
  const [dueDate, setDueDate] = useState(editEntry?.due_date ?? '')
  const [entryType, setEntryType] = useState<ManualFormEntryType>(
    editEntry ? ledgerTypeToFormType(editEntry.entry_type) : 'Geçmiş Aidat Borcu'
  )
  const [debit, setDebit] = useState<number | ''>(
    editEntry && editEntry.debit > 0 ? editEntry.debit : ''
  )
  const [credit, setCredit] = useState<number | ''>(
    editEntry && editEntry.credit > 0 ? editEntry.credit : ''
  )
  const [description, setDescription] = useState(editEntry?.description ?? '')
  const [relatedDebtId, setRelatedDebtId] = useState<number | ''>(
    editEntry?.related_ledger_entry_id ?? ''
  )
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Nakit')
  const [receiptNo, setReceiptNo] = useState('')
  const [principalDebts, setPrincipalDebts] = useState<PrincipalDebtOption[]>([])
  const [allocationPreview, setAllocationPreview] = useState<DebtAllocationPreviewRow[]>([])
  const [loadingPreview, setLoadingPreview] = useState(false)

  const descriptionEditedRef = useRef(Boolean(isEdit && editEntry?.description?.trim()))
  const dueDateEditedRef = useRef(Boolean(isEdit && editEntry?.due_date))
  const prevEntryTypeRef = useRef(entryType)

  const [lastPaymentDay, setLastPaymentDay] = useState(15)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const isPaymentMode = entryType === 'Ödeme Al' && !isEdit
  const isAidatDebtType = AIDAT_DEBT_TYPES.includes(entryType)
  const isExpenseType = EXPENSE_TYPES.includes(entryType)
  const isCorrection = entryType === 'Düzeltme'
  const isOpeningBalance = entryType === 'Devreden Bakiye'
  const showBothAmounts = isCorrection || isOpeningBalance

  useEffect(() => {
    if (initialPartnerId && !isEdit) setPartnerId(initialPartnerId)
  }, [initialPartnerId, isEdit])

  useEffect(() => {
    window.api.settings.get().then((res) => {
      if (res.success && res.data?.last_payment_day) {
        const day = Number(res.data.last_payment_day)
        if (day >= 1 && day <= 28) setLastPaymentDay(day)
      }
    })
  }, [])

  useEffect(() => {
    if (editEntry) {
      const payload = entryToPayload(editEntry)
      setPartnerId(payload.partner_id)
      setEntryDate(payload.entry_date)
      setPeriodMonth(payload.period_month ?? '')
      setPeriodYear(payload.period_year ?? '')
      setDueDate(payload.due_date ?? '')
      setEntryType(ledgerTypeToFormType(payload.entry_type))
      setDebit(payload.debit > 0 ? payload.debit : '')
      setCredit(payload.credit > 0 ? payload.credit : '')
      setDescription(payload.description)
      setRelatedDebtId(editEntry.related_ledger_entry_id ?? '')
      descriptionEditedRef.current = Boolean(payload.description.trim())
      dueDateEditedRef.current = Boolean(payload.due_date)
    }
  }, [editEntry])

  const loadPrincipalDebts = useCallback(async (pid: number) => {
    const res = await window.api.ledger.listOpenPrincipalDebts(pid)
    if (res.success && res.data) setPrincipalDebts(res.data)
    else setPrincipalDebts([])
  }, [])

  useEffect(() => {
    if (isExpenseType && partnerId) {
      loadPrincipalDebts(Number(partnerId))
    }
  }, [isExpenseType, partnerId, loadPrincipalDebts])

  useEffect(() => {
    if (isAidatDebtType) setCredit('')
    if (isPaymentMode) setDebit('')
  }, [isAidatDebtType, isPaymentMode])

  useEffect(() => {
    if (!isAidatDebtType || periodMonth === '' || periodYear === '') return
    if (descriptionEditedRef.current) return
    setDescription(buildPastDueDescription(Number(periodMonth), Number(periodYear)))
  }, [isAidatDebtType, periodMonth, periodYear])

  useEffect(() => {
    if (
      (entryType === 'Geçmiş Aidat Borcu' || entryType === 'Aidat Borcu') &&
      prevEntryTypeRef.current !== entryType
    ) {
      descriptionEditedRef.current = false
      dueDateEditedRef.current = false
    }
    prevEntryTypeRef.current = entryType
  }, [entryType])

  useEffect(() => {
    if (!isAidatDebtType || periodMonth === '' || periodYear === '') return
    if (dueDateEditedRef.current) return
    setDueDate(computeDueDate(Number(periodYear), Number(periodMonth), lastPaymentDay))
  }, [isAidatDebtType, periodMonth, periodYear, lastPaymentDay])

  useEffect(() => {
    if (!isPaymentMode || !partnerId) {
      setAllocationPreview([])
      return
    }
    const amount = typeof credit === 'number' ? credit : 0
    if (amount <= 0) {
      setAllocationPreview([])
      return
    }

    setLoadingPreview(true)
    window.api.payments.previewAllocation(Number(partnerId), amount).then((res) => {
      setLoadingPreview(false)
      if (res.success && res.data) setAllocationPreview(res.data)
      else setAllocationPreview([])
    })
  }, [isPaymentMode, partnerId, credit])

  const handleDescriptionChange = (value: string): void => {
    descriptionEditedRef.current = true
    setDescription(value)
  }

  const handleDueDateChange = (value: string): void => {
    dueDateEditedRef.current = true
    setDueDate(value)
  }

  const handleDebitChange = (value: number | ''): void => {
    setDebit(value)
    if (value !== '' && Number(value) > 0) setCredit('')
  }

  const handleCreditChange = (value: number | ''): void => {
    if (isAidatDebtType) return
    setCredit(value)
    if (value !== '' && Number(value) > 0) setDebit('')
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()

    if (!partnerId) {
      setError('Ortak seçimi zorunludur')
      return
    }

    if (isPaymentMode) {
      const amount = typeof credit === 'number' ? credit : 0
      if (amount <= 0) {
        setError('Geçerli bir ödeme tutarı girin')
        return
      }

      setSubmitting(true)
      setError('')
      setMessage('')

      const res = await window.api.payments.create({
        partner_id: Number(partnerId),
        payment_date: entryDate,
        amount,
        payment_method: paymentMethod,
        receipt_no: receiptNo.trim() || null,
        description: description.trim() || null
      })

      setSubmitting(false)

      if (res.success && res.data) {
        if (!onPaymentSaved) {
          setMessage(res.data.message)
        }
        setCredit('')
        setReceiptNo('')
        setDescription('')
        setAllocationPreview([])
        onPaymentSaved?.(res.data)
      } else {
        setError(res.error ?? 'Ödeme kaydedilemedi')
      }
      return
    }

    if (isAidatDebtType) {
      if (periodMonth === '') {
        setError('Aidat borcu için dönem ayı zorunludur')
        return
      }
      if (periodYear === '') {
        setError('Aidat borcu için dönem yılı zorunludur')
        return
      }
      if (debit === '' || Number(debit) <= 0) {
        setError('Aidat borcu için borç tutarı zorunludur')
        return
      }
      if (!dueDate.trim()) {
        setError('Aidat borcu için son ödeme tarihi zorunludur')
        return
      }
    }

    if (isExpenseType) {
      if (debit === '' || Number(debit) <= 0) {
        setError(`${entryType} için borç tutarı zorunludur`)
        return
      }
    }

    if (showBothAmounts) {
      const d = debit === '' ? 0 : Number(debit)
      const c = credit === '' ? 0 : Number(credit)
      if (d <= 0 && c <= 0) {
        setError('Borç veya alacak tutarından biri girilmelidir')
        return
      }
      if (d > 0 && c > 0) {
        setError('Borç ve alacak tutarı aynı anda girilemez')
        return
      }
    }

    if (isExpenseType && !relatedDebtId) {
      setError('İlgili borç seçilmelidir')
      return
    }

    setSubmitting(true)
    setError('')
    setMessage('')

    const ledgerType = isEdit
      ? (editEntry!.entry_type as ManualLedgerEntryType)
      : mapFormTypeToLedgerType(
          entryType,
          debit === '' ? 0 : Number(debit),
          credit === '' ? 0 : Number(credit)
        )

    const payload: ManualLedgerEntryPayload = {
      partner_id: Number(partnerId),
      entry_date: entryDate,
      period_year: isAidatDebtType ? (periodYear === '' ? null : Number(periodYear)) : null,
      period_month: isAidatDebtType ? (periodMonth === '' ? null : Number(periodMonth)) : null,
      due_date: isAidatDebtType ? dueDate || null : null,
      entry_type: ledgerType,
      debit: debit === '' ? 0 : Number(debit),
      credit: credit === '' ? 0 : Number(credit),
      description: description.trim() || null,
      related_ledger_entry_id: isExpenseType ? Number(relatedDebtId) : null
    }

    const res = isEdit
      ? await window.api.ledger.updateManual(editEntry!.id, payload)
      : await window.api.ledger.createManual(payload)

    setSubmitting(false)

    if (res.success && res.data) {
      const successMessage = isEdit
        ? 'Cari hareket güncellendi.'
        : res.data.message || 'Hareket kaydedildi.'
      if (!onSaved) {
        setMessage(successMessage)
      } else {
        setMessage('')
      }
      if (!isEdit) {
        setDebit('')
        setCredit('')
        setDescription('')
        setRelatedDebtId('')
        if (!isAidatDebtType) setDueDate('')
      }
      onSaved?.(successMessage, Number(partnerId) || undefined)
    } else {
      setError(res.error ?? (isEdit ? 'Kayıt güncellenemedi' : 'Kayıt oluşturulamadı'))
    }
  }

  const showPeriodFields = isAidatDebtType
  const showDueDate = isAidatDebtType
  const showDebitField = !isPaymentMode
  const showCreditField = isPaymentMode || showBothAmounts
  const creditLabel = isPaymentMode ? 'Ödeme Tutarı *' : 'Alacak Tutarı'

  return (
    <form className="ledger-form" onSubmit={handleSubmit}>
      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      <div className="form-grid form-grid--3">
        <div className="form-group">
          <label>Ortak *</label>
          <select
            value={partnerId}
            disabled={lockPartner || isEdit}
            onChange={(e) => setPartnerId(Number(e.target.value) || '')}
          >
            <option value="">Seçin...</option>
            {partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.partner_no} — {p.full_name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-group">
          <label>{isPaymentMode ? 'Ödeme Tarihi *' : 'İşlem Tarihi *'}</label>
          <input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
        </div>

        <div className="form-group">
          <label>İşlem Türü *</label>
          {isEdit ? (
            <input value={editEntry!.entry_type} disabled />
          ) : (
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as ManualFormEntryType)}
            >
              {FORM_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          )}
        </div>

        {showPeriodFields && (
          <>
            <div className="form-group">
              <label>Dönem Ayı{isAidatDebtType ? ' *' : ''}</label>
              <select
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">—</option>
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label>Dönem Yılı{isAidatDebtType ? ' *' : ''}</label>
              <input
                type="number"
                min={2000}
                max={2100}
                value={periodYear}
                onChange={(e) => setPeriodYear(e.target.value ? Number(e.target.value) : '')}
              />
            </div>
          </>
        )}

        {showDueDate && (
          <div className="form-group">
            <label>Son Ödeme Tarihi *</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => handleDueDateChange(e.target.value)}
            />
          </div>
        )}

        {isExpenseType && (
          <div className="form-group form-group--span-2">
            <label>İlgili Borç *</label>
            <select
              value={relatedDebtId}
              onChange={(e) => setRelatedDebtId(Number(e.target.value) || '')}
            >
              <option value="">Seçin...</option>
              {principalDebts.map((debt) => (
                <option key={debt.id} value={debt.id}>
                  {formatPeriod(debt.period_year, debt.period_month)} — {debt.entry_type} —{' '}
                  {debt.description || 'Borç'}
                </option>
              ))}
            </select>
          </div>
        )}

        {isPaymentMode && (
          <>
            <div className="form-group">
              <label>Ödeme Yöntemi *</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Makbuz No</label>
              <input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} />
            </div>
          </>
        )}

        {showDebitField && (
          <div className="form-group">
            <label>
              Borç Tutarı
              {isAidatDebtType || isExpenseType ? ' *' : showBothAmounts ? '' : ''}
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={debit}
              onChange={(e) =>
                handleDebitChange(e.target.value === '' ? '' : Number(e.target.value))
              }
              className="money-input"
            />
          </div>
        )}

        {showCreditField && (
          <div className="form-group">
            <label>{creditLabel}</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={credit}
              onChange={(e) =>
                handleCreditChange(e.target.value === '' ? '' : Number(e.target.value))
              }
              className="money-input"
            />
          </div>
        )}

        <div className="form-group form-group--span-2">
          <label>Açıklama</label>
          <input
            value={description}
            onChange={(e) => handleDescriptionChange(e.target.value)}
            placeholder={
              isAidatDebtType && periodMonth !== '' && periodYear !== ''
                ? buildPastDueDescription(Number(periodMonth), Number(periodYear))
                : 'Hareket açıklaması (opsiyonel)'
            }
          />
        </div>
      </div>

      {isPaymentMode && (
        <PaymentAllocationPreview rows={allocationPreview} loading={loadingPreview} />
      )}

      {!isEdit && !isPaymentMode && (
        <p className="settings-hint">
          <strong>Devreden Bakiye</strong> yalnızca program açılışındaki toplam eski bakiye içindir.
          Belirli dönem aidat borcu için <strong>Geçmiş Aidat Borcu</strong> veya{' '}
          <strong>Aidat Borcu</strong> kullanın. Ödeme almak için <strong>Ödeme Al</strong> seçin.
        </p>
      )}

      <div className="settings-actions">
        {showCancel && onCancel && (
          <button type="button" className="btn btn-sm" onClick={onCancel}>
            İptal
          </button>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
          {submitting
            ? isEdit
              ? 'Güncelleniyor...'
              : 'Kaydediliyor...'
            : isEdit
              ? 'Değişiklikleri Kaydet'
              : isPaymentMode
                ? 'Ödemeyi Kaydet'
                : 'Hareketi Kaydet'}
        </button>
      </div>
    </form>
  )
}
