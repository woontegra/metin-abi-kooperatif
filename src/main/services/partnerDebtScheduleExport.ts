import ExcelJS from 'exceljs'
import { dialog, BrowserWindow } from 'electron'
import { getSettings } from '../database/repositories/settings'
import { partnerDebtSchedule } from '../database/repositories/partnerDebtSchedule'
import {
  APP_SUBTITLE,
  DEFAULT_COOPERATIVE_NAME,
  DEVELOPER_CREDIT
} from '../../shared/branding'
import type { PartnerDebtScheduleFilters, ReportExportResult } from '../../shared/types'
import { sanitizeFileToken } from './pdfEngine'

function todayFileSuffix(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function exportPartnerDebtScheduleExcel(
  window: BrowserWindow | null,
  filters: PartnerDebtScheduleFilters
): Promise<ReportExportResult> {
  const report = partnerDebtSchedule(filters)
  const defaultName = `ortak-borc-cetveli-${sanitizeFileToken(report.partner_no)}-${todayFileSuffix()}.xlsx`

  const saveResult = await dialog.showSaveDialog(window ?? undefined, {
    title: 'Borç Cetveli Excel Dosyasını Kaydet',
    defaultPath: defaultName,
    filters: [{ name: 'Excel', extensions: ['xlsx'] }]
  })

  if (saveResult.canceled || !saveResult.filePath) {
    throw new Error('Kayıt konumu seçilmedi')
  }

  const settings = getSettings()
  const coopName = settings.cooperative_name?.trim() || DEFAULT_COOPERATIVE_NAME
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Borç Cetveli')

  const totalColumns = 3 + report.interest_columns.length
  sheet.mergeCells(1, 1, 1, totalColumns)
  sheet.getCell(1, 1).value = coopName
  sheet.getCell(1, 1).font = { bold: true, size: 14 }

  sheet.mergeCells(2, 1, 2, totalColumns)
  sheet.getCell(2, 1).value = APP_SUBTITLE
  sheet.getCell(2, 1).font = { bold: true, size: 11 }

  sheet.mergeCells(3, 1, 3, totalColumns)
  sheet.getCell(3, 1).value = `Ortak Borç Cetveli — ${report.partner_no} ${report.full_name}`

  sheet.mergeCells(4, 1, 4, totalColumns)
  sheet.getCell(4, 1).value = `Dönem Aralığı: ${report.period_label}`

  sheet.mergeCells(5, 1, 5, totalColumns)
  sheet.getCell(5, 1).value = `Oluşturma: ${new Date().toLocaleString('tr-TR')}`

  let rowIndex = 7
  const headerRow = sheet.getRow(rowIndex)
  headerRow.getCell(1).value = 'Yıl / Ay'
  headerRow.getCell(2).value = 'Aidat'
  report.interest_columns.forEach((column, index) => {
    headerRow.getCell(3 + index).value = column.label
  })
  headerRow.getCell(totalColumns - 1).value = 'Ödeme'
  headerRow.getCell(totalColumns).value = 'Kalan'
  headerRow.font = { bold: true }
  rowIndex += 1

  for (const group of report.year_groups) {
    sheet.mergeCells(rowIndex, 1, rowIndex, totalColumns)
    const yearCell = sheet.getCell(rowIndex, 1)
    yearCell.value = String(group.year)
    yearCell.font = { bold: true, size: 12, color: { argb: 'FF1F4E79' } }
    yearCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD9E2F3' }
    }
    rowIndex += 1

    for (let i = 0; i < group.row_count; i += 1) {
      const row = report.rows[group.row_start_index + i]
      const dataRow = sheet.getRow(rowIndex)
      dataRow.getCell(1).value = row.month_label
      dataRow.getCell(2).value = row.aidat
      dataRow.getCell(2).numFmt = '#,##0.00" ₺"'
      dataRow.getCell(2).alignment = { horizontal: 'right' }

      report.interest_columns.forEach((column, index) => {
        const cell = row.interest_cells[column.key]
        const excelCell = dataRow.getCell(3 + index)
        excelCell.value = cell?.amount ?? ''
        if (cell?.amount) {
          excelCell.numFmt = '#,##0.00" ₺"'
          excelCell.alignment = { horizontal: 'right' }
          if (cell.is_preview) {
            excelCell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFFF2CC' }
            }
          }
        }
      })

      dataRow.getCell(totalColumns - 1).value = row.payment || ''
      dataRow.getCell(totalColumns - 1).numFmt = '#,##0.00" ₺"'
      dataRow.getCell(totalColumns - 1).alignment = { horizontal: 'right' }

      dataRow.getCell(totalColumns).value = row.remaining
      dataRow.getCell(totalColumns).numFmt = '#,##0.00" ₺"'
      dataRow.getCell(totalColumns).alignment = { horizontal: 'right' }

      rowIndex += 1
    }
  }

  rowIndex += 1
  const totalsRow = sheet.getRow(rowIndex)
  totalsRow.getCell(1).value = 'TOPLAM'
  totalsRow.getCell(1).font = { bold: true }
  totalsRow.getCell(2).value = report.totals.total_aidat
  totalsRow.getCell(2).numFmt = '#,##0.00" ₺"'
  totalsRow.getCell(totalColumns - 1).value = report.totals.total_payment
  totalsRow.getCell(totalColumns - 1).numFmt = '#,##0.00" ₺"'
  totalsRow.getCell(totalColumns).value = report.totals.total_remaining
  totalsRow.getCell(totalColumns).numFmt = '#,##0.00" ₺"'

  rowIndex += 2
  sheet.mergeCells(rowIndex, 1, rowIndex, totalColumns)
  sheet.getCell(rowIndex, 1).value = DEVELOPER_CREDIT
  sheet.getCell(rowIndex, 1).font = { italic: true, size: 9, color: { argb: 'FF666666' } }

  await workbook.xlsx.writeFile(saveResult.filePath)
  return { file_path: saveResult.filePath }
}
