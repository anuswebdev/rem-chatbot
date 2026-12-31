import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSupportState } from '../hooks/useSupport'
import { updatePrefs, usePrefs } from '../mock/prefs'
import { startSimulatedVisitor } from '../mock/simulator'

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { conversations } = useSupportState()
  const prefs = usePrefs()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)

  const pages = [
    ['Dashboard', '/admin/dashboard'],
    ['Inbox', '/admin'],
    ['Today', '/admin/today'],
    ['Leads', '/admin/leads'],
    ['Live visitors', '/admin/live'],
    ['Pipeline', '/admin/pipeline'],
    ['Widget customizer', '/admin/customize'],
    ['Settings', '/admin/settings'],
  ]
  const needle = query.trim().toLowerCase()
  const items = [
    ...pages.map(([label, path]) => ({ label, hint: 'Page', run: () => navigate(path) })),
    { label: prefs.dark ? 'Light mode' : 'Dark mode', hint: 'Action', run: () => updatePrefs({ dark: !prefs.dark }) },
    {
      label: 'Simulate a visitor',
      hint: 'Action',
      run: () => {
        void startSimulatedVisitor()
        navigate('/admin/live')
      },
    },
    ...conversations.map((item) => ({
      label: item.visitorName,
      hint: item.company || 'Chat',
      run: () => navigate(`/admin?chat=${item.id}`),
    })),
  ].filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(needle))

  function choose(position: number) {
    const item = items[position]
    if (!item) return
    item.run()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-24" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Quick search"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setIndex(0)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose()
            if (event.key === 'Enter') choose(index)
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              const step = event.key === 'ArrowDown' ? 1 : -1
              setIndex((value) => (value + step + items.length) % Math.max(1, items.length))
            }
          }}
          placeholder="Search chats, pages and actions"
          aria-label="Search chats, pages and actions"
          className="min-h-[48px] w-full border-b border-line bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:text-text-muted"
        />
        <ul className="max-h-80 overflow-auto p-2">
          {items.map((item, position) => (
            <li key={`${item.hint}-${item.label}-${position}`}>
              <button
                type="button"
                onClick={() => choose(position)}
                onMouseEnter={() => setIndex(position)}
                className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm ${
                  position === index ? 'bg-action/15 text-ink' : 'text-ink'
                }`}
              >
                <span className="font-medium">{item.label}</span>
                <span className="truncate text-xs text-text-muted">{item.hint}</span>
              </button>
            </li>
          ))}
          {items.length === 0 ? <li className="px-3 py-2 text-sm text-text-muted">No results.</li> : null}
        </ul>
      </div>
    </div>
  )
}
