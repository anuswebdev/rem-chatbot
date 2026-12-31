import { useState } from 'react'
import { ArrowDown, ArrowUp, Download, Plus, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useSupportState } from '../hooks/useSupport'
import { ACTIVE_STAGES, estimateLeadValue } from '../lib/crm'
import { followUpLabel } from '../lib/followUp'
import { stageLabel } from '../lib/format'
import { downloadCsv, findDuplicates, LOST_REASONS } from '../lib/leads'
import { formatPrice } from '../lib/properties'
import { assignConversation, setLeadStage, setLostReason } from '../mock/store'
import type { Conversation, LeadScore, LeadStage } from '../types'
import { AddLeadDialog } from './AddLeadDialog'
import { Land } from './motionPrimitives'
import { field, ghostButton, PageShell, primaryButton, StatTile, TileRow } from './ui'

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']
const SCORE_RANK: Record<LeadScore, number> = { hot: 3, warm: 2, cold: 1 }
const SCORE_STYLE: Record<LeadScore, string> = {
  hot: 'bg-urgent/10 text-urgent',
  warm: 'bg-warning-soft text-warning',
  cold: 'bg-action/10 text-action-dark',
}
type SortKey = 'name' | 'stage' | 'score' | 'value' | 'followUp' | 'activity'
const COLUMNS: Array<[SortKey, string]> = [
  ['name', 'Lead'],
  ['stage', 'Stage'],
  ['score', 'Score'],
  ['value', 'Value'],
  ['followUp', 'Follow-up'],
  ['activity', 'Last activity'],
]
const money = (n: number) => formatPrice(Math.round(n))

