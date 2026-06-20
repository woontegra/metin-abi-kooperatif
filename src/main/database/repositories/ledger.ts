import { getDatabase } from '../index'
import { LEDGER_ACTIVE, LEDGER_ACTIVE_BARE } from '../ledgerSql'
import { requireSession } from './auth'
import { autoApplyHistoricalInterestForEntry } from './interest'
import type {
  LedgerCanEditResult,
  LedgerEntry,
  LedgerListFilters,
  LedgerListItem,
  InterestGroupDetail,
  ManualLedgerCreateResult,
  ManualLedgerDeleteResult,
  ManualLedgerEntryPayload,
  ManualLedgerEntryType
} from '../../../shared/types'

const EPSILON = 0.005

const MANUAL_ENTRY_TYPES: ManualLedgerEntryType[] = [
  'Devreden Bakiye',
  'Geçmiş Aidat Borcu',
  'Aidat Borcu',
  'Ek Aidat',
  'İhtar Ücreti',
  'Masraf',
  'Düzeltme Borç',
  'Düzeltme Alacak',
  'Özel Tahakkuk',
  'Diğer'
]

const EXPENSE_ENTRY_TYPES: ManualLedgerEntryType[] = ['İhtar Ücreti', 'Masraf']

const AIDAT_DEBT_TYPES: Array<ManualLedgerEntryType | 'Aidat Borcu'> = [
  'Geçmiş Aidat Borcu',
  'Aidat Borcu'
]

const DELETABLE_MANUAL_DEBT_TYPES = new Set<string>(['Geçmiş Aidat Borcu', 'Aidat Borcu'])

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function resolveInterestEligible(entryType: ManualLedgerEntryType | 'Aidat Borcu'): number {
  return entryType === 'Geçmiş Aidat Borcu' || entryType === 'Aidat Borcu' ? 1 : 0
}

function validateManualPayload(payload: ManualLedgerEntryPayload): {
  debit: number
  credit: number
  description: string | null
  due_date: string | null
  is_interest_eligible: number
  entry_type: ManualLedgerEntryType | 'Aidat Borcu'
  related_ledger_entry_id: number | null
} {
  if (!MANUAL_ENTRY_TYPES.includes(payload.entry_type) && payload.entry_type !== 'Aidat Borcu') {
    throw new Error('Geçersiz işlem türü')
  }

  const debit = roundMoney(Number(payload.debit) || 0)
  const credit = roundMoney(Number(payload.credit) || 0)
  const description = payload.description?.trim() || null
  const dueDate = payload.due_date?.trim() || null
  const relatedLedgerEntryId = payload.related_ledger_entry_id ?? null

  if (debit > EPSILON && credit > EPSILON) {
    throw new Error('Borç ve alacak tutarı aynı anda girilemez')
  }

  if (debit <= EPSILON && credit <= EPSILON) {
    throw new Error('Borç veya alacak tutarından en az biri girilmelidir')
  }

  if (debit < 0 || credit < 0) {
    throw new Error('Tutar sıfırdan küçük olamaz')
  }

  if (!payload.entry_date?.trim()) {
    throw new Error('İşlem tarihi zorunludur')
  }

  if (EXPENSE_ENTRY_TYPES.includes(payload.entry_type)) {
    if (debit <= EPSILON) {
      throw new Error(`${payload.entry_type} için borç tutarı zorunludur`)
    }
    if (!relatedLedgerEntryId) {
      throw new Error(`${payload.entry_type} için ilgili borç seçilmelidir`)
    }
    const db = getDatabase()
    const parent = db
      .prepare(
        `SELECT id FROM ledger_entries WHERE id = ? AND partner_id = ? AND COALESCE(is_deleted, 0) = 0`
      )
      .get(relatedLedgerEntryId, payload.partner_id) as { id: number } | undefined
    if (!parent) {
      throw new Error('İlgili borç kaydı bulunamadı')
    }
  }

  if (AIDAT_DEBT_TYPES.includes(payload.entry_type)) {
    if (credit > EPSILON) {
      throw new Error('Geçmiş aidat borcu yalnızca borç tutarı ile girilebilir')
    }
    if (debit <= EPSILON) {
      throw new Error('Geçmiş aidat borcu için borç tutarı zorunludur')
    }
    if (payload.period_month == null || payload.period_month === undefined) {
      throw new Error('Geçmiş aidat borcu için dönem ayı zorunludur')
    }
    if (payload.period_year == null || payload.period_year === undefined) {
      throw new Error('Geçmiş aidat borcu için dönem yılı zorunludur')
    }
    if (!dueDate) {
      throw new Error('Aidat borcu için son ödeme tarihi zorunludur')
    }
  }

  if (payload.period_month != null && payload.period_month !== undefined) {
    const month = Number(payload.period_month)
    if (month < 1 || month > 12) {
      throw new Error('Geçersiz dönem ayı')
    }
  }

  if (payload.period_year != null && payload.period_year !== undefined) {
    const year = Number(payload.period_year)
    if (year < 2000 || year > 2100) {
      throw new Error('Geçersiz dönem yılı')
    }
  }

  return {
    debit,
    credit,
    description,
    due_date: dueDate,
    is_interest_eligible: resolveInterestEligible(payload.entry_type),
    entry_type: payload.entry_type,
    related_ledger_entry_id: EXPENSE_ENTRY_TYPES.includes(payload.entry_type)
      ? relatedLedgerEntryId
      : null
  }
}

