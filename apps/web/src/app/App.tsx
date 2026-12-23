import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { session } from '../api/session'
import { LoginPage } from '../features/auth/LoginPage'
import { useSessionStatus } from '../features/auth/useSession'
import { NewProjectPage } from '../features/projects/NewProjectPage'
import { ProjectRoute } from '../features/projects/ProjectRoute'
import { ProjectSettingsPage } from '../features/projects/ProjectSettingsPage'
import { Message } from '../shared/Message'
import { Layout } from './Layout'
import { AllProjectsPage, NotFoundPage, ProjectBoardPage, TodayPage } from './pages'

/** 라우터는 바깥에서 감쌉니다. 주소는 docs/UI.md 3절. */
export function App({ queryClient }: { queryClient: QueryClient }) {
  const status = useSessionStatus()

  useEffect(() => {
    // 다음에 로그인한 사람에게 이전 데이터가 보이지 않게 합니다.
    if (status === 'signedOut') queryClient.clear()
  }, [status, queryClient])

  if (status === 'starting') return null
  if (status === 'unreachable') {
    return <Message onRetry={() => session.restore()}>서버에 연결하지 못했습니다.</Message>
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/today" replace />} />
          <Route path="/today" element={<TodayPage />} />
          <Route path="/all" element={<Navigate to="/all/board" replace />} />
          <Route path="/all/board" element={<AllProjectsPage />} />
          <Route path="/projects/new" element={<NewProjectPage />} />
          <Route path="/p/:projectKey" element={<ProjectRoute />}>
            <Route index element={<Navigate to="board" replace />} />
            <Route path="board" element={<ProjectBoardPage />} />
            <Route path="settings" element={<ProjectSettingsPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  )
}
