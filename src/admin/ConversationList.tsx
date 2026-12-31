import { motion } from 'motion/react'
import { Bot, Pin, Search } from 'lucide-react'
import { Ticks } from '../components/Ticks'
import { useNow } from '../hooks/useNow'
import { isQuietHotLead } from '../lib/crm'
import { attentionLabel, formatListTime, formatRelative, initials, stageLabel } from '../lib/format'
import { useVisitors } from '../mock/presence'
import { isSlaBreached, needsAttentionNow, waitingMs } from '../mock/store'
import type { Conversation, Message } from '../types'
import { EXPO } from './motion'
import { Segmented } from './motionPrimitives'

type Filter = 'all' | 'attention' | 'bot' | 'human'

const FILTERS: ReadonlyArray<{ id: Filter; label: string }> = [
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
    <section className="flex h-full w-full flex-col">
      <div className="space-y-3 px-3.5 pb-3 pt-4">
        <div className="flex items-baseline justify-between px-0.5">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-ink">Chats</h1>
          <span className="text-xs font-medium text-text-muted tabular-nums">{counts.all} total</span>
        </div>

        <label className="relative block">
          <Search
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Search name, message or tag"
            className="min-h-[44px] w-full rounded-full border border-line/80 bg-surface/85 py-2 pl-9 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-text-muted focus:border-action"
            aria-label="Search conversations"
          />
        </label>

        <Segmented
          items={FILTERS}
          value={filter}
          onChange={onFilter}
          label="Filter conversations"
          compact
          fullWidth
          counts={counts}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3 pt-0.5">
        {conversations.length === 0 ? (
          <div className="mx-1 mt-2 rounded-2xl border border-dashed border-line px-4 py-8 text-center">
            <p className="text-sm font-medium text-ink">No chats match</p>
            <p className="mt-1 text-xs text-text-muted">Try clearing your search or switching tabs.</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {conversations.map((conversation, index) => {
              const late = isSlaBreached(conversation, now)
              const attention = needsAttentionNow(conversation, now)
              const quietHot = isQuietHotLead(conversation, now)
              const unread = conversation.unreadAdmin > 0
              const online = visitors.some((item) => item.conversationId === conversation.id)
              const last = messages[conversation.id]?.filter((item) => !item.whisper).at(-1)
              const outgoing = last && (last.role === 'agent' || last.role === 'bot') && !last.streaming
              const isSelected = activeId === conversation.id
              const urgentCard = attention && !isSelected

              return (
                <motion.button
                  key={conversation.id}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(index, 5) * 0.03, ease: EXPO }}
                  onClick={() => onSelect(conversation.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  title={attention ? attentionLabel(late ? 'waiting_long' : conversation.attentionReason) : undefined}
                  className={`relative flex min-h-[76px] w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
                    isSelected
                      ? 'text-ink'
                      : urgentCard
                        ? 'border border-urgent/25 bg-urgent/[0.045] hover:bg-urgent/[0.08]'
                        : 'border border-transparent bg-surface/55 hover:border-line/80 hover:bg-surface/90'
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="inbox-active-chat"
                      transition={{ duration: 0.24, ease: EXPO }}
                      className={`pointer-events-none absolute inset-0 rounded-2xl border shadow-sm ${
                        attention
                          ? 'border-urgent/35 bg-surface'
                          : 'border-action/30 bg-surface'
                      }`}
                    />
                  ) : null}

                  <div className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action/12 text-sm font-semibold text-action-dark">
                    {initials(conversation.visitorName)}
                    {online ? (
                      <span
                        className="absolute right-0 top-0 h-3 w-3 rounded-full border-2 border-surface bg-[#1f9d55]"
                        aria-label="Online"
                      />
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

                  <div className="relative z-10 min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-ink">{conversation.visitorName}</p>
                      <span
                        className={`shrink-0 text-[11px] tabular-nums ${
                          late ? 'font-semibold text-urgent' : 'text-text-muted'
                        }`}
                      >
                        {late
                          ? `Wait ${formatRelative(now - waitingMs(conversation, now))}`
                          : formatListTime(conversation.lastAt)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5">
                      {outgoing && !conversation.customerTyping ? <Ticks status={last.status} /> : null}
                      <p
                        className={`min-w-0 flex-1 truncate text-[12.5px] ${
                          conversation.customerTyping
                            ? 'font-medium text-action-dark'
                            : unread
                              ? 'font-semibold text-ink'
                              : 'text-text-muted'
                        }`}
                      >
                        {conversation.customerTyping ? 'typing…' : conversation.lastMessage}
                      </p>
                      {conversation.pinned ? (
                        <Pin size={12} className="shrink-0 text-text-muted" aria-label="Pinned" />
                      ) : null}
                      {unread ? (
                        <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-action px-1.5 text-[11px] font-semibold text-white tabular-nums">
                          {conversation.unreadAdmin}
                        </span>
                      ) : attention ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-urgent"
                          aria-label="Needs attention"
                        />
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px]">
                      <span className="rounded-md bg-surface-subtle/90 px-1.5 py-0.5 font-medium text-text-muted">
                        {stageLabel(conversation.leadStage)}
                      </span>
                      {quietHot ? (
                        <span className="truncate font-semibold text-warning">· Quiet hot</span>
                      ) : null}
                    </div>
                  </div>
                </motion.button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
