import { getDatabase } from '../index'
import { getSession, requireWriteAccess } from './auth'
import {
  getCashPeriodSummary,
  getDefaultCashPeriod,
  resolvePeriodFilters
} from './cashPeriods'
import type {
  CashEntry,
  CashEntryFilters,
  CashEntryPayload,
  CashEntryType,
  CashEntryUpdatePayload,
  CashSourceType,
  CashSummary
} from '../../../shared/types'
import { CASH_AUTO_MEMBER_PAYMENT_CATEGORY, resolveCashCategory } from '../../../shared/cashCategories'

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function sourceLabel(sourceType: CashSourceType): string {
  switch (sourceType) {
    case 'MEMBER_PAYMENT':
      return 'Üye Ödemesi'
    case 'SYSTEM':
      return 'Sistem'
    case 'CARRY_FORWARD':
      return 'Hesap Kesimi'
    default:
      return 'Manuel'
  }
}

function transactionType(sourceType: CashSourceType, entryType: CashEntryType): string {
  if (sourceType === 'CARRY_FORWARD') return 'Devreden Bakiye'
  return entryType === 'INCOME' ? 'Gelir' : 'Gider'
}

function signedAmount(entryType: CashEntryType, amount: number): number {
  return entryType === 'INCOME' ? roundMoney(amount) : roundMoney(-amount)
}

function canEditEntry(sourceType: CashSourceType, isLocked: number): boolean {
  if (sourceType === 'CARRY_FORWARD') return false
  return isLocked !== 1
}

function canDeleteEntry(sourceType: CashSourceType, isLocked: number): boolean {
  if (sourceType === 'CARRY_FORWARD') return false
  return isLocked !== 1
}

function lockedEntryMessage(sourceType: CashSourceType): string {
  if (sourceType === 'CARRY_FORWARD') {
    return 'Devreden bakiye kaydı sistem tarafından oluşturulmuştur. Güncellemek için Hesap Kes işlemini kullanın.'
  }
  return 'Bu kayıt üye ödemesinden otomatik oluşmuştur. Değişiklik için ilgili ödeme kaydını düzenleyin.'
}

function buildWhere(filters: CashEntryFilters = {}): { sql: string; params: Record<string, unknown> } {
  let sql = ' WHERE COALESCE(is_deleted, 0) = 0'
  const params: Record<string, unknown> = {}

  const period = resolvePeriodFilters(filters)
  sql += ' AND entry_date >= @date_from'
  params.date_from = period.from
  sql += ' AND entry_date <= @date_to'
  params.date_to = period.to

  if (filters.entry_type) {
    sql += ' AND entry_type = @entry_type'
    params.entry_type = filters.entry_type
  }
  if (filters.category?.trim()) {
    sql += ' AND category = @category'
    params.category = filters.category.trim()
  }

  return { sql, params }
}

function mapCashRow(row: {
  id: number
  entry_date: string
  entry_type: CashEntryType
  category: string
  description: string | null
  amount: number
  source_type: CashSourceType
  source_id: number | null
  is_locked: number
}): Omit<CashEntry, 'running_balance'> {
  const amount = roundMoney(row.amount)
  return {
    id: row.id,
    entry_date: row.entry_date,
    entry_type: row.entry_type,
    transaction_type: transactionType(row.source_type, row.entry_type),
    category: row.category,
    description: row.description,
    amount,
    signed_amount: signedAmount(row.entry_type, amount),
    source_type: row.source_type,
    source_id: row.source_id,
    is_locked: row.is_locked,
    source_label: sourceLabel(row.source_type),
    can_edit: canEditEntry(row.source_type, row.is_locked),
    can_delete: canDeleteEntry(row.source_type, row.is_locked),
    running_balance: 0
  }
}

function computeRunningBalances(rows: Array<Omit<CashEntry, 'running_balance'>>): CashEntry[] {
  let balance = 0
  return rows.map((row) => {
    balance = roundMoney(balance + row.signed_amount)
    return { ...row, running_balance: balance }
  })
}

export function getCashSummary(filters: CashEntryFilters = {}): CashSummary {
  const db = getDatabase()
  const period = resolvePeriodFilters(filters)
  const periodSummary = getCashPeriodSummary(period.year, period.month)
  const { sql, params } = buildWhere(filters)

  const totals = db
    .prepare(
      `
      SELECT
        COALESCE(SUM(CASE WHEN entry_type = 'INCOME' THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN entry_type = 'EXPENSE' THEN amount ELSE 0 END), 0) AS total_expense
      FROM cash_entries
      ${sql}
    `
    )
    .get(params) as { total_income: number; total_expense: number }

  const totalIncome = roundMoney(totals.total_income)
  const totalExpense = roundMoney(totals.total_expense)

  return {
    total_income: totalIncome,
    total_expense: totalExpense,
    balance: periodSummary.period_end_balance,
    month_income: periodSummary.period_income,
    month_expense: periodSummary.period_expense,
    month_net: roundMoney(periodSummary.period_income - periodSummary.period_expense),
    period: periodSummary
  }
}

export function listCashEntries(filters: CashEntryFilters = {}): CashEntry[] {
  const db = getDatabase()
  const { sql, params } = buildWhere(filters)
  const rows = db
    .prepare(
      `
      SELECT id, entry_date, entry_type, category, description, amount,
             source_type, source_id, is_locked
      FROM cash_entries
      ${sql}
      ORDER BY entry_date ASC,
        CASE WHEN source_type = 'CARRY_FORWARD' THEN 0 ELSE 1 END,
        id ASC
    `
    )
    .all(params) as Array<{
    id: number
    entry_date: string
    entry_type: CashEntryType
    category: string
    description: string | null
    amount: number
    source_type: CashSourceType
    source_id: number | null
    is_locked: number
  }>

  return computeRunningBalances(rows.map(mapCashRow))
}

