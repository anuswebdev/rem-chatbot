import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  CalendarCheck,
  Columns3,
  LayoutDashboard,
  MessageCircle,
  Moon,
  Palette,
  Radio,
  Search,
  Settings,
  Sun,
} from 'lucide-react'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { REM_LOGO } from '../lib/brand'
import { followUpGroup } from '../lib/followUp'
import { initials } from '../lib/format'
import { updatePrefs, usePrefs, type AdminPrefs } from '../mock/prefs'
import { useVisitors } from '../mock/presence'
import { CommandPalette } from './CommandPalette'

const NAV = [
  { to: '/admin', label: 'Inbox', icon: MessageCircle },
  { to: '/admin/today', label: 'Today', icon: CalendarCheck },
  { to: '/admin/live', label: 'Live', icon: Radio },
  { to: '/admin/pipeline', label: 'Pipeline', icon: Columns3 },
  { to: '/admin/dashboard', label: 'Stats', icon: LayoutDashboard },
  { to: '/admin/customize', label: 'Widget', icon: Palette },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

const railButton = 'grid h-10 w-10 place-items-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white'

function notify(prefs: AdminPrefs, title: string, body: string) {
  if (prefs.sound) {
    try {
      const audio = new AudioContext()
      const oscillator = audio.createOscillator()
      const gain = audio.createGain()
      oscillator.frequency.value = 880
      gain.gain.value = 0.04
      oscillator.connect(gain)
      gain.connect(audio.destination)
      oscillator.onended = () => void audio.close()
      oscillator.start()
      oscillator.stop(audio.currentTime + 0.12)
    } catch {
      // Browsers can block audio until the page has been clicked.
    }
  }
  if (prefs.desktop && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body })
  }
}

export function AdminLayout() {
  const { conversations, agentName, config } = useSupportState()
  const prefs = usePrefs()
  const visitors = useVisitors()
  const [palette, setPalette] = useState(false)
  const unread = conversations.reduce((sum, item) => sum + item.unreadAdmin, 0)
  const previousUnread = useRef(unread)
  const now = useNow(5000)
  const due = conversations.filter((item) => followUpGroup(item, now) === 'overdue').length
  const previousDue = useRef(due)
  const badges: Record<string, number> = {
    '/admin': unread,
    '/admin/today': due,
    '/admin/live': visitors.length,
  }

  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) REM Admin` : 'REM Admin'
    const more = unread > previousUnread.current
    previousUnread.current = unread
    if (more) notify(prefs, 'New customer message', 'A website chat needs your attention.')
  }, [unread, prefs])

  useEffect(() => {
    const more = due > previousDue.current
    previousDue.current = due
    if (more) notify(prefs, 'Follow-up due', 'Open Today to see who to contact.')
  }, [due, prefs])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPalette((value) => !value)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className={`flex h-screen overflow-hidden bg-sand text-ink ${prefs.dark ? 'theme-dark' : ''}`}>
      <aside className="hidden w-[76px] shrink-0 flex-col items-center bg-[#052844] py-3 text-white md:flex">
        <img src={REM_LOGO} alt="REM" className="w-12 rounded-md bg-[#fff] px-1 py-1" />
        <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-1 overflow-auto">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                `relative flex w-16 flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-medium ${
                  isActive ? 'bg-white/15 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <item.icon size={20} />
              {item.label}
              {badges[item.to] ? (
                <span className="absolute right-2 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-teal px-1 text-[10px] font-bold">
                  {badges[item.to]}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={() => setPalette(true)} className={railButton} aria-label="Quick search" title="Quick search (Ctrl/⌘ K)">
          <Search size={18} />
        </button>
        <button
          type="button"
          onClick={() => updatePrefs({ dark: !prefs.dark })}
          className={railButton}
          aria-label="Toggle dark mode"
          title="Toggle dark mode"
        >
          {prefs.dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <NavLink
          to="/admin/settings"
          title={`${agentName} · ${config.availability}`}
          aria-label={`${agentName}, ${config.availability}`}
          className="relative mt-2 grid h-10 w-10 place-items-center rounded-full bg-teal text-sm font-semibold"
        >
          {initials(agentName)}
          <span
            className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#052844] ${
              config.availability === 'online' ? 'bg-[#22a861]' : 'bg-[#f5a524]'
            }`}
          />
        </NavLink>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-black/5 bg-white px-3 py-3 md:hidden">
          <img src={REM_LOGO} alt="REM Admin" className="h-8 w-auto" />
          <nav className="flex min-w-0 flex-1 gap-1 overflow-auto text-sm">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end className="shrink-0 rounded-lg px-2 py-1 hover:bg-black/5">
                {item.label}
              </NavLink>
            ))}
          </nav>
        </header>
        <Outlet />
      </div>
      {palette ? <CommandPalette onClose={() => setPalette(false)} /> : null}
    </div>
  )
}
