import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'motion/react'
import { ArrowRight, Check, Clock, Download, MessageSquare } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { computeDashboardMetrics, estimateLeadValue, isQuietHotLead } from '../lib/crm'
import { formatDuration, stageLabel } from '../lib/format'
import { formatPrice } from '../lib/properties'
import { useVisitors } from '../mock/presence'
import { needsAttentionNow } from '../mock/store'
import { EXPO, CALM, IN_OUT, useElementSize } from './motion'
import { NotificationBell } from './NotificationBell'
import {
  Count,
  Delta,
  InfoDot,
  Land,
  Odometer,
  RiseTitle,
  Segmented,
} from './motionPrimitives'

type Scope = 'all' | 'bot' | 'human'
const SCOPES: ReadonlyArray<{ id: Scope; label: string }> = [
  { id: 'all', label: 'Overview' },
  { id: 'bot', label: 'REM Bot' },
  { id: 'human', label: 'Team' },
]

const YEAR = 2026
const CUR_MONTH = 11 // Dec (0-indexed) — last two bars are simulated forecast
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/* Simulated monthly inquiry volume pattern (in AED millions) scaled dynamically to live CRM value. */
const BASE_SERIES: Record<'bot' | 'human', Record<'cur' | 'prev', number[]>> = {
  bot: {
    cur: [4.2, 5.1, 6.4, 5.8, 7.2, 8.9, 8.1, 7.6, 9.2, 10.4, 11.2, 12.6],
    prev: [3.1, 3.8, 4.6, 4.4, 5.5, 6.8, 6.1, 5.7, 6.9, 7.5, 8.4, 9.6],
  },
  human: {
    cur: [3.4, 3.8, 4.5, 4.9, 5.2, 6.6, 6.2, 5.9, 6.8, 7.3, 8.1, 9.2],
    prev: [2.8, 3.1, 3.7, 3.9, 4.2, 5.2, 4.9, 4.7, 5.4, 5.8, 6.5, 7.4],
  },
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAYPARTS = ['12 AM – 8 AM', '8 AM – 12 PM', '12 PM – 4 PM', '4 PM – 12 AM']
const DAYPART_SHORT = ['12–8a', '8a–12p', '12–4p', '4p–12a']

const BASE_HEAT: Record<'bot' | 'human', number[][]> = {
  bot: [
    [14, 12, 16, 18, 22, 29, 25],
    [34, 31, 38, 35, 33, 46, 51],
    [42, 39, 45, 50, 44, 62, 65],
    [58, 53, 64, 60, 51, 44, 56],
  ],
  human: [
    [2, 1, 2, 2, 3, 4, 3],
    [18, 16, 21, 20, 19, 28, 24],
    [26, 24, 30, 32, 29, 36, 31],
    [22, 20, 25, 24, 21, 18, 19],
  ],
}

const formatM = (n: number) => `AED ${n.toFixed(1)}M`
const formatShortAed = (n: number) => {
  if (n >= 1_000_000) return `AED ${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `AED ${Math.round(n / 1_000)}k`
  return `AED ${Math.round(n)}`
}
const fillY = (v: number, max: number) => (1 - Math.min(1, v / Math.max(0.01, max))) * 100

function monthlySeries(scope: Scope, year: 'cur' | 'prev', scale: number): number[] {
  const raw =
    scope !== 'all'
      ? BASE_SERIES[scope][year]
      : BASE_SERIES.bot[year].map((val, i) => val + BASE_SERIES.human[year][i])
  return raw.map((val) => +(val * scale).toFixed(2))
}

function axisCeiling(values: number[]): number {
  const top = Math.max(1, ...values) * 1.08
  const step = [1, 2, 3, 4, 5, 8, 10, 15, 20, 25, 30].find((st) => st * 4 >= top) ?? Math.ceil(top / 4)
  return step * 4
}

export function DashboardPage() {
  const { conversations, messages, teammates } = useSupportState()
  const visitors = useVisitors()
  const now = useNow(15_000)
  const [scope, setScope] = useState<Scope>('all')
  const [exported, setExported] = useState(false)
  const [toastText, setToastText] = useState<string | null>(null)

  const scopedConversations = useMemo(() => {
    if (scope === 'all') return conversations
    return conversations.filter((item) => item.handler === scope)
  }, [conversations, scope])

  const metrics = useMemo(
    () => computeDashboardMetrics(scopedConversations, messages, now),
    [scopedConversations, messages, now],
  )

  // Always compute urgent attention using the exact same helper as InboxPage.
  const attention = useMemo(
    () => conversations.filter((item) => needsAttentionNow(item, now)).length,
    [conversations, now],
  )
  const scopedAttention = useMemo(
    () => scopedConversations.filter((item) => needsAttentionNow(item, now)).length,
    [scopedConversations, now],
  )
  const qualifiedCount = useMemo(
    () =>
      scopedConversations.filter(
        (c) => c.leadStage === 'qualified' || c.leadStage === 'proposal' || c.leadStage === 'won',
      ).length,
    [scopedConversations],
  )
  const visitsCount = useMemo(
    () => scopedConversations.filter((c) => Boolean(c.visit)).length,
    [scopedConversations],
  )
  const openCount = useMemo(
    () => scopedConversations.filter((c) => !c.resolved).length,
    [scopedConversations],
  )
  const assignedCount = useMemo(
    () => scopedConversations.filter((c) => Boolean(c.assignedTo)).length,
    [scopedConversations],
  )

  const totalPipelineM = Math.max(0.5, (metrics.activePipelineValue + metrics.wonValue) / 1_000_000)
  const scaleFactor = useMemo(() => {
    const basePeak = scope === 'all' ? 12 : 6
    return Math.max(0.35, Math.min(2.2, totalPipelineM / basePeak))
  }, [scope, totalPipelineM])

  // Real-feeling composite CRM health score (0-100) derived from current conversations.
  const healthScore = useMemo(() => {
    const total = Math.max(1, scopedConversations.length)
    const slaHealthy = 1 - Math.min(1, scopedAttention / total)
    const assignRatio = assignedCount / total
    const qualRatio = qualifiedCount / total
    const replyBonus = metrics.avgResponseSec == null ? 0.65 : metrics.avgResponseSec <= 60 ? 1 : metrics.avgResponseSec <= 300 ? 0.8 : 0.55
    const score = Math.round((slaHealthy * 0.35 + assignRatio * 0.25 + qualRatio * 0.2 + replyBonus * 0.2) * 100)
    return Math.max(38, Math.min(98, score))
  }, [scopedConversations.length, scopedAttention, assignedCount, qualifiedCount, metrics.avgResponseSec])

  const healthNote: [string, string] = useMemo(() => {
    if (healthScore >= 80) {
      return [
        'Healthy response pace',
        'Most active buyer leads have an owner and sit inside your reply target.',
      ]
    }
    if (healthScore >= 60) {
      return [
        'Room to tighten follow-ups',
        `${scopedAttention} waiting chat${scopedAttention === 1 ? '' : 's'} need quick attention to lift conversion.`,
      ]
    }
    return [
      'Urgent queue needs review',
      'Assign open chats and clear SLA alerts to protect hot buyer deals.',
    ]
  }, [healthScore, scopedAttention])

  const teamStats = useMemo(
    () =>
      teammates.map((name) => {
        const owned = scopedConversations.filter((c) => c.assignedTo === name)
        const urgent = owned.filter((c) => needsAttentionNow(c, now)).length
        const quietHot = owned.filter((c) => isQuietHotLead(c, now)).length
        const value = owned.reduce((sum, c) => sum + estimateLeadValue(c, messages[c.id] ?? []), 0)
        return { name, count: owned.length, urgent, quietHot, value }
      }),
    [teammates, scopedConversations, messages, now],
  )

  const curSeries = useMemo(() => monthlySeries(scope, 'cur', scaleFactor), [scope, scaleFactor])
  const last3Bars = curSeries.slice(CUR_MONTH - 4, CUR_MONTH - 1)
  const sparkPoints = curSeries.slice(CUR_MONTH - 8, CUR_MONTH)
  const equaliserVals = [0.42, 0.56, 0.48, 0.66, 0.6, 0.78, 0.54, 0.85, 0.72, Math.max(0.28, Math.min(1, metrics.conversionRate / 35))]

  function exportCsv() {
    const label = scope === 'all' ? 'overview' : scope
    const rows: Array<Array<string | number>> = [
      ['REM Real Estate Matchmaker', `Stats export (${label}, demo data)`],
      [],
      ['Metric', 'Value'],
      ['Active pipeline (AED est.)', metrics.activePipelineValue],
      ['Won deals (AED est.)', metrics.wonValue],
      ['Qualified leads', qualifiedCount],
      ['Site visits requested', visitsCount],
      ['Needs attention', attention],
      ['Conversion rate', `${metrics.conversionRate}%`],
      ['CRM health score', `${healthScore}/100`],
      [],
      ['Area', 'Leads', 'Est. Value (AED)'],
      ...metrics.demandByArea.map((a) => [a.area, a.count, a.value]),
    ]
    const csv = rows
      .map((row) =>
        row
          .map((cell) => (/[",\n]/.test(String(cell)) ? `"${String(cell).replace(/"/g, '""')}"` : String(cell)))
          .join(','),
      )
      .join('\n')
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `rem-stats-${label}-${YEAR}.csv`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      // Sandboxed iframe previews can block downloads; status pill still confirms action.
    }
    setExported(true)
    setToastText(`Exported rem-stats-${label}-${YEAR}.csv`)
    window.setTimeout(() => setExported(false), 1800)
    window.setTimeout(() => setToastText(null), 2800)
  }

  return (
    <div className="rem-dash relative min-h-0 flex-1 overflow-auto">
      {/* Subtle drifting ambient mesh behind glass panes */}
      <div className="rem-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-75" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <div className="relative mx-auto max-w-[1440px] space-y-5 p-4 pb-10 md:p-6">
        {/* Header Row */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <RiseTitle text="Dashboard" />
            <div
              className="inline-flex h-9 items-center gap-2 rounded-full bg-[#bce8d7] pl-3 pr-3.5 text-xs font-semibold text-[#052844] shadow-sm"
              title="Live website visitors right now"
            >
              <span className="rem-ping relative h-[7px] w-[7px] rounded-full bg-[#166534]" aria-hidden="true" />
              <Odometer value={visitors.length} />
              <span className="font-medium">live now</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <p className="hidden items-center gap-1.5 text-xs text-text-muted xl:inline-flex">
              <Clock size={14} aria-hidden="true" />
              Live CRM snapshot · demo trends scaled locally
            </p>
            <NotificationBell variant="dashboard" />
          </div>
        </header>

        {/* Controls Bar */}
        <motion.div
          className="flex flex-wrap items-center justify-between gap-3"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EXPO, delay: 0.1 }}
        >
          <Segmented
            tabs
            label="Conversation handler scope"
            items={SCOPES}
            value={scope}
            onChange={setScope}
            counts={{
              all: conversations.length,
              bot: conversations.filter((c) => c.handler === 'bot').length,
              human: conversations.filter((c) => c.handler === 'human').length,
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin?filter=attention"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-surface/80 px-4 text-xs font-semibold text-ink shadow-sm backdrop-blur transition-colors hover:border-action hover:bg-surface"
            >
              <MessageSquare size={14} aria-hidden="true" />
              Urgent queue
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  attention > 0 ? 'bg-urgent/15 text-urgent' : 'bg-surface-muted text-text-muted'
                }`}
              >
                {attention}
              </span>
            </Link>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-action px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-action-dark"
            >
              <motion.span
                key={String(exported)}
                initial={{ scale: 0.65, rotate: -15 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ duration: 0.35, ease: CALM }}
                className="inline-flex"
              >
                {exported ? <Check size={14} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
              </motion.span>
              {exported ? 'Exported' : 'Export'}
            </button>
          </div>
        </motion.div>

        {/* Row 1: 4 Pastel KPI Tiles */}
        <section aria-label="Key CRM figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile
            i={0}
            tone="sky"
            label="Active pipeline"
            tip="Estimated AED value of open leads across active stages."
            value={metrics.activePipelineValue}
            format={formatShortAed}
            delta={12.4}
            more="Open pipeline"
            to="/admin/pipeline"
          >
            <MiniBars values={last3Bars} delay={0.35} />
          </KpiTile>

          <KpiTile
            i={1}
            tone="mint"
            label="Closed won value"
            tip="Estimated AED value of leads currently in Won stage."
            value={metrics.wonValue}
            format={formatShortAed}
            delta={metrics.wonValue > 0 ? 8.6 : 0}
            more="See won deals"
            to="/admin/pipeline"
          >
            <MiniSpark values={sparkPoints} delay={0.4} />
          </KpiTile>

          <KpiTile
            i={2}
            tone="lemon"
            label="Qualified leads"
            tip="Share of leads reaching Qualified, Offer, or Won."
            value={qualifiedCount}
            format={(n) => `${Math.round(n)}`}
            delta={visitsCount > 0 ? 6.2 : 0}
            more={`${visitsCount} site visit${visitsCount === 1 ? '' : 's'} booked`}
            to="/admin/today"
          >
            <MiniRing
              share={scopedConversations.length ? qualifiedCount / scopedConversations.length : 0}
              delay={0.45}
            />
          </KpiTile>

          <KpiTile
            i={3}
            tone="coral"
            label="Conversion rate"
            tip="Percentage of leads converted to Won. Also tracks avg reply speed."
            value={metrics.conversionRate}
            format={(n) => `${Math.round(n)}%`}
            delta={metrics.avgResponseSec && metrics.avgResponseSec > 180 ? -1.4 : 2.1}
            points
            more={
              metrics.avgResponseSec != null
                ? `Avg reply ${formatDuration(metrics.avgResponseSec)}`
                : `${openCount} open chats`
            }
            to="/admin?filter=attention"
          >
            <Equaliser values={equaliserVals} delay={0.5} />
          </KpiTile>
        </section>

        {/* Row 2: Performance Gauge (4 cols) + Gliding-Lens Monthly Chart (8 cols) */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Land i={1} label="CRM performance score" className="rem-ocean flex flex-col p-5 xl:col-span-4">
            <header className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-white">
                CRM health
                <InfoDot text="Composite 0–100 score from SLA compliance, owner assignment, qualification, and reply speed." />
              </h2>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/80 tabular-nums">
                {metrics.quietHotCount} quiet hot
              </span>
            </header>

            <HealthGauge score={healthScore} delta={scope === 'bot' ? 4 : scope === 'human' ? 2 : 3} />

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={healthNote[0]}
                className="mt-4 space-y-1"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
                transition={{ duration: 0.4, ease: CALM }}
              >
                <h3 className="text-sm font-semibold text-white">{healthNote[0]}</h3>
                <p className="text-xs leading-5 text-white/75">{healthNote[1]}</p>
              </motion.div>
            </AnimatePresence>

            <Link
              to="/admin?filter=attention"
              className="mt-auto inline-flex min-h-[40px] items-center gap-1.5 self-start pt-4 text-xs font-semibold text-[#9ccbf2] underline decoration-white/25 underline-offset-4 hover:decoration-current"
            >
              Review urgent queue <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </Land>

          <Land i={2} label="Monthly inquiry pipeline" className="rem-pane p-5 xl:col-span-8">
            <MonthlyPipelineChart scope={scope} scaleFactor={scaleFactor} />
          </Land>
        </div>

        {/* Row 3: Activity Heatmap (7 cols) + Interactive Demand Donut (5 cols) */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Land i={3} label="Inquiries by time" className="rem-pane p-5 xl:col-span-7">
            <ActivityHeatmap scope={scope} />
          </Land>

          <Land i={4} label="Demand breakdown" className="rem-pane p-5 xl:col-span-5">
            <DemandDonut
              scope={scope}
              areas={metrics.demandByArea}
              budgets={metrics.demandByBudget}
              totalLeads={scopedConversations.length}
            />
          </Land>
        </div>

        {/* Row 4: Conversion Funnel & Team Workload */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Land i={5} label="Conversion funnel" className="rem-pane p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink">Conversion funnel</h2>
              <span className="text-xs text-text-muted">Cumulative leads by stage</span>
            </div>
            <ul className="mt-4 space-y-3.5">
              {metrics.funnel.map((row, idx) => (
                <li key={row.stage}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-ink">{stageLabel(row.stage)}</span>
                    <span className="text-xs text-text-muted tabular-nums">
                      <strong className="text-sm text-ink">
                        <Count value={row.count} format={(n) => `${Math.round(n)}`} duration={0.8} delay={0.1 + idx * 0.05} />
                      </strong>{' '}
                      · {row.percentOfTotal}%
                      {row.stepRate != null ? ` (${row.stepRate}% from prev)` : ''}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-surface-subtle">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.65, ease: EXPO, delay: 0.12 + idx * 0.06 }}
                      className="h-full origin-left rounded-full bg-action"
                      style={{ width: `${Math.max(row.count ? 6 : 0, row.percentOfTotal)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Land>

          <Land i={6} label="Team workload" className="rem-pane p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink">Team workload</h2>
              <span className="text-xs text-text-muted">Live assigned deals</span>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-text-muted">
                    <th className="pb-2 font-semibold">Agent</th>
                    <th className="pb-2 text-right font-semibold">Leads</th>
                    <th className="pb-2 text-right font-semibold">Urgent</th>
                    <th className="pb-2 text-right font-semibold">Pipeline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {teamStats.map((agent, idx) => (
                    <motion.tr
                      key={agent.name}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, ease: CALM, delay: 0.12 + idx * 0.04 }}
                      className="transition-colors hover:bg-surface-muted/60"
                    >
                      <td className="py-3 font-medium text-ink">
                        {agent.name}
                        {agent.quietHot > 0 ? (
                          <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning tabular-nums">
                            {agent.quietHot} quiet hot
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 text-right tabular-nums text-text-muted">{agent.count}</td>
                      <td
                        className={`py-3 text-right font-semibold tabular-nums ${
                          agent.urgent ? 'text-urgent' : 'text-text-muted'
                        }`}
                      >
                        {agent.urgent}
                      </td>
                      <td className="py-3 text-right font-semibold text-ink tabular-nums">
                        {formatPrice(agent.value)}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Land>
        </div>
      </div>

      {/* Confirmation toast */}
      <div className="pointer-events-none fixed inset-x-4 bottom-5 z-40 grid justify-items-center" role="status" aria-live="polite">
        <AnimatePresence>
          {toastText ? (
            <motion.div
              key={toastText}
              initial={{ opacity: 0, y: 16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96, transition: { duration: 0.18 } }}
              transition={{ duration: 0.35, ease: CALM }}
              className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#052844] py-2 pl-2.5 pr-4 text-xs font-semibold text-white shadow-xl"
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-[#bce8d7] text-[#052844]">
                <Check size={13} strokeWidth={2.5} aria-hidden="true" />
              </span>
              {toastText}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  )
}

/* ── KPI Tile + Mini Charts ── */
function KpiTile({
  i,
  tone,
  label,
  tip,
  value,
  format,
  delta,
  points,
  more,
  to,
  children,
}: {
  i: number
  tone: 'sky' | 'mint' | 'lemon' | 'coral'
  label: string
  tip: string
  value: number
  format: (n: number) => string
  delta: number
  points?: boolean
  more: string
  to: string
  children: ReactNode
}) {
  return (
    <motion.article
      className={`rem-tile rem-tile-${tone} grid min-w-0 gap-3 px-5 pb-4 pt-[18px]`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: CALM, delay: 0.14 + i * 0.06 }}
      whileHover={{ y: -3, transition: { duration: 0.3, ease: CALM } }}
    >
      <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--tile-muted)' }}>
        {label}
        <InfoDot text={tip} />
      </h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="whitespace-nowrap font-display text-[26px] font-semibold leading-[1.1] tracking-[-0.025em] tabular-nums">
            <Count value={value} format={format} duration={1.1} delay={0.25} />
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs" style={{ color: 'var(--tile-muted)' }}>
            <Delta v={delta} points={points} />
            <span className="hidden sm:inline">demo vs prev</span>
          </p>
        </div>
        <div className="flex h-11 w-[84px] shrink-0 items-end justify-end" aria-hidden="true">
          {children}
        </div>
      </div>
      <Link
        to={to}
        className="inline-flex w-full items-center gap-1.5 border-t border-dashed pt-2.5 text-xs font-semibold underline decoration-current/30 underline-offset-[3px] hover:decoration-current"
        style={{ color: 'var(--tile-muted)', borderColor: 'var(--tile-line)' }}
      >
        {more}
      </Link>
    </motion.article>
  )
}

function MiniBars({ values, delay }: { values: number[]; delay: number }) {
  const max = Math.max(0.1, ...values)
  return (
    <span className="flex h-[42px] items-stretch gap-[5px]">
      {values.map((v, i) => (
        <span
          key={i}
          className="relative w-[13px] overflow-hidden rounded-[5px]"
          style={{ background: 'var(--tile-well)' }}
        >
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{ background: i === values.length - 1 ? 'var(--tile-c1)' : 'var(--tile-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillY(v * 0.92, max)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.08 }}
          />
        </span>
      ))}
    </span>
  )
}

function MiniSpark({ values, delay }: { values: number[]; delay: number }) {
  const id = useId().replace(/:/g, '')
  const lo = Math.min(...values) * 0.9
  const hi = Math.max(lo + 0.1, ...values)
  const pts = values.map((v, i) => [4 + i * (76 / Math.max(1, values.length - 1)), 34 - ((v - lo) / (hi - lo)) * 28] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const end = pts[pts.length - 1] ?? [80, 20]
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs>
        <linearGradient id={`${id}sg`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--tile-c1)', stopOpacity: 0.25 }} />
          <stop offset="1" style={{ stopColor: 'var(--tile-c1)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path
        d={`${line} L80 40 L4 40 Z`}
        fill={`url(#${id}sg)`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.7, delay: delay + 0.45 }}
      />
      <motion.path
        d={line}
        fill="none"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: 'var(--tile-c1)' }}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.1, ease: IN_OUT, delay }}
      />
      <motion.circle
        cx={end[0]}
        cy={end[1]}
        r={3.2}
        strokeWidth={2.2}
        style={{ fill: '#ffffff', stroke: 'var(--tile-c1)' }}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.4, ease: CALM, delay: delay + 0.95 }}
      />
    </svg>
  )
}

