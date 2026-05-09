import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import QuestionBank from '../components/admin/QuestionBank'
import ExamManagement from '../components/admin/ExamManagement'
import SubjectManagement from '../components/admin/SubjectManagement'
import AdminSidebar from '../components/admin/AdminSidebar'
import ResultAudit from '../components/admin/ResultAudit'
import ExamAnalytics from '../components/admin/ExamAnalytics'

const StatCard = ({ title, value, colorClass, icon }) => (
  <div className={`rounded-lg p-4 shadow-sm border bg-white`}>
    <div className="flex items-center justify-between">
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase">{title}</p>
        <p className="mt-2 text-2xl font-bold text-gray-900 break-words">{value ?? '—'}</p>
      </div>
      <div className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${colorClass}`}>
        {icon}
      </div>
    </div>
  </div>
)

const IconUsers = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
    <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3Zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3Zm0 2c-2.33 0-7 1.17-7 3.5V21h14v-4.5C15 14.17 10.33 13 8 13Zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V21h6v-4.5c0-2.33-4.67-3.5-7-3.5Z" />
  </svg>
)
const IconCheck = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
    <path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" />
  </svg>
)
const IconPlay = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
    <path d="M8 5v14l11-7z" />
  </svg>
)
const IconExam = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm1 7V3.5L19.5 9z" />
  </svg>
)

const AdminDashboard = () => {
  const { user, logout } = useAuth()
  const [activeSection, setActiveSection] = useState('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [selectedExamId, setSelectedExamId] = useState(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewRow, setReviewRow] = useState(null)
  const [rejectMode, setRejectMode] = useState(false)
  const [rejectionReason, setRejectionReason] = useState('')
  const [rejectedDocTags, setRejectedDocTags] = useState([])
  const [savingDecision, setSavingDecision] = useState(false)
  const [toast, setToast] = useState(null)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2500)
    return () => clearTimeout(t)
  }, [toast])

  const openReview = (row) => {
    setReviewRow(row)
    setReviewOpen(true)
    setRejectMode(false)
    const rawReason = String(row?.rejection_reason || '')
    const foundTags = rawReason.match(/\[(Photo|Signature|10th Marksheet|12th Marksheet)\]/g) || []
    setRejectedDocTags(foundTags)
    setRejectionReason(rawReason.replace(/\[(Photo|Signature|10th Marksheet|12th Marksheet)\]/g, '').trim())
  }

  const closeReview = () => {
    setReviewOpen(false)
    setReviewRow(null)
    setRejectMode(false)
    setRejectionReason('')
    setRejectedDocTags([])
    setSavingDecision(false)
  }

  const statusTone = (s) => {
    const v = String(s || '').toLowerCase()
    if (v === 'approved') return 'bg-green-100 text-green-800 border-green-200'
    if (v === 'rejected') return 'bg-red-100 text-red-800 border-red-200'
    return 'bg-yellow-100 text-yellow-800 border-yellow-200'
  }

  const normalizeStatus = (s) => {
    const v = String(s || '').toLowerCase()
    if (v === 'approved') return 'approved'
    if (v === 'rejected') return 'rejected'
    return 'pending'
  }

  const docUrl = (p) => {
    if (!p) return null
    return `/${String(p).replace(/\\/g, '/')}`
  }

  const isImagePath = (p) => /\.(png|jpe?g|webp|gif)$/i.test(String(p || ''))
  const DOC_TAGS = [
    { label: 'Photo', key: 'photo_path', token: '[Photo]' },
    { label: 'Signature', key: 'signature_path', token: '[Signature]' },
    { label: '10th Marksheet', key: 'marksheet_10_url', token: '[10th Marksheet]' },
    { label: '12th Marksheet', key: 'marksheet_12_url', token: '[12th Marksheet]' }
  ]
  const finalRejectionReason = `${rejectedDocTags.join('')}${rejectionReason?.trim() ? ` ${rejectionReason.trim()}` : ''}`.trim()
  const isEdited = (fieldKey) => {
    const edited = reviewRow?.rectified_fields || reviewRow?.application?.rectified_fields || []
    return Array.isArray(edited) && edited.includes(fieldKey)
  }
  const EditedTag = ({ show }) =>
    show ? <span className="ml-1 inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Edited</span> : null

  const updateStatus = async (next) => {
    if (!reviewRow) return
    const applicationId = reviewRow.portal_application_id || reviewRow.application?.application_number || reviewRow.id
    const payload = { registrationId: reviewRow.id, applicationId, status: next }
    if (next === 'rejected') payload.rejection_reason = finalRejectionReason

    setSavingDecision(true)
    try {
      await axios.put('/api/admin/applications/update-status', payload)
      setToast({
        type: next === 'approved' ? 'success' : 'error',
        message: next === 'approved' ? 'Application Approved Successfully' : 'Application Rejected Successfully'
      })
      closeReview()
      await queryClient.invalidateQueries({ queryKey: ['exam-candidates', selectedExamId], exact: true })
      await queryClient.refetchQueries({ queryKey: ['exam-candidates', selectedExamId], exact: true })
    } catch (e) {
      setToast({ type: 'error', message: e?.response?.data?.error || 'Failed to update status' })
      setSavingDecision(false)
    }
  }

  const { data: stats } = useQuery({
    queryKey: ['admin-dashboard-stats'],
    queryFn: async () => (await axios.get('/api/admin/dashboard-stats')).data,
    enabled: !selectedExamId,
    retry: 1,
    refetchOnWindowFocus: false
  })

  const { data: examStats, isLoading: examStatsLoading } = useQuery({
    queryKey: ['admin-exam-stats', selectedExamId],
    queryFn: async () => (await axios.get(`/api/admin/exam-stats/${selectedExamId}`)).data,
    enabled: !!selectedExamId,
    retry: 1,
    refetchOnWindowFocus: false
  })

  const { data: examsList } = useQuery({
    queryKey: ['exams'],
    queryFn: async () => (await axios.get('/api/exams')).data,
    retry: 1,
    refetchOnWindowFocus: false
  })

  const { data: examRegistrations, isLoading: registrationsLoading } = useQuery({
    queryKey: ['exam-candidates', selectedExamId],
    queryFn: async () => (await axios.get(`/api/exams/${selectedExamId}/registrations`)).data,
    enabled: !!selectedExamId,
    retry: 1,
    refetchOnWindowFocus: false
  })

  const kpiSource = selectedExamId ? examStats : stats
  const kpiLoading = selectedExamId && examStatsLoading

  const reviewStatus = useMemo(() => normalizeStatus(reviewRow?.status), [reviewRow])
  const breadcrumbLabel = useMemo(() => {
    if (activeSection === 'applications') return 'Manage Applications'
    if (activeSection === 'questions') return 'Question Bank'
    if (activeSection === 'exams') return 'Exam Management'
    if (activeSection === 'result-audit') return 'Result Audit'
    if (activeSection === 'analytics') return 'Exam Analytics'
    if (activeSection === 'subjects') return 'Subject Management'
    return 'Dashboard Home'
  }, [activeSection])

  return (
    <div className="min-h-screen bg-gray-50">
      {toast ? (
        <div
          className={`fixed top-4 right-4 z-50 rounded-md border px-4 py-2 text-sm shadow ${
            toast.type === 'success' ? 'bg-green-50 border-green-200 text-green-900' : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {toast.message}
        </div>
      ) : null}

      <AdminSidebar
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        onLogout={logout}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="md:ml-[260px] min-h-screen">
        <header className="bg-white border-b border-gray-200">
          <div className="px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                className="md:hidden px-3 py-2 rounded-md border text-sm bg-white hover:bg-gray-50"
              >
                Menu
              </button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
                <p className="text-sm text-gray-600">Welcome, {user?.name}</p>
              </div>
            </div>
            {selectedExamId && examStats?.exam?.title ? (
              <p className="text-sm text-indigo-700 font-medium hidden sm:block">
                Analytics: {examStats.exam.title}
              </p>
            ) : null}
          </div>
        </header>

        <div className="px-4 sm:px-6 lg:px-8 py-6">
          <div className="mb-4 text-sm text-gray-600">
            Admin <span className="mx-2 text-gray-400">&gt;</span>{' '}
            <span className="text-gray-900 font-medium">{breadcrumbLabel}</span>
          </div>

          {(activeSection === 'overview' || activeSection === 'applications' || activeSection === 'result-audit' || activeSection === 'analytics') && (
            <div className="mb-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="admin-exam-select" className="text-sm font-medium text-gray-700">
              Select exam
            </label>
            <select
              id="admin-exam-select"
              value={selectedExamId ?? ''}
              onChange={(e) => {
                const v = e.target.value
                setSelectedExamId(v === '' ? null : parseInt(v, 10))
              }}
              className="block rounded-md border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 min-w-[12rem]"
            >
              <option value="">Overall (all exams)</option>
              {examsList?.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title}
                </option>
              ))}
            </select>
          </div>
          {selectedExamId && (
            <button
              type="button"
              onClick={() => setSelectedExamId(null)}
              className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
            >
              Back to Overall Stats
            </button>
          )}
            </div>
          )}

        {activeSection === 'overview' && (
        <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Students"
            value={kpiLoading ? '…' : kpiSource?.totalRegistered}
            colorClass="bg-blue-600"
            icon={<IconUsers />}
          />
          <StatCard
            title="Total Eligible"
            value={kpiLoading ? '…' : kpiSource?.totalEligible}
            colorClass="bg-green-600"
            icon={<IconCheck />}
          />
          <StatCard
            title="Total Appeared"
            value={kpiLoading ? '…' : kpiSource?.totalAppeared}
            colorClass="bg-orange-500"
            icon={<IconPlay />}
          />
          <StatCard
            title={selectedExamId ? 'Exam' : 'Total Exams'}
            value={
              kpiLoading
                ? '…'
                : selectedExamId
                  ? examStats?.exam?.title ?? '—'
                  : stats?.totalExams
            }
            colorClass="bg-purple-600"
            icon={<IconExam />}
          />
        </div>
        )}

        {activeSection === 'applications' && !selectedExamId ? (
          <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">
            Select a specific exam to view and review registered applications.
          </div>
        ) : null}

        {activeSection === 'applications' && selectedExamId && (
          <div className="mb-8 rounded-lg border border-gray-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-gray-100 px-4 py-3 bg-gray-50">
              <h2 className="text-lg font-semibold text-gray-900">List of Registered Students</h2>
              <p className="text-sm text-gray-600 mt-0.5">
                Registrations for this exam only. Eligibility follows age and academic rules for this exam.
              </p>
            </div>
            <div className="overflow-x-auto">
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
                      Status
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
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Application PDF
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {registrationsLoading ? (
                    <tr>
                      <td colSpan="8" className="px-4 py-6 text-center text-gray-600">
                        Loading registrations…
                      </td>
                    </tr>
                  ) : (examRegistrations?.registrations || []).length === 0 ? (
                    <tr>
                      <td colSpan="8" className="px-4 py-6 text-center text-gray-500">
                        No registrations for this exam
                      </td>
                    </tr>
                  ) : (
                    examRegistrations.registrations.map((r) => (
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
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${statusTone(
                              normalizeStatus(r.status)
                            )}`}
                          >
                            {normalizeStatus(r.status) === 'approved'
                              ? 'Approved'
                              : normalizeStatus(r.status) === 'rejected'
                                ? 'Rejected'
                                : 'Pending'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              r.eligible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                            }`}
                            title={
                              !r.eligible && r.eligibility_reasons?.length
                                ? r.eligibility_reasons.join('\n')
                                : ''
                            }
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
                      <td className="px-4 py-4 text-sm">
                        {r.application?.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await axios.get(`/api/applications/${r.application.id}/download`, {
                                responseType: 'blob'
                              })
                              const blob = new Blob([res.data], { type: 'application/pdf' })
                              const url = URL.createObjectURL(blob)
                              const a = document.createElement('a')
                              a.href = url
                              const base = r.portal_application_id || r.application.application_number || 'UPSC-Application'
                              a.download = `${base}-Application-Form.pdf`
                              document.body.appendChild(a)
                              a.click()
                              a.remove()
                              URL.revokeObjectURL(url)
                            }}
                            className="inline-flex items-center px-3 py-1.5 rounded-md bg-gray-900 text-white text-sm hover:bg-gray-800"
                          >
                            View/Download PDF Application
                          </button>
                        ) : (
                          <span className="text-gray-500">—</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <button
                          type="button"
                          onClick={() => openReview(r)}
                          className="inline-flex items-center px-3 py-1.5 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 text-sm hover:bg-indigo-100"
                        >
                          Review
                        </button>
                      </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {reviewOpen && reviewRow ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={closeReview} />
            <div className="relative w-full max-w-4xl bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden">
              <div className="px-5 py-4 border-b bg-gray-50 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Application Review</h3>
                  <div className="mt-1 text-xs text-gray-600 space-y-0.5">
                    <div>
                      <span className="font-medium">Portal Application ID:</span>{' '}
                      {reviewRow.portal_application_id || '—'}
                    </div>
                    <div>
                      <span className="font-medium">Current status:</span>{' '}
                      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusTone(reviewStatus)}`}>
                        {reviewStatus === 'approved' ? 'Approved' : reviewStatus === 'rejected' ? 'Rejected' : 'Pending'}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeReview}
                  className="px-3 py-1.5 rounded-md border bg-white text-sm hover:bg-gray-50"
                >
                  Close
                </button>
              </div>

              <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-4">
                  <div className="rounded-md border p-4">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">Candidate Details</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div><div className="text-xs text-gray-500">Name<EditedTag show={isEdited('name')} /></div><div className="font-medium">{reviewRow.application?.name || reviewRow.user?.name || '—'}</div></div>
                      <div><div className="text-xs text-gray-500">Email<EditedTag show={isEdited('email')} /></div><div className="font-medium">{reviewRow.application?.email || reviewRow.user?.email || '—'}</div></div>
                      <div><div className="text-xs text-gray-500">Phone<EditedTag show={isEdited('phone')} /></div><div className="font-medium">{reviewRow.application?.phone || '—'}</div></div>
                      <div><div className="text-xs text-gray-500">DOB<EditedTag show={isEdited('dob')} /></div><div className="font-medium">{reviewRow.application?.dob ? new Date(reviewRow.application.dob).toLocaleDateString() : '—'}</div></div>
                      <div><div className="text-xs text-gray-500">Category</div><div className="font-medium">{reviewRow.application?.category || '—'}</div></div>
                      <div><div className="text-xs text-gray-500">Gender</div><div className="font-medium">{reviewRow.application?.gender || '—'}</div></div>
                    </div>
                  </div>

                  <div className="rounded-md border p-4">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">Academic Details</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div><div className="text-xs text-gray-500">10th Roll<EditedTag show={isEdited('roll_10th')} /></div><div className="font-medium">{reviewRow.application?.roll_10th || '—'}</div></div>
                      <div><div className="text-xs text-gray-500">12th Roll<EditedTag show={isEdited('roll_12th')} /></div><div className="font-medium">{reviewRow.application?.roll_12th || '—'}</div></div>
                      <div><div className="text-xs text-gray-500">10th Marks<EditedTag show={isEdited('marks_10th')} /></div><div className="font-medium">{reviewRow.application?.marks_10th ?? '—'}</div></div>
                      <div><div className="text-xs text-gray-500">12th Marks<EditedTag show={isEdited('marks_12th')} /></div><div className="font-medium">{reviewRow.application?.marks_12th ?? '—'}</div></div>
                    </div>
                  </div>

                  {reviewStatus === 'rejected' && (reviewRow.rejection_reason || '') ? (
                    <div className="rounded-md border border-red-200 bg-red-50 p-4">
                      <h4 className="text-sm font-semibold text-red-900 mb-1">Rejection Reason</h4>
                      <div className="text-sm text-red-900 whitespace-pre-wrap">{reviewRow.rejection_reason}</div>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-4">
                  <div className="rounded-md border p-4">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">Documents</h4>
                    <div className="grid grid-cols-2 gap-3">
                      {DOC_TAGS.map((d) => {
                        const resolvedPath =
                          d.key === 'photo_path'
                            ? reviewRow.application?.photo_path || reviewRow.documents?.photo_url
                            : d.key === 'signature_path'
                              ? reviewRow.application?.signature_path || reviewRow.documents?.signature_url
                              : d.key === 'marksheet_10_url'
                                ? reviewRow.documents?.marksheet_10_url || reviewRow.application?.marksheet_10th_path
                                : reviewRow.documents?.marksheet_12_url || reviewRow.application?.marksheet_12th_path
                        const url = docUrl(resolvedPath)
                        const rejected = rejectedDocTags.includes(d.token)
                        if (!url) {
                          return (
                            <div key={d.label} className="rounded-md border bg-gray-50 p-3 text-sm">
                              <div className="text-xs text-gray-500">{d.label}<EditedTag show={isEdited(d.key)} /></div>
                              <div className="mt-1 text-gray-700">—</div>
                              <label className="mt-2 inline-flex items-center gap-2 text-xs text-gray-700">
                                <input
                                  type="checkbox"
                                  checked={!rejected}
                                  onChange={(e) => {
                                    const checked = e.target.checked
                                    setRejectedDocTags((prev) => (
                                      checked ? prev.filter((x) => x !== d.token) : [...new Set([...prev, d.token])]
                                    ))
                                  }}
                                />
                                Verify
                              </label>
                            </div>
                          )
                        }
                        return (
                          <div key={d.label} className="rounded-md border hover:border-indigo-300 hover:shadow-sm transition bg-white p-3">
                            <a href={url} target="_blank" rel="noreferrer" className="block">
                              <div className="text-xs text-gray-500">{d.label}<EditedTag show={isEdited(d.key)} /></div>
                              <div className="mt-2">
                                {isImagePath(resolvedPath) ? (
                                  <img src={url} alt={d.label} className="h-32 w-full object-cover rounded border" />
                                ) : (
                                  <div className="h-32 w-full rounded border bg-gray-50 flex items-center justify-center text-xs text-gray-600">
                                    Click to preview
                                  </div>
                                )}
                              </div>
                            </a>
                            <label className="mt-2 inline-flex items-center gap-2 text-xs text-gray-700">
                              <input
                                type="checkbox"
                                checked={!rejected}
                                onChange={(e) => {
                                  const checked = e.target.checked
                                  setRejectedDocTags((prev) => (
                                    checked ? prev.filter((x) => x !== d.token) : [...new Set([...prev, d.token])]
                                  ))
                                }}
                              />
                              Verify
                            </label>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-md border p-4">
                    <h4 className="text-sm font-semibold text-gray-900 mb-3">Decision</h4>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingDecision}
                        onClick={() => updateStatus('approved')}
                        className={`px-4 py-2 rounded-md text-sm font-medium text-white ${
                          savingDecision ? 'bg-green-300 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'
                        }`}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={savingDecision}
                        onClick={() => setRejectMode(true)}
                        className={`px-4 py-2 rounded-md text-sm font-medium text-white ${
                          savingDecision ? 'bg-red-300 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700'
                        }`}
                      >
                        Reject
                      </button>
                    </div>

                    {rejectMode ? (
                      <div className="mt-4">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Rejection Reason</label>
                        <textarea
                          value={finalRejectionReason}
                          onChange={(e) => {
                            const raw = String(e.target.value || '')
                            setRejectionReason(raw.replace(/\[(Photo|Signature|10th Marksheet|12th Marksheet)\]/g, '').trim())
                          }}
                          rows={4}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
                          placeholder="[Photo][12th Marksheet] Not clear, please re-upload."
                        />
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            disabled={savingDecision || !String(finalRejectionReason || '').trim()}
                            onClick={() => updateStatus('rejected')}
                            className={`px-4 py-2 rounded-md text-sm font-medium text-white ${
                              savingDecision || !String(rejectionReason || '').trim()
                                ? 'bg-red-300 cursor-not-allowed'
                                : 'bg-red-700 hover:bg-red-800'
                            }`}
                          >
                            Confirm Rejection
                          </button>
                          <button
                            type="button"
                            disabled={savingDecision}
                            onClick={() => setRejectMode(false)}
                            className="px-4 py-2 rounded-md text-sm font-medium border bg-white hover:bg-gray-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="mt-2">
          {activeSection === 'overview' ? (
            <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">
              Use the sidebar to open Manage Applications, Question Bank, Exam Management, or Subject Management.
            </div>
          ) : null}
          {activeSection === 'questions' ? <QuestionBank /> : null}
          {activeSection === 'exams' ? (
            <ExamManagement
              onViewExamStats={(exam) => {
                setSelectedExamId(exam.id)
                setActiveSection('analytics')
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
          ) : null}
          {activeSection === 'subjects' ? <SubjectManagement /> : null}
          {activeSection === 'result-audit' ? <ResultAudit examId={selectedExamId} /> : null}
          {activeSection === 'analytics' ? (
            <ExamAnalytics
              examId={selectedExamId}
              onBack={() => {
                setActiveSection('exams')
              }}
            />
          ) : null}
        </div>
      </div>
      </div>
    </div>
  )
}

export default AdminDashboard
