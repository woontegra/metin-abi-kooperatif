import { Outlet, useLocation } from 'react-router-dom'

import { useCallback, useEffect, useState } from 'react'

import type { Settings } from '../../../../shared/types'

import { useAuth } from '../../context/AuthContext'

import { getPageTitle } from '../../config/navigation'

import AppHeader from './AppHeader'

import RibbonBar from './RibbonBar'

import Sidebar from './Sidebar'

import AppFooter from './AppFooter'



export interface AppLayoutContext {

  settings: Settings | null

  reloadSettings: () => void

}



export default function AppLayout(): JSX.Element {

  const location = useLocation()

  const { user, logout } = useAuth()

  const [settings, setSettings] = useState<Settings | null>(null)



  const reloadSettings = useCallback(() => {

    window.api.settings.get().then((result) => {

      if (result.success && result.data) {

        setSettings(result.data)

      }

    })

  }, [])



  useEffect(() => {

    reloadSettings()

  }, [reloadSettings])



  const pageTitle = getPageTitle(location.pathname)



  if (!user) {

    return <div className="auth-loading">Oturum doğrulanıyor...</div>

  }



  return (

    <div className="app-shell">

      <AppHeader

        settings={settings}

        pageTitle={pageTitle}

        user={user}

        onLogout={() => {

          logout().catch(() => undefined)

        }}

      />



      <div className="app-body">

        <Sidebar />



        <div className="workspace">

          <RibbonBar />

          <main className="workspace__content">

            <Outlet context={{ settings, reloadSettings } satisfies AppLayoutContext} />

          </main>

          <AppFooter settings={settings} />

        </div>

      </div>

    </div>

  )

}


