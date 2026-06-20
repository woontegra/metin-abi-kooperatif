import { getDatabase } from '../index'
import { requireAdmin } from './auth'
import { createPartner } from './partners'
import { createPayment } from './payments'
import { createPolicy, getActivePolicy } from './interest'
import { buildInterestEntryDescription } from '../interestDescription'
import { updateSettings } from './settings'
import type { DemoDataResult, DemoDataStatus } from '../../../shared/types'

export const DEMO_MARKER = '[DEMO]'

const DEMO_YEAR = 2026
const DEMO_AMOUNT = 500
const DEMO_MONTHS = [1, 2, 3] as const

interface DemoPartnerSpec {
  partner_no: string
  full_name: string
  tax_id: string
  phone: string
  email: string
  address: string
  city: string
  district: string
  is_active: number
  paymentPlan: 'full' | 'partial' | 'none' | 'inactive'
}

const DEMO_PARTNERS: DemoPartnerSpec[] = [
  {
    partner_no: 'D001',
    full_name: 'Ahmet Yılmaz',
    tax_id: '11111111111',
    phone: '0532 100 0001',
    email: 'ahmet.demo@ornek.com',
    address: 'Atatürk Cad. No:12',
    city: 'İstanbul',
    district: 'Kadıköy',
    is_active: 1,
    paymentPlan: 'full'
  },
  {
    partner_no: 'D002',
    full_name: 'Ayşe Kaya',
    tax_id: '12222222222',
    phone: '0533 200 0002',
    email: 'ayse.demo@ornek.com',
    address: 'Cumhuriyet Sok. No:5',
    city: 'Ankara',
    district: 'Çankaya',
    is_active: 1,
    paymentPlan: 'partial'
  },
  {
    partner_no: 'D003',
    full_name: 'Mehmet Demir',
    tax_id: '13333333333',
    phone: '0534 300 0003',
    email: 'mehmet.demo@ornek.com',
    address: 'İnönü Bulvarı No:88',
    city: 'İzmir',
    district: 'Konak',
    is_active: 1,
    paymentPlan: 'none'
  },
  {
    partner_no: 'D004',
    full_name: 'Fatma Çelik',
    tax_id: '14444444444',
    phone: '0535 400 0004',
    email: 'fatma.demo@ornek.com',
    address: 'Gül Sok. No:3',
    city: 'Bursa',
    district: 'Nilüfer',
    is_active: 1,
    paymentPlan: 'partial'
  },
  {
    partner_no: 'D005',
    full_name: 'Ali Öztürk',
    tax_id: '15555555555',
    phone: '0536 500 0005',
    email: 'ali.demo@ornek.com',
    address: 'Lale Cad. No:21',
    city: 'Antalya',
    district: 'Muratpaşa',
    is_active: 1,
    paymentPlan: 'full'
  },
  {
    partner_no: 'D006',
    full_name: 'Zeynep Arslan',
    tax_id: '16666666666',
    phone: '0537 600 0006',
    email: 'zeynep.demo@ornek.com',
    address: 'Menekşe Sok. No:9',
    city: 'Adana',
    district: 'Seyhan',
    is_active: 1,
    paymentPlan: 'none'
  },
  {
    partner_no: 'D007',
    full_name: 'Mustafa Koç',
    tax_id: '17777777777',
    phone: '0538 700 0007',
    email: 'mustafa.demo@ornek.com',
    address: 'Barış Cad. No:44',
    city: 'Konya',
    district: 'Selçuklu',
    is_active: 1,
    paymentPlan: 'partial'
  },
  {
    partner_no: 'D008',
    full_name: 'Elif Şahin',
    tax_id: '18888888888',
    phone: '0539 800 0008',
    email: 'elif.demo@ornek.com',
    address: 'Papatya Sok. No:7',
    city: 'Trabzon',
    district: 'Ortahisar',
    is_active: 1,
    paymentPlan: 'full'
  },
  {
    partner_no: 'D009',
    full_name: 'Hasan Polat',
    tax_id: '19999999999',
    phone: '0541 900 0009',
    email: 'hasan.demo@ornek.com',
    address: 'Çınar Cad. No:18',
    city: 'Gaziantep',
    district: 'Şahinbey',
    is_active: 0,
    paymentPlan: 'inactive'
  },
  {
    partner_no: 'D010',
    full_name: 'Emine Ak',
    tax_id: '10000000010',
    phone: '0542 000 0010',
    email: 'emine.demo@ornek.com',
    address: 'Karanfil Sok. No:2',
    city: 'Samsun',
    district: 'İlkadım',
    is_active: 0,
    paymentPlan: 'inactive'
  }
]

