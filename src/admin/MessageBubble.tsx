import { motion } from 'motion/react'
import { Bot, Calendar, CornerUpLeft, FileText, Lock } from 'lucide-react'
import { Ticks } from '../components/Ticks'
import { useAttachmentUrl } from '../hooks/useAttachmentUrl'
import { CHAT_EMOJIS } from '../lib/emojis'
import { downloadAttachment, formatBytes } from '../lib/files'
import { formatTime } from '../lib/format'
import { findProperty, formatPrice } from '../lib/properties'
import type { AttachmentMeta, Message, SiteVisit } from '../types'
import { EXPO } from './motion'

export function MessageBubble({
  message,
  first,
  lastInGroup,
  animateIn = false,
  actionsOpen,
  visit,
  onToggleActions,
  onReply,
  onReact,
}: {
  message: Message
  first: boolean
  lastInGroup: boolean
  animateIn?: boolean
  actionsOpen: boolean
  visit?: SiteVisit | null
  onToggleActions: () => void
  onReply: () => void
  onReact: (emoji: string) => void
}) {
  if (message.role === 'system') {
    return (
      <motion.p
        initial={animateIn ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EXPO }}
        className="mx-auto my-3 w-fit max-w-[90%] rounded-full border border-line/70 bg-surface/80 px-3.5 py-1 text-center text-xs text-text-muted backdrop-blur-sm"
      >
        {message.text}
      </motion.p>
    )
  }

  const mine = message.role === 'agent' || message.role === 'bot'
  const isBot = message.role === 'bot' && !message.whisper
  const sender = message.whisper
    ? 'Private note'
    : message.role === 'bot'
      ? 'REM Assist'
      : message.role === 'agent'
        ? (message.agentName ?? 'You')
        : null

  const tone = message.whisper ? 'wa-note' : isBot ? 'wa-bot' : mine ? 'wa-out' : 'wa-in'
  const shape = mine
    ? `${first ? 'rounded-tr-md' : 'rounded-tr-lg'} ${lastInGroup ? 'rounded-br-2xl' : 'rounded-br-lg'}`
    : `${first ? 'rounded-tl-md' : 'rounded-tl-lg'} ${lastInGroup ? 'rounded-bl-2xl' : 'rounded-bl-lg'}`
  const reactions = message.reactions ? Object.entries(message.reactions) : []

  return (
    <motion.div
      initial={animateIn ? { opacity: 0, y: 10, scale: 0.985 } : false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: EXPO }}
      className={`group relative flex flex-col ${first ? 'mt-3.5' : 'mt-1'} ${
        mine ? 'items-end' : 'items-start'
      }`}
    >
      <div
        className={`relative max-w-[82%] ${mine ? 'origin-bottom-right' : 'origin-bottom-left'}`}
        onClick={(event) => {
          const target = event.target as HTMLElement
          if (target.closest('button, a, audio, input')) return
          onToggleActions()
        }}
      >
        {/* Floating action pill: zero layout shift, revealed on hover, keyboard focus, or tap */}
        <div
          className={`absolute -top-4 z-20 flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5 shadow-md transition-all duration-150 ${
            mine ? 'right-2' : 'left-2'
          } ${
            actionsOpen
              ? 'pointer-events-auto scale-100 opacity-100'
              : 'pointer-events-none scale-95 opacity-0 group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:scale-100 group-focus-within:opacity-100'
          }`}
          role="toolbar"
          aria-label="Message actions"
        >
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onReply()
            }}
            className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-ink hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
            aria-label="Reply to message"
            title="Reply"
          >
            <CornerUpLeft size={12} />
            <span className="hidden sm:inline">Reply</span>
          </button>
          <span className="h-3.5 w-px bg-line/80" aria-hidden="true" />
          {CHAT_EMOJIS.slice(0, 3).map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onReact(emoji)
              }}
              aria-label={`React ${emoji}`}
              title={`React ${emoji}`}
              className="grid h-7 w-7 place-items-center rounded-full text-xs transition-transform hover:scale-110 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-action"
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-[0_1px_2px_rgba(5,40,68,0.06)] ${tone} ${shape}`}>
          {sender && first ? (
            <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold opacity-80">
              {message.whisper ? <Lock size={11} aria-hidden="true" /> : null}
              {isBot ? <Bot size={12} aria-hidden="true" /> : null}
              <span>{sender}</span>
            </p>
          ) : null}

          {message.replyTo ? (
            <p className="mb-1.5 rounded-lg bg-black/5 px-2.5 py-1.5 text-xs opacity-80">
              {message.replyTo.text}
            </p>
          ) : null}

          {message.attachments?.map((file) => <Attachment key={file.id} file={file} />)}

          {message.text || message.streaming ? (
            <p className="whitespace-pre-wrap break-words">
              {message.text}
              {message.streaming ? '▍' : ''}
            </p>
          ) : null}

          {message.properties?.map((id) => {
            const property = findProperty(id)
            if (!property) return null
            return (
              <div key={id} className="mt-2 flex w-72 max-w-full gap-3 rounded-xl bg-black/[0.045] p-2">
                <img
                  src={property.image}
                  alt={property.imageAlt}
                  className="h-16 w-20 shrink-0 rounded-lg object-cover"
                />
                <span className="min-w-0 text-xs">
                  <span className="block font-semibold">{property.title}</span>
                  <span className="block font-semibold opacity-90 tabular-nums">{formatPrice(property.price)}</span>
                  <span className="block opacity-75">
                    {property.area} · {property.beds ? `${property.beds} bed` : 'Studio'}
                  </span>
                  {visit?.propertyId === id ? (
                    <span className="mt-1 inline-flex items-center gap-1 font-semibold">
                      <Calendar size={12} /> {visit.slot}
                    </span>
                  ) : null}
                </span>
              </div>
            )
          })}

          <p className="mt-1 flex items-center justify-end gap-1 text-[10.5px] opacity-65 tabular-nums">
            {formatTime(message.createdAt)}
            {mine && !message.whisper ? <Ticks status={message.status} /> : null}
          </p>
        </div>

        {reactions.length > 0 ? (
          <div className={`mt-0.5 flex flex-wrap gap-1 ${mine ? 'justify-end pr-1' : 'justify-start pl-1'}`}>
            {reactions.map(([emoji, people]) => (
              <button
                key={emoji}
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  onReact(emoji)
                }}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink shadow-sm tabular-nums hover:border-action"
                aria-label={`${emoji} reaction, ${people.length}`}
              >
                <span>{emoji}</span>
                <span>{people.length}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </motion.div>
  )
}

function Attachment({ file }: { file: AttachmentMeta }) {
  const url = useAttachmentUrl(file.id)
  if (file.kind === 'image' && url) {
    return <img src={url} alt={file.name} className="mb-1.5 max-h-48 rounded-xl" />
  }
  if (file.kind === 'audio' && url) {
    return <audio controls src={url} className="my-1.5 block w-60 max-w-full" />
  }
  return (
    <button
      type="button"
      onClick={() => void downloadAttachment(file)}
      className="mb-1.5 flex min-h-[44px] items-center gap-2 rounded-xl bg-black/[0.045] px-3 py-2 text-left text-xs font-medium hover:bg-black/[0.08]"
    >
      <FileText size={16} className="shrink-0" />
      <span>
        {file.name} · {formatBytes(file.size)} · Download
      </span>
    </button>
  )
}
