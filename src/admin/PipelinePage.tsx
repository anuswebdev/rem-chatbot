import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSupportState } from '../hooks/useSupport'
import { stageLabel } from '../lib/format'
import { setLeadStage } from '../mock/store'
import type { LeadStage } from '../types'

const STAGES: LeadStage[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost']
const SCORE_ICON = { hot: '🔥', warm: '🌤️', cold: '❄️' }

export function PipelinePage() {
  const { conversations } = useSupportState()
  const [over, setOver] = useState<LeadStage | null>(null)

  return (
    <div className="flex min-h-0 flex-1 flex-col p-6">
      <h1 className="font-display text-3xl">Pipeline</h1>
      <p className="mt-1 text-sm text-black/55">Drag a lead to move it to another stage.</p>
      <div className="mt-4 flex min-h-0 flex-1 gap-3 overflow-x-auto">
        {STAGES.map((stage) => {
          const leads = conversations.filter((item) => item.leadStage === stage)
          return (
            <section
              key={stage}
              aria-label={stageLabel(stage)}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(stage)
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => {
                event.preventDefault()
                setOver(null)
                setLeadStage(event.dataTransfer.getData('text/lead'), stage)
              }}
              className={`flex w-60 shrink-0 flex-col rounded-2xl p-2 ${over === stage ? 'bg-teal/20' : 'bg-black/5'}`}
            >
              <h2 className="flex justify-between px-2 py-1 text-sm font-semibold">
                {stageLabel(stage)} <span className="text-black/45">{leads.length}</span>
              </h2>
              <div className="min-h-0 flex-1 space-y-2 overflow-auto">
                {leads.map((lead) => (
                  <Link
                    key={lead.id}
                    to={`/admin?chat=${lead.id}`}
                    draggable
                    onDragStart={(event) => event.dataTransfer.setData('text/lead', lead.id)}
                    className="block cursor-grab rounded-xl bg-white p-3 shadow-sm active:cursor-grabbing"
                  >
                    <p className="flex justify-between gap-2 text-sm font-semibold">
                      <span className="truncate">{lead.visitorName}</span>
                      <span title={lead.leadScore}>{SCORE_ICON[lead.leadScore]}</span>
                    </p>
                    <p className="truncate text-xs text-black/50">{lead.company || lead.source}</p>
                    {lead.visit ? (
                      <p className="mt-1 text-xs font-semibold text-teal-dark">📅 {lead.visit.slot}</p>
                    ) : null}
                  </Link>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
