import { useNavigate } from 'react-router-dom'
import { ribbonActions } from '../../config/navigation'
import {
  IconCalendar,
  IconChart,
  IconFileText,
  IconPercent,
  IconSave,
  IconSettings,
  IconUserPlus,
  IconWallet
} from '../ui/icons'

const iconMap = {
  'user-plus': IconUserPlus,
  calendar: IconCalendar,
  wallet: IconWallet,
  percent: IconPercent,
  'file-text': IconFileText,
  chart: IconChart,
  save: IconSave,
  settings: IconSettings
} as const

export default function RibbonBar(): JSX.Element {
  const navigate = useNavigate()

  return (
    <div className="ribbon-bar">
      <div className="ribbon-bar__label">Hızlı İşlemler</div>
      <div className="ribbon-bar__actions">
        {ribbonActions.map((action) => {
          const Icon = iconMap[action.icon as keyof typeof iconMap] ?? IconUserPlus
          return (
            <button
              key={action.label}
              type="button"
              className="ribbon-btn"
              onClick={() => navigate(action.path)}
              title={action.label}
            >
              <span className="ribbon-btn__icon">
                <Icon size={20} />
              </span>
              <span className="ribbon-btn__label">{action.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
