import { useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'
import NotificationsBell from '../components/NotificationsBell'
import StudentSidebar from '../components/student/StudentSidebar'

const StudentLayout = () => {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [hasAppUpdate, setHasAppUpdate] = useState(false)
  const location = useLocation()

  const { data: myRegs, refetch: refetchMyRegs } = useQuery({
    queryKey: ['my-registrations'],
    queryFn: async () => (await axios.get('/api/registrations/my')).data
  })

  const regKey = useMemo(
    () => JSON.stringify((myRegs || []).map((r) => ({ exam_id: r.exam_id, status: r.status })).sort((a, b) => a.exam_id - b.exam_id)),
    [myRegs]
  )

  useEffect(() => {
    if (!regKey) return
    const prevRaw = localStorage.getItem('studentRegStatuses') || '[]'
    const prev = JSON.parse(prevRaw)
    const next = JSON.parse(regKey)
    const prevMap = new Map(prev.map((p) => [p.exam_id, p.status]))
    const transitioned = next.some((n) => prevMap.get(n.exam_id) === 'Pending' && (n.status === 'Approved' || n.status === 'Verified'))
    if (transitioned) setHasAppUpdate(true)
    localStorage.setItem('studentRegStatuses', regKey)
  }, [regKey])

  const hasExamHallAccess = useMemo(() => {
    const now = Date.now()
    return (myRegs || []).some((r) => {
      if (String(r.status || '').toLowerCase() !== 'approved') return false
      const start = r.exam?.start_time ? new Date(r.exam.start_time).getTime() : null
      const durationMin = Number(r.exam?.duration || 0)
      if (!start || !durationMin) return false
      const end = start + durationMin * 60 * 1000
      return now < end
    })
  }, [myRegs])

  const hasAdmitCardAccess = useMemo(() => {
    const now = Date.now()
    return (myRegs || []).some((r) => {
      if (String(r.status || '').toLowerCase() !== 'approved') return false
      const releaseRaw = r.exam?.admit_card_release_date
      if (!releaseRaw) return true
      const t = new Date(releaseRaw).getTime()
      if (Number.isNaN(t)) return true
      return now >= t
    })
  }, [myRegs])

  const breadcrumbLabel = useMemo(() => {
    if (location.pathname.includes('/student/profile')) return 'My Profile'
    if (location.pathname.includes('/student/registered')) return 'My Applications'
    if (location.pathname.includes('/student/admit-cards')) return 'Download Admit Card'
    if (location.pathname.includes('/student/upcoming')) return 'Examination Hall'
    if (location.pathname.includes('/student/results')) return 'My Results'
    return 'Available Exams'
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="md:hidden bg-white border-b px-4 py-3 flex items-center justify-between">
        <button onClick={() => setOpen((v) => !v)} className="px-3 py-2 border rounded-md text-sm">Menu</button>
        <span className="text-sm font-medium">Student Portal</span>
        <div className="flex items-center gap-2"><NotificationsBell /><button onClick={logout} className="text-sm text-red-600">Logout</button></div>
      </div>
      <div className="flex">
        <aside className={`fixed md:fixed inset-y-0 left-0 z-40 w-[260px] bg-white border-r border-gray-200 shadow-sm transform ${open ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0 transition-transform flex flex-col`}>
          <div className="px-4 py-4 border-b">
            <h2 className="font-semibold">Student Portal</h2>
            <p className="text-xs text-gray-500 mt-1">{user?.name}</p>
          </div>
          <div className="flex-grow overflow-y-auto">
            <StudentSidebar hasAppUpdate={hasAppUpdate} hasExamHallAccess={hasExamHallAccess} hasAdmitCardAccess={hasAdmitCardAccess} onNavigate={() => setOpen(false)} />
          </div>
          <div className="p-4 border-t mt-auto hidden md:block">
            <button onClick={logout} className="w-full px-3 py-2 bg-red-600 text-white rounded-md text-sm">Logout</button>
          </div>
        </aside>
        <main className="flex-1 md:ml-[260px]">
          <header className="hidden md:flex h-16 bg-white border-b border-gray-200 px-10 items-center justify-between">
            <div className="text-sm text-gray-600">Home <span className="mx-2 text-gray-400">&gt;</span> <span className="text-gray-900 font-medium">{breadcrumbLabel}</span></div>
            <div className="flex items-center gap-3">
              <NotificationsBell />
              <button onClick={logout} className="px-3 py-1.5 text-sm bg-red-600 text-white rounded-md hover:bg-red-700">Logout</button>
            </div>
          </header>
          <div className="p-6 md:p-10">
          <Outlet context={{ hasAppUpdate, clearAppUpdate: () => setHasAppUpdate(false), myRegs: myRegs || [], refetchMyRegs }} />
          </div>
        </main>
      </div>
    </div>
  )
}

export default StudentLayout
