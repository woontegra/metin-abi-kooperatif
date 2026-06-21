import { DEFAULT_COOPERATIVE_NAME } from '../../../shared/branding'
import { getSettings } from './settings'
import * as paymentsRepo from './payments'
import * as partnersRepo from './partners'
import * as reportsRepo from './reports'
import { partnerDebtSchedule } from './partnerDebtSchedule'
import { getMemberDebtTable } from './memberDebtTable'
import type {
  CooperativeInfo,
  MemberDebtTablePdfData,
  PartnerDebtScheduleFilters,
  PartnerDebtSchedulePdfData,
  PartnerLedgerFilters,
  PartnerLedgerPdfData,
  PaymentReceiptData
} from '../../../shared/types'

export function getCooperativeInfo(): CooperativeInfo {
  const s = getSettings()
  return {
    name: s.cooperative_name?.trim() || DEFAULT_COOPERATIVE_NAME,
    address: s.cooperative_address?.trim() || '',
    phone: s.cooperative_phone?.trim() || '',
    email: s.cooperative_email?.trim() || '',
    authorized_person: s.authorized_person?.trim() || ''
  }
}

export function getPaymentReceiptData(paymentId: number): PaymentReceiptData {
  const detail = paymentsRepo.getPaymentDetail(paymentId)
  const partner = partnersRepo.getPartnerById(detail.payment.partner_id)

  return {
    cooperative: getCooperativeInfo(),
    payment: detail.payment,
    partner_phone: partner?.phone ?? null,
    allocations: detail.allocations,
    issue_date: new Date().toISOString().slice(0, 10)
  }
}

export function getPartnerLedgerPdfData(filters: PartnerLedgerFilters): PartnerLedgerPdfData {
  if (!filters.partner_id) throw new Error('Ortak seçilmedi')

  const partner = partnersRepo.getPartnerById(filters.partner_id)
  if (!partner) throw new Error('Ortak bulunamadı')

  const ledger = reportsRepo.partnerLedger(filters)
  const totalDebit = ledger.rows.reduce((sum, row) => sum + row.debit, 0)
  const totalCredit = ledger.rows.reduce((sum, row) => sum + row.credit, 0)
  const currentBalance =
    ledger.rows.length > 0 ? ledger.rows[ledger.rows.length - 1].running_balance : 0

  return {
    cooperative: getCooperativeInfo(),
    partner: {
      partner_no: partner.partner_no,
      full_name: partner.full_name,
      phone: partner.phone,
      email: partner.email,
      address: partner.address
    },
    filters: {
      date_from: filters.date_from ?? '',
      date_to: filters.date_to ?? '',
      entry_type: filters.entry_type ?? ''
    },
    rows: ledger.rows,
    totals: {
      total_debit: totalDebit,
      total_credit: totalCredit,
      current_balance: currentBalance
    },
    issue_date: new Date().toISOString().slice(0, 10)
  }
}

export function getPartnerDebtSchedulePdfData(
  filters: PartnerDebtScheduleFilters
): PartnerDebtSchedulePdfData {
  const partner = partnersRepo.getPartnerById(filters.partner_id)
  if (!partner) throw new Error('Ortak bulunamadı')

  return {
    cooperative: getCooperativeInfo(),
    partner: {
      partner_no: partner.partner_no,
      full_name: partner.full_name,
      phone: partner.phone,
      email: partner.email,
      address: partner.address
    },
    report: partnerDebtSchedule(filters),
    issue_date: new Date().toISOString().slice(0, 10)
  }
}

export function getMemberDebtTablePdfData(partnerId: number): MemberDebtTablePdfData {
  const partner = partnersRepo.getPartnerById(partnerId)
  if (!partner) throw new Error('Üye bulunamadı')

  return {
    cooperative: getCooperativeInfo(),
    partner: {
      partner_no: partner.partner_no,
      full_name: partner.full_name
    },
    report: getMemberDebtTable(partnerId),
    issue_date: new Date().toISOString().slice(0, 10)
  }
}
