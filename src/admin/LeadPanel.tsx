import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  ChevronDown,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import { useNow } from '../hooks/useNow'
import {
  buildWhatsAppLink,
  computeNextBestAction,
  estimateLeadValue,
  extractBuyerBrief,
  isQuietHotLead,
} from '../lib/crm'
import { toInputValue } from '../lib/followUp'
import { formatDuration, formatTime, stageLabel } from '../lib/format'
import { findProperty, formatPrice } from '../lib/properties'
import {
  addNote,
  assignConversation,
  completeFollowUp,
  setConversationTags,
  setEstimatedValue,
  setFollowUp,
  setLeadScore,
  setLeadStage,
  takeOver,
  updateBriefField,
  updateLeadField,
} from '../mock/store'
import type { Conversation, LeadScore, LeadStage, Message } from '../types'

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']
const SCORES: LeadScore[] = ['hot', 'warm', 'cold']

const inputClass =
  'mt-1 min-h-[44px] w-full rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm font-normal text-ink outline-none focus:border-action'

interface Props {
  conversation: Conversation
  messages: Message[]
  teammates: string[]
  agentName: string
  onUseReply: (text: string) => void
  onClose: () => void
}

export function LeadPanel({
  conversation,
  messages,
  teammates,
  agentName,
  onUseReply,
  onClose,
}: Props) {
  const now = useNow(15_000)
  const [note, setNote] = useState('')
  const [tag, setTag] = useState('')
  const [editingChip, setEditingChip] = useState<'area' | 'beds' | 'budget' | 'type' | 'timeline' | null>(null)
  const [chipDraft, setChipDraft] = useState('')
  const [editingValue, setEditingValue] = useState(false)
  const [valueDraft, setValueDraft] = useState('')

  const visit = conversation.visit
  const property = visit ? findProperty(visit.propertyId) : undefined
  const brief = extractBuyerBrief(conversation, messages)
  const dealValue = estimateLeadValue(conversation, messages)
  const action = computeNextBestAction(conversation, messages, now)
  const quietHot = isQuietHotLead(conversation, now)
  const waLink = buildWhatsAppLink(conversation)

  function runNextAction() {
    if (action.id === 'takeover' || (action.id === 'deescalate' && conversation.handler === 'bot') || (action.id === 'sla' && conversation.handler === 'bot')) {
      takeOver(conversation.id)
      if (action.suggestedReply) onUseReply(action.suggestedReply)
      return
    }
    if (action.id === 'assign') {
      assignConversation(conversation.id, agentName)
      return
    }
    if (action.id === 'followup') {
      completeFollowUp(conversation.id)
      return
    }
    if (action.suggestedReply) {
      if (conversation.handler === 'bot') takeOver(conversation.id)
      onUseReply(action.suggestedReply)
    }
  }

  function startChipEdit(field: 'area' | 'beds' | 'budget' | 'type' | 'timeline', current: string) {
    setEditingChip(field)
    setChipDraft(current)
  }

  function saveChipEdit() {
    if (!editingChip) return
    updateBriefField(conversation.id, editingChip, chipDraft)
    setEditingChip(null)
    setChipDraft('')
  }

  const toneStyle =
    action.tone === 'urgent'
      ? 'border-urgent/30 bg-urgent/10'
      : action.tone === 'warning'
        ? 'border-warning/35 bg-warning-soft'
        : 'border-action/25 bg-action/10'

  const ctaStyle =
    action.tone === 'urgent'
      ? 'bg-urgent hover:bg-urgent-dark text-white'
      : 'bg-action hover:bg-action-dark text-white'

  const briefFields: Array<{
    key: 'area' | 'beds' | 'budget' | 'type' | 'timeline'
    label: string
    value: string
  }> = [
    { key: 'area', label: 'Area', value: brief.area ?? '' },
    { key: 'beds', label: 'Beds', value: brief.beds ?? '' },
    { key: 'budget', label: 'Budget', value: brief.budgetLabel ?? '' },
    { key: 'type', label: 'Type', value: brief.type ?? '' },
    { key: 'timeline', label: 'Timeline', value: brief.timeline ?? '' },
  ]

  return (
    <aside className="flex h-full w-full flex-col overflow-auto border-l border-line bg-surface">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-line p-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold text-ink">{conversation.visitorName}</h2>
          <p className="truncate text-xs text-text-muted tabular-nums">
            {stageLabel(conversation.leadStage)} · {formatPrice(dealValue)} est.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted hover:bg-surface-muted hover:text-ink"
        >
          <X size={18} />
        </button>
      </div>

      <div className="space-y-5 p-4">
        {/* GROUP 1: Next Best Action */}
        <section aria-label="Next action" className="space-y-3">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={action.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-2xl border p-3.5 ${toneStyle}`}
            >
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-ink">
                {action.tone === 'urgent' || quietHot ? (
                  <AlertTriangle size={13} className={action.tone === 'urgent' ? 'text-urgent' : 'text-warning'} />
                ) : (
                  <Sparkles size={13} className="text-action-dark" />
                )}
                Next best action
              </p>
              <p className="mt-1.5 text-sm font-semibold text-ink">{action.title}</p>
              <p className="mt-0.5 text-xs leading-5 text-text-muted">{action.reason}</p>
              <button
                type="button"
                onClick={runNextAction}
                className={`mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition ${ctaStyle}`}
              >
                {action.id === 'assign' ? (
                  <UserCheck size={14} />
                ) : action.id === 'followup' ? (
                  <Check size={14} />
                ) : (
                  <MessageSquare size={14} />
                )}
                {action.ctaLabel}
              </button>
            </motion.div>
          </AnimatePresence>

          {visit && property ? (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-muted p-2.5 text-xs">
              <img
                src={property.image}
                alt={property.imageAlt}
                className="h-12 w-14 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="inline-flex items-center gap-1 font-semibold text-action-dark">
                  <Calendar size={12} /> Visit requested
                </p>
                <p className="truncate font-semibold text-ink">{property.title}</p>
                <p className="text-text-muted tabular-nums">{visit.slot}</p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-semibold text-ink">
              Stage
              <select
                value={conversation.leadStage}
                onChange={(event) => setLeadStage(conversation.id, event.target.value as LeadStage)}
                className={inputClass}
              >
                {STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {stageLabel(stage)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-ink">
              Priority
              <select
                value={conversation.leadScore}
                onChange={(event) => setLeadScore(conversation.id, event.target.value as LeadScore)}
                className={inputClass}
              >
                {SCORES.map((score) => (
                  <option key={score} value={score}>
                    {stageLabel(score)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-semibold text-ink">
            Owner
            <select
              value={conversation.assignedTo ?? ''}
              onChange={(event) => assignConversation(conversation.id, event.target.value || null)}
              className={inputClass}
            >
              <option value="">Unassigned</option>
              {teammates.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </section>

        {/* GROUP 2: Live Buyer Brief */}
        <section aria-label="Buyer brief" className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-text-muted">Buyer brief</h3>
            <span className="text-[11px] text-text-muted">Auto-parsed (demo)</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {briefFields.map(({ key, label, value }) =>
              editingChip === key ? (
                <form
                  key={key}
                  className="flex w-full items-center gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault()
                    saveChipEdit()
                  }}
                >
                  <input
                    autoFocus
                    value={chipDraft}
                    onChange={(event) => setChipDraft(event.target.value)}
                    placeholder={`Set ${label.toLowerCase()}`}
                    aria-label={`Edit ${label}`}
                    className="min-h-[40px] flex-1 rounded-xl border border-action bg-surface px-3 text-xs text-ink outline-none"
                  />
                  <button
                    type="submit"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-action text-white"
                    aria-label="Save brief field"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingChip(null)}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-text-muted"
                    aria-label="Cancel edit"
                  >
                    <X size={14} />
                  </button>
                </form>
              ) : (
                <button
                  key={key}
                  type="button"
                  onClick={() => startChipEdit(key, value)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                    value
                      ? 'border-action/30 bg-action/10 text-ink hover:border-action'
                      : 'border-dashed border-line bg-surface-muted text-text-muted hover:border-action'
                  }`}
                >
                  <span className="text-text-muted">{label}:</span>
                  <span className={value ? 'font-semibold' : ''}>{value || 'Add'}</span>
                  <Pencil size={10} className="opacity-60" />
                </button>
              ),
            )}
          </div>

          {brief.goldenVisa ? (
            <p className="inline-flex items-center gap-1.5 rounded-lg border border-success/30 bg-success/10 px-2.5 py-1.5 text-xs font-semibold text-success">
              <Award size={14} /> May qualify for Golden Visa (≥ AED 2M)
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2.5 text-xs">
            <span className="text-text-muted">Est. deal value</span>
            {editingValue ? (
              <form
                className="flex items-center gap-1"
                onSubmit={(event) => {
                  event.preventDefault()
                  const num = Number(valueDraft.replace(/[^\d]/g, ''))
                  setEstimatedValue(conversation.id, num || undefined)
                  setEditingValue(false)
                }}
              >
                <input
                  autoFocus
                  value={valueDraft}
                  onChange={(event) => setValueDraft(event.target.value)}
                  placeholder="2500000"
                  aria-label="Estimated deal value in AED"
                  className="w-28 rounded-lg border border-action bg-surface px-2 py-1 text-right text-xs text-ink outline-none tabular-nums"
                />
                <button type="submit" className="grid h-7 w-7 place-items-center rounded-lg bg-action text-white" aria-label="Save deal value">
                  <Check size={12} />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setValueDraft(String(dealValue))
                  setEditingValue(true)
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-ink hover:text-action-dark tabular-nums"
              >
                {formatPrice(dealValue)} <Pencil size={11} className="opacity-60" />
              </button>
            )}
          </div>

          {conversation.summary ? (
            <div className="rounded-xl border border-line bg-paper p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Co-pilot summary (demo)
              </p>
              <p className="mt-1 text-xs leading-5 text-ink">{conversation.summary}</p>
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-2">
            {waLink ? (
              <a
                href={waLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-xs font-semibold text-ink hover:border-action hover:bg-surface-muted"
              >
                <MessageSquare size={14} /> WhatsApp
              </a>
            ) : null}
            {conversation.visitorPhone ? (
              <a
                href={`tel:${conversation.visitorPhone.replace(/[^+\d]/g, '')}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-xs font-semibold text-ink hover:border-action hover:bg-surface-muted"
              >
                <Phone size={14} /> Call
              </a>
            ) : null}
            {conversation.visitorEmail ? (
              <a
                href={`mailto:${conversation.visitorEmail}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-2 text-xs font-semibold text-ink hover:border-action hover:bg-surface-muted"
              >
                <Mail size={14} /> Email
              </a>
            ) : null}
          </div>
        </section>

        {/* GROUP 3: Progressive Disclosure (Follow-up, Notes, Tags, Contact, History) */}
        <section aria-label="History and details" className="space-y-1 border-t border-line pt-2">
          <Section title={`Follow-up & notes (${conversation.notes.length})`}>
            <FollowUpForm
              key={`${conversation.id}-${conversation.followUpAt}-${conversation.followUpNote}`}
              conversation={conversation}
            />
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                addNote(conversation.id, note)
                setNote('')
              }}
            >
              <input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Add private note"
                aria-label="Add private note"
                className={inputClass}
              />
              <button
                type="submit"
                className="mt-1 min-h-[44px] rounded-xl bg-ink px-4 text-xs font-semibold text-white hover:opacity-90"
              >
                Save
              </button>
            </form>
            <ul className="mt-2 space-y-2">
              {conversation.notes.map((item) => (
                <li key={item.id} className="rounded-xl bg-surface-muted p-3 text-xs text-ink">
                  <p>{item.text}</p>
                  <p className="mt-1 text-[11px] text-text-muted tabular-nums">
                    {item.author} · {formatTime(item.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={`Tags (${conversation.tags.length})`}>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const next = tag.trim()
                if (next && !conversation.tags.includes(next)) {
                  setConversationTags(conversation.id, [...conversation.tags, next])
                }
                setTag('')
              }}
            >
              <input
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                placeholder="Type and press Enter"
                aria-label="Add tag"
                className={inputClass}
              />
            </form>
            {conversation.tags.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {conversation.tags.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      setConversationTags(
                        conversation.id,
                        conversation.tags.filter((value) => value !== item),
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-action/10 px-3 text-xs font-medium text-action-dark hover:bg-action/20"
                  >
                    {item} <X size={12} />
                  </button>
                ))}
              </div>
            ) : null}
          </Section>

          <Section title="Contact details">
            <Field
              label="Email"
              value={conversation.visitorEmail}
              onChange={(value) => updateLeadField(conversation.id, 'visitorEmail', value)}
            />
            <Field
              label="Phone"
              value={conversation.visitorPhone}
              onChange={(value) => updateLeadField(conversation.id, 'visitorPhone', value)}
            />
            <Field
              label="Company"
              value={conversation.company}
              onChange={(value) => updateLeadField(conversation.id, 'company', value)}
            />
          </Section>

          <Section title="Visitor info">
            <p>Source: {conversation.source}</p>
            <p>
              Page: {conversation.pageContext.section} {conversation.pageContext.path}
            </p>
            <p className="tabular-nums">Time on site: {formatDuration(conversation.pageContext.timeOnSiteSec)}</p>
            <p>Language: {conversation.language === 'ur' ? 'Urdu' : 'English'}</p>
            {conversation.rating ? (
              <p className="tabular-nums">
                Rated {conversation.rating}/5 {conversation.ratingComment}
              </p>
            ) : null}
          </Section>

          <Section title={`History (${conversation.history.length})`}>
            <ul className="space-y-2">
              {conversation.history
                .slice()
                .reverse()
                .map((item) => (
                  <li key={item.id} className="border-l-2 border-action/40 pl-3 text-xs">
                    <p className="text-ink">{item.text}</p>
                    <p className="text-[11px] text-text-muted tabular-nums">{formatTime(item.createdAt)}</p>
                  </li>
                ))}
            </ul>
          </Section>
        </section>
      </div>
    </aside>
  )
}

function FollowUpForm({ conversation }: { conversation: Conversation }) {
  const [when, setWhen] = useState(toInputValue(conversation.followUpAt))
  const [note, setNote] = useState(conversation.followUpNote)
  const changed = when !== toInputValue(conversation.followUpAt) || note !== conversation.followUpNote

  return (
    <form
      className="rounded-xl border border-line p-3 text-xs"
      onSubmit={(event) => {
        event.preventDefault()
        setFollowUp(conversation.id, new Date(when).getTime(), note)
      }}
    >
      <label className="block text-xs font-semibold text-ink">
        Next follow-up
        <input
          type="datetime-local"
          required
          value={when}
          onChange={(event) => setWhen(event.target.value)}
          className={inputClass}
        />
      </label>
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="What needs to happen?"
        aria-label="Follow-up note"
        className={inputClass}
      />
      <div className="mt-2 flex gap-2 text-xs font-semibold">
        <button
          type="submit"
          disabled={!changed || !when}
          className="min-h-[44px] rounded-full bg-action px-4 text-white hover:bg-action-dark disabled:opacity-40"
        >
          Save follow-up
        </button>
        {conversation.followUpAt != null ? (
          <button
            type="button"
            onClick={() => setFollowUp(conversation.id, null, '')}
            className="min-h-[44px] rounded-full px-4 text-ink hover:bg-surface-muted"
          >
            Remove
          </button>
        ) : null}
      </div>
    </form>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-line pb-1 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 py-3 text-left text-xs font-semibold text-ink hover:text-action-dark"
      >
        <span>{title}</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="text-text-muted"
          aria-hidden="true"
        >
          <ChevronDown size={15} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div className="space-y-2 pb-3 text-sm text-text-muted">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="block text-xs font-semibold text-ink">
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} />
    </label>
  )
}