export function createCashEntry(payload: CashEntryPayload): CashEntry {
  requireWriteAccess()
  if (payload.amount <= 0) throw new Error('Tutar sıfırdan büyük olmalıdır')

  const category = resolveCashCategory(payload.category, payload.category_custom)

  const session = getSession()
  const db = getDatabase()
  const result = db
    .prepare(
      `
      INSERT INTO cash_entries (
        entry_date, entry_type, category, description, amount,
        source_type, is_locked, created_by
      ) VALUES (
        @entry_date, @entry_type, @category, @description, @amount,
        'MANUAL', 0, @created_by
      )
    `
    )
    .run({
      entry_date: payload.entry_date,
      entry_type: payload.entry_type,
      category: category,
      description: payload.description?.trim() || null,
      amount: payload.amount,
      created_by: session?.id ?? null
    })

  const row = db
    .prepare(
      `
      SELECT id, entry_date, entry_type, category, description, amount,
             source_type, source_id, is_locked
      FROM cash_entries
      WHERE id = ?
    `
    )
    .get(Number(result.lastInsertRowid)) as {
    id: number
    entry_date: string
    entry_type: CashEntryType
    category: string
    description: string | null
    amount: number
    source_type: CashSourceType
    source_id: number | null
    is_locked: number
  }

  return { ...mapCashRow(row), running_balance: 0 }
}

export function updateCashEntry(id: number, payload: CashEntryUpdatePayload): CashEntry {
  requireWriteAccess()

  const db = getDatabase()
  const existing = db
    .prepare(
      `SELECT is_locked, source_type FROM cash_entries WHERE id = ? AND COALESCE(is_deleted, 0) = 0`
    )
    .get(id) as { is_locked: number; source_type: CashSourceType } | undefined

  if (!existing) throw new Error('Kasa kaydı bulunamadı')
  if (existing.is_locked === 1 || existing.source_type === 'CARRY_FORWARD') {
    throw new Error(lockedEntryMessage(existing.source_type))
  }
  if (payload.amount <= 0) throw new Error('Tutar sıfırdan büyük olmalıdır')

  const category = resolveCashCategory(payload.category, payload.category_custom)

  db.prepare(
    `
    UPDATE cash_entries SET
      entry_date = @entry_date,
      entry_type = @entry_type,
      category = @category,
      description = @description,
      amount = @amount,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({
    id,
    entry_date: payload.entry_date,
    entry_type: payload.entry_type,
    category: category,
    description: payload.description?.trim() || null,
    amount: payload.amount
  })

  const period = resolvePeriodFilters(getDefaultCashFilters())
  const entries = listCashEntries({ period_year: period.year, period_month: period.month })
  const updated = entries.find((entry) => entry.id === id)
  if (!updated) throw new Error('Kasa kaydı bulunamadı')
  return updated
}

export function deleteCashEntry(id: number): { message: string } {
  requireWriteAccess()

  const db = getDatabase()
  const existing = db
    .prepare(
      `SELECT is_locked, source_type FROM cash_entries WHERE id = ? AND COALESCE(is_deleted, 0) = 0`
    )
    .get(id) as { is_locked: number; source_type: CashSourceType } | undefined

  if (!existing) throw new Error('Kasa kaydı bulunamadı')
  if (existing.is_locked === 1 || existing.source_type === 'CARRY_FORWARD') {
    throw new Error(lockedEntryMessage(existing.source_type))
  }

  db.prepare(
    `
    UPDATE cash_entries
    SET is_deleted = 1, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `
  ).run(id)

  return { message: 'Kasa kaydı silindi.' }
}

export function createCashEntryFromMemberPayment(input: {
  payment_id: number
  payment_date: string
  amount: number
  partner_no: string
  partner_name: string
}): void {
  const db = getDatabase()
  const existing = db
    .prepare(
      `
      SELECT id FROM cash_entries
      WHERE source_type = 'MEMBER_PAYMENT'
        AND source_id = ?
        AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(input.payment_id)

  if (existing) return

  const session = getSession()
  db.prepare(
    `
    INSERT INTO cash_entries (
      entry_date, entry_type, category, description, amount,
      source_type, source_id, is_locked, created_by
    ) VALUES (
      @entry_date, 'INCOME', @category, @description, @amount,
      'MEMBER_PAYMENT', @source_id, 1, @created_by
    )
  `
  ).run({
    entry_date: input.payment_date,
    category: CASH_AUTO_MEMBER_PAYMENT_CATEGORY,
    description: `${input.partner_no} — ${input.partner_name} ödeme tahsilatı`,
    amount: input.amount,
    source_id: input.payment_id,
    created_by: session?.id ?? null
  })
}

export function softDeleteCashEntryByPayment(paymentId: number): void {
  const db = getDatabase()
  db.prepare(
    `
    UPDATE cash_entries
    SET is_deleted = 1, updated_at = datetime('now', 'localtime')
    WHERE source_type = 'MEMBER_PAYMENT'
      AND source_id = ?
      AND COALESCE(is_deleted, 0) = 0
  `
  ).run(paymentId)
}

export function getDefaultCashFilters(): CashEntryFilters {
  const active = getDefaultCashPeriod()
  return { period_year: active.year, period_month: active.month }
}
