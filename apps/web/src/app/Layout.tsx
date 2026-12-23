import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { session } from '../api/session'
import { useSessionStatus } from '../features/auth/useSession'
import { ProjectNav } from '../features/projects/ProjectNav'
import { Toasts } from '../shared/Toasts'
import styles from './Layout.module.css'

/** 로그인해야 볼 수 있는 화면의 틀. */
export function Layout() {
  const status = useSessionStatus()
  const location = useLocation()

  if (status !== 'signedIn') {
    // 로그인한 뒤 보던 주소로 돌아옵니다.
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  return (
    <div className={styles.layout}>
      <aside className={styles.side}>
        <strong className={styles.brand}>MyTrack</strong>
        <ProjectNav />
        <SignOutButton />
      </aside>
      <main className={styles.main}>
        <Outlet />
      </main>
      <Toasts />
    </div>
  )
}

function SignOutButton() {
  const [hasFailed, setHasFailed] = useState(false)
  return (
    <button
      type="button"
      className={styles.signOut}
      onClick={async () => setHasFailed(!(await session.signOut()))}
    >
      {hasFailed ? '로그아웃하지 못했습니다. 다시 시도' : '로그아웃'}
    </button>
  )
}
