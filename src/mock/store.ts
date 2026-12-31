import { messagePreview, stageLabel, uid } from '../lib/format'
import { URDU_GREETING } from '../lib/i18n'
import { emptyPageContext, readPageContext } from '../lib/pageContext'
import { findProperty, matchFromText, propertyPlan } from '../lib/properties'
import type {
  AttentionReason,
  Conversation,
  LeadCaptureInput,
  LeadScore,
  LeadStage,
  Message,
  PageContext,
  SendOptions,
  SupportState,
  VisitorSession,
  WidgetConfig,
  WidgetLang,
} from '../types'
import {
  askQueryPlan,
  classify,
  escalateToAdminPlan,
  isProblemSolved,
  isStillWantHuman,
  localizePlan,
  resolvedAfterQueryPlan,
  stepsFromLabels,
  stillNeedAdminSuffix,
} from './intents'
import { createSeedState, defaultCannedReplies, defaultConfig } from './seed'

const STORAGE_KEY = 'rem-support-v5'
// Data from the software-themed demo. It is read once and never changed.
const OLD_STORAGE_KEY = 'lumen-support-v4'
const OLD_GREETING = 'Hi there. I can help with REM plans, a demo, or setup. What do you need today?'
// Old key name, kept so returning visitors stay in their chat.
const SESSION_KEY = 'lumen-visitor-session'
const CHANNEL_NAME = 'rem-support'

type Listener = () => void

const listeners = new Set<Listener>()
const controllers = new Map<string, AbortController>()

// Must be defined before loadState() runs below.
const OLD_DEMO_FOLLOW_UPS = ['Today', 'Today, 16:30', 'Tomorrow, 11:00', 'Today, 17:00', 'Next Monday', 'In 90 days']

let state: SupportState = loadState(true)
persist()
let channel: BroadcastChannel | null = null

function withBrandConfig(config?: Partial<WidgetConfig>): WidgetConfig {
  const merged = { ...defaultConfig, ...config }
  if (merged.greeting === OLD_GREETING) merged.greeting = defaultConfig.greeting
  if (merged.primaryColor === '#3e7dbf') merged.primaryColor = defaultConfig.primaryColor
  const stale =
    merged.companyName === 'Lumen CRM' ||
    merged.productName === 'Lumen Assist' ||
    merged.primaryColor === '#0f6e6b'
  if (!stale) return merged
  return {
    ...merged,
    companyName: defaultConfig.companyName,
    productName: defaultConfig.productName,
    greeting: defaultConfig.greeting,
    primaryColor: defaultConfig.primaryColor,
    accentColor: defaultConfig.accentColor,
    logoText: defaultConfig.logoText,
  }
}

function loadState(freshBoot = false): SupportState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return loadOldState() ?? createSeedState()
    const parsed = JSON.parse(raw) as SupportState
    if (!parsed?.conversations || !parsed?.messages) return createSeedState()
    const seed = createSeedState()
    const messages = freshBoot
      ? Object.fromEntries(
          Object.entries(parsed.messages).map(([id, list]) => [
            id,
            list.filter((item) => !(item.streaming && !item.text)),
          ]),
        )
      : parsed.messages
    return {
      ...seed,
      ...parsed,
      messages,
      // On page refresh no async runBot loop is alive, so clear stale busy/activity flags.
      botActivity: freshBoot ? {} : (parsed.botActivity ?? {}),
      config: withBrandConfig(parsed.config),
      cannedReplies: parsed.cannedReplies?.length ? parsed.cannedReplies : defaultCannedReplies,
      teammates: parsed.teammates?.length ? parsed.teammates : seed.teammates,
      conversations: parsed.conversations.map((item) =>
        normalizeConversation(freshBoot ? { ...item, botBusy: false } : item),
      ),
    }
  } catch {
    return createSeedState()
  }
}

