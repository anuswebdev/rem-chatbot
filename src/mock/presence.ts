import { useSyncExternalStore } from 'react'
import { uid } from '../lib/format'

export interface Presence {
  id: string
  conversationId: string | null
  name: string
  section: string
  since: number
  seenAt: number
  widgetOpen: boolean
  draft: string
  simulated?: boolean
}

const KEY = 'rem-presence'
const INVITE_KEY = 'rem-invite'
// Hidden tabs can have their timers throttled to once a minute.
const TTL = 75_000

export const TAB_ID = uid('tab')

const listeners = new Set<() => void>()
let snapshot: Presence[] = []
let snapshotKey = '[]'
let timer: number | null = null

function readAll(): Record<string, Presence> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Presence>
  } catch {
    return {}
  }
}

function fresh(all: Record<string, Presence>): Presence[] {
  return Object.values(all)
    .filter((item) => Date.now() - item.seenAt < TTL)
    .sort((a, b) => b.since - a.since)
}

function refresh() {
  const next = fresh(readAll())
  const key = JSON.stringify(next)
  if (key === snapshotKey) return
  snapshotKey = key
  snapshot = next
  listeners.forEach((listener) => listener())
}

function write(all: Record<string, Presence>) {
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(fresh(all).map((item) => [item.id, item]))))
  refresh()
}

export function publishPresence(entry: Presence) {
  write({ ...readAll(), [entry.id]: entry })
}

export function removePresence(id: string) {
  const all = readAll()
  delete all[id]
  write(all)
}

function onStorage(event: StorageEvent) {
  if (event.key === KEY || event.key === null) refresh()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (timer === null) {
    window.addEventListener('storage', onStorage)
    timer = window.setInterval(refresh, 2000)
    refresh()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer)
      window.removeEventListener('storage', onStorage)
      timer = null
    }
  }
}

export function useVisitors(): Presence[] {
  return useSyncExternalStore(subscribe, () => snapshot)
}

export function sendInvite(tabId: string, text: string) {
  localStorage.setItem(INVITE_KEY, JSON.stringify({ tabId, text, ts: Date.now() }))
}

export function onInvite(tabId: string, handler: (text: string) => void) {
  const listener = (event: StorageEvent) => {
    if (event.key !== INVITE_KEY || !event.newValue) return
    const invite = JSON.parse(event.newValue) as { tabId: string; text: string }
    if (invite.tabId === tabId) handler(invite.text)
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}
