import { useSyncExternalStore } from 'react'

export type Toast = { id: number; message: string; tone: 'info' | 'error'; onUndo?: () => void }

const DURATION_MS = 7_000
const MAX_TOASTS = 3

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()

function update(next: Toast[]) {
  toasts = next
  for (const listener of listeners) listener()
}

export function dismissToast(id: number) {
  update(toasts.filter((toast) => toast.id !== id))
}

export function clearToasts() {
  update([])
}

function show(toast: Omit<Toast, 'id'>) {
  const id = nextId++
  update([...toasts, { ...toast, id }].slice(-MAX_TOASTS))
  setTimeout(() => dismissToast(id), DURATION_MS)
}

export const showError = (message: string) => show({ message, tone: 'error' })
export const showInfo = (message: string) => show({ message, tone: 'info' })
export const showUndo = (message: string, onUndo: () => void) => show({ message, tone: 'info', onUndo })

/** 가장 최근 것 하나를 되돌립니다. 되돌릴 것이 없으면 false. */
export function undoLatest(): boolean {
  const latest = toasts.findLast((toast) => toast.onUndo)
  if (!latest) return false
  dismissToast(latest.id)
  latest.onUndo?.()
  return true
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useToasts = () => useSyncExternalStore(subscribe, () => toasts)