/** Swaps the old software sample leads for property ones and keeps everything the team added. */
function loadOldState(): SupportState | null {
  const raw = localStorage.getItem(OLD_STORAGE_KEY)
  if (!raw) return null
  const old = JSON.parse(raw) as SupportState
  if (!old?.conversations || !old?.messages) return null
  const seed = createSeedState()
  const isSample = (id: string) => seed.conversations.some((item) => item.id === id)
  const own = old.conversations
    .filter((item) => !isSample(item.id))
    .map((item) => normalizeConversation(migrateFollowUp(item)))
  const ownMessages = Object.fromEntries(
    own.map(({ id }) => [
      id,
      (old.messages[id] ?? []).map((item) => ({
        ...item,
        text: item.text.replaceAll('Lumen Assist', 'REM Assist'),
      })),
    ]),
  )
  const ownReplies = (old.cannedReplies ?? []).filter(
    (item) => !defaultCannedReplies.some((reply) => reply.id === item.id),
  )
  return {
    ...seed,
    config: withBrandConfig(old.config),
    agentName: old.agentName || seed.agentName,
    teammates: old.teammates?.length ? old.teammates : seed.teammates,
    cannedReplies: [...defaultCannedReplies, ...ownReplies],
    conversations: [...own, ...seed.conversations],
    messages: { ...seed.messages, ...ownMessages },
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function emit(broadcast = true, save = true) {
  // A new reference tells React that the state changed.
  state = { ...state }
  if (save) persist()
  listeners.forEach((listener) => listener())
  if (broadcast) {
    getChannel()?.postMessage({ type: 'sync' })
  }
}

function getChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.onmessage = (event: MessageEvent<{ type: string; conversationId?: string }>) => {
      if (event.data?.type === 'abort' && event.data.conversationId) {
        controllers.get(event.data.conversationId)?.abort()
        controllers.delete(event.data.conversationId)
      }
      state = loadState()
      listeners.forEach((listener) => listener())
    }
  }
  return channel
}

if (typeof window !== 'undefined') {
  getChannel()
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
      state = loadState()
      listeners.forEach((listener) => listener())
    }
  })
}

function cloneState(): SupportState {
  return structuredClone(state)
}

function findConversation(id: string): Conversation | undefined {
  return state.conversations.find((item) => item.id === id)
}

function touchConversation(conversation: Conversation, lastMessage: string) {
  conversation.lastMessage = lastMessage
  conversation.lastAt = Date.now()
}

function pushMessage(message: Message) {
  const list = state.messages[message.conversationId] ?? []
  state.messages[message.conversationId] = [...list, message]
}

function replaceMessage(conversationId: string, messageId: string, patch: Partial<Message>) {
  const list = state.messages[conversationId] ?? []
  state.messages[conversationId] = list.map((item) =>
    item.id === messageId ? { ...item, ...patch } : item,
  )
}

function addHistory(conversation: Conversation, text: string) {
  conversation.history = [
    ...conversation.history,
    { id: uid('h'), text, createdAt: Date.now() },
  ]
}

// Follow-ups used to be free text. Text the team typed is kept as the note.
function migrateFollowUp(conversation: Conversation & { nextFollowUp?: string }): Conversation {
  if (conversation.followUpAt !== undefined) return conversation
  const { nextFollowUp = '', ...rest } = conversation
  const custom = nextFollowUp && !OLD_DEMO_FOLLOW_UPS.includes(nextFollowUp)
  return {
    ...rest,
    followUpAt: null,
    followUpNote: custom ? nextFollowUp : '',
  }
}

function normalizeConversation(conversation: Conversation): Conversation {
  return {
    ...conversation,
    leadCaptured:
      conversation.leadCaptured ??
      Boolean(conversation.visitorEmail || conversation.visitorPhone || conversation.company),
    captureDismissed: conversation.captureDismissed ?? false,
    waitingSince: conversation.waitingSince ?? null,
    language: conversation.language ?? 'en',
    pageContext: conversation.pageContext ?? emptyPageContext(),
    tags: conversation.tags ?? [],
    assignedTo: conversation.assignedTo ?? null,
    stageUpdatedAt: conversation.stageUpdatedAt ?? conversation.history.at(-1)?.createdAt ?? conversation.lastAt,
    escalationStep:
      conversation.escalationStep ??
      (conversation.attentionReason === 'human_requested' && conversation.handler === 'bot' ? 'requested' : 'none'),
  }
}

export function waitingMs(conversation: Conversation, now = Date.now()): number {
  if (!conversation.waitingSince || conversation.resolved) return 0
  return Math.max(0, now - conversation.waitingSince)
}

export function isSlaBreached(conversation: Conversation, now = Date.now()): boolean {
  return waitingMs(conversation, now) >= state.config.slaSeconds * 1000
}

export function needsAttentionNow(conversation: Conversation, now = Date.now()): boolean {
  return conversation.needsAttention || isSlaBreached(conversation, now)
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => resolve(), ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export function getState(): SupportState {
  return state
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getVisitorSession(): VisitorSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as VisitorSession) : null
  } catch {
    return null
  }
}

