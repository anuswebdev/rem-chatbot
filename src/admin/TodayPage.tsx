import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Award, Check, Mail, MessageSquare, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import {
  buildWhatsAppLink,
  estimateLeadValue,
  extractBuyerBrief,
  isQuietHotLead,
} from '../lib/crm'
import { followUpGroup, followUpLabel, lateBy, QUICK_TIMES, type FollowUpGroup } from '../lib/followUp'
import { attentionLabel, formatWait, initials, stageLabel } from '../lib/format'
import { formatPrice } from '../lib/properties'
import { completeFollowUp, needsAttentionNow, setFollowUp, waitingMs } from '../mock/store'
import type { Conversation, Message } from '../types'
import { Count, Land, RiseTitle } from './motionPrimitives'

const fmtAed = (n: number) => formatPrice(Math.round(n))
const fmtInt = (n: number) => String(Math.round(n))

const GROUPS: Array<{ id: FollowUpGroup; title: string; empty: string }> = [
  { id: 'overdue', title: 'Overdue', empty: 'Nothing overdue.' },
  { id: 'today', title: 'Later today', empty: 'Nothing else due today.' },
  { id: 'none', title: 'No follow-up set', empty: 'Every open lead has a follow-up.' },
  { id: 'upcoming', title: 'Upcoming', empty: 'Nothing scheduled after today.' },
]

const iconButton =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-ink hover:border-action hover:bg-surface-muted'

interface Completed {
  id: string
  name: string
  at: number
  note: string
}

