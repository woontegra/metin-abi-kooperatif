import { getDatabase } from '../index'
import { INTEREST_ELIGIBLE_DEBT_SQL, LEDGER_ACTIVE, LEDGER_ACTIVE_BARE } from '../ledgerSql'
import { getManualDebtDeletePermission } from './ledger'
import type {
  AllocationPreviewRow,
  DebtAllocationPreviewRow,
  OpenDebtListFilters,
  OpenDebtSummaryRow,
  PartnerPaymentBalance,
  PaymentAllocationDetail,
  PaymentAllocationType,
  PaymentCreatePayload,
  PaymentCreateResult,
  PaymentDetail,
  PaymentListFilters,
  PaymentListItem,
  UnpaidDebitRow
} from '../../../shared/types'

const EPSILON = 0.005

const PRINCIPAL_DEBT_TYPES = [
  'Geçmiş Aidat Borcu',
  'Aidat Borcu',
  'Aidat Tahakkuku',
  'Devreden Bakiye'
] as const

const EXPENSE_TYPES = ['İhtar Ücreti', 'Masraf'] as const

interface PayableComponent {
  ledger_entry_id: number
  allocation_type: PaymentAllocationType
  debt_ledger_entry_id: number
  entry_type: string
  period_year: number | null
  period_month: number | null
  amount: number
  previously_paid: number
  remaining: number
}

interface DebtBucket {
  debt_ledger_entry_id: number
  partner_id: number
  entry_type: string
  description: string | null
  period_year: number | null
  period_month: number | null
  due_date: string | null
  entry_date: string
  components: PayableComponent[]
  total_remaining: number
}

