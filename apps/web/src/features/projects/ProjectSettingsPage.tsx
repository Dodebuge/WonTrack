import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router'
import { ApiError, errorMessage } from '../../api/client'
import { Button, ButtonLink } from '../../shared/Button'
import { refreshIssues } from '../issue/issueActions'
import { ProjectForm } from './ProjectForm'
import styles from './ProjectForm.module.css'
import { ProjectHeader } from './ProjectHeader'
import { valuesOf } from './projectValues'
import { fetchProject, type Project, useArchiveProject, useDeleteProject, useUpdateProject } from './useProjects'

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
      <DeleteSection project={project} />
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

/** 이슈가 없으면 바로 지우고, 있으면 몇 개가 함께 지워지는지 보여주고 한 번 더 받습니다. */
function DeleteSection({ project }: { project: Project }) {
  const remove = useDeleteProject(project.id)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [isConfirming, setIsConfirming] = useState(false)

  function submit(confirm: boolean) {
    if (!confirm && project.issueCount > 0) {
      setIsConfirming(true)
      return
    }
    remove.mutate(confirm, {
      onSuccess: async () => {
        // 화면을 먼저 옮겨야 지운 프로젝트를 다시 찾지 않습니다.
        await navigate('/all/board', { replace: true })
        refreshIssues(queryClient)
      },
      onError: () => {
        // 다른 곳에서 이슈를 만들었으면 새 개수로 다시 묻습니다.
        setIsConfirming(false)
        void queryClient.invalidateQueries({ queryKey: ['projects'] })
      },
    })
  }

  return (
    <section className={styles.archive}>
      <h2>삭제</h2>
      <p className={styles.hint}>되돌릴 수 없습니다. 나중에 다시 볼 것 같으면 보관을 쓰세요.</p>
      <div className={styles.actions}>
        {isConfirming ? (
          <>
            <Button className={styles.danger} disabled={remove.isPending} onClick={() => submit(true)}>
              이슈 {project.issueCount}개와 함께 삭제
            </Button>
            <Button variant="secondary" onClick={() => setIsConfirming(false)}>
              취소
            </Button>
          </>
        ) : (
          <Button variant="secondary" disabled={remove.isPending} onClick={() => submit(false)}>
            프로젝트 삭제
          </Button>
        )}
      </div>
      {remove.isError && (
        <p className={styles.error} role="alert">
          {remove.error instanceof ApiError && remove.error.status === 409
            ? '그사이 이슈가 생겼습니다. 다시 확인해 주세요.'
            : errorMessage(remove.error)}
        </p>
      )}
    </section>
  )
}
