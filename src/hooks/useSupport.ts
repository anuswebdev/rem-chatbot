import { useSyncExternalStore } from 'react'
import { getState, subscribe } from '../mock/store'
import type { Conversation, SupportState } from '../types'

export function useSupportState(): SupportState {
  return useSyncExternalStore(subscribe, getState, getState)
}

export function useConversation(id: string | null): Conversation | undefined {
  const state = useSupportState()
  if (!id) return undefined
  return state.conversations.find((item) => item.id === id)
}
