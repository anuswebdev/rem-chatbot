import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { computeDashboardMetrics, estimateLeadValue, isQuietHotLead } from '../lib/crm'
import { formatDuration, stageLabel } from '../lib/format'
import { formatPrice } from '../lib/properties'
import { needsAttentionNow } from '../mock/store'

export function DashboardPage() {
  const { conversations, messages, teammates } = useSupportState()
  const now = useNow(15_000)

  const open = conversations.filter((item) => !item.resolved).length
  // Uses the exact same helper as InboxPage so counts never drift.
  const attention = conversations.filter((item) => needsAttentionNow(item, now)).length
  const takeovers = conversations.filter((item) => item.handler === 'human').length
  const rated = conversations.filter((item) => item.rating != null)
  const avgRating =
    rated.length === 0
      ? '—'
      : (rated.reduce((sum, item) => sum + (item.rating ?? 0), 0) / rated.length).toFixed(1)

  const metrics = computeDashboardMetrics(conversations, messages, now)
  const maxAreaCount = Math.max(1, ...metrics.demandByArea.map((item) => item.count))
  const maxBudgetCount = Math.max(1, ...metrics.demandByBudget.map((item) => item.count))

  const teamStats = teammates.map((name) => {
    const owned = conversations.filter((c) => c.assignedTo === name)
    const urgent = owned.filter((c) => needsAttentionNow(c, now)).length
    const quietHot = owned.filter((c) => isQuietHotLead(c, now)).length
    const value = owned.reduce((sum, c) => sum + estimateLeadValue(c, messages[c.id] ?? []), 0)
    return { name, count: owned.length, urgent, quietHot, value }
  })

  return (
    <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl">Dashboard</h1>
            <p className="mt-1 text-sm text-text-muted">
              Live CRM snapshot computed locally from demo chats and sample property values.
            </p>
          </div>
          <Link
            to="/admin?filter=attention"
            className="inline-flex min-h-[44px] items-center rounded-full bg-action px-5 text-sm font-semibold text-white hover:bg-action-dark"
          >
            Open urgent queue ({attention})
          </Link>
        </header>

        {/* Primary KPI Row */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            label="Active pipeline (est.)"
            value={formatPrice(metrics.activePipelineValue)}
            sub={`${formatPrice(metrics.wonValue)} won`}
          />
          <Stat
            label="Needs attention"
            value={String(attention)}
            sub={`${open} open chats · ${metrics.quietHotCount} quiet hot`}
            highlight={attention > 0}
          />
          <Stat
            label="Avg. first reply"
            value={metrics.avgResponseSec != null ? formatDuration(metrics.avgResponseSec) : '—'}
            sub="Measured from demo messages"
          />
          <Stat
            label="Conversion rate"
            value={`${metrics.conversionRate}%`}
            sub={`${takeovers} human takeovers · ${avgRating}★ avg`}
          />
        </div>

        {/* Conversion Funnel & Area Demand */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-ink">Conversion funnel</h2>
              <span className="text-xs text-text-muted">Cumulative leads reaching each stage</span>
            </div>
            <ul className="mt-4 space-y-3">
              {metrics.funnel.map((row) => (
                <li key={row.stage}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-ink">{stageLabel(row.stage)}</span>
                    <span className="text-xs text-text-muted tabular-nums">
                      <strong className="text-sm text-ink">{row.count}</strong> · {row.percentOfTotal}%
                      {row.stepRate != null ? ` (${row.stepRate}% from prev)` : ''}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-surface-subtle">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full origin-left rounded-full bg-action"
                      style={{ width: `${Math.max(row.count ? 6 : 0, row.percentOfTotal)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-ink">Demand by area</h2>
              <span className="text-xs text-text-muted">Leads & est. interest</span>
            </div>
            <ul className="mt-4 space-y-3">
              {metrics.demandByArea.map((row) => (
                <li key={row.area}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-ink">{row.area}</span>
                    <span className="shrink-0 text-xs text-text-muted tabular-nums">
                      <strong className="text-sm text-ink">{row.count}</strong> · {formatPrice(row.value)}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-surface-subtle">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full origin-left rounded-full bg-action-dark"
                      style={{ width: `${Math.max(6, (row.count / maxAreaCount) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Budget Bands & Team Workload */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-ink">Demand by budget</h2>
              <span className="text-xs text-text-muted">AED bands</span>
            </div>
            <ul className="mt-4 space-y-3">
              {metrics.demandByBudget.map((row) => (
                <li key={row.label}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-ink">{row.label}</span>
                    <span className="text-xs text-text-muted tabular-nums">
                      <strong className="text-sm text-ink">{row.count}</strong> ({row.share}%)
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-surface-subtle">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full origin-left rounded-full bg-action"
                      style={{ width: `${row.count ? Math.max(6, (row.count / maxBudgetCount) * 100) : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-semibold text-ink">Team workload</h2>
              <span className="text-xs text-text-muted">Assigned leads</span>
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
                  {teamStats.map((agent) => (
                    <tr key={agent.name}>
                      <td className="py-3 font-medium text-ink">{agent.name}</td>
                      <td className="py-3 text-right tabular-nums text-text-muted">{agent.count}</td>
                      <td className={`py-3 text-right tabular-nums font-semibold ${agent.urgent ? 'text-urgent' : 'text-text-muted'}`}>
                        {agent.urgent}
                      </td>
                      <td className="py-3 text-right tabular-nums font-semibold text-ink">
                        {formatPrice(agent.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  sub,
  highlight,
}: {
  label: string
  value: string
  sub?: string
  highlight?: boolean
}) {
  return (
    <div className={`rounded-3xl border p-5 shadow-sm ${highlight ? 'border-urgent/35 bg-urgent/5' : 'border-line bg-surface'}`}>
      <p className="text-sm text-text-muted">{label}</p>
      <p className={`mt-2 font-display text-3xl font-semibold tabular-nums md:text-4xl ${highlight ? 'text-urgent' : 'text-ink'}`}>
        {value}
      </p>
      {sub ? <p className="mt-1 text-xs text-text-muted tabular-nums">{sub}</p> : null}
    </div>
  )
}
