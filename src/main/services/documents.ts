import type { BrowserWindow } from 'electron'
import {
  getPartnerDebtSchedulePdfData,
  getPartnerLedgerPdfData,
  getPaymentReceiptData,
  getMemberDebtTablePdfData
} from '../database/repositories/documents'
import type { DocumentPdfResult, PartnerDebtScheduleFilters, PartnerLedgerFilters } from '../../shared/types'
import { buildPartnerDebtScheduleDoc, buildPartnerLedgerDoc, buildPaymentReceiptDoc, buildMemberDebtTableDoc } from './documentPdf'
import {
  printMemberDebtTableExport,
  saveMemberDebtTablePdfExport
} from './memberDebtTableExportService'
import {
  cleanupTempFile,
  formatPdfMoney,
  generatePdfBuffer,
  printPdfFile,
  sanitizeFileToken,
  savePdfWithDialog,
  writeTempPdf
} from './pdfEngine'

function paymentReceiptFileName(paymentId: number, receiptNo: string | null, paymentDate: string): string {
  const date = paymentDate.slice(0, 10)
  const token = receiptNo?.trim()
    ? sanitizeFileToken(receiptNo.trim())
    : `ODEME${paymentId}`
  return `tahsilat-makbuzu-${token}-${date}.pdf`
}

function partnerLedgerFileName(partnerNo: string): string {
  const date = new Date().toISOString().slice(0, 10)
  return `ortak-cari-ekstre-${sanitizeFileToken(partnerNo)}-${date}.pdf`
}

function partnerDebtScheduleFileName(partnerNo: string): string {
  const date = new Date().toISOString().slice(0, 10)
  return `ortak-borc-cetveli-${sanitizeFileToken(partnerNo)}-${date}.pdf`
}

async function buildPaymentReceiptPdf(paymentId: number): Promise<{
  buffer: Buffer
  defaultFileName: string
}> {
  const data = getPaymentReceiptData(paymentId)
  const doc = buildPaymentReceiptDoc(data)
  const buffer = await generatePdfBuffer(doc)
  return {
    buffer,
    defaultFileName: paymentReceiptFileName(
      data.payment.id,
      data.payment.receipt_no,
      data.payment.payment_date
    )
  }
}

async function buildPartnerLedgerPdf(filters: PartnerLedgerFilters): Promise<{
  buffer: Buffer
  defaultFileName: string
}> {
  const data = getPartnerLedgerPdfData(filters)
  const doc = buildPartnerLedgerDoc(data)
  const buffer = await generatePdfBuffer(doc)
  return {
    buffer,
    defaultFileName: partnerLedgerFileName(data.partner.partner_no)
  }
}

export async function createPaymentReceipt(paymentId: number): Promise<DocumentPdfResult> {
  let tempPath: string | null = null
  try {
    const { buffer, defaultFileName } = await buildPaymentReceiptPdf(paymentId)
    tempPath = writeTempPdf(buffer, 'payment-receipt')
    return { file_path: tempPath, default_file_name: defaultFileName }
  } catch (error) {
    cleanupTempFile(tempPath)
    throw error
  }
}

export async function savePaymentReceipt(
  window: BrowserWindow | null,
  paymentId: number
): Promise<DocumentPdfResult> {
  let tempPath: string | null = null
  try {
    const { buffer, defaultFileName } = await buildPaymentReceiptPdf(paymentId)
    const filePath = await savePdfWithDialog(window, buffer, defaultFileName)
    return { file_path: filePath, default_file_name: defaultFileName }
  } catch (error) {
    cleanupTempFile(tempPath)
    throw error
  }
}

export async function printPaymentReceipt(paymentId: number): Promise<DocumentPdfResult> {
  let tempPath: string | null = null
  try {
    const { buffer, defaultFileName } = await buildPaymentReceiptPdf(paymentId)
    tempPath = writeTempPdf(buffer, 'payment-receipt-print')
    await printPdfFile(tempPath)
    return { file_path: tempPath, default_file_name: defaultFileName }
  } catch (error) {
    cleanupTempFile(tempPath)
    throw error
  } finally {
    setTimeout(() => cleanupTempFile(tempPath), 5000)
  }
}

