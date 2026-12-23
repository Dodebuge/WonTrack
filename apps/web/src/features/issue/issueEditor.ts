import type { Issue, IssueChanges } from './issue'

/** 아직 저장되지 않은, 화면에 보이는 값 */
type Draft = {
  title?: string
  description?: string
  stateId?: string
  priority?: number
  dueDate?: string | null
  tags?: string[]
}
type Field = keyof Draft

export type EditorProblem =
  | { type: 'failed'; error: unknown }
  /** 같은 항목을 다른 곳에서 먼저 바꿈. 내가 쓴 글은 복사할 수 있게 남깁니다. */
  | { type: 'conflict'; title?: string; description?: string }

export type EditorState = { issue: Issue; draft: Draft; problem: EditorProblem | null }

type Options = {
  issue: Issue
  patch: (issue: Issue, changes: IssueChanges) => Promise<Issue>
  fetchLatest: (id: string) => Promise<Issue>
  isConflict: (error: unknown) => boolean
  onSaved: (saved: Issue, before: Issue) => void
  /** 고르는 값을 저장하지 못해 되돌렸을 때 */
  onReverted: (error: unknown) => void
  delayMs?: number
}

const isText = (field: Field) => field === 'title' || field === 'description'

const savedValue = (issue: Issue, field: Field) => (field === 'stateId' ? issue.state.id : issue[field])

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * 이슈 하나의 자동 저장. 글은 입력을 멈추고 0.8초 뒤에, 고르는 값은 바로 저장합니다.
 * 요청은 한 번에 하나만 보내고, 409 가 와도 내가 고친 항목이 그대로면 최신 버전 위에 다시 저장합니다.
 */
export function createIssueEditor(options: Options) {
  const { patch, fetchLatest, isConflict, onSaved, onReverted, delayMs = 800 } = options
  const listeners = new Set<() => void>()
  let state: EditorState = { issue: options.issue, draft: {}, problem: null }
  /** 고치기 시작할 때 본 이슈. 고치는 중이 아니면 null. */
  let base: Issue | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let saving: Promise<void> | null = null

  function update(change: Partial<EditorState>) {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }

  /** 저장할 것이 있는 항목. 앞뒤 공백만 다른 제목과 빈 제목은 보내지 않습니다. */
  function changesOf(draft: Draft, against: Issue): Draft {
    const entries = (Object.entries(draft) as [Field, unknown][])
      .map(([field, value]) => [field, field === 'title' ? (value as string).trim() : value] as const)
      .filter(([field, value]) => !isSame(value, savedValue(against, field)) && !(field === 'title' && !value))
    return Object.fromEntries(entries)
  }

  function without(draft: Draft, shouldDrop: (field: Field) => boolean): Draft {
    return Object.fromEntries(Object.entries(draft).filter(([field]) => !shouldDrop(field as Field)))
  }

  async function saveOnce(from: Issue): Promise<boolean> {
    const sentDraft = state.draft
    const changes = changesOf(sentDraft, from)
    if (Object.keys(changes).length === 0) return false
    try {
      const saved = await patch(from, changes)
      base = saved
      onSaved(saved, from)
      update({
        issue: saved,
        problem: state.problem?.type === 'failed' ? null : state.problem,
        // 보내는 사이에 더 고쳤거나, 저장된 것과 공백이 달라 커서가 튈 수 있는 글은 남겨 둡니다.
        draft: without(
          state.draft,
          (field) =>
            state.draft[field] === sentDraft[field] &&
            (!isText(field) || state.draft[field] === savedValue(saved, field)),
        ),
      })
      return true
    } catch (error) {
      if (!isConflict(error)) throw error
      const latest = await fetchLatest(from.id)
      if (latest.version === from.version) throw error
      const isTaken = (field: Field) =>
        field in changes &&
        !isSame(savedValue(latest, field), savedValue(from, field)) &&
        !isSame(savedValue(latest, field), changes[field])
      const taken = (Object.keys(changes) as Field[]).filter(isTaken)
      base = latest
      update({
        issue: latest,
        draft: without(state.draft, isTaken),
        problem:
          taken.length === 0
            ? state.problem
            : {
                type: 'conflict',
                title: taken.includes('title') ? state.draft.title : undefined,
                description: taken.includes('description') ? state.draft.description : undefined,
              },
      })
      return true
    }
  }

  async function saveAll() {
    try {
      while (await saveOnce(base ?? state.issue));
    } catch (error) {
      const hasProperty = Object.keys(state.draft).some((field) => !isText(field as Field))
      const draft = without(state.draft, (field) => !isText(field))
      const hasText = Object.keys(changesOf(draft, base ?? state.issue)).length > 0
      update({ draft, problem: hasText ? { type: 'failed', error } : state.problem })
      if (hasProperty) onReverted(error)
    }
    if (Object.keys(state.draft).length === 0) base = null
  }

  function save(): Promise<void> {
    clearTimeout(timer)
    timer = undefined
    // 보내는 중이면 끝난 뒤 남은 것을 이어서 보냅니다(saveAll 의 반복).
    saving ??= saveAll().finally(() => {
      saving = null
    })
    return saving
  }

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    /** 서버에서 새로 읽은 값. 고치는 중인 항목은 그대로 둡니다. */
    receive(issue: Issue) {
      if (issue.version > state.issue.version) update({ issue })
    },

    change(change: Draft) {
      base ??= state.issue
      update({ draft: { ...state.draft, ...change } })
      if ((Object.keys(change) as Field[]).every(isText)) {
        clearTimeout(timer)
        timer = setTimeout(() => void save(), delayMs)
      } else {
        void save()
      }
    },

    save,

    /** 입력창을 떠날 때. 저장하고, 공백만 다르거나 비워 둔 제목은 저장된 값으로 되돌립니다. */
    async blur() {
      await save()
      const dirty = changesOf(state.draft, base ?? state.issue)
      update({ draft: without(state.draft, (field) => !(field in dirty)) })
      if (Object.keys(state.draft).length === 0) base = null
    },

    hasUnsaved: () => saving !== null || Object.keys(changesOf(state.draft, base ?? state.issue)).length > 0,

    dismissProblem: () => update({ problem: null }),
  }
}

export type IssueEditor = ReturnType<typeof createIssueEditor>
