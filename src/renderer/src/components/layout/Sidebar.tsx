import { NavLink } from 'react-router-dom'
import { navGroups } from '../../config/navigation'

export default function Sidebar(): JSX.Element {
  return (
    <aside className="sidebar">
      <div className="sidebar__module-title">
        <span className="sidebar__module-label">Modüller</span>
        <span className="sidebar__module-version">Sürüm 1.0</span>
      </div>

      <nav className="sidebar__nav">
        {navGroups.map((group) => (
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
    </aside>
  )
}
