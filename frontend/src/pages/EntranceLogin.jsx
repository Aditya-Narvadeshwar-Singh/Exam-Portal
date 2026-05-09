import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

function fmt(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

const EntranceLogin = () => {
  const [applicationId, setApplicationId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [entrance, setEntrance] = useState(null)
  const [serverNowMs, setServerNowMs] = useState(Date.now())
  const offsetRef = useRef(0)
  const { entranceLogin } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!entrance?.server_now) return
    const serverTs = new Date(entrance.server_now).getTime()
    if (Number.isNaN(serverTs)) return
    offsetRef.current = serverTs - Date.now()
    const t = setInterval(() => {
      setServerNowMs(Date.now() + offsetRef.current)
    }, 1000)
    return () => clearInterval(t)
  }, [entrance])

  const startMs = useMemo(() => {
    if (!entrance?.start_time) return null
    const t = new Date(entrance.start_time).getTime()
    return Number.isNaN(t) ? null : t
  }, [entrance])
  const beforeStart = startMs != null && serverNowMs < startMs

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await entranceLogin(applicationId.trim(), password)
      setEntrance(data.entrance)
    } catch (err) {
      setError(err.response?.data?.error || 'Entrance login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-white rounded-lg shadow p-6">
        <h1 className="text-2xl font-bold text-gray-900">Entrance Login</h1>
        <p className="text-sm text-gray-600 mt-1">Login with Application ID and account password.</p>

        {!entrance ? (
          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            {error && <div className="rounded-md bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>}
            <div>
              <label className="block text-sm font-medium text-gray-700">Application ID</label>
              <input
                value={applicationId}
                onChange={(e) => setApplicationId(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"
                placeholder="UPSC-2026-1234"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="rounded-md border border-gray-200 p-3">
              <p className="text-sm text-gray-600">Exam</p>
              <p className="font-semibold text-gray-900">{entrance.exam_title}</p>
            </div>
            {beforeStart ? (
              <div className="rounded-md border border-indigo-200 bg-indigo-50 p-4">
                <p className="text-sm text-indigo-700 mb-1">Simultaneous start countdown</p>
                <p className="text-2xl font-bold text-indigo-900">{fmt(startMs - serverNowMs)}</p>
              </div>
            ) : (
              <div className="rounded-md border border-green-200 bg-green-50 p-4 text-green-800 text-sm font-medium">
                Exam window is active. You can start now.
              </div>
            )}
            <button
              type="button"
              disabled={beforeStart}
              onClick={() => navigate(`/exam/${entrance.exam_id}`)}
              className={`w-full px-4 py-2 rounded-md text-white ${
                beforeStart ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'
              }`}
            >
              Start Exam
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default EntranceLogin
