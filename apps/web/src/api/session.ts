import createClient from 'openapi-fetch'
import type { paths } from './schema'

/**
 * 로그인 상태. 액세스 토큰은 훔치기 어렵게 메모리에만 두고, 새로고침하면 리프레시 쿠키로 다시 받습니다.
 * - starting: 쿠키로 확인하는 중
 * - unreachable: 서버에 닿지 못해 로그인 여부를 모름
 */
export type SessionStatus = 'starting' | 'signedIn' | 'signedOut' | 'unreachable'

type RefreshResult = 'refreshed' | 'rejected' | 'unreachable'

export type SignInResult =
  | { ok: true }
  | { ok: false; message: string; retryAfterSeconds?: number }

const UNREACHABLE = '서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'

export function createSession() {
  // 토큰을 붙이거나 갱신하지 않는 인증 전용 클라이언트
  const auth = createClient<paths>({
    baseUrl: window.location.origin,
    fetch: (request) => fetch(request),
  })
  const listeners = new Set<() => void>()
  let status: SessionStatus = 'starting'
  let accessToken: string | null = null
  let refreshing: Promise<RefreshResult> | null = null

  function update(next: SessionStatus, token: string | null) {
    status = next
    accessToken = token
    for (const listener of listeners) listener()
  }

  async function requestRefresh(): Promise<RefreshResult> {
    try {
      const { data, response } = await auth.POST('/api/v1/auth/refresh')
      if (data) {
        update('signedIn', data.accessToken)
        return 'refreshed'
      }
      if (response.status !== 401) return 'unreachable'
      update('signedOut', null)
      return 'rejected'
    } catch {
      return 'unreachable'
    }
  }

  /** 여러 요청이 동시에 401 을 받아도 갱신은 한 번만 합니다. */
  function refresh(): Promise<RefreshResult> {
    refreshing ??= requestRefresh().finally(() => {
      refreshing = null
    })
    return refreshing
  }

  return {
    getStatus: () => status,

    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    async restore() {
      update('starting', null)
      if ((await refresh()) === 'unreachable') update('unreachable', null)
    },

    async signIn(email: string, password: string): Promise<SignInResult> {
      try {
        const { data, error, response } = await auth.POST('/api/v1/auth/login', {
          body: { email, password },
        })
        if (data) {
          update('signedIn', data.accessToken)
          return { ok: true }
        }
        const retryAfter = Number(response.headers.get('Retry-After'))
        return {
          ok: false,
          message: error?.errors?.[0]?.message ?? error?.detail ?? UNREACHABLE,
          retryAfterSeconds: response.status === 429 && retryAfter > 0 ? retryAfter : undefined,
        }
      } catch {
        return { ok: false, message: UNREACHABLE }
      }
    },

    /** 쿠키를 지우지 못했으면 로그아웃된 것처럼 보이지 않도록 false 를 돌려줍니다. */
    async signOut(): Promise<boolean> {
      // 진행 중인 갱신이 로그아웃 뒤에 토큰을 되살리지 않게 먼저 끝냅니다.
      await refreshing
      try {
        const { response } = await auth.POST('/api/v1/auth/logout')
        if (!response.ok) return false
      } catch {
        return false
      }
      update('signedOut', null)
      return true
    },

    /** 토큰을 붙여 보내고, 만료됐으면 한 번 갱신해 다시 보냅니다. */
    async fetch(request: Request): Promise<Response> {
      const send = (token: string | null) => {
        // 다시 보낼 수 있도록 본문을 쓰지 않은 원본은 남겨 둡니다.
        const attempt = request.clone()
        if (token) attempt.headers.set('Authorization', `Bearer ${token}`)
        return fetch(attempt)
      }
      const usedToken = accessToken
      const response = await send(usedToken)
      if (response.status !== 401) return response
      // 기다리는 사이 다른 요청이 이미 갱신했으면 그 토큰을 씁니다.
      const refreshed = accessToken !== usedToken || (await refresh()) === 'refreshed'
      return refreshed && accessToken ? send(accessToken) : response
    },
  }
}

export const session = createSession()
