import { BrowserWindow, dialog, shell } from 'electron'
import { execFile } from 'child_process'
import { randomUUID } from 'crypto'
import { existsSync, unlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { promisify } from 'util'
import { pathToFileURL } from 'url'
import { APP_SUBTITLE } from '../../shared/branding'
import { getCooperativeInfo } from '../database/repositories/documents'
import { getMemberDebtTable } from '../database/repositories/memberDebtTable'
import * as partnersRepo from '../database/repositories/partners'
import type { DocumentPdfResult, MemberDebtTableExportData } from '../../shared/types'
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

function exportFileSuffix(reportDate: string): string {
  return reportDate.slice(0, 10)
}

export function getMemberDebtTableForExport(
  partnerId: number,
  reportDate?: string
): MemberDebtTableExportData {
  const partner = partnersRepo.getPartnerById(partnerId)
  if (!partner) throw new Error('Üye bulunamadı')

  return {
    cooperative: getCooperativeInfo(),
    partner: {
      partner_no: partner.partner_no,
      full_name: partner.full_name
    },
    report: getMemberDebtTable(partnerId, reportDate)
  }
}

export function memberDebtTableDefaultFileName(
  partnerNo: string,
  reportDate: string,
  extension: 'pdf' | 'xlsx'
): string {
  return `uye-borc-tablosu-${sanitizeFileToken(partnerNo)}-${exportFileSuffix(reportDate)}.${extension}`
}

export function buildMemberDebtTablePrintHtml(data: MemberDebtTableExportData): string {
  const { cooperative, partner, report } = data

  const headerCells = [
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

  const bodyRows = report.rows
    .map(
      (row) => `
      <tr>
        <td>${escapeHtml(row.period_label)}</td>
        <td class="money">${formatMoneyTr(row.monthly_due)}</td>
        <td class="num">%${row.interest_rate}</td>
        <td>${formatDateTr(row.due_date)}</td>
        <td>${escapeHtml(row.payment_date || '—')}</td>
        <td class="money">${row.paid_amount > 0 ? formatMoneyTr(row.paid_amount) : '—'}</td>
        <td class="money">${formatMoneyTr(row.remaining_due)}</td>
        <td class="money">${formatMoneyTr(row.running_debt)}</td>
        <td class="money">${formatMoneyTr(row.monthly_interest)}</td>
        <td class="num">${row.delay_month_count || '—'}</td>
        <td class="money">${formatMoneyTr(row.delay_interest)}</td>
      </tr>`
    )
    .join('')

  const paymentHistory =
    report.payment_history.length > 0
      ? `
      <section class="section">
        <h2>Ödeme Geçmişi</h2>
        <ul class="payment-list">
          ${report.payment_history
            .map(
              (item) =>
                `<li>${formatDateTr(item.payment_date)} — ${formatMoneyTr(item.amount)}</li>`
            )
            .join('')}
        </ul>
      </section>`
      : ''

  const extraDebtsSection =
    report.extra_debts?.length > 0
      ? `
      <section class="section">
        <h2>Ek Borçlar</h2>
        <table>
          <thead>
            <tr>
              <th>Tarih</th>
              <th>İşlem Türü</th>
              <th>Açıklama</th>
              <th>Son Ödeme</th>
              <th class="money">Faiz</th>
              <th class="money">Borç</th>
              <th class="money">Ödenen</th>
              <th class="money">Kalan</th>
            </tr>
          </thead>
          <tbody>
            ${report.extra_debts
              .map(
                (row) => `
              <tr>
                <td>${formatDateTr(row.debt_date)}</td>
                <td>${escapeHtml(row.debt_type_label)}</td>
                <td>${escapeHtml(row.description ?? '—')}</td>
                <td>${formatDateTr(row.due_date)}</td>
                <td class="money">${formatMoneyTr(row.interest_amount)}</td>
                <td class="money">${formatMoneyTr(row.amount)}</td>
                <td class="money">${formatMoneyTr(row.paid_amount)}</td>
                <td class="money">${formatMoneyTr(row.remaining_amount)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : ''

  const totalsSummary = `
    <div class="section">
      <div class="grand">Kalan Aidat Borcu: ${formatMoneyTr(report.totals.grand_total)}</div>
      <div class="grand">Ek Borçlar: ${formatMoneyTr(report.totals.extra_debts_total ?? 0)}</div>
      <div class="grand">Genel Toplam Borç: ${formatMoneyTr(report.totals.general_grand_total ?? report.totals.grand_total)}</div>
    </div>`

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>Üye Borç Tablosu</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body {
      height: auto;
      min-height: 0;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      font-size: 9px;
      color: #111;
      padding: 8px;
    }
    h1 { font-size: 14px; margin: 0 0 2px; }
    .subtitle { font-size: 11px; color: #444; margin-bottom: 6px; }
    .meta { font-size: 10px; margin-bottom: 8px; display: flex; gap: 24px; flex-wrap: wrap; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #bbb; padding: 3px 4px; vertical-align: top; word-wrap: break-word; }
    th { background: #eee; font-weight: 700; text-align: left; }
    td.money, th.money { text-align: right; white-space: nowrap; }
    td.num, th.num { text-align: right; }
    tfoot td { font-weight: 700; background: #f5f5f5; }
    .grand { margin-top: 6px; font-size: 10px; font-weight: 700; }
    .section { margin-top: 8px; page-break-inside: avoid; }
    .section h2 { font-size: 11px; margin: 0 0 4px; }
    .payment-list { margin: 0; padding-left: 18px; font-size: 10px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(cooperative.name)}</h1>
  <div class="subtitle">${escapeHtml(APP_SUBTITLE)}</div>
  <div class="meta">
    <span><strong>Üye:</strong> ${escapeHtml(partner.partner_no)} — ${escapeHtml(partner.full_name)}</span>
    <span><strong>Rapor tarihi:</strong> ${formatDateTr(report.as_of_date)}</span>
    <span><strong>Faiz oranı:</strong> %${report.interest_rate}</span>
  </div>
  <table>
    <thead>
      <tr>
        ${headerCells.map((cell) => `<th${cell.includes('Aidat') || cell.includes('Tutar') || cell.includes('Borç') || cell.includes('Faiz') ? ' class="money"' : cell === 'Gecikme Ayı' || cell === 'Faiz Oranı' ? ' class="num"' : ''}>${escapeHtml(cell)}</th>`).join('')}
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr>
        <td>TOPLAM</td>
        <td class="money">${formatMoneyTr(report.totals.total_due)}</td>
        <td colspan="3"></td>
        <td class="money">${formatMoneyTr(report.totals.total_paid)}</td>
        <td class="money">${formatMoneyTr(report.totals.remaining_principal)}</td>
        <td class="money">${formatMoneyTr(report.totals.grand_total)}</td>
        <td></td>
        <td></td>
        <td class="money">${formatMoneyTr(report.totals.total_delay_interest)}</td>
      </tr>
    </tfoot>
  </table>
  ${paymentHistory}
  ${extraDebtsSection}
  ${totalsSummary}
</body>
</html>`
}

function writeTempHtml(html: string): string {
  const filePath = join(tmpdir(), `member-debt-table-${randomUUID()}.html`)
  writeFileSync(filePath, html, 'utf8')
  return filePath
}

function cleanupTempHtml(filePath: string | null | undefined): void {
  if (!filePath || !existsSync(filePath)) return
  try {
    unlinkSync(filePath)
  } catch {
    // ignore cleanup errors
  }
}

function buildMemberDebtTableBrowserPrintHtml(data: MemberDebtTableExportData): string {
  const baseHtml = buildMemberDebtTablePrintHtml(data)
  const printScript =
    '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},800);});</script>'
  return baseHtml.replace('</body>', `${printScript}\n</body>`)
}

const execFileAsync = promisify(execFile)

function findWindowsBrowserExecutable(): string | null {
  const candidates = [
    join(process.env['ProgramFiles(x86)'] ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles ?? '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(process.env.ProgramFiles ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env['ProgramFiles(x86)'] ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(process.env.ProgramFiles ?? '', 'Mozilla Firefox', 'firefox.exe'),
    join(process.env['ProgramFiles(x86)'] ?? '', 'Mozilla Firefox', 'firefox.exe')
  ]

  return candidates.find((candidate) => candidate.length > 0 && existsSync(candidate)) ?? null
}

async function openPrintHtmlInBrowser(filePath: string): Promise<void> {
  const fileUrl = pathToFileURL(filePath).href

  if (process.platform === 'win32') {
    const browserPath = findWindowsBrowserExecutable()
    if (browserPath) {
      await execFileAsync(browserPath, [fileUrl], { windowsHide: false })
      return
    }

    await execFileAsync('cmd.exe', ['/c', 'start', '', filePath], { windowsHide: true })
    return
  }

  const openError = await shell.openPath(filePath)
  if (openError) {
    throw new Error(openError)
  }
}

async function loadHtmlInHiddenWindow(html: string): Promise<{
  window: BrowserWindow
  tempPath: string
}> {
  const tempPath = writeTempHtml(html)
  const printWindow = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: false }
  })

  await new Promise<void>((resolve, reject) => {
    printWindow.webContents.once('did-finish-load', () => {
      setTimeout(() => resolve(), 300)
    })
    printWindow.webContents.once('did-fail-load', () => {
      reject(new Error('Çıktı sayfası yüklenemedi'))
    })
    printWindow.loadURL(pathToFileURL(tempPath).href)
  })

  return { window: printWindow, tempPath }
}

export function getMemberDebtTablePrintHtml(partnerId: number, reportDate?: string): string {
  const data = getMemberDebtTableForExport(partnerId, reportDate)
  return buildMemberDebtTablePrintHtml(data)
}

async function renderMemberDebtTablePdfBuffer(
  partnerId: number
): Promise<{ buffer: Buffer; data: MemberDebtTableExportData }> {
  const data = getMemberDebtTableForExport(partnerId)
  const html = buildMemberDebtTablePrintHtml(data)
  const { window, tempPath: htmlPath } = await loadHtmlInHiddenWindow(html)

  try {
    const buffer = await window.webContents.printToPDF({
      landscape: true,
      printBackground: true,
      pageSize: 'A4',
      preferCSSPageSize: true,
      margins: { marginType: 'none' }
    })
    return { buffer, data }
  } finally {
    if (!window.isDestroyed()) window.close()
    cleanupTempHtml(htmlPath)
  }
}

export async function printMemberDebtTableExport(
  partnerId: number
): Promise<{ default_file_name: string }> {
  const data = getMemberDebtTableForExport(partnerId)
  const html = buildMemberDebtTableBrowserPrintHtml(data)
  const tempPath = writeTempHtml(html)

  try {
    await openPrintHtmlInBrowser(tempPath)
  } catch (error) {
    cleanupTempHtml(tempPath)
    console.error('[memberDebtPrint] Yazdırma hatası:', error)
    throw error instanceof Error ? error : new Error('Tarayıcıda açılamadı')
  }

  setTimeout(() => cleanupTempHtml(tempPath), 5 * 60 * 1000)

  return {
    default_file_name: memberDebtTableDefaultFileName(
      data.partner.partner_no,
      data.report.as_of_date,
      'pdf'
    )
  }
}

export async function saveMemberDebtTablePdfExport(
  parentWindow: BrowserWindow | null,
  partnerId: number
): Promise<DocumentPdfResult> {
  try {
    const { buffer, data } = await renderMemberDebtTablePdfBuffer(partnerId)
    const defaultFileName = memberDebtTableDefaultFileName(
      data.partner.partner_no,
      data.report.as_of_date,
      'pdf'
    )

    const saveResult = await dialog.showSaveDialog(parentWindow ?? undefined, {
      title: 'PDF Dosyasını Kaydet',
      defaultPath: defaultFileName,
      filters: [{ name: 'PDF', extensions: ['pdf'] }]
    })

    if (saveResult.canceled || !saveResult.filePath) {
      throw new Error('Kayıt iptal edildi')
    }

    writeFileSync(saveResult.filePath, buffer)
    return { file_path: saveResult.filePath, default_file_name: defaultFileName }
  } catch (error) {
    console.error('[memberDebtPdf] PDF oluşturma hatası:', error)
    throw error
  }
}
