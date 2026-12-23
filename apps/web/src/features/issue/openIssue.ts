import { createContext, useContext } from 'react'
import { type To, useLocation, useNavigate } from 'react-router'

/** 지금 열려 있는 이슈 패널의 키. 없으면 null. */
export const OpenIssueContext = createContext<string | null>(null)

/** 패널 뒤에 그대로 둘 화면 */
export type PanelState = { background: To }

/** 이슈 패널을 엽니다. 패널이 열린 채 다른 이슈를 고르면 "뒤로" 가 바로 원래 화면으로 가게 주소를 바꿔 끼웁니다. */
export function useIssueNavigation() {
  // 패널이 열려 있어도 Routes 안에서는 뒤에 보이는 화면의 주소입니다.
  const { pathname, search } = useLocation()
  const isPanelOpen = useContext(OpenIssueContext) !== null
  return { state: { background: { pathname, search } } satisfies PanelState, replace: isPanelOpen }
}

export function useOpenIssue() {
  const navigate = useNavigate()
  const options = useIssueNavigation()
  return (key: string) => void navigate(`/issue/${key}`, options)
}
