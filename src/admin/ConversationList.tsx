import { Bot, Pin } from 'lucide-react'
import { Ticks } from '../components/Ticks'
import { useNow } from '../hooks/useNow'
import { isQuietHotLead } from '../lib/crm'
import { attentionLabel, formatListTime, formatRelative, initials, stageLabel } from '../lib/format'
import { useVisitors } from '../mock/presence'
import { isSlaBreached, needsAttentionNow, waitingMs } from '../mock/store'
import type { Conversation, Message } from '../types'

type Filter = 'all' | 'attention' | 'bot' | 'human'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'attention', label: 'Urgent' },
  { id: 'bot', label: 'Bot' },
  { id: 'human', label: 'Team' },
]

interface Props {
  conversations: Conversation[]
  messages: Record<string, Message[]>
  counts: Record<Filter, number>
  activeId: string | null
  query: string
  filter: Filter
  onQuery: (value: string) => void
  onFilter: (value: Filter) => void
  onSelect: (id: string) => void
}

export function ConversationList({
  conversations,
  messages,
  counts,
  activeId,
  query,
  filter,
  onQuery,
  onFilter,
  onSelect,
}: Props) {
  const now = useNow()
  const visitors = useVisitors()

  return (
    <section className="flex h-full w-full flex-col border-r border-line bg-surface md:w-[320px]">
      <div className="space-y-3 px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between">
          <h1 className="font-display text-xl font-semibold">Chats</h1>
          <span className="text-xs font-medium text-text-muted tabular-nums">{counts.all} total</span>
        </div>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search name, message or tag"
          className="min-h-[44px] w-full rounded-full border border-line bg-surface-muted px-4 py-2 text-sm text-ink outline-none placeholder:text-text-muted focus:border-action"
          aria-label="Search conversations"
        />
        <div className="grid grid-cols-4 gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`inline-flex min-h-[44px] flex-col items-center justify-center rounded-xl text-[11px] font-semibold leading-tight ${
                filter === item.id ? 'bg-action text-white' : 'text-text-muted hover:bg-surface-muted'
              }`}
            >
              <span>{item.label}</span>
              <span className="tabular-nums opacity-85">{counts[item.id]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {conversations.length === 0 ? (
          <p className="p-4 text-sm text-text-muted">No chats match this filter.</p>
        ) : (
          conversations.map((conversation) => {
            const late = isSlaBreached(conversation, now)
            const attention = needsAttentionNow(conversation, now)
            const quietHot = isQuietHotLead(conversation, now)
            const unread = conversation.unreadAdmin > 0
            const online = visitors.some((item) => item.conversationId === conversation.id)
            const last = messages[conversation.id]?.filter((item) => !item.whisper).at(-1)
            const outgoing = last && (last.role === 'agent' || last.role === 'bot') && !last.streaming
            return (
              <button
                key={conversation.id}
                type="button"
                onClick={() => onSelect(conversation.id)}
                title={attention ? attentionLabel(late ? 'waiting_long' : conversation.attentionReason) : undefined}
                className={`flex min-h-[72px] w-full items-center gap-3 border-b border-line/60 px-4 py-3 text-left ${
                  activeId === conversation.id ? 'bg-action/12' : 'hover:bg-surface-muted'
                }`}
              >
                <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action/15 text-sm font-semibold text-action-dark">
                  {initials(conversation.visitorName)}
                  {online ? (
                    <span className="absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-surface bg-[#22a861]" aria-label="Online" />
                  ) : null}
                  {conversation.handler === 'bot' ? (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-[#052844] text-white"
                      aria-label="Bot is replying"
                    >
                      <Bot size={11} />
                    </span>
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-ink">{conversation.visitorName}</p>
                    <span className={`shrink-0 text-[11px] tabular-nums ${late ? 'font-semibold text-urgent' : 'text-text-muted'}`}>
                      {late
                        ? `Wait ${formatRelative(now - waitingMs(conversation, now))}`
                        : formatListTime(conversation.lastAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {outgoing && !conversation.customerTyping ? <Ticks status={last.status} /> : null}
                    <p
                      className={`min-w-0 flex-1 truncate text-[13px] ${
                        conversation.customerTyping
                          ? 'font-medium text-action-dark'
                          : unread
                            ? 'font-semibold text-ink'
                            : 'text-text-muted'
                      }`}
                    >
                      {conversation.customerTyping ? 'typing…' : conversation.lastMessage}
                    </p>
                    {conversation.pinned ? <Pin size={12} className="shrink-0 text-text-muted" aria-label="Pinned" /> : null}
                    {unread ? (
                      <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-action px-1.5 text-[11px] font-semibold text-white tabular-nums">
                        {conversation.unreadAdmin}
                      </span>
                    ) : attention ? (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-urgent" aria-label="Needs attention" />
                    ) : null}
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-text-muted">
                    <span>{stageLabel(conversation.leadStage)}</span>
                    {quietHot ? (
                      <span className="font-semibold text-warning">· Quiet hot lead</span>
                    ) : null}
                  </p>
                </div>
              </button>
            )
          })
        )}
      </div>
    </section>
  )
}
