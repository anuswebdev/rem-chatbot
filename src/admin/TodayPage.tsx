import { useState } from 'react'
import { Check, Mail, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { followUpGroup, followUpLabel, lateBy, QUICK_TIMES, type FollowUpGroup } from '../lib/followUp'
import { attentionLabel, formatWait, initials, stageLabel } from '../lib/format'
import { completeFollowUp, needsAttentionNow, setFollowUp, waitingMs } from '../mock/store'
import type { Conversation } from '../types'

const GROUPS: Array<{ id: FollowUpGroup; title: string; empty: string }> = [
  { id: 'overdue', title: 'Overdue', empty: 'Nothing overdue.' },
  { id: 'today', title: 'Later today', empty: 'Nothing else due today.' },
  { id: 'none', title: 'No follow-up set', empty: 'Every open lead has a follow-up.' },
  { id: 'upcoming', title: 'Upcoming', empty: 'Nothing scheduled after today.' },
]

const iconButton = 'grid h-9 w-9 shrink-0 place-items-center rounded-full border border-black/10 hover:bg-sand'

interface Completed {
  id: string
  name: string
  at: number
  note: string
}

export function TodayPage() {
  const { conversations, agentName } = useSupportState()
  const now = useNow()
  const [mine, setMine] = useState(false)
  const [completed, setCompleted] = useState<Completed | null>(null)

  const leads = conversations
    .filter((lead) => !mine || lead.assignedTo === agentName)
    .sort((a, b) => (a.followUpAt ?? a.lastAt) - (b.followUpAt ?? b.lastAt))
  const inGroup = (id: FollowUpGroup) => leads.filter((lead) => followUpGroup(lead, now) === id)
  const overdue = inGroup('overdue').length
  const later = inGroup('today').length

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
            <h1 className="font-display text-3xl">Today</h1>
            <p className="mt-1 text-sm text-black/55">
              {overdue + later === 0
                ? 'No follow-ups left for today.'
                : `${overdue} overdue · ${later} later today`}
            </p>
          </div>
          <div className="flex rounded-full bg-black/5 p-1 text-xs font-semibold" role="group" aria-label="Whose leads">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={mine === value}
                onClick={() => setMine(value)}
                className={`rounded-full px-3 py-1.5 ${mine === value ? 'bg-white shadow-sm' : 'text-black/55'}`}
              >
                {value ? 'My leads' : 'Everyone'}
              </button>
            ))}
          </div>
        </div>

        <div role="status">
          {completed ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal/10 px-4 py-2 text-sm">
              <span>Follow-up with {completed.name} done.</span>
              <span className="flex gap-1 font-semibold text-teal-dark">
                <button
                  type="button"
                  className="rounded-full px-3 py-1 hover:bg-teal/10"
                  onClick={() => {
                    setFollowUp(completed.id, completed.at, completed.note)
                    setCompleted(null)
                  }}
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="rounded-full px-3 py-1 hover:bg-teal/10"
                  onClick={() => setCompleted(null)}
                >
                  Dismiss
                </button>
              </span>
            </div>
          ) : null}
        </div>

        {GROUPS.map((group) => {
          const items = inGroup(group.id)
          return (
            <section key={group.id} className="mt-6" aria-label={group.title}>
              <h2 className={`font-semibold ${group.id === 'overdue' && items.length ? 'text-coral' : ''}`}>
                {group.title} <span className="font-normal text-black/45">{items.length}</span>
              </h2>
              {items.length === 0 ? (
                <p className="mt-1 text-sm text-black/50">{group.empty}</p>
              ) : (
                <ul className="mt-2 divide-y divide-black/5 rounded-2xl bg-white shadow-sm">
                  {items.map((lead) => (
                    <LeadRow key={lead.id} lead={lead} now={now} onDone={() => complete(lead)} />
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

function LeadRow({ lead, now, onDone }: { lead: Conversation; now: number; onDone: () => void }) {
  const at = lead.followUpAt
  const late = at != null && at <= now
  const wait = waitingMs(lead, now)
  const alert = needsAttentionNow(lead, now) && !lead.resolved

  return (
    <li className="flex flex-wrap items-center gap-3 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal/15 text-sm font-semibold text-teal-dark">
        {initials(lead.visitorName)}
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <Link to={`/admin?chat=${lead.id}&details=1`} className="text-sm font-semibold hover:underline">
          {lead.visitorName}
        </Link>
        <span className="text-xs text-black/50">
          {' '}
          · {stageLabel(lead.leadStage)} · {stageLabel(lead.leadScore)}
          {lead.assignedTo ? ` · ${lead.assignedTo}` : ' · Unassigned'}
        </span>
        <p className="mt-0.5 break-words text-sm text-black/65">{lead.followUpNote || lead.lastMessage}</p>
        <p className="mt-0.5 text-xs text-black/50">
          {at != null ? (
            <span className={late ? 'font-semibold text-coral' : 'font-semibold'}>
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
      <div className="flex items-center gap-2">
        {lead.visitorPhone ? (
          <a
            href={`tel:${lead.visitorPhone.replace(/[^+\d]/g, '')}`}
            className={iconButton}
            aria-label={`Call ${lead.visitorName}`}
            title={lead.visitorPhone}
          >
            <Phone size={15} />
          </a>
        ) : null}
        {lead.visitorEmail ? (
          <a
            href={`mailto:${lead.visitorEmail}`}
            className={iconButton}
            aria-label={`Email ${lead.visitorName}`}
            title={lead.visitorEmail}
          >
            <Mail size={15} />
          </a>
        ) : null}
        <select
          value=""
          onChange={(event) => {
            const choice = QUICK_TIMES[Number(event.target.value)]
            if (choice) setFollowUp(lead.id, choice.at(Date.now()), lead.followUpNote)
          }}
          aria-label={`${at == null ? 'Schedule' : 'Snooze'} follow-up with ${lead.visitorName}`}
          className="h-9 w-28 rounded-full border border-black/10 bg-white px-3 text-xs font-semibold"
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
            className="inline-flex h-9 items-center gap-1 rounded-full bg-teal px-3 text-xs font-semibold text-white"
          >
            <Check size={14} /> Done
          </button>
        ) : null}
      </div>
    </li>
  )
}