function saveVisitorSession(session: VisitorSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function startVisitorChat(
  name: string,
  details: LeadCaptureInput = {},
  language: WidgetLang = 'en',
): VisitorSession {
  const existing = getVisitorSession()
  const pageContext = typeof window === 'undefined' ? emptyPageContext() : readPageContext()
  if (existing) {
    const conversation = findConversation(existing.conversationId)
    if (conversation) {
      conversation.visitorName = name || conversation.visitorName
      conversation.language = language
      conversation.pageContext = pageContext
      applyLeadDetails(conversation, details)
      emit()
      return { ...existing, name: conversation.visitorName }
    }
  }

  const visitorId = existing?.visitorId ?? uid('v')
  const conversation = createConversation(visitorId, name, details, language, pageContext)
  const session = { visitorId, conversationId: conversation.id, name: conversation.visitorName }
  saveVisitorSession(session)
  emit()
  return session
}

export function createConversation(
  visitorId: string,
  name: string,
  details: LeadCaptureInput,
  language: WidgetLang,
  pageContext: PageContext,
): Conversation {
  const conversationId = uid('c')
  const conversation: Conversation = {
    id: conversationId,
    visitorId,
    visitorName: name.trim() || details.visitorName?.trim() || 'Website visitor',
    visitorEmail: details.visitorEmail?.trim() ?? '',
    visitorPhone: details.visitorPhone?.trim() ?? '',
    company: details.company?.trim() ?? '',
    lastMessage: 'Chat started',
    lastAt: Date.now(),
    unreadAdmin: 0,
    unreadCustomer: 0,
    handler: 'bot',
    agentName: null,
    needsAttention: false,
    attentionReason: null,
    leadStage: 'new',
    leadScore: 'warm',
    summary: 'New website visitor started a chat.',
    suggestedReplies: [
      'Hi, this is Sara from the REM team. How can I help?',
      'Which area and how many bedrooms do you have in mind?',
    ],
    notes: [],
    history: [{ id: uid('h'), text: 'Lead created from website chat', createdAt: Date.now() }],
    rating: null,
    ratingComment: '',
    customerTyping: false,
    agentTyping: false,
    botBusy: false,
    resolved: false,
    followUpAt: null,
    followUpNote: '',
    source: `Website / ${pageContext.section}`,
    leadCaptured: Boolean(details.visitorEmail || details.visitorPhone || details.company),
    captureDismissed: false,
    waitingSince: null,
    language,
    pageContext,
    tags: [],
    assignedTo: null,
    stageUpdatedAt: Date.now(),
  }

  state.conversations = [conversation, ...state.conversations]
  state.messages[conversationId] = [
    {
      id: uid('m'),
      conversationId,
      role: 'bot',
      text:
        language === 'ur'
          ? URDU_GREETING
          : state.config.greeting,
      createdAt: Date.now(),
      status: 'delivered',
    },
  ]
  emit()
  return conversation
}

export function sendCustomerMessage(conversationId: string, text: string, options: SendOptions = {}) {
  const conversation = findConversation(conversationId)
  const trimmed = text.trim()
  const attachments = options.attachments ?? []
  if (!conversation || (!trimmed && attachments.length === 0)) return

  const preview = messagePreview({ text: trimmed, attachments })
  conversation.customerTyping = false
  conversation.resolved = false
  conversation.unreadAdmin += 1
  conversation.waitingSince = Date.now()
  if (conversation.visitorId === getVisitorSession()?.visitorId) {
    conversation.pageContext = readPageContext()
  }
  touchConversation(conversation, preview)
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'customer',
    text: trimmed,
    createdAt: Date.now(),
    status: 'delivered',
    attachments,
    replyTo: options.replyTo,
  })
  if (conversation.handler === 'bot' && classify(trimmed).attention === 'human_requested') {
    conversation.needsAttention = true
    conversation.attentionReason = 'human_requested'
  }
  emit()

  if (conversation.handler === 'human') {
    conversation.needsAttention = true
    conversation.attentionReason = conversation.attentionReason ?? 'waiting_long'
    const { availability, awayMessage } = state.config
    const recent = (state.messages[conversationId] ?? []).slice(-6)
    if (availability === 'away' && !recent.some((item) => item.text === awayMessage)) {
      pushMessage({
        id: uid('m'),
        conversationId,
        role: 'bot',
        text: awayMessage,
        createdAt: Date.now(),
        status: 'delivered',
      })
      conversation.unreadCustomer += 1
    }
    emit()
    return
  }

  const botText =
    trimmed ||
    (conversation.language === 'ur'
      ? 'میں نے ایک فائل بھیجی ہے۔'
      : attachments[0]?.kind === 'audio'
        ? 'I sent a voice message.'
        : 'I sent a file for you to review.')
  if (conversation.botBusy) return
  void runBot(conversationId, botText)
}

