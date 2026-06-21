import ExcelJS from 'exceljs'
import { dialog, BrowserWindow } from 'electron'
import { APP_SUBTITLE } from '../../shared/branding'
import type { ReportExportResult } from '../../shared/types'
import {
  getMemberDebtTableForExport,
  memberDebtTableDefaultFileName
} from './memberDebtTableExportService'

const COLUMN_COUNT = 11
const MONEY_FORMAT = '#,##0.00" ₺"'
const TABLE_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFBBBBBB' } },
  left: { style: 'thin', color: { argb: 'FFBBBBBB' } },
  bottom: { style: 'thin', color: { argb: 'FFBBBBBB' } },
  right: { style: 'thin', color: { argb: 'FFBBBBBB' } }
}
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEEEEEE' }
}
const TOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF5F5F5' }
}
const COLUMN_WIDTHS = [10, 14, 12, 22, 20, 14, 14, 14, 14, 12, 14]

function formatMoney(value: number): number {
  return Math.round(value * 100) / 100
}

function formatReportDateTr(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('tr-TR')
}

function applyTableBorder(cell: ExcelJS.Cell, fill?: ExcelJS.Fill): void {
  cell.border = TABLE_BORDER
  cell.alignment = { ...(cell.alignment ?? {}), vertical: 'top', wrapText: true }
  if (fill) {
    cell.fill = fill
  }
}

function applyMoneyCell(cell: ExcelJS.Cell, value: number, fill?: ExcelJS.Fill): void {
  cell.value = formatMoney(value)
  cell.numFmt = MONEY_FORMAT
  cell.alignment = { horizontal: 'right', vertical: 'top' }
  applyTableBorder(cell, fill)
}

function applyTextCell(
  cell: ExcelJS.Cell,
  value: string | number,
  options?: { bold?: boolean; align?: 'left' | 'right' | 'center'; fill?: ExcelJS.Fill }
): void {
  cell.value = value
  cell.alignment = {
    horizontal: options?.align ?? 'left',
    vertical: 'top',
    wrapText: true
  }
  if (options?.bold) {
    cell.font = { ...(cell.font ?? {}), bold: true }
  }
  applyTableBorder(cell, options?.fill)
}

function styleTableRow(row: ExcelJS.Row, fill?: ExcelJS.Fill, bold = false): void {
  for (let col = 1; col <= COLUMN_COUNT; col += 1) {
    const cell = row.getCell(col)
    if (bold) {
      cell.font = { ...(cell.font ?? {}), bold: true }
    }
    if (fill && !cell.fill) {
      cell.fill = fill
    }
    if (!cell.border) {
      cell.border = TABLE_BORDER
    }
    cell.alignment = { ...(cell.alignment ?? {}), vertical: 'top', wrapText: true }
  }
}

