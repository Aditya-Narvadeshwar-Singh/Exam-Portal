import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './contexts/AuthContext'
import Login from './pages/Login'
import EntranceLogin from './pages/EntranceLogin'
import Register from './pages/Register'
import AdminDashboard from './pages/AdminDashboard'
import StudentDashboard from './pages/StudentDashboard'
import StudentLayout from './pages/StudentLayout'
import StudentProfilePage from './pages/student/StudentProfilePage'
import StudentApplicationsPage from './pages/student/StudentApplicationsPage'
import StudentUpcomingExamsPage from './pages/student/StudentUpcomingExamsPage'
import StudentResultsPage from './pages/student/StudentResultsPage'
import StudentRegisteredExamsPage from './pages/student/StudentRegisteredExamsPage'
import AdmitCardPage from './pages/student/AdmitCardPage'
import StudentExam from './pages/StudentExam'
import ExamRegistrationWizard from './pages/ExamRegistrationWizard'
import CompleteProfile from './pages/CompleteProfile'
import ProtectedRoute from './components/ProtectedRoute'

const queryClient = new QueryClient()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/entrance-login" element={<EntranceLogin />} />
            <Route path="/register" element={<Register />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute role="Admin">
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/complete-profile"
              element={
                <ProtectedRoute>
                  <CompleteProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student"
              element={
                <ProtectedRoute>
                  <StudentLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/student/available" replace />} />
              <Route path="available" element={<StudentDashboard />} />
              <Route path="profile" element={<StudentProfilePage />} />
              <Route path="registered" element={<StudentRegisteredExamsPage />} />
              <Route path="applications" element={<StudentApplicationsPage />} />
              <Route path="admit-cards" element={<AdmitCardPage />} />
              <Route path="upcoming" element={<StudentUpcomingExamsPage />} />
              <Route path="results" element={<StudentResultsPage />} />
            </Route>
            <Route
              path="/register-exam/:examId"
              element={
                <ProtectedRoute>
                  <ExamRegistrationWizard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/exam/:examId"
              element={
                <ProtectedRoute>
                  <StudentExam />
                </ProtectedRoute>
              }
            />
            <Route path="/" element={<Navigate to="/login" replace />} />
          </Routes>
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
