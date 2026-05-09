import { useQuery } from '@tanstack/react-query'
import axios from 'axios'

const StudentProfilePage = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: async () => (await axios.get('/api/candidate-profile/me')).data
  })

  if (isLoading) return <div>Loading profile...</div>
  const p = data?.profile

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h1 className="text-xl font-semibold mb-4">My Profile (OTR)</h1>
      {!p ? <p className="text-sm text-gray-600">Profile not found.</p> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <p><span className="font-medium">Full Name:</span> {p.full_name}</p>
          <p><span className="font-medium">DOB:</span> {p.dob}</p>
          <p><span className="font-medium">Gender:</span> {p.gender}</p>
          <p><span className="font-medium">Category:</span> {p.category}</p>
          <p><span className="font-medium">10th Roll:</span> {p.roll_10th}</p>
          <p><span className="font-medium">12th Roll:</span> {p.roll_12th}</p>
          <p><span className="font-medium">10th %:</span> {p.marks_10th}</p>
          <p><span className="font-medium">12th %:</span> {p.marks_12th}</p>
          <p><span className="font-medium">10th Marksheet:</span> {p.marksheet_10_url ? <a className="text-indigo-600 hover:underline" href={`/${p.marksheet_10_url.replace(/\\/g, '/')}`} target="_blank" rel="noreferrer">View</a> : '—'}</p>
          <p><span className="font-medium">12th Marksheet:</span> {p.marksheet_12_url ? <a className="text-indigo-600 hover:underline" href={`/${p.marksheet_12_url.replace(/\\/g, '/')}`} target="_blank" rel="noreferrer">View</a> : '—'}</p>
        </div>
      )}
    </div>
  )
}

export default StudentProfilePage
