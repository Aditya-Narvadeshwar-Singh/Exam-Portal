import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import axios from 'axios'
import LatexText from '../components/LatexText'

const TAB_SWITCH_LIMIT = 3

function isSubjectiveQuestion(questionType) {
  return String(questionType || '').trim().toLowerCase() === 'subjective'
}

function getFullscreenElement() {
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.mozFullScreenElement ||
    document.msFullscreenElement ||
    null
  )
}

const StudentExam = () => {
  const { examId } = useParams()
  const navigate = useNavigate()
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [timeRemaining, setTimeRemaining] = useState(0)
  const [violationCount, setViolationCount] = useState(0)
  const [tabSwitchCount, setTabSwitchCount] = useState(0)
  const [tabSwitchModal, setTabSwitchModal] = useState({ open: false, remaining: 0 })
  const [examLocked, setExamLocked] = useState(false)
  const [isInFullscreen, setIsInFullscreen] = useState(() => !!getFullscreenElement())
  const [attemptId, setAttemptId] = useState(null)
  const [examData, setExamData] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const intervalRef = useRef(null)
  const autoSaveRef = useRef(null)
  const blurTimestampsRef = useRef([])
  const lastTabSwitchAtRef = useRef(0)
  const wasFullscreenRef = useRef(!!getFullscreenElement())
  const mountTsRef = useRef(Date.now())
  const submitExamRef = useRef(() => {})
  const violationCountRef = useRef(0)
  const answersRef = useRef({})

  useEffect(() => {
    answersRef.current = answers
  }, [answers])

  const startAttemptMutation = useMutation({
    mutationFn: async () => {
      const res = await axios.post('/api/attempts/start', { exam_id: parseInt(examId) })
      return res.data
    },
    onSuccess: (data) => {
      setAttemptId(data.attempt?.id)
      setExamData({ exam: data.exam, questions: data.questions })
      setTimeRemaining((data.exam?.duration || 0) * 60)
      setIsLoading(false)
      mountTsRef.current = Date.now()
    },
    onError: (e) => {
      alert(e.response?.data?.error || e.message)
      navigate('/student')
    }
  })

  useEffect(() => {
    startAttemptMutation.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId])

  useEffect(() => {
    if (examData) {
      const savedData = localStorage.getItem(`exam_${examId}`)
      if (savedData) {
        const parsed = JSON.parse(savedData)
        setAnswers(parsed.answers || {})
        setCurrentQuestionIndex(parsed.currentQuestionIndex || 0)
        setTimeRemaining(parsed.timeRemaining || examData.exam.duration * 60)
      } else {
        setTimeRemaining(examData.exam.duration * 60)
      }
    }
  }, [examData, examId])

  const submitMutation = useMutation({
    mutationFn: (data) => axios.post(`/api/attempts/${attemptId}/submit`, data),
    onSuccess: () => {
      localStorage.removeItem(`exam_${examId}`)
      navigate('/student')
    }
  })

  useEffect(() => {
    violationCountRef.current = violationCount
  }, [violationCount])

  const persistAnswers = useCallback(async (map) => {
    if (!attemptId) return
    try {
      await axios.post(`/api/attempts/${attemptId}/answer`, { answers: map })
    } catch {
      // ignore network errors on best-effort save
    }
  }, [attemptId])

  const submitExam = useCallback(async () => {
    if (!examData || !attemptId) return
    await persistAnswers(answersRef.current)
    submitMutation.mutate({
      violation_count: violationCountRef.current
    })
  }, [examData, attemptId, submitMutation, persistAnswers])

  useEffect(() => {
    submitExamRef.current = submitExam
  }, [submitExam])

  useEffect(() => {
    if (timeRemaining > 0 && examData && isInFullscreen) {
      intervalRef.current = setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) {
            submitExamRef.current()
            return 0
          }
          return prev - 1
        })
      }, 1000)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [timeRemaining, examData, isInFullscreen])

  const logProctorEvent = useCallback(async (type, payload = null) => {
    if (!attemptId) return
    try {
      await axios.post('/api/proctoring/event', {
        attempt_id: attemptId,
        type,
        payload
      })
    } catch {
      // ignore logging failures
    }
  }, [attemptId])

  const handleViolation = useCallback((reason, eventType) => {
    setViolationCount((prev) => {
      const newCount = prev + 1
      if (eventType) logProctorEvent(eventType, { reason })
      queueMicrotask(() => {
        alert(`Warning ${newCount}/3: ${reason}. Please stay focused on the exam.`)
        if (newCount >= 3) {
          alert('Maximum violations reached. Submitting exam automatically.')
          submitExamRef.current()
        }
      })
      return newCount
    })
  }, [logProctorEvent])

  useEffect(() => {
    if (examData && attemptId) {
      autoSaveRef.current = setInterval(() => {
        localStorage.setItem(`exam_${examId}`, JSON.stringify({
          answers,
          currentQuestionIndex,
          timeRemaining
        }))

        axios.post(`/api/attempts/${attemptId}/answer`, { answers })
          .catch(() => {})
      }, 30000)
    }
    return () => {
      if (autoSaveRef.current) clearInterval(autoSaveRef.current)
    }
  }, [answers, currentQuestionIndex, timeRemaining, examId, examData, attemptId])

  useEffect(() => {
    if (!examData) return

    const syncFullscreen = () => {
      const now = !!getFullscreenElement()
      setIsInFullscreen(now)
      if (wasFullscreenRef.current && !now) {
        handleViolation('Exited fullscreen mode', 'fullscreen_exit')
      }
      wasFullscreenRef.current = now
    }

    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('webkitfullscreenchange', syncFullscreen)
    document.addEventListener('mozfullscreenchange', syncFullscreen)
    document.addEventListener('MSFullscreenChange', syncFullscreen)
    syncFullscreen()

    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('webkitfullscreenchange', syncFullscreen)
      document.removeEventListener('mozfullscreenchange', syncFullscreen)
      document.removeEventListener('MSFullscreenChange', syncFullscreen)
    }
  }, [examData, handleViolation])

  const enterFullscreen = useCallback(() => {
    const el = document.documentElement
    const req =
      el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.webkitRequestFullScreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen
    if (!req) {
      alert('Fullscreen is not supported in this browser. Please use a recent desktop browser (Chrome, Edge, Firefox, or Safari).')
      return
    }
    Promise.resolve(req.call(el)).catch(() => {
      alert('Could not enter fullscreen. Allow fullscreen when the browser asks, or try clicking the button again.')
    })
  }, [])

  const recordTabSwitch = useCallback(async () => {
    if (!examData || !attemptId || examLocked || !isInFullscreen) return
    if (Date.now() - mountTsRef.current < 1500) return

    const now = Date.now()
    if (now - lastTabSwitchAtRef.current < 500) return
    lastTabSwitchAtRef.current = now

    try {
      const { data } = await axios.patch(`/api/attempts/${attemptId}/increment-tab-switch`)
      const count = data.tab_switches
      setTabSwitchCount(count)
      logProctorEvent('tab_switch', { count })

      if (count > TAB_SWITCH_LIMIT) {
        setExamLocked(true)
        setTabSwitchModal({ open: false, remaining: 0 })
        submitExamRef.current()
        return
      }

      const remaining = Math.max(0, TAB_SWITCH_LIMIT - count)
      setTabSwitchModal({ open: true, remaining })
    } catch {
      setTabSwitchCount((prev) => {
        const next = prev + 1
        if (next > TAB_SWITCH_LIMIT) {
          setExamLocked(true)
          setTabSwitchModal({ open: false, remaining: 0 })
          queueMicrotask(() => submitExamRef.current())
        } else {
          setTabSwitchModal({ open: true, remaining: Math.max(0, TAB_SWITCH_LIMIT - next) })
        }
        return next
      })
    }
  }, [examData, attemptId, examLocked, logProctorEvent, isInFullscreen])

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden && examData && !examLocked && isInFullscreen) {
        recordTabSwitch()
      }
    }

    const onBlur = () => {
      if (examData && !examLocked && isInFullscreen) {
        const now = Date.now()
        blurTimestampsRef.current = blurTimestampsRef.current.filter((t) => now - t < 10000)
        blurTimestampsRef.current.push(now)
        if (blurTimestampsRef.current.length >= 3) {
          logProctorEvent('rapid_focus_loss', { count: blurTimestampsRef.current.length })
        }
        recordTabSwitch()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('blur', onBlur)

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('blur', onBlur)
    }
  }, [examData, examLocked, isInFullscreen, recordTabSwitch, logProctorEvent])

  useEffect(() => {
    const onContextMenu = (e) => e.preventDefault()
    const onSelectStart = (e) => e.preventDefault()
    const onKeyDown = (e) => {
      if (examLocked) {
        e.preventDefault()
        return
      }
      const key = e.key
      if (e.ctrlKey || e.metaKey) {
        if (key === 'c' || key === 'C' || key === 'v' || key === 'V' || key === 'u' || key === 'U') {
          e.preventDefault()
        }
      }
      if (key === 'F12') {
        e.preventDefault()
      }
    }

    document.addEventListener('contextmenu', onContextMenu)
    document.addEventListener('selectstart', onSelectStart)
    document.addEventListener('keydown', onKeyDown, true)

    return () => {
      document.removeEventListener('contextmenu', onContextMenu)
      document.removeEventListener('selectstart', onSelectStart)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [examLocked])

  const handleAnswerChange = (questionId, option) => {
    if (examLocked || !isInFullscreen) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: option
    }))
  }

  const handleSubjectiveChange = (questionId, text) => {
    if (examLocked || !isInFullscreen) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: text
    }))
  }

  const handleQuestionSelect = async (index) => {
    if (examLocked || !isInFullscreen) return
    await persistAnswers(answersRef.current)
    setCurrentQuestionIndex(index)
  }

  const handlePrevious = async () => {
    if (examLocked || !isInFullscreen || currentQuestionIndex === 0) return
    await persistAnswers(answers)
    setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))
  }

  const handleNext = async () => {
    const n = examData?.questions?.length ?? 0
    if (examLocked || !isInFullscreen || currentQuestionIndex >= n - 1) return
    await persistAnswers(answers)
    setCurrentQuestionIndex((prev) => Math.min(n - 1, prev + 1))
  }

  const handleSubmitClick = () => {
    if (examLocked || submitMutation.isPending || !isInFullscreen) return
    void submitExam()
  }

  if (isLoading || !examData) {
    return <div className="flex items-center justify-center min-h-screen">Loading exam...</div>
  }

  const { exam, questions } = examData
  const currentQuestion = questions[currentQuestionIndex]
  const totalQuestions = questions.length
  const isSubjective = isSubjectiveQuestion(currentQuestion.question_type)

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const getQuestionStatus = (index) => {
    const questionId = questions[index]?.id
    const qType = questions[index]?.question_type
    const val = answers[questionId]
    if (isSubjectiveQuestion(qType)) {
      if (typeof val === 'string' && val.trim() !== '') return 'answered'
    } else if (val) {
      return 'answered'
    }
    if (index === currentQuestionIndex) return 'current'
    return 'not-visited'
  }

  const inputDisabled = examLocked || submitMutation.isPending || !isInFullscreen

  return (
    <div
      className="min-h-screen bg-gray-50 select-none"
      style={{ userSelect: 'none', WebkitUserSelect: 'none' }}
    >
      {!isInFullscreen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/95 p-4">
          <div className="max-w-lg rounded-lg bg-white p-8 shadow-xl text-center">
            <h2 className="text-xl font-semibold text-gray-900 mb-3">Fullscreen required</h2>
            <p className="text-gray-600 mb-6">
              This exam runs in fullscreen for proctoring. Click the button below and choose &quot;Allow&quot; if your browser asks for permission.
            </p>
            <button
              type="button"
              onClick={enterFullscreen}
              className="w-full rounded-lg bg-indigo-600 px-6 py-3 text-lg font-medium text-white hover:bg-indigo-700"
            >
              Enter fullscreen
            </button>
          </div>
        </div>
      )}

      {tabSwitchModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-md rounded-lg bg-white p-6 shadow-xl">
            <p className="text-gray-900">
              Warning: Tab switching is not allowed. {tabSwitchModal.remaining} warnings remaining.
            </p>
            <button
              type="button"
              onClick={() => setTabSwitchModal({ open: false, remaining: 0 })}
              className="mt-4 w-full rounded-md bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700"
            >
              OK
            </button>
          </div>
        </div>
      )}

      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-lg font-semibold">{exam.title}</h1>
              <p className="text-sm text-gray-600">{exam.subject.name}</p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <div className="text-sm text-gray-600">Time Remaining</div>
                <div className={`text-lg font-bold ${timeRemaining < 300 ? 'text-red-600' : 'text-gray-900'}`}>
                  {formatTime(timeRemaining)}
                </div>
              </div>
              {violationCount > 0 && (
                <div className="text-right">
                  <div className="text-sm text-red-600">Violations: {violationCount}/3</div>
                </div>
              )}
              {tabSwitchCount > 0 && (
                <div className="text-right">
                  <div className="text-sm text-amber-700">Tab switches: {tabSwitchCount}/{TAB_SWITCH_LIMIT}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 ${examLocked ? 'pointer-events-none opacity-60' : ''}`}>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3">
            <div className="bg-white rounded-lg shadow p-6">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="text-sm text-gray-600">
                  Question {currentQuestionIndex + 1} of {totalQuestions}
                </span>
                <span className={`px-2 py-1 rounded text-xs ${
                  currentQuestion.difficulty === 'Easy' ? 'bg-green-100 text-green-800' :
                  currentQuestion.difficulty === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                  'bg-red-100 text-red-800'
                }`}>
                  {currentQuestion.difficulty}
                </span>
                <span className={`px-2 py-1 rounded text-xs ${
                  isSubjective ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-800'
                }`}>
                  {isSubjective ? 'Subjective' : 'MCQ'}
                </span>
              </div>

              <h2 className="text-lg font-semibold mb-6 leading-relaxed">
                <LatexText text={currentQuestion.text} />
              </h2>

              {isSubjective ? (
                <div className="space-y-2">
                  <label htmlFor={`subj-${currentQuestion.id}`} className="block text-sm font-medium text-gray-700">
                    Your answer
                  </label>
                  <textarea
                    id={`subj-${currentQuestion.id}`}
                    value={typeof answers[currentQuestion.id] === 'string' ? answers[currentQuestion.id] : ''}
                    onChange={(e) => handleSubjectiveChange(currentQuestion.id, e.target.value)}
                    disabled={inputDisabled}
                    rows={10}
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-3 text-base text-gray-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
                    placeholder="Type your answer here…"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  {['A', 'B', 'C', 'D'].map((option) => (
                    <label
                      key={option}
                      className={`flex items-start p-4 border-2 rounded-lg cursor-pointer transition ${
                        answers[currentQuestion.id] === option
                          ? 'border-indigo-500 bg-indigo-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`question-${currentQuestion.id}`}
                        value={option}
                        checked={answers[currentQuestion.id] === option}
                        onChange={() => handleAnswerChange(currentQuestion.id, option)}
                        disabled={inputDisabled}
                        className="mt-1 mr-3"
                      />
                      <div className="leading-relaxed">
                        <span className="font-medium">{option}.</span>{' '}
                        <LatexText text={currentQuestion[`op_${option.toLowerCase()}`]} />
                      </div>
                    </label>
                  ))}
                </div>
              )}

              <div className="mt-6 flex justify-between">
                <button
                  type="button"
                  onClick={handlePrevious}
                  disabled={currentQuestionIndex === 0 || inputDisabled}
                  className="px-4 py-2 border border-gray-300 rounded-md disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  disabled={currentQuestionIndex === totalQuestions - 1 || inputDisabled}
                  className="px-4 py-2 border border-gray-300 rounded-md disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow p-4">
              <h3 className="font-semibold mb-4">Question Palette</h3>
              <div className="grid grid-cols-5 gap-2 mb-4">
                {questions.map((_, index) => {
                  const status = getQuestionStatus(index)
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => handleQuestionSelect(index)}
                      disabled={inputDisabled}
                      className={`w-10 h-10 rounded text-sm font-medium ${
                        status === 'answered'
                          ? 'bg-green-500 text-white'
                          : status === 'current'
                          ? 'bg-blue-500 text-white'
                          : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {index + 1}
                    </button>
                  )
                })}
              </div>

              <div className="space-y-2 text-sm mb-4">
                <div className="flex items-center">
                  <div className="w-4 h-4 bg-green-500 rounded mr-2"></div>
                  <span>Answered</span>
                </div>
                <div className="flex items-center">
                  <div className="w-4 h-4 bg-gray-200 rounded mr-2"></div>
                  <span>Not Visited</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSubmitClick}
                disabled={inputDisabled}
                className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                {submitMutation.isPending ? 'Submitting...' : 'Submit Exam'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default StudentExam
