import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

const EyeIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 inline mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
)

const QuestionBank = () => {
  const [search, setSearch] = useState('')
  const [idFilter, setIdFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [difficultyFilter, setDifficultyFilter] = useState('')
  const [viewQuestion, setViewQuestion] = useState(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [showPdfParserModal, setShowPdfParserModal] = useState(false)
  const [pdfFile, setPdfFile] = useState(null)
  const [isParsingPdf, setIsParsingPdf] = useState(false)
  const [isSavingStaged, setIsSavingStaged] = useState(false)
  const [stagedQuestions, setStagedQuestions] = useState([])
  const [selectedSubjectId, setSelectedSubjectId] = useState('')
  const [formData, setFormData] = useState({
    subject_id: '',
    text: '',
    op_a: '',
    op_b: '',
    op_c: '',
    op_d: '',
    answer: '',
    difficulty: 'Medium',
    tags: '',
    explanation: '',
    source_type: 'Manual',
    source_url: '',
    attribution: ''
  })

  const queryClient = useQueryClient()

  // Fetch subjects
  const { data: subjects } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => {
      const res = await axios.get('/api/subjects')
      return res.data
    }
  })

  // Fetch questions with filters (server-side; limit raised for admin list)
  const { data: questionsData, isLoading, isError, error } = useQuery({
    queryKey: ['questions', search, idFilter, subjectFilter, difficultyFilter],
    queryFn: async () => {
      const params = new URLSearchParams()
      params.append('limit', '500')
      params.append('page', '1')
      if (search.trim()) params.append('search', search.trim())
      if (idFilter.trim()) params.append('id', idFilter.trim())
      if (subjectFilter) params.append('subject_id', subjectFilter)
      if (difficultyFilter) params.append('difficulty', difficultyFilter)
      const res = await axios.get(`/api/questions?${params}`)
      return res.data
    },
    retry: 1,
    refetchOnWindowFocus: false
  })

  // Create question mutation
  const createMutation = useMutation({
    mutationFn: (data) => axios.post('/api/questions', data),
    onSuccess: async () => {
      // Invalidate and refetch all question queries regardless of filters
      await queryClient.invalidateQueries({ queryKey: ['questions'] })
      // Force refetch the current query
      await queryClient.refetchQueries({ queryKey: ['questions', search, idFilter, subjectFilter, difficultyFilter] })
      setShowAddModal(false)
      setFormData({
        subject_id: '',
        text: '',
        op_a: '',
        op_b: '',
        op_c: '',
        op_d: '',
        answer: '',
        difficulty: 'Medium',
        tags: '',
        explanation: '',
        source_type: 'Manual',
        source_url: '',
        attribution: ''
      })
      alert('Question added successfully!')
    },
    onError: (error) => {
      alert('Failed to add question: ' + (error.response?.data?.error || error.message))
    }
  })

  // Delete question mutation
  const deleteMutation = useMutation({
    mutationFn: (id) => axios.delete(`/api/questions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['questions'] })
    }
  })

  // Handle CSV upload
  const handleFileUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    const formData = new FormData()
    formData.append('file', file)

    try {
      // Let Axios/browser set the correct multipart boundary.
      // Manually setting Content-Type often breaks multer parsing.
      await axios.post('/api/upload/bulk-questions', formData)
      queryClient.invalidateQueries({ queryKey: ['questions'] })
      setShowUploadModal(false)
      alert('Questions uploaded successfully!')
    } catch (error) {
      alert('Upload failed: ' + (error.response?.data?.error || error.message))
    }
  }

  // Download sample CSV
  const downloadSampleCSV = async () => {
    try {
      const response = await axios.get('/api/upload/sample-csv', {
        responseType: 'blob'
      })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'sample-questions.csv')
      document.body.appendChild(link)
      link.click()
      link.remove()
    } catch (error) {
      alert('Failed to download sample CSV')
    }
  }

  const handleParsePdf = async () => {
    if (!pdfFile) {
      alert('Please select a PDF file first.')
      return
    }

    const payload = new FormData()
    payload.append('file', pdfFile)

    try {
      setIsParsingPdf(true)
      const res = await axios.post('/api/questions/import-pdf', payload)
      const parsed = (Array.isArray(res.data) ? res.data : []).map((q) => ({
        ...q,
        question_type: q.question_type === 'Subjective' ? 'Subjective' : 'MCQ',
        marks: Number.isFinite(Number.parseInt(q.marks, 10)) ? Number.parseInt(q.marks, 10) : 1,
        correct_answer: q.correct_answer || 'A',
        solution: q.solution ?? null
      }))
      setStagedQuestions(parsed)
      if (parsed.length === 0) {
        alert('No questions were generated from the PDF.')
      }
    } catch (error) {
      alert('PDF parsing failed: ' + (error.response?.data?.error || error.message))
    } finally {
      setIsParsingPdf(false)
    }
  }

  const updateStagedQuestion = (index, key, value) => {
    setStagedQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, [key]: value } : q))
    )
  }

  const updateQuestionType = (index, type) => {
    setStagedQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== index) return q
        if (type === 'Subjective') {
          return {
            ...q,
            question_type: 'Subjective',
            option_a: '',
            option_b: '',
            option_c: '',
            option_d: '',
            correct_answer: null
          }
        }
        return {
          ...q,
          question_type: 'MCQ',
          correct_answer: q.correct_answer || 'A'
        }
      })
    )
  }

  const handleSaveStagedQuestions = async () => {
    if (!selectedSubjectId) {
      alert('Please select a subject.')
      return
    }

    if (!stagedQuestions.length) {
      alert('No staged questions to save.')
      return
    }

    try {
      setIsSavingStaged(true)
      const res = await axios.post('/api/questions/bulk-save', {
        subject_id: selectedSubjectId,
        questions: stagedQuestions
      })
      await queryClient.invalidateQueries({ queryKey: ['questions'] })
      setStagedQuestions([])
      setPdfFile(null)
      setSelectedSubjectId('')
      setShowPdfParserModal(false)
      alert(res.data?.message || 'Questions saved to database successfully!')
    } catch (error) {
      alert('Save failed: ' + (error.response?.data?.error || error.message))
    } finally {
      setIsSavingStaged(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const tags = formData.tags
      ? formData.tags.split(',').map(t => t.trim()).filter(Boolean)
      : []
    createMutation.mutate({ ...formData, tags })
  }

  return (
    <div className="space-y-4">
      {/* Header Actions */}
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold">Question Bank</h2>
        <div className="flex space-x-2">
          <button
            onClick={() => {
              setShowPdfParserModal(true)
              setPdfFile(null)
              setStagedQuestions([])
              setSelectedSubjectId('')
            }}
            className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700"
          >
            PDF Parser
          </button>
          <button
            onClick={() => setShowUploadModal(true)}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
          >
            Bulk Upload
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
          >
            Add Question
          </button>
        </div>
      </div>

      {/* Filters — all applied server-side via GET /api/questions */}
      <div className="bg-white p-4 rounded-lg shadow space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Search by text (question body)</label>
            <input
              type="text"
              placeholder="Search questions..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Question ID</label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="e.g. 42"
              value={idFilter}
              onChange={(e) => setIdFilter(e.target.value.replace(/\D/g, ''))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Subject</label>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500"
            >
              <option value="">All Subjects</option>
              {subjects?.map((subject) => (
                <option key={subject.id} value={String(subject.id)}>
                  {subject.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Difficulty</label>
            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500"
            >
              <option value="">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>
        </div>
      </div>

      {/* Questions Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">ID</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Question</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Subject</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Difficulty</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isLoading ? (
              <tr>
                <td colSpan="5" className="px-6 py-4 text-center">Loading...</td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan="5" className="px-6 py-4 text-center text-red-600">
                  Error loading questions: {error?.response?.data?.error || error?.message || 'Unknown error'}
                </td>
              </tr>
            ) : !questionsData?.questions || questionsData?.questions?.length === 0 ? (
              <tr>
                <td colSpan="5" className="px-6 py-4 text-center">No questions found</td>
              </tr>
            ) : (
              questionsData?.questions?.map((question) => (
                <tr key={question.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{question.id}</td>
                  <td className="px-6 py-4 text-sm text-gray-900 max-w-md truncate">{question.text}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{question.subject?.name || 'N/A'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-2 py-1 rounded-full text-xs ${
                      question.difficulty === 'Easy' ? 'bg-green-100 text-green-800' :
                      question.difficulty === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-red-100 text-red-800'
                    }`}>
                      {question.difficulty}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm space-x-3">
                    <button
                      type="button"
                      onClick={() => setViewQuestion(question)}
                      className="text-indigo-600 hover:text-indigo-900 inline-flex items-center"
                    >
                      <EyeIcon />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(question.id)}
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

      {/* Add Question Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">Add New Question</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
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
              <div>
                <label className="block text-sm font-medium text-gray-700">Question Text</label>
                <textarea
                  required
                  value={formData.text}
                  onChange={(e) => setFormData({ ...formData, text: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  rows="3"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Option A</label>
                  <input
                    required
                    type="text"
                    value={formData.op_a}
                    onChange={(e) => setFormData({ ...formData, op_a: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Option B</label>
                  <input
                    required
                    type="text"
                    value={formData.op_b}
                    onChange={(e) => setFormData({ ...formData, op_b: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Option C</label>
                  <input
                    required
                    type="text"
                    value={formData.op_c}
                    onChange={(e) => setFormData({ ...formData, op_c: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Option D</label>
                  <input
                    required
                    type="text"
                    value={formData.op_d}
                    onChange={(e) => setFormData({ ...formData, op_d: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Correct Answer</label>
                  <select
                    required
                    value={formData.answer}
                    onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  >
                    <option value="">Select</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Difficulty</label>
                  <select
                    value={formData.difficulty}
                    onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Tags (comma separated)</label>
                <input
                  type="text"
                  value={formData.tags}
                  onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="e.g. algebra, geometry"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Explanation (optional)</label>
                <textarea
                  value={formData.explanation}
                  onChange={(e) => setFormData({ ...formData, explanation: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  rows="2"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Source Type</label>
                  <select
                    value={formData.source_type}
                    onChange={(e) => setFormData({ ...formData, source_type: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  >
                    <option value="Manual">Manual</option>
                    <option value="NDLI">NDLI</option>
                    <option value="Book">Book</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Attribution</label>
                  <input
                    type="text"
                    value={formData.attribution}
                    onChange={(e) => setFormData({ ...formData, attribution: e.target.value })}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                    placeholder="e.g. NCERT, NDLI link title"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Source URL (optional)</label>
                <input
                  type="url"
                  value={formData.source_url}
                  onChange={(e) => setFormData({ ...formData, source_url: e.target.value })}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="https://ndl.gov.in/..."
                />
              </div>
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                >
                  Add Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Bulk Upload Questions</h3>
            <div className="space-y-4">
              <div>
                <button
                  onClick={downloadSampleCSV}
                  className="text-indigo-600 hover:text-indigo-800 text-sm"
                >
                  Download Sample CSV
                </button>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Upload CSV File
                </label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={handleFileUpload}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PDF Parser Modal */}
      {showPdfParserModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-[95vw] max-w-7xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">PDF to Question Bank</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end mb-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Upload PDF</label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100"
                />
              </div>
              <button
                onClick={handleParsePdf}
                disabled={isParsingPdf}
                className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 disabled:opacity-60"
              >
                {isParsingPdf ? 'Processing with AI...' : 'Parse PDF'}
              </button>
            </div>

            {isParsingPdf && (
              <div className="mb-4 p-3 rounded-md bg-purple-50 text-purple-700 text-sm">
                Processing with AI... Please wait while questions are generated.
              </div>
            )}

            {stagedQuestions.length > 0 && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end mb-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Subject</label>
                    <select
                      value={selectedSubjectId}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md"
                    >
                      <option value="">Select Subject</option>
                      {subjects?.map((subject) => (
                        <option key={subject.id} value={subject.id}>
                          {subject.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="border rounded-md overflow-auto">
                  <table className="min-w-[1500px] w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Question</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Marks</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">A</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">B</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">C</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">D</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Correct</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Difficulty</th>
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase min-w-[200px]">Solution</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {stagedQuestions.map((q, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              value={q.question_text || ''}
                              onChange={(e) => updateStagedQuestion(idx, 'question_text', e.target.value)}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                              rows={3}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={q.question_type || 'MCQ'}
                              onChange={(e) => updateQuestionType(idx, e.target.value)}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                            >
                              <option value="MCQ">MCQ</option>
                              <option value="Subjective">Subjective</option>
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <input
                              type="number"
                              min="1"
                              value={q.marks ?? 1}
                              onChange={(e) => updateStagedQuestion(idx, 'marks', e.target.value)}
                              className="w-24 border border-gray-300 rounded-md px-2 py-1 text-sm"
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              value={q.option_a || ''}
                              onChange={(e) => updateStagedQuestion(idx, 'option_a', e.target.value)}
                              disabled={q.question_type === 'Subjective'}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                              rows={2}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              value={q.option_b || ''}
                              onChange={(e) => updateStagedQuestion(idx, 'option_b', e.target.value)}
                              disabled={q.question_type === 'Subjective'}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                              rows={2}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              value={q.option_c || ''}
                              onChange={(e) => updateStagedQuestion(idx, 'option_c', e.target.value)}
                              disabled={q.question_type === 'Subjective'}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                              rows={2}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              value={q.option_d || ''}
                              onChange={(e) => updateStagedQuestion(idx, 'option_d', e.target.value)}
                              disabled={q.question_type === 'Subjective'}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                              rows={2}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={q.question_type === 'Subjective' ? 'A' : (q.correct_answer || 'A')}
                              onChange={(e) => updateStagedQuestion(idx, 'correct_answer', e.target.value)}
                              disabled={q.question_type === 'Subjective'}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-100 disabled:text-gray-400"
                            >
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                              <option value="D">D</option>
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <select
                              value={q.difficulty || 'Medium'}
                              onChange={(e) => updateStagedQuestion(idx, 'difficulty', e.target.value)}
                              className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm"
                            >
                              <option value="Easy">Easy</option>
                              <option value="Medium">Medium</option>
                              <option value="Hard">Hard</option>
                            </select>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <textarea
                              value={q.solution || ''}
                              onChange={(e) => updateStagedQuestion(idx, 'solution', e.target.value)}
                              className="w-full min-w-[180px] border border-gray-300 rounded-md px-2 py-1 text-sm"
                              rows={3}
                              placeholder="Answer / explanation from PDF (editable)"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="flex justify-end space-x-2 mt-4">
              <button
                onClick={() => setShowPdfParserModal(false)}
                className="px-4 py-2 border border-gray-300 rounded-md"
              >
                Close
              </button>
              <button
                onClick={handleSaveStagedQuestions}
                disabled={isSavingStaged || stagedQuestions.length === 0}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-60"
              >
                {isSavingStaged ? 'Saving...' : 'Save to Database'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View question + solution modal */}
      {viewQuestion && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex justify-between items-start gap-4 mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Question #{viewQuestion.id}</h3>
              <button
                type="button"
                onClick={() => setViewQuestion(null)}
                className="text-gray-500 hover:text-gray-800 text-2xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="space-y-4 text-sm">
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase">Type</span>
                <p className="mt-1 text-gray-900">{viewQuestion.question_type || 'MCQ'} · {viewQuestion.difficulty}</p>
              </div>
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase">Question</span>
                <p className="mt-1 text-gray-900 whitespace-pre-wrap">{viewQuestion.text}</p>
              </div>
              {viewQuestion.question_type !== 'Subjective' && viewQuestion.op_a != null && (
                <div>
                  <span className="text-xs font-semibold text-gray-500 uppercase">Options</span>
                  <ul className="mt-2 space-y-2 list-none">
                    <li><span className="font-medium">A.</span> {viewQuestion.op_a || '—'}</li>
                    <li><span className="font-medium">B.</span> {viewQuestion.op_b || '—'}</li>
                    <li><span className="font-medium">C.</span> {viewQuestion.op_c || '—'}</li>
                    <li><span className="font-medium">D.</span> {viewQuestion.op_d || '—'}</li>
                  </ul>
                  <p className="mt-2 text-gray-700">
                    <span className="font-medium">Correct answer:</span> {viewQuestion.answer || '—'}
                  </p>
                </div>
              )}
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase">Solution / answer key</span>
                <p className="mt-1 text-gray-900 whitespace-pre-wrap">{viewQuestion.solution || '—'}</p>
              </div>
              {viewQuestion.explanation ? (
                <div>
                  <span className="text-xs font-semibold text-gray-500 uppercase">Explanation</span>
                  <p className="mt-1 text-gray-900 whitespace-pre-wrap">{viewQuestion.explanation}</p>
                </div>
              ) : null}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setViewQuestion(null)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default QuestionBank
