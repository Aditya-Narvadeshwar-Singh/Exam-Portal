import { useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import axios from 'axios'

const AdmitCardPage = () => {
  const { myRegs = [] } = useOutletContext() || {}
  const now = Date.now()
  const admitReleased = (exam) => {
    if (!exam?.admit_card_release_date) return true
    const t = new Date(exam.admit_card_release_date).getTime()
    if (Number.isNaN(t)) return true
    return now >= t
  }

  const approved = useMemo(
    () => (myRegs || []).filter((r) => String(r.status || '').toLowerCase() === 'approved'),
    [myRegs]
  )

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h1 className="text-xl font-semibold mb-2">Download Admit Card</h1>
      <p className="text-sm text-gray-600 mb-5">Admit cards are available only for approved applications.</p>

      {approved.length === 0 ? (
        <div className="rounded-md border border-dashed border-gray-300 bg-gray-50 p-6 text-sm text-gray-600">
          No admit cards available yet. Admit cards are issued only after Admin approval. Please check
          {' '}
          <span className="font-medium">My Applications</span>
          {' '}
          for status updates.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {approved.map((r) => (
            <div key={r.id} className="rounded-md border p-4">
              <div className="text-base font-semibold text-gray-900">{r.exam?.title || `Exam #${r.exam_id}`}</div>
              <div className="mt-2 text-sm text-gray-600">Application ID: {r.application_id || '—'}</div>
              <div className="mt-1 text-sm text-gray-600">
                Exam Date: {r.exam?.start_time ? new Date(r.exam.start_time).toLocaleString() : '—'}
              </div>
              <button
                type="button"
                disabled={!admitReleased(r.exam)}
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
                className="mt-4 inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                {admitReleased(r.exam) ? 'Download Hall Ticket (PDF)' : 'Admit Card Not Released Yet'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default AdmitCardPage

