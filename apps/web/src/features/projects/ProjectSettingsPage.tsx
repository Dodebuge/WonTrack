import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { ApiError, errorMessage } from '../../api/client'
import { Button, ButtonLink } from '../../shared/Button'
import { ProjectForm } from './ProjectForm'
import styles from './ProjectForm.module.css'
import { ProjectHeader } from './ProjectHeader'
import { valuesOf } from './projectValues'
import { fetchProject, type Project, useArchiveProject, useUpdateProject } from './useProjects'

export function ProjectSettingsPage() {
  const project = useOutletContext<Project>()
  return (
    <>
      <title>{`${project.name} 설정 · MyTrack`}</title>
      <ProjectHeader project={project}>
        <ButtonLink variant="secondary" to={`/p/${project.key}/board`}>
          보드로
        </ButtonLink>
      </ProjectHeader>
      {/* 다른 프로젝트로 옮기면 입력하던 값을 버립니다. */}
      <Settings key={project.id} project={project} />
    </>
  )
}

function Settings({ project }: { project: Project }) {
  // 입력을 시작할 때의 값. 목록이 뒤에서 새로 고쳐져도 그대로 두어야 내가 바꾼 항목만 알 수 있습니다.
  const [base, setBase] = useState(project)
  return (
    <>
      <EditForm base={base} onBaseChange={setBase} />
      <ArchiveSection
        project={project}
        // 보관으로 버전이 하나 오른 것은 내가 한 일이므로, 이어서 저장할 때 409 가 나지 않게 맞춥니다.
        onArchived={({ version }) => {
          if (version === base.version + 1) setBase({ ...base, version })
        }}
      />
    </>
  )
}

type EditFormProps = { base: Project; onBaseChange: (base: Project) => void }

function EditForm({ base, onBaseChange }: EditFormProps) {
  const update = useUpdateProject(base.id)
  const [values, setValues] = useState(() => valuesOf(base))
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [isSaved, setIsSaved] = useState(false)

  async function save() {
    const before = valuesOf(base)
    setIsSaving(true)
    setIsSaved(false)
    setError(null)
    try {
      const saved = await update.mutateAsync({
        version: base.version,
        name: values.name === before.name ? undefined : values.name,
        key: values.key === before.key ? undefined : values.key,
        color: values.color === before.color ? undefined : values.color,
        description:
          values.description === before.description ? undefined : values.description.trim() || null,
      })
      onBaseChange(saved)
      setValues(valuesOf(saved))
      setIsSaved(true)
    } catch (failure) {
      setError(await explain(failure))
    } finally {
      setIsSaving(false)
    }
  }

  /** 409 는 키가 겹칠 때도 오므로, 버전이 정말 달라졌는지 확인하고 다시 저장할 수 있게 새 버전을 받아 둡니다. */
  async function explain(failure: unknown): Promise<unknown> {
    if (!(failure instanceof ApiError && failure.status === 409)) return failure
    const latest = await fetchProject(base.id).catch(() => null)
    if (!latest || latest.version === base.version) return failure
    onBaseChange({ ...base, version: latest.version })
    return new ApiError(409, {
      title: 'Conflict',
      status: 409,
      instance: '',
      detail: '다른 곳에서 바뀌었습니다. 다시 저장하면 여기서 바꾼 항목만 덮어씁니다.',
    })
  }

  return (
    <ProjectForm
      values={values}
      onChange={(next) => {
        setValues(next)
        setIsSaved(false)
      }}
      onSubmit={save}
      isSending={isSaving}
      error={error}
      submitLabel={isSaving ? '저장하는 중' : '저장'}
      status={isSaved && '저장했습니다.'}
      currentColor={base.color}
    />
  )
}

type ArchiveSectionProps = { project: Project; onArchived: (project: Project) => void }

function ArchiveSection({ project, onArchived }: ArchiveSectionProps) {
  const archive = useArchiveProject(project.id)
  const isArchived = project.archivedAt !== null
  return (
    <section className={styles.archive}>
      <h2>보관</h2>
      <p className={styles.hint}>
        {isArchived
          ? '보관한 프로젝트입니다. 해제하면 목록과 모든 프로젝트 보기에 다시 나옵니다.'
          : '보관하면 목록에서 보관함으로 옮겨지고 모든 프로젝트 보기에서 빠집니다. 이슈는 그대로 남고 언제든 해제할 수 있습니다.'}
      </p>
      <Button
        variant="secondary"
        disabled={archive.isPending}
        onClick={() => archive.mutate(!isArchived, { onSuccess: onArchived })}
      >
        {isArchived ? '보관 해제' : '프로젝트 보관'}
      </Button>
      {archive.isError && (
        <p className={styles.error} role="alert">
          {errorMessage(archive.error)}
        </p>
      )}
    </section>
  )
}
