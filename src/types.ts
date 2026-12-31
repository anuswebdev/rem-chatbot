export type LeadStage =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal'
  | 'won'
  | 'lost'

export type LeadScore = 'hot' | 'warm' | 'cold'

export type Handler = 'bot' | 'human'

export type MessageRole = 'customer' | 'bot' | 'agent' | 'system'

export type DeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed'

export type StepStatus = 'waiting' | 'active' | 'done'

export type WidgetLang = 'en' | 'ur'

export type AttentionReason =
  | 'human_requested'
  | 'upset'
  | 'ready_to_buy'
  | 'waiting_long'

export interface BotStep {
  id: string
  label: string
  status: StepStatus
}

export interface BotActivity {
  conversationId: string
  steps: BotStep[]
  startedAt: number
  currentStepIndex: number
}

export interface AttachmentMeta {
  id: string
  name: string
  mime: string
  size: number
  kind: 'image' | 'file' | 'audio'
}

export interface MessageReply {
  id: string
  role: MessageRole
  text: string
}

export interface Message {
  id: string
  conversationId: string
  role: MessageRole
  text: string
  createdAt: number
  status: DeliveryStatus
  agentName?: string
  streaming?: boolean
  attachments?: AttachmentMeta[]
  replyTo?: MessageReply
  reactions?: Record<string, string[]>
  whisper?: boolean
  properties?: string[]
}

export interface SendOptions {
  properties?: string[]
  attachments?: AttachmentMeta[]
  replyTo?: MessageReply
  whisper?: boolean
}

export interface PrivateNote {
  id: string
  text: string
  author: string
  createdAt: number
}

export interface LeadEvent {
  id: string
  text: string
  createdAt: number
}

export interface PageContext {
  url: string
  path: string
  title: string
  section: string
  timeOnSiteSec: number
  updatedAt: number
}

export interface CannedReply {
  id: string
  title: string
  text: string
  category: string
}

export interface LeadCaptureInput {
  visitorName?: string
  visitorEmail?: string
  visitorPhone?: string
  company?: string
}

export interface Conversation {
  id: string
  visitorId: string
  visitorName: string
  visitorEmail: string
  visitorPhone: string
  company: string
  lastMessage: string
  lastAt: number
  unreadAdmin: number
  unreadCustomer: number
  handler: Handler
  agentName: string | null
  needsAttention: boolean
  attentionReason: AttentionReason | null
  leadStage: LeadStage
  leadScore: LeadScore
  summary: string
  suggestedReplies: string[]
  notes: PrivateNote[]
  history: LeadEvent[]
  rating: number | null
  ratingComment: string
  customerTyping: boolean
  agentTyping: boolean
  botBusy: boolean
  resolved: boolean
  followUpAt: number | null
  followUpNote: string
  source: string
  leadCaptured: boolean
  captureDismissed: boolean
  waitingSince: number | null
  language: WidgetLang
  pageContext: PageContext
  tags: string[]
  assignedTo: string | null
  pinned?: boolean
  visit?: SiteVisit | null
  stageUpdatedAt?: number
  lostReason?: string
  estimatedValue?: number
  briefOverrides?: {
    area?: string
    beds?: string
    budget?: string
    type?: string
    timeline?: string
  }
  escalationStep?: 'none' | 'collecting_query' | 'requested'
  escalationQuery?: string
}

export interface SiteVisit {
  propertyId: string
  slot: string
  createdAt: number
}

export interface WidgetConfig {
  companyName: string
  productName: string
  greeting: string
  primaryColor: string
  accentColor: string
  logoText: string
  position: 'right' | 'left'
  officeOpenHour: number
  officeCloseHour: number
  officeDays: number[]
  proactiveDelaySec: number
  slaSeconds: number
  availability: 'online' | 'away'
  awayMessage: string
  typingPreview: boolean
}

export interface SupportState {
  conversations: Conversation[]
  messages: Record<string, Message[]>
  botActivity: Record<string, BotActivity | null>
  config: WidgetConfig
  agentName: string
  cannedReplies: CannedReply[]
  teammates: string[]
}

export interface VisitorSession {
  visitorId: string
  conversationId: string
  name: string
}