async function runBot(conversationId: string, text: string) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.handler !== 'bot' || conversation.botBusy) return

  controllers.get(conversationId)?.abort()
  const controller = new AbortController()
  controllers.set(conversationId, controller)

  const intent = classify(text)
  const currentStep = conversation.escalationStep ?? 'none'
  let plan: ReturnType<typeof localizePlan>
  let properties: string[] | undefined
  let nextEscalationStep: 'none' | 'collecting_query' | 'requested' = currentStep
  let nextEscalationQuery: string | undefined = conversation.escalationQuery
  let justEscalated = false

  if (currentStep === 'collecting_query') {
    if (isProblemSolved(text)) {
      plan = resolvedAfterQueryPlan(conversation.language)
      nextEscalationStep = 'none'
    } else if (isStillWantHuman(text) || intent.intent === 'human') {
      const capturedQuery = conversation.escalationQuery?.trim() || (intent.intent === 'human' && !isStillWantHuman(text) ? text : '')
      plan = escalateToAdminPlan(conversation.language, capturedQuery)
      nextEscalationStep = 'requested'
      nextEscalationQuery = capturedQuery || undefined
      justEscalated = true
    } else {
      const match = intent.intent === 'process' ? null : matchFromText(text)
      const canSolve = Boolean(match) || ['pricing', 'visit', 'process', 'hours'].includes(intent.intent)
      if (canSolve) {
        const base = match ? propertyPlan(match, conversation.language) : localizePlan(intent, conversation.language)
        plan = {
          ...base,
          reply: `${base.reply}${stillNeedAdminSuffix(conversation.language)}`,
        }
        properties = match?.map((item) => item.property.id)
        nextEscalationStep = 'collecting_query'
        nextEscalationQuery = text.trim()
      } else {
        plan = escalateToAdminPlan(conversation.language, text)
        nextEscalationStep = 'requested'
        nextEscalationQuery = text.trim()
        justEscalated = true
      }
    }
  } else if (currentStep === 'requested' && intent.intent === 'human') {
    plan = {
      intent: 'human',
      steps:
        conversation.language === 'ur'
          ? ['درخواست کی حالت چیک کر رہے ہیں', 'جواب لکھ رہے ہیں']
          : ['Checking request status', 'Writing a reply'],
      reply:
        conversation.language === 'ur'
          ? 'آپ کی درخواست پہلے ہی ایڈمن کو بھیج دی گئی ہے۔ ٹیم کا فرد جلد اس چیٹ میں شامل ہو جائے گا۔'
          : 'Your request is already with our admin team. A human teammate will join and take over shortly.',
      summaryHint: conversation.summary.replace(/^[^:]+:\s*/, '') || 'Waiting for a human teammate.',
      suggestedReplies: conversation.suggestedReplies,
      attention: 'human_requested',
    }
  } else if (intent.intent === 'human') {
    // First collect the client's query before escalating to the admin.
    plan = askQueryPlan(conversation.language)
    nextEscalationStep = 'collecting_query'
  } else {
    const urgent = intent.attention === 'upset'
    const match = urgent || intent.intent === 'process' ? null : matchFromText(text)
    plan = match ? propertyPlan(match, conversation.language) : localizePlan(intent, conversation.language)
    properties = match?.map((item) => item.property.id)
  }

  if (justEscalated && state.config.availability === 'away') {
    plan = {
      ...plan,
      reply: `${plan.reply}\n\n${state.config.awayMessage}`,
    }
  }
  conversation.botBusy = true
  state.botActivity[conversationId] = {
    conversationId,
    steps: stepsFromLabels(plan.steps),
    startedAt: Date.now(),
    currentStepIndex: 0,
  }
  emit()

  try {
    for (let index = 0; index < plan.steps.length; index += 1) {
      const activity = state.botActivity[conversationId]
      const live = findConversation(conversationId)
      if (!activity || !live || live.handler !== 'bot') {
        throw new DOMException('Aborted', 'AbortError')
      }
      activity.currentStepIndex = index
      activity.steps = activity.steps.map((step, stepIndex) => ({
        ...step,
        status: stepIndex < index ? 'done' : stepIndex === index ? 'active' : 'waiting',
      }))
      emit()
      await wait(1500 + index * 200, controller.signal)
    }

    const activity = state.botActivity[conversationId]
    if (activity) {
      activity.currentStepIndex = activity.steps.length
      activity.steps = activity.steps.map((step) => ({ ...step, status: 'done' }))
      emit()
      await wait(420, controller.signal)
    }

    const messageId = uid('m')
    state.botActivity[conversationId] = null
    pushMessage({
      id: messageId,
      conversationId,
      role: 'bot',
      text: '',
      createdAt: Date.now(),
      status: 'sending',
      streaming: true,
    })
    emit()

    const words = plan.reply.split(' ')
    let built = ''
    for (let index = 0; index < words.length; index += 3) {
      const live = findConversation(conversationId)
      if (!live || live.handler !== 'bot') {
        throw new DOMException('Aborted', 'AbortError')
      }
      built = words.slice(0, index + 3).join(' ')
      replaceMessage(conversationId, messageId, { text: built, streaming: true })
      emit()
      await wait(45, controller.signal)
    }

    replaceMessage(conversationId, messageId, {
      text: plan.reply,
      streaming: false,
      status: 'delivered',
      properties,
    })

    const live = findConversation(conversationId)
    if (live) {
      live.botBusy = false
      live.unreadCustomer += 1
      live.escalationStep = nextEscalationStep
      if (nextEscalationQuery !== undefined) live.escalationQuery = nextEscalationQuery
      live.summary = `${live.visitorName}: ${plan.summaryHint}`
      live.suggestedReplies = plan.suggestedReplies
      if (plan.nextStage && live.leadStage === 'new') live.leadStage = plan.nextStage
      else if (plan.nextStage === 'qualified') live.leadStage = 'qualified'
      if (plan.nextScore) live.leadScore = plan.nextScore
      if (plan.attention) {
        live.needsAttention = true
        // A pending request for a person stays until someone takes over.
        if (live.attentionReason !== 'human_requested') live.attentionReason = plan.attention
      }
      if (justEscalated) {
        live.waitingSince = Date.now()
        live.unreadAdmin += 1
        pushMessage({
          id: uid('m'),
          conversationId,
          role: 'system',
          text:
            live.language === 'ur'
              ? 'ایڈمن کو نوٹیفکیشن بھیج دیا گیا ہے — ٹیم کا فرد جلد شامل ہوگا۔'
              : 'Request sent to admin. Waiting for a team member to take over.',
          createdAt: Date.now(),
          status: 'delivered',
        })
        addHistory(
          live,
          nextEscalationQuery
            ? `Requested human agent — query: "${nextEscalationQuery.slice(0, 120)}"`
            : 'Requested human agent from website chat',
        )
      } else {
        live.waitingSince = null
      }
      touchConversation(live, plan.reply)
      if (plan.intent === 'visit' || plan.intent === 'pricing') {
        addHistory(live, plan.intent === 'visit' ? 'Asked about a site visit' : 'Asked about prices')
      }
    }
    state.botActivity[conversationId] = null
    emit()
  } catch (error) {
    const live = findConversation(conversationId)
    if (live) live.botBusy = false
    state.botActivity[conversationId] = null
    const list = state.messages[conversationId] ?? []
    state.messages[conversationId] = list.filter((item) => !(item.streaming && !item.text))
    emit()
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      console.error(error)
    }
  } finally {
    if (controllers.get(conversationId) === controller) {
      controllers.delete(conversationId)
    }
    const live = findConversation(conversationId)
    const list = state.messages[conversationId] ?? []
    const last = list[list.length - 1]
    if (live?.handler === 'bot' && !live.botBusy && last?.role === 'customer') {
      const followUp =
        last.text ||
        (live.language === 'ur' ? 'میں نے ایک فائل بھیجی ہے۔' : 'I sent a file for you to review.')
      void runBot(conversationId, followUp)
    }
  }
}

