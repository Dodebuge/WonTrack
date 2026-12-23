import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { useIssueNavigation } from './openIssue'

export function IssueLink({ issueKey, ...props }: Omit<ComponentProps<typeof Link>, 'to'> & { issueKey: string }) {
  return <Link to={`/issue/${issueKey}`} {...useIssueNavigation()} draggable={false} {...props} />
}
