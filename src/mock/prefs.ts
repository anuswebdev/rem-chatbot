import { useSyncExternalStore } from 'react'

export interface AdminPrefs {
  dark: boolean
  sound: boolean
  desktop: boolean
  enterToSend: boolean
}

const KEY = 'rem-admin-prefs'
const defaults: AdminPrefs = { dark: false, sound: true, desktop: false, enterToSend: true }
const listeners = new Set<() => void>()

function load(): AdminPrefs {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return defaults
  }
}

let prefs = load()

export function updatePrefs(patch: Partial<AdminPrefs>) {
  prefs = { ...prefs, ...patch }
  localStorage.setItem(KEY, JSON.stringify(prefs))
  listeners.forEach((listener) => listener())
}

export function usePrefs(): AdminPrefs {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => prefs,
  )
}
