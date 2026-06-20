import ExcelJS from 'exceljs'
import { dialog, BrowserWindow } from 'electron'
import { getSettings } from '../database/repositories/settings'
import * as reportsRepo from '../database/repositories/reports'
import {
  APP_SUBTITLE,
  DEFAULT_COOPERATIVE_NAME,
  DEVELOPER_CREDIT
} from '../../shared/branding'
import type {
  ReportExportResult,
  ReportFilters,
  ReportType
} from '../../shared/types'

const REPORT_TITLES: Record<ReportType, string> = {
  'general-balance': 'Genel Bakiye Raporu',
  'debtor-partners': 'Borçlu Ortaklar Raporu',
  'non-paying': 'Ödeme Yapmayan Ortaklar Raporu',
  accrual: 'Tahakkuk Raporu',
  payment: 'Tahsilat Raporu',
  interest: 'Faiz Raporu',
  'partner-ledger': 'Ortak Cari Ekstresi',
  'partner-debt-schedule': 'Ortak Borç Cetveli'
}

const FILE_PREFIX: Record<ReportType, string> = {
  'general-balance': 'genel-bakiye-raporu',
  'debtor-partners': 'borclu-ortaklar-raporu',
  'non-paying': 'odeme-yapmayan-ortaklar-raporu',
  accrual: 'tahakkuk-raporu',
  payment: 'tahsilat-raporu',
  interest: 'faiz-raporu',
  'partner-ledger': 'ortak-cari-ekstre',
  'partner-debt-schedule': 'ortak-borc-cetveli'
}

interface ColumnDef {
  header: string
  key: string
  width: number
  money?: boolean
}

function todayFileSuffix(): string {
  return new Date().toISOString().slice(0, 10)
}

function formatFilterLines(reportType: ReportType, filters: ReportFilters): string[] {
  const lines: string[] = []
  const f = filters as Record<string, unknown>

  if (f.is_active === 1) lines.push('Ortak durumu: Aktif')
  else if (f.is_active === 0) lines.push('Ortak durumu: Pasif')
  else if (f.is_active !== undefined) lines.push('Ortak durumu: Tümü')

  if (f.balance_status && f.balance_status !== 'all') {
    lines.push(`Bakiye durumu: ${String(f.balance_status)}`)
  }
  if (f.search) lines.push(`Arama: ${String(f.search)}`)
  if (f.min_balance != null) lines.push(`Minimum bakiye: ${String(f.min_balance)}`)
  if (f.period_month) lines.push(`Ay: ${String(f.period_month)}`)
  if (f.period_year) lines.push(`Yıl: ${String(f.period_year)}`)
  if (f.date_from) lines.push(`Başlangıç: ${String(f.date_from)}`)
  if (f.date_to) lines.push(`Bitiş: ${String(f.date_to)}`)
  if (f.payment_method) lines.push(`Ödeme yöntemi: ${String(f.payment_method)}`)
  if (f.receipt_no) lines.push(`Makbuz no: ${String(f.receipt_no)}`)
  if (f.entry_type) lines.push(`İşlem türü: ${String(f.entry_type)}`)
  if (f.partner_id) lines.push(`Ortak ID: ${String(f.partner_id)}`)

  if (lines.length === 0) lines.push('Filtre: Tüm kayıtlar')
  return lines
}