function demoTag(text: string): string {
  return `${DEMO_MARKER} ${text}`
}

function monthName(month: number): string {
  const names = [
    'Ocak',
    'Şubat',
    'Mart',
    'Nisan',
    'Mayıs',
    'Haziran',
    'Temmuz',
    'Ağustos',
    'Eylül',
    'Ekim',
    'Kasım',
    'Aralık'
  ]
  return names[month - 1] ?? String(month)
}

export function hasDemoData(): boolean {
  const db = getDatabase()
  const row = db
    .prepare(`SELECT COUNT(*) AS count FROM partners WHERE notes LIKE ?`)
    .get(`%${DEMO_MARKER}%`) as { count: number }
  return row.count > 0
}

export function getDemoStatus(): DemoDataStatus {
  const db = getDatabase()
  const partnerRow = db
    .prepare(`SELECT COUNT(*) AS count FROM partners WHERE notes LIKE ?`)
    .get(`%${DEMO_MARKER}%`) as { count: number }

  const accrualRow = db
    .prepare(`SELECT COUNT(*) AS count FROM accruals WHERE description LIKE ?`)
    .get(`%${DEMO_MARKER}%`) as { count: number }

  const paymentRow = db
    .prepare(`SELECT COUNT(*) AS count FROM payments WHERE description LIKE ?`)
    .get(`%${DEMO_MARKER}%`) as { count: number }

  const interestRow = db
    .prepare(`SELECT COUNT(*) AS count FROM interest_runs WHERE description LIKE ?`)
    .get(`%${DEMO_MARKER}%`) as { count: number }

  const backupRow = db
    .prepare(`SELECT COUNT(*) AS count FROM backup_logs WHERE note LIKE ?`)
    .get(`%${DEMO_MARKER}%`) as { count: number }

  return {
    exists: partnerRow.count > 0,
    partner_count: partnerRow.count,
    accrual_count: accrualRow.count,
    payment_count: paymentRow.count,
    interest_run_count: interestRow.count,
    backup_log_count: backupRow.count
  }
}

function ensureDemoInterestPolicy(): void {
  const calculationDate = `${DEMO_YEAR}-04-01`
  if (getActivePolicy(calculationDate)) return

  createPolicy({
    start_date: `${DEMO_YEAR}-01-01`,
    end_date: `${DEMO_YEAR}-12-31`,
    is_active: 1,
    monthly_rate: 5,
    decision_date: `${DEMO_YEAR}-01-15`,
    decision_description: demoTag(`${DEMO_YEAR} demo faiz kararı — Aylık %5`)
  })
}

function insertDemoAccrual(
  partnerId: number,
  periodYear: number,
  periodMonth: number,
  amount: number,
  accrualDate: string,
  dueDate: string
): void {
  const db = getDatabase()
  const description = demoTag(`${monthName(periodMonth)} ${periodYear} aidat tahakkuku`)

  const accrualResult = db
    .prepare(
      `
      INSERT INTO accruals (
        partner_id, period_year, period_month, amount, accrual_date, due_date, description
      ) VALUES (
        @partner_id, @period_year, @period_month, @amount, @accrual_date, @due_date, @description
      )
    `
    )
    .run({
      partner_id: partnerId,
      period_year: periodYear,
      period_month: periodMonth,
      amount,
      accrual_date: accrualDate,
      due_date: dueDate,
      description
    })

  const accrualId = Number(accrualResult.lastInsertRowid)

  db.prepare(
    `
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, source_id, source_type
    ) VALUES (
      @partner_id, @entry_date, 'Aidat Tahakkuku', @description, @amount, 0,
      @period_year, @period_month, @source_id, 'accrual'
    )
  `
  ).run({
    partner_id: partnerId,
    entry_date: accrualDate,
    description,
    amount,
    period_year: periodYear,
    period_month: periodMonth,
    source_id: accrualId
  })
}

