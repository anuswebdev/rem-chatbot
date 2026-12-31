import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Bell, CheckCircle2, Hand } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { attentionLabel, formatRelative, initials } from '../lib/format'
import { needsAttentionNow, takeOver } from '../mock/store'
import { EXPO } from './motion'

interface Props {
  variant: 'rail' | 'header' | 'dashboard'
}

export function NotificationBell({ variant }: Props) {
  const { conversations } = useSupportState()
  const now = useNow(5000)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const notifications = useMemo(() => {
    return conversations
      .filter((item) => !item.resolved && needsAttentionNow(item, now))
      .slice()
      .sort((a, b) => {
        const aHuman = a.attentionReason === 'human_requested' && a.handler === 'bot' ? 1 : 0
        const bHuman = b.attentionReason === 'human_requested' && b.handler === 'bot' ? 1 : 0
        if (aHuman !== bHuman) return bHuman - aHuman
        return b.lastAt - a.lastAt
      })
  }, [conversations, now])

  const humanCount = notifications.filter(
    (item) => item.attentionReason === 'human_requested' && item.handler === 'bot',
  ).length
  const totalCount = notifications.length
  const ringing = totalCount > 0

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function handleOpenChat(id: string) {
    setOpen(false)
    navigate(`/admin?chat=${encodeURIComponent(id)}&details=1`)
  }

  function handleTakeOver(id: string) {
    takeOver(id)
    setOpen(false)
    navigate(`/admin?chat=${encodeURIComponent(id)}`)
  }

  const buttonClasses =
    variant === 'rail'
      ? `relative grid h-11 w-11 place-items-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-white ${
          ringing
            ? 'rem-bell-ping bg-[#98060b]/90 text-white hover:bg-[#b91c1c]'
            : 'text-white/80 hover:bg-white/10 hover:text-white'
        }`
      : variant === 'header'
        ? `relative grid h-11 w-11 shrink-0 place-items-center rounded-lg transition-colors ${
            ringing
              ? 'rem-bell-ping bg-urgent/12 text-urgent hover:bg-urgent/20'
              : 'text-ink hover:bg-surface-muted'
          }`
        : `relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold shadow-sm backdrop-blur transition-colors ${
            ringing
              ? 'rem-bell-ping border-urgent/35 bg-urgent/10 text-urgent hover:bg-urgent/15'
              : 'border-line bg-surface/80 text-ink hover:border-action hover:bg-surface'
          }`

  const panelClasses =
    variant === 'rail'
      ? 'fixed bottom-16 left-[88px] z-50 w-[min(360px,calc(100vw-104px))]'
      : 'fixed right-3 top-14 z-50 w-[min(360px,calc(100vw-24px))] md:absolute md:right-0 md:top-full md:mt-2'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={
          ringing
            ? `${totalCount} urgent chat notification${totalCount === 1 ? '' : 's'}${humanCount ? `, ${humanCount} requesting a human` : ''}`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        title={
          humanCount > 0
            ? `${humanCount} client${humanCount === 1 ? '' : 's'} requested a human`
            : ringing
              ? `${totalCount} chat${totalCount === 1 ? '' : 's'} need attention`
              : 'Notifications'
        }
        className={buttonClasses}
      >
        <Bell
          size={variant === 'dashboard' ? 16 : 19}
          className={ringing ? 'rem-bell-shaking' : ''}
          aria-hidden="true"
        />
        {variant === 'dashboard' ? (
          <span className="hidden sm:inline">{humanCount > 0 ? 'Requests' : 'Alerts'}</span>
        ) : null}
        {ringing ? (
          <span
            className={
              variant === 'dashboard'
                ? 'grid h-5 min-w-5 place-items-center rounded-full bg-urgent px-1.5 text-[10px] font-bold text-white tabular-nums'
                : 'absolute -right-0.5 -top-0.5 z-10 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#dc2626] px-1 text-[10px] font-bold text-white ring-2 ring-[#052844] tabular-nums'
            }
          >
            {totalCount}
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            key="notif-popover"
            role="dialog"
            aria-label="Urgent chat notifications"
            initial={{ opacity: 0, y: variant === 'rail' ? 8 : -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: variant === 'rail' ? 8 : -8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: EXPO }}
            className={`${panelClasses} overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-line bg-surface-muted/60 px-4 py-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-ink">Notifications</h3>
                <p className="text-[11px] text-text-muted">
                  {humanCount > 0
                    ? `${humanCount} waiting for a human takeover`
                    : ringing
                      ? `${totalCount} chat${totalCount === 1 ? '' : 's'} need attention`
                      : 'You are all caught up'}
                </p>
              </div>
              {ringing ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate('/admin?filter=attention')
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-action/12 px-2.5 py-1 text-[11px] font-semibold text-action-dark hover:bg-action/20"
                >
                  View all <ArrowRight size={12} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-8 text-center">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-success-soft text-success">
                  <CheckCircle2 size={20} aria-hidden="true" />
                </span>
                <p className="text-sm font-semibold text-ink">No pending requests</p>
                <p className="text-xs text-text-muted">
                  When a client asks for a human and the bot can&apos;t solve it, the bell will ring here.
                </p>
              </div>
            ) : (
              <ul className="max-h-[380px] divide-y divide-line/70 overflow-y-auto">
                {notifications.map((item) => {
                  const isHumanReq = item.attentionReason === 'human_requested' && item.handler === 'bot'
                  const preview = item.escalationQuery?.trim() || item.lastMessage
                  return (
                    <li
                      key={item.id}
                      className={`p-3.5 transition-colors hover:bg-surface-muted/50 ${
                        isHumanReq ? 'bg-urgent/[0.04]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenChat(item.id)}
                        className="flex w-full items-start gap-3 text-left"
                      >
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                            isHumanReq
                              ? 'bg-urgent/15 text-urgent'
                              : 'bg-action/12 text-action-dark'
                          }`}
                        >
                          {initials(item.visitorName)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-ink">{item.visitorName}</span>
                            <span className="shrink-0 text-[11px] text-text-muted tabular-nums">
                              {formatRelative(item.lastAt)}
                            </span>
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isHumanReq
                                  ? 'bg-urgent text-white'
                                  : 'bg-warning-soft text-warning'
                              }`}
                            >
                              {isHumanReq ? 'Human requested' : attentionLabel(item.attentionReason)}
                            </span>
                            {item.escalationQuery ? (
                              <span className="text-[10px] font-medium text-text-muted">Query saved</span>
                            ) : null}
                          </span>
                          <span className="mt-1.5 line-clamp-2 block text-xs leading-relaxed text-text-muted">
                            {preview}
                          </span>
                        </span>
                      </button>

                      <div className="mt-2.5 flex items-center gap-2 pl-12">
                        {item.handler === 'bot' ? (
                          <button
                            type="button"
                            onClick={() => handleTakeOver(item.id)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-urgent px-3.5 text-xs font-semibold text-white transition-colors hover:bg-urgent-dark"
                          >
                            <Hand size={13} aria-hidden="true" />
                            Take over
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => handleOpenChat(item.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-action hover:bg-surface-muted"
                        >
                          Open chat
                          <ArrowRight size={12} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