export function sendAgentMessage(conversationId: string, text: string, options: SendOptions = {}) {
  const conversation = findConversation(conversationId)
  const trimmed = text.trim()
  const attachments = options.attachments ?? []
  const properties = options.properties
  const empty = !trimmed && attachments.length === 0 && !properties?.length
  if (!conversation || empty || conversation.handler !== 'human') return

  const whisper = Boolean(options.whisper)
  conversation.agentTyping = false
  if (!whisper) {
    conversation.needsAttention = false
    conversation.attentionReason = null
    conversation.waitingSince = null
    conversation.unreadCustomer += 1
    touchConversation(conversation, messagePreview({ text: trimmed, attachments, properties }))
  }
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'agent',
    text: trimmed,
    createdAt: Date.now(),
    status: 'delivered',
    agentName: conversation.agentName ?? state.agentName,
    attachments,
    replyTo: options.replyTo,
    whisper,
    properties,
  })
  emit()
}

export function addReaction(conversationId: string, messageId: string, emoji: string, actor: string) {
  const list = state.messages[conversationId] ?? []
  state.messages[conversationId] = list.map((message) => {
    if (message.id !== messageId) return message
    const reactions = { ...(message.reactions ?? {}) }
    const people = new Set(reactions[emoji] ?? [])
    if (people.has(actor)) people.delete(actor)
    else people.add(actor)
    if (people.size === 0) delete reactions[emoji]
    else reactions[emoji] = [...people]
    return { ...message, reactions }
  })
  emit()
}

