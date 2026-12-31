import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bell,
  CalendarCheck,
  Columns3,
  Hand,
  LayoutDashboard,
  MessageCircle,
  Moon,
  Palette,
  Radio,
  Search,
  Settings,
  Users,
  Sun,
  X,
} from 'lucide-react'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { REM_LOGO } from '../lib/brand'
import { followUpGroup } from '../lib/followUp'
import { initials } from '../lib/format'
import { updatePrefs, usePrefs } from '../mock/prefs'
import { useVisitors } from '../mock/presence'
import { takeOver } from '../mock/store'
import { CommandPalette } from './CommandPalette'
<<<<<<< HEAD
import { HumanRequestAlert } from './HumanRequestAlert'
import { notify } from './notify'
=======
import { EXPO } from './motion'
import { NotificationBell } from './NotificationBell'
>>>>>>> b7575df0991066f4ab5e2a7862f23641b1c777a1

const NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin', label: 'Inbox', icon: MessageCircle },
  { to: '/admin/today', label: 'Today', icon: CalendarCheck },
  { to: '/admin/leads', label: 'Leads', icon: Users },
  { to: '/admin/live', label: 'Live', icon: Radio },
  { to: '/admin/pipeline', label: 'Pipeline', icon: Columns3 },
  { to: '/admin/customize', label: 'Widget', icon: Palette },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

const railButton = 'grid h-11 w-11 place-items-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white'

<<<<<<< HEAD
=======
function notify(prefs: AdminPrefs, title: string, body: string, urgent = false) {
  if (prefs.sound) {
    try {
      const audio = new AudioContext()
      const playTone = (freq: number, startOffset: number, duration: number) => {
        const oscillator = audio.createOscillator()
        const gain = audio.createGain()
        oscillator.frequency.value = freq
        gain.gain.value = urgent ? 0.06 : 0.04
        oscillator.connect(gain)
        gain.connect(audio.destination)
        oscillator.start(audio.currentTime + startOffset)
        oscillator.stop(audio.currentTime + startOffset + duration)
        return oscillator
      }
      if (urgent) {
        playTone(784, 0, 0.12)
        const second = playTone(1046.5, 0.15, 0.18)
        second.onended = () => void audio.close()
      } else {
        const osc = playTone(880, 0, 0.12)
        osc.onended = () => void audio.close()
      }
    } catch {
      // Browsers can block audio until the page has been clicked.
    }
  }
  if (prefs.desktop && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body })
  }
}

