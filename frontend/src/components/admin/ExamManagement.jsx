import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

function toCsvValue(v) {
  const s = v == null ? '' : String(v)
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function parseLocalDateTime(value) {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function parseExamStart(examDate, startTime) {
  if (!examDate || !startTime) return null
  const d = new Date(`${examDate}T${startTime}:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

function compareAfter(left, right) {
  return left && right && left.getTime() > right.getTime()
}

function getTimelineErrors(values) {
  const errors = {}
  const regStart = parseLocalDateTime(values.reg_start_date)
  const regEnd = parseLocalDateTime(values.reg_end_date)
  const correctionStart = parseLocalDateTime(values.correction_start_date)
  const correctionEnd = parseLocalDateTime(values.correction_end_date)
  const withdrawalLast = parseLocalDateTime(values.withdrawal_last_date)
  const admitRelease = parseLocalDateTime(values.admit_card_release_date)
  const examStart = parseExamStart(values.exam_date, values.start_time)

  if (regStart && regEnd && !compareAfter(regEnd, regStart)) {
    errors.reg_end_date = 'Registration End must be after Registration Start.'
  }

  if (correctionStart && regEnd && !compareAfter(correctionStart, regEnd)) {
    errors.correction_start_date = 'Correction Start must be after Registration End.'
  }

  if (correctionStart && correctionEnd && !compareAfter(correctionEnd, correctionStart)) {
    errors.correction_end_date = 'Correction End must be after Correction Start.'
  }

  if (correctionEnd && regEnd && !compareAfter(correctionEnd, regEnd)) {
    errors.correction_end_date = errors.correction_end_date || 'Correction End must be after Registration End.'
  }

  if (withdrawalLast && regEnd && !compareAfter(withdrawalLast, regEnd)) {
    errors.withdrawal_last_date = 'Withdrawal Last Date must be after Registration End.'
  }

  if (admitRelease && correctionEnd && !compareAfter(admitRelease, correctionEnd)) {
    errors.admit_card_release_date = 'Admit Card Release Date must be after Correction End.'
  }

  if (admitRelease && withdrawalLast && !compareAfter(admitRelease, withdrawalLast)) {
    errors.admit_card_release_date =
      errors.admit_card_release_date || 'Admit Card Release Date must be after Withdrawal Last Date.'
  }

  if (examStart && admitRelease && !compareAfter(examStart, admitRelease)) {
    errors.exam_date = 'Exam Date must be after the Admit Card release date.'
    errors.start_time = 'Exam Date must be after the Admit Card release date.'
  }

  return errors
}

const ExamManagement = ({ onViewExamStats }) => {
  const [showAddModal, setShowAddModal] = useState(false)
  const [editExam, setEditExam] = useState(null)
  const [manageExam, setManageExam] = useState(null)
  const [isDownloadingCsv, setIsDownloadingCsv] = useState(false)
  const [timelineErrors, setTimelineErrors] = useState({})
  const [previewRows, setPreviewRows] = useState([])
  const [mcqMarksExceedError, setMcqMarksExceedError] = useState('')
  const [formData, setFormData] = useState({
    title: '',
    subject_id: '',
    exam_date: '',
    start_time: '',
    reg_start_date: '',
    reg_end_date: '',
    correction_start_date: '',
    correction_end_date: '',
    withdrawal_last_date: '',
    admit_card_release_date: '',
    total_marks: 100,
    duration: 60,
    passing_marks: 50,
    easy_count: 5,
    medium_count: 10,
    hard_count: 5,
    num_objective: 20,
    num_subjective: 0,
    subjective_easy_count: 0,
    subjective_medium_count: 0,
    subjective_hard_count: 0,
    mcq_weight: 0,
    subjective_weight: 0,
    minAge: '',
    maxAge: '',
    require10th: false,
    require12th: false
  })

  const queryClient = useQueryClient()

  const resetForm = () =>
    setFormData({
      title: '',
      subject_id: '',
      exam_date: '',
      start_time: '',
      reg_start_date: '',
      reg_end_date: '',
      correction_start_date: '',
      correction_end_date: '',
      withdrawal_last_date: '',
      admit_card_release_date: '',
      total_marks: 100,
      duration: 60,
      passing_marks: 50,
      easy_count: 5,
      medium_count: 10,
      hard_count: 5,
      num_objective: 20,
      num_subjective: 0,
      subjective_easy_count: 0,
      subjective_medium_count: 0,
      subjective_hard_count: 0,
      mcq_weight: 0,
      subjective_weight: 0,
      minAge: '',
      maxAge: '',
      require10th: false,
      require12th: false
    })

  const { data: subjects } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => {
      const res = await axios.get('/api/subjects')
      return res.data
    }
  })

  const { data: exams, isLoading } = useQuery({
    queryKey: ['exams'],
    queryFn: async () => {
      const res = await axios.get('/api/exams')
      return res.data
    },
    refetchInterval: 5000
  })

  const { data: candidatesData, isLoading: candidatesLoading, refetch: refetchCandidates } = useQuery({
    queryKey: ['exam-candidates', manageExam?.id],
    queryFn: async () => {
      const res = await axios.get(`/api/exams/${manageExam.id}/registrations`)
      return res.data
    },
    enabled: !!manageExam?.id,
    retry: 1,
    refetchOnWindowFocus: false
  })

  // Deterministic Preview Weightage computed locally (no backend randomness).

  const downloadCandidatesCsv = async () => {
    if (!candidatesData?.registrations) return
    try {
      setIsDownloadingCsv(true)
      const rows = candidatesData.registrations
      const header = [
        'Student Name',
        'Email',
        'Registration Date',
        'Eligible',
        'Appeared'
      ]
      const lines = [
        header.map(toCsvValue).join(','),
        ...rows.map((r) =>
          [
            r.user?.name || '',
            r.user?.email || '',
            r.registered_at || '',
            r.eligible ? 'Eligible' : 'Ineligible',
            r.appeared ? 'Yes' : 'No'
          ]
            .map(toCsvValue)
            .join(',')
        )
      ]
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `exam_${manageExam.id}_candidates.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } finally {
      setIsDownloadingCsv(false)
    }
  }

  const createMutation = useMutation({
    mutationFn: (data) => axios.post('/api/exams', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      queryClient.invalidateQueries({ queryKey: ['admin-exam-stats'] })
      queryClient.invalidateQueries({ queryKey: ['exam-candidates'] })
      setShowAddModal(false)
      setEditExam(null)
      resetForm()
    },
    onError: (e) => alert(e.response?.data?.error || e.message)
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => axios.put(`/api/exams/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams'] })
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      queryClient.invalidateQueries({ queryKey: ['admin-exam-stats'] })
      queryClient.invalidateQueries({ queryKey: ['exam-candidates'] })
      setShowAddModal(false)
      setEditExam(null)
      resetForm()
    },
    onError: (e) => alert(e.response?.data?.error || e.message)
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => axios.delete(`/api/exams/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams'] })
    }
  })

  const reminderMutation = useMutation({
    mutationFn: (examId) => axios.post(`/api/admin/exams/${examId}/send-reminders`),
    onSuccess: (res) => {
      const sent = res?.data?.emails_sent ?? 0
      const total = res?.data?.eligible_recipients ?? 0
      alert(`Reminder emails processed. Sent: ${sent} / ${total}`)
    },
    onError: (e) => alert(e.response?.data?.error || e.message)
  })

  const handleSubmit = (e) => {
    e.preventDefault()
    if (mcqMarksExceedError) {
      return
    }
    const errors = getTimelineErrors(formData)
    setTimelineErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }
    const startDateTime =
      formData.exam_date && formData.start_time
        ? `${formData.exam_date}T${formData.start_time}:00`
        : ''
    const buildDateTimeOrEmpty = (v) => (v ? `${v}:00` : '')
    const payload = {
      ...formData,
      start_datetime: startDateTime,
      reg_start_date: buildDateTimeOrEmpty(formData.reg_start_date),
      reg_end_date: buildDateTimeOrEmpty(formData.reg_end_date),
      correction_start_date: buildDateTimeOrEmpty(formData.correction_start_date),
      correction_end_date: buildDateTimeOrEmpty(formData.correction_end_date),
      withdrawal_last_date: buildDateTimeOrEmpty(formData.withdrawal_last_date),
      admit_card_release_date: buildDateTimeOrEmpty(formData.admit_card_release_date),
      subject_id: parseInt(formData.subject_id, 10),
      num_objective: parseInt(formData.num_objective, 10) || 0,
      num_subjective: parseInt(formData.num_subjective, 10) || 0,
      mcq_weight: Number(formData.mcq_weight) || 0,
      subjective_weight: Number(formData.subjective_weight) || 0,
      minAge: formData.minAge === '' ? null : parseInt(formData.minAge, 10),
      maxAge: formData.maxAge === '' ? null : parseInt(formData.maxAge, 10)
    }
    if (editExam) {
      updateMutation.mutate({ id: editExam.id, data: payload })
      return
    }
    createMutation.mutate(payload)
  }

  const openCreateModal = () => {
    setEditExam(null)
    resetForm()
    setTimelineErrors({})
    setPreviewRows([])
    setMcqMarksExceedError('')
    setShowAddModal(true)
  }

  const openEditModal = (exam) => {
    setEditExam(exam)
    const dt = exam.start_time ? new Date(exam.start_time) : null
    const hasValidDt = dt && !Number.isNaN(dt.getTime())
    const toLocalInput = (value) => {
      if (!value) return ''
      const d = new Date(value)
      if (Number.isNaN(d.getTime())) return ''
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      return local.toISOString().slice(0, 16)
    }
    setFormData({
      title: exam.title || '',
      subject_id: exam.subject_id ? String(exam.subject_id) : '',
      exam_date: hasValidDt ? dt.toISOString().slice(0, 10) : '',
      start_time: hasValidDt ? dt.toISOString().slice(11, 16) : '',
      reg_start_date: toLocalInput(exam.reg_start_date || exam.registration_start_date),
      reg_end_date: toLocalInput(exam.reg_end_date || exam.registration_end_date),
      correction_start_date: toLocalInput(exam.correction_start_date),
      correction_end_date: toLocalInput(exam.correction_end_date || exam.correction_last_date),
      withdrawal_last_date: toLocalInput(exam.withdrawal_last_date),
      admit_card_release_date: toLocalInput(exam.admit_card_release_date),
      total_marks: exam.total_marks ?? 100,
      duration: exam.duration ?? 60,
      passing_marks: exam.passing_marks ?? 50,
      easy_count: exam.easy_count ?? 5,
      medium_count: exam.medium_count ?? 10,
      hard_count: exam.hard_count ?? 5,
      num_objective: exam.num_objective ?? 10,
      num_subjective: exam.num_subjective ?? 0,
      subjective_easy_count: exam.subjective_easy_count ?? 0,
      subjective_medium_count: exam.subjective_medium_count ?? 0,
      subjective_hard_count: exam.subjective_hard_count ?? 0,
      mcq_weight: exam.mcq_weight ?? 0,
      subjective_weight: exam.subjective_weight ?? 0,
      minAge: exam.minAge ?? '',
      maxAge: exam.maxAge ?? '',
      require10th: Boolean(exam.require10th),
      require12th: Boolean(exam.require12th)
    })
    // Best-effort subjective difficulty split when subjective breakdown isn't present.
    const subjTotal = Number(exam.num_subjective ?? 0)
    const hasBreakdown =
      Number(exam.subjective_easy_count ?? 0) + Number(exam.subjective_medium_count ?? 0) + Number(exam.subjective_hard_count ?? 0) > 0
    const denom = Number(exam.easy_count ?? 0) + Number(exam.medium_count ?? 0) + Number(exam.hard_count ?? 0)
    if (subjTotal > 0 && denom > 0 && !hasBreakdown) {
      const easy = Math.round(subjTotal * (Number(exam.easy_count ?? 0) / denom))
      const med = Math.round(subjTotal * (Number(exam.medium_count ?? 0) / denom))
      const hard = Math.max(0, subjTotal - easy - med)
      setFormData((prev) => ({
        ...prev,
        subjective_easy_count: easy,
        subjective_medium_count: med,
        subjective_hard_count: hard
      }))
    }
    setPreviewRows([])
    setMcqMarksExceedError('')
    setTimelineErrors({})
    setShowAddModal(true)
  }

  const marksLocked = Boolean(editExam?.has_started || editExam?.has_completed)
  const isSubmitting = createMutation.isPending || updateMutation.isPending
  const totalMarksValue = Number(formData.total_marks) || 0

  const mcqCount = Number(formData.easy_count) + Number(formData.medium_count) + Number(formData.hard_count)
  const subjectiveCount =
    Number(formData.subjective_easy_count) + Number(formData.subjective_medium_count) + Number(formData.subjective_hard_count)

  // Keep totals in sync (read-only fields in the modal reflect these).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setFormData((prev) => {
      const nextNumObjective = mcqCount
      const nextNumSubjective = subjectiveCount
      if (Number(prev.num_objective) === nextNumObjective && Number(prev.num_subjective) === nextNumSubjective) return prev
      return { ...prev, num_objective: nextNumObjective, num_subjective: nextNumSubjective }
    })
  }, [mcqCount, subjectiveCount])

  const mcqWeight = Number(formData.mcq_weight) || 0
  const subjectiveWeight = Number(formData.subjective_weight) || 0

  const mcqSubtotal = mcqCount * mcqWeight
  const mcqMarksExceed = mcqWeight > 0 && mcqSubtotal > totalMarksValue

  function round2(n) {
    const x = Number(n)
    if (!Number.isFinite(x)) return 0
    return Math.round(x * 100) / 100
  }

  useEffect(() => {
    if (!showAddModal) return

    if (!Number.isFinite(totalMarksValue) || totalMarksValue <= 0) {
      setPreviewRows([])
      setMcqMarksExceedError('')
      return
    }

    if (mcqMarksExceed) {
      setPreviewRows([])
      setMcqMarksExceedError('MCQ marks exceed Total Exam Marks.')
      return
    }

    setMcqMarksExceedError('')

    const FACTOR = { Easy: 1, Medium: 2, Hard: 3 }
    const mcqBuckets = [
      { type: 'MCQ', difficulty: 'Easy', count: Number(formData.easy_count) || 0 },
      { type: 'MCQ', difficulty: 'Medium', count: Number(formData.medium_count) || 0 },
      { type: 'MCQ', difficulty: 'Hard', count: Number(formData.hard_count) || 0 }
    ]
    const subjBuckets = [
      { type: 'Subjective', difficulty: 'Easy', count: Number(formData.subjective_easy_count) || 0 },
      { type: 'Subjective', difficulty: 'Medium', count: Number(formData.subjective_medium_count) || 0 },
      { type: 'Subjective', difficulty: 'Hard', count: Number(formData.subjective_hard_count) || 0 }
    ]

    const rows = []
    for (const b of mcqBuckets) {
      for (let i = 1; i <= (b.count || 0); i++) rows.push({ kind: `${b.type}-${b.difficulty}-${i}`, type: b.type, difficulty: b.difficulty, factor: FACTOR[b.difficulty] })
    }
    for (const b of subjBuckets) {
      for (let i = 1; i <= (b.count || 0); i++) rows.push({ kind: `${b.type}-${b.difficulty}-${i}`, type: b.type, difficulty: b.difficulty, factor: FACTOR[b.difficulty] })
    }

    if (rows.length === 0) {
      setPreviewRows([])
      return
    }

    const totalMarks = totalMarksValue
    const marks = new Array(rows.length).fill(0)

    if (mcqWeight > 0) {
      // Priority rule: allocate MCQs first, then distribute remaining among Subjective by difficulty.
      let remaining = round2(totalMarks - mcqCount * mcqWeight)
      let subFactorSum = 0
      for (let idx = 0; idx < rows.length; idx++) {
        if (rows[idx].type !== 'Subjective') continue
        subFactorSum += rows[idx].factor
      }

      for (let i = 0; i < rows.length; i++) {
        if (rows[i].type === 'MCQ') {
          marks[i] = round2(mcqWeight)
        } else {
          marks[i] = subFactorSum > 0 ? round2((remaining * rows[i].factor) / subFactorSum) : 0
        }
      }
    } else {
      // Normalization rule: allocate by difficulty factors.
      let factorSum = 0
      const useSubjectiveWeight = subjectiveWeight > 0
      for (let i = 0; i < rows.length; i++) {
        const f = rows[i].type === 'Subjective' && useSubjectiveWeight ? rows[i].factor * subjectiveWeight : rows[i].factor
        factorSum += f
      }

      if (factorSum > 0) {
        for (let i = 0; i < rows.length; i++) {
          const f = rows[i].type === 'Subjective' && useSubjectiveWeight ? rows[i].factor * subjectiveWeight : rows[i].factor
          marks[i] = round2((totalMarks * f) / factorSum)
        }
      }
    }

    // Ensure exact sum matches Total Marks after rounding.
    const currentSum = round2(marks.reduce((s, v) => s + Number(v || 0), 0))
    const diff = round2(totalMarks - currentSum)
    if (rows.length > 0) {
      marks[marks.length - 1] = round2(Number(marks[marks.length - 1]) + diff)
    }

    setPreviewRows(
      rows.map((r, idx) => ({
        rowLabel: idx + 1,
        type: r.type,
        difficulty: r.difficulty,
        maxMarks: round2(marks[idx])
      }))
    )
  }, [
    showAddModal,
    totalMarksValue,
    mcqMarksExceed,
    mcqWeight,
    subjectiveWeight,
    formData.easy_count,
    formData.medium_count,
    formData.hard_count,
    formData.subjective_easy_count,
    formData.subjective_medium_count,
    formData.subjective_hard_count
  ])

  const submitDisabled = isSubmitting || Boolean(mcqMarksExceedError)
  const inputClassName = (field) =>
    `mt-1 block w-full px-3 py-2 border rounded-md ${
      timelineErrors[field] ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : 'border-gray-300'
    }`

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold">Exam Management</h2>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          Create Exam
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">ID</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Subject</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Start</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Duration</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Marks</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Passing Marks</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Questions</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isLoading ? (
              <tr>
                <td colSpan="9" className="px-6 py-4 text-center">Loading...</td>
              </tr>
            ) : exams?.length === 0 ? (
              <tr>
                <td colSpan="9" className="px-6 py-4 text-center">No exams found</td>
              </tr>
            ) : (
              exams?.map((exam) => (
                <tr key={exam.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{exam.id}</td>
                  <td className="px-6 py-4 text-sm text-gray-900">{exam.title}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{exam.subject?.name}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {exam.start_time ? new Date(exam.start_time).toLocaleString() : '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{exam.duration} min</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{exam.total_marks}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{exam.passing_marks}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    MCQ:{exam.num_objective ?? 0} Subj:{exam.num_subjective ?? 0}
                    <span className="block text-xs text-gray-400 mt-0.5">
                      E:{exam.easy_count} M:{exam.medium_count} H:{exam.hard_count}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <button
                      type="button"
                      onClick={() => openEditModal(exam)}
                      className="text-indigo-700 hover:text-indigo-900 mr-4 font-medium inline-flex items-center gap-1"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-8.29 8.29a1 1 0 01-.423.257l-3 1a1 1 0 01-1.264-1.264l1-3a1 1 0 01.257-.423l8.892-8.892z" />
                      </svg>
                      Edit
                    </button>
                    {typeof onViewExamStats === 'function' && (
                      <button
                        type="button"
                        onClick={() => onViewExamStats(exam)}
                        className="text-emerald-700 hover:text-emerald-900 mr-4 font-medium"
                      >
                        View stats
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setManageExam(exam)
                        queueMicrotask(() => refetchCandidates())
                      }}
                      className="text-indigo-600 hover:text-indigo-900 mr-4"
                    >
                      Manage Candidates
                    </button>
                    <button
                      type="button"
                      onClick={() => reminderMutation.mutate(exam.id)}
                      disabled={reminderMutation.isPending}
                      className="text-emerald-600 hover:text-emerald-900 mr-4 disabled:opacity-60"
                    >
                      {reminderMutation.isPending ? 'Sending...' : 'Send Reminder'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(exam.id)}
                      className="text-red-600 hover:text-red-900"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">
              {editExam ? `Edit Exam #${editExam.id}` : 'Create New Exam'}
            </h3>
            {marksLocked && (
              <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Total marks and question counts are locked because this exam has already started/completed.
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Title</label>
                <input
                  required
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Subject</label>
                <select
                  required
                  value={formData.subject_id}
                  onChange={(e) => setFormData({ ...formData, subject_id: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                >
                  <option value="">Select Subject</option>
                  {subjects?.map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Exam Date</label>
                  <input
                    required
                    type="date"
                    value={formData.exam_date}
                    min={formData.admit_card_release_date ? formData.admit_card_release_date.slice(0, 10) : undefined}
                    onChange={(e) => {
                      const next = { ...formData, exam_date: e.target.value }
                      setFormData(next)
                      setTimelineErrors(getTimelineErrors(next))
                    }}
                    className={inputClassName('exam_date')}
                  />
                  {timelineErrors.exam_date && (
                    <p className="mt-1 text-xs text-red-600">{timelineErrors.exam_date}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Start Time</label>
                  <input
                    required
                    type="time"
                    value={formData.start_time}
                    onChange={(e) => {
                      const next = { ...formData, start_time: e.target.value }
                      setFormData(next)
                      setTimelineErrors(getTimelineErrors(next))
                    }}
                    className={inputClassName('start_time')}
                  />
                  {timelineErrors.start_time && (
                    <p className="mt-1 text-xs text-red-600">{timelineErrors.start_time}</p>
                  )}
                </div>
              </div>
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50/80 space-y-3">
                <h4 className="text-sm font-semibold text-gray-900">Important Schedule/Timeline</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Registration Start</label>
                    <input
                      type="datetime-local"
                      value={formData.reg_start_date}
                      onChange={(e) => {
                        const next = { ...formData, reg_start_date: e.target.value }
                        setFormData(next)
                        setTimelineErrors(getTimelineErrors(next))
                      }}
                      className={inputClassName('reg_start_date')}
                    />
                    {timelineErrors.reg_start_date && (
                      <p className="mt-1 text-xs text-red-600">{timelineErrors.reg_start_date}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Registration End</label>
                    <input
                      type="datetime-local"
                      value={formData.reg_end_date}
                      min={formData.reg_start_date || undefined}
                      onChange={(e) => {
                        const next = { ...formData, reg_end_date: e.target.value }
                        setFormData(next)
                        setTimelineErrors(getTimelineErrors(next))
                      }}
                      className={inputClassName('reg_end_date')}
                    />
                    {timelineErrors.reg_end_date && (
                      <p className="mt-1 text-xs text-red-600">{timelineErrors.reg_end_date}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Correction Start</label>
                    <input
                      type="datetime-local"
                      value={formData.correction_start_date}
                      min={formData.reg_end_date || undefined}
                      onChange={(e) => {
                        const next = { ...formData, correction_start_date: e.target.value }
                        setFormData(next)
                        setTimelineErrors(getTimelineErrors(next))
                      }}
                      className={inputClassName('correction_start_date')}
                    />
                    {timelineErrors.correction_start_date && (
                      <p className="mt-1 text-xs text-red-600">{timelineErrors.correction_start_date}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Correction End</label>
                    <input
                      type="datetime-local"
                      value={formData.correction_end_date}
                      min={formData.correction_start_date || formData.reg_end_date || undefined}
                      onChange={(e) => {
                        const next = { ...formData, correction_end_date: e.target.value }
                        setFormData(next)
                        setTimelineErrors(getTimelineErrors(next))
                      }}
                      className={inputClassName('correction_end_date')}
                    />
                    {timelineErrors.correction_end_date && (
                      <p className="mt-1 text-xs text-red-600">{timelineErrors.correction_end_date}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Withdrawal Last Date</label>
                    <input
                      type="datetime-local"
                      value={formData.withdrawal_last_date}
                      min={formData.reg_end_date || undefined}
                      onChange={(e) => {
                        const next = { ...formData, withdrawal_last_date: e.target.value }
                        setFormData(next)
                        setTimelineErrors(getTimelineErrors(next))
                      }}
                      className={inputClassName('withdrawal_last_date')}
                    />
                    {timelineErrors.withdrawal_last_date && (
                      <p className="mt-1 text-xs text-red-600">{timelineErrors.withdrawal_last_date}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Admit Card Release Date</label>
                    <input
                      type="datetime-local"
                      value={formData.admit_card_release_date}
                      min={
                        formData.correction_end_date || formData.withdrawal_last_date || formData.reg_end_date || undefined
                      }
                      onChange={(e) => {
                        const next = { ...formData, admit_card_release_date: e.target.value }
                        setFormData(next)
                        setTimelineErrors(getTimelineErrors(next))
                      }}
                      className={inputClassName('admit_card_release_date')}
                    />
                    {timelineErrors.admit_card_release_date && (
                      <p className="mt-1 text-xs text-red-600">{timelineErrors.admit_card_release_date}</p>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Total Marks</label>
                  <input
                    required
                    type="number"
                    value={formData.total_marks}
                    disabled={marksLocked}
                    onChange={(e) => setFormData({ ...formData, total_marks: parseInt(e.target.value) })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Duration (minutes)</label>
                  <input
                    required
                    type="number"
                    value={formData.duration}
                    onChange={(e) => setFormData({ ...formData, duration: parseInt(e.target.value) })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Passing Marks</label>
                  <input
                    required
                    type="number"
                    value={formData.passing_marks}
                    onChange={(e) => setFormData({ ...formData, passing_marks: parseInt(e.target.value) })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Easy Questions</label>
                  <input
                    required
                    type="number"
                    value={formData.easy_count}
                    disabled={marksLocked}
                    onChange={(e) => setFormData({ ...formData, easy_count: parseInt(e.target.value) })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Medium Questions</label>
                  <input
                    required
                    type="number"
                    value={formData.medium_count}
                    disabled={marksLocked}
                    onChange={(e) => setFormData({ ...formData, medium_count: parseInt(e.target.value) })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Hard Questions</label>
                  <input
                    required
                    type="number"
                    value={formData.hard_count}
                    disabled={marksLocked}
                    onChange={(e) => setFormData({ ...formData, hard_count: parseInt(e.target.value) })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Number of MCQs</label>
                  <input
                    type="number"
                    min={0}
                    value={mcqCount}
                    disabled
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                  <p className="mt-1 text-xs text-gray-500">Random from bank (question_type = MCQ).</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Number of Subjective Questions</label>
                  <input
                    type="number"
                    min={0}
                    value={subjectiveCount}
                    disabled
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                  <p className="mt-1 text-xs text-gray-500">Random subjective (question_type = Subjective).</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Subjective Easy</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.subjective_easy_count}
                    disabled={marksLocked}
                    onChange={(e) =>
                      setFormData({ ...formData, subjective_easy_count: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Subjective Medium</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.subjective_medium_count}
                    disabled={marksLocked}
                    onChange={(e) =>
                      setFormData({ ...formData, subjective_medium_count: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Subjective Hard</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.subjective_hard_count}
                    disabled={marksLocked}
                    onChange={(e) =>
                      setFormData({ ...formData, subjective_hard_count: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-100"
                  />
                </div>
              </div>
              {mcqMarksExceedError && (
                <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {mcqMarksExceedError}
                </div>
              )}

              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50/80 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-gray-900">Preview Weightage</h4>
                  <span className="text-xs text-gray-600">
                    Distributed: {Number(previewRows.reduce((s, r) => s + Number(r.maxMarks || 0), 0)).toFixed(2)} /{' '}
                    {Number(totalMarksValue).toFixed(2)}
                  </span>
                </div>
                <div className="max-h-44 overflow-y-auto border rounded bg-white">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Question</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Difficulty</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Max Marks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {previewRows.length === 0 ? (
                        <tr>
                          <td className="px-3 py-2 text-sm text-gray-500" colSpan={4}>
                            No preview available for current configuration.
                          </td>
                        </tr>
                      ) : (
                        previewRows.map((row) => (
                          <tr key={row.rowLabel}>
                            <td className="px-3 py-2 text-xs text-gray-700">#{row.rowLabel}</td>
                            <td className="px-3 py-2 text-xs text-gray-700">{row.type}</td>
                            <td className="px-3 py-2 text-xs text-gray-700">{row.difficulty}</td>
                            <td className="px-3 py-2 text-xs text-gray-900 text-right font-semibold">
                              {Number(row.maxMarks || 0).toFixed(2)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50/80 space-y-3">
                <h4 className="text-sm font-semibold text-gray-900">Set Eligibility</h4>
                <p className="text-xs text-gray-600">
                  Leave min/max age empty to skip age rules. Academic rules use at least 33% marks as &quot;passed&quot;.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Min Age</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={formData.minAge}
                      onChange={(e) => setFormData({ ...formData, minAge: e.target.value })}
                      placeholder="e.g. 18"
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">Max Age</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={formData.maxAge}
                      onChange={(e) => setFormData({ ...formData, maxAge: e.target.value })}
                      placeholder="e.g. 24"
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 sm:gap-6">
                  <label className="inline-flex items-center gap-2 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      checked={formData.require10th}
                      onChange={(e) => setFormData({ ...formData, require10th: e.target.checked })}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Must be 10th Passed
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      checked={formData.require12th}
                      onChange={(e) => setFormData({ ...formData, require12th: e.target.checked })}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Must be 12th Passed
                  </label>
                </div>
              </div>

              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false)
                    setEditExam(null)
                    resetForm()
                        setTimelineErrors({})
                  }}
                  className="px-4 py-2 border border-gray-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitDisabled}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Saving...' : editExam ? 'Update Exam' : 'Create Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {manageExam && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-4 mb-4">
              <div>
                <h3 className="text-lg font-semibold">Manage Candidates</h3>
                <p className="text-sm text-gray-600">
                  Exam #{manageExam.id} · {manageExam.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageExam(null)}
                className="px-3 py-2 border border-gray-300 rounded-md"
              >
                Close
              </button>
            </div>

            <div className="flex justify-end mb-3">
              <button
                type="button"
                onClick={downloadCandidatesCsv}
                disabled={isDownloadingCsv || !candidatesData?.registrations}
                className="px-4 py-2 bg-gray-900 text-white rounded-md hover:bg-gray-800 disabled:opacity-60"
              >
                {isDownloadingCsv ? 'Preparing...' : 'Download CSV'}
              </button>
            </div>

            <div className="bg-white rounded-lg shadow overflow-hidden border">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Student
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Registration Date
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Eligibility
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Appeared
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Documents
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {candidatesLoading ? (
                    <tr>
                      <td colSpan="5" className="px-4 py-4 text-center">
                        Loading candidates...
                      </td>
                    </tr>
                  ) : (candidatesData?.registrations || []).length === 0 ? (
                    <tr>
                      <td colSpan="5" className="px-4 py-4 text-center text-gray-500">
                        No registrations found
                      </td>
                    </tr>
                  ) : (
                    candidatesData.registrations.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-4 text-sm">
                          <div className="font-medium text-gray-900">{r.user?.name || '—'}</div>
                          <div className="text-gray-500">{r.user?.email || '—'}</div>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">
                          {r.registered_at ? new Date(r.registered_at).toLocaleString() : '—'}
                        </td>
                        <td className="px-4 py-4 text-sm">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              r.eligible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                            }`}
                            title={!r.eligible && r.eligibility_reasons?.length ? r.eligibility_reasons.join('\n') : ''}
                          >
                            {r.eligible ? 'Eligible' : 'Ineligible'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-700">
                          {r.appeared ? 'Yes' : 'No'}
                        </td>
                        <td className="px-4 py-4 text-xs text-gray-700 space-y-1">
                          <div>
                            <span className="font-medium">Photo:</span>{' '}
                            {r.documents?.photo_url ? <a href={`/${r.documents.photo_url.replace(/\\/g, '/')}`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">View</a> : '—'}
                          </div>
                          <div>
                            <span className="font-medium">Sign:</span>{' '}
                            {r.documents?.signature_url ? <a href={`/${r.documents.signature_url.replace(/\\/g, '/')}`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">View</a> : '—'}
                          </div>
                          <div>
                            <span className="font-medium">10th:</span>{' '}
                            {r.documents?.marksheet_10_url ? <a href={`/${r.documents.marksheet_10_url.replace(/\\/g, '/')}`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">View</a> : '—'}
                          </div>
                          <div>
                            <span className="font-medium">12th:</span>{' '}
                            {r.documents?.marksheet_12_url ? <a href={`/${r.documents.marksheet_12_url.replace(/\\/g, '/')}`} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">View</a> : '—'}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ExamManagement
