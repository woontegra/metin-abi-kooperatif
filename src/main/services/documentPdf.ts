import type { TDocumentDefinitions } from 'pdfmake/interfaces'
import type { PartnerLedgerPdfData, PartnerDebtSchedulePdfData, PaymentReceiptData, MemberDebtTablePdfData } from '../../shared/types'
import { APP_SUBTITLE, DEVELOPER_CREDIT } from '../../shared/branding'
import { amountToTurkishWords } from './amountWords'
import { formatPdfMoney } from './pdfEngine'

function formatPeriodLabel(year: number | null, month: number | null): string {
  if (!year || !month) return '—'
  return `${String(month).padStart(2, '0')}/${year}`
}

function formatDateTr(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('tr-TR')
}

function cooperativeHeader(data: { name: string; address: string; phone: string; email: string }) {
  const lines: unknown[] = []
  if (data.name) lines.push({ text: data.name, style: 'coopName' })
  lines.push({ text: APP_SUBTITLE, style: 'muted', margin: [0, 0, 0, 4] })
  if (data.address) lines.push(data.address)
  const contact: string[] = []
  if (data.phone) contact.push(`Tel: ${data.phone}`)
  if (data.email) contact.push(`E-posta: ${data.email}`)
  if (contact.length) lines.push(contact.join(' | '))
  return lines
}

function footerNote(): unknown {
  return {
    text: DEVELOPER_CREDIT,
    style: 'footer',
    alignment: 'center',
    margin: [0, 16, 0, 0]
  }
}

function allocationTypeLabel(type: string | null): string {
  if (type === 'INTEREST') return 'Faiz'
  if (type === 'EXPENSE') return 'Masraf/İhtar'
  if (type === 'PRINCIPAL') return 'Ana Borç'
  return '—'
}

export function buildPaymentReceiptDoc(data: PaymentReceiptData): TDocumentDefinitions {
  const { cooperative, payment, partner_phone, allocations, issue_date } = data
  const receiptNo = payment.receipt_no?.trim() || `Ödeme-${payment.id}`

  const allocationRows =
    allocations.length > 0
      ? [
          { text: 'Borç Dağılımı', style: 'sectionTitle', margin: [0, 10, 0, 4] },
          {
            table: {
              widths: ['12%', '12%', '14%', '*', '14%', '14%'],
              body: [
                [
                  { text: 'Borç Dönemi', style: 'tableHeader' },
                  { text: 'Dağıtım', style: 'tableHeader' },
                  { text: 'İşlem Tipi', style: 'tableHeader' },
                  { text: 'Açıklama', style: 'tableHeader' },
                  { text: 'Borç', style: 'tableHeader', alignment: 'right' },
                  { text: 'Dağıtılan', style: 'tableHeader', alignment: 'right' }
                ],
                ...allocations.map((row) => [
                  formatPeriodLabel(row.debt_period_year ?? row.period_year, row.debt_period_month ?? row.period_month),
                  allocationTypeLabel(row.allocation_type),
                  row.entry_type,
                  row.description || '—',
                  { text: formatPdfMoney(row.debit_amount), alignment: 'right' },
                  { text: formatPdfMoney(row.allocated_amount), alignment: 'right' }
                ])
              ]
            },
            layout: 'lightHorizontalLines'
          }
        ]
      : [
          {
            text: 'Bu ödeme herhangi bir borç satırına dağıtılmadı (fazla ödeme/alacak).',
            style: 'muted',
            margin: [0, 8, 0, 0]
          }
        ]

  return {
    pageSize: { width: 595.28, height: 419.53 },
    pageMargins: [36, 36, 36, 36],
    defaultStyle: { font: 'Roboto', fontSize: 9, color: '#111111' },
    styles: {
      coopName: { fontSize: 12, bold: true, margin: [0, 0, 0, 2] },
      title: { fontSize: 14, bold: true, alignment: 'center', margin: [0, 8, 0, 8] },
      sectionTitle: { fontSize: 10, bold: true },
      label: { bold: true, color: '#333333' },
      amount: { fontSize: 12, bold: true, alignment: 'right' },
      tableHeader: { bold: true, fillColor: '#eeeeee', fontSize: 8 },
      muted: { color: '#555555', italics: true },
      footer: { fontSize: 8, color: '#666666' }
    },
    content: [
      ...cooperativeHeader(cooperative),
      { text: 'Tahsilat Makbuzu', style: 'title' },
      {
        columns: [
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Makbuz No: ', style: 'label' }, receiptNo] },
              { text: [{ text: 'Ödeme Tarihi: ', style: 'label' }, formatDateTr(payment.payment_date)] },
              { text: [{ text: 'Düzenleme Tarihi: ', style: 'label' }, formatDateTr(issue_date)] }
            ]
          },
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Ortak No: ', style: 'label' }, payment.partner_no] },
              { text: [{ text: 'Ad Soyad / Ünvan: ', style: 'label' }, payment.full_name] },
              { text: [{ text: 'Telefon: ', style: 'label' }, partner_phone || '—'] }
            ]
          }
        ],
        columnGap: 16
      },
      {
        margin: [0, 10, 0, 0],
        table: {
          widths: ['30%', '70%'],
          body: [
            [
              { text: 'Ödeme Yöntemi', style: 'label' },
              payment.payment_method
            ],
            [
              { text: 'Ödeme Tutarı', style: 'label' },
              { text: formatPdfMoney(payment.amount), style: 'amount' }
            ],
            [
              { text: 'Yazıyla Tutar', style: 'label' },
              amountToTurkishWords(payment.amount)
            ],
            [
              { text: 'Açıklama', style: 'label' },
              payment.description || '—'
            ]
          ]
        },
        layout: 'lightHorizontalLines'
      },
      ...allocationRows,
      {
        margin: [0, 24, 0, 0],
        columns: [
          { width: '50%', text: '' },
          {
            width: '50%',
            stack: [
              { text: 'Yetkili İmza', alignment: 'center', style: 'label' },
              { text: cooperative.authorized_person || '', alignment: 'center', margin: [0, 28, 0, 0] },
              {
                canvas: [{ type: 'line', x1: 40, y1: 0, x2: 220, y2: 0, lineWidth: 0.8 }],
                margin: [0, 4, 0, 0]
              }
            ]
          }
        ]
      },
      footerNote()
    ]
  }
}

