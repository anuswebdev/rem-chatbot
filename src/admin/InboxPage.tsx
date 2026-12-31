import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSearchParams } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { computeNextBestAction } from '../lib/crm'
import { flagWaitingConversations, needsAttentionNow } from '../mock/store'
import { ChatPane, type ChatPaneHandle } from './ChatPane'
import { ConversationList } from './ConversationList'
import { LeadPanel } from './LeadPanel'
import { EXPO } from './motion'

export function InboxPage() {
  const state = useSupportState()
  const now = useNow()
  const [query, setQuery] = useState('')
  const [params, setParams] = useSearchParams()
  const initialFilter = params.get('filter')
  const [filter, setFilter] = useState<'all' | 'attention' | 'bot' | 'human'>(
    initialFilter === 'attention' || initialFilter === 'bot' || initialFilter === 'human'
      ? initialFilter
      : 'all',
  )
  const [firstId] = useState(state.conversations[0]?.id ?? null)
  const activeId = params.get('chat') ?? firstId
  // Open Lead Panel by default on wide desktop screens so Next Best Action & Brief are visible immediately.
  const [showLead, setShowLead] = useState(
    () => params.has('details') || (typeof window !== 'undefined' && window.innerWidth >= 1280),
  )
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>(params.has('chat') ? 'chat' : 'list')
  const composerRef = useRef<ChatPaneHandle | null>(null)

  useEffect(() => {
    flagWaitingConversations(now)
  }, [now])

  const counts = useMemo(() => {
    const all = state.conversations.length
    const attention = state.conversations.filter((c) => needsAttentionNow(c, now)).length
    const bot = state.conversations.filter((c) => c.handler === 'bot').length
    const human = state.conversations.filter((c) => c.handler === 'human').length
    return { all, attention, bot, human }
  }, [state.conversations, now])

  const conversations = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return state.conversations
      .filter((conversation) => {
        if (filter === 'attention' && !needsAttentionNow(conversation, now)) return false
        if (filter === 'bot' && conversation.handler !== 'bot') return false
        if (filter === 'human' && conversation.handler !== 'human') return false
        if (!needle) return true
        return [
          conversation.visitorName,
          conversation.company,
          conversation.lastMessage,
          conversation.visitorEmail,
          conversation.pageContext.section,
          conversation.tags.join(' '),
        ]
          .join(' ')
          .toLowerCase()
          .includes(needle)
      })
      .slice()
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
        const aNeed = needsAttentionNow(a, now)
        const bNeed = needsAttentionNow(b, now)
        if (aNeed !== bNeed) return aNeed ? -1 : 1
        return b.lastAt - a.lastAt
      })
  }, [state.conversations, query, filter, now])

  const active = state.conversations.find((item) => item.id === activeId) ?? conversations[0]
  const messages = useMemo(
    () => (active ? (state.messages[active.id] ?? []) : []),
    [active, state.messages],
  )
  const activity = active ? state.botActivity[active.id] : null
  const nextAction = useMemo(
    () => (active ? computeNextBestAction(active, messages, now) : null),
    [active, messages, now],
  )
  // Ensure only one "Take over" button shows at a time:
  // when Details is open and its hero card already offers takeover, suppress the duplicate bottom button.
  const detailsHasTakeover = Boolean(
    showLead && active?.handler === 'bot' && nextAction?.ctaLabel === 'Take over chat',
  )

  return (
    <div className="rem-dash relative flex min-h-0 flex-1 overflow-hidden bg-paper p-2.5 md:gap-3.5 md:p-3.5 xl:gap-4 xl:p-4">
      {/* Subtle static ambient tint matching the Stats dashboard atmosphere without decorative motion */}
      <div className="rem-mesh rem-mesh-calm pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, ease: EXPO }}
        className={`${
          mobilePane === 'chat' ? 'hidden md:flex' : 'flex'
        } rem-pane relative z-10 h-full w-full shrink-0 overflow-hidden md:w-[316px] xl:w-[332px]`}
      >
        <ConversationList
          conversations={conversations}
          messages={state.messages}
          counts={counts}
          activeId={active?.id ?? null}
          query={query}
          filter={filter}
          onQuery={setQuery}
          onFilter={setFilter}
          onSelect={(id) => {
            setParams({ chat: id }, { replace: true })
            setMobilePane('chat')
          }}
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.04, ease: EXPO }}
        className={`${
          mobilePane === 'list' ? 'hidden md:flex' : 'flex'
        } rem-pane relative z-10 h-full min-w-0 flex-1 overflow-hidden`}
      >
        {active ? (
          <ChatPane
            key={active.id}
            conversation={active}
            messages={messages}
            activity={activity}
            cannedReplies={state.cannedReplies}
            detailsOpen={showLead}
            detailsHasTakeover={detailsHasTakeover}
            composerRef={composerRef}
            onBack={() => setMobilePane('list')}
            onToggleLead={() => setShowLead((value) => !value)}
          />
        ) : (
          <div className="grid flex-1 place-items-center text-sm text-text-muted">Select a conversation</div>
        )}
      </motion.div>

      <AnimatePresence initial={false}>
        {active && showLead && nextAction ? (
          <motion.div
            key="details-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 flex justify-end bg-black/40 p-2.5 backdrop-blur-[2px] md:p-3.5 xl:static xl:z-10 xl:block xl:w-[348px] xl:shrink-0 xl:bg-transparent xl:p-0 xl:backdrop-blur-none"
            onClick={() => setShowLead(false)}
          >
            <motion.div
              key="details-panel"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.24, ease: EXPO }}
              className="rem-pane h-full w-[min(100%,348px)] overflow-hidden xl:w-full"
              onClick={(event) => event.stopPropagation()}
            >
              <LeadPanel
                key={active.id}
                conversation={active}
                messages={messages}
                nextAction={nextAction}
                teammates={state.teammates}
                agentName={state.agentName}
                onUseReply={(text) => composerRef.current?.setReply(text)}
                onClose={() => setShowLead(false)}
              />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
