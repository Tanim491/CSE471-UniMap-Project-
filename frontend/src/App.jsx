import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterStudentPage from './pages/RegisterStudentPage'
import RegisterMentorPage from './pages/RegisterMentorPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import StudentDashboard from './pages/StudentDashboard'
import ShortlistPage from './pages/ShortlistPage'
import RoadmapPage from './pages/RoadmapPage'
import MentorDashboard from './pages/MentorDashboard'
import AdminDashboard from './pages/AdminDashboard'

export default function App() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register/student" element={<RegisterStudentPage />} />
          <Route path="/register/mentor" element={<RegisterMentorPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          <Route
            path="/student/dashboard"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/shortlist"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <ShortlistPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/roadmap"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <RoadmapPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/dashboard"
            element={
              <ProtectedRoute allowedRoles={['mentor']}>
                <MentorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