export async function createPartnerLedgerPdf(
  filters: PartnerLedgerFilters
): Promise<DocumentPdfResult> {
  let tempPath: string | null = null
  try {
    const { buffer, defaultFileName } = await buildPartnerLedgerPdf(filters)
    tempPath = writeTempPdf(buffer, 'partner-ledger')
    return { file_path: tempPath, default_file_name: defaultFileName }
  } catch (error) {
    cleanupTempFile(tempPath)
    throw error
  }
}

async function buildPartnerDebtSchedulePdf(filters: PartnerDebtScheduleFilters): Promise<{
  buffer: Buffer
  defaultFileName: string
}> {
  const data = getPartnerDebtSchedulePdfData(filters)
  const doc = buildPartnerDebtScheduleDoc(data)
  const buffer = await generatePdfBuffer(doc)
  return {
    buffer,
    defaultFileName: partnerDebtScheduleFileName(data.partner.partner_no)
  }
}

export async function savePartnerLedgerPdf(
  window: BrowserWindow | null,
  filters: PartnerLedgerFilters
): Promise<DocumentPdfResult> {
  try {
    const { buffer, defaultFileName } = await buildPartnerLedgerPdf(filters)
    const filePath = await savePdfWithDialog(window, buffer, defaultFileName)
    return { file_path: filePath, default_file_name: defaultFileName }
  } catch (error) {
    throw error
  }
}

export async function savePartnerDebtSchedulePdf(
  window: BrowserWindow | null,
  filters: PartnerDebtScheduleFilters
): Promise<DocumentPdfResult> {
  const { buffer, defaultFileName } = await buildPartnerDebtSchedulePdf(filters)
  const filePath = await savePdfWithDialog(window, buffer, defaultFileName)
  return { file_path: filePath, default_file_name: defaultFileName }
}

export async function printPartnerDebtSchedule(
  filters: PartnerDebtScheduleFilters
): Promise<DocumentPdfResult> {
  let tempPath: string | null = null
  try {
    const { buffer, defaultFileName } = await buildPartnerDebtSchedulePdf(filters)
    tempPath = writeTempPdf(buffer, 'partner-debt-schedule-print')
    await printPdfFile(tempPath)
    return { file_path: tempPath, default_file_name: defaultFileName }
  } catch (error) {
    cleanupTempFile(tempPath)
    throw error
  } finally {
    setTimeout(() => cleanupTempFile(tempPath), 5000)
  }
}

function memberDebtTableFileName(partnerNo: string): string {
  const date = new Date().toISOString().slice(0, 10)
  return `uye-borc-tablosu-${sanitizeFileToken(partnerNo)}-${date}.pdf`
}

async function buildMemberDebtTablePdf(partnerId: number): Promise<{
  buffer: Buffer
  defaultFileName: string
}> {
  const data = getMemberDebtTablePdfData(partnerId)
  const doc = buildMemberDebtTableDoc(data)
  const buffer = await generatePdfBuffer(doc)
  return {
    buffer,
    defaultFileName: memberDebtTableFileName(data.partner.partner_no)
  }
}

export async function createMemberDebtTablePdf(partnerId: number): Promise<DocumentPdfResult> {
  let tempPath: string | null = null
  try {
    const { buffer, defaultFileName } = await buildMemberDebtTablePdf(partnerId)
    tempPath = writeTempPdf(buffer, 'member-debt-table')
    return { file_path: tempPath, default_file_name: defaultFileName }
  } catch (error) {
    cleanupTempFile(tempPath)
    throw error
  }
}

export async function saveMemberDebtTablePdf(
  window: BrowserWindow | null,
  partnerId: number
): Promise<DocumentPdfResult> {
  return saveMemberDebtTablePdfExport(window, partnerId)
}

export async function printMemberDebtTable(partnerId: number): Promise<DocumentPdfResult> {
  const result = await printMemberDebtTableExport(partnerId)
  return { file_path: '', default_file_name: result.default_file_name }
}

export { formatPdfMoney }
