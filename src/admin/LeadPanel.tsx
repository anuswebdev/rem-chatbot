import { useState } from 'react'
import { X } from 'lucide-react'
import {
  addNote,
  assignConversation,
  setConversationTags,
  setLeadScore,
  setFollowUp,
  setLeadStage,
  updateLeadField,
} from '../mock/store'
import { toInputValue } from '../lib/followUp'
import { formatDuration, formatTime, stageLabel } from '../lib/format'
import { findProperty, formatPrice } from '../lib/properties'
import type { Conversation, LeadScore, LeadStage } from '../types'

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']
const SCORES: LeadScore[] = ['hot', 'warm', 'cold']

const inputClass = 'mt-1 w-full rounded-xl bg-sand px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-teal/40'

export function LeadPanel({
  conversation,
  teammates,
  onClose,
}: {
  conversation: Conversation
  teammates: string[]
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  const [tag, setTag] = useState('')
  const visit = conversation.visit
  const property = visit ? findProperty(visit.propertyId) : undefined

  return (
    <aside className="flex h-full w-full flex-col overflow-auto border-l border-black/5 bg-white">
      <div className="flex items-start justify-between gap-2 border-b border-black/5 p-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-lg font-semibold">{conversation.visitorName}</h2>
          <p className="truncate text-xs text-black/50">{conversation.company || conversation.source}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close details" className="rounded-full p-1 hover:bg-sand">
          <X size={16} />
        </button>
      </div>

      <div className="space-y-4 p-4">
        {visit && property ? (
          <div className="rounded-xl bg-teal/10 p-3 text-sm">
            <p className="text-xs font-semibold text-teal-dark">📅 Site visit requested</p>
            <p className="mt-1 font-semibold">{property.title}</p>
            <p className="text-xs text-black/55">
              {visit.slot} · {property.area} · {formatPrice(property.price)}
            </p>
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-semibold">
            Status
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
          <label className="block text-xs font-semibold">
            Score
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

        <label className="block text-xs font-semibold">
          Assigned to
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

        <FollowUpForm
          key={`${conversation.id}-${conversation.followUpAt}-${conversation.followUpNote}`}
          conversation={conversation}
        />

        <div>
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
            <label className="block text-xs font-semibold">
              Tags
              <input
                value={tag}
                onChange={(event) => setTag(event.target.value)}
                placeholder="Type and press Enter"
                className={inputClass}
              />
            </label>
          </form>
          {conversation.tags.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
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
                  className="rounded-full bg-teal/10 px-2 py-0.5 text-xs font-medium text-teal-dark"
                >
                  {item} ×
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {conversation.summary ? (
          <div>
            <p className="text-xs font-semibold">Summary</p>
            <p className="mt-1 text-sm text-black/60">{conversation.summary}</p>
          </div>
        ) : null}

        <div>
          <p className="text-xs font-semibold">Private notes</p>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              addNote(conversation.id, note)
              setNote('')
            }}
          >
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Add a note"
              aria-label="Add a note"
              className={inputClass}
            />
            <button type="submit" className="mt-1 rounded-xl bg-ink px-3 text-xs font-semibold text-white">
              Save
            </button>
          </form>
          <ul className="mt-2 space-y-2">
            {conversation.notes.map((item) => (
              <li key={item.id} className="rounded-xl bg-sand p-3 text-sm">
                <p>{item.text}</p>
                <p className="mt-1 text-[11px] text-black/45">
                  {item.author} · {formatTime(item.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </div>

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
          <p>Time on site: {formatDuration(conversation.pageContext.timeOnSiteSec)}</p>
          <p>Language: {conversation.language === 'ur' ? 'Urdu' : 'English'}</p>
          {conversation.rating ? (
            <p>
              Rated {conversation.rating}/5 {conversation.ratingComment}
            </p>
          ) : null}
        </Section>

        <Section title="History">
          <ul className="space-y-2">
            {conversation.history
              .slice()
              .reverse()
              .map((item) => (
                <li key={item.id} className="border-l-2 border-teal/30 pl-3">
                  <p>{item.text}</p>
                  <p className="text-[11px] text-black/45">{formatTime(item.createdAt)}</p>
                </li>
              ))}
          </ul>
        </Section>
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
      className="rounded-xl border border-black/10 p-3 text-xs"
      onSubmit={(event) => {
        event.preventDefault()
        setFollowUp(conversation.id, new Date(when).getTime(), note)
      }}
    >
      <label className="block text-xs font-semibold">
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
          className="rounded-full bg-teal px-3 py-1.5 text-white disabled:opacity-40"
        >
          Save follow-up
        </button>
        {conversation.followUpAt != null ? (
          <button
            type="button"
            onClick={() => setFollowUp(conversation.id, null, '')}
            className="rounded-full px-3 py-1.5 hover:bg-sand"
          >
            Remove
          </button>
        ) : null}
      </div>
    </form>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="border-t border-black/5 pt-3">
      <summary className="cursor-pointer text-xs font-semibold">{title}</summary>
      <div className="mt-2 space-y-2 text-sm text-black/65">{children}</div>
    </details>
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