export function setConversationTags(conversationId: string, tags: string[]) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.tags = tags
  emit()
}

export function assignConversation(conversationId: string, teammate: string | null) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.assignedTo = teammate
  addHistory(conversation, teammate ? `Assigned to ${teammate}` : 'Assignment cleared')
  emit()
}

export function takeOver(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return

  controllers.get(conversationId)?.abort()
  controllers.delete(conversationId)
  getChannel()?.postMessage({ type: 'abort', conversationId })

  conversation.handler = 'human'
  conversation.agentName = state.agentName
  conversation.botBusy = false
  conversation.needsAttention = false
  conversation.attentionReason = null
  conversation.waitingSince = null
  conversation.escalationStep = 'none'
  conversation.agentTyping = false
  state.botActivity[conversationId] = null

  const list = state.messages[conversationId] ?? []
  state.messages[conversationId] = list
    .filter((item) => !(item.streaming && item.role === 'bot'))
    .concat({
      id: uid('m'),
      conversationId,
      role: 'system',
      text: `${state.agentName} from our team joined the chat.`,
      createdAt: Date.now(),
      status: 'delivered',
    })
  addHistory(conversation, `${state.agentName} took over from the bot`)
  if (conversation.leadStage === 'new') conversation.leadStage = 'contacted'
  touchConversation(conversation, `${state.agentName} joined the chat`)
  emit()
}

export function handBack(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return

  conversation.handler = 'bot'
  conversation.agentName = null
  conversation.agentTyping = false
  conversation.escalationStep = 'none'
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'system',
    text: 'REM Assist is back and will continue helping you.',
    createdAt: Date.now(),
    status: 'delivered',
  })
  addHistory(conversation, 'Chat handed back to the bot')
  touchConversation(conversation, 'REM Assist is back')
  emit()
}

export function requestHuman(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.escalationStep === 'requested') return
  const text =
    conversation.escalationStep === 'collecting_query'
      ? conversation.language === 'ur'
        ? 'براہِ کرم ابھی ایڈمن سے ملا دیں۔'
        : 'Please connect me with an admin now.'
      : conversation.language === 'ur'
        ? 'میں کسی شخص سے بات کرنا چاہتا ہوں۔'
        : 'I would like to talk to a person, please.'
  sendCustomerMessage(conversationId, text)
}

function applyLeadDetails(conversation: Conversation, details: LeadCaptureInput) {
  if (details.visitorName?.trim()) conversation.visitorName = details.visitorName.trim()
  if (details.visitorEmail?.trim()) conversation.visitorEmail = details.visitorEmail.trim()
  if (details.visitorPhone?.trim()) conversation.visitorPhone = details.visitorPhone.trim()
  if (details.company?.trim()) conversation.company = details.company.trim()
  if (conversation.visitorEmail || conversation.visitorPhone || conversation.company) {
    conversation.leadCaptured = true
    conversation.captureDismissed = false
  }
}

export function submitLeadCapture(conversationId: string, details: LeadCaptureInput) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  applyLeadDetails(conversation, details)
  if (!conversation.leadCaptured) return
  addHistory(conversation, 'Visitor shared contact details')
  if (conversation.leadStage === 'new') conversation.leadStage = 'contacted'
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'system',
    text:
      conversation.language === 'ur'
        ? 'شکریہ۔ آپ کی تفصیل ہماری ٹیم کے پاس محفوظ ہو گئی ہے۔'
        : 'Thanks. Your details are saved for our team.',
    createdAt: Date.now(),
    status: 'delivered',
  })
  emit()
}

