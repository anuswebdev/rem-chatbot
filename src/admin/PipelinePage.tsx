import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Award, Calendar, Clock, Flame, RotateCcw, Snowflake, Sun, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import {
  ACTIVE_STAGES,
  estimateLeadValue,
  extractBuyerBrief,
  formatDaysOrHours,
  isQuietHotLead,
  timeInStageMs,
} from '../lib/crm'
import { stageLabel } from '../lib/format'
import { formatPrice } from '../lib/properties'
import { LOST_REASONS } from '../lib/leads'
import { setLeadStage, setLostReason } from '../mock/store'
import type { Conversation, LeadScore, LeadStage } from '../types'
import { Count } from './motionPrimitives'
import { PageShell } from './ui'

const fmtAed = (n: number) => formatPrice(Math.round(n))
const fmtInt = (n: number) => String(Math.round(n))

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']

const STAGE_TONE: Record<LeadStage, string> = {
  new: 'rem-tile-sky',
  contacted: 'rem-tile-sky',
  qualified: 'rem-tile-lemon',
  proposal: 'rem-tile-lemon',
  won: 'rem-tile-mint',
  lost: 'rem-tile-coral',
}

interface MoveRecord {
  id: string
  name: string
  from: LeadStage
  to: LeadStage
  previousStageUpdatedAt?: number
}

function ScoreIcon({ score }: { score: LeadScore }) {
  if (score === 'hot') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-urgent" title="Hot lead">
        <Flame size={14} aria-hidden="true" />
      </span>
    )
  }
  if (score === 'warm') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning" title="Warm lead">
        <Sun size={14} aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-action-dark" title="Cold lead">
      <Snowflake size={14} aria-hidden="true" />
    </span>
  )
}

