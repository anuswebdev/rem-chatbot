import { Eye, Hand, MessageCircle, Play, Send } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { formatDuration, initials, messagePreview } from '../lib/format'
import { sendInvite, useVisitors, type Presence } from '../mock/presence'
import { startSimulatedVisitor } from '../mock/simulator'
import { inviteVisitor, takeOver } from '../mock/store'
import { PageShell, primaryButton, StatTile, TileRow } from './ui'

export function LivePage() {
  const { conversations, messages, agentName } = useSupportState()
  const visitors = useVisitors()
  const now = useNow()
  const live = conversations
    .filter(
      (item) =>
        !item.resolved &&
        (now - item.lastAt < 3_600_000 || visitors.some((visitor) => visitor.conversationId === item.id)),
    )
    .sort((a, b) => b.lastAt - a.lastAt)
  const typing = visitors.filter((item) => item.draft).length

  function sayHi(visitor: Presence) {
    const text = `Hi! This is ${agentName} from REM. Looking for a property? I can help you find one.`
    if (visitor.simulated && visitor.conversationId) inviteVisitor(visitor.conversationId, text)
    else sendInvite(visitor.id, text)
  }

  return (
    <PageShell
      title="Live"
      subtitle="Who is on the website and what they are saying, right now."
      actions={
        <button type="button" onClick={() => void startSimulatedVisitor()} className={primaryButton}>
          <Play size={14} aria-hidden="true" /> Simulate a visitor
        </button>
      }
    >
      <TileRow label="Live summary">
        <StatTile tone="mint" label="On the website" value={visitors.length} />
        <StatTile tone="sky" label="Active chats" value={live.length} />
        <StatTile tone="lemon" label="Typing now" value={typing} />
        <StatTile tone="coral" label="Handled by bot" value={live.filter((item) => item.handler === 'bot').length} />
      </TileRow>

      <h2 className="font-semibold text-ink">Visitors on your website</h2>
      {visitors.length === 0 ? (
        <p className="rem-pane p-5 text-sm text-text-muted">
          Nobody is on the website right now.{' '}
          <Link to="/" target="_blank" className="font-semibold text-action-dark underline">
            Open the website
          </Link>{' '}
          or simulate a visitor.
        </p>
      ) : (
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          {visitors.map((visitor) => (
            <article key={visitor.id} className="rem-pane p-4">
              <div className="flex items-center gap-3">
                <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-action/15 text-sm font-semibold text-action-dark">
                  {initials(visitor.name)}
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-[#22a861]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{visitor.name}</p>
                  <p className="truncate text-xs text-text-muted tabular-nums">
                    Viewing {visitor.section} · {formatDuration(Math.max(0, Math.floor((now - visitor.since) / 1000)))} ·
                    chat {visitor.widgetOpen ? 'open' : 'closed'}
                    {visitor.simulated ? ' · simulated' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => sayHi(visitor)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-line px-4 text-xs font-semibold text-ink hover:bg-surface-muted"
                >
                  <Send size={13} /> Say hi
                </button>
                {visitor.conversationId ? (
                  <Link
                    to={`/admin?chat=${visitor.conversationId}`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink hover:bg-surface-muted"
                    aria-label={`Open chat with ${visitor.name}`}
                  >
                    <MessageCircle size={18} />
                  </Link>
                ) : null}
              </div>
              {visitor.draft ? (
                <p className="mt-3 flex gap-2 rounded-xl bg-surface-muted px-3 py-2 text-sm text-ink" aria-live="polite">
                  <Eye size={16} className="mt-0.5 shrink-0 text-action-dark" />
                  <span className="min-w-0 break-words">
                    <span className="font-semibold">Typing:</span> {visitor.draft}
                  </span>
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <h2 className="font-semibold text-ink">Live conversations</h2>
      {live.length === 0 ? <p className="mt-2 text-sm text-text-muted">No active chats in the last hour.</p> : null}
      <div className="mt-2 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {live.map((conversation) => (
          <article key={conversation.id} className="rem-pane flex flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-ink">{conversation.visitorName}</p>
              <span className="shrink-0 rounded-full bg-action/10 px-2.5 py-0.5 text-[11px] font-semibold text-action-dark">
                {conversation.handler === 'bot' ? 'Bot' : (conversation.agentName ?? 'Team')}
              </span>
            </div>
            <div className="wa-wall mt-3 flex min-h-32 flex-1 flex-col justify-end gap-1 rounded-xl p-2">
              {(messages[conversation.id] ?? [])
                .filter((item) => !item.whisper && item.role !== 'system' && messagePreview(item))
                .slice(-3)
                .map((item) => (
                  <p
                    key={item.id}
                    className={`line-clamp-2 max-w-[85%] rounded-lg px-2.5 py-1.5 text-xs ${
                      item.role === 'customer' ? 'wa-in self-start' : 'wa-out self-end'
                    }`}
                  >
                    {messagePreview(item)}
                  </p>
                ))}
              {conversation.customerTyping ? (
                <p className="text-xs font-semibold text-action-dark">typing…</p>
              ) : null}
            </div>
            <div className="mt-3 flex gap-2">
              <Link
                to={`/admin?chat=${conversation.id}`}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-line text-center text-xs font-semibold text-ink hover:bg-surface-muted"
              >
                Open chat
              </Link>
              {conversation.handler === 'bot' ? (
                <button
                  type="button"
                  onClick={() => takeOver(conversation.id)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-urgent text-xs font-semibold text-white hover:bg-urgent-dark"
                >
                  <Hand size={14} /> Take over
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </PageShell>
  )
}
