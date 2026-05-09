import { useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import axios from 'axios'

const StudentRegisteredExamsPage = () => {
  const { myRegs = [], clearAppUpdate, refetchMyRegs } = useOutletContext() || {}
  useEffect(() => {
    clearAppUpdate?.()
  }, [clearAppUpdate])

  const now = Date.now()
  const toMs = (v) => {
    if (!v) return null
    const t = new Date(v).getTime()
    return Number.isNaN(t) ? null : t
  }
  const withinCorrection = (exam) => {
    const start = toMs(exam?.correction_start_date)
    const end = toMs(exam?.correction_end_date || exam?.correction_last_date)
    if (start != null && now < start) return false
    if (end != null && now > end) return false
    return true
  }
  const withinWithdrawal = (exam) => {
    const last = toMs(exam?.withdrawal_last_date)
    if (last != null && now > last) return false
    return true
  }
  const admitReleased = (exam) => {
    const rel = toMs(exam?.admit_card_release_date)
    if (rel != null && now < rel) return false
    return true
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-8 border-b border-gray-200 pb-4">
        <h2 className="text-2xl font-semibold text-center">My Applications</h2>
        <p className="text-sm text-gray-600 text-center mt-2">
          Track your application status and download admit cards after approval.
        </p>
      </div>

      {myRegs.length === 0 ? (
        <div className="text-center py-12 text-gray-500">No applications yet.</div>
      ) : (
        <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {myRegs.map((r) => {
            const status = String(r.status || '')
            const isApproved = status.toLowerCase() === 'approved'
            const isRejected = status.toLowerCase() === 'rejected'
            const canRectify = isRejected && withinCorrection(r.exam)
            const canWithdraw = (status.toLowerCase() === 'pending' || isRejected) && withinWithdrawal(r.exam)
            const canDownloadAdmit = isApproved && admitReleased(r.exam)
            return (
              <div key={r.id} className="bg-white rounded-lg shadow p-6 min-h-[300px] h-full flex flex-col justify-between">
                <div>
                  {r.application_id ? (
                    <div className="inline-flex items-center rounded-md bg-blue-50 text-blue-900 border border-blue-100 px-3 py-1 text-xs font-semibold mb-3">
                      Application No: <span className="ml-1 font-bold">{r.application_id}</span>
                    </div>
                  ) : null}
                  <h3 className="text-lg font-semibold mb-1">{r.exam?.title || `Exam #${r.exam_id}`}</h3>
                  <p className="text-sm text-gray-600">{r.exam?.subject?.name || ''}</p>
                  <p className="text-xs text-gray-500 mt-3">
                    Exam Date: {r.exam?.start_time ? new Date(r.exam.start_time).toLocaleString() : '—'}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Duration: {r.exam?.duration} minutes</p>
                  <p className="text-xs text-gray-600 mt-2">
                    Status: <span className="font-semibold">{status || '—'}</span>
                  </p>
                </div>

                {isApproved ? (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await axios.get(`/api/registrations/${r.id}/hall-ticket`, { responseType: 'blob' })
                        const blob = new Blob([res.data], { type: 'application/pdf' })
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a')
                        a.href = url
                        a.download = `${r.application_id || `REG-${r.id}`}-Hall-Ticket.pdf`
                        document.body.appendChild(a)
                        a.click()
                        a.remove()
                        URL.revokeObjectURL(url)
                      } catch (e) {
                        window.alert(e?.response?.data?.error || 'Failed to download hall ticket')
                      }
                    }}
                    className="w-full px-4 py-2 rounded-md mt-6 bg-emerald-600 text-white hover:bg-emerald-700"
                    disabled={!canDownloadAdmit}
                  >
                    {canDownloadAdmit ? 'Download Admit Card' : 'Admit Card Not Released Yet'}
                  </button>
                ) : (
                  <div className="w-full rounded-md mt-6 border border-gray-200 bg-gray-50 text-gray-700 text-sm px-4 py-3">
                    Admit Card available after approval.
                  </div>
                )}

                {canRectify ? (
                  <button
                    type="button"
                    onClick={() => (window.location.href = `/register-exam/${r.exam_id}?rectify=1`)}
                    className="mt-3 w-full px-4 py-2 rounded-md bg-amber-600 text-white text-sm hover:bg-amber-700"
                  >
                    Rectify / Edit Application
                  </button>
                ) : isRejected ? (
                  <div className="mt-3 text-xs text-gray-500">
                    Correction window closed.
                  </div>
                ) : null}

                {canWithdraw ? (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm('Withdraw this application? This will cancel your registration for this exam.')) return
                      try {
                        await axios.delete(`/api/registrations/${r.id}/withdraw`)
                        await refetchMyRegs?.()
                      } catch (e) {
                        window.alert(e?.response?.data?.error || 'Failed to withdraw')
                      }
                    }}
                    className="mt-2 text-xs text-red-700 hover:text-red-800 underline underline-offset-2"
                  >
                    Withdraw Application
                  </button>
                ) : (status.toLowerCase() === 'pending' || isRejected) ? (
                  <div className="mt-2 text-xs text-gray-500">Withdrawal deadline passed.</div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default StudentRegisteredExamsPage

