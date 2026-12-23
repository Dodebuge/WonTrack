import { useSyncExternalStore } from 'react'
import { session } from '../../api/session'

export const useSessionStatus = () => useSyncExternalStore(session.subscribe, session.getStatus)