export function TodayPage() {
  const { conversations, messages, agentName } = useSupportState()
  const now = useNow()
  const [mine, setMine] = useState(false)
  const [completed, setCompleted] = useState<Completed | null>(null)

  const leads = conversations
    .filter((lead) => !mine || lead.assignedTo === agentName)
    .sort((a, b) => (a.followUpAt ?? a.lastAt) - (b.followUpAt ?? b.lastAt))
  const inGroup = (id: FollowUpGroup) => leads.filter((lead) => followUpGroup(lead, now) === id)
  const overdueLeads = inGroup('overdue')
  const laterLeads = inGroup('today')
  const quietHotCount = leads.filter((lead) => isQuietHotLead(lead, now)).length
  const atRiskValue = overdueLeads.reduce(
    (sum, lead) => sum + estimateLeadValue(lead, messages[lead.id] ?? []),
    0,
  )

  function complete(lead: Conversation) {
    if (lead.followUpAt == null) return
    setCompleted({ id: lead.id, name: lead.visitorName, at: lead.followUpAt, note: lead.followUpNote })
    completeFollowUp(lead.id)
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <RiseTitle text="Today" />
            <p className="mt-1 text-sm text-text-muted tabular-nums">
              {overdueLeads.length + laterLeads.length === 0
                ? 'No follow-ups left for today.'
                : `${overdueLeads.length} overdue · ${laterLeads.length} later today`}
            </p>
          </div>
          <div
            className="flex rounded-full border border-line bg-surface-muted p-1 text-xs font-semibold"
            role="group"
            aria-label="Whose leads"
          >
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={mine === value}
                onClick={() => setMine(value)}
                className={`relative min-h-[40px] rounded-full px-4 transition-colors ${
                  mine === value ? 'text-ink' : 'text-text-muted'
                }`}
              >
                {mine === value ? (
                  <motion.span
                    layoutId="today-scope-pill"
                    className="absolute inset-0 rounded-full bg-surface shadow-sm"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                ) : null}
                <span className="relative z-10">{value ? 'My leads' : 'Everyone'}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Clean daily focus strip */}
        <Land i={0} label="Today summary" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <FocusStat label="Overdue" value={overdueLeads.length} format={fmtInt} urgent={overdueLeads.length > 0} delay={0.05} />
          <FocusStat label="Due today" value={laterLeads.length} format={fmtInt} delay={0.1} />
          <FocusStat label="Quiet hot leads" value={quietHotCount} format={fmtInt} delay={0.15} />
          <FocusStat label="Overdue value" value={atRiskValue} format={fmtAed} delay={0.2} />
        </Land>

        <div role="status">
          <AnimatePresence>
            {completed ? (
              <motion.div
                key={completed.id}
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-action/25 bg-action/10 px-4 py-2 text-sm text-ink"
              >
                <span>Follow-up with {completed.name} done.</span>
                <span className="flex gap-1 font-semibold text-action-dark">
                  <button
                    type="button"
                    className="min-h-[44px] rounded-full px-4 hover:bg-action/15"
                    onClick={() => {
                      setFollowUp(completed.id, completed.at, completed.note)
                      setCompleted(null)
                    }}
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="min-h-[44px] rounded-full px-4 hover:bg-action/15"
                    onClick={() => setCompleted(null)}
                  >
                    Dismiss
                  </button>
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {GROUPS.map((group, gi) => {
          const items = inGroup(group.id)
          return (
            <Land key={group.id} i={gi + 1} className="mt-6" label={group.title}>
              <h2 className={`font-semibold ${group.id === 'overdue' && items.length ? 'text-urgent' : 'text-ink'}`}>
                {group.title}{' '}
                <span className="font-normal text-text-muted tabular-nums">
                  <Count value={items.length} format={fmtInt} duration={0.6} />
                </span>
              </h2>
              {items.length === 0 ? (
                <p className="mt-1 text-sm text-text-muted">{group.empty}</p>
              ) : (
                <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface shadow-sm">
                  {items.map((lead) => (
                    <LeadRow
                      key={lead.id}
                      lead={lead}
                      messages={messages[lead.id] ?? []}
                      now={now}
                      onDone={() => complete(lead)}
                    />
                  ))}
                </ul>
              )}
            </Land>
          )
        })}
      </div>
    </div>
  )
}

function FocusStat({
  label,
  value,
  format,
  urgent,
  delay = 0,
}: {
  label: string
  value: number
  format: (n: number) => string
  urgent?: boolean
  delay?: number
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-sm">
      <p className="text-xs text-text-muted">{label}</p>
      <p className={`mt-1 font-display text-2xl font-semibold tabular-nums ${urgent ? 'text-urgent' : 'text-ink'}`}>
        <Count value={value} format={format} duration={0.85} delay={delay} />
      </p>
    </div>
  )
}

function LeadRow({
  lead,
  messages,
  now,
  onDone,
}: {
  lead: Conversation
  messages: Message[]
  now: number
  onDone: () => void
}) {
  const at = lead.followUpAt
  const late = at != null && at <= now
  const wait = waitingMs(lead, now)
  const alert = needsAttentionNow(lead, now) && !lead.resolved
  const value = estimateLeadValue(lead, messages)
  const brief = extractBuyerBrief(lead, messages)
  const quietHot = isQuietHotLead(lead, now)
  const waLink = buildWhatsAppLink(lead)

  return (
    <li className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-action/15 text-sm font-semibold text-action-dark">
        {initials(lead.visitorName)}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <Link to={`/admin?chat=${lead.id}&details=1`} className="text-sm font-semibold text-ink hover:underline">
            {lead.visitorName}
          </Link>
          <span className="text-xs font-bold text-action-dark tabular-nums">{formatPrice(value)}</span>
          {brief.goldenVisa ? (
            <span className="inline-flex items-center gap-1 rounded bg-success/10 px-1.5 py-0.5 text-[11px] font-semibold text-success">
              <Award size={11} /> Visa
            </span>
          ) : null}
          {quietHot ? (
            <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning">
              Quiet hot
            </span>
          ) : null}
        </div>
        <p className="text-xs text-text-muted">
          {stageLabel(lead.leadStage)} · {stageLabel(lead.leadScore)}
          {lead.assignedTo ? ` · ${lead.assignedTo}` : ' · Unassigned'}
        </p>
        <p className="mt-0.5 break-words text-sm text-text-muted">{lead.followUpNote || lead.lastMessage}</p>
        <p className="mt-0.5 text-xs text-text-muted tabular-nums">
          {at != null ? (
            <span className={late ? 'font-semibold text-urgent' : 'font-semibold text-ink'}>
              {followUpLabel(at, now)}
              {late ? ` · ${lateBy(at, now)}` : ''}
            </span>
          ) : null}
          {alert ? (
            <span>
              {at != null ? ' · ' : ''}
              {attentionLabel(lead.attentionReason)}
              {wait > 0 ? `, waiting ${formatWait(wait)}` : ''}
            </span>
          ) : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {waLink ? (
          <a
            href={waLink}
            target="_blank"
            rel="noreferrer"
            className={iconButton}
            aria-label={`WhatsApp ${lead.visitorName}`}
            title="Message on WhatsApp"
          >
            <MessageSquare size={16} />
          </a>
        ) : null}
        {lead.visitorPhone ? (
          <a
            href={`tel:${lead.visitorPhone.replace(/[^+\d]/g, '')}`}
            className={iconButton}
            aria-label={`Call ${lead.visitorName}`}
            title={lead.visitorPhone}
          >
            <Phone size={16} />
          </a>
        ) : null}
        {lead.visitorEmail ? (
          <a
            href={`mailto:${lead.visitorEmail}`}
            className={iconButton}
            aria-label={`Email ${lead.visitorName}`}
            title={lead.visitorEmail}
          >
            <Mail size={16} />
          </a>
        ) : null}
        <select
          value=""
          onChange={(event) => {
            const choice = QUICK_TIMES[Number(event.target.value)]
            if (choice) setFollowUp(lead.id, choice.at(Date.now()), lead.followUpNote)
          }}
          aria-label={`${at == null ? 'Schedule' : 'Snooze'} follow-up with ${lead.visitorName}`}
          className="h-11 w-32 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink"
        >
          <option value="" disabled>
            {at == null ? 'Schedule' : 'Snooze'}
          </option>
          {QUICK_TIMES.map((item, index) => (
            <option key={item.label} value={index}>
              {item.label}
            </option>
          ))}
        </select>
        {at != null ? (
          <button
            type="button"
            onClick={onDone}
            aria-label={`Mark follow-up with ${lead.visitorName} done`}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-action px-4 text-xs font-semibold text-white hover:bg-action-dark"
          >
            <Check size={14} /> Done
          </button>
        ) : null}
      </div>
    </li>
  )
}
