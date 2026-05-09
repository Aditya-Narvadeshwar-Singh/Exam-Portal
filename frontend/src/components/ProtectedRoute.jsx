import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const ProtectedRoute = ({ children, role }) => {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-xl">Loading...</div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (role && user.role !== role) {
    return <Navigate to={user.role === 'Admin' ? '/admin' : '/student'} replace />
  }

  const onProfilePage = location.pathname === '/complete-profile'
  if (user.role === 'Student' && user.profileComplete === false && !onProfilePage) {
    return <Navigate to="/complete-profile" replace />
  }

  return children
}

export default ProtectedRoute