function getLedgerEntryById(id: number, includeDeleted = false): LedgerEntry | undefined {
  const db = getDatabase()
  const deletedClause = includeDeleted ? '' : ' AND COALESCE(is_deleted, 0) = 0'
  return db
    .prepare(`SELECT * FROM ledger_entries WHERE id = ?${deletedClause}`)
    .get(id) as LedgerEntry | undefined
}

function countPaymentAllocations(entryId: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT COUNT(*) AS count
      FROM payment_allocations pa
      INNER JOIN payments pay ON pay.id = pa.payment_id
      WHERE pa.debit_ledger_entry_id = ?
        AND COALESCE(pay.is_cancelled, 0) = 0
    `
    )
    .get(entryId) as { count: number }
  return row.count
}

function countRelatedInterest(entryId: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT COUNT(*) AS count
      FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(entryId) as { count: number }
  return row.count
}

function countPaymentAllocationsForDebtTree(debtEntryId: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT COUNT(*) AS count
      FROM payment_allocations pa
      INNER JOIN payments pay ON pay.id = pa.payment_id
      INNER JOIN ledger_entries le ON le.id = pa.debit_ledger_entry_id
      WHERE COALESCE(pay.is_cancelled, 0) = 0
        AND COALESCE(le.is_deleted, 0) = 0
        AND (
          le.id = ?
          OR (
            le.entry_type = 'Gecikme Faizi'
            AND le.related_ledger_entry_id = ?
          )
        )
    `
    )
    .get(debtEntryId, debtEntryId) as { count: number }
  return row.count
}

export function getManualDebtDeletePermission(entryId: number): LedgerCanEditResult {
  const entry = getLedgerEntryById(entryId)

  if (!entry || entry.is_deleted === 1) {
    return { can_edit: false, can_delete: false, is_manual: false, message: 'Kayıt bulunamadı' }
  }

  const isManual = entry.source_type === 'manual'
  if (!isManual) {
    return { can_edit: false, can_delete: false, is_manual: false, message: 'Sistem kaydı' }
  }

  const isDeletableDebt = DELETABLE_MANUAL_DEBT_TYPES.has(entry.entry_type)
  if (!isDeletableDebt) {
    return {
      can_edit: true,
      can_delete: false,
      is_manual: true,
      message: 'Bu kayıt türü silinemez'
    }
  }

  if (countPaymentAllocationsForDebtTree(entryId) > 0) {
    return {
      can_edit: true,
      can_delete: false,
      is_manual: true,
      message:
        'Bu borca ödeme işlendiği için silinemez. Önce ilgili ödemeyi silmeniz gerekir.'
    }
  }

  return {
    can_edit: true,
    can_delete: true,
    is_manual: true,
    message: null
  }
}

