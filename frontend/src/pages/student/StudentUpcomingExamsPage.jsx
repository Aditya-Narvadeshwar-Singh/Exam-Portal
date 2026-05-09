import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'

const ExamIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-indigo-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M8 2v4M16 2v4M3 10h18" />
  </svg>
)

const CalendarIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </svg>
)

const ClockIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 3" />
  </svg>
)

const HourglassIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M6 2h12M6 22h12M8 2v4a4 4 0 0 0 2 3.46l2 1.14 2-1.14A4 4 0 0 0 16 6V2M8 22v-4a4 4 0 0 1 2-3.46l2-1.14 2 1.14A4 4 0 0 1 16 18v4" />
  </svg>
)

const ArrowRightIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 12h14M13 5l7 7-7 7" />
  </svg>
)

const instructions = [
  'Keep your webcam and microphone enabled for the full exam duration.',
  'Switching tabs, opening new apps, or leaving full-screen may be tracked and flagged.',
  'Do not use unfair means or external help; violations can lead to disqualification.',
  'Ensure stable internet and power backup before entering the exam room.',
  'Submit before time expires; auto-submit may happen at exam end.'
]

const StudentUpcomingExamsPage = () => {
  const navigate = useNavigate()
  const { myRegs = [] } = useOutletContext() || {}
  const [now, setNow] = useState(() => Date.now())
  const [instructionsFor, setInstructionsFor] = useState(null)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const upcoming = useMemo(() => {
    return myRegs.filter((r) => {
      if (r.status !== 'Approved') return false
      const start = r.exam?.start_time ? new Date(r.exam.start_time).getTime() : null
      const durationMin = Number(r.exam?.duration || 0)
      if (!start || !durationMin) return false
      const end = start + durationMin * 60 * 1000
      const hallWindowStart = start - 24 * 60 * 60 * 1000 // show in hall 24h before exam
      return now >= hallWindowStart && now < end
    })
  }, [myRegs, now])

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200 p-6">
      <h1 className="text-2xl font-semibold mb-5 text-gray-900">Examination Hall</h1>
      {upcoming.length === 0 ? <p className="text-sm text-gray-600">No approved exams scheduled at the moment. Please check 'My Applications' for your status.</p> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {upcoming.map((r) => {
            const start = new Date(r.exam.start_time).getTime()
            const end = start + Number(r.exam.duration) * 60 * 1000
            const isLive = now >= start && now < end
            const ms = Math.max(0, start - now)
            const totalSec = Math.floor(ms / 1000)
            const h = String(Math.floor(totalSec / 3600)).padStart(2, '0')
            const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0')
            const s = String(totalSec % 60).padStart(2, '0')
            const totalQuestions = Number(r.exam?.num_objective || 0) + Number(r.exam?.num_subjective || 0)
            return (
              <div
                key={r.id}
                className={`bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden ${
                  isLive ? 'border-l-4 border-l-emerald-500' : 'border-l-4 border-l-indigo-500'
                }`}
              >
                <div className="px-4 py-4 border-b border-gray-100">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <ExamIcon />
                        <h2 className="text-[20px] font-bold text-gray-900 leading-tight">{r.exam.title}</h2>
                      </div>
                      <span className="mt-2 inline-flex text-xs px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
                        {r.exam?.subject?.name || 'General Subject'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Timing</p>
                    <div className="flex items-center gap-2 text-gray-700">
                      <CalendarIcon />
                      <span>{new Date(start).toLocaleDateString()}</span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-700">
                      <ClockIcon />
                      <span>{new Date(start).toLocaleTimeString()}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Duration</p>
                    <div className="flex items-center gap-2 text-gray-700">
                      <HourglassIcon />
                      <span>{Number(r.exam.duration || 0)} Mins</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Details</p>
                    <p className="text-gray-700">Questions: {totalQuestions || '—'}</p>
                    <p className="text-gray-700">Total Marks: {r.exam?.total_marks ?? '—'}</p>
                  </div>
                </div>

                <div className={`px-4 py-3 border-y ${isLive ? 'bg-red-50 border-red-100' : 'bg-indigo-50 border-indigo-100'}`}>
                  {isLive ? (
                    <div className="flex items-center gap-2 text-red-700 text-sm font-semibold">
                      <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
                      <span>LIVE NOW</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-indigo-700">Entrance opens in:</span>
                      <span className="font-mono text-xl tracking-wider text-indigo-900">{h}:{m}:{s}</span>
                    </div>
                  )}
                </div>

                <div className="px-4 py-4">
                  {isLive ? (
                    <button
                      onClick={() => navigate(`/exam/${r.exam_id}`)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                    >
                      ENTER EXAMINATION ROOM
                      <ArrowRightIcon />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full px-4 py-2.5 rounded-md bg-gray-200 text-gray-500 font-semibold cursor-not-allowed"
                    >
                      Entrance Locked
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setInstructionsFor(r)}
                    className="mt-3 text-xs text-indigo-700 hover:text-indigo-900 underline underline-offset-2"
                  >
                    View Exam Instructions
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {instructionsFor ? (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-4">
          <div className="w-full max-w-lg bg-white rounded-lg border border-gray-200 shadow-xl">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Exam Instructions</h3>
              <button
                type="button"
                onClick={() => setInstructionsFor(null)}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Close
              </button>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-gray-700 mb-3">
                <span className="font-semibold">{instructionsFor.exam?.title}</span> — please read carefully before entering.
              </p>
              <ul className="space-y-2 text-sm text-gray-700 list-disc list-inside">
                {instructions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="px-5 py-4 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setInstructionsFor(null)}
                className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
              >
                I Understand
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default StudentUpcomingExamsPage