function MiniRing({ share, delay }: { share: number; delay: number }) {
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} style={{ stroke: 'var(--tile-well)' }} />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          strokeLinecap="round"
          style={{ stroke: 'var(--tile-c1)' }}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.max(0.02, Math.min(1, share)) }}
          transition={{ duration: 1.1, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-bold tabular-nums">
        <Count value={share * 100} format={(n) => `${Math.round(n)}%`} duration={1.1} delay={delay} />
      </b>
    </span>
  )
}

function Equaliser({ values, delay }: { values: number[]; delay: number }) {
  return (
    <span className="flex h-[42px] items-stretch gap-[3px]">
      {values.map((v, i) => (
        <span
          key={i}
          className="relative w-[5px] overflow-hidden rounded-[3px]"
          style={{ background: 'var(--tile-well)' }}
        >
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{ background: i === values.length - 1 ? 'var(--tile-c1)' : 'var(--tile-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${fillY(v, 1)}%` }}
            transition={{ duration: 0.75, ease: EXPO, delay: delay + i * 0.035 }}
          />
        </span>
      ))}
    </span>
  )
}

/* ── Semicircular Health Gauge with Lighting Tick Marks ── */
const TICKS = 31
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r1 = 104
  const r2 = i % 5 === 0 ? 113 : 109
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  }
})

