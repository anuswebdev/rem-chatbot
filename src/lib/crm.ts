import { formatPrice, PROPERTIES, rankProperties } from './properties'
import { isSlaBreached } from '../mock/store'
import type { Conversation, LeadStage, Message } from '../types'

export const ACTIVE_STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal']
export const FUNNEL_STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won']

export interface BuyerBrief {
  area: string | null
  beds: string | null
  budget: number | null
  budgetLabel: string | null
  type: string | null
  timeline: string | null
  goldenVisa: boolean
  topMatchTitle: string | null
  topMatchScore: number | null
  source: 'chat'
}

export interface NextBestAction {
  id: 'takeover' | 'deescalate' | 'visit' | 'offer' | 'quiet_hot' | 'sla' | 'followup' | 'assign' | 'qualify'
  title: string
  reason: string
  ctaLabel: string
  tone: 'urgent' | 'warning' | 'action'
  suggestedReply?: string
}

const AREA_PATTERNS: Array<[RegExp, string]> = [
  [/dubai marina|marina|مرینہ/i, 'Dubai Marina'],
  [/jumeirah village|jvc/i, 'Jumeirah Village Circle'],
  [/downtown/i, 'Downtown Dubai'],
  [/arabian ranches|ranches/i, 'Arabian Ranches'],
  [/business bay/i, 'Business Bay'],
]

function gatherLeadText(conversation: Conversation, messages: Message[] = []): string {
  const customerText = messages
    .filter((item) => item.role === 'customer')
    .map((item) => item.text)
    .join(' ')
  const notesText = conversation.notes.map((item) => item.text).join(' ')
  return `${customerText} ${conversation.summary} ${notesText} ${conversation.tags.join(' ')}`
}

export function extractBudgetNumber(text: string): number | null {
  const clean = text.toLowerCase().replaceAll(',', '')
  const mMatch = clean.match(/(\d+(?:\.\d+)?)\s*(million|m\b|ملین)/)
  if (mMatch) return Math.round(Number(mMatch[1]) * 1_000_000)
  const kMatch = clean.match(/(\d+(?:\.\d+)?)\s*(k\b)/)
  if (kMatch) return Math.round(Number(kMatch[1]) * 1_000)
  const rawMatch = clean.match(/(?:aed|budget|around|under)\s*(\d{5,})/)
  if (rawMatch) return Number(rawMatch[1])
  return null
}

export function extractBuyerBrief(conversation: Conversation, messages: Message[] = []): BuyerBrief {
  const text = gatherLeadText(conversation, messages)
  const lower = text.toLowerCase()
  const overrides = conversation.briefOverrides ?? {}

  const parsedArea = AREA_PATTERNS.find(([pattern]) => pattern.test(text))?.[1] ?? null
  const bedsMatch = lower.match(/(\d+)\s*-?\s*(?:bed|br\b|بیڈ)/)
  const parsedBeds = bedsMatch ? `${bedsMatch[1]} bed` : /\bstudio\b/.test(lower) ? 'Studio' : null

  const parsedBudget = extractBudgetNumber(text)
  const visitedHome = conversation.visit
    ? PROPERTIES.find((home) => home.id === conversation.visit?.propertyId)
    : undefined
  const matched = rankProperties(text)[0]
  const area = overrides.area || parsedArea || visitedHome?.area || null
  const beds =
    overrides.beds ||
    parsedBeds ||
    (visitedHome ? (visitedHome.beds ? `${visitedHome.beds} bed` : 'Studio') : null)
  const budget = overrides.budget
    ? (extractBudgetNumber(overrides.budget) ?? parsedBudget)
    : (parsedBudget ?? visitedHome?.price ?? null)
  const budgetLabel = overrides.budget || (budget ? formatPrice(budget) : null)

  const parsedType = /\bvillas?\b|ولا/.test(lower)
    ? 'Villa'
    : /townhouse/.test(lower)
      ? 'Townhouse'
      : /flat|apartment|studio|فلیٹ|اپارٹمنٹ/.test(lower)
        ? 'Apartment'
        : null
  const type = overrides.type || parsedType || null

  const parsedTimeline = /today|urgent|immediately|this week|ready to buy|offer/.test(lower)
    ? 'Ready now'
    : /renting|90 days|few months/.test(lower)
      ? '3+ months'
      : null
  const timeline = overrides.timeline || parsedTimeline || null

  const hasSignal = Boolean(area || beds || budget || type)
  const goldenVisa = (budget ?? 0) >= 2_000_000 || (matched?.score >= 70 && matched.property.price >= 2_000_000)

  return {
    area,
    beds,
    budget,
    budgetLabel,
    type,
    timeline,
    goldenVisa,
    topMatchTitle: hasSignal ? (visitedHome?.title ?? matched?.property.title ?? null) : null,
    topMatchScore: hasSignal ? (visitedHome ? 100 : matched?.score ?? null) : null,
    source: 'chat',
  }
}