function createDemoInterestForPartners(partnerIds: number[], interestPeriodMonth: number): number {
  const db = getDatabase()
  const calculationDate = `${DEMO_YEAR}-${String(interestPeriodMonth).padStart(2, '0')}-01`
  const policy = getActivePolicy(calculationDate)
  if (!policy) throw new Error('Demo faiz politikası oluşturulamadı')

  const placeholders = partnerIds.map(() => '?').join(', ')
  const debts = db
    .prepare(
      `
      SELECT
        le.id AS ledger_entry_id,
        le.partner_id,
        le.period_year AS accrual_period_year,
        le.period_month AS accrual_period_month,
        le.debit AS principal_amount,
        COALESCE((
          SELECT SUM(pa.allocated_amount)
          FROM payment_allocations pa
          INNER JOIN payments pay ON pay.id = pa.payment_id
          WHERE pa.debit_ledger_entry_id = le.id
            AND COALESCE(pay.is_cancelled, 0) = 0
        ), 0) AS paid_amount,
        COALESCE(a.due_date, le.entry_date) AS due_date
      FROM ledger_entries le
      LEFT JOIN accruals a ON le.source_type = 'accrual' AND le.source_id = a.id
      WHERE le.entry_type = 'Aidat Tahakkuku'
        AND le.partner_id IN (${placeholders})
        AND le.description LIKE ?
        AND le.debit > 0
    `
    )
    .all(...partnerIds, `%${DEMO_MARKER}%`) as Array<{
    ledger_entry_id: number
    partner_id: number
    accrual_period_year: number | null
    accrual_period_month: number | null
    principal_amount: number
    paid_amount: number
    due_date: string
  }>

  const applicable = debts
    .map((debt) => {
      const remaining = Math.round((debt.principal_amount - debt.paid_amount) * 100) / 100
      return { ...debt, remaining }
    })
    .filter((debt) => {
      if (debt.remaining <= 0.005 || debt.due_date >= calculationDate) return false
      const existing = db
        .prepare(
          `
          SELECT id FROM ledger_entries
          WHERE entry_type = 'Gecikme Faizi'
            AND related_ledger_entry_id = ?
            AND period_year = ?
            AND period_month = ?
          LIMIT 1
        `
        )
        .get(debt.ledger_entry_id, DEMO_YEAR, interestPeriodMonth)
      return !existing
    })

  if (applicable.length === 0) return 0

  const description = demoTag(`${monthName(interestPeriodMonth)} ${DEMO_YEAR} gecikme faizi`)
  const totalPrincipal = applicable.reduce((sum, row) => sum + row.remaining, 0)
  const totalInterest = applicable.reduce(
    (sum, row) => sum + Math.round(((row.remaining * policy.monthly_rate) / 100) * 100) / 100,
    0
  )
  const partnerIdSet = new Set(applicable.map((row) => row.partner_id))

  const runResult = db
    .prepare(
      `
      INSERT INTO interest_runs (
        period_year, period_month, calculation_date, policy_id, interest_rate,
        total_principal, total_interest, affected_partner_count, description
      ) VALUES (
        @period_year, @period_month, @calculation_date, @policy_id, @interest_rate,
        @total_principal, @total_interest, @affected_partner_count, @description
      )
    `
    )
    .run({
      period_year: DEMO_YEAR,
      period_month: interestPeriodMonth,
      calculation_date: calculationDate,
      policy_id: policy.id,
      interest_rate: policy.monthly_rate,
      total_principal: totalPrincipal,
      total_interest: totalInterest,
      affected_partner_count: partnerIdSet.size,
      description
    })

  const runId = Number(runResult.lastInsertRowid)
  const insertLedger = db.prepare(
    `
    INSERT INTO ledger_entries (
      partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id
    ) VALUES (
      @partner_id, @entry_date, 'Gecikme Faizi', @description, @debit, 0,
      @period_year, @period_month, @interest_rate, @principal_amount, @calculation_date,
      @source_id, 'interest_run', @related_ledger_entry_id
    )
  `
  )

  for (const row of applicable) {
    const interestAmount =
      Math.round(((row.remaining * policy.monthly_rate) / 100) * 100) / 100
    if (interestAmount <= 0) continue

    insertLedger.run({
      partner_id: row.partner_id,
      entry_date: calculationDate,
      description: demoTag(
        buildInterestEntryDescription(
          row.accrual_period_year,
          row.accrual_period_month,
          DEMO_YEAR,
          interestPeriodMonth
        )
      ),
      debit: interestAmount,
      period_year: DEMO_YEAR,
      period_month: interestPeriodMonth,
      interest_rate: policy.monthly_rate,
      principal_amount: row.remaining,
      calculation_date: calculationDate,
      source_id: runId,
      related_ledger_entry_id: row.ledger_entry_id
    })
  }

  return runId
}

