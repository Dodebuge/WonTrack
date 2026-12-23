import { type MouseEvent, useState } from 'react'
import { Navigate, Outlet } from 'react-router'
import { session } from '../api/session'
import { useSessionStatus } from '../features/auth/useSession'
import { IssuePanel } from '../features/issue/IssuePanel'
import { OpenIssueContext } from '../features/issue/openIssue'
import { ProjectNav } from '../features/projects/ProjectNav'
import { Toasts } from '../shared/Toasts'
import styles from './Layout.module.css'
import { Shortcuts } from './Shortcuts'

type Props = {
  /** 로그인한 뒤 돌아올, 주소창의 주소 */
  returnTo: string
  /** 패널로 연 이슈 */
  issueKey: string | null
  onCloseIssue: () => void
}

/** 로그인해야 볼 수 있는 화면의 틀. */
export function Layout({ returnTo, issueKey, onCloseIssue }: Props) {
  const status = useSessionStatus()

  if (status !== 'signedIn') {
    // 로그인한 뒤 보던 주소로 돌아옵니다.
    return <Navigate to="/login" replace state={{ from: returnTo }} />
  }

  function closeOnOutsideClick(event: MouseEvent) {
    // 다른 카드나 버튼을 누른 것은 그것이 할 일을 합니다.
    const isOther = (event.target as Element).closest('a, button, input, select, label, summary, [data-issue-card]')
    if (issueKey && !isOther) onCloseIssue()
  }

  return (
    <OpenIssueContext value={issueKey}>
      <div className={styles.layout}>
        <aside className={styles.side}>
          <strong className={styles.brand}>MyTrack</strong>
          <ProjectNav />
          <SignOutButton />
        </aside>
        <main className={styles.main} onClick={closeOnOutsideClick}>
          <Outlet />
        </main>
        {issueKey && <IssuePanel key={issueKey} issueKey={issueKey} onClose={onCloseIssue} />}
        <Toasts />
        <Shortcuts onEscape={issueKey ? onCloseIssue : null} />
      </div>
    </OpenIssueContext>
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
