import { Bot, Pin } from 'lucide-react'
import { Ticks } from '../components/Ticks'
import { useNow } from '../hooks/useNow'
import { attentionLabel, formatListTime, formatRelative, initials } from '../lib/format'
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
    <section className="flex h-full w-full flex-col border-r border-black/5 bg-white md:w-[320px]">
      <div className="space-y-3 px-4 pb-2 pt-4">
        <h1 className="font-display text-xl font-semibold">Chats</h1>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search"
          className="w-full rounded-full bg-sand px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-teal/40"
          aria-label="Search conversations"
        />
        <div className="grid grid-cols-4 gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onFilter(item.id)}
              aria-pressed={filter === item.id}
              className={`rounded-full py-1 text-xs font-medium ${
                filter === item.id ? 'bg-teal text-white' : 'text-black/55 hover:bg-sand'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {conversations.length === 0 ? (
          <p className="p-4 text-sm text-black/50">No chats here.</p>
        ) : (
          conversations.map((conversation) => {
            const late = isSlaBreached(conversation, now)
            const attention = needsAttentionNow(conversation, now)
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
                className={`flex w-full items-center gap-3 px-4 py-3 text-left ${
                  activeId === conversation.id ? 'bg-teal/15' : 'hover:bg-sand'
                }`}
              >
                <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal/15 text-sm font-semibold text-teal-dark">
                  {initials(conversation.visitorName)}
                  {online ? (
                    <span className="absolute right-0 top-0 h-3 w-3 rounded-full bg-[#22a861]" aria-label="Online" />
                  ) : null}
                  {conversation.handler === 'bot' ? (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full bg-[#052844] text-white"
                      aria-label="Bot is replying"
                    >
                      <Bot size={10} />
                    </span>
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{conversation.visitorName}</p>
                    <span className={`shrink-0 text-[11px] ${late ? 'font-semibold text-coral' : 'text-black/40'}`}>
                      {late
                        ? `Waiting ${formatRelative(now - waitingMs(conversation, now))}`
                        : formatListTime(conversation.lastAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {outgoing && !conversation.customerTyping ? <Ticks status={last.status} /> : null}
                    <p
                      className={`min-w-0 flex-1 truncate text-[13px] ${
                        conversation.customerTyping
                          ? 'font-medium text-teal'
                          : unread
                            ? 'font-medium text-ink'
                            : 'text-black/50'
                      }`}
                    >
                      {conversation.customerTyping ? 'typing…' : conversation.lastMessage}
                    </p>
                    {conversation.pinned ? <Pin size={12} className="shrink-0 text-black/40" aria-label="Pinned" /> : null}
                    {unread ? (
                      <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-teal px-1 text-[11px] font-semibold text-white">
                        {conversation.unreadAdmin}
                      </span>
                    ) : attention ? (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-coral" aria-label="Needs attention" />
                    ) : null}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>
    </section>
  )
}
