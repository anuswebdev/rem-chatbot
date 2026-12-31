import { useEffect, useRef } from 'react'
import { BellRing, Hand } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useSupportState } from '../hooks/useSupport'
import { usePrefs } from '../mock/prefs'
import { takeOver } from '../mock/store'
import { beep, desktopNotice } from './notify'

/** Stays on every admin page until a team member takes over the chat. */
export function HumanRequestAlert() {
  const { conversations } = useSupportState()
  const prefs = usePrefs()
  const navigate = useNavigate()
  const waiting = conversations.filter(
    (item) => item.handler === 'bot' && item.attentionReason === 'human_requested' && !item.resolved,
  )
  const announced = useRef(new Set<string>())
  const ids = waiting.map((item) => item.id).join()

  useEffect(() => {
    const current = new Set(ids ? ids.split(',') : [])
    for (const item of waiting) {
      if (!announced.current.has(item.id)) {
        desktopNotice(prefs, `${item.visitorName} wants to talk to a person`, item.escalationQuery || item.lastMessage)
      }
    }
    announced.current = current
    // Only a change in who is waiting should announce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  const ringing = waiting.length > 0 && prefs.sound
  useEffect(() => {
    if (!ringing) return
    const ring = () => {
      beep(988)
      window.setTimeout(() => beep(988), 180)
    }
    ring()
    const timer = window.setInterval(ring, 4000)
    return () => window.clearInterval(timer)
  }, [ringing])

  if (!waiting.length) return null

  return (
    <div role="alert" className="fixed bottom-24 right-4 z-40 flex max-h-[60vh] w-[min(330px,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto p-2">
      {waiting.map((item) => (
        <div key={item.id} className="rem-shake shrink-0 rounded-2xl border-2 border-urgent bg-surface p-4">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-urgent">
            <BellRing size={16} aria-hidden="true" /> Human requested
          </p>
          <Link to={`/admin?chat=${item.id}`} className="mt-1.5 block truncate font-display text-lg font-semibold text-ink hover:underline">
            {item.visitorName}
          </Link>
          <p className="line-clamp-2 text-sm text-text-muted">{item.escalationQuery || item.lastMessage}</p>
          <button
            type="button"
            onClick={() => {
              takeOver(item.id)
              navigate(`/admin?chat=${item.id}`)
            }}
            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-urgent text-sm font-semibold text-white hover:opacity-90"
          >
            <Hand size={16} aria-hidden="true" /> Take over chat
          </button>
          <Link
            to={`/admin?chat=${item.id}&details=1`}
            className="mt-2 flex min-h-[36px] items-center justify-center rounded-full border border-line text-xs font-semibold text-ink hover:bg-surface-muted"
          >
            Open chat
          </Link>
        </div>
      ))}
    </div>
  )
}
