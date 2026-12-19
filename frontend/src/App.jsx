import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterStudentPage from './pages/RegisterStudentPage'
import RegisterMentorPage from './pages/RegisterMentorPage'
import RegisterPartnerPage from './pages/RegisterPartnerPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import StudentDashboard from './pages/StudentDashboard'
import ShortlistPage from './pages/ShortlistPage'
import RoadmapPage from './pages/RoadmapPage'
import VaultPage from './pages/VaultPage'
import DiscoverPage from './pages/student/DiscoverPage'
import ComparePage from './pages/student/ComparePage'
import StudentScholarshipsPage from './pages/student/StudentScholarshipsPage'
import StudentVisaFundsPage from './pages/student/StudentVisaFundsPage'
import StudentMentorsPage from './pages/student/StudentMentorsPage'
import StudentMarketplacePage from './pages/student/StudentMarketplacePage'
import StudentProgramsPage from './pages/student/StudentProgramsPage'
import StudentShortlistPage from './pages/student/StudentShortlistPage'
import CostEstimatorPage from './pages/student/CostEstimatorPage'
import CostBreakdownPage from './pages/student/CostBreakdownPage'
import RecommendationsPage from './pages/student/RecommendationsPage'
import CityLifePage from './pages/student/CityLifePage'
import DecisionsPage from './pages/student/DecisionsPage'
import MentorDashboard from './pages/MentorDashboard'
import PartnerDashboard from './pages/PartnerDashboard'
import AdminDashboard from './pages/AdminDashboard'
import SupervisorsPage from './pages/student/SupervisorsPage'
import VisaGuidePage from './pages/student/VisaGuidePage'
import ArrivalGuidePage from './pages/student/ArrivalGuidePage'
import JobsPage from './pages/student/JobsPage'
import HousingPage from './pages/student/HousingPage'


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
          <Route path="/register/partner" element={<RegisterPartnerPage />} />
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
            path="/student/universities"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <DiscoverPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/compare"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <ComparePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/scholarships"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentScholarshipsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/visa-funds"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentVisaFundsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/mentors"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentMentorsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/marketplace"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentMarketplacePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/programs"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentProgramsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/recommendations"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <RecommendationsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/city-life"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <CityLifePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/decisions"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <DecisionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/cost-estimator"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <CostEstimatorPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/cost-estimator/:estimateId"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <CostBreakdownPage />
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
            path="/student/shortlist"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <ShortlistPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/vault"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <VaultPage />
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
            path="/partner/dashboard"
            element={
              <ProtectedRoute allowedRoles={['partner']}>
                <PartnerDashboard />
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

          <Route
            path="/student/supervisors"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <SupervisorsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/visa-guide"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <VisaGuidePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/arrival"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <ArrivalGuidePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/jobs"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <JobsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/student/housing"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <HousingPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

