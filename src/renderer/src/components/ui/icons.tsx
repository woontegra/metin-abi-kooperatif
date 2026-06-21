interface IconProps {
  size?: number
  className?: string
}

export function IconUserPlus({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M6 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 6v-.8c0-1.4 2.2-2.2 5-2.2s5 .8 5 2.2V14H1Zm10.5-5.5V7H10V5.5h1.5V4H13v1.5h1.5V7H13v1.5h-1.5Z"
      />
    </svg>
  )
}

export function IconCalendar({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M3 2h1v1h8V2h1v1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h1V2Zm0 4v7h10V6H3Z"
      />
    </svg>
  )
}

export function IconWallet({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M2 4a1 1 0 0 1 1-1h9a2 2 0 0 1 2 2v1h1a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H2V4Zm11 4V7H2v4h11Zm-8-2h2v1H5V6Z"
      />
    </svg>
  )
}

export function IconPercent({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M4.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm7 8a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM3.1 13.9 13.9 3.1l.7.7L3.8 14.6l-.7-.7Z"
      />
    </svg>
  )
}

export function IconFileText({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M4 1h6l3 3v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1Zm5 1v3h3L9 2ZM5 6h6v1H5V6Zm0 2h6v1H5V8Zm0 2h4v1H5v-1Z"
      />
    </svg>
  )
}

export function IconChart({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M2 13V8h2v5H2Zm4-3V5h2v8H6Zm4 2V2h2v10h-2Zm4-1V6h2v7h-2Z"
      />
    </svg>
  )
}

export function IconLogout({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M6 2H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3v1H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h3v1Zm7.3 3.7-1.4-1.4L15 8l-3.1 3.7 1.4 1.4L15.8 9H8V7h7.8l-2.5-3.3Z"
      />
    </svg>
  )
}

export function IconSave({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M3 1h8l3 3v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1Zm7 1v3h2L10 2ZM4 6h8v7H4V6Z"
      />
    </svg>
  )
}

export function IconSettings({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M8 1.5a1 1 0 0 1 .9.6l.3.8 1 .3a1 1 0 0 1 .6 1.3l-.3.9.6.6.9-.3a1 1 0 0 1 1.3.6l.3 1a1 1 0 0 1-.6 1.3l-.9.3.3.9a1 1 0 0 1-1.3.6l-1-.3-.6.6.3.9a1 1 0 0 1-.6 1.3l-.8.3a1 1 0 0 1-1.3-.6l-.3-.9-.6-.6-.9.3a1 1 0 0 1-1.3-.6l-.3-1a1 1 0 0 1 .6-1.3l.9-.3-.3-.9a1 1 0 0 1 1.3-.6l1 .3.6-.6-.3-.9A1 1 0 0 1 6.2 3l1-.3.3-.8A1 1 0 0 1 8 1.5Zm0 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"
      />
    </svg>
  )
}

export function IconUsers({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M6 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1 13v-.7c0-1.2 2-1.8 5-1.8s5 .6 5 1.8V13H1Zm7.5-6a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 13v-.5c0-.9.8-1.5 2.2-1.8A5.7 5.7 0 0 0 11 9.5c-1.2 0-2.2.3-3 .8.9.4 2 1 2 2.7V13H9Z"
      />
    </svg>
  )
}

export function IconAlert({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path
        fill="currentColor"
        d="M8 1 1 14h14L8 1Zm0 4h1v4H8V5Zm0 6h1v1H8v-1Z"
      />
    </svg>
  )
}

export function IconCheck({ size = 16, className }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className={className} aria-hidden>
      <path fill="currentColor" d="M6.5 11.5 2.5 7.5l1-1 3 3 6-6 1 1-7 7Z" />
    </svg>
  )
}

const ribbonIconMap = {
  'user-plus': IconUserPlus,
  calendar: IconCalendar,
  wallet: IconWallet,
  percent: IconPercent,
  'file-text': IconFileText,
  chart: IconChart,
  save: IconSave,
  settings: IconSettings
} as const

export function RibbonIcon({ name, size = 20 }: { name: keyof typeof ribbonIconMap; size?: number }): JSX.Element {
  const Icon = ribbonIconMap[name]
  return <Icon size={size} />
}