export function buildPartnerLedgerDoc(data: PartnerLedgerPdfData): TDocumentDefinitions {
  const { cooperative, partner, filters, rows, totals, issue_date } = data

  const filterLines: string[] = []
  if (filters.date_from || filters.date_to) {
    filterLines.push(
      `Tarih Aralığı: ${filters.date_from ? formatDateTr(filters.date_from) : '—'} - ${filters.date_to ? formatDateTr(filters.date_to) : '—'}`
    )
  } else {
    filterLines.push('Tarih Aralığı: Tüm kayıtlar')
  }
  if (filters.entry_type) filterLines.push(`İşlem Türü: ${filters.entry_type}`)

  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 36],
    defaultStyle: { font: 'Roboto', fontSize: 9, color: '#111111' },
    styles: {
      coopName: { fontSize: 12, bold: true, margin: [0, 0, 0, 2] },
      title: { fontSize: 14, bold: true, alignment: 'center', margin: [0, 8, 0, 8] },
      label: { bold: true, color: '#333333' },
      muted: { color: '#555555', fontSize: 9 },
      tableHeader: { bold: true, fillColor: '#eeeeee', fontSize: 8 },
      footer: { fontSize: 8, color: '#666666' }
    },
    content: [
      ...cooperativeHeader(cooperative),
      { text: 'Ortak Cari Ekstresi', style: 'title' },
      {
        columns: [
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Ortak No: ', style: 'label' }, partner.partner_no] },
              { text: [{ text: 'Ad Soyad / Ünvan: ', style: 'label' }, partner.full_name] },
              { text: [{ text: 'Telefon: ', style: 'label' }, partner.phone || '—'] }
            ]
          },
          {
            width: '50%',
            stack: [
              { text: [{ text: 'E-posta: ', style: 'label' }, partner.email || '—'] },
              { text: [{ text: 'Adres: ', style: 'label' }, partner.address || '—'] },
              { text: [{ text: 'Rapor Tarihi: ', style: 'label' }, formatDateTr(issue_date)] }
            ]
          }
        ],
        columnGap: 16
      },
      { text: filterLines.join(' | '), margin: [0, 6, 0, 8] },
      {
        table: {
          headerRows: 1,
          widths: ['12%', '14%', '10%', '*', '12%', '12%', '12%'],
          body: [
            [
              { text: 'Tarih', style: 'tableHeader' },
              { text: 'İşlem Türü', style: 'tableHeader' },
              { text: 'Dönem', style: 'tableHeader' },
              { text: 'Açıklama', style: 'tableHeader' },
              { text: 'Borç', style: 'tableHeader', alignment: 'right' },
              { text: 'Alacak', style: 'tableHeader', alignment: 'right' },
              { text: 'Bakiye', style: 'tableHeader', alignment: 'right' }
            ],
            ...rows.map((row) => [
              formatDateTr(row.entry_date),
              row.entry_type,
              row.period,
              row.description || '—',
              { text: row.debit > 0 ? formatPdfMoney(row.debit) : '—', alignment: 'right' },
              { text: row.credit > 0 ? formatPdfMoney(row.credit) : '—', alignment: 'right' },
              { text: formatPdfMoney(row.running_balance), alignment: 'right' }
            ])
          ]
        },
        layout: 'lightHorizontalLines'
      },
      {
        margin: [0, 10, 0, 0],
        table: {
          widths: ['70%', '30%'],
          body: [
            [
              { text: 'Toplam Borç', style: 'label' },
              { text: formatPdfMoney(totals.total_debit), alignment: 'right' }
            ],
            [
              { text: 'Toplam Alacak', style: 'label' },
              { text: formatPdfMoney(totals.total_credit), alignment: 'right' }
            ],
            [
              { text: 'Güncel Bakiye', style: 'label' },
              { text: formatPdfMoney(totals.current_balance), alignment: 'right', bold: true }
            ]
          ]
        },
        layout: 'lightHorizontalLines'
      },
      footerNote()
    ]
  }
}