export function canEditEntry(entryId: number): LedgerCanEditResult {
  const deletePermission = getManualDebtDeletePermission(entryId)
  if (!deletePermission.is_manual && deletePermission.message === 'Kayıt bulunamadı') {
    return deletePermission
  }

  const db = getDatabase()
  const entry = db.prepare('SELECT * FROM ledger_entries WHERE id = ?').get(entryId) as
    | LedgerEntry
    | undefined

  if (!entry || entry.is_deleted === 1) {
    return { can_edit: false, can_delete: false, is_manual: false, message: 'Kayıt bulunamadı' }
  }

  if (entry.source_type !== 'manual') {
    return { can_edit: false, can_delete: false, is_manual: false, message: 'Sistem kaydı' }
  }

  return {
    can_edit: true,
    can_delete: deletePermission.can_delete,
    is_manual: true,
    message: deletePermission.can_delete ? null : deletePermission.message
  }
}

export function getLedgerEntriesByPartner(partnerId: number): LedgerEntry[] {
  const db = getDatabase()
  const entries = db
    .prepare(
      `
      SELECT *
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND ${LEDGER_ACTIVE}
      ORDER BY entry_date ASC, id ASC
    `
    )
    .all(partnerId) as LedgerEntry[]

  let runningBalance = 0
  return entries.map((entry) => {
    runningBalance += entry.debit - entry.credit
    return { ...entry, running_balance: runningBalance }
  })
}

export function getInterestEntriesByPartner(partnerId: number): LedgerEntry[] {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT *
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND le.entry_type = 'Gecikme Faizi'
        AND ${LEDGER_ACTIVE}
      ORDER BY entry_date DESC, id DESC
    `
    )
    .all(partnerId) as LedgerEntry[]
}

export function getPartnerBalance(partnerId: number): number {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT COALESCE(SUM(debit - credit), 0) as balance
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND ${LEDGER_ACTIVE}
    `
    )
    .get(partnerId) as { balance: number }

  return row.balance
}

export function createManualEntry(payload: ManualLedgerEntryPayload): ManualLedgerCreateResult {
  requireSession()

  const db = getDatabase()
  const partner = db.prepare('SELECT id FROM partners WHERE id = ?').get(payload.partner_id)
  if (!partner) throw new Error('Ortak bulunamadı')

  const { debit, credit, description, due_date, is_interest_eligible, related_ledger_entry_id } =
    validateManualPayload(payload)

  const result = db
    .prepare(
      `
      INSERT INTO ledger_entries (
        partner_id, entry_date, entry_type, description, debit, credit,
        period_year, period_month, due_date, source_type, is_interest_eligible,
        related_ledger_entry_id
      ) VALUES (
        @partner_id, @entry_date, @entry_type, @description, @debit, @credit,
        @period_year, @period_month, @due_date, 'manual', @is_interest_eligible,
        @related_ledger_entry_id
      )
    `
    )
    .run({
      partner_id: payload.partner_id,
      entry_date: payload.entry_date.trim(),
      entry_type: payload.entry_type,
      description,
      debit,
      credit,
      period_year: payload.period_year ?? null,
      period_month: payload.period_month ?? null,
      due_date,
      is_interest_eligible,
      related_ledger_entry_id
    })

  const entry = getLedgerEntryById(Number(result.lastInsertRowid))
  if (!entry) throw new Error('Cari hareket kaydedilemedi')

  const interestResult = autoApplyHistoricalInterestForEntry(entry.id, entry.partner_id)
  const message =
    interestResult.message || 'Hareket kaydedildi.'

  return {
    entry,
    message,
    interest_applied: interestResult.applied
  }
}

