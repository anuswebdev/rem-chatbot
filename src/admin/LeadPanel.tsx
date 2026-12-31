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
  type NextBestAction,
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
import { CALM, EXPO } from './motion'

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']
const SCORES: LeadScore[] = ['hot', 'warm', 'cold']

const selectClass =
  'mt-1 min-h-[44px] w-full rounded-xl border border-line/80 bg-surface px-3 py-2 text-xs font-semibold text-ink outline-none transition-colors focus:border-action'
const inputClass =
  'mt-1 min-h-[44px] w-full rounded-xl border border-line/80 bg-surface-muted/80 px-3 py-2 text-sm font-normal text-ink outline-none transition-colors focus:border-action'

interface Props {
  conversation: Conversation
  messages: Message[]
  nextAction?: NextBestAction
  teammates: string[]
  agentName: string
  onUseReply: (text: string) => void
  onClose: () => void
}

export function LeadPanel({
  conversation,
  messages,
  nextAction,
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
  const action = nextAction ?? computeNextBestAction(conversation, messages, now)
  const quietHot = isQuietHotLead(conversation, now)
  const waLink = buildWhatsAppLink(conversation)

  function runNextAction() {
    if (
      action.id === 'takeover' ||
      (action.id === 'deescalate' && conversation.handler === 'bot') ||
      (action.id === 'sla' && conversation.handler === 'bot')
    ) {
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

  const ctaStyle =
    action.tone === 'urgent'
      ? 'bg-urgent text-white hover:bg-urgent-dark focus-visible:outline-white'
      : 'bg-white text-[#052844] hover:bg-[#e6f2fc] focus-visible:outline-white'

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
    <aside className="flex h-full w-full flex-col overflow-hidden">
      {/* Compact panel header */}
      <div className="flex items-start justify-between gap-2 border-b border-line/80 bg-surface/85 px-4 py-3 backdrop-blur-sm">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold leading-tight text-ink">
            {conversation.visitorName}
          </h2>
          <p className="mt-0.5 truncate text-xs text-text-muted tabular-nums">
            {stageLabel(conversation.leadStage)} · {formatPrice(dealValue)} est.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          title="Close details"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-action"
        >
          <X size={18} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {/* GROUP 1: Navy hero Next Best Action card (matching CRM health on Stats) */}
        <section aria-label="Next action" className="space-y-3">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={action.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EXPO }}
              className="rem-ocean p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#b8daf3]">
                  {action.tone === 'urgent' || quietHot ? (
                    <AlertTriangle size={13} className="text-[#fca5a5]" aria-hidden="true" />
                  ) : (
                    <Sparkles size={13} className="text-[#8ec3ea]" aria-hidden="true" />
                  )}
                  Next best action
                </p>
                {quietHot ? (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#fde68a]">
                    Quiet hot
                  </span>
                ) : null}
              </div>

              <p className="mt-2 font-display text-[17px] font-semibold leading-snug text-white">
                {action.title}
              </p>
              <p className="mt-1 text-xs leading-5 text-white/80">{action.reason}</p>

              <button
                type="button"
                onClick={runNextAction}
                className={`mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${ctaStyle}`}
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
            <div className="flex items-center gap-3 rounded-2xl border border-line/80 bg-surface/85 p-2.5 text-xs">
              <img
                src={property.image}
                alt={property.imageAlt}
                className="h-12 w-14 shrink-0 rounded-xl object-cover"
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

          {/* Stage, Priority, Owner grouped in one compact card */}
          <div className="space-y-2.5 rounded-2xl border border-line/80 bg-surface-muted/65 p-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] font-semibold text-text-muted">
                Stage
                <select
                  value={conversation.leadStage}
                  onChange={(event) => setLeadStage(conversation.id, event.target.value as LeadStage)}
                  className={selectClass}
                >
                  {STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {stageLabel(stage)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-text-muted">
                Priority
                <select
                  value={conversation.leadScore}
                  onChange={(event) => setLeadScore(conversation.id, event.target.value as LeadScore)}
                  className={selectClass}
                >
                  {SCORES.map((score) => (
                    <option key={score} value={score}>
                      {stageLabel(score)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-[11px] font-semibold text-text-muted">
              Owner
              <select
                value={conversation.assignedTo ?? ''}
                onChange={(event) => assignConversation(conversation.id, event.target.value || null)}
                className={selectClass}
              >
                <option value="">Unassigned</option>
                {teammates.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* GROUP 2: Live Buyer Brief (2-col grid of editable chips) + Pastel insight tiles */}
        <section aria-label="Buyer brief" className="space-y-3 border-t border-line/70 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-text-muted">Buyer brief</h3>
            <span className="text-[11px] text-text-muted">Auto-parsed (demo)</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {briefFields.map(({ key, label, value }, index) => {
              const spanFull = index === briefFields.length - 1
              return editingChip === key ? (
                <form
                  key={key}
                  className="col-span-2 flex items-center gap-1.5"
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
                    className="min-h-[44px] flex-1 rounded-xl border border-action bg-surface px-3 text-xs text-ink outline-none"
                  />
                  <button
                    type="submit"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-action text-white hover:bg-action-dark"
                    aria-label="Save brief field"
                  >
                    <Check size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingChip(null)}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-text-muted hover:text-ink"
                    aria-label="Cancel edit"
                  >
                    <X size={15} />
                  </button>
                </form>
              ) : (
                <button
                  key={key}
                  type="button"
                  onClick={() => startChipEdit(key, value)}
                  className={`flex min-h-[44px] flex-col items-start justify-center rounded-xl border px-3 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-action ${
                    spanFull ? 'col-span-2' : ''
                  } ${
                    value
                      ? 'border-action/25 bg-action/[0.08] text-ink hover:border-action/60'
                      : 'border-dashed border-line bg-surface-muted/60 text-text-muted hover:border-action/60'
                  }`}
                >
                  <span className="flex w-full items-center justify-between gap-1 text-[10.5px] font-medium text-text-muted">
                    <span>{label}</span>
                    <Pencil size={10} className="shrink-0 opacity-60" aria-hidden="true" />
                  </span>
                  <span className={`w-full truncate text-xs ${value ? 'font-semibold text-ink' : 'italic'}`}>
                    {value || 'Add'}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Soft pastel tiles matching Stats dashboard */}
          <div className="space-y-2">
            {brief.goldenVisa ? (
              <div className="rem-tile rem-tile-compact rem-tile-mint flex items-center gap-2.5 px-3.5 py-2.5">
                <Award size={17} className="shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">May qualify for Golden Visa</p>
                  <p className="text-[11px] opacity-80">Property value ≥ AED 2M (estimate)</p>
                </div>
              </div>
            ) : null}

            <div className="rem-tile rem-tile-compact rem-tile-sky flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div>
                <p className="text-[11px] font-medium opacity-80">Est. deal value</p>
                {editingValue ? null : (
                  <p className="font-display text-lg font-semibold leading-tight tabular-nums">
                    {formatPrice(dealValue)}
                  </p>
                )}
              </div>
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
                    className="min-h-[40px] w-28 rounded-lg border border-action bg-surface px-2 py-1 text-right text-xs text-ink outline-none tabular-nums"
                  />
                  <button
                    type="submit"
                    className="grid h-10 w-10 place-items-center rounded-lg bg-action text-white"
                    aria-label="Save deal value"
                  >
                    <Check size={14} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setValueDraft(String(dealValue))
                    setEditingValue(true)
                  }}
                  aria-label="Edit estimated deal value"
                  title="Edit estimated deal value"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--tile-well)] transition-opacity hover:opacity-80"
                >
                  <Pencil size={13} />
                </button>
              )}
            </div>

            {conversation.summary ? (
              <div className="rem-tile rem-tile-compact rem-tile-lemon px-3.5 py-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wide opacity-80">
                  Co-pilot summary (demo)
                </p>
                <p className="mt-1 text-xs leading-5">{conversation.summary}</p>
              </div>
            ) : null}
          </div>

          {waLink || conversation.visitorPhone || conversation.visitorEmail ? (
            <div className="flex flex-wrap gap-2">
              {waLink ? (
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line/80 bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:border-action hover:bg-surface-muted"
                >
                  <MessageSquare size={14} /> WhatsApp
                </a>
              ) : null}
              {conversation.visitorPhone ? (
                <a
                  href={`tel:${conversation.visitorPhone.replace(/[^+\d]/g, '')}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line/80 bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:border-action hover:bg-surface-muted"
                >
                  <Phone size={14} /> Call
                </a>
              ) : null}
              {conversation.visitorEmail ? (
                <a
                  href={`mailto:${conversation.visitorEmail}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-line/80 bg-surface px-2.5 text-xs font-semibold text-ink transition-colors hover:border-action hover:bg-surface-muted"
                >
                  <Mail size={14} /> Email
                </a>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* GROUP 3: Progressive Disclosure (Follow-up, Notes, Tags, Contact, History) */}
        <section aria-label="History and details" className="space-y-1 border-t border-line/70 pt-2">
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
                  <li key={item.id} className="rounded-xl bg-surface-muted/70 px-3 py-2 text-xs">
                    <p className="text-ink">{item.text}</p>
                    <p className="mt-0.5 text-[11px] text-text-muted tabular-nums">
                      {formatTime(item.createdAt)}
                    </p>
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
      className="rounded-xl border border-line/80 bg-surface-muted/40 p-3 text-xs"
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
    <div className="border-b border-line/70 pb-1 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 py-3 text-left text-xs font-semibold text-ink transition-colors hover:text-action-dark"
      >
        <span>{title}</span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.18, ease: CALM }}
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
            transition={{ duration: 0.2, ease: CALM }}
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
