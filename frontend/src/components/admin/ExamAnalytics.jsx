import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { Bar, Pie } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

const numberFormat = (v, digits = 2) =>
  Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : '0.00'

const ExamAnalytics = ({ examId, onBack }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-exam-analytics', examId],
    queryFn: async () => (await axios.get(`/api/analytics/admin/exams/${examId}/analytics`)).data,
    enabled: !!examId
  })

  const examTitle = data?.exam?.title || `Exam #${examId}`

  const distributionChart = useMemo(() => {
    if (!data?.distribution) return null
    const labels = ['0-20%', '21-40%', '41-60%', '61-80%', '81-100%']
    const keys = ['0-20', '21-40', '41-60', '61-80', '81-100']
    const values = keys.map((k) => data.distribution[k] || 0)
    return {
      labels,
      datasets: [
        {
          label: 'Number of Students',
          data: values,
          backgroundColor: '#4f46e5'
        }
      ]
    }
  }, [data])

  const aiChart = useMemo(() => {
    if (!data?.ai) return null
    const { systemPercent, aiPercent, overriddenPercent } = data.ai
    return {
      labels: ['System Verified', 'AI Evaluated', 'Overridden'],
      datasets: [
        {
          data: [systemPercent, aiPercent, overriddenPercent],
          backgroundColor: ['#22c55e', '#6366f1', '#f97316']
        }
      ]
    }
  }, [data])

  const downloadCsv = () => {
    if (!data?.meritList) return
    const header = [
      'Rank',
      'Name',
      'Email',
      'Score',
      'Percentage',
      'Status',
      'Tab Switches',
      'Violations'
    ]
    const lines = [
      header.join(','),
      ...data.meritList.map((r) =>
        [
          r.rank,
          `"${(r.name || '').replace(/"/g, '""')}"`,
          r.email || '',
          r.score,
          numberFormat(r.percentage),
          r.status,
          r.tab_switches,
          r.violations
        ].join(',')
      )
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `exam_${examId}_analytics_merit_list.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  if (!examId) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">
        Select an exam to view analytics.
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">
        Loading analytics…
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        Failed to load analytics: {error?.response?.data?.error || error.message}
      </div>
    )
  }

  const summary = data?.summary || {}

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Exam Analytics</h2>
          <p className="text-sm text-gray-600 mt-1">
            {examTitle} · Total Marks: {data?.exam?.total_marks ?? '—'} · Participants:{' '}
            {summary?.totalParticipants ?? 0}
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center px-3 py-1.5 rounded-md border border-gray-300 bg-white text-sm text-gray-700 hover:bg-gray-50"
          >
            Back
          </button>
        )}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-xs font-semibold text-gray-500 uppercase">Pass Percentage</div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {numberFormat(summary?.passPercentage ?? 0)}%
          </div>
          <div className="mt-1 text-xs text-gray-500">
            {summary?.passCount ?? 0} / {summary?.totalParticipants ?? 0} Passed
          </div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-xs font-semibold text-gray-500 uppercase">Average Score</div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {numberFormat(summary?.avgScore ?? 0, 1)}
          </div>
          <div className="mt-1 text-xs text-gray-500">
            Highest: {summary?.highestScore ?? 0} · Lowest: {summary?.lowestScore ?? 0}
          </div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-xs font-semibold text-gray-500 uppercase">Integrity Index</div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {numberFormat(summary?.avgTabSwitches ?? 0, 1)} /{' '}
            {numberFormat(summary?.avgViolations ?? 0, 1)}
          </div>
          <div className="mt-1 text-xs text-gray-500">
            Avg Tab Switches / Violations per student
          </div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-xs font-semibold text-gray-500 uppercase">Participants</div>
          <div className="mt-2 text-2xl font-bold text-gray-900">
            {summary?.totalParticipants ?? 0}
          </div>
          <div className="mt-1 text-xs text-gray-500">Declared results only</div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-lg border border-gray-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Score Distribution</h3>
          {distributionChart ? (
            <Bar
              data={distributionChart}
              options={{
                responsive: true,
                plugins: {
                  legend: { display: false }
                },
                scales: {
                  x: { title: { display: true, text: 'Score Bracket' } },
                  y: { title: { display: true, text: 'Students' }, beginAtZero: true }
                }
              }}
            />
          ) : (
            <p className="text-xs text-gray-500">No distribution data.</p>
          )}
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Evaluation Breakdown</h3>
          {aiChart ? (
            <Pie
              data={aiChart}
              options={{
                plugins: {
                  legend: { position: 'bottom' }
                }
              }}
            />
          ) : (
            <p className="text-xs text-gray-500">No AI evaluation data.</p>
          )}
        </div>
      </div>

      {/* Merit list */}
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900">Merit List</h3>
          <button
            type="button"
            onClick={downloadCsv}
            disabled={!data?.meritList?.length}
            className="inline-flex items-center px-3 py-1.5 rounded-md bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 disabled:opacity-60"
          >
            Download Detailed CSV
          </button>
        </div>
        {(!data?.meritList || data.meritList.length === 0) ? (
          <p className="text-xs text-gray-500">No participants found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase">Rank</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase">Name</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase">Score</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase">Percentage</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-3 py-2 text-left font-medium text-gray-500 uppercase">Credibility</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {data.meritList.map((r) => (
                  <tr key={r.user_id}>
                    <td className="px-3 py-2">{r.rank}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{r.name}</div>
                      <div className="text-gray-500">{r.email}</div>
                    </td>
                    <td className="px-3 py-2">{r.score}</td>
                    <td className="px-3 py-2">{numberFormat(r.percentage)}%</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          String(r.status).toLowerCase() === 'pass'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className="block">Tab Switches: {r.tab_switches}</span>
                      <span className="block">Violations: {r.violations}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default ExamAnalytics