export function buildPartnerDebtScheduleDoc(data: PartnerDebtSchedulePdfData): TDocumentDefinitions {
  const { cooperative, partner, report, issue_date } = data
  const columns = report.interest_columns
  const colCount = 3 + columns.length
  const interestColWidth = columns.length > 0 ? Math.max(36 / columns.length, 4) : 10
  const widths = ['10%', '8%', ...columns.map(() => `${interestColWidth}%`), '8%', '8%']

  const headerRow: unknown[] = [
    { text: 'Yıl / Ay', style: 'tableHeader' },
    { text: 'Aidat', style: 'tableHeader', alignment: 'right' },
    ...columns.map((column) => ({
      text: column.label,
      style: 'tableHeader',
      alignment: 'right',
      fontSize: 7
    })),
    { text: 'Ödeme', style: 'tableHeader', alignment: 'right' },
    { text: 'Kalan', style: 'tableHeader', alignment: 'right' }
  ]

  const body: unknown[] = [headerRow]

  for (const group of report.year_groups) {
    body.push([
      {
        text: String(group.year),
        colSpan: colCount,
        bold: true,
        fillColor: '#d9e2f3',
        color: '#1f4e79',
        margin: [0, 4, 0, 2]
      },
      ...Array(colCount - 1).fill('')
    ])

    for (let i = 0; i < group.row_count; i += 1) {
      const row = report.rows[group.row_start_index + i]
      const interestCells = columns.map((column) => {
        const cell = row.interest_cells[column.key]
        if (!cell?.amount) return '—'
        return {
          text: formatPdfMoney(cell.amount),
          alignment: 'right',
          fillColor: cell.is_preview ? '#fff2cc' : undefined
        }
      })

      body.push([
        row.month_label,
        { text: formatPdfMoney(row.aidat), alignment: 'right' },
        ...interestCells,
        {
          text: row.payment > 0 ? formatPdfMoney(row.payment) : '—',
          alignment: 'right'
        },
        {
          text: formatPdfMoney(row.remaining),
          alignment: 'right',
          color: row.remaining > 0 ? '#b42318' : '#111111'
        }
      ])
    }
  }

  body.push([
    { text: 'TOPLAM', bold: true },
    { text: formatPdfMoney(report.totals.total_aidat), alignment: 'right', bold: true },
    ...columns.map(() => ''),
    {
      text: formatPdfMoney(report.totals.total_payment),
      alignment: 'right',
      bold: true
    },
    {
      text: formatPdfMoney(report.totals.total_remaining),
      alignment: 'right',
      bold: true
    }
  ])

  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [24, 24, 24, 24],
    defaultStyle: { font: 'Roboto', fontSize: 8, color: '#111111' },
    styles: {
      coopName: { fontSize: 12, bold: true, margin: [0, 0, 0, 2] },
      title: { fontSize: 13, bold: true, alignment: 'center', margin: [0, 6, 0, 6] },
      label: { bold: true, color: '#333333' },
      muted: { color: '#555555', fontSize: 9 },
      tableHeader: { bold: true, fillColor: '#eeeeee', fontSize: 7 },
      footer: { fontSize: 8, color: '#666666' }
    },
    content: [
      ...cooperativeHeader(cooperative),
      { text: 'Ortak Borç Cetveli / Aidat-Faiz Cetveli', style: 'title' },
      {
        columns: [
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Ortak No: ', style: 'label' }, partner.partner_no] },
              { text: [{ text: 'Ad Soyad / Ünvan: ', style: 'label' }, partner.full_name] }
            ]
          },
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Dönem Aralığı: ', style: 'label' }, report.period_label] },
              { text: [{ text: 'Oluşturma: ', style: 'label' }, formatDateTr(issue_date)] }
            ]
          }
        ],
        columnGap: 16
      },
      {
        margin: [0, 8, 0, 0],
        table: {
          headerRows: 1,
          widths,
          body
        },
        layout: 'lightHorizontalLines'
      },
      footerNote()
    ]
  }
}