export function estimateLeadValue(conversation: Conversation, messages: Message[] = []): number {
  if (conversation.estimatedValue && conversation.estimatedValue > 0) return conversation.estimatedValue
  if (conversation.visit) {
    const home = PROPERTIES.find((item) => item.id === conversation.visit?.propertyId)
    if (home) return home.price
  }
  const text = gatherLeadText(conversation, messages)
  const budget = extractBudgetNumber(text)
  if (budget && budget >= 300_000) return budget
  const match = rankProperties(text)
  if (match[0] && match[0].score >= 72) return match[0].property.price
  // Fallback estimate by lead score for sample pipeline math
  if (conversation.leadScore === 'hot') return 2_500_000
  if (conversation.leadScore === 'warm') return 1_400_000
  return 850_000
}

export function isQuietHotLead(conversation: Conversation, now = Date.now()): boolean {
  if (conversation.resolved || conversation.leadStage === 'won' || conversation.leadStage === 'lost') return false
  if (conversation.leadScore !== 'hot') return false
  return now - conversation.lastAt >= 20 * 60_000
}

export function timeInStageMs(conversation: Conversation, now = Date.now()): number {
  const since = conversation.stageUpdatedAt ?? conversation.history.at(-1)?.createdAt ?? conversation.lastAt
  return Math.max(0, now - since)
}

