import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { getNavGroupsForRole } from '../../config/navigation'
import { roleLabel, useAuth } from '../../context/AuthContext'
import { IconLogout } from '../ui/icons'

export default function Sidebar(): JSX.Element {
  const { user, logout } = useAuth()
  const groups = getNavGroupsForRole(user?.role)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogoutConfirm = async (): Promise<void> => {
    setLoggingOut(true)
    try {
      await logout()
    } finally {
      setLoggingOut(false)
      setShowLogoutConfirm(false)
    }
  }

  return (
    <>
      <aside className="sidebar">
        <div className="sidebar__module-title">
          <span className="sidebar__module-label">Modüller</span>
          <span className="sidebar__module-version">Sürüm 1.0</span>
        </div>

        <nav className="sidebar__nav">
          {groups.map((group) => (
            <div key={group.title} className="sidebar__group">
              <div className="sidebar__group-title">{group.title}</div>
              {group.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  className={({ isActive }) =>
                    `sidebar__item${isActive ? ' sidebar__item--active' : ''}`
                  }
                >
                  <span className="sidebar__item-label">{item.label}</span>
                  <span className="sidebar__item-desc">{item.description}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {user && (
          <div className="sidebar__footer">
            <div className="sidebar__user">
              <div className="sidebar__user-name">{user.full_name}</div>
              <div className="sidebar__user-role">{roleLabel(user.role)}</div>
            </div>
            <button
              type="button"
              className="sidebar__logout"
              onClick={() => setShowLogoutConfirm(true)}
            >
              <IconLogout size={14} className="sidebar__logout-icon" />
              <span>Çıkış Yap</span>
            </button>
          </div>
        )}
      </aside>

      {showLogoutConfirm && (
        <div className="modal-overlay" onClick={() => !loggingOut && setShowLogoutConfirm(false)}>
          <div className="modal modal--narrow sidebar-logout-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Oturumu Kapat</h3>
            </div>
            <div className="modal-body">
              <p className="sidebar-logout-modal__message">Oturumu kapatmak istiyor musunuz?</p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-sm"
                disabled={loggingOut}
                onClick={() => setShowLogoutConfirm(false)}
              >
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={loggingOut}
                onClick={() => void handleLogoutConfirm()}
              >
                {loggingOut ? 'Çıkış yapılıyor...' : 'Evet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