export function buildMemberDebtTableDoc(data: MemberDebtTablePdfData): TDocumentDefinitions {
  const { cooperative, partner, report, issue_date } = data
  const headers = [
    'Aylar',
    'Aylık Aidat',
    'Faiz Oranı',
    'Son Ödeme',
    'Ödeme Tarihi',
    'Ödenen Tutar',
    'Kalan Aidat',
    'Kalan Borç',
    'Aylık Faiz',
    'Gecikme Ay',
    'Gecikme Faizi'
  ]

  const body: unknown[][] = [
    headers.map((h) => ({ text: h, style: 'tableHeader' })),
    ...report.rows.map((row) => [
      row.period_label,
      { text: formatPdfMoney(row.monthly_due), alignment: 'right' },
      { text: `%${row.interest_rate}`, alignment: 'right' },
      formatDateTr(row.due_date),
      formatDateTr(row.payment_date),
      { text: row.paid_amount > 0 ? formatPdfMoney(row.paid_amount) : '—', alignment: 'right' },
      { text: formatPdfMoney(row.remaining_due), alignment: 'right' },
      { text: formatPdfMoney(row.running_debt), alignment: 'right' },
      { text: formatPdfMoney(row.monthly_interest), alignment: 'right' },
      { text: String(row.delay_month_count), alignment: 'right' },
      { text: formatPdfMoney(row.delay_interest), alignment: 'right' }
    ]),
    [
      { text: 'TOPLAM', bold: true },
      { text: formatPdfMoney(report.totals.total_due), alignment: 'right', bold: true },
      '',
      '',
      '',
      { text: formatPdfMoney(report.totals.total_paid), alignment: 'right', bold: true },
      { text: formatPdfMoney(report.totals.remaining_principal), alignment: 'right', bold: true },
      { text: formatPdfMoney(report.totals.grand_total), alignment: 'right', bold: true },
      '',
      '',
      { text: formatPdfMoney(report.totals.total_delay_interest), alignment: 'right', bold: true }
    ]
  ]

  return {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [20, 20, 20, 20],
    defaultStyle: { font: 'Roboto', fontSize: 7, color: '#111111' },
    styles: {
      coopName: { fontSize: 12, bold: true, margin: [0, 0, 0, 2] },
      title: { fontSize: 12, bold: true, alignment: 'center', margin: [0, 6, 0, 6] },
      label: { bold: true, color: '#333333' },
      muted: { color: '#555555', fontSize: 9 },
      tableHeader: { bold: true, fillColor: '#eeeeee', fontSize: 6 },
      footer: { fontSize: 8, color: '#666666' }
    },
    content: [
      ...cooperativeHeader(cooperative),
      { text: 'Üye Borç Tablosu', style: 'title' },
      {
        columns: [
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Üye No: ', style: 'label' }, partner.partner_no] },
              { text: [{ text: 'Ad Soyad: ', style: 'label' }, partner.full_name] }
            ]
          },
          {
            width: '50%',
            stack: [
              { text: [{ text: 'Rapor Tarihi: ', style: 'label' }, formatDateTr(issue_date)] },
              { text: [{ text: 'Faiz Oranı: ', style: 'label' }, `%${report.interest_rate}`] }
            ]
          }
        ],
        margin: [0, 0, 0, 8]
      },
      {
        table: {
          headerRows: 1,
          widths: ['8%', '9%', '7%', '9%', '9%', '8%', '9%', '9%', '8%', '7%', '9%'],
          body
        },
        layout: 'lightHorizontalLines'
      },
      {
        text: `Genel Toplam Borç: ${formatPdfMoney(report.totals.grand_total)}`,
        bold: true,
        margin: [0, 8, 0, 0]
      },
      ...(report.payment_history.length > 0
        ? [
            { text: 'Ödeme Geçmişi', bold: true, margin: [0, 10, 0, 4] },
            {
              ul: report.payment_history.map(
                (payment) =>
                  `${formatDateTr(payment.payment_date)} — ${formatPdfMoney(payment.amount)}`
              )
            }
          ]
        : [])
    ]
  }
}
