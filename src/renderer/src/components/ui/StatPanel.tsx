import type { ReactNode } from 'react'

interface StatPanelProps {
  label: string
  value: ReactNode
  hint?: string
  variant?: 'default' | 'info' | 'debit' | 'credit' | 'accent'
  size?: 'default' | 'hero'
  icon?: ReactNode
}

export default function StatPanel({
  label,
  value,
  hint,
  variant = 'default',
  size = 'default',
  icon
}: StatPanelProps): JSX.Element {
  return (
    <div className={`stat-panel stat-panel--${variant} stat-panel--${size}`}>
      <div className="stat-panel__head">
        {icon && <span className="stat-panel__icon">{icon}</span>}
        <span className="stat-panel__label">{label}</span>
      </div>
      <div className="stat-panel__value">{value}</div>
      {hint && <div className="stat-panel__hint">{hint}</div>}
    </div>
  )
}