export async function exportMemberDebtTableExcel(
  window: BrowserWindow | null,
  partnerId: number
): Promise<ReportExportResult> {
  try {
    const exportData = getMemberDebtTableForExport(partnerId)
    const { cooperative, partner, report } = exportData
    const defaultName = memberDebtTableDefaultFileName(
      partner.partner_no,
      report.as_of_date,
      'xlsx'
    )

    const saveResult = await dialog.showSaveDialog(window ?? undefined, {
      title: 'Üye Borç Tablosu Excel Dosyasını Kaydet',
      defaultPath: defaultName,
      filters: [{ name: 'Excel', extensions: ['xlsx'] }]
    })

    if (saveResult.canceled || !saveResult.filePath) {
      throw new Error('Kayıt iptal edildi')
    }

    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet('Borç Tablosu')

    COLUMN_WIDTHS.forEach((width, index) => {
      sheet.getColumn(index + 1).width = width
    })

    sheet.mergeCells(1, 1, 1, COLUMN_COUNT)
    sheet.getCell(1, 1).value = cooperative.name
    sheet.getCell(1, 1).font = { bold: true, size: 14 }

    sheet.mergeCells(2, 1, 2, COLUMN_COUNT)
    sheet.getCell(2, 1).value = APP_SUBTITLE
    sheet.getCell(2, 1).font = { size: 11, color: { argb: 'FF444444' } }

    sheet.mergeCells(3, 1, 3, COLUMN_COUNT)
    sheet.getCell(3, 1).value = `Üye: ${partner.partner_no} — ${partner.full_name}`

    sheet.mergeCells(4, 1, 4, COLUMN_COUNT)
    sheet.getCell(4, 1).value = `Rapor Tarihi: ${formatReportDateTr(report.as_of_date)}    Faiz oranı: %${report.interest_rate}`

    const headers = [
      'Aylar',
      'Aylık Aidat',
      'Faiz Oranı',
      'Ödenmesi Gereken Tarih',
      'Ödeme Yapılan Tarih',
      'Ödenen Tutar',
      'Kalan Aidat',
      'Kalan Borç',
      'Aylık Faiz',
      'Gecikme Ayı',
      'Gecikme Faizi'
    ]

    let rowIndex = 6
    const headerRow = sheet.getRow(rowIndex)
    headers.forEach((header, index) => {
      const cell = headerRow.getCell(index + 1)
      cell.value = header
      cell.font = { bold: true }
      const align =
        header.includes('Aidat') ||
        header.includes('Tutar') ||
        header.includes('Borç') ||
        header.includes('Faiz') ||
        header === 'Gecikme Ayı' ||
        header === 'Faiz Oranı'
          ? 'right'
          : 'left'
      applyTextCell(cell, header, { bold: true, align, fill: HEADER_FILL })
    })
    headerRow.height = 22
    rowIndex += 1

    const tableStartRow = rowIndex

    for (const row of report.rows) {
      const dataRow = sheet.getRow(rowIndex)

      applyTextCell(dataRow.getCell(1), row.period_label)
      applyMoneyCell(dataRow.getCell(2), row.monthly_due)
      applyTextCell(dataRow.getCell(3), `%${row.interest_rate}`, { align: 'right' })
      applyTextCell(dataRow.getCell(4), formatReportDateTr(row.due_date))
      applyTextCell(
        dataRow.getCell(5),
        row.payment_date ? formatReportDateTr(row.payment_date) : '—'
      )

      if (row.paid_amount > 0) {
        applyMoneyCell(dataRow.getCell(6), row.paid_amount)
      } else {
        applyTextCell(dataRow.getCell(6), '—', { align: 'right' })
      }

      applyMoneyCell(dataRow.getCell(7), row.remaining_due)
      applyMoneyCell(dataRow.getCell(8), row.running_debt)
      applyMoneyCell(dataRow.getCell(9), row.monthly_interest)
      applyTextCell(
        dataRow.getCell(10),
        row.delay_month_count ? String(row.delay_month_count) : '—',
        { align: 'right' }
      )
      applyMoneyCell(dataRow.getCell(11), row.delay_interest)

      rowIndex += 1
    }

    const totalRow = sheet.getRow(rowIndex)
    applyTextCell(totalRow.getCell(1), 'TOPLAM', { bold: true, fill: TOTAL_FILL })
    applyMoneyCell(totalRow.getCell(2), report.totals.total_due, TOTAL_FILL)
    applyTextCell(totalRow.getCell(3), '', { fill: TOTAL_FILL })
    applyTextCell(totalRow.getCell(4), '', { fill: TOTAL_FILL })
    applyTextCell(totalRow.getCell(5), '', { fill: TOTAL_FILL })
    applyMoneyCell(totalRow.getCell(6), report.totals.total_paid, TOTAL_FILL)
    applyMoneyCell(totalRow.getCell(7), report.totals.remaining_principal, TOTAL_FILL)
    applyMoneyCell(totalRow.getCell(8), report.totals.grand_total, TOTAL_FILL)
    applyTextCell(totalRow.getCell(9), '', { fill: TOTAL_FILL })
    applyTextCell(totalRow.getCell(10), '', { fill: TOTAL_FILL })
    applyMoneyCell(totalRow.getCell(11), report.totals.total_delay_interest, TOTAL_FILL)
    totalRow.font = { bold: true }
    styleTableRow(totalRow, TOTAL_FILL, true)

    sheet.views = [{ state: 'frozen', ySplit: tableStartRow - 1 }]

    rowIndex += 2
    sheet.getCell(rowIndex, 1).value = 'Genel Toplam Borç'
    sheet.getCell(rowIndex, 1).font = { bold: true }
    applyMoneyCell(sheet.getCell(rowIndex, 2), report.totals.grand_total)
    sheet.getCell(rowIndex, 2).font = { bold: true }

    if (report.payment_history.length > 0) {
      rowIndex += 2
      sheet.getCell(rowIndex, 1).value = 'Ödeme Geçmişi'
      sheet.getCell(rowIndex, 1).font = { bold: true, size: 11 }
      rowIndex += 1

      for (const payment of report.payment_history) {
        const paymentRow = sheet.getRow(rowIndex)
        paymentRow.getCell(1).value = `• ${formatReportDateTr(payment.payment_date)} —`
        applyMoneyCell(paymentRow.getCell(2), payment.amount)
        rowIndex += 1
      }
    }

    if (report.extra_debts?.length > 0) {
      rowIndex += 2
      sheet.getCell(rowIndex, 1).value = 'Ek Borçlar'
      sheet.getCell(rowIndex, 1).font = { bold: true, size: 11 }
      rowIndex += 1
      const extraHeaders = ['Tarih', 'İşlem Türü', 'Açıklama', 'Son Ödeme', 'Faiz', 'Borç', 'Ödenen', 'Kalan']
      sheet.getRow(rowIndex).values = extraHeaders
      rowIndex += 1
      for (const extra of report.extra_debts) {
        sheet.getRow(rowIndex).values = [
          formatReportDateTr(extra.debt_date),
          extra.debt_type_label,
          extra.description ?? '',
          formatReportDateTr(extra.due_date),
          extra.interest_amount,
          extra.amount,
          extra.paid_amount,
          extra.remaining_amount
        ]
        rowIndex += 1
      }
    }

    rowIndex += 2
    sheet.getCell(rowIndex, 1).value = 'Kalan Aidat Borcu'
    applyMoneyCell(sheet.getCell(rowIndex, 2), report.totals.grand_total)
    rowIndex += 1
    sheet.getCell(rowIndex, 1).value = 'Ek Borçlar'
    applyMoneyCell(sheet.getCell(rowIndex, 2), report.totals.extra_debts_total ?? 0)
    rowIndex += 1
    sheet.getCell(rowIndex, 1).value = 'Genel Toplam Borç'
    applyMoneyCell(sheet.getCell(rowIndex, 2), report.totals.general_grand_total ?? report.totals.grand_total)
    sheet.getCell(rowIndex, 1).font = { bold: true }
    sheet.getCell(rowIndex, 2).font = { bold: true }

    await workbook.xlsx.writeFile(saveResult.filePath)
    return { file_path: saveResult.filePath }
  } catch (error) {
    console.error('[memberDebtExcel] Excel oluşturma hatası:', error)
    throw error
  }
}

export { getMemberDebtTableForExport } from './memberDebtTableExportService'
