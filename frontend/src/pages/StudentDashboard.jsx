import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { useNavigate, useOutletContext } from 'react-router-dom'

const formatDateTime = (value) => {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString()
}

const ExamTimeline = ({ exam }) => (
  <div className="mt-3 rounded-md border border-gray-200 bg-gray-50 p-3">
    <p className="text-xs font-semibold text-gray-700 mb-2">Important Dates</p>
    <ul className="space-y-1 text-xs text-gray-600">
      <li>Registration Start: {formatDateTime(exam.reg_start_date || exam.registration_start_date)}</li>
      <li>Registration End: {formatDateTime(exam.reg_end_date || exam.registration_end_date)}</li>
      <li>Withdrawal Last Date: {formatDateTime(exam.withdrawal_last_date)}</li>
      <li>Correction Start: {formatDateTime(exam.correction_start_date)}</li>
      <li>Correction End: {formatDateTime(exam.correction_end_date || exam.correction_last_date)}</li>
      <li>Admit Card Release: {formatDateTime(exam.admit_card_release_date)}</li>
    </ul>
  </div>
)

const StudentDashboard = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const layoutContext = useOutletContext()
  const [serverNowMs, setServerNowMs] = useState(Date.now())
  const serverOffsetRef = useRef(0)

  const { data: exams, isLoading } = useQuery({
    queryKey: ['exams'],
    queryFn: async () => {
      const res = await axios.get('/api/exams')
      return res.data.filter(exam => exam.is_active)
    },
    refetchInterval: 5000
  })

  const myRegs = layoutContext?.myRegs || []

  const regMap = new Map((myRegs || []).map(r => [r.exam_id, r.status]))

  const handleExamAction = async (examId, status) => {
    if (status === 'Approved') {
      navigate(`/exam/${examId}`)
      return
    }
    if (status === 'Verified' || status === 'Pending') {
      return
    }
    try {
      const precheck = (await axios.get(`/api/exam-applications/eligibility-precheck/${examId}`)).data
      if (!precheck?.eligible) {
        const reason = precheck?.reasons?.length ? precheck.reasons.join(' ') : 'Age/Academic'
        window.alert(`Eligibility Failed: You do not meet the ${reason} requirements for this exam`)
        return
      }
      navigate(`/register-exam/${examId}`)
    } catch (error) {
      window.alert(error?.response?.data?.error || 'Eligibility check failed. Please try again.')
    }
  }

  useEffect(() => {
    if (!exams?.length) return
    const raw = exams[0]?.server_now
    if (!raw) return
    const parsed = new Date(raw).getTime()
    if (Number.isNaN(parsed)) return
    serverOffsetRef.current = parsed - Date.now()
    setServerNowMs(Date.now() + serverOffsetRef.current)
  }, [exams])

  useEffect(() => {
    const timer = setInterval(() => {
      setServerNowMs(Date.now() + serverOffsetRef.current)
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const formatCountdown = (targetMs) => {
    const totalSec = Math.max(0, Math.floor((targetMs - serverNowMs) / 1000))
    const days = Math.floor(totalSec / 86400)
    const hours = Math.floor((totalSec % 86400) / 3600)
    const mins = Math.floor((totalSec % 3600) / 60)
    const secs = totalSec % 60
    if (days > 0) return `${days}d ${hours}h ${mins}m ${secs}s`
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  const isWithinRegistrationWindow = (exam) => {
    const now = serverNowMs
    const startRaw = exam?.reg_start_date || exam?.registration_start_date
    const endRaw = exam?.reg_end_date || exam?.registration_end_date
    const start = startRaw ? new Date(startRaw).getTime() : null
    const end = endRaw ? new Date(endRaw).getTime() : null
    if (start != null && !Number.isNaN(start) && now < start) return false
    if (end != null && !Number.isNaN(end) && now > end) return false
    return true
  }

  return (
    <div className="max-w-7xl mx-auto">
      <main>
        <div className="mb-8 border-b border-gray-200 pb-4">
          <h2 className="text-2xl font-semibold text-center">Available Exams</h2>
        </div>
        
        {isLoading ? (
          <div className="text-center py-12">Loading exams...</div>
        ) : (exams || []).filter((exam) => !regMap.has(exam.id)).length === 0 ? (
          <div className="text-center py-12 text-gray-500">No exams available</div>
        ) : (
          <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {(exams || []).filter((exam) => !regMap.has(exam.id)).map((exam) => (
              <ExamCard
                key={exam.id}
                exam={exam}
                status={regMap.get(exam.id)}
                profileComplete={Boolean(user?.profileComplete)}
                serverNowMs={serverNowMs}
                formatCountdown={formatCountdown}
                registrationOpen={isWithinRegistrationWindow(exam)}
                onClick={() => {
                  const status = regMap.get(exam.id)
                  handleExamAction(exam.id, status)
                }}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

const ExamCard = ({ exam, status, profileComplete, serverNowMs, formatCountdown, registrationOpen, onClick }) => {
  const startMs = useMemo(() => {
    if (!exam.start_time) return null
    const t = new Date(exam.start_time).getTime()
    return Number.isNaN(t) ? null : t
  }, [exam.start_time])
  const isBeforeStart = status === 'Approved' && startMs != null && serverNowMs < startMs
  const isBlockedForProfile = !profileComplete && status !== 'Approved'
  const isRegistered = status === 'Verified'
  const isPending = status === 'Pending'
  const isHardDisabled = isBeforeStart || isBlockedForProfile || isRegistered || isPending || !registrationOpen

  return (
    <div className="bg-white rounded-lg shadow p-6 min-h-[320px] h-full flex flex-col justify-between">
      <div>
        <h3 className="text-lg font-semibold mb-2">{exam.title}</h3>
        <p className="text-sm text-gray-600 mb-4">{exam.subject?.name}</p>
        {startMs && (
          <p className="text-xs text-gray-500 mb-4">
            Scheduled start: {new Date(startMs).toLocaleString()}
          </p>
        )}
        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Duration:</span>
            <span className="font-medium">{exam.duration} minutes</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Total Marks:</span>
            <span className="font-medium">{exam.total_marks}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Passing Marks:</span>
            <span className="font-medium">{exam.passing_marks}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Questions:</span>
            <span className="font-medium">
              {(exam.num_objective > 0 || exam.num_subjective > 0)
                ? (exam.num_objective || 0) + (exam.num_subjective || 0)
                : exam.easy_count + exam.medium_count + exam.hard_count}
            </span>
          </div>
        </div>
        <ExamTimeline exam={exam} />
      </div>
      <button
        onClick={onClick}
        disabled={isHardDisabled}
        className={`w-full px-4 py-2 rounded-md mt-4 ${
          isHardDisabled
            ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
            : status === 'Approved'
            ? 'bg-indigo-600 text-white hover:bg-indigo-700'
            : 'bg-gray-900 text-white hover:bg-gray-800'
        }`}
      >
        {isBlockedForProfile
          ? 'Complete Profile to Apply'
          : isRegistered
          ? 'Registered'
          : isPending
          ? 'Application Pending'
          : isBeforeStart
          ? `Starts in ${formatCountdown(startMs)}`
          : !registrationOpen
          ? 'Registration Closed'
          : status === 'Approved'
          ? 'Start Exam'
          : status === 'Pending'
          ? 'Continue Registration'
          : status === 'Rejected'
          ? 'Re-apply for Exam'
          : 'Register for Exam'}
      </button>
    </div>
  )
}

export default StudentDashboard