function HealthGauge({ score, delta }: { score: number; delta: number }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? score : 0)
  const firstRef = useRef(true)

  useEffect(() => {
    if (reduce) {
      mv.set(score)
      return
    }
    const ctrl = animate(mv, score, {
      duration: 1.4,
      delay: firstRef.current ? 0.3 : 0,
      ease: IN_OUT,
    })
    firstRef.current = false
    return () => ctrl.stop()
  }, [score, reduce, mv])

  const pathLength = useTransform(mv, (x) => x / 100)
  const kx = useTransform(mv, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI))
  const ky = useTransform(mv, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI))
  const txt = useTransform(mv, (x) => String(Math.round(x)))
  const [lit, setLit] = useState(reduce ? Math.round((score / 100) * (TICKS - 1)) : -1)

  useMotionValueEvent(mv, 'change', (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1
    setLit((prev) => (prev === n ? prev : n))
  })

  return (
    <div className="relative mx-auto mt-1 w-full max-w-[290px]">
      <svg
        viewBox="0 0 240 136"
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={`CRM health score ${score} of 100`}
      >
        <defs>
          <linearGradient id={`${id}gg`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#a9d2f1" />
            <stop offset="0.55" stopColor="#7ad9ba" />
            <stop offset="1" stopColor="#f3e4a0" />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((tick, idx) => (
            <line
              key={idx}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              stroke="#ffffff"
              strokeWidth={2}
              strokeLinecap="round"
              style={{ opacity: idx <= lit ? 0.9 : 0.16, transition: 'opacity 0.25s' }}
            />
          ))}
        </g>
        <path d={GAUGE_ARC} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={16} strokeLinecap="round" />
        <motion.path
          d={GAUGE_ARC}
          fill="none"
          stroke={`url(#${id}gg)`}
          strokeWidth={16}
          strokeLinecap="round"
          style={{ pathLength }}
        />
        <motion.circle r={10} cx={kx} cy={ky} fill="#052844" stroke="#ffffff" strokeWidth={3} />
        <motion.circle r={4} cx={kx} cy={ky} fill="#9ee5cc" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-2">
          <motion.b className="font-display text-[36px] font-semibold leading-none tracking-[-0.03em] text-white tabular-nums">
            {txt}
          </motion.b>
          <span className="inline-flex items-center rounded-full bg-[#8fe3c4]/20 px-2 py-0.5 text-[11px] font-bold text-[#8fe3c4] tabular-nums">
            {delta >= 0 ? '+' : '−'}
            {Math.abs(delta)}
          </span>
        </p>
        <small className="text-xs text-white/65">of 100 points</small>
      </div>
    </div>
  )
}