export function dismissLeadCapture(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.captureDismissed = true
  emit()
}

export function updatePageContext(conversationId: string, pageContext: PageContext = readPageContext()) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.pageContext = pageContext
  emit(true, true)
}

export function setConversationLanguage(conversationId: string, language: WidgetLang) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.language = language
  emit()
}

export function flagWaitingConversations(now = Date.now()) {
  let changed = false
  for (const conversation of state.conversations) {
    if (isSlaBreached(conversation, now) && (!conversation.needsAttention || conversation.attentionReason == null)) {
      conversation.needsAttention = true
      conversation.attentionReason = conversation.attentionReason ?? 'waiting_long'
      changed = true
    }
  }
  if (changed) emit()
}

export function addCannedReply(title: string, text: string, category: string) {
  const trimmedTitle = title.trim()
  const trimmedText = text.trim()
  if (!trimmedTitle || !trimmedText) return
  state.cannedReplies = [
    {
      id: uid('cr'),
      title: trimmedTitle,
      text: trimmedText,
      category: category.trim() || 'General',
    },
    ...state.cannedReplies,
  ]
  emit()
}

export function deleteCannedReply(id: string) {
  state.cannedReplies = state.cannedReplies.filter((item) => item.id !== id)
  emit()
}

export function setCustomerTyping(conversationId: string, typing: boolean) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.customerTyping === typing) return
  conversation.customerTyping = typing
  emit()
}

export function setAgentTyping(conversationId: string, typing: boolean) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.agentTyping === typing) return
  conversation.agentTyping = typing
  emit()
}

export function markAdminRead(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  const list = state.messages[conversationId] ?? []
  const stale = list.some((item) => item.role === 'customer' && item.status !== 'read')
  if (!stale && conversation.unreadAdmin === 0) return
  conversation.unreadAdmin = 0
  state.messages[conversationId] = list.map((item) =>
    item.role === 'customer' ? { ...item, status: 'read' } : item,
  )
  emit()
}

export function markCustomerRead(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  const list = state.messages[conversationId] ?? []
  const stale = list.some(
    (item) => (item.role === 'bot' || item.role === 'agent') && !item.streaming && item.status !== 'read',
  )
  if (!stale && conversation.unreadCustomer === 0) return
  conversation.unreadCustomer = 0
  state.messages[conversationId] = list.map((item) =>
    item.role === 'bot' || item.role === 'agent' ? { ...item, status: 'read' } : item,
  )
  emit()
}

export function addNote(conversationId: string, text: string) {
  const conversation = findConversation(conversationId)
  const trimmed = text.trim()
  if (!conversation || !trimmed) return
  conversation.notes = [
    {
      id: uid('n'),
      text: trimmed,
      author: state.agentName,
      createdAt: Date.now(),
    },
    ...conversation.notes,
  ]
  emit()
}

export function setLeadStage(conversationId: string, stage: LeadStage, restoredAt?: number) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.leadStage === stage) return
  conversation.leadStage = stage
  if (stage !== 'lost') conversation.lostReason = undefined
  conversation.stageUpdatedAt = restoredAt ?? Date.now()
  addHistory(
    conversation,
    restoredAt != null ? `Stage restored to ${stageLabel(stage)}` : `Stage set to ${stageLabel(stage)}`,
  )
  emit()
}

export function setLostReason(conversationId: string, reason: string) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.lostReason === reason) return
  conversation.lostReason = reason
  addHistory(conversation, `Lost reason: ${reason}`)
  emit()
}

/** A lead from a call or a visit: it has no website chat behind it. */
export function addManualLead(input: {
  name: string
  phone: string
  email: string
  source: string
  value?: number
  note: string
}) {
  const { id } = createConversation(
    uid('manual'),
    input.name,
    { visitorPhone: input.phone, visitorEmail: input.email },
    'en',
    emptyPageContext(),
  )
  const conversation = findConversation(id)
  if (!conversation) return
  Object.assign(conversation, {
    handler: 'human',
    agentName: state.agentName,
    assignedTo: state.agentName,
    source: input.source,
    estimatedValue: input.value,
    summary: input.note.trim() || `Added by hand from: ${input.source}.`,
    suggestedReplies: [],
    lastMessage: 'Added by the team',
    leadCaptured: true,
  })
  conversation.history = [{ id: uid('h'), text: `Lead added by ${state.agentName} (${input.source})`, createdAt: Date.now() }]
  state.messages[id] = [
    {
      id: uid('m'),
      conversationId: id,
      role: 'system',
      text: 'Added by the team. There is no website chat for this lead.',
      createdAt: Date.now(),
      status: 'delivered',
    },
  ]
  emit()
}

