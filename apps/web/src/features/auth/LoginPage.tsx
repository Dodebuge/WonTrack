import { type FormEvent, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { session } from '../../api/session'
import { Button } from '../../shared/Button'
import styles from './LoginPage.module.css'
import { useSessionStatus } from './useSession'

export function LoginPage() {
  const status = useSessionStatus()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [waitSeconds, setWaitSeconds] = useState(0)

  useEffect(() => {
    if (waitSeconds <= 0) return
    const timer = setTimeout(() => {
      setWaitSeconds(waitSeconds - 1)
      if (waitSeconds === 1) setError(null)
    }, 1000)
    return () => clearTimeout(timer)
  }, [waitSeconds])

  if (status === 'signedIn') {
    return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/today'} replace />
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (isSending || waitSeconds > 0) return
    setIsSending(true)
    setError(null)
    const result = await session.signIn(email, password)
    setIsSending(false)
    if (result.ok) return
    setError(result.message)
    setWaitSeconds(result.retryAfterSeconds ?? 0)
  }

  return (
    <main className={styles.page}>
      <title>로그인 · MyTrack</title>
      <form className={styles.form} onSubmit={submit} noValidate>
        <h1>MyTrack</h1>
        <label>
          이메일
          <input
            type="email"
            name="email"
            autoComplete="username"
            autoFocus
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          비밀번호
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <p className={styles.error} role="alert">
          {error}
        </p>
        <Button type="submit" disabled={isSending || waitSeconds > 0}>
          {waitSeconds > 0 ? `${waitSeconds}초 뒤 다시 시도` : isSending ? '확인하는 중' : '로그인'}
        </Button>
      </form>
    </main>
  )
}
