import { Calendar, CornerUpLeft, FileText } from 'lucide-react'
import { Ticks } from '../components/Ticks'
import { useAttachmentUrl } from '../hooks/useAttachmentUrl'
import { CHAT_EMOJIS } from '../lib/emojis'
import { downloadAttachment, formatBytes } from '../lib/files'
import { formatTime } from '../lib/format'
import { findProperty, formatPrice } from '../lib/properties'
import type { AttachmentMeta, Message, SiteVisit } from '../types'

export function MessageBubble({
  message,
  first,
  visit,
  onReply,
  onReact,
}: {
  message: Message
  first: boolean
  visit?: SiteVisit | null
  onReply: () => void
  onReact: (emoji: string) => void
}) {
  if (message.role === 'system') {
    return (
      <p className="wa-in mx-auto w-fit max-w-[90%] rounded-lg border border-line px-3 py-1.5 text-center text-xs text-text-muted shadow-sm">
        {message.text}
      </p>
    )
  }

  const mine = message.role === 'agent' || message.role === 'bot'
  const sender = message.whisper
    ? 'Private note'
    : message.role === 'bot'
      ? 'REM Assist'
      : message.role === 'agent'
        ? (message.agentName ?? 'You')
        : null
  const tone = message.whisper ? 'wa-note' : mine ? 'wa-out' : 'wa-in'
  const tail = first ? (mine ? 'rounded-tr-none' : 'rounded-tl-none') : ''

  return (
    <div className={`flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
      <div className={`relative max-w-[82%] rounded-xl px-3 py-2 text-sm shadow-sm ${tone} ${tail}`}>
        {sender && first ? (
          <p className="mb-0.5 text-[11px] font-semibold opacity-80">{sender}</p>
        ) : null}
        {message.replyTo ? (
          <p className="mb-1.5 rounded-md border-l-4 border-action bg-black/5 px-2 py-1 text-xs opacity-80">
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
            <div key={id} className="mt-2 flex w-72 max-w-full gap-3 rounded-lg bg-black/5 p-2">
              <img
                src={property.image}
                alt={property.imageAlt}
                className="h-16 w-20 shrink-0 rounded-md object-cover"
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
        <p className="mt-1 flex items-center justify-end gap-1 text-[11px] opacity-70 tabular-nums">
          {formatTime(message.createdAt)}
          {mine && !message.whisper ? <Ticks status={message.status} /> : null}
        </p>
      </div>

      {/* Always-accessible actions (no hover-only controls) */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={onReply}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-semibold text-text-muted hover:border-action hover:text-ink"
        >
          <CornerUpLeft size={12} /> Reply
        </button>
        {CHAT_EMOJIS.slice(0, 3).map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onReact(emoji)}
            aria-label={`React ${emoji}`}
            className="grid min-h-[32px] min-w-[32px] place-items-center rounded-lg border border-line bg-surface text-xs hover:border-action"
          >
            {emoji}
          </button>
        ))}
        {message.reactions && Object.keys(message.reactions).length > 0 ? (
          <span className="inline-flex gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-xs text-ink tabular-nums">
            {Object.entries(message.reactions)
              .map(([emoji, people]) => `${emoji} ${people.length}`)
              .join(' ')}
          </span>
        ) : null}
      </div>
    </div>
  )
}

function Attachment({ file }: { file: AttachmentMeta }) {
  const url = useAttachmentUrl(file.id)
  if (file.kind === 'image' && url) {
    return <img src={url} alt={file.name} className="mb-1 max-h-48 rounded-lg" />
  }
  if (file.kind === 'audio' && url) {
    return <audio controls src={url} className="my-1 block w-60 max-w-full" />
  }
  return (
    <button
      type="button"
      onClick={() => void downloadAttachment(file)}
      className="mb-1 flex min-h-[44px] items-center gap-2 rounded-lg bg-black/5 px-3 py-2 text-left text-xs font-medium"
    >
      <FileText size={16} className="shrink-0" />
      <span>
        {file.name} · {formatBytes(file.size)} · Download
      </span>
    </button>
  )
}
