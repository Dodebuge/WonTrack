import type { components } from '../../api/schema'

type Schemas = components['schemas']
export type Issue = Schemas['IssueResponse']
export type State = Schemas['StateResponse']
export type IssueChanges = Omit<Schemas['UpdateIssueRequest'], 'version'>

/** 번호가 `priority` 값입니다. */
export const PRIORITIES = ['긴급', '높음', '보통', '낮음']
