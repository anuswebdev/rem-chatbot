import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Ticks } from '../components/Ticks'
import { useAttachmentUrl } from '../hooks/useAttachmentUrl'
import { useNow } from '../hooks/useNow'
import { useRecorder } from '../hooks/useRecorder'
import { useSupportState } from '../hooks/useSupport'
import { REM_LOGO } from '../lib/brand'
import { CHAT_EMOJIS } from '../lib/emojis'
import { downloadAttachment, formatBytes, saveAttachment, validateFile } from '../lib/files'
import { formatDay, formatTime, isSameDay } from '../lib/format'
import { isOfficeOpen } from '../lib/hours'
import { readLang, saveLang, t, URDU_GREETING } from '../lib/i18n'
import { readPageContext } from '../lib/pageContext'
import { ASK_EVENT, findProperty, formatPrice } from '../lib/properties'
import { onInvite, publishPresence, removePresence, TAB_ID } from '../mock/presence'
import {
  addReaction,
  bookVisit,
  dismissLeadCapture,
  getVisitorSession,
  inviteVisitor,
  markCustomerRead,
  rateChat,
  requestHuman,
  sendCustomerMessage,
  setConversationLanguage,
  setCustomerTyping,
  startVisitorChat,
  submitLeadCapture,
  updatePageContext,
} from '../mock/store'
import type { AttachmentMeta, BotActivity, Message, MessageReply, SiteVisit, WidgetLang } from '../types'

const VISIT_SLOTS = ['Tomorrow 11:00', 'Tomorrow 16:00', 'Saturday 12:00']

