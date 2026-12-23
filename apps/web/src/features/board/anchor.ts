import type { Issue } from '../issue/issue'

export type Anchor = { afterIssueId?: string; beforeIssueId?: string }

/**
 * 칸의 `index` 자리에 놓을 때 서버에 보낼 기준 이슈.
 * 순서는 프로젝트마다 따로이므로 같은 프로젝트의 카드만 기준이 되고, 완료 칸은 거꾸로 보이므로 앞뒤가 바뀝니다.
 *
 * @param others 옮기는 카드를 뺀, 화면에 보이는 순서의 카드들
 */
export function anchorAt(others: Issue[], index: number, projectId: string, isReversed: boolean): Anchor {
  const isSameProject = (issue: Issue) => issue.projectId === projectId
  const above = others.slice(0, index).findLast(isSameProject)
  if (above) return isReversed ? { beforeIssueId: above.id } : { afterIssueId: above.id }
  const below = others.slice(index).find(isSameProject)
  if (below) return isReversed ? { afterIssueId: below.id } : { beforeIssueId: below.id }
  return {}
}
