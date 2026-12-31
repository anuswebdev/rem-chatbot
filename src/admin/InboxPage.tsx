import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { flagWaitingConversations, needsAttentionNow } from '../mock/store'
import { ChatPane } from './ChatPane'
import { ConversationList } from './ConversationList'
import { LeadPanel } from './LeadPanel'

export function InboxPage() {
  const state = useSupportState()
  const now = useNow()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'attention' | 'bot' | 'human'>('all')
  const [params, setParams] = useSearchParams()
  const [firstId] = useState(state.conversations[0]?.id ?? null)
  const activeId = params.get('chat') ?? firstId
  const [showLead, setShowLead] = useState(params.has('details'))
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>(params.has('chat') ? 'chat' : 'list')

  useEffect(() => {
    flagWaitingConversations(now)
  }, [now])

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
      <div className={`${mobilePane === 'chat' ? 'hidden md:flex' : 'flex'} h-[calc(100vh-57px)] md:h-screen`}>
        <ConversationList
          conversations={conversations}
          messages={state.messages}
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
            onBack={() => setMobilePane('list')}
            onToggleLead={() => setShowLead((value) => !value)}
          />
        ) : (
          <div className="grid flex-1 place-items-center text-sm text-black/50">Select a conversation</div>
        )}
      </div>

      {active && showLead ? (
        <div
          className="fixed inset-0 z-20 bg-[#000]/40 xl:static xl:w-[300px] xl:shrink-0 xl:bg-transparent"
          onClick={() => setShowLead(false)}
        >
          <div
            className="ml-auto h-full w-[min(100%,320px)] bg-white"
            onClick={(event) => event.stopPropagation()}
          >
            <LeadPanel
              key={active.id}
              conversation={active}
              teammates={state.teammates}
              onClose={() => setShowLead(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