export function ChatWidget() {
  const state = useSupportState()
  const now = useNow()
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<WidgetLang>(readLang)
  const copy = t(lang)
  const [name, setName] = useState(getVisitorSession()?.name ?? '')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [draft, setDraft] = useState('')
  const [conversationId, setConversationId] = useState(getVisitorSession()?.conversationId ?? '')
  const [showRating, setShowRating] = useState(false)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [replyTo, setReplyTo] = useState<MessageReply | null>(null)
  const [showEmoji, setShowEmoji] = useState(false)
  const [proactive, setProactive] = useState(false)
  const [dragging, setDragging] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const typingTimer = useRef<number | null>(null)
  const since = useRef(Date.now())

  const conversation = state.conversations.find((item) => item.id === conversationId)
  const messages = (conversationId ? (state.messages[conversationId] ?? []) : []).filter(
    (message) => !message.whisper,
  )
  const activity = conversationId ? state.botActivity[conversationId] : null
  const unread = conversation?.unreadCustomer ?? 0
  const officeOpen = isOfficeOpen(state.config)
  const showCapture =
    Boolean(conversationId) &&
    conversation != null &&
    !conversation.leadCaptured &&
    !conversation.captureDismissed

  useEffect(() => {
    if (conversationId && !conversation) setConversationId('')
  }, [conversationId, conversation])

  useEffect(() => {
    if (open && conversationId) markCustomerRead(conversationId)
  }, [open, conversationId, messages.length, unread])

  const visitorName = conversation?.visitorName
  const shareDraft = state.config.typingPreview
  useEffect(() => {
    const publish = () =>
      publishPresence({
        id: TAB_ID,
        conversationId: conversationId || null,
        name: visitorName ?? 'Anonymous visitor',
        section: readPageContext().section,
        since: since.current,
        seenAt: Date.now(),
        widgetOpen: open,
        draft: shareDraft ? draft : '',
      })
    const leave = () => removePresence(TAB_ID)
    publish()
    const timer = window.setInterval(publish, 3000)
    window.addEventListener('pagehide', leave)
    window.addEventListener('hashchange', publish)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('hashchange', publish)
    }
  }, [conversationId, visitorName, open, draft, shareDraft])

  useEffect(() => () => removePresence(TAB_ID), [])

  useEffect(
    () =>
      onInvite(TAB_ID, (text) => {
        const session = startVisitorChat(getVisitorSession()?.name ?? '', {}, readLang())
        setConversationId(session.conversationId)
        inviteVisitor(session.conversationId, text)
        setOpen(true)
      }),
    [],
  )

  const recorder = useRecorder((file) => {
    void saveAttachment(file).then((meta) => sendCustomerMessage(conversationId, '', { attachments: [meta] }))
  })

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [messages, activity, conversation?.agentTyping, conversation?.handler, showCapture])

  useEffect(() => {
    setShowRating(Boolean(conversation?.resolved && conversation.rating == null))
  }, [conversation?.resolved, conversation?.rating])

  useEffect(() => {
    if (!conversationId) return
    const sync = () => updatePageContext(conversationId, readPageContext())
    sync()
    const timer = window.setInterval(sync, 5000)
    window.addEventListener('hashchange', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('hashchange', sync)
    }
  }, [conversationId])

  useEffect(() => {
    if (open || sessionStorage.getItem('rem-proactive-seen')) return
    const timer = window.setTimeout(() => {
      setProactive(true)
      sessionStorage.setItem('rem-proactive-seen', '1')
    }, state.config.proactiveDelaySec * 1000)
    return () => window.clearTimeout(timer)
  }, [open, state.config.proactiveDelaySec])

  useEffect(() => {
    function onAsk(event: Event) {
      setDraft((event as CustomEvent<string>).detail)
      setOpen(true)
    }
    window.addEventListener(ASK_EVENT, onAsk)
    return () => window.removeEventListener(ASK_EVENT, onAsk)
  }, [])

  const elapsed = useMemo(() => {
    if (!activity) return 0
    return Math.max(0, Math.floor((now - activity.startedAt) / 1000))
  }, [activity, now])

  function changeLang(next: WidgetLang) {
    setLang(next)
    saveLang(next)
    if (conversationId) setConversationLanguage(conversationId, next)
  }

  function beginChat(firstQuestion?: string) {
    const session = startVisitorChat(
      name,
      { visitorName: name, visitorEmail: email, visitorPhone: phone },
      lang,
    )
    setConversationId(session.conversationId)
    if (firstQuestion) sendCustomerMessage(session.conversationId, firstQuestion)
    setDraft('')
  }

  function addFiles(files: FileList | File[]) {
    const next: File[] = []
    for (const file of Array.from(files)) {
      const error = validateFile(file)
      if (error) {
        setFileError(copy.fileTooBig)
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
    if (!conversationId || (!draft.trim() && pendingFiles.length === 0)) return
    const attachments: AttachmentMeta[] = []
    for (const file of pendingFiles) attachments.push(await saveAttachment(file))
    sendCustomerMessage(conversationId, draft, { attachments, replyTo: replyTo ?? undefined })
    setDraft('')
    setPendingFiles([])
    setReplyTo(null)
    setShowEmoji(false)
    setCustomerTyping(conversationId, false)
  }

  function onDraft(value: string) {
    setDraft(value)
    if (!conversationId) return
    setCustomerTyping(conversationId, value.trim().length > 0)
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      setCustomerTyping(conversationId, false)
    }, 1200)
  }

  const headerTitle =
    conversation?.handler === 'human'
      ? (conversation.agentName ?? 'Team member')
      : state.config.productName
  const headerSub =
    conversation?.handler === 'human'
      ? copy.teammateTalking
      : conversation?.botBusy
        ? copy.working
        : copy.usuallyWait

  return (
    <div
      className={`lw-root ${state.config.position} ${lang === 'ur' ? 'ur' : ''}`}
      style={{ ['--lw-primary' as string]: state.config.primaryColor }}
      dir={lang === 'ur' ? 'rtl' : 'ltr'}
    >
      {open ? (
        <section
          className={`lw-panel ${dragging ? 'dragging' : ''}`}
          role="dialog"
          aria-label="Customer support chat"
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files)
          }}
        >
          <header className="lw-header">
            <div className="lw-avatar" aria-hidden="true">
              <img src={REM_LOGO} alt="" />
            </div>
            <div>
              <h2>{headerTitle}</h2>
              <p>{headerSub}</p>
            </div>
            <div className="lw-header-actions">
              <div className="lw-lang" role="group" aria-label={copy.language}>
                <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => changeLang('en')}>
                  {copy.english}
                </button>
                <button type="button" className={lang === 'ur' ? 'on' : ''} onClick={() => changeLang('ur')}>
                  {copy.urdu}
                </button>
              </div>
              <button className="lw-icon-btn" type="button" aria-label={copy.closeChat} onClick={() => setOpen(false)}>
                ×
              </button>
            </div>
          </header>

          {conversation?.handler === 'human' ? (
            <div className="lw-banner">{copy.teammateBanner(conversation.agentName ?? 'A teammate')}</div>
          ) : null}
          {!officeOpen ? <div className="lw-banner">{copy.offline}</div> : null}
          {dragging ? <div className="lw-banner">{copy.dropFile}</div> : null}

          {!conversationId ? (
            <div className="lw-body lw-welcome">
              <h3>{copy.welcome(state.config.companyName)}</h3>
              <p>
                {lang === 'ur'
                  ? URDU_GREETING
                  : state.config.greeting}
              </p>
              {draft ? <p className="lw-banner">{draft}</p> : null}
              <LeadFields
                copy={copy}
                name={name}
                email={email}
                phone={phone}
                onName={setName}
                onEmail={setEmail}
                onPhone={setPhone}
              />
              <button className="lw-primary" type="button" onClick={() => beginChat(draft.trim() || undefined)}>
                {copy.startChat}
              </button>
              <div className="lw-quick">
                {copy.quick.map((item) => (
                  <button key={item} type="button" onClick={() => beginChat(item)}>
                    {item}
                  </button>
                ))}
              </div>
            </div>
          ) : showRating && conversation?.rating == null ? (
            <div className="lw-body lw-rating">
              <h3>{copy.ratingTitle}</h3>
              <p>{copy.ratingHint}</p>
              <div className="lw-stars" role="radiogroup" aria-label="Chat rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={rating >= value ? 'on' : ''}
                    aria-label={`${value} star`}
                    onClick={() => setRating(value)}
                  >
                    ★
                  </button>
                ))}
              </div>
              <label className="lw-field">
                {copy.ratingComment}
                <input value={comment} onChange={(event) => setComment(event.target.value)} />
              </label>
              <button
                className="lw-primary"
                type="button"
                disabled={!rating}
                onClick={() => {
                  rateChat(conversationId, rating, comment)
                  setShowRating(false)
                }}
              >
                {copy.sendRating}
              </button>
              <button className="lw-skip" type="button" onClick={() => setShowRating(false)}>
                {copy.skipDetails}
              </button>
            </div>
          ) : (
            <>
              <div className="lw-body" ref={scroller}>
                {messages.map((message, index) => (
                  <Fragment key={message.id}>
                  {index === 0 || !isSameDay(messages[index - 1].createdAt, message.createdAt) ? (
                    <div className="lw-day">{formatDay(message.createdAt)}</div>
                  ) : null}
                  <Bubble
                    message={message}
                    copy={copy}
                    visit={conversation?.visit}
                    onBook={(propertyId, slot) => bookVisit(conversationId, propertyId, slot)}
                    replyLabel={copy.reply}
                    downloadLabel={copy.download}
                    onReply={() =>
                      setReplyTo({
                        id: message.id,
                        role: message.role,
                        text: message.text || message.attachments?.[0]?.name || 'Attachment',
                      })
                    }
                    onReact={(emoji) => addReaction(conversationId, message.id, emoji, 'customer')}
                  />
                  </Fragment>
                ))}
                {activity ? (
                  <ActivityCard activity={activity} elapsed={elapsed} workingLabel={copy.botWorking} />
                ) : null}
                {conversation?.agentTyping ? (
                  <div className="lw-typing" aria-label={copy.typing(conversation.agentName ?? 'Team member')}>
                    <i />
                    <i />
                    <i />
                  </div>
                ) : null}
                {showCapture ? (
                  <div className="lw-capture">
                    <strong>{copy.captureTitle}</strong>
                    <p>{copy.captureHint}</p>
                    <LeadFields
                      copy={copy}
                      name={name || conversation?.visitorName || ''}
                      email={email}
                      phone={phone}
                      onName={setName}
                      onEmail={setEmail}
                      onPhone={setPhone}
                    />
                    <button
                      className="lw-primary"
                      type="button"
                      onClick={() =>
                        submitLeadCapture(conversationId, {
                          visitorName: name,
                          visitorEmail: email,
                          visitorPhone: phone,
                        })
                      }
                    >
                      {copy.saveDetails}
                    </button>
                    <button className="lw-skip" type="button" onClick={() => dismissLeadCapture(conversationId)}>
                      {copy.skipDetails}
                    </button>
                  </div>
                ) : null}
              </div>
              {conversation?.handler !== 'human' ? (
                <button
                  className="lw-footer-link"
                  type="button"
                  onClick={() => conversationId && requestHuman(conversationId)}
                >
                  {copy.talkHuman}
                </button>
              ) : null}
              {replyTo ? (
                <div className="lw-replybar">
                  <span>
                    {copy.reply}: {replyTo.text}
                  </span>
                  <button type="button" onClick={() => setReplyTo(null)} aria-label={copy.cancelReply}>
                    ×
                  </button>
                </div>
              ) : null}
              {pendingFiles.length > 0 ? (
                <div className="lw-pending">
                  {pendingFiles.map((file) => (
                    <span key={`${file.name}-${file.size}`}>
                      {file.name} · {formatBytes(file.size)}
                    </span>
                  ))}
                </div>
              ) : null}
              {fileError ? <p className="lw-file-error">{fileError}</p> : null}
              {recorder.failed ? <p className="lw-file-error">Microphone is not available.</p> : null}
              {showEmoji ? (
                <div className="lw-emoji-row">
                  {CHAT_EMOJIS.map((emoji) => (
                    <button key={emoji} type="button" onClick={() => setDraft((value) => `${value}${emoji}`)}>
                      {emoji}
                    </button>
                  ))}
                </div>
              ) : null}
              {recorder.recording ? (
                <div className="lw-recording">
                  <span className="lw-rec-dot" />
                  <span>{recorder.clock}</span>
                  <button type="button" onClick={() => recorder.stop(false)}>
                    {copy.cancelReply}
                  </button>
                  <button type="button" className="lw-send" onClick={() => recorder.stop(true)} aria-label={copy.send}>
                    ➤
                  </button>
                </div>
              ) : null}
              <form
                className="lw-composer"
                hidden={recorder.recording}
                onSubmit={(event) => {
                  event.preventDefault()
                  void send()
                }}
              >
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
                  className="lw-tool"
                  type="button"
                  aria-label={copy.attach}
                  onClick={() => fileInput.current?.click()}
                >
                  📎
                </button>
                <button
                  className="lw-tool"
                  type="button"
                  aria-label={copy.emoji}
                  onClick={() => setShowEmoji((value) => !value)}
                >
                  ☺
                </button>
                <textarea
                  value={draft}
                  rows={1}
                  placeholder={copy.writeMessage}
                  aria-label={copy.writeMessage}
                  onChange={(event) => onDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      void send()
                    }
                  }}
                />
                {draft.trim() || pendingFiles.length > 0 ? (
                  <button className="lw-send" type="submit" aria-label={copy.send}>
                    ➤
                  </button>
                ) : (
                  <button
                    className="lw-send"
                    type="button"
                    aria-label="Record voice message"
                    onClick={() => void recorder.start()}
                  >
                    🎤
                  </button>
                )}
              </form>
            </>
          )}
        </section>
      ) : (
        <div className="lw-closed">
          {proactive ? (
            <button className="lw-teaser" type="button" onClick={() => setOpen(true)}>
              {copy.proactive}
            </button>
          ) : null}
          <button
            className="lw-bubble"
            type="button"
            aria-label={unread ? copy.openChatUnread(unread) : copy.openChat}
            onClick={() => setOpen(true)}
          >
            <img className="lw-bubble-logo" src={REM_LOGO} alt="" />
            {unread > 0 ? <span className="lw-unread">{unread}</span> : null}
          </button>
        </div>
      )}
    </div>
  )
}

