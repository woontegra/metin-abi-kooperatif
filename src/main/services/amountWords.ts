const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz']
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan']
const GROUPS = ['', 'bin', 'milyon', 'milyar']

function convertBelowThousand(value: number): string {
  const hundreds = Math.floor(value / 100)
  const remainder = value % 100
  const tens = Math.floor(remainder / 10)
  const ones = remainder % 10
  const parts: string[] = []

  if (hundreds > 0) {
    parts.push(hundreds === 1 ? 'yüz' : `${ONES[hundreds]} yüz`)
  }
  if (tens > 0) parts.push(TENS[tens])
  if (ones > 0) parts.push(ONES[ones])

  return parts.join(' ').trim()
}

function convertInteger(value: number): string {
  if (value === 0) return 'sıfır'

  let remaining = value
  let groupIndex = 0
  const parts: string[] = []

  while (remaining > 0 && groupIndex < GROUPS.length) {
    const chunk = remaining % 1000
    if (chunk > 0) {
      let chunkText = convertBelowThousand(chunk)
      if (groupIndex === 1 && chunk === 1) {
        chunkText = 'bin'
      } else if (groupIndex > 0) {
        chunkText = `${chunkText} ${GROUPS[groupIndex]}`.trim()
      }
      parts.unshift(chunkText)
    }
    remaining = Math.floor(remaining / 1000)
    groupIndex++
  }

  return parts.join(' ').trim()
}

export function amountToTurkishWords(amount: number): string {
  const safe = Math.abs(amount)
  const lira = Math.floor(safe)
  const kurus = Math.round((safe - lira) * 100)

  let text = 'Yalnız '
  text += lira === 0 ? 'sıfır lira' : `${convertInteger(lira)} lira`
  if (kurus > 0) {
    text += ` ${convertInteger(kurus)} kuruş`
  }

  return text.charAt(0).toUpperCase() + text.slice(1)
}