export function formatDaysOrHours(ms: number): string {
  const mins = Math.floor(ms / 60_000)
  if (mins < 60) return `${Math.max(1, mins)}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

export function computeNextBestAction(
  conversation: Conversation,
  messages: Message[] = [],
  now = Date.now(),
): NextBestAction {
  const brief = extractBuyerBrief(conversation, messages)
  const quietHot = isQuietHotLead(conversation, now)
  const breached = isSlaBreached(conversation, now)
  const firstName = conversation.visitorName.split(' ')[0] || 'there'

  if (conversation.attentionReason === 'human_requested' && conversation.handler === 'bot') {
    return {
      id: 'takeover',
      title: 'Take over this chat now',
      reason: `${firstName} explicitly asked to speak with a team member.`,
      ctaLabel: 'Take over chat',
      tone: 'urgent',
      suggestedReply:
        conversation.suggestedReplies[0] ?? `Hi ${firstName}, I am joining now and have your full chat in front of me.`,
    }
  }

  if (conversation.attentionReason === 'upset') {
    return {
      id: 'deescalate',
      title: 'De-escalate personally',
      reason: `${firstName} sounded frustrated and needs a calm human response.`,
      ctaLabel: conversation.handler === 'bot' ? 'Take over chat' : 'Use calm reply',
      tone: 'urgent',
      suggestedReply: `I am sorry about this experience, ${firstName}. I am looking into it personally right now.`,
    }
  }

  if (conversation.visit) {
    return {
      id: 'visit',
      title: 'Confirm site visit slot',
      reason: `Requested viewing for ${brief.topMatchTitle ?? 'property'} (${conversation.visit.slot}).`,
      ctaLabel: 'Send confirmation',
      tone: 'action',
      suggestedReply: `Hi ${firstName}, your viewing for ${conversation.visit.slot} is noted. Shall I share the location pin on WhatsApp?`,
    }
  }

  if (conversation.leadStage === 'proposal' && !conversation.resolved) {
    return {
      id: 'offer',
      title: 'Send offer letter',
      reason: `${firstName} is in the Offer stage (${formatPrice(estimateLeadValue(conversation, messages))} est.).`,
      ctaLabel: 'Send offer reply',
      tone: 'urgent',
      suggestedReply: `Hi ${firstName}, the offer summary is ready. Would you like me to email the PDF copy too?`,
    }
  }

  if (quietHot) {
    return {
      id: 'quiet_hot',
      title: 'Re-engage quiet hot lead',
      reason: `Hot lead with no activity for ${formatDaysOrHours(now - conversation.lastAt)}. Risk of going cold.`,
      ctaLabel: 'Use follow-up reply',
      tone: 'warning',
      suggestedReply: `Hi ${firstName}, just checking in on ${brief.topMatchTitle ?? 'the homes we discussed'}. Would a short call today help?`,
    }
  }

  if (breached) {
    return {
      id: 'sla',
      title: 'Reply to beat SLA target',
      reason: 'This visitor has been waiting past your reply target.',
      ctaLabel: conversation.handler === 'bot' ? 'Take over chat' : 'Reply now',
      tone: 'urgent',
      suggestedReply: conversation.suggestedReplies[0] ?? `Thanks for waiting, ${firstName}. How can I help next?`,
    }
  }

  if (conversation.followUpAt != null && conversation.followUpAt <= now && !conversation.resolved) {
    return {
      id: 'followup',
      title: 'Complete overdue follow-up',
      reason: conversation.followUpNote || 'Scheduled follow-up time has passed.',
      ctaLabel: 'Mark done',
      tone: 'warning',
    }
  }

  if (!conversation.assignedTo && !conversation.resolved) {
    return {
      id: 'assign',
      title: 'Assign an owner',
      reason: 'No teammate owns this lead yet, so follow-ups may be missed.',
      ctaLabel: 'Assign to me',
      tone: 'action',
    }
  }

  return {
    id: 'qualify',
    title: conversation.resolved ? 'Keep warm or close out' : 'Confirm budget & viewing date',
    reason: brief.area
      ? `Interested in ${brief.area}${brief.budgetLabel ? ` around ${brief.budgetLabel}` : ''}.`
      : 'Ask for preferred area, bedrooms, and budget to rank matches.',
    ctaLabel: 'Use suggested reply',
    tone: 'action',
    suggestedReply:
      conversation.suggestedReplies[0] ??
      `Hi ${firstName}, which area, bedrooms, and budget range should I focus on for you?`,
  }
}

export function buildWhatsAppLink(conversation: Conversation, message?: string): string | null {
  const digits = conversation.visitorPhone.replace(/[^\d]/g, '')
  if (!digits) return null
  const text =
    message ??
    `Hi ${conversation.visitorName.split(' ')[0]}, this is the REM team following up on your Dubai property search.`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export interface DashboardMetrics {
  activePipelineValue: number
  wonValue: number
  conversionRate: number
  avgResponseSec: number | null
  funnel: Array<{ stage: LeadStage; count: number; percentOfTotal: number; stepRate: number | null }>
  demandByArea: Array<{ area: string; count: number; value: number; share: number }>
  demandByBudget: Array<{ label: string; count: number; share: number }>
  quietHotCount: number
}

export function computeDashboardMetrics(
  conversations: Conversation[],
  messages: Record<string, Message[]>,
  now = Date.now(),
): DashboardMetrics {
  let activePipelineValue = 0
  let wonValue = 0
  const responseDeltas: number[] = []
  const areaMap = new Map<string, { count: number; value: number }>()
  const budgetBuckets: Array<{ label: string; match: (val: number) => boolean; count: number }> = [
    { label: 'Under AED 1M', match: (v) => v < 1_000_000, count: 0 },
    { label: 'AED 1M – 2M', match: (v) => v >= 1_000_000 && v < 2_000_000, count: 0 },
    { label: 'AED 2M – 4M', match: (v) => v >= 2_000_000 && v < 4_000_000, count: 0 },
    { label: 'AED 4M+', match: (v) => v >= 4_000_000, count: 0 },
  ]

  for (const conv of conversations) {
    const convMessages = messages[conv.id] ?? []
    const val = estimateLeadValue(conv, convMessages)
    if (ACTIVE_STAGES.includes(conv.leadStage)) activePipelineValue += val
    if (conv.leadStage === 'won') wonValue += val

    const brief = extractBuyerBrief(conv, convMessages)
    const areaKey = brief.area ?? 'Unspecified'
    const existingArea = areaMap.get(areaKey) ?? { count: 0, value: 0 }
    areaMap.set(areaKey, { count: existingArea.count + 1, value: existingArea.value + val })

    const bucket = budgetBuckets.find((b) => b.match(val))
    if (bucket) bucket.count += 1

    // Calculate response times from customer message -> next bot/agent message
    for (let i = 0; i < convMessages.length; i += 1) {
      const msg = convMessages[i]
      if (msg.role !== 'customer') continue
      const reply = convMessages.slice(i + 1).find((m) => (m.role === 'bot' || m.role === 'agent') && !m.whisper)
      if (reply) {
        const deltaSec = Math.max(1, Math.round((reply.createdAt - msg.createdAt) / 1000))
        if (deltaSec <= 6 * 3600) responseDeltas.push(deltaSec)
      }
    }
  }

  const total = conversations.length
  const wonCount = conversations.filter((c) => c.leadStage === 'won').length
  const conversionRate = total ? Math.round((wonCount / total) * 100) : 0
  const avgResponseSec = responseDeltas.length
    ? Math.round(responseDeltas.reduce((sum, n) => sum + n, 0) / responseDeltas.length)
    : null

  // Cumulative funnel: leads that reached at least stage i
  const stageRank = (stage: LeadStage): number => {
    const idx = FUNNEL_STAGES.indexOf(stage)
    return idx === -1 ? 0 : idx
  }
  const funnel = FUNNEL_STAGES.map((stage, idx) => {
    const reached = conversations.filter((c) => stageRank(c.leadStage) >= idx).length
    const prev = idx === 0 ? total : conversations.filter((c) => stageRank(c.leadStage) >= idx - 1).length
    return {
      stage,
      count: reached,
      percentOfTotal: total ? Math.round((reached / total) * 100) : 0,
      stepRate: idx === 0 || prev === 0 ? null : Math.round((reached / prev) * 100),
    }
  })

  const demandByArea = [...areaMap.entries()]
    .map(([area, data]) => ({
      area,
      count: data.count,
      value: data.value,
      share: total ? Math.round((data.count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || b.value - a.value)

  const demandByBudget = budgetBuckets.map((b) => ({
    label: b.label,
    count: b.count,
    share: total ? Math.round((b.count / total) * 100) : 0,
  }))

  const quietHotCount = conversations.filter((c) => isQuietHotLead(c, now)).length

  return {
    activePipelineValue,
    wonValue,
    conversionRate,
    avgResponseSec,
    funnel,
    demandByArea,
    demandByBudget,
    quietHotCount,
  }
}