export function updateManualEntry(
  entryId: number,
  payload: ManualLedgerEntryPayload
): LedgerEntry {
  requireSession()

  const permissions = canEditEntry(entryId)
  if (!permissions.can_edit) {
    throw new Error(permissions.message ?? 'Bu kayıt düzenlenemez')
  }

  const existing = getLedgerEntryById(entryId, true)
  if (!existing) throw new Error('Cari hareket bulunamadı')

  if (existing.partner_id !== payload.partner_id) {
    throw new Error('Manuel kayıt başka ortağa taşınamaz')
  }

  const validated = validateManualPayload(payload)
  const allocationCount = countPaymentAllocations(entryId)

  if (allocationCount > 0) {
    const amountChanged =
      Math.abs(validated.debit - existing.debit) > EPSILON ||
      Math.abs(validated.credit - existing.credit) > EPSILON ||
      existing.entry_type !== payload.entry_type

    if (amountChanged) {
      throw new Error(
        'Bu kayda ödeme tahsisi yapılmış. Tutar veya işlem türü değiştirilemez; yalnızca tarih, dönem ve açıklama güncellenebilir.'
      )
    }
  }

  const db = getDatabase()
  db.prepare(
    `
    UPDATE ledger_entries SET
      entry_date = @entry_date,
      entry_type = @entry_type,
      description = @description,
      debit = @debit,
      credit = @credit,
      period_year = @period_year,
      period_month = @period_month,
      due_date = @due_date,
      is_interest_eligible = @is_interest_eligible,
      related_ledger_entry_id = @related_ledger_entry_id
    WHERE id = @id
  `
  ).run({
    id: entryId,
    entry_date: payload.entry_date.trim(),
    entry_type: payload.entry_type,
    description: validated.description,
    debit: validated.debit,
    credit: validated.credit,
    period_year: payload.period_year ?? null,
    period_month: payload.period_month ?? null,
    due_date: validated.due_date,
    is_interest_eligible: validated.is_interest_eligible,
    related_ledger_entry_id: validated.related_ledger_entry_id
  })

  const entry = getLedgerEntryById(entryId)
  if (!entry) throw new Error('Güncellenen kayıt okunamadı')
  return entry
}

export function deleteManualEntry(
  entryId: number,
  deletedReason?: string | null
): ManualLedgerDeleteResult {
  requireSession()

  const permission = getManualDebtDeletePermission(entryId)
  if (!permission.can_delete) {
    throw new Error(permission.message ?? 'Bu kayıt silinemez')
  }

  const db = getDatabase()
  const reason = deletedReason?.trim() || 'Manuel borç silindi'

  const interestCountRow = db
    .prepare(
      `
      SELECT COUNT(*) AS count
      FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND COALESCE(is_deleted, 0) = 0
    `
    )
    .get(entryId) as { count: number }

  const deletedCount = db.transaction(() => {
    const softDeleteInterest = db.prepare(`
      UPDATE ledger_entries SET
        is_deleted = 1,
        deleted_at = datetime('now', 'localtime'),
        deleted_reason = @reason
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = @id
        AND COALESCE(is_deleted, 0) = 0
    `)

    const softDeletePrincipal = db.prepare(`
      UPDATE ledger_entries SET
        is_deleted = 1,
        deleted_at = datetime('now', 'localtime'),
        deleted_reason = @reason
      WHERE id = @id
        AND source_type = 'manual'
        AND COALESCE(is_deleted, 0) = 0
    `)

    softDeleteInterest.run({ id: entryId, reason })
    const principalResult = softDeletePrincipal.run({ id: entryId, reason })
    return principalResult.changes
  })()

  if (deletedCount === 0) {
    throw new Error('Cari hareket silinemedi')
  }

  return {
    deleted_entry_id: entryId,
    deleted_interest_count: interestCountRow.count,
    message: 'Borç kaydı ve bağlı faizleri silindi.'
  }
}

