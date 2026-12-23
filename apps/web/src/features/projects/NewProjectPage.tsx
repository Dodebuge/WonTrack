import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ProjectForm } from './ProjectForm'
import { EMPTY_PROJECT } from './projectValues'
import { useCreateProject } from './useProjects'

export function NewProjectPage() {
  const navigate = useNavigate()
  const create = useCreateProject()
  const [values, setValues] = useState(EMPTY_PROJECT)

  function submit() {
    const { description, ...required } = values
    create.mutate(
      { ...required, description: description.trim() || undefined },
      { onSuccess: (project) => navigate(`/p/${project.key}/board`) },
    )
  }

  return (
    <>
      <title>새 프로젝트 · MyTrack</title>
      <h1>새 프로젝트</h1>
      <ProjectForm
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isSending={create.isPending}
        error={create.error}
        submitLabel={create.isPending ? '만드는 중' : '만들기'}
      />
    </>
  )
}