function LeadFields({
  copy,
  name,
  email,
  phone,
  onName,
  onEmail,
  onPhone,
}: {
  copy: ReturnType<typeof t>
  name: string
  email: string
  phone: string
  onName: (value: string) => void
  onEmail: (value: string) => void
  onPhone: (value: string) => void
}) {
  return (
    <>
      <label className="lw-field">
        {copy.yourName}
        <input value={name} onChange={(event) => onName(event.target.value)} placeholder="Ali Khan" autoComplete="name" />
      </label>
      <label className="lw-field">
        {copy.email} <span className="lw-optional">{copy.optional}</span>
        <input
          value={email}
          onChange={(event) => onEmail(event.target.value)}
          placeholder="ali@example.com"
          autoComplete="email"
        />
      </label>
      <label className="lw-field">
        {copy.phone} <span className="lw-optional">{copy.optional}</span>
        <input
          value={phone}
          onChange={(event) => onPhone(event.target.value)}
          placeholder="+92 300 0000000"
          autoComplete="tel"
        />
      </label>
    </>
  )
}

function Bubble({
  message,
  replyLabel,
  downloadLabel,
  onReply,
  onReact,
  copy,
  visit,
  onBook,
}: {
  message: Message
  copy: ReturnType<typeof t>
  visit?: SiteVisit | null
  onBook: (propertyId: string, slot: string) => void
  replyLabel: string
  downloadLabel: string
  onReply: () => void
  onReact: (emoji: string) => void
}) {
  return (
    <div className={`lw-msg ${message.role}`}>
      <div className="lw-bubble-msg">
        {message.replyTo ? <div className="lw-quote">{message.replyTo.text}</div> : null}
        {message.attachments?.map((file) => (
          <AttachmentView key={file.id} file={file} downloadLabel={downloadLabel} />
        ))}
        {message.text}
        {message.streaming ? '▍' : ''}
        {message.properties?.map((id) => (
          <PropertyCard key={id} id={id} copy={copy} visit={visit} onBook={onBook} />
        ))}
        {message.role !== 'system' ? (
          <span className="lw-meta">
            {formatTime(message.createdAt)}
            {message.role === 'customer' ? <Ticks status={message.status} /> : null}
          </span>
        ) : null}
        {message.role !== 'system' ? (
          <div className="lw-msg-actions">
            <button type="button" onClick={onReply}>
              {replyLabel}
            </button>
            {CHAT_EMOJIS.slice(0, 3).map((emoji) => (
              <button key={emoji} type="button" onClick={() => onReact(emoji)}>
                {emoji}
              </button>
            ))}
          </div>
        ) : null}
        {message.reactions ? (
          <div className="lw-reactions">
            {Object.entries(message.reactions).map(([emoji, people]) => (
              <span key={emoji}>
                {emoji} {people.length}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function PropertyCard({
  id,
  copy,
  visit,
  onBook,
}: {
  id: string
  copy: ReturnType<typeof t>
  visit?: SiteVisit | null
  onBook: (propertyId: string, slot: string) => void
}) {
  const [picking, setPicking] = useState(false)
  const property = findProperty(id)
  if (!property) return null
  return (
    <div className="lw-property">
      <div className="lw-property-art" aria-hidden="true">{property.art}</div>
      <div className="lw-property-body">
        <strong>{property.title}</strong>
        <span>{property.area}, {property.city}</span>
        <span>{property.beds ? `${copy.beds(property.beds)} · ` : ''}{property.size}</span>
        <b>{formatPrice(property.price)}</b>
        {visit?.propertyId === id ? (
          <em>✓ {copy.visitRequested}: {copy.slots[visit.slot] ?? visit.slot}</em>
        ) : picking ? (
          VISIT_SLOTS.map((slot) => (
            <button key={slot} type="button" onClick={() => { onBook(id, slot); setPicking(false) }}>
              {copy.slots[slot] ?? slot}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setPicking(true)}>{copy.bookVisit}</button>
        )}
      </div>
    </div>
  )
}

function AttachmentView({ file, downloadLabel }: { file: AttachmentMeta; downloadLabel: string }) {
  const url = useAttachmentUrl(file.id)
  if (file.kind === 'audio' && url) {
    return <audio className="lw-audio" controls src={url} />
  }
  if (file.kind === 'image' && url) {
    return <img className="lw-image" src={url} alt={file.name} />
  }
  return (
    <button className="lw-file" type="button" onClick={() => void downloadAttachment(file)}>
      📄 {file.name} · {formatBytes(file.size)} · {downloadLabel}
    </button>
  )
}

function ActivityCard({
  activity,
  elapsed,
  workingLabel,
}: {
  activity: BotActivity
  elapsed: number
  workingLabel: string
}) {
  return (
    <div className="lw-activity" aria-live="polite">
      <div className="lw-activity-top">
        <span>{workingLabel}</span>
        <span className="lw-timer">{elapsed}s</span>
      </div>
      {activity.steps.map((step) => (
        <div key={step.id} className={`lw-step ${step.status}`}>
          <span className="lw-dot">{step.status === 'done' ? '✓' : step.status === 'active' ? '◉' : ''}</span>
          <span>
            {step.label}
            {step.status === 'active' ? '...' : ''}
          </span>
        </div>
      ))}
    </div>
  )
}
