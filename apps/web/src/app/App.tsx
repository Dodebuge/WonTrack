import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { matchPath, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { session } from '../api/session'
import { LoginPage } from '../features/auth/LoginPage'
import { useSessionStatus } from '../features/auth/useSession'
import type { PanelState } from '../features/issue/openIssue'
import { NewProjectPage } from '../features/projects/NewProjectPage'
import { ProjectRoute } from '../features/projects/ProjectRoute'
import { ProjectSettingsPage } from '../features/projects/ProjectSettingsPage'
import { Message } from '../shared/Message'
import { Layout } from './Layout'
import {
  AllBoardPage,
  AllListPage,
  NotFoundPage,
  ProjectBoardPage,
  ProjectListPage,
  TodayPage,
} from './pages'

/** 라우터는 바깥에서 감쌉니다. 주소는 docs/UI.md 3절. */
export function App({ queryClient }: { queryClient: QueryClient }) {
  const status = useSessionStatus()
  const location = useLocation()
  const navigate = useNavigate()

  // 이슈 주소는 보던 화면 위에 패널로 엽니다. 주소로 바로 왔으면 그 프로젝트의 보드를 뒤에 둡니다.
  const issueKey = matchPath('/issue/:issueKey', location.pathname)?.params.issueKey ?? null
  const opened = (location.state as PanelState | null)?.background
  const background = issueKey ? (opened ?? `/p/${issueKey.replace(/-\d+$/, '')}/board`) : location

  function closeIssue() {
    if (opened) void navigate(-1)
    else void navigate(background, { replace: true })
  }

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
      <Routes location={background}>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <Layout
              returnTo={location.pathname + location.search}
              issueKey={issueKey}
              onCloseIssue={closeIssue}
            />
          }
        >
          <Route index element={<Navigate to="/today" replace />} />
          <Route path="/today" element={<TodayPage />} />
          <Route path="/all" element={<Navigate to="/all/board" replace />} />
          <Route path="/all/board" element={<AllBoardPage />} />
          <Route path="/all/list" element={<AllListPage />} />
          <Route path="/projects/new" element={<NewProjectPage />} />
          <Route path="/p/:projectKey" element={<ProjectRoute />}>
            <Route index element={<Navigate to="board" replace />} />
            <Route path="board" element={<ProjectBoardPage />} />
            <Route path="list" element={<ProjectListPage />} />
            <Route path="settings" element={<ProjectSettingsPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  )
}
