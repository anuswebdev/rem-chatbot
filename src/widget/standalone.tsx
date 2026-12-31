import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { WidgetHost } from './WidgetHost'

function readConfig() {
  const current = document.currentScript as HTMLScriptElement | null
  return {
    company: current?.dataset.company ?? 'rem',
  }
}

function mount() {
  if (document.getElementById('rem-chat-widget-host')) return
  const host = document.createElement('div')
  host.id = 'rem-chat-widget-host'
  document.body.appendChild(host)
  createRoot(host).render(
    <StrictMode>
      <WidgetHost />
    </StrictMode>,
  )
}

readConfig()

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount)
} else {
  mount()
}