>>>>>>> b7575df0991066f4ab5e2a7862f23641b1c777a1
export function AdminLayout() {
  const { conversations, agentName, config } = useSupportState()
  const prefs = usePrefs()
  const visitors = useVisitors()
  const navigate = useNavigate()
  const [palette, setPalette] = useState(false)
  const [liveAlertId, setLiveAlertId] = useState<string | null>(null)
  const unread = conversations.reduce((sum, item) => sum + item.unreadAdmin, 0)
  const previousUnread = useRef(unread)
  const now = useNow(5000)
  const due = conversations.filter((item) => followUpGroup(item, now) === 'overdue').length
  const previousDue = useRef(due)
  const humanRequested = conversations.filter(
    (item) => !item.resolved && item.handler === 'bot' && item.attentionReason === 'human_requested',
  )
  const seenHumanRef = useRef<Set<string> | null>(null)
  const badges: Record<string, number> = {
    '/admin': unread,
    '/admin/today': due,
    '/admin/live': visitors.length,
  }

  useEffect(() => {
    const count = humanRequested.length
    document.title =
      count > 0
        ? `(${count}) Human Request · REM Admin`
        : unread > 0
          ? `(${unread}) REM Admin`
          : 'REM Admin'
  }, [humanRequested.length, unread])

  useEffect(() => {
    const currentIds = new Set(humanRequested.map((item) => item.id))
    if (seenHumanRef.current === null) {
      seenHumanRef.current = currentIds
      return
    }
    const newlyRequested = humanRequested.find((item) => !seenHumanRef.current!.has(item.id))
    seenHumanRef.current = currentIds
    if (newlyRequested) {
      setLiveAlertId(newlyRequested.id)
      notify(
        prefs,
        `${newlyRequested.visitorName} requested a human`,
        newlyRequested.escalationQuery || newlyRequested.lastMessage,
        true,
      )
    }
  }, [humanRequested, prefs])

  useEffect(() => {
    const more = unread > previousUnread.current
    previousUnread.current = unread
    if (more && humanRequested.length === 0) {
      notify(prefs, 'New customer message', 'A website chat needs your attention.')
    }
  }, [unread, humanRequested.length, prefs])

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

  const liveAlert = liveAlertId
    ? conversations.find((item) => item.id === liveAlertId && item.handler === 'bot' && !item.resolved)
    : undefined

  return (
    <div className={`flex h-screen overflow-hidden bg-paper text-ink ${prefs.dark ? 'theme-dark' : ''}`}>
      <aside className="hidden w-[80px] shrink-0 flex-col items-center bg-[#052844] py-4 text-white md:flex">
        <img src={REM_LOGO} alt="REM" className="w-12 rounded-md bg-white px-1 py-1" />
        <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-1 overflow-auto">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                `relative flex min-h-[44px] w-16 flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive ? (
                    <motion.span
                      layoutId="admin-nav-active"
                      className="absolute inset-0 rounded-xl bg-white/15"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  ) : null}
                  <item.icon size={20} className="relative z-10" />
                  <span className="relative z-10">{item.label}</span>
                  {badges[item.to] ? (
                    <span className="absolute right-1.5 top-1 z-10 grid h-4 min-w-4 place-items-center rounded-full bg-action px-1 text-[10px] font-bold text-white tabular-nums">
                      {badges[item.to]}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mb-1">
          <NotificationBell variant="rail" />
        </div>
        <button
          type="button"
          onClick={() => setPalette(true)}
          className={railButton}
          aria-label="Quick search"
          title="Quick search (Ctrl/⌘ K)"
        >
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
          className="relative mt-2 grid h-11 w-11 place-items-center rounded-full bg-action text-sm font-semibold text-white"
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
        <header className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2 md:hidden">
          <img src={REM_LOGO} alt="REM Admin" className="h-8 w-auto rounded bg-white p-0.5" />
          <nav className="flex min-w-0 flex-1 gap-1 overflow-auto text-sm">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) =>
                  `inline-flex min-h-[44px] shrink-0 items-center rounded-lg px-3 font-medium ${
                    isActive ? 'bg-action text-white' : 'text-ink hover:bg-surface-muted'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <NotificationBell variant="header" />
          <button
            type="button"
            onClick={() => updatePrefs({ dark: !prefs.dark })}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink hover:bg-surface-muted"
            aria-label="Toggle dark mode"
          >
            {prefs.dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </header>
        <Outlet />
      </div>
<<<<<<< HEAD
      <HumanRequestAlert />
=======
      <AnimatePresence>
        {liveAlert ? (
          <motion.div
            key={liveAlert.id}
            role="alert"
            aria-live="assertive"
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: EXPO }}
            className="fixed right-4 top-4 z-50 w-[min(360px,calc(100vw-32px))] rounded-2xl border border-urgent/30 bg-surface p-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="rem-bell-ping grid h-9 w-9 shrink-0 place-items-center rounded-full bg-urgent text-white">
                <Bell size={17} className="rem-bell-shaking" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-urgent">Human requested</p>
                <p className="truncate text-sm font-semibold text-ink">{liveAlert.visitorName}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-text-muted">
                  {liveAlert.escalationQuery || liveAlert.lastMessage}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      takeOver(liveAlert.id)
                      setLiveAlertId(null)
                      navigate(`/admin?chat=${encodeURIComponent(liveAlert.id)}`)
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-urgent px-3.5 text-xs font-semibold text-white hover:bg-urgent-dark"
                  >
                    <Hand size={13} aria-hidden="true" />
                    Take over
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = liveAlert.id
                      setLiveAlertId(null)
                      navigate(`/admin?chat=${encodeURIComponent(target)}&details=1`)
                    }}
                    className="inline-flex min-h-[34px] items-center rounded-full border border-line px-3 text-xs font-semibold text-ink hover:bg-surface-muted"
                  >
                    Open chat
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveAlertId(null)}
                aria-label="Dismiss notification"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface-muted hover:text-ink"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
>>>>>>> b7575df0991066f4ab5e2a7862f23641b1c777a1
      {palette ? <CommandPalette onClose={() => setPalette(false)} /> : null}
    </div>
  )
}