interface AllocationRecord {
  debt_ledger_entry_id: number
  target_ledger_entry_id: number
  allocation_type: PaymentAllocationType
  allocated_amount: number
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function periodCode(year: number | null, month: number | null): number {
  if (!year || !month) return 0
  return year * 100 + month
}

function getPreviouslyPaid(ledgerEntryId: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT COALESCE(SUM(pa.allocated_amount), 0) AS total
      FROM payment_allocations pa
      INNER JOIN payments p ON p.id = pa.payment_id
      WHERE COALESCE(pa.target_ledger_entry_id, pa.debit_ledger_entry_id) = ?
        AND COALESCE(p.is_cancelled, 0) = 0
    `
    )
    .get(ledgerEntryId) as { total: number }
  return roundMoney(row.total)
}

function buildPayableComponent(
  row: {
    id: number
    entry_type: string
    period_year: number | null
    period_month: number | null
    debit: number
    related_ledger_entry_id: number | null
  },
  allocationType: PaymentAllocationType,
  debtLedgerEntryId: number
): PayableComponent {
  const previously_paid = getPreviouslyPaid(row.id)
  const remaining = roundMoney(row.debit - previously_paid)
  return {
    ledger_entry_id: row.id,
    allocation_type: allocationType,
    debt_ledger_entry_id: debtLedgerEntryId,
    entry_type: row.entry_type,
    period_year: row.period_year,
    period_month: row.period_month,
    amount: roundMoney(row.debit),
    previously_paid,
    remaining: remaining > EPSILON ? remaining : 0
  }
}

function buildDebtBuckets(partnerId: number): DebtBucket[] {
  const db = getDatabase()

  const principals = db
    .prepare(
      `
      SELECT
        le.id,
        le.partner_id,
        le.entry_type,
        le.description,
        le.period_year,
        le.period_month,
        le.debit,
        le.entry_date,
        COALESCE(a.due_date, le.due_date, le.entry_date) AS due_date
      FROM ledger_entries le
      LEFT JOIN accruals a ON le.source_type = 'accrual' AND le.source_id = a.id
      WHERE le.partner_id = ?
        AND (
          ${INTEREST_ELIGIBLE_DEBT_SQL}
          OR (le.entry_type = 'Devreden Bakiye' AND le.debit > 0 AND ${LEDGER_ACTIVE})
        )
      ORDER BY
        CASE WHEN COALESCE(a.due_date, le.due_date, le.entry_date) IS NULL THEN 1 ELSE 0 END,
        COALESCE(a.due_date, le.due_date, le.entry_date),
        le.period_year,
        le.period_month,
        le.entry_date,
        le.id
    `
    )
    .all(partnerId) as Array<{
    id: number
    partner_id: number
    entry_type: string
    description: string | null
    period_year: number | null
    period_month: number | null
    debit: number
    entry_date: string
    due_date: string | null
  }>

  const buckets: DebtBucket[] = []

  for (const principal of principals) {
    const components: PayableComponent[] = []

    const interestRows = db
      .prepare(
        `
        SELECT id, entry_type, period_year, period_month, debit, related_ledger_entry_id
        FROM ledger_entries
        WHERE entry_type = 'Gecikme Faizi'
          AND related_ledger_entry_id = ?
          AND ${LEDGER_ACTIVE_BARE}
        ORDER BY period_year, period_month, id
      `
      )
      .all(principal.id) as Array<{
      id: number
      entry_type: string
      period_year: number | null
      period_month: number | null
      debit: number
      related_ledger_entry_id: number | null
    }>

    for (const row of interestRows) {
      const component = buildPayableComponent(row, 'INTEREST', principal.id)
      if (component.remaining > EPSILON) components.push(component)
    }

    const expenseRows = db
      .prepare(
        `
        SELECT id, entry_type, period_year, period_month, debit, related_ledger_entry_id
        FROM ledger_entries
        WHERE entry_type IN ('İhtar Ücreti', 'Masraf')
          AND related_ledger_entry_id = ?
          AND ${LEDGER_ACTIVE_BARE}
        ORDER BY entry_date, id
      `
      )
      .all(principal.id) as Array<{
      id: number
      entry_type: string
      period_year: number | null
      period_month: number | null
      debit: number
      related_ledger_entry_id: number | null
    }>

    for (const row of expenseRows) {
      const component = buildPayableComponent(row, 'EXPENSE', principal.id)
      if (component.remaining > EPSILON) components.push(component)
    }

    const principalComponent = buildPayableComponent(
      {
        id: principal.id,
        entry_type: principal.entry_type,
        period_year: principal.period_year,
        period_month: principal.period_month,
        debit: principal.debit,
        related_ledger_entry_id: null
      },
      'PRINCIPAL',
      principal.id
    )
    if (principalComponent.remaining > EPSILON) components.push(principalComponent)

    const total_remaining = roundMoney(components.reduce((sum, c) => sum + c.remaining, 0))
    if (total_remaining <= EPSILON) continue

    buckets.push({
      debt_ledger_entry_id: principal.id,
      partner_id: principal.partner_id,
      entry_type: principal.entry_type,
      description: principal.description,
      period_year: principal.period_year,
      period_month: principal.period_month,
      due_date: principal.due_date,
      entry_date: principal.entry_date,
      components,
      total_remaining
    })
  }

  const orphanDebits = db
    .prepare(
      `
      SELECT le.id, le.partner_id, le.entry_type, le.description, le.period_year, le.period_month,
             le.debit, le.entry_date, COALESCE(le.due_date, le.entry_date) AS due_date
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND le.debit > 0
        AND ${LEDGER_ACTIVE}
        AND le.entry_type NOT IN (
          'Geçmiş Aidat Borcu', 'Aidat Borcu', 'Aidat Tahakkuku', 'Devreden Bakiye',
          'Gecikme Faizi', 'İhtar Ücreti', 'Masraf', 'Ödeme'
        )
      ORDER BY le.entry_date, le.id
    `
    )
    .all(partnerId) as Array<{
    id: number
    partner_id: number
    entry_type: string
    description: string | null
    period_year: number | null
    period_month: number | null
    debit: number
    entry_date: string
    due_date: string | null
  }>

  for (const orphan of orphanDebits) {
    const component = buildPayableComponent(
      {
        id: orphan.id,
        entry_type: orphan.entry_type,
        period_year: orphan.period_year,
        period_month: orphan.period_month,
        debit: orphan.debit,
        related_ledger_entry_id: null
      },
      'PRINCIPAL',
      orphan.id
    )
    if (component.remaining <= EPSILON) continue

    buckets.push({
      debt_ledger_entry_id: orphan.id,
      partner_id: orphan.partner_id,
      entry_type: orphan.entry_type,
      description: orphan.description,
      period_year: orphan.period_year,
      period_month: orphan.period_month,
      due_date: orphan.due_date,
      entry_date: orphan.entry_date,
      components: [component],
      total_remaining: component.remaining
    })
  }

  return buckets.sort((a, b) => {
    const dueA = a.due_date ?? a.entry_date
    const dueB = b.due_date ?? b.entry_date
    if (dueA !== dueB) return dueA.localeCompare(dueB)
    const periodA = periodCode(a.period_year, a.period_month)
    const periodB = periodCode(b.period_year, b.period_month)
    if (periodA !== periodB) return periodA - periodB
    return a.debt_ledger_entry_id - b.debt_ledger_entry_id
  })
}

function computeDebtAllocations(
  buckets: DebtBucket[],
  paymentAmount: number
): { previewRows: DebtAllocationPreviewRow[]; records: AllocationRecord[] } {
  let remaining = paymentAmount
  const previewRows: DebtAllocationPreviewRow[] = []
  const records: AllocationRecord[] = []

  for (const bucket of buckets) {
    if (remaining <= EPSILON) break

    const preview: DebtAllocationPreviewRow = {
      debt_ledger_entry_id: bucket.debt_ledger_entry_id,
      period_year: bucket.period_year,
      period_month: bucket.period_month,
      debt_type: bucket.entry_type as DebtAllocationPreviewRow['debt_type'],
      description: bucket.description,
      interest_allocated: 0,
      expense_allocated: 0,
      principal_allocated: 0,
      remaining_debt: bucket.total_remaining,
      final_status: 'Ödenmedi'
    }

    for (const component of bucket.components) {
      if (remaining <= EPSILON) break
      if (component.remaining <= EPSILON) continue

      const allocated = roundMoney(Math.min(remaining, component.remaining))
      if (allocated <= EPSILON) continue

      remaining = roundMoney(remaining - allocated)
      component.remaining = roundMoney(component.remaining - allocated)
      preview.remaining_debt = roundMoney(preview.remaining_debt - allocated)

      if (component.allocation_type === 'INTEREST') {
        preview.interest_allocated = roundMoney(preview.interest_allocated + allocated)
      } else if (component.allocation_type === 'EXPENSE') {
        preview.expense_allocated = roundMoney(preview.expense_allocated + allocated)
      } else {
        preview.principal_allocated = roundMoney(preview.principal_allocated + allocated)
      }

      records.push({
        debt_ledger_entry_id: component.debt_ledger_entry_id,
        target_ledger_entry_id: component.ledger_entry_id,
        allocation_type: component.allocation_type,
        allocated_amount: allocated
      })
    }

    const totalAllocated = roundMoney(
      preview.interest_allocated + preview.expense_allocated + preview.principal_allocated
    )
    if (totalAllocated > EPSILON) {
      if (preview.remaining_debt <= EPSILON) {
        preview.final_status = 'Kapanacak'
      } else {
        preview.final_status = 'Kısmi ödeme'
      }
      previewRows.push(preview)
    }
  }

  return { previewRows, records }
}

function flattenBucketsToUnpaidDebits(buckets: DebtBucket[]): UnpaidDebitRow[] {
  const rows: UnpaidDebitRow[] = []
  for (const bucket of buckets) {
    for (const component of bucket.components) {
      if (component.remaining <= EPSILON) continue
      rows.push({
        ledger_entry_id: component.ledger_entry_id,
        entry_date: bucket.entry_date,
        entry_type: component.entry_type as UnpaidDebitRow['entry_type'],
        description: bucket.description,
        period_year: component.period_year,
        period_month: component.period_month,
        debit_amount: component.amount,
        previously_paid: component.previously_paid,
        remaining_debt: component.remaining,
        due_date: bucket.due_date
      })
    }
  }
  return rows
}

export function getPartnerBalance(partnerId: number): PartnerPaymentBalance {
  const db = getDatabase()
  const buckets = buildDebtBuckets(partnerId)
  const today = new Date().toISOString().slice(0, 10)

  const totalDebt = roundMoney(buckets.reduce((sum, b) => sum + b.total_remaining, 0))

  const paidRow = db
    .prepare(
      `
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM payments
      WHERE partner_id = ? AND COALESCE(is_cancelled, 0) = 0
    `
    )
    .get(partnerId) as { total: number }

  const balanceRow = db
    .prepare(
      `SELECT COALESCE(SUM(debit - credit), 0) AS balance FROM ledger_entries WHERE partner_id = ? AND COALESCE(is_deleted, 0) = 0`
    )
    .get(partnerId) as { balance: number }

  const overdueAmount = roundMoney(
    buckets
      .filter((b) => {
        const due = b.due_date || b.entry_date
        return due < today
      })
      .reduce((sum, b) => sum + b.total_remaining, 0)
  )

  const unpaidAccrualCount = buckets.filter((b) => b.entry_type === 'Aidat Tahakkuku').length

  return {
    total_debt: totalDebt,
    total_payments: roundMoney(paidRow.total),
    current_balance: roundMoney(balanceRow.balance),
    overdue_amount: overdueAmount,
    unpaid_accrual_count: unpaidAccrualCount
  }
}

export function getUnpaidDebits(partnerId: number): UnpaidDebitRow[] {
  return flattenBucketsToUnpaidDebits(buildDebtBuckets(partnerId))
}

export function previewAllocation(
  partnerId: number,
  amount: number
): DebtAllocationPreviewRow[] {
  if (amount <= 0) return []
  const buckets = buildDebtBuckets(partnerId)
  return computeDebtAllocations(buckets, amount).previewRows
}

export function previewAllocationLegacy(
  partnerId: number,
  amount: number
): AllocationPreviewRow[] {
  const debits = getUnpaidDebits(partnerId)
  let remaining = amount
  return debits
    .map((debit) => {
      let allocation_amount = 0
      let final_status = 'Ödenmedi'
      if (remaining > EPSILON && debit.remaining_debt > EPSILON) {
        allocation_amount = roundMoney(Math.min(remaining, debit.remaining_debt))
        remaining = roundMoney(remaining - allocation_amount)
        final_status =
          allocation_amount >= debit.remaining_debt - EPSILON ? 'Kapanacak' : 'Kısmi ödeme'
      }
      return { ...debit, allocation_amount, final_status }
    })
    .filter((row) => row.remaining_debt > EPSILON || row.allocation_amount > EPSILON)
}

export function listOpenDebts(filters: OpenDebtListFilters = {}): OpenDebtSummaryRow[] {
  const db = getDatabase()
  let partnerSql = 'SELECT id, partner_no, full_name FROM partners WHERE is_active = 1'
  const params: Record<string, unknown> = {}

  if (filters.partner_id) {
    partnerSql += ' AND id = @partner_id'
    params.partner_id = filters.partner_id
  }

  partnerSql += ' ORDER BY partner_no'

  const partners = db.prepare(partnerSql).all(params) as Array<{
    id: number
    partner_no: string
    full_name: string
  }>

  const rows: OpenDebtSummaryRow[] = []

  for (const partner of partners) {
    const buckets = buildDebtBuckets(partner.id)
    for (const bucket of buckets) {
      let principal_amount = 0
      let interest_amount = 0
      let expense_amount = 0
      let paid_amount = 0
      let remaining_debt = 0

      for (const component of bucket.components) {
        if (component.allocation_type === 'INTEREST') interest_amount += component.amount
        else if (component.allocation_type === 'EXPENSE') expense_amount += component.amount
        else principal_amount += component.amount
        paid_amount += component.previously_paid
        remaining_debt += component.remaining
      }

      if (!filters.include_closed && remaining_debt <= EPSILON) continue

      if (filters.date_from && bucket.entry_date < filters.date_from) continue
      if (filters.date_to && bucket.entry_date > filters.date_to) continue

      if (filters.entry_type) {
        const filterType = filters.entry_type
        const rowType = bucket.entry_type
        if (filterType === 'Düzeltme Borç' && rowType !== 'Düzeltme Borç') continue
        if (filterType !== 'Düzeltme Borç' && rowType !== filterType) continue
      }

      if (filters.search?.trim()) {
        const q = filters.search.trim().toLowerCase()
        const haystack = [
          partner.partner_no,
          partner.full_name,
          bucket.description ?? '',
          bucket.entry_type
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) continue
      }

      rows.push({
        debt_ledger_entry_id: bucket.debt_ledger_entry_id,
        partner_id: partner.id,
        partner_no: partner.partner_no,
        full_name: partner.full_name,
        entry_date: bucket.entry_date,
        period_year: bucket.period_year,
        period_month: bucket.period_month,
        debt_type: bucket.entry_type as OpenDebtSummaryRow['debt_type'],
        description: bucket.description,
        due_date: bucket.due_date,
        principal_amount: roundMoney(principal_amount),
        interest_amount: roundMoney(interest_amount),
        expense_amount: roundMoney(expense_amount),
        total_debt: roundMoney(principal_amount + interest_amount + expense_amount),
        paid_amount: roundMoney(paid_amount),
        remaining_debt: roundMoney(remaining_debt),
        can_delete: getManualDebtDeletePermission(bucket.debt_ledger_entry_id).can_delete
      })
    }
  }

  return rows.sort((a, b) => {
    if (a.entry_date !== b.entry_date) return b.entry_date.localeCompare(a.entry_date)
    return b.debt_ledger_entry_id - a.debt_ledger_entry_id
  })
}

export function listOpenDebtsForPartner(partnerId: number): OpenDebtSummaryRow[] {
  return listOpenDebts({ partner_id: partnerId, include_closed: false })
}

export function createPayment(payload: PaymentCreatePayload): PaymentCreateResult {
  if (payload.amount <= 0) {
    throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır')
  }

  const db = getDatabase()
  const partner = db.prepare('SELECT id FROM partners WHERE id = ?').get(payload.partner_id)
  if (!partner) throw new Error('Ortak bulunamadı')

  const buckets = buildDebtBuckets(payload.partner_id)
  const { records } = computeDebtAllocations(buckets, payload.amount)

  const allocatedAmount = roundMoney(records.reduce((sum, r) => sum + r.allocated_amount, 0))
  const unallocatedAmount = roundMoney(payload.amount - allocatedAmount)

  const description =
    payload.description?.trim() ||
    `${payload.payment_method} ile tahsilat${payload.receipt_no ? ` — Makbuz: ${payload.receipt_no}` : ''}`

  const insertPayment = db.prepare(`
    INSERT INTO payments (partner_id, payment_date, amount, payment_method, receipt_no, description)
    VALUES (@partner_id, @payment_date, @amount, @payment_method, @receipt_no, @description)
  `)

  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit, source_id, source_type
    ) VALUES (
      @partner_id, @entry_date, 'Ödeme', @description, 0, @credit, @source_id, 'payment'
    )
  `)

