import type { PageContext } from '../types'

const START_KEY = 'rem-site-start'

const SECTION_LABELS: Record<string, string> = {
  homes: 'Homes',
  how: 'How it works',
  areas: 'Areas',
}

export function readPageContext(): PageContext {
  const started = Number(sessionStorage.getItem(START_KEY) || Date.now())
  if (!sessionStorage.getItem(START_KEY)) {
    sessionStorage.setItem(START_KEY, String(started))
  }

  const hash = window.location.hash.replace('#', '')
  const section = SECTION_LABELS[hash] || (hash ? hash : 'Home')

  return {
    url: window.location.href,
    path: `${window.location.pathname}${window.location.hash}`,
    title: document.title,
    section,
    timeOnSiteSec: Math.max(0, Math.floor((Date.now() - started) / 1000)),
    updatedAt: Date.now(),
  }
}

export function emptyPageContext(): PageContext {
  return {
    url: '',
    path: '',
    title: '',
    section: 'Unknown',
    timeOnSiteSec: 0,
    updatedAt: Date.now(),
  }
}
