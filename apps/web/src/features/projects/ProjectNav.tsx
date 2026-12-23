import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import styles from './ProjectNav.module.css'
import { type Project, useProjects } from './useProjects'

export function ProjectNav() {
  const projects = useProjects()

  return (
    <nav className={styles.nav} aria-label="프로젝트">
      <NavLink to="/today">오늘</NavLink>
      <NavLink to="/all">모든 프로젝트</NavLink>
      {projects.isPending && (
        <div className={styles.skeleton} role="status" aria-label="프로젝트를 불러오는 중">
          <span />
          <span />
          <span />
        </div>
      )}
      {projects.isError && (
        <p className={styles.note} role="alert">
          프로젝트를 불러오지 못했습니다.{' '}
          <button type="button" onClick={() => projects.refetch()}>
            다시 시도
          </button>
        </p>
      )}
      {projects.data?.length === 0 && <p className={styles.note}>아직 프로젝트가 없습니다.</p>}
      {projects.data && <ProjectLinks projects={projects.data} />}
      <NavLink to="/projects/new">+ 프로젝트</NavLink>
      <Archive />
    </nav>
  )
}

function ProjectLinks({ projects }: { projects: Project[] }) {
  return (
    <ul className={styles.list}>
      {projects.map((project) => (
        <li key={project.id} className={styles.item}>
          <NavLink to={`/p/${project.key}`} title={project.name}>
            <span className={styles.dot} style={{ background: project.color }} />
            <span className={styles.name}>{project.name}</span>
            <span className={styles.count} aria-label={`열린 이슈 ${project.openIssueCount}개`}>
              {project.openIssueCount}
            </span>
          </NavLink>
          <Link
            to={`/p/${project.key}/settings`}
            className={styles.edit}
            aria-label={`편집: ${project.name}`}
          >
            편집
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Archive() {
  const [isOpen, setIsOpen] = useState(false)
  const archived = useProjects({ archived: true, enabled: isOpen })

  return (
    <details className={styles.archive} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary>보관함</summary>
      {archived.isError && <p className={styles.note}>보관함을 불러오지 못했습니다.</p>}
      {archived.data?.length === 0 && <p className={styles.note}>보관한 프로젝트가 없습니다.</p>}
      {isOpen && archived.data && <ProjectLinks projects={archived.data} />}
    </details>
  )
}