function getReportData(reportType: ReportType, filters: ReportFilters): {
  columns: ColumnDef[]
  rows: Record<string, unknown>[]
  summaryRows: string[][]
} {
  switch (reportType) {
    case 'general-balance': {
      const data = reportsRepo.generalBalance(filters as never)
      return {
        columns: [
          { header: 'Ortak No', key: 'partner_no', width: 12 },
          { header: 'Ad Soyad / Ünvan', key: 'full_name', width: 28 },
          { header: 'Telefon', key: 'phone', width: 14 },
          { header: 'Toplam Borç', key: 'total_debit', width: 14, money: true },
          { header: 'Toplam Ödeme', key: 'total_payment', width: 14, money: true },
          { header: 'Toplam Faiz', key: 'total_interest', width: 14, money: true },
          { header: 'Güncel Bakiye', key: 'balance', width: 14, money: true },
          { header: 'Durum', key: 'status', width: 12 }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Toplam Ortak', data.summary.total_partners],
          ['Borçlu Ortak', data.summary.debtor_count],
          ['Toplam Borç', data.summary.total_debit],
          ['Toplam Tahsilat', data.summary.total_collected],
          ['Toplam Kalan Bakiye', data.summary.total_remaining]
        ]
      }
    }
    case 'debtor-partners': {
      const data = reportsRepo.debtorPartners(filters as never)
      return {
        columns: [
          { header: 'Ortak No', key: 'partner_no', width: 12 },
          { header: 'Ad Soyad / Ünvan', key: 'full_name', width: 28 },
          { header: 'Telefon', key: 'phone', width: 14 },
          { header: 'E-posta', key: 'email', width: 22 },
          { header: 'Adres', key: 'address', width: 30 },
          { header: 'Güncel Bakiye', key: 'balance', width: 14, money: true },
          { header: 'En Eski Borç Dönemi', key: 'oldest_debt_period', width: 16 },
          { header: 'Son Ödeme Tarihi', key: 'last_payment_date', width: 16 }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Borçlu Ortak Sayısı', data.summary.debtor_count],
          ['Toplam Borç Tutarı', data.summary.total_debt]
        ]
      }
    }
    case 'non-paying': {
      const data = reportsRepo.nonPayingPartners(filters as never)
      return {
        columns: [
          { header: 'Ortak No', key: 'partner_no', width: 12 },
          { header: 'Ad Soyad / Ünvan', key: 'full_name', width: 28 },
          { header: 'Dönem', key: 'period', width: 10 },
          { header: 'Tahakkuk Tutarı', key: 'accrual_amount', width: 14, money: true },
          { header: 'Ödenen', key: 'paid_amount', width: 14, money: true },
          { header: 'Kalan', key: 'remaining_amount', width: 14, money: true },
          { header: 'Son Ödeme Tarihi', key: 'due_date', width: 16 },
          { header: 'Gecikme Durumu', key: 'delay_status', width: 16 }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Tahakkuk Yapılan Ortak', data.summary.accrued_partner_count],
          ['Tam Ödeyen Ortak', data.summary.fully_paid_count],
          ['Eksik/Hiç Ödemeyen', data.summary.unpaid_or_partial_count],
          ['Toplam Kalan Borç', data.summary.total_remaining]
        ]
      }
    }
    case 'accrual': {
      const data = reportsRepo.accrualReport(filters as never)
      return {
        columns: [
          { header: 'Dönem', key: 'period', width: 10 },
          { header: 'Tahakkuk Tarihi', key: 'accrual_date', width: 14 },
          { header: 'Son Ödeme Tarihi', key: 'due_date', width: 14 },
          { header: 'Ortak No', key: 'partner_no', width: 12 },
          { header: 'Ad Soyad / Ünvan', key: 'full_name', width: 28 },
          { header: 'Tutar', key: 'amount', width: 14, money: true },
          { header: 'Açıklama', key: 'description', width: 30 }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Tahakkuk Adedi', data.summary.accrual_count],
          ['Toplam Tahakkuk Tutarı', data.summary.total_amount]
        ]
      }
    }
    case 'payment': {
      const data = reportsRepo.paymentReport(filters as never)
      return {
        columns: [
          { header: 'Ödeme Tarihi', key: 'payment_date', width: 14 },
          { header: 'Ortak No', key: 'partner_no', width: 12 },
          { header: 'Ad Soyad / Ünvan', key: 'full_name', width: 28 },
          { header: 'Ödeme Yöntemi', key: 'payment_method', width: 14 },
          { header: 'Makbuz No', key: 'receipt_no', width: 14 },
          { header: 'Açıklama', key: 'description', width: 26 },
          { header: 'Tutar', key: 'amount', width: 14, money: true }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Toplam Tahsilat', data.summary.total_collected],
          ['Nakit', data.summary.cash_total],
          ['Banka', data.summary.bank_total],
          ['POS', data.summary.pos_total],
          ['Diğer', data.summary.other_total]
        ]
      }
    }
    case 'interest': {
      const data = reportsRepo.interestReport(filters as never)
      return {
        columns: [
          { header: 'Faiz Dönemi', key: 'period', width: 12 },
          { header: 'Hesaplama Tarihi', key: 'calculation_date', width: 14 },
          { header: 'Ortak No', key: 'partner_no', width: 12 },
          { header: 'Ad Soyad / Ünvan', key: 'full_name', width: 28 },
          { header: 'Ana Borç', key: 'principal_amount', width: 14, money: true },
          { header: 'Faiz Oranı (%)', key: 'interest_rate', width: 12 },
          { header: 'Faiz Tutarı', key: 'interest_amount', width: 14, money: true },
          { header: 'Açıklama', key: 'description', width: 26 }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Faiz İşlenen Ortak', data.summary.partner_count],
          ['Toplam Ana Borç', data.summary.total_principal],
          ['Toplam Faiz', data.summary.total_interest]
        ]
      }
    }
    case 'partner-ledger': {
      const data = reportsRepo.partnerLedger(filters as never)
      return {
        columns: [
          { header: 'Tarih', key: 'entry_date', width: 14 },
          { header: 'İşlem Türü', key: 'entry_type', width: 16 },
          { header: 'Dönem', key: 'period', width: 10 },
          { header: 'Açıklama', key: 'description', width: 30 },
          { header: 'Borç', key: 'debit', width: 14, money: true },
          { header: 'Alacak', key: 'credit', width: 14, money: true },
          { header: 'Bakiye', key: 'running_balance', width: 14, money: true }
        ],
        rows: data.rows as unknown as Record<string, unknown>[],
        summaryRows: [
          ['Ortak No', data.partner_no],
          ['Ad Soyad / Ünvan', data.partner_name],
          ['Kayıt Sayısı', data.rows.length]
        ]
      }
    }
    case 'partner-debt-schedule':
      throw new Error('Ortak borç cetveli için özel Excel dışa aktarımını kullanın')
    default:
      throw new Error('Geçersiz rapor türü')
  }
}

