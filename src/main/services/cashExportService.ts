import { BrowserWindow, dialog } from 'electron'
import ExcelJS from 'exceljs'
import { getCooperativeInfo } from '../database/repositories/documents'
import * as cashEntriesRepo from '../database/repositories/cashEntries'
import { resolvePeriodFilters } from '../database/repositories/cashPeriods'
import type { CashEntryFilters, CashExportData, DocumentPdfResult, ReportExportResult } from '../../shared/types'
import { sanitizeFileToken } from './pdfEngine'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatDateTr(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('tr-TR')
}

function formatMoneyTr(value: number): string {
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(value))
  return `${value < 0 ? '-' : ''}${formatted} ₺`
}

function incomeCell(entry: { entry_type: string; amount: number; transaction_type: string }): string {
  return entry.entry_type === 'INCOME' ? formatMoneyTr(entry.amount) : '—'
}

function expenseCell(entry: { entry_type: string; amount: number; transaction_type: string }): string {
  return entry.entry_type === 'EXPENSE' ? formatMoneyTr(entry.amount) : '—'
}

export function getCashExportData(filters: CashEntryFilters = {}): CashExportData {
  return {
    cooperative: getCooperativeInfo(),
    summary: cashEntriesRepo.getCashSummary(filters),
    entries: cashEntriesRepo.listCashEntries(filters),
    issue_date: new Date().toISOString().slice(0, 10),
    filters
  }
}

