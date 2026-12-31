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
      <p className="wa-in mx-auto w-fit max-w-[90%] rounded-lg px-3 py-1 text-center text-xs text-black/55 shadow-sm">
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
    <div className={`group flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <div className={`relative max-w-[80%] rounded-xl px-3 py-1.5 text-sm shadow-sm ${tone} ${tail}`}>
        {sender && first ? <p className="text-[11px] font-semibold text-teal-dark">{sender}</p> : null}
        {message.replyTo ? (
          <p className="mb-1 rounded-md border-l-4 border-teal bg-black/5 px-2 py-1 text-xs text-black/55">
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
            <div key={id} className="mt-2 flex w-64 max-w-full gap-2 rounded-lg bg-black/5 p-2">
              <span className="grid w-12 shrink-0 place-items-center text-2xl" aria-hidden="true">
                {property.art}
              </span>
              <span className="min-w-0 text-xs">
                <span className="block font-semibold">{property.title}</span>
                <span className="block text-black/55">
                  {property.area}, {property.city}
                </span>
                <span className="block font-semibold text-teal-dark">{formatPrice(property.price)}</span>
                {visit?.propertyId === id ? <span className="block">📅 {visit.slot}</span> : null}
              </span>
            </div>
          )
        })}
        <p className="flex items-center justify-end gap-1 text-[10px] text-black/40">
          {formatTime(message.createdAt)}
          {mine && !message.whisper ? <Ticks status={message.status} /> : null}
        </p>
        {/* Floats over the bubble so hovering never moves the other messages. */}
        <div
          className={`wa-in pointer-events-none absolute bottom-[calc(100%-4px)] z-10 flex w-max gap-2 rounded-full px-2.5 py-1 text-xs opacity-0 shadow-md transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:static [@media(hover:none)]:opacity-100 ${mine ? 'right-0' : 'left-0'}`}
        >
          <button type="button" onClick={onReply}>
            Reply
          </button>
          {CHAT_EMOJIS.slice(0, 3).map((emoji) => (
            <button key={emoji} type="button" onClick={() => onReact(emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      </div>
      {message.reactions && Object.keys(message.reactions).length > 0 ? (
        <p className="wa-in -mt-1 rounded-full px-2 text-xs shadow-sm">
          {Object.entries(message.reactions)
            .map(([emoji, people]) => `${emoji} ${people.length}`)
            .join('  ')}
        </p>
      ) : null}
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
      className="mb-1 block rounded-lg bg-black/5 px-3 py-2 text-left text-xs"
    >
      📄 {file.name} · {formatBytes(file.size)} · Download
    </button>
  )
}