/* ── Monthly Bar Chart with Travelling Gradient Lens & Riding Tooltip ── */
function MonthlyPipelineChart({ scope, scaleFactor }: { scope: Scope; scaleFactor: number }) {
  const [year, setYear] = useState<'cur' | 'prev'>('cur')
  const [pinned, setPinned] = useState(CUR_MONTH - 2)
  const [shown, setShown] = useState(CUR_MONTH - 2)
  const [capPulse, setCapPulse] = useState(0)
  const [entered, setEntered] = useState(false)
  const [setPlotEl, plot] = useElementSize<HTMLDivElement>()
  const colsRef = useRef<HTMLDivElement>(null)
  const btnsRef = useRef<(HTMLButtonElement | null)[]>([])
  const reduce = useReducedMotion()

  useEffect(() => {
    const timer = window.setTimeout(() => setEntered(true), reduce ? 0 : 1200)
    return () => window.clearTimeout(timer)
  }, [reduce])

  const data = useMemo(() => monthlySeries(scope, year, scaleFactor), [scope, year, scaleFactor])
  const curData = useMemo(() => monthlySeries(scope, 'cur', scaleFactor), [scope, scaleFactor])
  const prevData = useMemo(() => monthlySeries(scope, 'prev', scaleFactor), [scope, scaleFactor])
  const max = axisCeiling([...curData, ...prevData])
  const isForecast = (i: number) => year === 'cur' && i >= CUR_MONTH - 1
  const completed = data.filter((_, i) => !isForecast(i))
  const avg = completed.reduce((a, b) => a + b, 0) / Math.max(1, completed.length)
  const totalM = completed.reduce((a, b) => a + b, 0)
  const yr = year === 'cur' ? YEAR : YEAR - 1
  const activeVal = data[shown] ?? 0
  const yoy =
    year === 'cur'
      ? ((curData[shown] ?? 0) - (prevData[shown] ?? 1)) / Math.max(0.1, prevData[shown] ?? 1)
      : null

  const H = plot.h || 236
  const barTop = (H * fillY(activeVal, max)) / 100
  const tipY = Math.max(-8, barTop - 94 - 14)

  const nearestIndex = (clientX: number) => {
    const box = colsRef.current?.getBoundingClientRect()
    if (!box || !box.width) return shown
    return Math.max(0, Math.min(11, Math.floor(((clientX - box.left) / box.width) * 12)))
  }

  const onKey = (i: number) => (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const next =
      event.key === 'ArrowRight'
        ? i + 1
        : event.key === 'ArrowLeft'
          ? i - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 11
              : -1
    if (next < 0 || next > 11) return
    event.preventDefault()
    setPinned(next)
    setShown(next)
    btnsRef.current[next]?.focus()
  }

  const glide = entered ? { duration: 0.45, ease: EXPO } : { duration: 0.65, ease: EXPO, delay: 1.0 }

  return (
    <>
      <header className="mb-4 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
          Pipeline volume
          <InfoDot text="Simulated monthly AED inquiry trend scaled to your live CRM pipeline. Nov–Dec are forecast." />
        </h2>
        <span className="text-xs text-text-muted tabular-nums">
          AED {totalM.toFixed(1)}M {year === 'cur' ? 'ytd (demo)' : `in ${YEAR - 1}`}
        </span>
        <div className="ml-auto">
          <Segmented
            small
            label="Year"
            items={[
              { id: 'prev', label: String(YEAR - 1) },
              { id: 'cur', label: String(YEAR) },
            ]}
            value={year}
            onChange={setYear}
          />
        </div>
      </header>

      <div className="relative pb-7 pt-2">
        <div ref={setPlotEl} className="relative h-[236px] max-sm:h-[205px]">
          {/* Animated dashed Y-axis lines */}
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="relative h-0 pl-14 max-sm:pl-12">
                <motion.i
                  className="block origin-left border-t border-dashed border-line"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.9, ease: EXPO, delay: 0.35 + i * 0.05 }}
                />
                <span className="absolute left-0 -top-2 w-12 text-right text-[11px] text-text-muted tabular-nums max-sm:w-10">
                  <Count value={max * (1 - i / 4)} format={(n) => (n < 0.2 ? '0' : `${Math.round(n)}M`)} duration={0.7} />
                </span>
              </div>
            ))}
          </div>

          {/* Animated average dashed line */}
          <motion.div
            className="pointer-events-none absolute left-14 right-0 top-0 z-[2] h-0 border-t-[1.5px] border-dashed border-[#c45d3f] max-sm:left-12"
            initial={{ opacity: 0, y: H }}
            animate={{ opacity: 1, y: H * (1 - avg / max) }}
            transition={{ duration: 0.85, ease: EXPO, delay: entered ? 0.1 : 0.95 }}
            aria-hidden="true"
          >
            <span className="absolute -top-[21px] right-0 rounded-md bg-action/12 px-2 py-px text-[11px] font-semibold text-action-dark tabular-nums">
              avg {avg.toFixed(1)}M
            </span>
          </motion.div>

          {/* Bars + travelling lens */}
          <div
            ref={colsRef}
            role="group"
            aria-label={`Monthly pipeline trend, ${yr}. Use arrow keys to inspect each month.`}
            className="absolute inset-y-0 left-14 right-0 grid grid-cols-12 max-sm:left-12"
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse') {
                const idx = nearestIndex(e.clientX)
                if (idx !== shown) setShown(idx)
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setShown(pinned)
            }}
            onClick={(e) => {
              const idx = nearestIndex(e.clientX)
              setPinned(idx)
              setShown(idx)
              setCapPulse((k) => k + 1)
            }}
          >
            {/* Gliding gradient lens bar */}
            <motion.div
              className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center"
              style={{ width: 'calc(100% / 12)' }}
              initial={{ x: '0%', opacity: 0 }}
              animate={{ x: `${shown * 100}%`, opacity: 1 }}
              transition={{ x: glide, opacity: { duration: 0.25, delay: entered ? 0 : 1.0 } }}
              aria-hidden="true"
            >
              <span className="relative h-full w-[min(30px,68%)] overflow-hidden rounded-full">
                <motion.span
                  className={`rem-lens absolute inset-0 rounded-full ${isForecast(shown) ? 'is-fc' : ''}`}
                  initial={{ y: '100%' }}
                  animate={{ y: `${fillY(activeVal, max)}%` }}
                  transition={entered ? { duration: 0.5, ease: EXPO } : { duration: 0.7, ease: EXPO, delay: 1.0 }}
                >
                  <motion.span
                    key={capPulse}
                    className="absolute left-1/2 top-[7px] -ml-[5px] h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.3)]"
                    initial={{ scale: capPulse ? 1.8 : 1 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.5, ease: CALM }}
                  />
                </motion.span>
              </span>
            </motion.div>

            {MONTHS.map((m, i) => (
              <button
                key={m}
                ref={(el) => {
                  btnsRef.current[i] = el
                }}
                type="button"
                tabIndex={i === pinned ? 0 : -1}
                aria-label={`${m} ${yr}: ${formatM(data[i] ?? 0)}${isForecast(i) ? ' forecast' : ''}`}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onKeyDown={onKey(i)}
                className="relative flex h-full justify-center rounded-[10px] focus-visible:outline-offset-[-2px]"
              >
                <span className="relative h-full w-[min(30px,68%)] overflow-hidden rounded-full">
                  <motion.span
                    className={`absolute inset-0 rounded-full ${isForecast(i) ? 'rem-hatch-fc' : 'rem-hatch'}`}
                    initial={{ y: '100%' }}
                    animate={{ y: `${fillY(data[i] ?? 0, max)}%` }}
                    transition={{
                      duration: entered ? 0.65 : 0.9,
                      ease: EXPO,
                      delay: (entered ? 0.03 : 0.35) + i * (entered ? 0.025 : 0.04),
                    }}
                  />
                </span>
                <span
                  className={`absolute -bottom-6 text-[11px] transition-colors ${
                    i === shown ? 'font-semibold text-ink' : 'text-text-muted'
                  }`}
                >
                  {m}
                </span>
              </button>
            ))}

            {/* Floating tooltip riding smoothly with the lens */}
            <motion.div
              className="pointer-events-none absolute left-0 top-0 z-[3]"
              style={{ width: 'calc(100% / 12)' }}
              initial={{ x: '0%', y: tipY, opacity: 0, scale: 0.92 }}
              animate={{ x: `${shown * 100}%`, y: tipY, opacity: 1, scale: 1 }}
              transition={{
                x: glide,
                y: glide,
                opacity: { duration: 0.3, delay: entered ? 0 : 1.25 },
                scale: { duration: 0.4, ease: CALM, delay: entered ? 0 : 1.25 },
              }}
              aria-hidden="true"
            >
              <motion.div
                className="rem-tip absolute left-1/2 top-0 min-w-[168px] rounded-xl px-3 py-2.5 text-xs"
                initial={false}
                animate={{ x: `-${10 + (shown / 11) * 80}%` }}
                transition={glide}
              >
                <p className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
                  <span>
                    {MONTHS[shown]} {yr}
                  </span>
                  {isForecast(shown) ? (
                    <em className="rounded bg-white/15 px-1.5 py-px text-[10px] not-italic">Forecast</em>
                  ) : null}
                </p>
                <dl className="m-0 grid gap-1 tabular-nums">
                  <div className="flex justify-between gap-4">
                    <dt className="opacity-70">Est. value</dt>
                    <dd className="m-0 font-semibold">
                      <Count value={activeVal} format={formatM} duration={0.45} />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="opacity-70">Inquiries</dt>
                    <dd className="m-0 font-semibold">
                      <Count value={Math.max(2, activeVal * 2.6)} format={(n) => `${Math.round(n)}`} duration={0.45} />
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="opacity-70">vs last year</dt>
                    <dd className={`m-0 font-semibold ${yoy == null ? '' : yoy >= 0 ? 'is-up' : 'is-down'}`}>
                      {yoy == null ? '—' : `${yoy >= 0 ? '+' : '−'}${Math.abs(yoy * 100).toFixed(1)}%`}
                    </dd>
                  </div>
                </dl>
              </motion.div>
            </motion.div>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {MONTHS[shown]} {yr}: {formatM(activeVal)}
          {isForecast(shown) ? ' (forecast)' : ''}.
        </p>
      </div>
    </>
  )
}

