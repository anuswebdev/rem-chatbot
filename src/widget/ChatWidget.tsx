import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import {
  Check,
  ChevronDown,
  CornerUpLeft,
  FileText,
  Mic,
  Moon,
  Paperclip,
  Send,
  Smile,
  Sparkles,
  Star,
  Sun,
  X,
} from 'lucide-react'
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
import { updatePrefs, usePrefs } from '../mock/prefs'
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
  const prefs = usePrefs()
  const now = useNow()
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState<WidgetLang>(readLang)
  const copy = t(lang)
  const [name, setName] = useState(getVisitorSession()?.name ?? '')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [draft, setDraft] = useState('')
  const [conversationId, setConversationId] = useState(getVisitorSession()?.conversationId ?? '')
  const [ratingDismissedFor, setRatingDismissedFor] = useState<string | null>(null)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [replyTo, setReplyTo] = useState<MessageReply | null>(null)
  const [showEmoji, setShowEmoji] = useState(false)
  const [proactive, setProactive] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [scrolledUp, setScrolledUp] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const fileInput = useRef<HTMLInputElement>(null)
  const typingTimer = useRef<number | null>(null)
  const since = useRef(0)

  const conversation = state.conversations.find((item) => item.id === conversationId)
  const activeConversationId = conversation ? conversationId : ''
  const rawMessages = activeConversationId ? state.messages[activeConversationId] : undefined
  const messages = useMemo(
    () => (rawMessages ?? []).filter((message) => !message.whisper),
    [rawMessages],
  )
  const lastMessage = messages[messages.length - 1]
  const lastTextLength = lastMessage?.text.length ?? 0
  const lastMessageId = lastMessage?.id ?? ''
  const activity = activeConversationId ? state.botActivity[activeConversationId] : null
  const unread = conversation?.unreadCustomer ?? 0
  const officeOpen = isOfficeOpen(state.config)
  const showRating =
    Boolean(conversation?.resolved && conversation.rating == null && ratingDismissedFor !== conversation.id)
  const showCapture =
    Boolean(activeConversationId) &&
    conversation != null &&
    !conversation.leadCaptured &&
    !conversation.captureDismissed

  useEffect(() => {
    if (since.current === 0) since.current = Date.now()
  }, [])

  useEffect(() => {
    if (open && activeConversationId) markCustomerRead(activeConversationId)
  }, [open, activeConversationId, messages.length, unread])

  const visitorName = conversation?.visitorName
  const shareDraft = state.config.typingPreview
  useEffect(() => {
    const publish = () =>
      publishPresence({
        id: TAB_ID,
        conversationId: activeConversationId || null,
        name: visitorName ?? 'Anonymous visitor',
        section: readPageContext().section,
        since: since.current || Date.now(),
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
  }, [activeConversationId, visitorName, open, draft, shareDraft])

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
    if (!activeConversationId) return
    void saveAttachment(file).then((meta) => sendCustomerMessage(activeConversationId, '', { attachments: [meta] }))
  })

  const activityStep = activity?.currentStepIndex ?? -1
  const hasActivity = Boolean(activity)
  useEffect(() => {
    const el = scroller.current
    if (!el || !stickToBottom.current) return
    el.scrollTo({ top: el.scrollHeight, behavior: lastMessage?.streaming ? 'auto' : 'smooth' })
  }, [
    messages.length,
    lastMessageId,
    lastTextLength,
    lastMessage?.streaming,
    hasActivity,
    activityStep,
    conversation?.agentTyping,
    conversation?.handler,
    showCapture,
    open,
    activeConversationId,
  ])

  function jumpToBottom(behavior: ScrollBehavior = 'smooth') {
    stickToBottom.current = true
    setScrolledUp(false)
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior })
  }

  function handleScroll() {
    const el = scroller.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = distance < 80
    stickToBottom.current = nearBottom
    setScrolledUp(!nearBottom)
  }

  useEffect(() => {
    if (!activeConversationId) return
    const sync = () => updatePageContext(activeConversationId, readPageContext())
    sync()
    const timer = window.setInterval(sync, 5000)
    window.addEventListener('hashchange', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('hashchange', sync)
    }
  }, [activeConversationId])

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
    if (activeConversationId) setConversationLanguage(activeConversationId, next)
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
    if (!activeConversationId || (!draft.trim() && pendingFiles.length === 0)) return
    const attachments: AttachmentMeta[] = []
    for (const file of pendingFiles) attachments.push(await saveAttachment(file))
    sendCustomerMessage(activeConversationId, draft, { attachments, replyTo: replyTo ?? undefined })
    stickToBottom.current = true
    setScrolledUp(false)
    setDraft('')
    setPendingFiles([])
    setReplyTo(null)
    setShowEmoji(false)
    setCustomerTyping(activeConversationId, false)
  }

  function onDraft(value: string) {
    setDraft(value)
    if (!activeConversationId) return
    setCustomerTyping(activeConversationId, value.trim().length > 0)
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      setCustomerTyping(activeConversationId, false)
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
    <MotionConfig reducedMotion="user">
    <div
      className={`lw-root ${state.config.position} ${lang === 'ur' ? 'ur' : ''}`}
      data-theme={prefs.dark ? 'dark' : 'light'}
      style={{ ['--lw-primary' as string]: state.config.primaryColor }}
      dir={lang === 'ur' ? 'rtl' : 'ltr'}
    >
      <AnimatePresence mode="wait" initial={false}>
      {open ? (
        <motion.section
          key="lw-panel"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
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
            <div className="lw-header-title">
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
              <button
                className="lw-icon-btn"
                type="button"
                aria-label={prefs.dark ? 'Switch to light theme' : 'Switch to dark theme'}
                onClick={() => updatePrefs({ dark: !prefs.dark })}
              >
                {prefs.dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button className="lw-icon-btn" type="button" aria-label={copy.closeChat} onClick={() => setOpen(false)}>
                <X size={18} />
              </button>
            </div>
          </header>

          {conversation?.handler === 'human' ? (
            <div className="lw-banner">{copy.teammateBanner(conversation.agentName ?? 'A teammate')}</div>
          ) : conversation?.escalationStep === 'requested' ? (
            <div className="lw-banner">{copy.requestSentBanner}</div>
          ) : null}
          {!officeOpen ? <div className="lw-banner">{copy.offline}</div> : null}
          {dragging ? <div className="lw-banner">{copy.dropFile}</div> : null}

          {!activeConversationId ? (
            <div className="lw-body lw-welcome">
              <h3>{copy.welcome(state.config.companyName)}</h3>
              <p>{lang === 'ur' ? URDU_GREETING : state.config.greeting}</p>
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
                    <Star size={18} fill={rating >= value ? 'currentColor' : 'none'} />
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
                  rateChat(activeConversationId, rating, comment)
                  setRatingDismissedFor(activeConversationId)
                }}
              >
                {copy.sendRating}
              </button>
              <button className="lw-skip" type="button" onClick={() => setRatingDismissedFor(activeConversationId)}>
                {copy.skipDetails}
              </button>
            </div>
          ) : (
            <>
              <div className="lw-body-wrap">
                <div className="lw-body" ref={scroller} onScroll={handleScroll}>
                {messages.map((message, index) => (
                  <Fragment key={message.id}>
                    {index === 0 || !isSameDay(messages[index - 1].createdAt, message.createdAt) ? (
                      <div className="lw-day">{formatDay(message.createdAt)}</div>
                    ) : null}
                    <Bubble
                      message={message}
                      copy={copy}
                      visit={conversation?.visit}
                      onBook={(propertyId, slot) => bookVisit(activeConversationId, propertyId, slot)}
                      replyLabel={copy.reply}
                      downloadLabel={copy.download}
                      onReply={() =>
                        setReplyTo({
                          id: message.id,
                          role: message.role,
                          text: message.text || message.attachments?.[0]?.name || 'Attachment',
                        })
                      }
                      onReact={(emoji) => addReaction(activeConversationId, message.id, emoji, 'customer')}
                    />
                  </Fragment>
                ))}
                <AnimatePresence initial={false}>
                  {activity ? (
                    <ActivityCard
                      key={activity.conversationId + activity.startedAt}
                      activity={activity}
                      elapsed={elapsed}
                      workingLabel={copy.botWorking}
                    />
                  ) : null}
                </AnimatePresence>
                <AnimatePresence>
                  {conversation?.agentTyping ? (
                    <motion.div
                      key="agent-typing"
                      initial={{ opacity: 0, y: 6, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.95 }}
                      transition={{ duration: 0.18 }}
                      className="lw-typing"
                      aria-label={copy.typing(conversation.agentName ?? 'Team member')}
                    >
                      <i />
                      <i />
                      <i />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                <AnimatePresence>
                  {showCapture ? (
                    <motion.div
                      key="lead-capture"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="lw-capture"
                    >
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
                          submitLeadCapture(activeConversationId, {
                            visitorName: name,
                            visitorEmail: email,
                            visitorPhone: phone,
                          })
                        }
                      >
                        {copy.saveDetails}
                      </button>
                      <button className="lw-skip" type="button" onClick={() => dismissLeadCapture(activeConversationId)}>
                        {copy.skipDetails}
                      </button>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
                </div>
                <AnimatePresence>
                  {scrolledUp ? (
                    <motion.button
                      key="jump-bottom"
                      type="button"
                      className="lw-jump"
                      initial={{ opacity: 0, scale: 0.85, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.85, y: 8 }}
                      transition={{ duration: 0.18 }}
                      onClick={() => jumpToBottom('smooth')}
                      aria-label="Scroll to latest message"
                    >
                      <ChevronDown size={20} />
                    </motion.button>
                  ) : null}
                </AnimatePresence>
              </div>
              {conversation?.handler !== 'human' ? (
                conversation?.escalationStep === 'requested' ? (
                  <p className="lw-footer-link" style={{ cursor: 'default', opacity: 0.85, fontSize: 12 }}>
                    {copy.humanRequestSent}
                  </p>
                ) : (
                  <button
                    className="lw-footer-link"
                    type="button"
                    onClick={() => activeConversationId && requestHuman(activeConversationId)}
                  >
                    {conversation?.escalationStep === 'collecting_query'
                      ? copy.sendToAdminNow
                      : copy.talkHuman}
                  </button>
                )
              ) : null}
              {replyTo ? (
                <div className="lw-replybar">
                  <span>
                    {copy.reply}: {replyTo.text}
                  </span>
                  <button type="button" onClick={() => setReplyTo(null)} aria-label={copy.cancelReply}>
                    <X size={14} />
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
                    <Send size={18} />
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
                  <Paperclip size={18} />
                </button>
                <button
                  className="lw-tool"
                  type="button"
                  aria-label={copy.emoji}
                  onClick={() => setShowEmoji((value) => !value)}
                >
                  <Smile size={18} />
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
                    <Send size={18} />
                  </button>
                ) : (
                  <button
                    className="lw-send"
                    type="button"
                    aria-label="Record voice message"
                    onClick={() => void recorder.start()}
                  >
                    <Mic size={18} />
                  </button>
                )}
              </form>
            </>
          )}
        </motion.section>
      ) : (
        <motion.div
          key="lw-closed"
          className="lw-closed"
          initial={{ opacity: 0, scale: 0.9, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 10 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          <AnimatePresence>
            {proactive ? (
              <motion.button
                key="lw-teaser"
                initial={{ opacity: 0, y: 8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.95 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="lw-teaser"
                type="button"
                onClick={() => setOpen(true)}
              >
                {copy.proactive}
              </motion.button>
            ) : null}
          </AnimatePresence>
          <motion.button
            whileTap={{ scale: 0.94 }}
            className="lw-bubble"
            type="button"
            aria-label={unread ? copy.openChatUnread(unread) : copy.openChat}
            onClick={() => setOpen(true)}
          >
            <img className="lw-bubble-logo" src={REM_LOGO} alt="" />
            {unread > 0 ? <span className="lw-unread">{unread}</span> : null}
          </motion.button>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
    </MotionConfig>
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
          placeholder="+971 50 000 0000"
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
    <motion.div
      className={`lw-msg ${message.role}`}
      initial={{ opacity: 0, y: 10, scale: message.role === 'system' ? 0.96 : 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="lw-bubble-msg">
        {message.replyTo ? <div className="lw-quote">{message.replyTo.text}</div> : null}
        {message.attachments?.map((file) => (
          <AttachmentView key={file.id} file={file} downloadLabel={downloadLabel} />
        ))}
        {message.text}
        {message.streaming ? '▍' : ''}
        {message.properties?.map((id, idx) => (
          <PropertyCard key={id} id={id} index={idx} copy={copy} visit={visit} onBook={onBook} />
        ))}
        {message.role !== 'system' ? (
          <span className="lw-meta">
            {formatTime(message.createdAt)}
            {message.role === 'customer' ? <Ticks status={message.status} /> : null}
          </span>
        ) : null}
        {message.reactions && Object.keys(message.reactions).length > 0 ? (
          <div className="lw-reactions">
            {Object.entries(message.reactions).map(([emoji, people]) => (
              <span key={emoji} className="lw-reaction-pill">
                {emoji} {people.length}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {message.role !== 'system' ? (
        <div className="lw-msg-actions">
          <button type="button" onClick={onReply}>
            <CornerUpLeft size={12} /> {replyLabel}
          </button>
          {CHAT_EMOJIS.slice(0, 3).map((emoji) => (
            <button key={emoji} type="button" onClick={() => onReact(emoji)} aria-label={`React ${emoji}`}>
              {emoji}
            </button>
          ))}
        </div>
      ) : null}
    </motion.div>
  )
}

function PropertyCard({
  id,
  index,
  copy,
  visit,
  onBook,
}: {
  id: string
  index: number
  copy: ReturnType<typeof t>
  visit?: SiteVisit | null
  onBook: (propertyId: string, slot: string) => void
}) {
  const [picking, setPicking] = useState(false)
  const property = findProperty(id)
  if (!property) return null
  return (
    <motion.div
      className="lw-property"
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.08, 0.24), ease: [0.22, 1, 0.36, 1] }}
    >
      <img className="lw-property-img" src={property.image} alt={property.imageAlt} />
      <div className="lw-property-body">
        <strong>{property.title}</strong>
        <b>{formatPrice(property.price)}</b>
        <span>
          {property.area} · {property.beds ? copy.beds(property.beds) : 'Studio'}
        </span>
        {visit?.propertyId === id ? (
          <em>
            <Check size={14} /> {copy.visitRequested}: {copy.slots[visit.slot] ?? visit.slot}
          </em>
        ) : picking ? (
          VISIT_SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => {
                onBook(id, slot)
                setPicking(false)
              }}
            >
              {copy.slots[slot] ?? slot}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setPicking(true)}>
            {copy.bookVisit}
          </button>
        )}
      </div>
    </motion.div>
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
      <FileText size={16} />
      <span>
        {file.name} · {formatBytes(file.size)} · {downloadLabel}
      </span>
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
  const [expanded, setExpanded] = useState(true)
  const total = activity.steps.length
  const doneCount = activity.steps.filter((step) => step.status === 'done').length
  const allDone = total > 0 && doneCount === total
  const activeStep = activity.steps.find((step) => step.status === 'active')
  const headline = allDone
    ? activity.steps[total - 1]?.label ?? workingLabel
    : activeStep?.label ?? workingLabel
  const stepNum = Math.min(total, doneCount + (allDone ? 0 : 1))
  const progress = total === 0 ? 0 : allDone ? 1 : (doneCount + 0.35) / total
  // Reveal steps progressively as each becomes active or completed (Gemini-style).
  const visibleSteps = activity.steps.filter((step) => step.status !== 'waiting')

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.97 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      className="lw-activity"
      aria-live="polite"
    >
      <button
        type="button"
        className="lw-activity-toggle"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
      >
        <motion.span
          className={`lw-sparkle ${allDone ? 'done' : ''}`}
          aria-hidden="true"
          animate={allDone ? { rotate: 0, scale: [1, 1.15, 1] } : { rotate: [0, 12, -10, 0] }}
          transition={
            allDone
              ? { duration: 0.32 }
              : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
          }
        >
          {allDone ? <Check size={13} strokeWidth={2.5} /> : <Sparkles size={13} />}
        </motion.span>

        <span className="lw-activity-ticker">
          <span className="lw-ticker-kicker">
            <span>{workingLabel}</span>
            <span>·</span>
            <span>
              {stepNum}/{total}
            </span>
          </span>
          <span className="lw-ticker-line">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={allDone ? 'done' : activeStep?.id ?? 'idle'}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className={allDone ? '' : 'lw-shimmer'}
                style={{ display: 'inline-block' }}
              >
                {headline}
              </motion.span>
            </AnimatePresence>
          </span>
        </span>

        <span className="lw-timer">{elapsed}s</span>
        <motion.span
          className="lw-chevron"
          animate={{ rotate: expanded ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          aria-hidden="true"
        >
          <ChevronDown size={16} />
        </motion.span>
      </button>

      <div className="lw-progress-track" aria-hidden="true">
        <motion.div
          className="lw-progress-bar"
          initial={{ scaleX: 0.08 }}
          animate={{ scaleX: progress }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>

      <AnimatePresence initial={false}>
        {expanded && visibleSteps.length > 0 ? (
          <motion.div
            key="trail"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div className="lw-trail">
              <AnimatePresence initial={false}>
                {visibleSteps.map((step) => (
                  <motion.div
                    key={step.id}
                    layout
                    initial={{ opacity: 0, y: 8, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: 'auto' }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className={`lw-step ${step.status}`}
                  >
                    <span className="lw-dot" aria-hidden="true">
                      {step.status === 'active' ? <span className="lw-step-ring" /> : null}
                      <AnimatePresence mode="wait" initial={false}>
                        {step.status === 'done' ? (
                          <motion.span
                            key="check"
                            initial={{ scale: 0, rotate: -35, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                            style={{ display: 'grid', placeItems: 'center' }}
                          >
                            <Check size={12} strokeWidth={2.5} />
                          </motion.span>
                        ) : (
                          <motion.span
                            key="dot"
                            className="lw-spinner-dot"
                            animate={{ scale: [0.8, 1.15, 0.8], opacity: [0.6, 1, 0.6] }}
                            transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                          />
                        )}
                      </AnimatePresence>
                    </span>
                    <span className={step.status === 'active' ? 'lw-shimmer' : ''}>
                      {step.label}
                    </span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  )
}
