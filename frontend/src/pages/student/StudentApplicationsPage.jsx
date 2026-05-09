import { useEffect } from 'react'
import { useOutletContext } from 'react-router-dom'
import axios from 'axios'

const StudentApplicationsPage = () => {
  const { myRegs = [], clearAppUpdate } = useOutletContext() || {}
  useEffect(() => {
    clearAppUpdate?.()
  }, [clearAppUpdate])

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h1 className="text-xl font-semibold mb-4">My Applications</h1>
      {myRegs.length === 0 ? <p className="text-sm text-gray-600">No applications yet.</p> : (
        <div className="space-y-3">
          {myRegs.map((r) => (
            <div key={r.id} className="border rounded-md p-3 text-sm">
              <p className="font-medium">{r.exam?.title || `Exam #${r.exam_id}`}</p>
              <p className="text-gray-600">Application ID: {r.application_id || 'Not assigned'}</p>
              <p className="text-gray-600">Status: {r.status}</p>
              {String(r.status || '').toLowerCase() === 'approved' ? (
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
                  className="mt-3 inline-flex items-center rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Download Hall Ticket
                </button>
              ) : (
                <p className="mt-2 text-xs text-gray-500">Admit Card available after approval.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default StudentApplicationsPage
