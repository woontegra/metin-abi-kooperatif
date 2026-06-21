import { app } from 'electron'
import { getDatabase, getDatabasePath } from '../index'
import type {
  AccrualSettingsPayload,
  ActivePeriod,
  AppSettingsAll,
  DashboardStats,
  DataInfo,
  GeneralSettingsPayload,
  Settings,
  SimpleSettingsPayload
} from '../../../shared/types'

const SETTING_KEYS = [
  'cooperative_name',
  'cooperative_address',
  'cooperative_phone',
  'cooperative_email',
  'authorized_person',
  'cooperative_city',
  'cooperative_district',
  'cooperative_tax_id',
  'cooperative_description',
  'default_monthly_dues',
  'last_payment_day',
  'default_accrual_description',
  'active_period_month',
  'active_period_year',
  'backup_folder',
  'last_backup_date',
  'last_backup_file',
  'monthly_interest_rate',
  'use_end_of_month_due'
] as const

function readSettingsMap(): Record<string, string> {
  const db = getDatabase()
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string
    value: string
  }>
  return Object.fromEntries(rows.map((r) => [r.key, r.value]))
}

function writeSettings(partial: Record<string, string>): void {
  const db = getDatabase()
  const update = db.prepare(
    'INSERT INTO settings (key, value) VALUES (@key, @value) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  )

  const transaction = db.transaction(() => {
    for (const [key, value] of Object.entries(partial)) {
      if (SETTING_KEYS.includes(key as (typeof SETTING_KEYS)[number])) {
        update.run({ key, value: value ?? '' })
      }
    }
  })

  transaction()
}

export function getSettings(): Settings {
  const map = readSettingsMap()
  const settings = {} as Settings

  for (const key of SETTING_KEYS) {
    settings[key] = map[key] ?? ''
  }

  return settings
}

export function getAllSettings(): AppSettingsAll {
  const s = getSettings()
  return {
    general: {
      cooperative_name: s.cooperative_name,
      authorized_person: s.authorized_person,
      phone: s.cooperative_phone,
      email: s.cooperative_email,
      address: s.cooperative_address,
      city: s.cooperative_city,
      district: s.cooperative_district,
      tax_id: s.cooperative_tax_id,
      description: s.cooperative_description
    },
    accrual: {
      default_monthly_dues: s.default_monthly_dues,
      last_payment_day: s.last_payment_day,
      default_accrual_description: s.default_accrual_description,
      active_period_month: s.active_period_month,
      active_period_year: s.active_period_year
    },
    backup_folder: s.backup_folder,
    last_backup_date: s.last_backup_date
  }
}

export function updateGeneral(payload: GeneralSettingsPayload): AppSettingsAll {
  writeSettings({
    cooperative_name: payload.cooperative_name?.trim() ?? '',
    authorized_person: payload.authorized_person?.trim() ?? '',
    cooperative_phone: payload.phone?.trim() ?? '',
    cooperative_email: payload.email?.trim() ?? '',
    cooperative_address: payload.address?.trim() ?? '',
    cooperative_city: payload.city?.trim() ?? '',
    cooperative_district: payload.district?.trim() ?? '',
    cooperative_tax_id: payload.tax_id?.trim() ?? '',
    cooperative_description: payload.description?.trim() ?? ''
  })
  return getAllSettings()
}

export function updateAccrualSettings(payload: AccrualSettingsPayload): AppSettingsAll {
  writeSettings({
    default_monthly_dues: payload.default_monthly_dues?.trim() ?? '0',
    last_payment_day: payload.last_payment_day?.trim() ?? '15',
    default_accrual_description: payload.default_accrual_description?.trim() ?? '',
    active_period_month: payload.active_period_month?.trim() ?? '',
    active_period_year: payload.active_period_year?.trim() ?? ''
  })
  return getAllSettings()
}

export function updateSettings(partial: Partial<Settings>): Settings {
  const filtered: Record<string, string> = {}
  for (const [key, value] of Object.entries(partial)) {
    if (SETTING_KEYS.includes(key as (typeof SETTING_KEYS)[number])) {
      filtered[key] = value ?? ''
    }
  }
  writeSettings(filtered)
  return getSettings()
}

export function getDataInfo(): DataInfo {
  const s = getSettings()
  return {
    database_path: getDatabasePath(),
    user_data_path: app.getPath('userData'),
    last_backup_date: s.last_backup_date || 'Henüz yedek alınmadı',
    last_backup_file: s.last_backup_file || '—'
  }
}

export function getActivePeriod(): ActivePeriod {
  const s = getSettings()
  const now = new Date()
  const year = Number(s.active_period_year) || now.getFullYear()
  const month = Number(s.active_period_month) || now.getMonth() + 1
  return { year, month }
}

export function getDashboardStats(): DashboardStats {
  const db = getDatabase()
  const { year, month } = getActivePeriod()
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`

  const partnerStats = db
    .prepare(
      `
      SELECT
        COUNT(*) as total_partners,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active_partners
      FROM partners
    `
    )
    .get() as { total_partners: number; active_partners: number }

  const receivable = db
    .prepare(
      `
      SELECT COALESCE(SUM(balance), 0) as total
      FROM (
        SELECT COALESCE(SUM(debit - credit), 0) as balance
        FROM ledger_entries
        WHERE COALESCE(is_deleted, 0) = 0
        GROUP BY partner_id
        HAVING balance > 0
      )
    `
    )
    .get() as { total: number }

  const collected = db
    .prepare(
      `
      SELECT COALESCE(SUM(amount), 0) as total
      FROM payments
      WHERE COALESCE(is_cancelled, 0) = 0 AND payment_date LIKE ?
    `
    )
    .get(`${monthPrefix}%`) as { total: number }

  const overdue = db
    .prepare(
      `
      SELECT COUNT(DISTINCT partner_id) as count
      FROM ledger_entries
      WHERE COALESCE(is_deleted, 0) = 0
      GROUP BY partner_id
      HAVING SUM(debit - credit) > 0
    `
    )
    .all() as Array<{ count: number }>

  return {
    total_partners: partnerStats.total_partners,
    active_partners: partnerStats.active_partners,
    total_receivable: receivable.total,
    total_collected_this_month: collected.total,
    overdue_count: overdue.length
  }
}

export function getSimpleSettings(): SimpleSettingsPayload {
  const s = getSettings()
  return {
    cooperative_name: s.cooperative_name?.trim() || '',
    monthly_interest_rate: Number(s.monthly_interest_rate) || 5,
    last_payment_day: Number(s.last_payment_day) || 28,
    use_end_of_month_due: s.use_end_of_month_due !== '0'
  }
}

export function updateSimpleSettings(payload: SimpleSettingsPayload): SimpleSettingsPayload {
  const rate = Number(payload.monthly_interest_rate)
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error('Geçerli bir faiz oranı girin')
  }
  const day = Number(payload.last_payment_day)
  if (!Number.isFinite(day) || day < 1 || day > 28) {
    throw new Error('Son ödeme günü 1-28 arasında olmalıdır')
  }

  writeSettings({
    cooperative_name: payload.cooperative_name?.trim() ?? '',
    monthly_interest_rate: String(rate),
    last_payment_day: String(Math.round(day)),
    use_end_of_month_due: payload.use_end_of_month_due ? '1' : '0'
  })

  return getSimpleSettings()
}
