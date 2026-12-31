import { Fragment, useEffect, useImperativeHandle, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Hand,
  House,
  Lock,
  Mic,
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

export interface ChatPaneHandle {
  setReply: (text: string) => void
}

interface Props {
  conversation: Conversation
  messages: Message[]
  activity: BotActivity | null | undefined
  cannedReplies: CannedReply[]
  detailsOpen: boolean
  composerRef?: RefObject<ChatPaneHandle | null>
  onBack: () => void
  onToggleLead: () => void
}

const toolButton =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface-muted hover:text-ink'
const textButton =
  'inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-xs font-semibold hover:bg-surface-muted'

export function ChatPane({
  conversation,
  messages,
  activity,
  cannedReplies,
  detailsOpen,
  composerRef,
  onBack,
  onToggleLead,
}: Props) {
  const now = useNow()
  const [draft, setDraft] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [replyTo, setReplyTo] = useState<MessageReply | null>(null)
  const [whisper, setWhisper] = useState(false)
  const [popover, setPopover] = useState<'replies' | 'emoji' | 'property' | null>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [away, setAway] = useState(false)
  const prefs = usePrefs()
  const visitor = useVisitors().find((item) => item.conversationId === conversation.id)
  const scroller = useRef<HTMLDivElement>(null)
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

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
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
        if (event.key === 'Escape') setPopover(null)
      }}
    >
      <header className="flex items-center gap-2 border-b border-line bg-surface px-4 py-2">
        <button
          type="button"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink hover:bg-surface-muted md:hidden"
          onClick={onBack}
          aria-label="Back to chats"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-action/15 text-sm font-semibold text-action-dark">
          {initials(conversation.visitorName)}
          {visitor ? (
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-[#22a861]" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold text-ink">{conversation.visitorName}</h2>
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
            className={`${textButton} text-action-dark`}
          >
            Hand to bot
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => togglePin(conversation.id)}
          className={conversation.pinned ? `${toolButton} !text-action-dark` : toolButton}
          aria-label="Pin chat"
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
          className={toolButton}
          aria-label="Search in this chat"
          aria-pressed={searching}
        >
          <Search size={16} />
        </button>
        {conversation.resolved ? (
          <span className="shrink-0 text-xs font-semibold text-action-dark">Resolved</span>
        ) : (
          <button type="button" onClick={() => resolveChat(conversation.id)} className={textButton}>
            Resolve
          </button>
        )}
        <button
          type="button"
          onClick={onToggleLead}
          aria-pressed={detailsOpen}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-xs font-semibold ${
            detailsOpen
              ? 'bg-action text-white'
              : 'border border-line text-ink hover:bg-surface-muted'
          }`}
        >
          Details
        </button>
      </header>

      {searching ? (
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search in this chat"
          aria-label="Search messages"
          className="min-h-[44px] border-b border-line bg-surface px-4 py-2 text-sm text-ink outline-none placeholder:text-text-muted"
        />
      ) : null}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          className="wa-wall h-full overflow-auto px-4 py-4"
          onScroll={(event) => {
            const box = event.currentTarget
            setAway(box.scrollHeight - box.scrollTop - box.clientHeight > 160)
          }}
        >
          <div className="mx-auto max-w-3xl space-y-4">
            {visibleMessages.map((message, index) => {
              const previous = visibleMessages[index - 1]
              const newDay = !previous || !isSameDay(previous.createdAt, message.createdAt)
              return (
                <Fragment key={message.id}>
                  {newDay ? (
                    <p className="wa-in mx-auto w-fit rounded-lg border border-line px-3 py-1 text-[11px] font-semibold text-text-muted shadow-sm">
                      {formatDay(message.createdAt)}
                    </p>
                  ) : null}
                  <MessageBubble
                    message={message}
                    first={
                      newDay ||
                      previous.role !== message.role ||
                      Boolean(previous.whisper) !== Boolean(message.whisper)
                    }
                    visit={conversation.visit}
                    onReply={() =>
                      setReplyTo({
                        id: message.id,
                        role: message.role,
                        text: message.text || message.attachments?.[0]?.name || 'Attachment',
                      })
                    }
                    onReact={(emoji) => addReaction(conversation.id, message.id, emoji, 'agent')}
                  />
                </Fragment>
              )
            })}
            <AnimatePresence initial={false}>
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
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="wa-in ml-auto w-fit max-w-xs overflow-hidden rounded-2xl border border-line shadow-sm"
                    aria-live="polite"
                  >
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5">
                      <motion.span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                          allDone ? 'bg-action text-white' : 'bg-action/15 text-action-dark'
                        }`}
                        animate={allDone ? { rotate: 0, scale: [1, 1.15, 1] } : { rotate: [0, 12, -10, 0] }}
                        transition={allDone ? { duration: 0.3 } : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                      >
                        {allDone ? <Check size={13} strokeWidth={2.5} /> : <Sparkles size={13} />}
                      </motion.span>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-text-muted tabular-nums">
                          REM Assist · {stepNum}/{total}
                        </p>
                        <div className="relative h-5 overflow-hidden text-xs font-semibold">
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span
                              key={allDone ? 'done' : currentStep?.id ?? 'idle'}
                              initial={{ opacity: 0, y: 9 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -9 }}
                              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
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
                        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                  </motion.div>
                )
              })() : null}
            </AnimatePresence>
            {conversation.customerTyping ? (
              <div className="wa-in flex w-fit gap-1 rounded-xl px-3 py-3 text-text-muted shadow-sm">
                <span className="wa-dot" />
                <span className="wa-dot" />
                <span className="wa-dot" />
              </div>
            ) : null}
          </div>
        </div>
        <AnimatePresence>
          {away ? (
            <motion.button
              key="admin-jump"
              type="button"
              initial={{ opacity: 0, scale: 0.85, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })}
              className="absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-ink shadow-md"
              aria-label="Scroll to latest message"
            >
              <ChevronDown size={18} />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>

      {visitor?.draft ? (
        <p className="border-t border-line bg-surface px-4 py-2 text-xs text-text-muted" aria-live="polite">
          <span className="font-semibold text-action-dark">Live preview, not sent yet:</span> {visitor.draft}
        </p>
      ) : null}

      {locked ? (
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-line bg-surface p-3">
          <p className="text-sm text-text-muted">Bot is replying to this customer.</p>
          <button
            type="button"
            onClick={() => takeOver(conversation.id)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-urgent px-5 text-sm font-semibold text-white hover:bg-urgent-dark"
          >
            <Hand size={16} /> Take over
          </button>
        </div>
      ) : (
        <form
          className="relative border-t border-line bg-surface p-3"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {popover === 'replies' ? (
            <div className="absolute bottom-full left-3 right-3 z-10 mb-2 max-h-72 max-w-md overflow-auto rounded-2xl border border-line bg-surface p-2 shadow-lg">
              {conversation.suggestedReplies.length > 0 ? (
                <>
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase text-text-muted">Suggested</p>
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
              <p className="px-2 py-1 text-[11px] font-semibold uppercase text-text-muted">Saved replies</p>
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
            </div>
          ) : null}
          {popover === 'property' ? (
            <div className="absolute bottom-full left-3 right-3 z-10 mb-2 max-h-72 max-w-md overflow-auto rounded-2xl border border-line bg-surface p-2 shadow-lg">
              <p className="px-2 py-1 text-[11px] font-semibold uppercase text-text-muted">
                Best matches for this customer (sample listings)
              </p>
              {matches.map(({ property, score }) => (
                <button
                  key={property.id}
                  type="button"
                  onClick={() => {
                    sendAgentMessage(conversation.id, 'This property may suit you:', { properties: [property.id] })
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
                  <span className="rounded-full bg-action/15 px-2.5 py-1 text-xs font-semibold text-action-dark tabular-nums">
                    {score}%
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {popover === 'emoji' ? (
            <div className="absolute bottom-full left-3 z-10 mb-2 flex flex-wrap gap-1 rounded-2xl border border-line bg-surface p-2 text-lg shadow-lg">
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
            </div>
          ) : null}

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
                className={toolButton}
                aria-label="Delete recording"
              >
                <Trash2 size={18} />
              </button>
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#dc2626]" />
              <span className="flex-1 text-sm font-semibold tabular-nums">Recording {recorder.clock}</span>
              <button
                type="button"
                onClick={() => recorder.stop(true)}
                className="grid h-11 w-11 place-items-center rounded-full bg-action text-white"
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
              className={toolButton}
              aria-label="Quick replies"
              aria-expanded={popover === 'replies'}
              title="Quick replies"
            >
              <Zap size={18} />
            </button>
            <button
              type="button"
              onClick={() => setPopover((value) => (value === 'property' ? null : 'property'))}
              className={toolButton}
              aria-label="Send a property"
              aria-expanded={popover === 'property'}
              title="Match and send a property"
            >
              <House size={18} />
            </button>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className={toolButton}
              aria-label="Attach file"
              title="Attach file"
            >
              <Paperclip size={18} />
            </button>
            <button
              type="button"
              onClick={() => setPopover((value) => (value === 'emoji' ? null : 'emoji'))}
              className={toolButton}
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
              className={whisper ? `${toolButton} wa-note` : toolButton}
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
              className={`max-h-32 min-h-[44px] min-w-0 flex-1 resize-none rounded-3xl border border-line px-4 py-2.5 text-sm outline-none placeholder:text-text-muted focus:border-action ${
                whisper ? 'wa-note' : 'bg-surface-muted text-ink'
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
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action text-white hover:bg-action-dark"
              >
                <Send size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void recorder.start()}
                aria-label="Record voice message"
                title="Record voice message"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-action text-white hover:bg-action-dark"
              >
                <Mic size={18} />
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  )
}
