import { getDatabase } from '../index'
import { requireWriteAccess } from './auth'
import { MEMBER_EXTRA_DEBT_TYPE_LABELS } from '../../../shared/cashCategories'
import type {
  MemberExtraDebtPayload,
  MemberExtraDebtRow,
  MemberExtraDebtType,
  MemberExtraDebtUpdatePayload
} from '../../../shared/types'

const EPSILON = 0.005

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function monthsBetween(startDate: string, endDate: string): number {
  const start = new Date(startDate)
  const end = new Date(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return 0
  return (
    (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) || 1
  )
}

export function computeExtraDebtInterest(
  amount: number,
  paidAmount: number,
  dueDate: string | null | undefined,
  interestEnabled: number,
  asOfDate: string,
  monthlyRate: number
): number {
  if (interestEnabled !== 1 || !dueDate || dueDate >= asOfDate) return 0
  const remainingPrincipal = roundMoney(Math.max(amount - paidAmount, 0))
  if (remainingPrincipal <= EPSILON) return 0
  const months = monthsBetween(dueDate, asOfDate)
  if (months <= 0) return 0
  return roundMoney(remainingPrincipal * (monthlyRate / 100) * months)
}

function mapExtraDebtRow(
  row: {
    id: number
    partner_id: number
    debt_date: string
    debt_type: MemberExtraDebtType
    description: string | null
    amount: number
    due_date: string | null
    interest_enabled: number
    paid_amount: number
  },
  asOfDate: string,
  monthlyRate: number
): MemberExtraDebtRow {
  const interestAmount = computeExtraDebtInterest(
    row.amount,
    row.paid_amount,
    row.due_date,
    row.interest_enabled,
    asOfDate,
    monthlyRate
  )
  const remainingAmount = roundMoney(
    Math.max(row.amount + interestAmount - row.paid_amount, 0)
  )

  return {
    id: row.id,
    partner_id: row.partner_id,
    debt_date: row.debt_date,
    debt_type: row.debt_type,
    debt_type_label: MEMBER_EXTRA_DEBT_TYPE_LABELS[row.debt_type] ?? row.debt_type,
    description: row.description,
    amount: roundMoney(row.amount),
    due_date: row.due_date,
    interest_enabled: row.interest_enabled,
    interest_amount: interestAmount,
    paid_amount: roundMoney(row.paid_amount),
    remaining_amount: remainingAmount,
    can_edit: true,
    can_delete: row.paid_amount <= EPSILON
  }
}

export function listMemberExtraDebts(
  partnerId: number,
  asOfDate: string,
  monthlyRate: number
): MemberExtraDebtRow[] {
  const db = getDatabase()
  const rows = db
    .prepare(
      `
      SELECT id, partner_id, debt_date, debt_type, description, amount, due_date,
             interest_enabled, paid_amount
      FROM member_extra_debts
      WHERE partner_id = ?
        AND COALESCE(is_deleted, 0) = 0
      ORDER BY debt_date ASC, id ASC
    `
    )
    .all(partnerId) as Array<{
    id: number
    partner_id: number
    debt_date: string
    debt_type: MemberExtraDebtType
    description: string | null
    amount: number
    due_date: string | null
    interest_enabled: number
    paid_amount: number
  }>

  return rows.map((row) => mapExtraDebtRow(row, asOfDate, monthlyRate))
}

export function summarizeExtraDebts(rows: MemberExtraDebtRow[]): {
  total_amount: number
  total_paid: number
  total_interest: number
  remaining_total: number
} {
  const total_amount = roundMoney(rows.reduce((sum, row) => sum + row.amount, 0))
  const total_paid = roundMoney(rows.reduce((sum, row) => sum + row.paid_amount, 0))
  const total_interest = roundMoney(rows.reduce((sum, row) => sum + row.interest_amount, 0))
  const remaining_total = roundMoney(rows.reduce((sum, row) => sum + row.remaining_amount, 0))
  return { total_amount, total_paid, total_interest, remaining_total }
}

export function createMemberExtraDebt(payload: MemberExtraDebtPayload): MemberExtraDebtRow {
  requireWriteAccess()

  if (payload.amount <= 0) throw new Error('Tutar sıfırdan büyük olmalıdır')
  if (!payload.debt_date) throw new Error('Tarih zorunludur')

  const interestEnabled =
    payload.debt_type === 'NOTARY_NOTICE' ? 0 : payload.interest_enabled ? 1 : 0

  const db = getDatabase()
  const result = db
    .prepare(
      `
      INSERT INTO member_extra_debts (
        partner_id, debt_date, debt_type, description, amount, due_date, interest_enabled
      ) VALUES (
        @partner_id, @debt_date, @debt_type, @description, @amount, @due_date, @interest_enabled
      )
    `
    )
    .run({
      partner_id: payload.partner_id,
      debt_date: payload.debt_date,
      debt_type: payload.debt_type,
      description: payload.description?.trim() || null,
      amount: payload.amount,
      due_date: payload.due_date || null,
      interest_enabled: interestEnabled
    })

  const row = db
    .prepare(
      `
      SELECT id, partner_id, debt_date, debt_type, description, amount, due_date,
             interest_enabled, paid_amount
      FROM member_extra_debts
      WHERE id = ?
    `
    )
    .get(Number(result.lastInsertRowid)) as Parameters<typeof mapExtraDebtRow>[0]

  return mapExtraDebtRow(row, payload.debt_date, 0)
}

export function updateMemberExtraDebt(
  id: number,
  partnerId: number,
  payload: MemberExtraDebtUpdatePayload
): MemberExtraDebtRow {
  requireWriteAccess()

  if (payload.amount <= 0) throw new Error('Tutar sıfırdan büyük olmalıdır')

  const db = getDatabase()
  const existing = db
    .prepare(
      `
      SELECT paid_amount
      FROM member_extra_debts
      WHERE id = ? AND partner_id = ? AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(id, partnerId) as { paid_amount: number } | undefined

  if (!existing) throw new Error('Ek borç kaydı bulunamadı')

  const interestEnabled =
    payload.debt_type === 'NOTARY_NOTICE' ? 0 : payload.interest_enabled ? 1 : 0

  db.prepare(
    `
    UPDATE member_extra_debts SET
      debt_date = @debt_date,
      debt_type = @debt_type,
      description = @description,
      amount = @amount,
      due_date = @due_date,
      interest_enabled = @interest_enabled,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id AND partner_id = @partner_id
  `
  ).run({
    id,
    partner_id: partnerId,
    debt_date: payload.debt_date,
    debt_type: payload.debt_type,
    description: payload.description?.trim() || null,
    amount: payload.amount,
    due_date: payload.due_date || null,
    interest_enabled: interestEnabled
  })

  const row = db
    .prepare(
      `
      SELECT id, partner_id, debt_date, debt_type, description, amount, due_date,
             interest_enabled, paid_amount
      FROM member_extra_debts
      WHERE id = ?
    `
    )
    .get(id) as Parameters<typeof mapExtraDebtRow>[0]

  return mapExtraDebtRow(row, payload.debt_date, 0)
}

export function deleteMemberExtraDebt(id: number, partnerId: number): { message: string } {
  requireWriteAccess()

  const db = getDatabase()
  const existing = db
    .prepare(
      `
      SELECT paid_amount
      FROM member_extra_debts
      WHERE id = ? AND partner_id = ? AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(id, partnerId) as { paid_amount: number } | undefined

  if (!existing) throw new Error('Ek borç kaydı bulunamadı')
  if (existing.paid_amount > EPSILON) {
    throw new Error('Ödemesi olan ek borç kaydı silinemez')
  }

  db.prepare(
    `
    UPDATE member_extra_debts
    SET is_deleted = 1, updated_at = datetime('now', 'localtime')
    WHERE id = ? AND partner_id = ?
  `
  ).run(id, partnerId)

  return { message: 'Ek borç kaydı silindi.' }
}

export function applyExtraDebtPayment(
  partnerId: number,
  paymentId: number,
  amount: number
): number {
  if (amount <= EPSILON) return 0

  const db = getDatabase()
  let remaining = roundMoney(amount)

  const debts = db
    .prepare(
      `
      SELECT id, amount, paid_amount, due_date, interest_enabled
      FROM member_extra_debts
      WHERE partner_id = ?
        AND COALESCE(is_deleted, 0) = 0
      ORDER BY debt_date ASC, id ASC
    `
    )
    .all(partnerId) as Array<{
    id: number
    amount: number
    paid_amount: number
    due_date: string | null
    interest_enabled: number
  }>

  const updateDebt = db.prepare(
    `
    UPDATE member_extra_debts
    SET paid_amount = @paid_amount, updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  )
  const insertLink = db.prepare(
    `
    INSERT INTO member_extra_debt_payments (extra_debt_id, payment_id, amount)
    VALUES (@extra_debt_id, @payment_id, @amount)
  `
  )

  for (const debt of debts) {
    if (remaining <= EPSILON) break
    const open = roundMoney(Math.max(debt.amount - debt.paid_amount, 0))
    if (open <= EPSILON) continue

    const applied = roundMoney(Math.min(open, remaining))
    updateDebt.run({ id: debt.id, paid_amount: roundMoney(debt.paid_amount + applied) })
    insertLink.run({ extra_debt_id: debt.id, payment_id: paymentId, amount: applied })
    remaining = roundMoney(remaining - applied)
  }

  return roundMoney(amount - remaining)
}

export function reverseExtraDebtPayment(paymentId: number): void {
  const db = getDatabase()
  const links = db
    .prepare(
      `
      SELECT extra_debt_id, amount
      FROM member_extra_debt_payments
      WHERE payment_id = ?
    `
    )
    .all(paymentId) as Array<{ extra_debt_id: number; amount: number }>

  if (links.length === 0) return

  db.transaction(() => {
    for (const link of links) {
      const debt = db
        .prepare(`SELECT paid_amount FROM member_extra_debts WHERE id = ?`)
        .get(link.extra_debt_id) as { paid_amount: number }
      db.prepare(
        `
        UPDATE member_extra_debts
        SET paid_amount = @paid_amount, updated_at = datetime('now', 'localtime')
        WHERE id = @id
      `
      ).run({
        id: link.extra_debt_id,
        paid_amount: roundMoney(Math.max(debt.paid_amount - link.amount, 0))
      })
    }
    db.prepare('DELETE FROM member_extra_debt_payments WHERE payment_id = ?').run(paymentId)
  })()
}
