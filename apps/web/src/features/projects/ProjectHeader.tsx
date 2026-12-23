import type { ReactNode } from 'react'
import styles from './ProjectHeader.module.css'
import type { Project } from './useProjects'

/** 프로젝트 화면의 제목 줄. 오른쪽에 화면마다 다른 버튼을 둡니다. */
export function ProjectHeader({ project, children }: { project: Project; children: ReactNode }) {
  return (
    <header className={styles.header}>
      <h1>
        {project.name} <small>{project.key}</small>
      </h1>
      {project.archivedAt && <span className={styles.badge}>보관됨</span>}
      <div className={styles.actions}>{children}</div>
    </header>
  )
}
