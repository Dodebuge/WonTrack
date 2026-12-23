import { useState } from 'react'
import { Navigate, Outlet, useLocation, useParams } from 'react-router'
import { Message } from '../../shared/Message'
import { type Project, useProjects } from './useProjects'

/** `/p/:projectKey` 아래 화면에 프로젝트를 찾아 넘깁니다. 하위 화면은 `useOutletContext<Project>()` 로 받습니다. */
export function ProjectRoute() {
  const { projectKey } = useParams()
  const location = useLocation()
  const [shown, setShown] = useState<Project>()
  const active = useProjects()
  const inActive = active.data?.find((project) => project.key === projectKey)
  const archived = useProjects({ archived: true, enabled: active.isSuccess && !inActive })

  const all = [...(active.data ?? []), ...(archived.data ?? [])]
  const project = inActive ?? all.find((item) => item.key === projectKey)
  if (project && project !== shown) setShown(project)

  // 보던 프로젝트의 키가 바뀌었으면 화면(입력 중인 폼)을 그대로 둔 채 주소만 옮깁니다.
  const previous = !project && shown?.key === projectKey ? shown : undefined
  const renamed = previous && all.find((item) => item.id === previous.id)
  // 방금 보관해서 목록에서 빠졌으면 보관함을 불러올 때까지 보던 것을 그대로 둡니다.
  const current = project ?? renamed ?? (archived.isFetching ? previous : undefined)
  if (current) {
    const pathname = location.pathname.replace(`/p/${projectKey}`, `/p/${current.key}`)
    return (
      <>
        <Outlet context={current} />
        {renamed && <Navigate to={{ ...location, pathname }} replace />}
      </>
    )
  }
  const failed = [active, archived].find((query) => query.isError)
  if (failed) {
    return <Message onRetry={() => failed.refetch()}>프로젝트를 불러오지 못했습니다.</Message>
  }
  // 전에 받아 둔 보관함이 낡았을 수 있으므로 새로 받은 뒤에 없다고 합니다.
  return archived.isSuccess && !archived.isFetching ? (
    <Message>{projectKey} 프로젝트를 찾을 수 없습니다.</Message>
  ) : null
}
