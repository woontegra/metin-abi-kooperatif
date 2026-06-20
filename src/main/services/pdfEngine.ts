import { BrowserWindow, dialog } from 'electron'
import PdfPrinterModule from 'pdfmake/js/Printer'
import type { TDocumentDefinitions } from 'pdfmake/interfaces'
import pdfFonts from 'pdfmake/build/vfs_fonts'
import { randomUUID } from 'crypto'
import { existsSync, unlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { pathToFileURL } from 'url'

type VfsModule = { pdfMake?: { vfs: Record<string, string> } }

type PdfPrinterCtor = new (fontDescriptors: Record<string, unknown>) => {
  createPdfKitDocument: (docDefinition: TDocumentDefinitions) => NodeJS.ReadableStream
}

function resolvePdfPrinter(module: unknown): PdfPrinterCtor {
  const mod = module as PdfPrinterCtor & { default?: PdfPrinterCtor }
  const ctor = mod.default ?? mod
  if (typeof ctor !== 'function') {
    throw new Error('pdfmake yazıcı modülü yüklenemedi')
  }
  return ctor
}

function resolvePdfVfs(pdfFontsModule: unknown): Record<string, string> {
  const mod = pdfFontsModule as VfsModule &
    Record<string, string> & {
      default?: VfsModule & Record<string, string>
    }

  if (mod.pdfMake?.vfs) return mod.pdfMake.vfs
  if (mod.default?.pdfMake?.vfs) return mod.default.pdfMake.vfs
  if (mod.default?.['Roboto-Regular.ttf']) return mod.default
  if (mod['Roboto-Regular.ttf']) return mod

  throw new Error('pdfmake font dosyaları yüklenemedi')
}

function fontBuffer(vfs: Record<string, string>, fileName: string): Buffer {
  const data = vfs[fileName]
  if (!data) {
    throw new Error(`PDF font bulunamadı: ${fileName}`)
  }
  return Buffer.from(data, 'base64')
}

const vfs = resolvePdfVfs(pdfFonts)

const fonts = {
  Roboto: {
    normal: fontBuffer(vfs, 'Roboto-Regular.ttf'),
    bold: fontBuffer(vfs, 'Roboto-Medium.ttf'),
    italics: fontBuffer(vfs, 'Roboto-Italic.ttf'),
    bolditalics: fontBuffer(vfs, 'Roboto-MediumItalic.ttf')
  }
}

const printer = new (resolvePdfPrinter(PdfPrinterModule))(fonts)

export function formatPdfMoney(amount: number): string {
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(amount))
  const prefix = amount < 0 ? '-' : ''
  return `${prefix}${formatted} ₺`
}

export function sanitizeFileToken(value: string): string {
  return value.replace(/[^a-zA-Z0-9-_]/g, '-').replace(/-+/g, '-')
}

export function generatePdfBuffer(docDefinition: TDocumentDefinitions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const pdfDoc = printer.createPdfKitDocument(docDefinition)
      const chunks: Buffer[] = []
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk))
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)))
      pdfDoc.on('error', reject)
      pdfDoc.end()
    } catch (error) {
      reject(error)
    }
  })
}

export function writeTempPdf(buffer: Buffer, prefix: string): string {
  const filePath = join(tmpdir(), `${prefix}-${randomUUID()}.pdf`)
  writeFileSync(filePath, buffer)
  return filePath
}

export function cleanupTempFile(filePath: string | null | undefined): void {
  if (!filePath || !existsSync(filePath)) return
  try {
    unlinkSync(filePath)
  } catch {
    // ignore cleanup errors
  }
}

export async function savePdfWithDialog(
  window: BrowserWindow | null,
  buffer: Buffer,
  defaultFileName: string
): Promise<string> {
  const result = await dialog.showSaveDialog(window ?? undefined, {
    title: 'PDF Dosyasını Kaydet',
    defaultPath: defaultFileName,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  })

  if (result.canceled || !result.filePath) {
    throw new Error('Kayıt iptal edildi')
  }

  writeFileSync(result.filePath, buffer)
  return result.filePath
}

export async function printPdfFile(filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: false
      }
    })

    const cleanup = (): void => {
      if (!printWindow.isDestroyed()) printWindow.close()
    }

    printWindow.webContents.on('did-fail-load', () => {
      cleanup()
      reject(new Error('PDF yazdırma penceresi yüklenemedi'))
    })

    printWindow.webContents.on('did-finish-load', () => {
      printWindow.webContents.print({ silent: false, printBackground: true }, (success, reason) => {
        cleanup()
        if (!success) {
          reject(new Error(reason || 'Yazdırma işlemi tamamlanamadı'))
          return
        }
        resolve()
      })
    })

    printWindow.loadURL(pathToFileURL(filePath).href)
  })
}