export function PipelinePage() {
  const { conversations, messages } = useSupportState()
  const now = useNow(30_000)
  const [over, setOver] = useState<LeadStage | null>(null)
  const [filter, setFilter] = useState<'all' | 'hot' | 'quiet' | 'unassigned'>('all')
  const [lastMove, setLastMove] = useState<MoveRecord | null>(null)

  useEffect(() => {
    if (!lastMove) return
    const timer = window.setTimeout(() => setLastMove(null), 6500)
    return () => window.clearTimeout(timer)
  }, [lastMove])

  const filtered = useMemo(() => {
    return conversations.filter((lead) => {
      if (filter === 'hot') return lead.leadScore === 'hot'
      if (filter === 'quiet') return isQuietHotLead(lead, now)
      if (filter === 'unassigned') return !lead.assignedTo && !lead.resolved
      return true
    })
  }, [conversations, filter, now])

  const activePipelineTotal = useMemo(
    () =>
      filtered
        .filter((lead) => ACTIVE_STAGES.includes(lead.leadStage))
        .reduce((sum, lead) => sum + estimateLeadValue(lead, messages[lead.id] ?? []), 0),
    [filtered, messages],
  )
  const wonTotal = useMemo(
    () =>
      filtered
        .filter((lead) => lead.leadStage === 'won')
        .reduce((sum, lead) => sum + estimateLeadValue(lead, messages[lead.id] ?? []), 0),
    [filtered, messages],
  )

  function moveLead(lead: Conversation, nextStage: LeadStage) {
    if (lead.leadStage === nextStage) return
    setLastMove({
      id: lead.id,
      name: lead.visitorName,
      from: lead.leadStage,
      to: nextStage,
      previousStageUpdatedAt: lead.stageUpdatedAt,
    })
    setLeadStage(lead.id, nextStage)
  }

  function undoMove() {
    if (!lastMove) return
    setLeadStage(lastMove.id, lastMove.from, lastMove.previousStageUpdatedAt)
    setLastMove(null)
  }

  return (
    <PageShell
      fill
      title="Pipeline"
      subtitle={
        <>
          <strong className="text-ink">
            <Count value={activePipelineTotal} format={fmtAed} duration={0.85} />
          </strong>{' '}
          active ·{' '}
          <strong className="text-ink">
            <Count value={wonTotal} format={fmtAed} duration={0.85} delay={0.08} />
          </strong>{' '}
          won · values estimated from brief/listings
        </>
      }
      actions={
        <div
          className="flex flex-wrap rounded-full border border-line bg-surface-muted p-1 text-xs font-semibold"
          role="group"
          aria-label="Filter pipeline leads"
        >
          {(
            [
              ['all', 'All'],
              ['hot', 'Hot'],
              ['quiet', 'Quiet hot'],
              ['unassigned', 'Unassigned'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`relative min-h-[40px] rounded-full px-3.5 transition-colors ${
                filter === id ? 'text-white' : 'text-text-muted hover:text-ink'
              }`}
            >
              {filter === id ? (
                <motion.span
                  layoutId="pipeline-filter-pill"
                  className="absolute inset-0 rounded-full bg-action shadow-sm"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              ) : null}
              <span className="relative z-10">{label}</span>
            </button>
          ))}
        </div>
      }
    >
      <div role="status" aria-live="polite">
        <AnimatePresence>
          {lastMove ? (
            <motion.div
              key={`${lastMove.id}-${lastMove.to}`}
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-action/30 bg-action/10 px-4 py-2 text-sm text-ink"
            >
              <span>
                Moved <strong>{lastMove.name}</strong> from {stageLabel(lastMove.from)} to{' '}
                <strong>{stageLabel(lastMove.to)}</strong>.
              </span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={undoMove}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-bold text-action-dark hover:bg-action/15"
                >
                  <RotateCcw size={13} /> Undo
                </button>
                <button
                  type="button"
                  onClick={() => setLastMove(null)}
                  aria-label="Dismiss message"
                  className="grid h-11 w-11 place-items-center rounded-full text-text-muted hover:bg-action/10"
                >
                  <X size={15} />
                </button>
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto pb-2">
        {STAGES.map((stage) => {
          const leads = filtered.filter((item) => item.leadStage === stage)
          const stageValue = leads.reduce(
            (sum, lead) => sum + estimateLeadValue(lead, messages[lead.id] ?? []),
            0,
          )
          return (
            <section
              key={stage}
              aria-label={`${stageLabel(stage)} stage`}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(stage)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => {
                event.preventDefault()
                setOver(null)
                const draggedId = event.dataTransfer.getData('text/lead')
                const lead = conversations.find((item) => item.id === draggedId)
                if (lead) moveLead(lead, stage)
              }}
              className={`rem-pane flex w-72 shrink-0 flex-col p-3 ${over === stage ? '!border-action !bg-action/15' : ''}`}
            >
              <header className={`rem-tile rem-tile-compact ${STAGE_TONE[stage]} px-3 py-2.5`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">{stageLabel(stage)}</h2>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-text-muted tabular-nums">
                    <Count value={leads.length} format={fmtInt} duration={0.6} />
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold tabular-nums">
                  <Count value={stageValue} format={fmtAed} duration={0.8} />
                </p>
              </header>

              <div className="mt-3 min-h-0 flex-1 space-y-2.5 overflow-auto pr-0.5">
                {leads.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-text-muted">
                    No leads here
                  </p>
                ) : (
                  leads.map((lead) => {
                    const leadMsgs = messages[lead.id] ?? []
                    const value = estimateLeadValue(lead, leadMsgs)
                    const brief = extractBuyerBrief(lead, leadMsgs)
                    const dwellMs = timeInStageMs(lead, now)
                    const stuck =
                      ACTIVE_STAGES.includes(lead.leadStage) && dwellMs >= 2 * 86_400_000
                    const quietHot = isQuietHotLead(lead, now)

                    return (
                      <motion.div
                        key={lead.id}
                        layout
                        layoutId={`lead-card-${lead.id}`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      >
                        <article
                          draggable
                          onDragStart={(event) => event.dataTransfer.setData('text/lead', lead.id)}
                          className="cursor-grab rounded-xl border border-line bg-surface p-3 shadow-sm hover:border-action active:cursor-grabbing"
                        >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/admin?chat=${lead.id}`}
                            className="min-w-0 flex-1 truncate text-sm font-semibold text-ink hover:text-action-dark hover:underline"
                          >
                            {lead.visitorName}
                          </Link>
                          <ScoreIcon score={lead.leadScore} />
                        </div>

                        <p className="mt-1 text-sm font-bold text-ink tabular-nums">
                          {formatPrice(value)}
                        </p>

                        <p className="mt-0.5 truncate text-xs text-text-muted">
                          {brief.area ?? (lead.company || lead.source)}
                          {brief.beds ? ` · ${brief.beds}` : ''}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium tabular-nums ${
                              stuck
                                ? 'bg-urgent/10 text-urgent'
                                : 'bg-surface-muted text-text-muted'
                            }`}
                          >
                            <Clock size={11} aria-hidden="true" />
                            {formatDaysOrHours(dwellMs)} in stage
                          </span>
                          {brief.goldenVisa ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-md bg-success/10 px-2 py-0.5 font-semibold text-success"
                              title="May qualify for UAE Golden Visa (≥ AED 2M)"
                            >
                              <Award size={11} aria-hidden="true" /> Visa
                            </span>
                          ) : null}
                          {quietHot ? (
                            <span className="rounded-md bg-warning-soft px-2 py-0.5 font-semibold text-warning">
                              Quiet hot
                            </span>
                          ) : null}
                        </div>

                        {lead.leadStage === 'lost' ? (
                          <select
                            value={lead.lostReason ?? ''}
                            onChange={(event) => setLostReason(lead.id, event.target.value)}
                            aria-label={`Why was ${lead.visitorName} lost`}
                            className="mt-2 min-h-[36px] w-full rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                          >
                            <option value="" disabled>Why lost?</option>
                            {LOST_REASONS.map((reason) => (
                              <option key={reason}>{reason}</option>
                            ))}
                          </select>
                        ) : null}

                        {lead.visit ? (
                          <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-action-dark tabular-nums">
                            <Calendar size={12} aria-hidden="true" /> {lead.visit.slot}
                          </p>
                        ) : null}

                        <div className="mt-2.5 border-t border-line/60 pt-2">
                          <label className="block">
                            <span className="sr-only">Move {lead.visitorName} to stage</span>
                            <select
                              value={lead.leadStage}
                              onChange={(event) => moveLead(lead, event.target.value as LeadStage)}
                              className="min-h-[40px] w-full rounded-lg border border-line bg-surface-muted px-2.5 text-xs font-semibold text-ink outline-none focus:border-action"
                            >
                              {STAGES.map((option) => (
                                <option key={option} value={option}>
                                  Move to: {stageLabel(option)}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        </article>
                      </motion.div>
                    )
                  })
                )}
              </div>
            </section>
          )
        })}
      </div>
    </PageShell>
  )
}
