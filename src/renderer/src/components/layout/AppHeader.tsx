import { useEffect, useRef, useState } from 'react'

import { APP_SHORT_NAME } from '../../../../shared/branding'
import type { AuthUser, Settings } from '../../../../shared/types'

import { roleLabel } from '../../context/AuthContext'

import { formatMonthYear } from '../../utils/format'



interface AppHeaderProps {

  settings: Settings | null

  pageTitle: string

  user: AuthUser

  onLogout: () => void

}



export default function AppHeader({

  settings,

  pageTitle,

  user,

  onLogout

}: AppHeaderProps): JSX.Element {

  const now = new Date()

  const activeMonth = Number(settings?.active_period_month) || now.getMonth() + 1

  const activeYear = Number(settings?.active_period_year) || now.getFullYear()

  const periodLabel = formatMonthYear(activeMonth, activeYear)

  const dateLabel = now.toLocaleDateString('tr-TR', {

    weekday: 'long',

    day: 'numeric',

    month: 'long',

    year: 'numeric'

  })



  const coopName = settings?.cooperative_name?.trim()

  const [menuOpen, setMenuOpen] = useState(false)

  const menuRef = useRef<HTMLDivElement>(null)



  useEffect(() => {

    const handleClick = (event: MouseEvent): void => {

      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {

        setMenuOpen(false)

      }

    }

    document.addEventListener('mousedown', handleClick)

    return () => document.removeEventListener('mousedown', handleClick)

  }, [])



  return (

    <header className="app-header">

      <div className="app-header__main">

        <div className="app-header__brand">

          <div className="app-header__program">{APP_SHORT_NAME}</div>

          {coopName && <div className="app-header__coop">{coopName}</div>}

        </div>

        <div className="app-header__page">{pageTitle}</div>

        <div className="app-header__date">{dateLabel}</div>

      </div>

      <div className="app-header__status">

        <span>

          <strong>Veritabanı:</strong> Yerel SQLite

        </span>

        <span className="app-header__sep">|</span>

        <span>

          <strong>Aktif Dönem:</strong> {periodLabel}

        </span>

        <span className="app-header__sep">|</span>

        <div className="user-menu" ref={menuRef}>

          <button

            type="button"

            className="user-menu__trigger"

            onClick={() => setMenuOpen((open) => !open)}

          >

            <strong>Kullanıcı:</strong> {user.full_name} ({roleLabel(user.role)})

          </button>

          {menuOpen && (

            <div className="user-menu__dropdown">

              <div className="user-menu__info">

                <div className="user-menu__name">{user.full_name}</div>

                <div className="user-menu__meta">

                  {user.username} · {roleLabel(user.role)}

                </div>

              </div>

              <button

                type="button"

                className="user-menu__action"

                onClick={() => {

                  setMenuOpen(false)

                  onLogout()

                }}

              >

                Çıkış Yap

              </button>

            </div>

          )}

        </div>

      </div>

    </header>

  )

}


