import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { flagWaitingConversations, needsAttentionNow } from '../mock/store'
import { ChatPane, type ChatPaneHandle } from './ChatPane'
import { ConversationList } from './ConversationList'
import { LeadPanel } from './LeadPanel'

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
  const messages = active ? (state.messages[active.id] ?? []) : []
  const activity = active ? state.botActivity[active.id] : null

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className={`${mobilePane === 'chat' ? 'hidden md:flex' : 'flex'} h-[calc(100vh-61px)] md:h-screen`}>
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
      </div>

      <div className={`${mobilePane === 'list' ? 'hidden md:flex' : 'flex'} min-w-0 flex-1`}>
        {active ? (
          <ChatPane
            key={active.id}
            conversation={active}
            messages={messages}
            activity={activity}
            cannedReplies={state.cannedReplies}
            detailsOpen={showLead}
            composerRef={composerRef}
            onBack={() => setMobilePane('list')}
            onToggleLead={() => setShowLead((value) => !value)}
          />
        ) : (
          <div className="grid flex-1 place-items-center text-sm text-text-muted">Select a conversation</div>
        )}
      </div>

      {active && showLead ? (
        <div
          className="fixed inset-0 z-20 bg-black/50 xl:static xl:w-[340px] xl:shrink-0 xl:bg-transparent"
          onClick={() => setShowLead(false)}
        >
          <div
            className="ml-auto h-full w-[min(100%,340px)] bg-surface"
            onClick={(event) => event.stopPropagation()}
          >
            <LeadPanel
              key={active.id}
              conversation={active}
              messages={messages}
              teammates={state.teammates}
              agentName={state.agentName}
              onUseReply={(text) => composerRef.current?.setReply(text)}
              onClose={() => setShowLead(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
