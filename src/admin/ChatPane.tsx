import { Fragment, useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Hand,
  House,
  Lock,
  Mic,
  PanelRight,
  PanelRightClose,
  Paperclip,
  Pin,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { useNow } from '../hooks/useNow'
import { useRecorder } from '../hooks/useRecorder'
import { CHAT_EMOJIS } from '../lib/emojis'
import { formatBytes, saveAttachment, validateFile } from '../lib/files'
import { formatDay, formatTime, formatWait, initials, isSameDay, stageLabel } from '../lib/format'
import { formatPrice, rankProperties } from '../lib/properties'
import { usePrefs } from '../mock/prefs'
import { useVisitors } from '../mock/presence'
import {
  addReaction,
  handBack,
  markAdminRead,
  resolveChat,
  sendAgentMessage,
  setAgentTyping,
  takeOver,
  togglePin,
  waitingMs,
} from '../mock/store'
import type {
  AttachmentMeta,
  BotActivity,
  CannedReply,
  Conversation,
  Message,
  MessageReply,
} from '../types'
import { MessageBubble } from './MessageBubble'
import { CALM, EXPO } from './motion'

export interface ChatPaneHandle {
  setReply: (text: string) => void
}

interface Props {
  conversation: Conversation
  messages: Message[]
  activity: BotActivity | null | undefined
  cannedReplies: CannedReply[]
  detailsOpen: boolean
  detailsHasTakeover: boolean
  composerRef?: RefObject<ChatPaneHandle | null>
  onBack: () => void
  onToggleLead: () => void
}

const headerIconBtn =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-action'
const composerIconBtn =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-action'

export function ChatPane({
  conversation,
  messages,
  activity,
  cannedReplies,
  detailsOpen,
  detailsHasTakeover,
  composerRef,
  onBack,
  onToggleLead,
}: Props) {
  const now = useNow()
  // Track messages present on initial open so only newly arriving messages animate in.
  const [initialIds] = useState(() => new Set(messages.map((m) => m.id)))
  const [draft, setDraft] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [replyTo, setReplyTo] = useState<MessageReply | null>(null)
  const [whisper, setWhisper] = useState(false)
  const [popover, setPopover] = useState<'replies' | 'emoji' | 'property' | null>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [away, setAway] = useState(false)
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null)
  const prefs = usePrefs()
  const visitor = useVisitors().find((item) => item.conversationId === conversation.id)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const fileInput = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const typingTimer = useRef<number | null>(null)
  const locked = conversation.handler === 'bot'
  const elapsed = activity ? Math.max(0, Math.floor((now - activity.startedAt) / 1000)) : 0
  const currentStep = activity?.steps.find((step) => step.status === 'active')
  const wait = waitingMs(conversation, now)
  const visibleMessages = query.trim()
    ? messages.filter((message) => message.text.toLowerCase().includes(query.trim().toLowerCase()))
    : messages

  useEffect(() => {
    markAdminRead(conversation.id)
  }, [conversation.id, conversation.unreadAdmin, messages.length])

  useImperativeHandle(composerRef, () => ({
    setReply(text: string) {
      setDraft(text)
      textareaRef.current?.focus()
    },
  }))

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(128, el.scrollHeight)}px`
  }, [draft])

  // Keep bottom scroll anchored only when user hasn't scrolled up to read history.
  useEffect(() => {
    if (!stickToBottom.current) return
    const el = scroller.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: 'auto' })
  }, [messages.length, activity, conversation.customerTyping])

  const recorder = useRecorder((file) => {
    void saveAttachment(file).then((meta) => {
      sendAgentMessage(conversation.id, '', { attachments: [meta], whisper })
      setWhisper(false)
    })
  })

  const matches =
    popover === 'property'
      ? rankProperties(
          messages
            .filter((message) => message.role === 'customer')
            .map((message) => message.text)
            .join(' '),
        ).slice(0, 3)
      : []

  const status = conversation.customerTyping
    ? 'typing…'
    : visitor
      ? `online · on ${visitor.section}`
      : `last seen ${formatDay(conversation.lastAt).toLowerCase()} ${formatTime(conversation.lastAt)}`

  function addFiles(files: FileList | File[]) {
    const next: File[] = []
    for (const file of Array.from(files)) {
      if (validateFile(file)) {
        setFileError('Files must be 2 MB or smaller.')
        continue
      }
      next.push(file)
    }
    if (next.length) {
      setFileError('')
      setPendingFiles((current) => {
        const merged = [...current]
        for (const file of next) {
          if (!merged.some((item) => item.name === file.name && item.size === file.size)) {
            merged.push(file)
          }
        }
        return merged.slice(0, 4)
      })
    }
  }

  async function send() {
    if (locked || (!draft.trim() && pendingFiles.length === 0)) return
    const attachments: AttachmentMeta[] = []
    for (const file of pendingFiles) attachments.push(await saveAttachment(file))
    stickToBottom.current = true
    sendAgentMessage(conversation.id, draft, {
      attachments,
      replyTo: replyTo ?? undefined,
      whisper,
    })
    setDraft('')
    setPendingFiles([])
    setReplyTo(null)
    setWhisper(false)
    setPopover(null)
    setAgentTyping(conversation.id, false)
  }

  function onDraft(value: string) {
    setDraft(value)
    if (locked || whisper) return
    setAgentTyping(conversation.id, value.trim().length > 0)
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => setAgentTyping(conversation.id, false), 1200)
  }

  function pickReply(text: string) {
    onDraft(text)
    setPopover(null)
  }

  return (
    <section
      className="flex min-w-0 flex-1 flex-col"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        if (!locked && event.dataTransfer.files.length) addFiles(event.dataTransfer.files)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setPopover(null)
          setActiveActionMsgId(null)
        }
      }}
    >
      {/* Compact header with icon buttons & tooltips */}
      <header className="flex items-center gap-1.5 border-b border-line/80 bg-surface/85 px-3 py-2 backdrop-blur-sm md:gap-2 md:px-4">
        <button
          type="button"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink hover:bg-surface-muted md:hidden"
          onClick={onBack}
          aria-label="Back to chats"
          title="Back to chats"
        >
          <ArrowLeft size={18} />
        </button>

        <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-action/12 text-sm font-semibold text-action-dark">
          {initials(conversation.visitorName)}
          {visitor ? (
            <span
              className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-[#1f9d55]"
              aria-label="Online"
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1 pr-1">
          <h2 className="truncate font-display text-[15px] font-semibold leading-tight text-ink">
            {conversation.visitorName}
          </h2>
          <p className="truncate text-xs text-text-muted tabular-nums">
            {wait > 0 ? <span className="font-semibold text-urgent">Waiting {formatWait(wait)} · </span> : null}
            <span className={conversation.customerTyping || visitor ? 'font-medium text-action-dark' : ''}>
              {status}
            </span>
            {' · '}
            {stageLabel(conversation.leadStage)}
            {conversation.assignedTo ? ` · ${conversation.assignedTo}` : ''}
          </p>
        </div>

        {!locked ? (
          <button
            type="button"
            onClick={() => handBack(conversation.id)}
            title="Hand chat back to REM Assist bot"
            aria-label="Hand to bot"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-action-dark transition-colors hover:bg-action/10 focus-visible:outline-2 focus-visible:outline-action"
          >
            <Bot size={16} />
            <span className="hidden lg:inline">Hand to bot</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => togglePin(conversation.id)}
          className={
            conversation.pinned
              ? `${headerIconBtn} bg-action/12 text-action-dark hover:bg-action/18`
              : headerIconBtn
          }
          aria-label={conversation.pinned ? 'Unpin chat' : 'Pin chat'}
          aria-pressed={Boolean(conversation.pinned)}
          title={conversation.pinned ? 'Unpin chat' : 'Pin chat'}
        >
          <Pin size={16} />
        </button>

        <button
          type="button"
          onClick={() => {
            setSearching((value) => !value)
            setQuery('')
          }}
          className={
            searching ? `${headerIconBtn} bg-action/12 text-action-dark hover:bg-action/18` : headerIconBtn
          }
          aria-label="Search in this chat"
          aria-pressed={searching}
          title="Search messages"
        >
          <Search size={16} />
        </button>

        {conversation.resolved ? (
          <span
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full bg-success-soft px-3 text-xs font-semibold text-success"
            title="Conversation resolved"
          >
            <CheckCircle2 size={15} />
            <span className="hidden sm:inline">Resolved</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => resolveChat(conversation.id)}
            className={headerIconBtn}
            aria-label="Resolve chat"
            title="Mark as resolved"
          >
            <CheckCircle2 size={17} />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLead}
          aria-pressed={detailsOpen}
          aria-label={detailsOpen ? 'Hide lead details' : 'Show lead details'}
          title={detailsOpen ? 'Hide details' : 'Show details'}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-action ${
            detailsOpen
              ? 'bg-action text-white hover:bg-action-dark'
              : 'border border-line bg-surface text-ink hover:bg-surface-muted'
          }`}
        >
          {detailsOpen ? <PanelRightClose size={17} /> : <PanelRight size={17} />}
        </button>
      </header>

      <AnimatePresence initial={false}>
        {searching ? (
          <motion.div
            key="chat-search-bar"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: CALM }}
            className="flex items-center gap-2 border-b border-line/80 bg-surface/90 px-4 py-2"
          >
            <Search size={15} className="shrink-0 text-text-muted" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search in this chat"
              aria-label="Search messages"
              className="min-h-[36px] flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-text-muted"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="grid h-8 w-8 place-items-center rounded-full text-text-muted hover:bg-surface-muted"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Message stream */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          className="wa-wall h-full overflow-y-auto px-4 py-5 md:px-6"
          onClick={() => {
            if (activeActionMsgId) setActiveActionMsgId(null)
          }}
          onScroll={(event) => {
            const box = event.currentTarget
            const distFromBottom = box.scrollHeight - box.scrollTop - box.clientHeight
            stickToBottom.current = distFromBottom < 100
            setAway(distFromBottom > 160)
          }}
        >
          <div className="mx-auto max-w-3xl pb-2">
            {visibleMessages.map((message, index) => {
              const previous = visibleMessages[index - 1]
              const next = visibleMessages[index + 1]
              const newDay = !previous || !isSameDay(previous.createdAt, message.createdAt)
              const nextNewDay = !next || !isSameDay(message.createdAt, next.createdAt)
              const first =
                newDay ||
                previous.role !== message.role ||
                Boolean(previous.whisper) !== Boolean(message.whisper)
              const lastInGroup =
                nextNewDay ||
                next.role !== message.role ||
                Boolean(next.whisper) !== Boolean(message.whisper)

              return (
                <Fragment key={message.id}>
                  {newDay ? (
                    <p className="mx-auto my-4 w-fit rounded-full border border-line/70 bg-surface/85 px-3 py-1 text-[11px] font-semibold text-text-muted shadow-sm backdrop-blur-sm">
                      {formatDay(message.createdAt)}
                    </p>
                  ) : null}
                  <MessageBubble
                    message={message}
                    first={first}
                    lastInGroup={lastInGroup}
                    animateIn={!initialIds.has(message.id)}
                    actionsOpen={activeActionMsgId === message.id}
                    visit={conversation.visit}
                    onToggleActions={() =>
                      setActiveActionMsgId((curr) => (curr === message.id ? null : message.id))
                    }
                    onReply={() => {
                      setActiveActionMsgId(null)
                      setReplyTo({
                        id: message.id,
                        role: message.role,
                        text: message.text || message.attachments?.[0]?.name || 'Attachment',
                      })
                    }}
                    onReact={(emoji) => {
                      setActiveActionMsgId(null)
                      addReaction(conversation.id, message.id, emoji, 'agent')
                    }}
                  />
                </Fragment>
              )
            })}

            <AnimatePresence mode="wait" initial={false}>
              {activity ? (() => {
                const total = activity.steps.length
                const doneCount = activity.steps.filter((s) => s.status === 'done').length
                const allDone = total > 0 && doneCount === total
                const label = allDone
                  ? activity.steps[total - 1]?.label ?? 'Finishing reply'
                  : currentStep?.label ?? 'Writing a reply'
                const stepNum = Math.min(total, doneCount + (allDone ? 0 : 1))
                const progress = total === 0 ? 0 : allDone ? 1 : (doneCount + 0.35) / total
                return (
                  <motion.div
                    key={activity.conversationId + activity.startedAt}
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.22, ease: EXPO }}
                    className="wa-bot ml-auto mt-3.5 w-fit max-w-xs overflow-hidden rounded-2xl shadow-sm"
                    aria-live="polite"
                  >
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                          allDone ? 'bg-action text-white' : 'bg-action/15 text-action-dark'
                        }`}
                      >
                        {allDone ? <Check size={13} strokeWidth={2.5} /> : <Sparkles size={13} />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold text-text-muted tabular-nums">
                          REM Assist · {stepNum}/{total}
                        </p>
                        <div className="relative h-5 overflow-hidden text-xs font-semibold">
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span
                              key={allDone ? 'done' : currentStep?.id ?? 'idle'}
                              initial={{ opacity: 0, y: 7 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -7 }}
                              transition={{ duration: 0.2, ease: CALM }}
                              className={allDone ? 'text-ink' : 'rem-shimmer'}
                            >
                              {label}
                            </motion.span>
                          </AnimatePresence>
                        </div>
                      </div>
                      <span className="ml-2 text-[11px] font-semibold text-action-dark tabular-nums">
                        {elapsed}s
                      </span>
                    </div>
                    <div className="h-0.5 bg-surface-subtle">
                      <motion.div
                        className="h-full w-full origin-left bg-action"
                        initial={{ scaleX: 0.08 }}
                        animate={{ scaleX: progress }}
                        transition={{ duration: 0.28, ease: CALM }}
                      />
                    </div>
                  </motion.div>
                )
              })() : conversation.customerTyping ? (
                <motion.div
                  key="customer-typing"
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: CALM }}
                  className="wa-in mt-3.5 flex w-fit gap-1.5 rounded-2xl rounded-tl-md px-3.5 py-3 text-text-muted shadow-sm"
                  aria-label="Customer is typing"
                >
                  <span className="wa-dot" />
                  <span className="wa-dot" />
                  <span className="wa-dot" />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence>
          {away ? (
            <motion.button
              key="admin-jump"
              type="button"
              initial={{ opacity: 0, scale: 0.88, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.88, y: 6 }}
              transition={{ duration: 0.18, ease: EXPO }}
              onClick={() => {
                stickToBottom.current = true
                scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
              }}
              className="absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-ink shadow-md hover:border-action focus-visible:outline-2 focus-visible:outline-action"
              aria-label="Scroll to latest message"
              title="Jump to latest"
            >
              <ChevronDown size={18} />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      {visitor?.draft ? (
        <p className="border-t border-line/80 bg-surface/90 px-4 py-2 text-xs text-text-muted" aria-live="polite">
          <span className="font-semibold text-action-dark">Live preview, not sent yet:</span> {visitor.draft}
        </p>
      ) : null}

      {/* Morphing bottom bar: Bot bar ⇄ Composer */}
      <div className="relative border-t border-line/80 bg-surface/90 p-3 backdrop-blur-sm">
        <AnimatePresence mode="wait" initial={false}>
          {locked ? (
            <motion.div
              key="bot-bar"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: EXPO }}
              className="flex min-h-[44px] flex-wrap items-center justify-center gap-3"
            >
              <p className="flex items-center gap-1.5 text-sm text-text-muted">
                <Bot size={16} className="shrink-0 text-action-dark" aria-hidden="true" />
                {detailsHasTakeover
                  ? 'Bot is replying. Use Next best action in Details to take over.'
                  : 'Bot is replying to this customer.'}
              </p>
              {!detailsHasTakeover ? (
                <button
                  type="button"
                  onClick={() => takeOver(conversation.id)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-urgent px-5 text-sm font-semibold text-white transition-colors hover:bg-urgent-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-urgent"
                >
                  <Hand size={16} /> Take over
                </button>
              ) : null}
            </motion.div>
          ) : (
            <motion.form
              key="composer-bar"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: EXPO }}
              onSubmit={(event) => {
                event.preventDefault()
                void send()
              }}
            >
              <AnimatePresence>
                {popover === 'replies' ? (
                  <motion.div
                    key="pop-replies"
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: EXPO }}
                    className="absolute bottom-full left-3 right-3 z-20 mb-2 max-h-72 max-w-md overflow-auto rounded-2xl border border-line bg-surface p-2 shadow-xl"
                  >
                    {conversation.suggestedReplies.length > 0 ? (
                      <>
                        <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                          Suggested
                        </p>
                        {conversation.suggestedReplies.map((reply) => (
                          <button
                            key={reply}
                            type="button"
                            onClick={() => pickReply(reply)}
                            className="block min-h-[44px] w-full rounded-xl px-3 py-2 text-left text-sm text-ink hover:bg-surface-muted"
                          >
                            {reply}
                          </button>
                        ))}
                      </>
                    ) : null}
                    <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                      Saved replies
                    </p>
                    {cannedReplies.map((reply) => (
                      <button
                        key={reply.id}
                        type="button"
                        onClick={() => pickReply(reply.text)}
                        className="block min-h-[44px] w-full rounded-xl px-3 py-2 text-left hover:bg-surface-muted"
                      >
                        <span className="block text-sm font-semibold text-ink">{reply.title}</span>
                        <span className="block truncate text-xs text-text-muted">{reply.text}</span>
                      </button>
                    ))}
                  </motion.div>
                ) : null}

                {popover === 'property' ? (
                  <motion.div
                    key="pop-property"
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: EXPO }}
                    className="absolute bottom-full left-3 right-3 z-20 mb-2 max-h-72 max-w-md overflow-auto rounded-2xl border border-line bg-surface p-2 shadow-xl"
                  >
                    <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                      Best matches (sample listings)
                    </p>
                    {matches.map(({ property, score }) => (
                      <button
                        key={property.id}
                        type="button"
                        onClick={() => {
                          sendAgentMessage(conversation.id, 'This property may suit you:', {
                            properties: [property.id],
                          })
                          setPopover(null)
                        }}
                        className="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-muted"
                      >
                        <img
                          src={property.image}
                          alt={property.imageAlt}
                          className="h-11 w-14 shrink-0 rounded-lg object-cover"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-ink">{property.title}</span>
                          <span className="block truncate text-xs text-text-muted tabular-nums">
                            {property.area} · {formatPrice(property.price)}
                          </span>
                        </span>
                        <span className="rounded-full bg-action/12 px-2.5 py-1 text-xs font-semibold text-action-dark tabular-nums">
                          {score}%
                        </span>
                      </button>
                    ))}
                  </motion.div>
                ) : null}

                {popover === 'emoji' ? (
                  <motion.div
                    key="pop-emoji"
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: EXPO }}
                    className="absolute bottom-full left-3 z-20 mb-2 flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-2 text-lg shadow-xl"
                  >
                    {CHAT_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="grid h-11 w-11 place-items-center rounded-xl hover:bg-surface-muted"
                        onClick={() => {
                          onDraft(`${draft}${emoji}`)
                          setPopover(null)
                        }}
                      >
                        {emoji}
                      </button>
                    ))}
                  </motion.div>
                ) : null}
              </AnimatePresence>

              {replyTo ? (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2 text-xs text-ink">
                  <span className="truncate">Replying to: {replyTo.text}</span>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-surface-subtle"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : null}

              {pendingFiles.length > 0 ? (
                <div className="mb-2 flex flex-wrap gap-2">
                  {pendingFiles.map((file) => (
                    <span
                      key={`${file.name}-${file.size}`}
                      className="flex items-center gap-1 rounded-full bg-surface-muted px-3 py-1.5 text-xs text-ink"
                    >
                      {file.name} ({formatBytes(file.size)})
                      <button
                        type="button"
                        onClick={() => setPendingFiles((current) => current.filter((item) => item !== file))}
                        aria-label={`Remove ${file.name}`}
                        className="grid h-6 w-6 place-items-center rounded-full hover:bg-surface-subtle"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              {fileError ? <p className="mb-2 text-xs text-urgent">{fileError}</p> : null}
              {recorder.failed ? <p className="mb-2 text-xs text-urgent">Microphone is not available.</p> : null}

              {recorder.recording ? (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => recorder.stop(false)}
                    className={composerIconBtn}
                    aria-label="Delete recording"
                  >
                    <Trash2 size={18} />
                  </button>
                  <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" />
                  <span className="flex-1 text-sm font-semibold tabular-nums">Recording {recorder.clock}</span>
                  <button
                    type="button"
                    onClick={() => recorder.stop(true)}
                    className="grid h-11 w-11 place-items-center rounded-full bg-action text-white hover:bg-action-dark"
                    aria-label="Send voice message"
                  >
                    <Send size={16} />
                  </button>
                </div>
              ) : null}

              <div className={recorder.recording ? 'hidden' : 'flex items-end gap-1'}>
                <input
                  ref={fileInput}
                  type="file"
                  hidden
                  multiple
                  accept="image/*,.pdf,.doc,.docx,.txt"
                  onChange={(event) => {
                    if (event.target.files) addFiles(event.target.files)
                    event.target.value = ''
                  }}
                />
                <button
                  type="button"
                  onClick={() => setPopover((value) => (value === 'replies' ? null : 'replies'))}
                  className={
                    popover === 'replies' ? `${composerIconBtn} bg-action/12 text-action-dark` : composerIconBtn
                  }
                  aria-label="Quick replies"
                  aria-expanded={popover === 'replies'}
                  title="Quick replies"
                >
                  <Zap size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setPopover((value) => (value === 'property' ? null : 'property'))}
                  className={
                    popover === 'property' ? `${composerIconBtn} bg-action/12 text-action-dark` : composerIconBtn
                  }
                  aria-label="Send a property"
                  aria-expanded={popover === 'property'}
                  title="Match and send a property"
                >
                  <House size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className={composerIconBtn}
                  aria-label="Attach file"
                  title="Attach file"
                >
                  <Paperclip size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setPopover((value) => (value === 'emoji' ? null : 'emoji'))}
                  className={
                    popover === 'emoji' ? `${composerIconBtn} bg-action/12 text-action-dark` : composerIconBtn
                  }
                  aria-label="Emoji"
                  aria-expanded={popover === 'emoji'}
                  title="Emoji"
                >
                  <Smile size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWhisper((value) => !value)
                    setAgentTyping(conversation.id, false)
                  }}
                  className={whisper ? `${composerIconBtn} wa-note` : composerIconBtn}
                  aria-label="Private note to team"
                  aria-pressed={whisper}
                  title="Private note (customer cannot see it)"
                >
                  <Lock size={18} />
                </button>
                <textarea
                  ref={textareaRef}
                  value={draft}
                  onChange={(event) => onDraft(event.target.value)}
                  placeholder={whisper ? 'Private note, only your team sees this' : 'Type a message'}
                  rows={1}
                  className={`max-h-32 min-h-[44px] min-w-0 flex-1 resize-none rounded-3xl border border-line/80 px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-text-muted focus:border-action ${
                    whisper ? 'wa-note' : 'bg-surface-muted/85 text-ink'
                  }`}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey && prefs.enterToSend) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                />
                {draft.trim() || pendingFiles.length > 0 ? (
                  <button
                    type="submit"
                    aria-label="Send"
                    title="Send message"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action text-white transition-colors hover:bg-action-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                  >
                    <Send size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void recorder.start()}
                    aria-label="Record voice message"
                    title="Record voice message"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action text-white transition-colors hover:bg-action-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                  >
                    <Mic size={18} />
                  </button>
                )}
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}