export function listAllLedgerEntries(filters: LedgerListFilters = {}): LedgerListItem[] {
  const db = getDatabase()
  let sql = `
    SELECT
      le.id,
      le.partner_id,
      p.partner_no,
      p.full_name,
      le.entry_date,
      le.entry_type,
      le.period_year,
      le.period_month,
      le.description,
      le.debit,
      le.credit,
      le.due_date,
      le.is_interest_eligible,
      le.source_type,
      le.related_ledger_entry_id,
      le.created_at
    FROM ledger_entries le
    INNER JOIN partners p ON p.id = le.partner_id
    WHERE ${LEDGER_ACTIVE}
  `
  const params: Record<string, unknown> = {}

  if (filters.partner_id) {
    sql += ' AND le.partner_id = @partner_id'
    params.partner_id = filters.partner_id
  }

  if (filters.search?.trim()) {
    sql += ` AND (p.partner_no LIKE @search OR p.full_name LIKE @search OR le.description LIKE @search)`
    params.search = `%${filters.search.trim()}%`
  }

  if (filters.date_from) {
    sql += ' AND le.entry_date >= @date_from'
    params.date_from = filters.date_from
  }

  if (filters.date_to) {
    sql += ' AND le.entry_date <= @date_to'
    params.date_to = filters.date_to
  }

  if (filters.entry_type) {
    sql += ' AND le.entry_type = @entry_type'
    params.entry_type = filters.entry_type
  }

  if (filters.direction === 'debit') {
    sql += ' AND le.debit > 0'
  } else if (filters.direction === 'credit') {
    sql += ' AND le.credit > 0'
  }

  sql += ' ORDER BY le.entry_date DESC, le.id DESC'

  return db.prepare(sql).all(params) as LedgerListItem[]
}

export function getInterestGroupDetail(relatedLedgerEntryId: number): InterestGroupDetail {
  const db = getDatabase()

  const parent = db
    .prepare(`SELECT * FROM ledger_entries WHERE id = ? AND ${LEDGER_ACTIVE_BARE}`)
    .get(relatedLedgerEntryId) as LedgerEntry | undefined

  const interestEntries = db
    .prepare(
      `
      SELECT *
      FROM ledger_entries
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id = ?
        AND ${LEDGER_ACTIVE_BARE}
      ORDER BY period_year ASC, period_month ASC, id ASC
    `
    )
    .all(relatedLedgerEntryId) as LedgerEntry[]

  if (interestEntries.length === 0 && !parent) {
    throw new Error('Faiz grubu bulunamadı')
  }

  const sample = interestEntries[0] ?? parent
  if (!sample) throw new Error('Faiz grubu bulunamadı')

  const partnerRow = db
    .prepare('SELECT partner_no, full_name FROM partners WHERE id = ?')
    .get(sample.partner_id) as { partner_no: string; full_name: string } | undefined

  const totalInterest = Math.round(interestEntries.reduce((sum, row) => sum + row.debit, 0) * 100) / 100

  return {
    parent: parent ?? null,
    interest_entries: interestEntries,
    partner_id: sample.partner_id,
    partner_no: partnerRow?.partner_no ?? '',
    full_name: partnerRow?.full_name ?? '',
    total_interest: totalInterest
  }
}

export function getManualEntryTypes(): ManualLedgerEntryType[] {
  return [...MANUAL_ENTRY_TYPES]
}

export function listOpenPrincipalDebts(partnerId: number): Array<{
  id: number
  entry_type: string
  period_year: number | null
  period_month: number | null
  description: string | null
  debit: number
}> {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT le.id, le.entry_type, le.period_year, le.period_month, le.description, le.debit
      FROM ledger_entries le
      WHERE le.partner_id = ?
        AND le.debit > 0
        AND ${LEDGER_ACTIVE}
        AND le.entry_type IN ('Geçmiş Aidat Borcu', 'Aidat Borcu')
      ORDER BY le.period_year, le.period_month, le.entry_date, le.id
    `
    )
    .all(partnerId) as Array<{
    id: number
    entry_type: string
    period_year: number | null
    period_month: number | null
    description: string | null
    debit: number
  }>
}
