import { useQuery } from '@tanstack/react-query'
import axios from 'axios'

const StudentResultsPage = () => {
  const { data: results = [], isLoading } = useQuery({
    queryKey: ['my-results'],
    queryFn: async () => (await axios.get('/api/results/my')).data
  })

  const downloadMarksheet = async (resultId) => {
    const res = await axios.get(`/api/results/${resultId}/marksheet`, { responseType: 'blob' })
    const blob = res.data
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Result-${resultId}-Marksheet.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h1 className="text-xl font-semibold mb-4">My Results</h1>
      {isLoading ? <p>Loading results...</p> : results.length === 0 ? (
        <p className="text-sm text-gray-600">No results yet.</p>
      ) : (
        <div className="space-y-3">
          {results.map((r) => (
            <div key={r.id} className="border rounded-md p-3 text-sm">
              <p className="font-medium">{r.exam?.title || `Exam #${r.exam_id}`}</p>
              <p className="text-gray-600">Score: {r.score}/{r.total_marks}</p>
              <p className="text-gray-600">Status: {r.status}</p>
              <p className="text-gray-600">Credibility: Violations {r.violation_count || 0}, Tab Switches {r.tab_switches || 0}</p>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => downloadMarksheet(r.id)}
                  className="px-3 py-1.5 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 text-sm"
                >
                  Download Marksheet
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default StudentResultsPage
