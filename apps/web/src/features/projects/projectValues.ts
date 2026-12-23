import type { Project } from './useProjects'

/** 만들기와 설정 화면이 함께 쓰는 입력값. */
export type ProjectValues = { name: string; key: string; color: string; description: string }

/** docs/UI.md 4.8 */
export const COLORS = [
  { value: '#0B4F8A', name: '파랑' },
  { value: '#00838F', name: '청록' },
  { value: '#2E7D32', name: '초록' },
  { value: '#C75B12', name: '주황' },
  { value: '#A23B72', name: '자주' },
  { value: '#6B4FBB', name: '보라' },
]

export const EMPTY_PROJECT: ProjectValues = { name: '', key: '', color: COLORS[0].value, description: '' }

export const valuesOf = ({ name, key, color, description }: Project): ProjectValues => ({
  name,
  key,
  color,
  description: description ?? '',
})