export function updateBriefField(
  conversationId: string,
  field: 'area' | 'beds' | 'budget' | 'type' | 'timeline',
  value: string,
) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  const next = { ...(conversation.briefOverrides ?? {}) }
  const trimmed = value.trim()
  if (trimmed) next[field] = trimmed
  else delete next[field]
  conversation.briefOverrides = next
  emit()
}

export function setEstimatedValue(conversationId: string, value: number | undefined) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.estimatedValue = value && value > 0 ? Math.round(value) : undefined
  emit()
}

export function setLeadScore(conversationId: string, score: LeadScore) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.leadScore = score
  emit()
}

export function updateLeadField(
  conversationId: string,
  field: 'visitorEmail' | 'visitorPhone' | 'company' | 'visitorName',
  value: string,
) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation[field] = value
  emit()
}

export function setFollowUp(conversationId: string, at: number | null, note: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  if (conversation.followUpAt !== at) {
    addHistory(conversation, at == null ? 'Follow-up removed' : `Follow-up set for ${new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`)
  }
  conversation.followUpAt = at
  conversation.followUpNote = note.trim()
  emit()
}

export function completeFollowUp(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation || conversation.followUpAt == null) return
  const note = conversation.followUpNote
  conversation.followUpAt = null
  conversation.followUpNote = ''
  addHistory(conversation, note ? `Follow-up done: ${note}` : 'Follow-up done')
  emit()
}

export function resolveChat(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.resolved = true
  conversation.needsAttention = false
  conversation.attentionReason = null
  addHistory(conversation, 'Chat marked as resolved')
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'system',
    text: 'This chat was marked as resolved. You can rate the conversation.',
    createdAt: Date.now(),
    status: 'delivered',
  })
  emit()
}

export function rateChat(conversationId: string, rating: number, comment: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.rating = rating
  conversation.ratingComment = comment
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'system',
    text: `${conversation.visitorName} rated this chat ${rating} star${rating === 1 ? '' : 's'}.`,
    createdAt: Date.now(),
    status: 'delivered',
  })
  emit()
}

export function togglePin(conversationId: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.pinned = !conversation.pinned
  emit()
}

export function bookVisit(conversationId: string, propertyId: string, slot: string) {
  const conversation = findConversation(conversationId)
  const property = findProperty(propertyId)
  if (!conversation || !property) return
  conversation.visit = { propertyId, slot, createdAt: Date.now() }
  conversation.leadStage = conversation.leadStage === 'won' ? 'won' : 'qualified'
  conversation.leadScore = 'hot'
  conversation.needsAttention = true
  if (conversation.attentionReason !== 'human_requested') conversation.attentionReason = 'ready_to_buy'
  conversation.unreadAdmin += 1
  addHistory(conversation, `Site visit requested: ${property.title}, ${slot}`)
  pushMessage({
    id: uid('m'),
    conversationId,
    role: 'system',
    text: `Site visit requested: ${property.title}, ${slot}. Our team will confirm it.`,
    createdAt: Date.now(),
    status: 'delivered',
  })
  touchConversation(conversation, `Visit requested: ${slot}`)
  emit()
}

export function inviteVisitor(conversationId: string, text: string) {
  const conversation = findConversation(conversationId)
  if (!conversation) return
  conversation.resolved = false
  if (conversation.handler !== 'human') takeOver(conversationId)
  sendAgentMessage(conversationId, text)
}

export function setAgentName(name: string) {
  state.agentName = name
  emit()
}

export function addTeammate(name: string) {
  const trimmed = name.trim()
  if (!trimmed || state.teammates.includes(trimmed)) return
  state.teammates = [...state.teammates, trimmed]
  emit()
}

export function removeTeammate(name: string) {
  state.teammates = state.teammates.filter((item) => item !== name)
  for (const conversation of state.conversations) {
    if (conversation.assignedTo === name) conversation.assignedTo = null
  }
  emit()
}

export function updateConfig(patch: Partial<WidgetConfig>) {
  state.config = { ...state.config, ...patch }
  emit()
}

export function resetDemo() {
  controllers.forEach((controller) => controller.abort())
  controllers.clear()
  state = createSeedState()
  localStorage.removeItem(SESSION_KEY)
  emit()
}

export function snapshot(): SupportState {
  return cloneState()
}

export type { AttentionReason }
