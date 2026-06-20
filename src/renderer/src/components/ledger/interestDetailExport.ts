import type { InterestGroupDetail } from '../../../shared/types'
import { formatMoney, formatPeriod, MONTH_NAMES } from '../../utils/format'

function csvEscape(value: string | number): string {
  const text = String(value ?? '')
  if (text.includes('"') || text.includes(';') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

export function exportInterestGroupDetailCsv(detail: InterestGroupDetail, filename: string): void {
  const lines = [
    [
      'Faiz Ayı',
      'Faiz Yılı',
      'Ana Borç',
      'Kalan Ana Borç',
      'Faiz Oranı',
      'Faiz Tutarı',
      'Açıklama'
    ].join(';')
  ]

  for (const entry of detail.interest_entries) {
    lines.push(
      [
        entry.period_month ? MONTH_NAMES[entry.period_month - 1] ?? entry.period_month : '',
        entry.period_year ?? '',
        entry.principal_amount ?? '',
        entry.principal_amount ?? '',
        entry.interest_rate != null ? `%${entry.interest_rate}` : '',
        entry.debit,
        entry.description ?? ''
      ]
        .map(csvEscape)
        .join(';')
    )
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function buildDebtScheduleFilters(
  detail: InterestGroupDetail,
  groupStartYear: number,
  groupStartMonth: number,
  groupEndYear: number,
  groupEndMonth: number
) {
  return {
    partner_id: detail.partner_id,
    start_year: groupStartYear,
    start_month: groupStartMonth,
    end_year: groupEndYear,
    end_month: groupEndMonth,
    include_calculated_interest_preview: false,
    only_recorded_interest: true
  }
}

export function parentPeriodLabel(detail: InterestGroupDetail): string {
  if (detail.parent?.period_year && detail.parent.period_month) {
    return formatPeriod(detail.parent.period_year, detail.parent.period_month)
  }
  return '—'
}
