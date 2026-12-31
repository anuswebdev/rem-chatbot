import { useSupportState } from '../hooks/useSupport'
import { stageLabel } from '../lib/format'
import type { LeadStage } from '../types'

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']

export function DashboardPage() {
  const { conversations } = useSupportState()
  const open = conversations.filter((item) => !item.resolved).length
  const attention = conversations.filter((item) => item.needsAttention || item.waitingSince).length
  const takeovers = conversations.filter((item) => item.handler === 'human').length
  const rated = conversations.filter((item) => item.rating != null)
  const avg =
    rated.length === 0
      ? '—'
      : (rated.reduce((sum, item) => sum + (item.rating ?? 0), 0) / rated.length).toFixed(1)
  const botSolved = conversations.filter((item) => item.resolved && item.handler === 'bot').length

  return (
    <div className="min-h-0 flex-1 overflow-auto p-6">
      <h1 className="font-display text-3xl">Dashboard</h1>
      <p className="mt-1 text-sm text-black/55">A live snapshot of website chats and CRM leads.</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Open chats" value={String(open)} />
        <Stat label="Needs attention" value={String(attention)} />
        <Stat label="Human takeovers" value={String(takeovers)} />
        <Stat label="Average rating" value={avg} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Lead pipeline</h2>
          <ul className="mt-4 space-y-3">
            {STAGES.map((stage) => {
              const count = conversations.filter((item) => item.leadStage === stage).length
              const width = conversations.length ? (count / conversations.length) * 100 : 0
              return (
                <li key={stage}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{stageLabel(stage)}</span>
                    <span>{count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-black/5">
                    <div className="h-2 rounded-full bg-teal" style={{ width: `${width}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <h2 className="font-semibold">Support quality</h2>
          <p className="mt-3 text-sm text-black/60">
            Bot-resolved chats: <strong>{botSolved}</strong>
          </p>
          <p className="mt-2 text-sm text-black/60">
            Rated conversations: <strong>{rated.length}</strong>
          </p>
          <p className="mt-4 text-sm leading-6 text-black/60">
            Use Needs attention in the inbox for customers who asked for a person, sounded upset, or
            look ready to buy. Take over those chats first.
          </p>
        </section>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm">
      <p className="text-sm text-black/50">{label}</p>
      <p className="mt-2 font-display text-4xl">{value}</p>
    </div>
  )
}