function insertDemoBackupLog(): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO backup_logs (type, file_path, file_size, note)
     VALUES ('BACKUP', @file_path, @file_size, @note)`
  ).run({
    file_path: demoTag('demo-yedek-ornegi.katbak'),
    file_size: 0,
    note: demoTag('Demo ortamı için örnek yedek kaydı')
  })
}

function getPaymentAmount(plan: DemoPartnerSpec['paymentPlan'], monthCount: number): number {
  const totalAccrual = DEMO_AMOUNT * monthCount
  switch (plan) {
    case 'full':
      return totalAccrual
    case 'partial':
      return Math.round(totalAccrual * 0.35)
    case 'none':
    case 'inactive':
      return 0
    default:
      return 0
  }
}

export function createDemoData(): DemoDataResult {
  requireAdmin()

  if (hasDemoData()) {
    throw new Error(
      'Demo veri zaten oluşturulmuş. Mevcut gerçek verileriniz korunur; tekrar oluşturulamaz.'
    )
  }

  const db = getDatabase()
  const createdPartnerIds: number[] = []
  let accrualCount = 0
  let paymentCount = 0

  ensureDemoInterestPolicy()

  for (const spec of DEMO_PARTNERS) {
    const existing = db.prepare('SELECT id FROM partners WHERE partner_no = ?').get(spec.partner_no)
    if (existing) {
      throw new Error(`${spec.partner_no} numaralı ortak zaten mevcut. Demo veri oluşturulamadı.`)
    }

    const partner = createPartner({
      partner_no: spec.partner_no,
      full_name: spec.full_name,
      tax_id: spec.tax_id,
      phone: spec.phone,
      email: spec.email,
      address: spec.address,
      city: spec.city,
      district: spec.district,
      join_date: `${DEMO_YEAR}-01-01`,
      is_active: spec.is_active,
      opening_balance: 0,
      notes: demoTag('Demo ortak kaydı')
    })

    createdPartnerIds.push(partner.id)

    if (spec.is_active !== 1) continue

    for (const month of DEMO_MONTHS) {
      const accrualDate = `${DEMO_YEAR}-${String(month).padStart(2, '0')}-01`
      const dueDate = `${DEMO_YEAR}-${String(month).padStart(2, '0')}-15`
      insertDemoAccrual(partner.id, DEMO_YEAR, month, DEMO_AMOUNT, accrualDate, dueDate)
      accrualCount++
    }
  }

  for (const spec of DEMO_PARTNERS) {
    if (spec.paymentPlan === 'none' || spec.paymentPlan === 'inactive') continue

    const partner = db
      .prepare('SELECT id FROM partners WHERE partner_no = ?')
      .get(spec.partner_no) as { id: number }
    const amount = getPaymentAmount(spec.paymentPlan, DEMO_MONTHS.length)
    if (amount <= 0) continue

    createPayment({
      partner_id: partner.id,
      payment_date: `${DEMO_YEAR}-03-20`,
      amount,
      payment_method: spec.paymentPlan === 'full' ? 'Banka' : 'Nakit',
      receipt_no: demoTag(`MK-${spec.partner_no}`),
      description: demoTag(`${spec.full_name} demo tahsilat`)
    })
    paymentCount++
  }

  const interestPartnerIds = createdPartnerIds.filter(
    (_, index) => DEMO_PARTNERS[index].is_active === 1
  )
  const interestRunIdApril = createDemoInterestForPartners(interestPartnerIds, 4)
  const interestRunIdMay = createDemoInterestForPartners(interestPartnerIds, 5)
  const interestRunCount = (interestRunIdApril > 0 ? 1 : 0) + (interestRunIdMay > 0 ? 1 : 0)

  insertDemoBackupLog()

  updateSettings({
    active_period_month: '4',
    active_period_year: String(DEMO_YEAR)
  })

  return {
    partner_count: DEMO_PARTNERS.length,
    accrual_count: accrualCount,
    payment_count: paymentCount,
    interest_run_count: interestRunCount,
    backup_log_count: 1,
    message:
      'Demo veri oluşturuldu: 10 ortak, 2026 yılı tahakkuk/tahsilat örnekleri, faiz ve yedek kaydı eklendi.'
  }
}