  const insertAllocation = db.prepare(`
    INSERT INTO payment_allocations (
      payment_id, partner_id, debit_ledger_entry_id, debt_ledger_entry_id,
      target_ledger_entry_id, allocation_type, allocated_amount
    ) VALUES (
      @payment_id, @partner_id, @target_ledger_entry_id, @debt_ledger_entry_id,
      @target_ledger_entry_id, @allocation_type, @allocated_amount
    )
  `)

  const transaction = db.transaction(() => {
    const paymentResult = insertPayment.run({
      partner_id: payload.partner_id,
      payment_date: payload.payment_date,
      amount: payload.amount,
      payment_method: payload.payment_method,
      receipt_no: payload.receipt_no?.trim() || null,
      description
    })

    const paymentId = Number(paymentResult.lastInsertRowid)

    const ledgerResult = insertLedger.run({
      partner_id: payload.partner_id,
      entry_date: payload.payment_date,
      description,
      credit: payload.amount,
      source_id: paymentId
    })

    for (const allocation of records) {
      insertAllocation.run({
        payment_id: paymentId,
        partner_id: payload.partner_id,
        debt_ledger_entry_id: allocation.debt_ledger_entry_id,
        target_ledger_entry_id: allocation.target_ledger_entry_id,
        allocation_type: allocation.allocation_type,
        allocated_amount: allocation.allocated_amount
      })
    }

    return {
      payment_id: paymentId,
      ledger_entry_id: Number(ledgerResult.lastInsertRowid)
    }
  })

