import { Fragment, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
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

interface Props {
  conversation: Conversation
  messages: Message[]
  activity: BotActivity | null | undefined
  cannedReplies: CannedReply[]
  detailsOpen: boolean
  onBack: () => void
  onToggleLead: () => void
}

const toolButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-full text-black/55 hover:bg-sand'
const textButton = 'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold hover:bg-sand'

export function ChatPane({
  conversation,
  messages,
  activity,
  cannedReplies,
  detailsOpen,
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
      <header className="flex items-center gap-2 border-b border-black/5 bg-white px-4 py-3">
        <button type="button" className="rounded-lg p-1 md:hidden" onClick={onBack} aria-label="Back to chats">
          <ArrowLeft size={18} />
        </button>
        <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal/15 text-sm font-semibold text-teal-dark">
          {initials(conversation.visitorName)}
          {visitor ? <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#22a861]" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{conversation.visitorName}</h2>
          <p className="truncate text-xs text-black/50">
            {wait > 0 ? <span className="font-semibold text-coral">Waiting {formatWait(wait)} · </span> : null}
            <span className={conversation.customerTyping || visitor ? 'font-medium text-teal' : ''}>{status}</span>
            {' · '}
            {stageLabel(conversation.leadStage)}
            {conversation.assignedTo ? ` · ${conversation.assignedTo}` : ''}
          </p>
        </div>
        {!locked ? (
          <button type="button" onClick={() => handBack(conversation.id)} className={`${textButton} text-teal-dark`}>
            Hand to bot
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => togglePin(conversation.id)}
          className={conversation.pinned ? `${toolButton} !text-teal` : toolButton}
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
          <span className="shrink-0 text-xs font-semibold text-teal">Resolved</span>
        ) : (
          <button type="button" onClick={() => resolveChat(conversation.id)} className={textButton}>
            Resolve
          </button>
        )}
        <button
          type="button"
          onClick={onToggleLead}
          aria-pressed={detailsOpen}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
            detailsOpen ? 'bg-teal text-white' : 'border border-black/10 hover:bg-sand'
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
          className="border-b border-black/5 bg-white px-4 py-2 text-sm outline-none"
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
          <div className="mx-auto max-w-3xl space-y-3.5">
            {visibleMessages.map((message, index) => {
              const previous = visibleMessages[index - 1]
              const newDay = !previous || !isSameDay(previous.createdAt, message.createdAt)
              return (
                <Fragment key={message.id}>
                  {newDay ? (
                    <p className="wa-in mx-auto w-fit rounded-lg px-3 py-1 text-[11px] font-semibold text-black/50 shadow-sm">
                      {formatDay(message.createdAt)}
                    </p>
                  ) : null}
                  <MessageBubble
                    message={message}
                    first={newDay || previous.role !== message.role || Boolean(previous.whisper) !== Boolean(message.whisper)}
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
            {activity ? (
              <p className="wa-in ml-auto w-fit rounded-xl px-3 py-1.5 text-xs text-black/55 shadow-sm" aria-live="polite">
                REM Assist · {currentStep?.label ?? 'Writing a reply'} ·{' '}
                <span className="font-semibold text-teal">{elapsed}s</span>
              </p>
            ) : null}
            {conversation.customerTyping ? (
              <div className="wa-in flex w-fit gap-1 rounded-xl px-3 py-3 text-black/50 shadow-sm">
                <span className="wa-dot" />
                <span className="wa-dot" />
                <span className="wa-dot" />
              </div>
            ) : null}
          </div>
        </div>
        {away ? (
          <button
            type="button"
            onClick={() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })}
            className="absolute bottom-3 right-4 grid h-9 w-9 place-items-center rounded-full bg-white shadow-md"
            aria-label="Scroll to latest message"
          >
            <ChevronDown size={18} />
          </button>
        ) : null}
      </div>

      {visitor?.draft ? (
        <p className="border-t border-black/5 bg-white px-4 py-1.5 text-xs text-black/55" aria-live="polite">
          <span className="font-semibold text-teal">Live preview, not sent yet:</span> {visitor.draft}
        </p>
      ) : null}

      {locked ? (
        <div className="flex items-center justify-center gap-3 border-t border-black/5 bg-white p-3">
          <p className="text-sm text-black/55">Bot is replying to this customer.</p>
          <button
            type="button"
            onClick={() => takeOver(conversation.id)}
            className="inline-flex items-center gap-2 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-white"
          >
            <Hand size={14} /> Take over
          </button>
        </div>
      ) : (
        <form
          className="relative border-t border-black/5 bg-white p-3"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          {popover === 'replies' ? (
            <div className="absolute bottom-full left-3 right-3 z-10 mb-2 max-h-72 max-w-md overflow-auto rounded-2xl border border-black/10 bg-white p-2 shadow-lg">
              {conversation.suggestedReplies.length > 0 ? (
                <>
                  <p className="px-2 py-1 text-[11px] font-semibold uppercase text-black/40">Suggested</p>
                  {conversation.suggestedReplies.map((reply) => (
                    <button
                      key={reply}
                      type="button"
                      onClick={() => pickReply(reply)}
                      className="block w-full rounded-xl px-2 py-2 text-left text-sm hover:bg-sand"
                    >
                      {reply}
                    </button>
                  ))}
                </>
              ) : null}
              <p className="px-2 py-1 text-[11px] font-semibold uppercase text-black/40">Saved replies</p>
              {cannedReplies.map((reply) => (
                <button
                  key={reply.id}
                  type="button"
                  onClick={() => pickReply(reply.text)}
                  className="block w-full rounded-xl px-2 py-2 text-left hover:bg-sand"
                >
                  <span className="block text-sm font-semibold">{reply.title}</span>
                  <span className="block truncate text-xs text-black/50">{reply.text}</span>
                </button>
              ))}
            </div>
          ) : null}
          {popover === 'property' ? (
            <div className="absolute bottom-full left-3 right-3 z-10 mb-2 max-h-72 max-w-md overflow-auto rounded-2xl border border-black/10 bg-white p-2 shadow-lg">
              <p className="px-2 py-1 text-[11px] font-semibold uppercase text-black/40">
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
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-sand"
                >
                  <span className="text-2xl" aria-hidden="true">{property.art}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{property.title}</span>
                    <span className="block truncate text-xs text-black/50">
                      {property.area}, {property.city} · {formatPrice(property.price)}
                    </span>
                  </span>
                  <span className="rounded-full bg-teal/15 px-2 py-0.5 text-xs font-semibold text-teal-dark">{score}%</span>
                </button>
              ))}
            </div>
          ) : null}
          {popover === 'emoji' ? (
            <div className="absolute bottom-full left-3 z-10 mb-2 flex gap-1 rounded-2xl border border-black/10 bg-white p-2 text-lg shadow-lg">
              {CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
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
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-sand px-3 py-2 text-xs">
              <span className="truncate">Replying to: {replyTo.text}</span>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                <X size={14} />
              </button>
            </div>
          ) : null}
          {pendingFiles.length > 0 ? (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingFiles.map((file) => (
                <span key={`${file.name}-${file.size}`} className="flex items-center gap-1 rounded-full bg-sand px-3 py-1 text-xs">
                  {file.name} ({formatBytes(file.size)})
                  <button
                    type="button"
                    onClick={() => setPendingFiles((current) => current.filter((item) => item !== file))}
                    aria-label={`Remove ${file.name}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          {fileError ? <p className="mb-2 text-xs text-coral">{fileError}</p> : null}
          {recorder.failed ? <p className="mb-2 text-xs text-coral">Microphone is not available.</p> : null}
          {recorder.recording ? (
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => recorder.stop(false)} className={toolButton} aria-label="Delete recording">
                <Trash2 size={18} />
              </button>
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#d92d20]" />
              <span className="flex-1 text-sm font-semibold">Recording {recorder.clock}</span>
              <button
                type="button"
                onClick={() => recorder.stop(true)}
                className="grid h-10 w-10 place-items-center rounded-full bg-teal text-white"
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
              className={whisper ? `${toolButton} wa-note !text-ink` : toolButton}
              aria-label="Private note to team"
              aria-pressed={whisper}
              title="Private note (customer cannot see it)"
            >
              <Lock size={18} />
            </button>
            <textarea
              value={draft}
              onChange={(event) => onDraft(event.target.value)}
              placeholder={whisper ? 'Private note, only your team sees this' : 'Type a message'}
              rows={1}
              className={`min-h-10 min-w-0 flex-1 resize-none rounded-3xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-teal/40 ${
                whisper ? 'wa-note' : 'bg-sand'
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
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal text-white"
              >
                <Send size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void recorder.start()}
                aria-label="Record voice message"
                title="Record voice message"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal text-white"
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