export function buildCashPrintHtml(data: CashExportData): string {
  const period = data.summary.period
  const periodLabel = period?.period_label ?? ''
  const rows = data.entries
    .map(
      (entry) => `
      <tr>
        <td>${formatDateTr(entry.entry_date)}</td>
        <td>${escapeHtml(entry.transaction_type)}</td>
        <td>${escapeHtml(entry.category)}</td>
        <td>${escapeHtml(entry.description ?? '—')}</td>
        <td class="money">${incomeCell(entry)}</td>
        <td class="money">${expenseCell(entry)}</td>
        <td class="money">${formatMoneyTr(entry.running_balance)}</td>
        <td>${escapeHtml(entry.source_label)}</td>
      </tr>`
    )
    .join('')

  const summaryBlock = period
    ? `
  <div class="summary">
    <span><strong>Dönem:</strong> ${escapeHtml(periodLabel)}</span>
    <span><strong>Devreden Bakiye:</strong> ${formatMoneyTr(period.opening_balance)}</span>
    <span><strong>Aylık Gelir:</strong> ${formatMoneyTr(period.period_income)}</span>
    <span><strong>Aylık Gider:</strong> ${formatMoneyTr(period.period_expense)}</span>
    <span><strong>Dönem Sonu Kasa Bakiyesi:</strong> ${formatMoneyTr(period.period_end_balance)}</span>
  </div>`
    : `
  <div class="summary">
    <span>Toplam Gelir: ${formatMoneyTr(data.summary.total_income)}</span>
    <span>Toplam Gider: ${formatMoneyTr(data.summary.total_expense)}</span>
    <span>Kasa Bakiyesi: ${formatMoneyTr(data.summary.balance)}</span>
  </div>`

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Kooperatif Kasası</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: 'Segoe UI', sans-serif; font-size: 10px; margin: 0; padding: 10px; }
    h1 { font-size: 16px; margin: 0 0 4px; }
    .meta { margin-bottom: 10px; display: flex; gap: 20px; flex-wrap: wrap; }
    .summary { margin-bottom: 10px; display: flex; gap: 16px; flex-wrap: wrap; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #bbb; padding: 4px 6px; }
    th { background: #eee; text-align: left; }
    td.money, th.money { text-align: right; white-space: nowrap; }
  </style>
</head>
<body>
  <h1>${escapeHtml(data.cooperative.name)}</h1>
  <div class="meta">
    <span><strong>Rapor tarihi:</strong> ${formatDateTr(data.issue_date)}</span>
    ${periodLabel ? `<span><strong>Dönem:</strong> ${escapeHtml(periodLabel)}</span>` : ''}
  </div>
  ${summaryBlock}
  <table>
    <thead>
      <tr>
        <th>Tarih</th>
        <th>İşlem Türü</th>
        <th>Kategori</th>
        <th>Açıklama</th>
        <th class="money">Gelir</th>
        <th class="money">Gider</th>
        <th class="money">Bakiye</th>
        <th>Kaynak</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="8">Kayıt bulunamadı.</td></tr>'}</tbody>
  </table>
</body>
</html>`
}

export function getCashPrintHtml(filters: CashEntryFilters = {}): string {
  return buildCashPrintHtml(getCashExportData(filters))
}

async function savePdfFromHtml(html: string, defaultName: string): Promise<DocumentPdfResult> {
  const saveResult = await dialog.showSaveDialog({
    title: 'PDF Kaydet',
    defaultPath: defaultName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  })

  if (saveResult.canceled || !saveResult.filePath) {
    throw new Error('Kayıt iptal edildi')
  }

  const printWindow = new BrowserWindow({ show: false, webPreferences: { sandbox: false } })
  await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await new Promise((resolve) => setTimeout(resolve, 400))

  const pdfBuffer = await printWindow.webContents.printToPDF({
    printBackground: true,
    landscape: true,
    marginsType: 1
  })
  printWindow.close()

  const fs = await import('fs')
  fs.writeFileSync(saveResult.filePath, pdfBuffer)
  return { file_path: saveResult.filePath }
}

export async function printCashExport(filters: CashEntryFilters = {}): Promise<DocumentPdfResult> {
  const html = getCashPrintHtml(filters)
  const printWindow = new BrowserWindow({ show: false, webPreferences: { sandbox: false } })
  await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await new Promise((resolve) => setTimeout(resolve, 500))
  await printWindow.webContents.print({ silent: false, printBackground: true })
  printWindow.close()
  return { file_path: 'printed' }
}

export async function saveCashPdfExport(filters: CashEntryFilters = {}): Promise<DocumentPdfResult> {
  const data = getCashExportData(filters)
  const html = buildCashPrintHtml(data)
  const period = resolvePeriodFilters(filters)
  const suffix = `${period.year}-${String(period.month).padStart(2, '0')}`
  return savePdfFromHtml(html, `kooperatif-kasasi-${sanitizeFileToken(suffix)}.pdf`)
}

export async function exportCashExcel(filters: CashEntryFilters = {}): Promise<ReportExportResult> {
  const data = getCashExportData(filters)
  const period = data.summary.period
  const periodLabel = period?.period_label ?? ''
  const saveResult = await dialog.showSaveDialog({
    title: 'Excel Kaydet',
    defaultPath: `kooperatif-kasasi-${data.issue_date.slice(0, 10)}.xlsx`,
    filters: [{ name: 'Excel', extensions: ['xlsx'] }]
  })

  if (saveResult.canceled || !saveResult.filePath) {
    throw new Error('Kayıt iptal edildi')
  }

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Kooperatif Kasası')
  sheet.getCell('A1').value = data.cooperative.name
  sheet.getCell('A1').font = { bold: true, size: 14 }
  sheet.getCell('A2').value = `Rapor tarihi: ${formatDateTr(data.issue_date)}`
  if (period) {
    sheet.getCell('A3').value = `Dönem: ${periodLabel}`
    sheet.getCell('A4').value = `Devreden Bakiye: ${formatMoneyTr(period.opening_balance)}`
    sheet.getCell('A5').value = `Aylık Gelir: ${formatMoneyTr(period.period_income)}`
    sheet.getCell('A6').value = `Aylık Gider: ${formatMoneyTr(period.period_expense)}`
    sheet.getCell('A7').value = `Dönem Sonu Kasa Bakiyesi: ${formatMoneyTr(period.period_end_balance)}`
  } else {
    sheet.getCell('A3').value = `Toplam Gelir: ${formatMoneyTr(data.summary.total_income)}`
    sheet.getCell('A4').value = `Toplam Gider: ${formatMoneyTr(data.summary.total_expense)}`
    sheet.getCell('A5').value = `Kasa Bakiyesi: ${formatMoneyTr(data.summary.balance)}`
  }

  const headerRow = period ? 9 : 7
  const headers = ['Tarih', 'İşlem Türü', 'Kategori', 'Açıklama', 'Gelir', 'Gider', 'Bakiye', 'Kaynak']
  sheet.getRow(headerRow).values = headers
  sheet.getRow(headerRow).font = { bold: true }

  let rowIndex = headerRow + 1
  for (const entry of data.entries) {
    sheet.getRow(rowIndex).values = [
      formatDateTr(entry.entry_date),
      entry.transaction_type,
      entry.category,
      entry.description ?? '',
      entry.entry_type === 'INCOME' ? entry.amount : '',
      entry.entry_type === 'EXPENSE' ? entry.amount : '',
      entry.running_balance,
      entry.source_label
    ]
    rowIndex += 1
  }

  await workbook.xlsx.writeFile(saveResult.filePath)
  return { file_path: saveResult.filePath }
}