  const result = transaction()

  return {
    ...result,
    allocated_count: records.length,
    allocated_amount: allocatedAmount,
    unallocated_amount: unallocatedAmount,
    message:
      unallocatedAmount > EPSILON
        ? `Ödeme kaydedildi. ${records.length} dağıtım satırına ${allocatedAmount.toFixed(2)} ₺ uygulandı, ${unallocatedAmount.toFixed(2)} ₺ fazla ödeme/alacak olarak kaldı.`
        : `Ödeme kaydedildi. Borçlara toplam ${allocatedAmount.toFixed(2)} ₺ dağıtıldı.`
  }
}

export function createBarePayment(payload: PaymentCreatePayload): PaymentCreateResult {
  if (payload.amount <= 0) {
    throw new Error('Ödeme tutarı sıfırdan büyük olmalıdır')
  }

  const db = getDatabase()
  const partner = db.prepare('SELECT id FROM partners WHERE id = ?').get(payload.partner_id)
  if (!partner) throw new Error('Ortak bulunamadı')

  const description =
    payload.description?.trim() ||
    `${payload.payment_method} ile tahsilat${payload.receipt_no ? ` — Makbuz: ${payload.receipt_no}` : ''}`

  const insertPayment = db.prepare(`
    INSERT INTO payments (partner_id, payment_date, amount, payment_method, receipt_no, description)
    VALUES (@partner_id, @payment_date, @amount, @payment_method, @receipt_no, @description)
  `)

  const insertLedger = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit, source_id, source_type
    ) VALUES (
      @partner_id, @entry_date, 'Ödeme', @description, 0, @credit, @source_id, 'payment'
    )
  `)

  const transaction = db.transaction(() => {
    const paymentResult = insertPayment.run({
      partner_id: payload.partner_id,
      payment_date: payload.payment_date,
      amount: payload.amount,
      payment_method: payload.payment_method,
      receipt_no: payload.receipt_no?.trim() || null,
      description
    })

    const paymentId = Number(paymentResult.lastInsertRowid)

    const ledgerResult = insertLedger.run({
      partner_id: payload.partner_id,
      entry_date: payload.payment_date,
      description,
      credit: payload.amount,
      source_id: paymentId
    })

    return {
      payment_id: paymentId,
      ledger_entry_id: Number(ledgerResult.lastInsertRowid)
    }
  })

  const result = transaction()

  return {
    ...result,
    allocated_count: 0,
    allocated_amount: 0,
    unallocated_amount: roundMoney(payload.amount),
    message: `Ödeme kaydedildi. ${payload.amount.toFixed(2)} ₺ kayıt altına alındı.`
  }
}

export function listPayments(filters: PaymentListFilters = {}): PaymentListItem[] {
  const db = getDatabase()
  let sql = `
    SELECT p.*, pt.partner_no, pt.full_name
    FROM payments p
    JOIN partners pt ON pt.id = p.partner_id
    WHERE COALESCE(p.is_cancelled, 0) = 0
  `
  const params: Record<string, unknown> = {}

  if (filters.date_from) {
    sql += ' AND p.payment_date >= @date_from'
    params.date_from = filters.date_from
  }
  if (filters.date_to) {
    sql += ' AND p.payment_date <= @date_to'
    params.date_to = filters.date_to
  }
  if (filters.search?.trim()) {
    sql += ' AND (pt.partner_no LIKE @search OR pt.full_name LIKE @search)'
    params.search = `%${filters.search.trim()}%`
  }
  if (filters.payment_method) {
    sql += ' AND p.payment_method = @payment_method'
    params.payment_method = filters.payment_method
  }
  if (filters.receipt_no?.trim()) {
    sql += ' AND p.receipt_no LIKE @receipt_no'
    params.receipt_no = `%${filters.receipt_no.trim()}%`
  }

  sql += ' ORDER BY p.payment_date DESC, p.id DESC'

  return db.prepare(sql).all(params) as PaymentListItem[]
}

export function getPaymentDetail(paymentId: number): PaymentDetail {
  const db = getDatabase()

  const payment = db
    .prepare(
      `
      SELECT p.*, pt.partner_no, pt.full_name
      FROM payments p
      JOIN partners pt ON pt.id = p.partner_id
      WHERE p.id = ?
    `
    )
    .get(paymentId) as PaymentListItem | undefined

  if (!payment) throw new Error('Ödeme kaydı bulunamadı')

  const ledger_entry = db
    .prepare(
      `
      SELECT * FROM ledger_entries
      WHERE source_type = 'payment' AND source_id = ?
      LIMIT 1
    `
    )
    .get(paymentId) as PaymentDetail['ledger_entry']

  const allocations = db
    .prepare(
      `
      SELECT
        pa.id,
        pa.debit_ledger_entry_id,
        pa.debt_ledger_entry_id,
        pa.target_ledger_entry_id,
        pa.allocation_type,
        pa.allocated_amount,
        le.entry_date,
        le.entry_type,
        le.description,
        le.period_year,
        le.period_month,
        le.debit AS debit_amount,
        debt.period_year AS debt_period_year,
        debt.period_month AS debt_period_month,
        debt.entry_type AS debt_type
      FROM payment_allocations pa
      JOIN ledger_entries le ON le.id = COALESCE(pa.target_ledger_entry_id, pa.debit_ledger_entry_id)
      LEFT JOIN ledger_entries debt ON debt.id = pa.debt_ledger_entry_id
      WHERE pa.payment_id = ?
      ORDER BY debt.period_year, debt.period_month, pa.allocation_type, le.period_year, le.period_month, le.id
    `
    )
    .all(paymentId) as PaymentAllocationDetail[]

  return { payment, ledger_entry: ledger_entry ?? null, allocations }
}

export function listPaymentsByPartner(partnerId: number): PaymentListItem[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT p.*, pt.partner_no, pt.full_name
      FROM payments p
      JOIN partners pt ON pt.id = p.partner_id
      WHERE p.partner_id = ? AND COALESCE(p.is_cancelled, 0) = 0
      ORDER BY p.payment_date DESC, p.id DESC
    `
    )
    .all(partnerId) as PaymentListItem[]
}

export { PRINCIPAL_DEBT_TYPES, EXPENSE_TYPES }