/* ── Visitor Inquiry Heatmap (Staggered Ripple + Gliding Tooltip) ── */
function ActivityHeatmap({ scope }: { scope: Scope }) {
  const matrix = useMemo(() => {
    if (scope !== 'all') return BASE_HEAT[scope]
    return BASE_HEAT.bot.map((row, r) => row.map((val, c) => val + BASE_HEAT.human[r][c]))
  }, [scope])

  const max = Math.max(1, ...matrix.flat())
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)))
  const [hot, setHot] = useState<{ r: number; c: number; x: number; y: number } | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)

  const showTip = (r: number, c: number, el: HTMLElement) => {
    const card = cardRef.current?.getBoundingClientRect()
    const rc = el.getBoundingClientRect()
    if (!card) return
    setHot({ r, c, x: rc.left - card.left + rc.width / 2, y: rc.top - card.top })
  }

  return (
    <div ref={cardRef} className="relative">
      <header className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
          Inquiries by time
          <InfoDot text="Sample weekly pattern of when Dubai buyers chat most (demo data)." />
        </h2>
        <div className="flex items-center gap-1 text-[11px] text-text-muted tabular-nums" aria-hidden="true">
          <span className="mr-1">Low</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <i key={lvl} className="h-3.5 w-3.5 rounded" style={{ background: `var(--rd-heat-${lvl})` }} />
          ))}
          <span className="ml-1">Peak</span>
        </div>
      </header>

      <div
        className="grid grid-cols-[98px_repeat(7,minmax(0,1fr))] items-center gap-[7px] max-md:grid-cols-[50px_repeat(7,minmax(0,1fr))] max-md:gap-[5px]"
        onPointerLeave={() => setHot(null)}
      >
        <span />
        {DAYS.map((day) => (
          <span key={day} className="text-center text-[11px] text-text-muted">
            {day}
          </span>
        ))}
        {matrix.map((row, r) => (
          <div key={r} className="contents">
            <span className="whitespace-nowrap text-[11px] text-text-muted">
              <span className="max-md:hidden">{DAYPARTS[r]}</span>
              <span className="md:hidden">{DAYPART_SHORT[r]}</span>
            </span>
            {row.map((val, c) => {
              const dist = Math.hypot(r - 1.5, c - 3)
              const active = hot?.r === r && hot?.c === c
              return (
                <span
                  key={c}
                  className="h-9 max-md:h-7"
                  onPointerEnter={(e) => showTip(r, c, e.currentTarget)}
                >
                  <motion.i
                    key={scope}
                    className="block h-full rounded-[10px] max-md:rounded-[7px]"
                    style={{
                      background: `var(--rd-heat-${level(val)})`,
                      boxShadow: active ? '0 0 0 2px var(--color-surface), 0 0 0 3.5px var(--color-action)' : undefined,
                      transition: 'background-color 0.3s, box-shadow 0.2s',
                    }}
                    initial={{ scale: 0.5, opacity: 0.3 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.5, ease: CALM, delay: 0.08 + dist * 0.055 }}
                  />
                </span>
              )
            })}
          </div>
        ))}
      </div>

      <AnimatePresence>
        {hot ? (
          <motion.div
            className="rem-tip pointer-events-none absolute left-0 top-0 z-[3] grid gap-px whitespace-nowrap rounded-[10px] px-3 py-1.5 text-xs tabular-nums"
            initial={{ opacity: 0, scale: 0.92, x: hot.x, y: hot.y - 50 }}
            animate={{ opacity: 1, scale: 1, x: hot.x, y: hot.y - 50 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{
              x: { duration: 0.28, ease: CALM },
              y: { duration: 0.28, ease: CALM },
              default: { duration: 0.2, ease: CALM },
            }}
            style={{ translateX: '-50%' }}
            aria-hidden="true"
          >
            <b className="font-semibold">{matrix[hot.r]?.[hot.c] ?? 0} chats</b>
            <span className="opacity-70">
              {DAYS[hot.c]}, {DAYPARTS[hot.r]}
            </span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

/* ── Interactive Demand Donut (Area vs Budget toggle) ── */
const DONUT_GAP = 1.6
const DONUT_COLORS = ['var(--rd-c1)', 'var(--rd-c2)', 'var(--rd-c3)', 'var(--rd-c4)', 'var(--rd-c5)']

function DemandDonut({
  scope,
  areas,
  budgets,
  totalLeads,
}: {
  scope: Scope
  areas: Array<{ area: string; count: number; value: number; share: number }>
  budgets: Array<{ label: string; count: number; share: number }>
  totalLeads: number
}) {
  const [mode, setMode] = useState<'area' | 'budget'>('area')
  const [focus, setFocus] = useState(-1)

  const parts = useMemo(() => {
    const raw =
      mode === 'area'
        ? areas.slice(0, 4).map((a) => ({ label: a.area, value: a.count }))
        : budgets.filter((b) => b.count > 0).map((b) => ({ label: b.label, value: b.count }))
    return raw.length ? raw : [{ label: 'No leads', value: 1 }]
  }, [mode, areas, budgets])

  const sum = Math.max(1, parts.reduce((acc, p) => acc + p.value, 0))
  const segments = useMemo(() => {
    let acc = 0
    return parts.map((part) => {
      const len = (part.value / sum) * 100
      const seg = { start: acc, len }
      acc += len
      return seg
    })
  }, [parts, sum])

  const topIdx = parts.reduce((best, p, i) => (p.value > (parts[best]?.value ?? 0) ? i : best), 0)
  const activeIdx = focus >= 0 && focus < parts.length ? focus : topIdx
  const activePart = parts[activeIdx]

  return (
    <>
      <header className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
          Demand split
          <InfoDot text="Live lead breakdown by Dubai area or AED budget band." />
        </h2>
        <Segmented
          small
          label="Breakdown mode"
          items={[
            { id: 'area', label: 'Area' },
            { id: 'budget', label: 'Budget' },
          ]}
          value={mode}
          onChange={(next) => {
            setMode(next)
            setFocus(-1)
          }}
        />
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)_164px] items-center gap-4 max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="font-display text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink tabular-nums">
            <Count value={totalLeads} format={(n) => `${Math.round(n)}`} duration={0.9} />
          </p>
          <p className="mt-1 text-xs text-text-muted">active leads in {scope === 'all' ? 'CRM' : scope}</p>

          <ul className="mt-4 space-y-1">
            {parts.map((part, idx) => (
              <li key={part.label}>
                <button
                  type="button"
                  aria-pressed={focus === idx}
                  onPointerEnter={() => setFocus(idx)}
                  onPointerLeave={() => setFocus(-1)}
                  onFocus={() => setFocus(idx)}
                  onBlur={() => setFocus(-1)}
                  onClick={() => setFocus((curr) => (curr === idx ? -1 : idx))}
                  className={`-ml-2 flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2 py-1 text-left transition-opacity hover:bg-surface-muted ${
                    focus >= 0 && focus !== idx ? 'opacity-40' : ''
                  }`}
                >
                  <i
                    className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                    style={{ background: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                  />
                  <span className="min-w-0 flex-1 truncate text-xs text-text-muted">{part.label}</span>
                  <b className="text-xs font-semibold text-ink tabular-nums">{totalLeads ? part.value : 0}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative aspect-square w-[164px] justify-self-center max-sm:row-start-1">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" role="img" aria-label="Demand donut chart">
            <circle cx="80" cy="80" r="60" fill="none" stroke="var(--color-surface-subtle)" strokeWidth={20} />
            {segments.map((seg, idx) => (
              <motion.circle
                key={`${mode}-${scope}-${idx}`}
                cx="80"
                cy="80"
                r="60"
                fill="none"
                strokeWidth={20}
                stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(idx)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: Math.max(0.01, seg.len - DONUT_GAP) / 100,
                  rotate: -90 + (seg.start + DONUT_GAP / 2) * 3.6,
                  opacity: focus < 0 || focus === idx ? 1 : 0.3,
                  scale: focus === idx ? 1.06 : 1,
                }}
                transition={{
                  pathLength: { duration: 0.85, ease: IN_OUT, delay: idx * 0.1 },
                  rotate: { duration: 0.85, ease: IN_OUT, delay: idx * 0.1 },
                  default: { duration: 0.32, ease: CALM },
                }}
                style={{ originX: '50%', originY: '50%' }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center px-5 text-center">
            <b className="font-display text-2xl font-semibold leading-none text-ink tabular-nums">
              <Count
                value={totalLeads && activePart ? (activePart.value / sum) * 100 : 0}
                format={(n) => `${Math.round(n)}%`}
                duration={0.5}
              />
            </b>
            <small className="mt-0.5 truncate text-[11px] text-text-muted">{activePart?.label}</small>
          </div>
        </div>
      </div>
    </>
  )
}
