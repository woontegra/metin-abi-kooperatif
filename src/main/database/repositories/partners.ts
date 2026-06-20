import { getDatabase } from '../index'
import type { Partner, PartnerInput, PartnerListFilters } from '../../../shared/types'

const balanceSubquery = `
  COALESCE((
    SELECT SUM(debit - credit)
    FROM ledger_entries le
    WHERE le.partner_id = p.id
      AND COALESCE(le.is_deleted, 0) = 0
  ), 0)
`

export function listPartners(filters: PartnerListFilters = {}): Partner[] {
  const db = getDatabase()
  let sql = `
    SELECT p.*, ${balanceSubquery} AS balance
    FROM partners p
    WHERE 1=1
  `
  const params: Record<string, unknown> = {}

  if (filters.is_active !== undefined && filters.is_active !== null) {
    sql += ' AND p.is_active = @is_active'
    params.is_active = filters.is_active
  }

  if (filters.search) {
    sql += ` AND (
      p.partner_no LIKE @search OR
      p.full_name LIKE @search OR
      p.phone LIKE @search OR
      p.tax_id LIKE @search
    )`
    params.search = `%${filters.search}%`
  }

  sql += ' ORDER BY CAST(p.partner_no AS INTEGER), p.partner_no'

  return db.prepare(sql).all(params) as Partner[]
}

export function getPartnerById(id: number): Partner | undefined {
  const db = getDatabase()
  return db
    .prepare(
      `SELECT p.*, ${balanceSubquery} AS balance FROM partners p WHERE p.id = ?`
    )
    .get(id) as Partner | undefined
}

export function createPartner(input: PartnerInput): Partner {
  const db = getDatabase()

  const insertPartner = db.prepare(`
    INSERT INTO partners (
      partner_no, full_name, tax_id, phone, email, address, city, district,
      join_date, is_active, opening_balance, notes
    ) VALUES (
      @partner_no, @full_name, @tax_id, @phone, @email, @address, @city, @district,
      @join_date, @is_active, @opening_balance, @notes
    )
  `)

  const insertOpeningBalance = db.prepare(`
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit
    ) VALUES (
      @partner_id, @entry_date, 'Devreden Bakiye', @description, @debit, @credit
    )
  `)

  const transaction = db.transaction(() => {
    const result = insertPartner.run({
      partner_no: input.partner_no,
      full_name: input.full_name,
      tax_id: input.tax_id ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      address: input.address ?? null,
      city: input.city ?? null,
      district: input.district ?? null,
      join_date: input.join_date ?? null,
      is_active: input.is_active ?? 1,
      opening_balance: input.opening_balance ?? 0,
      notes: input.notes ?? null
    })

    const partnerId = Number(result.lastInsertRowid)
    const openingBalance = input.opening_balance ?? 0

    if (openingBalance !== 0) {
      insertOpeningBalance.run({
        partner_id: partnerId,
        entry_date: input.join_date ?? new Date().toISOString().slice(0, 10),
        description: 'Devreden bakiye',
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0
      })
    }

    return partnerId
  })

  const partnerId = transaction()
  const partner = getPartnerById(partnerId)
  if (!partner) throw new Error('Ortak oluşturulamadı')
  return partner
}

export function updatePartner(id: number, input: PartnerInput): Partner {
  const db = getDatabase()

  db.prepare(`
    UPDATE partners SET
      partner_no = @partner_no,
      full_name = @full_name,
      tax_id = @tax_id,
      phone = @phone,
      email = @email,
      address = @address,
      city = @city,
      district = @district,
      join_date = @join_date,
      is_active = @is_active,
      opening_balance = @opening_balance,
      notes = @notes,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `).run({
    id,
    partner_no: input.partner_no,
    full_name: input.full_name,
    tax_id: input.tax_id ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    address: input.address ?? null,
    city: input.city ?? null,
    district: input.district ?? null,
    join_date: input.join_date ?? null,
    is_active: input.is_active ?? 1,
    opening_balance: input.opening_balance ?? 0,
    notes: input.notes ?? null
  })

  const partner = getPartnerById(id)
  if (!partner) throw new Error('Ortak bulunamadı')
  return partner
}

export function deactivatePartner(id: number): Partner {
  const partner = getPartnerById(id)
  if (!partner) throw new Error('Ortak bulunamadı')

  return updatePartner(id, {
    ...partner,
    is_active: 0
  })
}

export function getNextPartnerNo(): string {
  const db = getDatabase()
  const row = db
    .prepare(
      `SELECT MAX(CAST(partner_no AS INTEGER)) as max_no FROM partners WHERE partner_no GLOB '[0-9]*'`
    )
    .get() as { max_no: number | null }

  const next = (row.max_no ?? 0) + 1
  return String(next).padStart(4, '0')
}

export function partnerNoExists(partnerNo: string, excludeId?: number): boolean {
  const db = getDatabase()
  const row = excludeId
    ? db
        .prepare('SELECT id FROM partners WHERE partner_no = ? AND id != ?')
        .get(partnerNo, excludeId)
    : db.prepare('SELECT id FROM partners WHERE partner_no = ?').get(partnerNo)

  return !!row
}