export function LeadsPage() {
  const { conversations, messages, teammates } = useSupportState()
  const now = useNow(30_000)
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState('')
  const [score, setScore] = useState('')
  const [owner, setOwner] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'activity', desc: true })
  const [selected, setSelected] = useState<string[]>([])
  const [adding, setAdding] = useState(false)

  const valueOf = (lead: Conversation) => estimateLeadValue(lead, messages[lead.id] ?? [])
  const sortValue: Record<SortKey, (lead: Conversation) => number | string> = {
    name: (lead) => lead.visitorName.toLowerCase(),
    stage: (lead) => STAGES.indexOf(lead.leadStage),
    score: (lead) => SCORE_RANK[lead.leadScore],
    value: valueOf,
    followUp: (lead) => lead.followUpAt ?? Number.MAX_SAFE_INTEGER,
    activity: (lead) => lead.lastAt,
  }

  const needle = query.trim().toLowerCase()
  const rows = conversations
    .filter(
      (lead) =>
        (!stage || lead.leadStage === stage) &&
        (!score || lead.leadScore === score) &&
        (!owner || (owner === 'none' ? !lead.assignedTo : lead.assignedTo === owner)) &&
        (!needle ||
          [lead.visitorName, lead.visitorPhone, lead.visitorEmail, lead.source, ...lead.tags]
            .join(' ')
            .toLowerCase()
            .includes(needle)),
    )
    .sort((a, b) => {
      const x = sortValue[sort.key](a)
      const y = sortValue[sort.key](b)
      return (x < y ? -1 : x > y ? 1 : 0) * (sort.desc ? -1 : 1)
    })

  // Bulk actions only touch rows that are still visible after filtering.
  const picked = rows.filter((lead) => selected.includes(lead.id))
  const allPicked = rows.length > 0 && picked.length === rows.length

  const open = conversations.filter((lead) => ACTIVE_STAGES.includes(lead.leadStage))
  const unassigned = open.filter((lead) => !lead.assignedTo).length
  const lost = conversations.filter((lead) => lead.leadStage === 'lost')
  const reasons = LOST_REASONS.map((reason) => ({
    reason,
    count: lost.filter((lead) => lead.lostReason === reason).length,
  })).filter((item) => item.count)

  function exportRows(list: Conversation[]) {
    downloadCsv('rem-leads.csv', [
      ['Name', 'Phone', 'Email', 'Stage', 'Score', 'Assigned', 'Value (AED est.)', 'Source', 'Tags', 'Lost reason'],
      ...list.map((lead) => [
        lead.visitorName,
        lead.visitorPhone,
        lead.visitorEmail,
        stageLabel(lead.leadStage),
        stageLabel(lead.leadScore),
        lead.assignedTo ?? '',
        String(valueOf(lead)),
        lead.source,
        lead.tags.join('; '),
        lead.lostReason ?? '',
      ]),
    ])
  }

  return (
    <PageShell
      title="Leads"
      subtitle={`${rows.length} of ${conversations.length} leads`}
      actions={
        <>
          <button type="button" onClick={() => exportRows(rows)} className={ghostButton}>
            <Download size={14} aria-hidden="true" /> Export view
          </button>
          <button type="button" onClick={() => setAdding(true)} className={primaryButton}>
            <Plus size={14} aria-hidden="true" /> Add lead
          </button>
        </>
      }
    >
      <TileRow label="Lead summary">
        <StatTile tone="sky" label="Open leads" value={open.length} />
        <StatTile tone="mint" label="Open value" value={open.reduce((sum, lead) => sum + valueOf(lead), 0)} format={money} />
        <StatTile tone="lemon" label="Unassigned" value={unassigned} hint={unassigned ? 'Give each one an owner' : 'Every lead has an owner'} />
        <StatTile
          tone="coral"
          label="Lost leads"
          value={lost.length}
          hint={reasons.length ? reasons.map((item) => `${item.reason} (${item.count})`).join(', ') : 'No reasons recorded'}
        />
      </TileRow>

      <Land i={1} label="All leads" className="rem-pane p-4">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-52 flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-3 text-text-muted" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, phone, email, tag" aria-label="Search leads" className={`${field} w-full pl-9`} />
          </label>
          <select value={stage} onChange={(event) => setStage(event.target.value)} aria-label="Filter by stage" className={field}>
            <option value="">All stages</option>
            {STAGES.map((item) => (
              <option key={item} value={item}>{stageLabel(item)}</option>
            ))}
          </select>
          <select value={score} onChange={(event) => setScore(event.target.value)} aria-label="Filter by score" className={field}>
            <option value="">All scores</option>
            {(['hot', 'warm', 'cold'] as const).map((item) => (
              <option key={item} value={item}>{stageLabel(item)}</option>
            ))}
          </select>
          <select value={owner} onChange={(event) => setOwner(event.target.value)} aria-label="Filter by owner" className={field}>
            <option value="">All owners</option>
            <option value="none">Unassigned</option>
            {teammates.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>

        {picked.length ? (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-action/30 bg-action/10 px-3 py-2 text-sm text-ink">
            <strong className="mr-auto">{picked.length} selected</strong>
            <select
              value=""
              aria-label="Assign selected leads"
              className={field}
              onChange={(event) => picked.forEach((lead) => assignConversation(lead.id, event.target.value === 'none' ? null : event.target.value))}
            >
              <option value="" disabled>Assign to…</option>
              <option value="none">Unassigned</option>
              {teammates.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <select
              value=""
              aria-label="Move selected leads"
              className={field}
              onChange={(event) => picked.forEach((lead) => setLeadStage(lead.id, event.target.value as LeadStage))}
            >
              <option value="" disabled>Move to…</option>
              {STAGES.map((item) => (
                <option key={item} value={item}>{stageLabel(item)}</option>
              ))}
            </select>
            <button type="button" onClick={() => exportRows(picked)} className={ghostButton}>Export</button>
            <button type="button" onClick={() => setSelected([])} className={ghostButton}>Clear</button>
          </div>
        ) : null}

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-text-muted">
                <th className="w-10 py-2 pl-1">
                  <input
                    type="checkbox"
                    checked={allPicked}
                    onChange={() => setSelected(allPicked ? [] : rows.map((lead) => lead.id))}
                    aria-label="Select all leads"
                  />
                </th>
                {COLUMNS.map(([key, label]) => (
                  <th key={key} className="py-2 pr-3" aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
                    <button
                      type="button"
                      onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : true })}
                      className="inline-flex min-h-[32px] items-center gap-1 font-semibold hover:text-ink"
                    >
                      {label}
                      {sort.key === key ? sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} /> : null}
                    </button>
                  </th>
                ))}
                <th className="py-2">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((lead) => {
                const duplicate = findDuplicates(conversations, {
                  phone: lead.visitorPhone,
                  email: lead.visitorEmail,
                  ignoreId: lead.id,
                }).length > 0
                const late = lead.followUpAt != null && lead.followUpAt <= now
                return (
                  <tr key={lead.id} className="hover:bg-surface-muted/60">
                    <td className="py-3 pl-1">
                      <input
                        type="checkbox"
                        checked={selected.includes(lead.id)}
                        onChange={() =>
                          setSelected((ids) => (ids.includes(lead.id) ? ids.filter((id) => id !== lead.id) : [...ids, lead.id]))
                        }
                        aria-label={`Select ${lead.visitorName}`}
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <Link to={`/admin?chat=${lead.id}&details=1`} className="font-semibold text-ink hover:underline">
                        {lead.visitorName}
                      </Link>
                      {duplicate ? (
                        <span className="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-semibold text-warning">Possible duplicate</span>
                      ) : null}
                      <p className="text-xs text-text-muted">{lead.visitorPhone || lead.visitorEmail || 'No contact yet'} · {lead.source}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="text-ink">{stageLabel(lead.leadStage)}</span>
                      {lead.leadStage === 'lost' ? (
                        <select
                          value={lead.lostReason ?? ''}
                          onChange={(event) => setLostReason(lead.id, event.target.value)}
                          aria-label={`Why was ${lead.visitorName} lost`}
                          className="mt-1 block rounded-lg border border-line bg-surface px-1.5 py-1 text-xs text-ink"
                        >
                          <option value="" disabled>Why lost?</option>
                          {LOST_REASONS.map((reason) => (
                            <option key={reason}>{reason}</option>
                          ))}
                        </select>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${SCORE_STYLE[lead.leadScore]}`}>{stageLabel(lead.leadScore)}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-3 font-semibold text-ink tabular-nums">{money(valueOf(lead))}</td>
                    <td className={`py-3 pr-3 text-xs tabular-nums ${late ? 'font-semibold text-urgent' : 'text-text-muted'}`}>
                      {lead.followUpAt == null ? '—' : followUpLabel(lead.followUpAt, now)}
                    </td>
                    <td className="py-3 pr-3 text-xs text-text-muted tabular-nums">{followUpLabel(lead.lastAt, now)}</td>
                    <td className="py-3 text-xs text-text-muted">{lead.assignedTo ?? 'Unassigned'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="py-8 text-center text-sm text-text-muted">No leads match these filters.</p> : null}
        </div>
      </Land>

      {adding ? <AddLeadDialog onClose={() => setAdding(false)} /> : null}
    </PageShell>
  )
}
