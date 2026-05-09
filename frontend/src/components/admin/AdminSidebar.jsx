const items = [
  { id: 'overview', label: 'Dashboard Home' },
  { id: 'applications', label: 'Manage Applications' },
  { id: 'questions', label: 'Question Bank' },
  { id: 'exams', label: 'Exam Management' },
  { id: 'analytics', label: 'Result Analytics' },
  { id: 'result-audit', label: 'Result Audit' },
  { id: 'subjects', label: 'Subject Management' }
]

const AdminSidebar = ({ activeSection, onChangeSection, onLogout, isOpen, onClose }) => {
  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-black/40 md:hidden ${isOpen ? 'block' : 'hidden'}`}
        onClick={onClose}
      />
      <aside
        className={`fixed md:fixed inset-y-0 left-0 z-40 w-[260px] bg-slate-900 border-r border-slate-800 shadow-sm transform ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0 transition-transform flex flex-col`}
      >
        <div className="px-4 py-4 border-b border-slate-800">
          <h2 className="font-semibold text-slate-100">Admin Portal</h2>
          <p className="text-xs text-slate-400 mt-1">Examination Control Center</p>
        </div>

        <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
          {items.map((item) => {
            const active = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeSection(item.id)
                  onClose?.()
                }}
                className={`w-full text-left px-3 py-2 rounded-md text-sm transition ${
                  active
                    ? 'bg-slate-700 text-white font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 rounded-md bg-red-600 text-white text-sm hover:bg-red-700"
          >
            Logout
          </button>
        </div>
      </aside>
    </>
  )
}

export default AdminSidebar

