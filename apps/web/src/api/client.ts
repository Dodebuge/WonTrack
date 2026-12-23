import createClient from 'openapi-fetch'
import type { components, paths } from './schema'
import { session } from './session'

type Problem = components['schemas']['Problem']

/** 서버가 돌려준 오류(RFC 9457). `message` 는 그대로 보여줄 수 있습니다. */
export class ApiError extends Error {
  readonly status: number
  readonly problem: Problem | undefined

  constructor(status: number, problem: Problem | undefined) {
    super(problem?.detail ?? '요청을 처리하지 못했습니다.')
    this.status = status
    this.problem = problem
  }
}

/** contracts/openapi/core-api.yaml 의 타입을 쓰는 core-api 클라이언트. 토큰은 알아서 붙이고 갱신합니다. */
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  fetch: (request) => session.fetch(request),
})

/** 성공하면 본문을, 실패하면 [ApiError] 를 던져 TanStack Query 가 다루게 합니다. */
export async function unwrap<T>(
  result: Promise<{ data?: T; error?: Problem; response: Response }>,
): Promise<T> {
  const { data, error, response } = await result
  if (!response.ok) throw new ApiError(response.status, error)
  return data as T
}

/** 화면에 보여줄 오류 문구. 서버에 닿지 못했으면 영어로 된 브라우저 오류 대신 안내를 돌려줍니다. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : '서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}
