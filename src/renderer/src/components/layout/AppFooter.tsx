import { APP_SHORT_NAME, APP_VERSION, DEVELOPER_CREDIT } from '../../../../shared/branding'
import type { Settings } from '../../../../shared/types'
import { formatDateTime } from '../../utils/format'

interface AppFooterProps {
  settings: Settings | null
}

export default function AppFooter({ settings }: AppFooterProps): JSX.Element {
  const lastBackup = settings?.last_backup_date
  const backupLabel =
    lastBackup && lastBackup !== 'Henüz yedek alınmadı'
      ? formatDateTime(lastBackup)
      : 'Henüz yedek alınmadı'

  return (
    <footer className="app-footer">
      <span>
        {APP_SHORT_NAME} v{APP_VERSION}
      </span>
      <span className="app-footer__backup">
        Son yedek: {backupLabel}
      </span>
      <span className="app-footer__credit">{DEVELOPER_CREDIT}</span>
    </footer>
  )
}
