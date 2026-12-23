import { ButtonLink } from '../../shared/Button'
import { Message } from '../../shared/Message'

export function FirstProject() {
  return (
    <Message action={<ButtonLink to="/projects/new">프로젝트 만들기</ButtonLink>}>
      첫 프로젝트를 만들어 보세요.
    </Message>
  )
}