async function buildWorkbook(
  reportType: ReportType,
  filters: ReportFilters
): Promise<ExcelJS.Workbook> {
  const settings = getSettings()
  const coopName = settings.cooperative_name?.trim() || DEFAULT_COOPERATIVE_NAME
  const reportTitle = REPORT_TITLES[reportType]
  const { columns, rows, summaryRows } = getReportData(reportType, filters)
  const filterLines = formatFilterLines(reportType, filters)

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Rapor')

  sheet.mergeCells(1, 1, 1, columns.length)
  sheet.getCell(1, 1).value = coopName
  sheet.getCell(1, 1).font = { bold: true, size: 14 }

  sheet.mergeCells(2, 1, 2, columns.length)
  sheet.getCell(2, 1).value = APP_SUBTITLE
  sheet.getCell(2, 1).font = { bold: true, size: 11 }

  sheet.mergeCells(3, 1, 3, columns.length)
  sheet.getCell(3, 1).value = reportTitle
  sheet.getCell(3, 1).font = { bold: true, size: 12 }

  sheet.mergeCells(4, 1, 4, columns.length)
  sheet.getCell(4, 1).value = `Rapor Tarihi: ${new Date().toLocaleString('tr-TR')}`

  let rowIndex = 5
  for (const line of filterLines) {
    sheet.mergeCells(rowIndex, 1, rowIndex, columns.length)
    sheet.getCell(rowIndex, 1).value = line
    rowIndex++
  }

  rowIndex++

  const headerRow = sheet.getRow(rowIndex)
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1)
    cell.value = col.header
    cell.font = { bold: true }
    sheet.getColumn(i + 1).width = col.width
  })
  rowIndex++

  const moneyColIndexes = columns
    .map((col, i) => (col.money ? i + 1 : -1))
    .filter((i) => i > 0)

  for (const row of rows) {
    const dataRow = sheet.getRow(rowIndex)
    columns.forEach((col, i) => {
      const value = row[col.key]
      const cell = dataRow.getCell(i + 1)
      cell.value = value ?? ''
      if (col.money && typeof value === 'number') {
        cell.numFmt = '#,##0.00'
        cell.alignment = { horizontal: 'right' }
      }
    })
    rowIndex++
  }

  rowIndex++
  for (const [label, value] of summaryRows) {
    const summaryRow = sheet.getRow(rowIndex)
    summaryRow.getCell(1).value = label
    summaryRow.getCell(1).font = { bold: true }
    summaryRow.getCell(2).value = value
    if (typeof value === 'number') {
      summaryRow.getCell(2).numFmt = '#,##0.00'
      summaryRow.getCell(2).alignment = { horizontal: 'right' }
    }
    rowIndex++
  }

  rowIndex += 2
  sheet.mergeCells(rowIndex, 1, rowIndex, columns.length)
  sheet.getCell(rowIndex, 1).value = DEVELOPER_CREDIT
  sheet.getCell(rowIndex, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } }

  return workbook
}

export async function exportReportExcel(
  window: BrowserWindow | null,
  reportType: ReportType,
  filters: ReportFilters
): Promise<ReportExportResult> {
  const defaultName = `${FILE_PREFIX[reportType]}-${todayFileSuffix()}.xlsx`
  const saveResult = await dialog.showSaveDialog(window ?? undefined, {
    title: 'Excel Dosyasını Kaydet',
    defaultPath: defaultName,
    filters: [{ name: 'Excel', extensions: ['xlsx'] }]
  })

  if (saveResult.canceled || !saveResult.filePath) {
    throw new Error('Kayıt konumu seçilmedi')
  }

  const workbook = await buildWorkbook(reportType, filters)
  await workbook.xlsx.writeFile(saveResult.filePath)

  return { file_path: saveResult.filePath }
}
