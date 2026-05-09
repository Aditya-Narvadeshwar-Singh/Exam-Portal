import { NavLink } from 'react-router-dom'

const items = [
  { to: '/student/profile', label: 'My Profile', icon: 'user' },
  { to: '/student/available', label: 'Available Exams', icon: 'list' },
  { to: '/student/registered', label: 'My Applications', icon: 'checkCircle', hasBadge: true },
  { to: '/student/admit-cards', label: 'Download Admit Card', icon: 'idCard' },
  { to: '/student/upcoming', label: 'Examination Hall', icon: 'hall', conditional: true },
  { to: '/student/results', label: 'My Results', icon: 'award' }
]

const Icon = ({ name }) => {
  const cls = 'w-5 h-5'
  if (name === 'user') return <svg className={cls} viewBox="0 0 24 24" fill="currentColor"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" /></svg>
  if (name === 'list') return <svg className={cls} viewBox="0 0 24 24" fill="currentColor"><path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z" /></svg>
  if (name === 'checkCircle') return <svg className={cls} viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10A10.01 10.01 0 0 0 12 2Zm-1 14.59-3.3-3.3 1.42-1.42L11 13.76l4.88-4.88 1.42 1.42Z" /></svg>
  if (name === 'idCard') return <svg className={cls} viewBox="0 0 24 24" fill="currentColor"><path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Zm4 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm6 1h5v2h-5V9Zm0 4h5v2h-5v-2ZM6 16h5v1H6v-1Z" /></svg>
  if (name === 'hall') return <svg className={cls} viewBox="0 0 24 24" fill="currentColor"><path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z" /></svg>
  return <svg className={cls} viewBox="0 0 24 24" fill="currentColor"><path d="m12 17.27 6.18 3.73-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" /></svg>
}

const StudentSidebar = ({ hasAppUpdate, hasExamHallAccess, hasAdmitCardAccess, onNavigate }) => {
  return (
    <nav className="p-4 space-y-1">
      {items.map((item) => {
        if (item.to === '/student/admit-cards' && !hasAdmitCardAccess) {
          return (
            <div
              key={item.to}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 bg-gray-50 cursor-not-allowed select-none"
              title="Admit cards will be available after release date"
            >
              <span className="flex items-center gap-3">
                <Icon name={item.icon} />
                {item.label}
              </span>
            </div>
          )
        }
        if (item.conditional && !hasExamHallAccess) {
          return (
            <div
              key={item.to}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 bg-gray-50 cursor-not-allowed select-none"
              title="Becomes active when an approved exam is near"
            >
              <span className="flex items-center gap-3">
                <Icon name={item.icon} />
                {item.label}
              </span>
            </div>
          )
        }

        if (item.disabled) {
          return (
            <div
              key={item.to}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-gray-400 bg-gray-50 cursor-not-allowed select-none"
              title="Coming soon"
            >
              <span className="flex items-center gap-3">
                <Icon name={item.icon} />
                {item.label}
              </span>
            </div>
          )
        }

        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm ${
                isActive ? 'bg-blue-100 text-blue-900 font-semibold' : 'text-gray-700 hover:bg-gray-100'
              }`
            }
          >
            <span className="flex items-center gap-3">
              <Icon name={item.icon} />
              {item.label}
            </span>
            {item.hasBadge && hasAppUpdate && <span className="w-2.5 h-2.5 rounded-full bg-red-500" />}
          </NavLink>
        )
      })}
    </nav>
  )
}

export default StudentSidebar
