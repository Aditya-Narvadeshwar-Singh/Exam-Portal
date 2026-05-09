import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

const ResultAudit = ({ examId }) => {
  const queryClient = useQueryClient()
  const [overrideDrafts, setOverrideDrafts] = useState({})
  const [riskOnly, setRiskOnly] = useState(false)
  const [selectedIds, setSelectedIds] = useState([])
  const [bulkAction, setBulkAction] = useState('verify')
  const [bulkOverrideScore, setBulkOverrideScore] = useState('')

  const { data, isLoading, error } = useQuery({
    queryKey: ['result-audit', examId, riskOnly],
    queryFn: async () =>
      (
        await axios.get(`/api/admin/result-audit/${examId}`, {
          params: { riskOnly }
        })
      ).data,
    enabled: !!examId,
    retry: 1,
    refetchOnWindowFocus: false
  })

  const rows = data?.rows || []
  const groups = data?.groups || []

  const pendingCount = useMemo(() => rows.filter((r) => !r.admin_verified).length, [rows])
  const allVerified = pendingCount === 0
  const selectableRows = useMemo(() => rows.filter((r) => !r.admin_verified), [rows])
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const refreshAudit = async () => {
    await queryClient.invalidateQueries({ queryKey: ['result-audit', examId] })
    setSelectedIds([])
  }

  const verifyMutation = useMutation({
    mutationFn: async ({ responseId, examId, action, score }) => {
      const payload = { action }
      if (action === 'override') payload.score = score
      return (await axios.put(`/api/admin/result-audit/${examId}/responses/${responseId}`, payload)).data
    },
    onSuccess: refreshAudit
  })

  const bulkVerifyAllMutation = useMutation({
    mutationFn: async ({ examId }) =>
      (await axios.post(`/api/admin/result-audit/${examId}/bulk-verify-all`)).data,
    onSuccess: refreshAudit
  })

  const bulkActionMutation = useMutation({
    mutationFn: async ({ examId, action, responseIds, score }) =>
      (await axios.post(`/api/admin/result-audit/${examId}/bulk-action`, { action, responseIds, score })).data,
    onSuccess: refreshAudit
  })

  const declareMutation = useMutation({
    mutationFn: async ({ examId }) =>
      (await axios.post(`/api/admin/exams/${examId}/declare-results`)).data,
    onSuccess: refreshAudit
  })

  if (!examId) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">
        Select an exam to view AI results audit.
      </div>
    )
  }

  if (isLoading) {
    return <div className="rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-600">Loading audit…</div>
  }

  const allSelectableChecked =
    selectableRows.length > 0 && selectableRows.every((r) => selectedSet.has(r.id))

  const toggleSelectAll = () => {
    if (allSelectableChecked) {
      setSelectedIds([])
      return
    }
    setSelectedIds(selectableRows.map((r) => r.id))
  }

  const toggleRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const runBulkAction = () => {
    if (selectedIds.length === 0) return
    if (bulkAction === 'override') {
      const n = Number(bulkOverrideScore)
      if (!Number.isFinite(n)) return
      bulkActionMutation.mutate({
        examId,
        action: 'override',
        responseIds: selectedIds,
        score: n
      })
      return
    }
    bulkActionMutation.mutate({
      examId,
      action: 'verify',
      responseIds: selectedIds
    })
  }

  const runGroupAction = (responseIds, action, score = null) => {
    if (!responseIds?.length) return
    bulkActionMutation.mutate({
      examId,
      action,
      responseIds,
      score
    })
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-gray-200 bg-white p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Result Audit</h2>
            <p className="text-sm text-gray-600 mt-1">
              Review AI-evaluated answers and verify/override marks before declaring results.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => bulkVerifyAllMutation.mutate({ examId })}
              disabled={bulkVerifyAllMutation.isPending || pendingCount === 0}
              className={`inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium ${
                bulkVerifyAllMutation.isPending || pendingCount === 0
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {bulkVerifyAllMutation.isPending ? 'Verifying…' : 'Bulk Verify All AI Scores'}
            </button>

            <button
              type="button"
              onClick={() => declareMutation.mutate({ examId })}
              disabled={!allVerified || declareMutation.isPending}
              className={`inline-flex items-center justify-center px-4 py-2 rounded-md text-sm font-medium ${
                !allVerified || declareMutation.isPending
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {declareMutation.isPending ? 'Declaring…' : 'Declare Results'}
            </button>
          </div>
        </div>

        <div className="mt-3 text-sm text-gray-600">
          AI responses: {rows.length} · Pending verification: <span className="font-semibold">{pendingCount}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="inline-flex items-center gap-2 text-gray-700">
            <input
              type="checkbox"
              checked={riskOnly}
              onChange={(e) => setRiskOnly(e.target.checked)}
            />
            Show low-confidence / ambiguous only
          </label>
          {riskOnly ? (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded">
              Flag rule: AI score 0/1, or very high score on complex question
            </span>
          ) : null}
        </div>

        {error ? <div className="mt-3 text-sm text-red-600">Failed to load audit.</div> : null}
      </div>

      {groups.length > 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
          <div className="border-b border-gray-100 bg-gray-50 px-4 py-3">
            <h3 className="text-sm font-semibold text-gray-900">Similarity Groups (possible copied responses)</h3>
          </div>
          <div className="divide-y divide-gray-100">
            {groups.map((g) => (
              <div key={g.groupKey} className="px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="font-medium text-gray-900">Question #{g.question_id} · {g.size} similar responses</div>
                  <div className="text-xs text-gray-500 line-clamp-2">{g.question_text}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => runGroupAction(g.response_ids, 'verify')}
                    disabled={bulkActionMutation.isPending}
                    className="px-3 py-1.5 rounded-md border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-medium"
                  >
                    Verify Group
                  </button>
                  <button
                    type="button"
                    onClick={() => runGroupAction(g.response_ids, 'override', 0)}
                    disabled={bulkActionMutation.isPending}
                    className="px-3 py-1.5 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-medium"
                  >
                    Override Group = 0
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
        <div className="border-b border-gray-100 bg-gray-50 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">AI-evaluated responses</h3>
            <div className="flex items-center gap-2">
              <select
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                className="px-2 py-1.5 border border-gray-300 rounded-md text-xs"
              >
                <option value="verify">Verify Selected</option>
                <option value="override">Override Selected</option>
              </select>
              {bulkAction === 'override' ? (
                <input
                  type="number"
                  value={bulkOverrideScore}
                  onChange={(e) => setBulkOverrideScore(e.target.value)}
                  placeholder="Marks"
                  className="w-20 px-2 py-1.5 border border-gray-300 rounded-md text-xs"
                />
              ) : null}
              <button
                type="button"
                onClick={runBulkAction}
                disabled={bulkActionMutation.isPending || selectedIds.length === 0 || (bulkAction === 'override' && bulkOverrideScore === '')}
                className="px-3 py-1.5 rounded-md bg-gray-900 text-white hover:bg-gray-800 text-xs font-medium disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  <input
                    type="checkbox"
                    checked={allSelectableChecked}
                    onChange={toggleSelectAll}
                    disabled={selectableRows.length === 0}
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Student</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Question</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Answer</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">AI Marks</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Admin</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-8 text-center text-gray-500 text-sm">
                    No AI-evaluated responses found for this exam.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const studentName = r.attempt?.user?.name || `User #${r.user_id}`
                  const aiScore = r.ai_suggested_score ?? 0
                  const verified = Boolean(r.admin_verified)
                  const draft = overrideDrafts[r.id]

                  const canOverride = !verified || draft != null

                  return (
                    <tr key={r.id} className="align-top">
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={selectedSet.has(r.id)}
                          disabled={verified}
                          onChange={() => toggleRow(r.id)}
                        />
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-800 whitespace-nowrap">
                        <div className="font-semibold">{studentName}</div>
                        <div className="text-gray-500 text-xs">{r.attempt?.user?.email || ''}</div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-800 max-w-[420px]">
                        <div className="font-medium line-clamp-3">{r.question?.text || `Question #${r.question_id}`}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          Type: {r.question?.question_type || '—'} · Max: {r.question?.marks ?? '—'}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-800 max-w-[320px]">
                        <div className="whitespace-pre-wrap">{r.student_answer || '—'}</div>
                        {r.ai_suggested_feedback ? (
                          <div className="mt-2 text-xs text-gray-500">
                            <span className="font-semibold">Feedback:</span> {r.ai_suggested_feedback}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-800 whitespace-nowrap">
                        <div className="font-bold text-indigo-700">{aiScore}</div>
                        <div className="text-xs text-gray-500">AI Suggested</div>
                        {r.is_low_confidence ? (
                          <div className="mt-1 inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Low Confidence
                          </div>
                        ) : null}
                        {r.admin_overridden_score != null ? (
                          <div className="text-xs text-gray-600 mt-1">
                            Overridden: <span className="font-semibold">{r.admin_overridden_score}</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-sm whitespace-nowrap">
                        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                          <button
                            type="button"
                            disabled={verified || verifyMutation.isPending}
                            onClick={() =>
                              verifyMutation.mutate({
                                responseId: r.id,
                                examId,
                                action: 'verify'
                              })
                            }
                            className={`px-3 py-1.5 rounded-md text-sm font-medium border ${
                              verified ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                            }`}
                          >
                            {verified ? 'Verified' : 'Verify'}
                          </button>

                          <input
                            type="number"
                            disabled={verifyMutation.isPending || !canOverride}
                            value={draft ?? ''}
                            onChange={(e) => setOverrideDrafts((prev) => ({ ...prev, [r.id]: e.target.value === '' ? null : Number(e.target.value) }))}
                            className="w-24 px-2 py-1.5 rounded-md border border-gray-300 text-sm disabled:bg-gray-100"
                            placeholder="Override"
                          />

                          <button
                            type="button"
                            disabled={verifyMutation.isPending || draft == null}
                            onClick={() =>
                              verifyMutation.mutate({
                                responseId: r.id,
                                examId,
                                action: 'override',
                                score: draft
                              })
                            }
                            className="px-3 py-1.5 rounded-md text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            Override
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default ResultAudit

