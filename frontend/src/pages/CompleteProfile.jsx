import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { useAuth } from '../contexts/AuthContext'

const initialForm = {
  full_name: '',
  gender: '',
  category: '',
  dob: '',
  roll_10th: '',
  roll_12th: '',
  marks_10th: '',
  marks_12th: '',
  marksheet_10_url: '',
  marksheet_12_url: ''
}

const CompleteProfile = () => {
  const navigate = useNavigate()
  const { refreshUser } = useAuth()
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [marksheet10, setMarksheet10] = useState(null)
  const [marksheet12, setMarksheet12] = useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        const res = await axios.get('/api/candidate-profile/me')
        if (res.data?.profile) {
          setForm({
            ...initialForm,
            ...res.data.profile
          })
        }
      } catch (e) {
        setError(e.response?.data?.error || 'Failed to load profile')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const onSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!marksheet10 && !form.marksheet_10_url) {
      setError('Class 10 marksheet is required.')
      return
    }
    if (!marksheet12 && !form.marksheet_12_url) {
      setError('Class 12 marksheet is required.')
      return
    }
    setSaving(true)
    try {
      const payload = new FormData()
      payload.append('full_name', form.full_name)
      payload.append('gender', form.gender)
      payload.append('category', form.category)
      payload.append('dob', form.dob)
      payload.append('roll_10th', form.roll_10th)
      payload.append('roll_12th', form.roll_12th)
      payload.append('marks_10th', Number(form.marks_10th))
      payload.append('marks_12th', Number(form.marks_12th))
      if (marksheet10) payload.append('marksheet_10', marksheet10)
      if (marksheet12) payload.append('marksheet_12', marksheet12)
      await axios.put('/api/candidate-profile/me', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      await refreshUser()
      navigate('/student')
    } catch (err) {
      const apiError = err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Failed to save profile'
      setError(apiError)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading profile...</div>
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-3xl mx-auto bg-white shadow rounded-lg p-6">
        <h1 className="text-2xl font-semibold mb-1">Complete Your Profile</h1>
        <p className="text-sm text-gray-600 mb-6">This one-time Candidate Profile is required before exam applications.</p>
        {error && <div className="mb-4 rounded-md bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">{error}</div>}
        <form onSubmit={onSubmit} className="space-y-4">
          <input className="w-full border rounded-md px-3 py-2" placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select className="border rounded-md px-3 py-2" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="">Gender</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option>
            </select>
            <select className="border rounded-md px-3 py-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">Category</option><option value="General">General</option><option value="OBC">OBC</option><option value="SC">SC</option><option value="ST">ST</option><option value="EWS">EWS</option>
            </select>
            <input type="date" className="border rounded-md px-3 py-2" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input className="border rounded-md px-3 py-2" placeholder="10th Roll Number" value={form.roll_10th} onChange={(e) => setForm({ ...form, roll_10th: e.target.value })} />
            <input className="border rounded-md px-3 py-2" placeholder="12th Roll Number" value={form.roll_12th} onChange={(e) => setForm({ ...form, roll_12th: e.target.value })} />
            <input type="number" step="0.01" className="border rounded-md px-3 py-2" placeholder="10th Percentage" value={form.marks_10th} onChange={(e) => setForm({ ...form, marks_10th: e.target.value })} />
            <input type="number" step="0.01" className="border rounded-md px-3 py-2" placeholder="12th Percentage" value={form.marks_12th} onChange={(e) => setForm({ ...form, marks_12th: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Class 10 Marksheet (PDF/JPG, max 500KB)</label>
              <input type="file" accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg" onChange={(e) => setMarksheet10(e.target.files?.[0] || null)} className="w-full border rounded-md px-3 py-2" />
              {form.marksheet_10_url && <p className="mt-1 text-xs text-green-700">Existing file uploaded.</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Class 12 Marksheet (PDF/JPG, max 500KB)</label>
              <input type="file" accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg" onChange={(e) => setMarksheet12(e.target.files?.[0] || null)} className="w-full border rounded-md px-3 py-2" />
              {form.marksheet_12_url && <p className="mt-1 text-xs text-green-700">Existing file uploaded.</p>}
            </div>
          </div>
          <button disabled={saving} className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60">
            {saving ? 'Saving...' : 'Save Candidate Profile'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default CompleteProfile
