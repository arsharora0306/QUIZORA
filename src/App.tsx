import { QueryClientProvider } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { AuthProvider } from './hooks/useAuth'
import { queryClient } from './lib/queryClient'
import { AnswerVaultPage } from './pages/AnswerVaultPage'
import { AuthPage } from './pages/AuthPage'
import { ExamEditorPage } from './pages/ExamEditorPage'
import { ExamPreviewPage } from './pages/ExamPreviewPage'
import { ExamResultsPage } from './pages/ExamResultsPage'
import { JoinExamPage } from './pages/JoinExamPage'
import { QuestionBankPage } from './pages/QuestionBankPage'
import { SciFiHeroPage } from './pages/SciFiHeroPage'
import { TakeExamPage } from './pages/TakeExamPage'
import { TeacherDashboardPage } from './pages/TeacherDashboardPage'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<SciFiHeroPage />} />
          <Route path="/hero" element={<SciFiHeroPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/join" element={<JoinExamPage />} />
          <Route path="/exam/:joinCode" element={<JoinExamPage />} />
          <Route path="/exam/:joinCode/take" element={<TakeExamPage />} />
          <Route path="/answer-vault" element={<AnswerVaultPage />} />
          <Route
            path="/teacher"
            element={
              <ProtectedRoute requiredRole="teacher">
                <TeacherDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher/questions"
            element={
              <ProtectedRoute requiredRole="teacher">
                <QuestionBankPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher/exams/new"
            element={
              <ProtectedRoute requiredRole="teacher">
                <ExamEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher/exams/:examId/edit"
            element={
              <ProtectedRoute requiredRole="teacher">
                <ExamEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher/exams/:examId/preview"
            element={
              <ProtectedRoute requiredRole="teacher">
                <ExamPreviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher/exams/:examId/results"
            element={
              <ProtectedRoute requiredRole="teacher">
                <ExamResultsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
