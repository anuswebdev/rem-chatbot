import { useState, type ReactNode } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { useSupportState } from '../hooks/useSupport'
import { toInputValue } from '../lib/followUp'
import { stageLabel } from '../lib/format'
import { updatePrefs, usePrefs } from '../mock/prefs'
import { addTeammate, removeTeammate, resetDemo, setAgentName, updateConfig } from '../mock/store'
import type { Conversation } from '../types'

const inputClass = 'rounded-xl bg-sand px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-teal/40'

function exportCsv(conversations: Conversation[]) {
  const cell = (value: string) => {
    // Stop spreadsheet apps from running visitor input as a formula.
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
    return `"${safe.replaceAll('"', '""')}"`
  }
  const rows = [
    ['Name', 'Email', 'Phone', 'Company', 'Stage', 'Score', 'Assigned', 'Source', 'Tags', 'Follow-up', 'Follow-up note'],
    ...conversations.map((item) => [
      item.visitorName,
      item.visitorEmail,
      item.visitorPhone,
      item.company,
      stageLabel(item.leadStage),
      stageLabel(item.leadScore),
      item.assignedTo ?? '',
      item.source,
      item.tags.join('; '),
      toInputValue(item.followUpAt).replace('T', ' '),
      item.followUpNote,
    ]),
  ]
  const csv = rows.map((row) => row.map(cell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'rem-leads.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SettingsPage() {
  const { config, agentName, teammates, conversations } = useSupportState()
  const prefs = usePrefs()
  const [name, setName] = useState(agentName)
  const [teammate, setTeammate] = useState('')

  async function toggleDesktop(on: boolean) {
    if (!on || typeof Notification === 'undefined') return updatePrefs({ desktop: false })
    updatePrefs({ desktop: (await Notification.requestPermission()) === 'granted' })
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto p-6">
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="font-display text-3xl">Settings</h1>

        <Card title="Profile and availability">
          <Row label="Your name" hint="Customers see this when you join a chat.">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => (name.trim() ? setAgentName(name.trim()) : setName(agentName))}
              aria-label="Your name"
              className={inputClass}
            />
          </Row>
          <Toggle
            label="Away mode"
            hint="Customers who need the team get the away message."
            checked={config.availability === 'away'}
            onChange={(on) => updateConfig({ availability: on ? 'away' : 'online' })}
          />
          <label className="block text-sm font-medium">
            Away message
            <textarea
              value={config.awayMessage}
              onChange={(event) => updateConfig({ awayMessage: event.target.value })}
              rows={2}
              className={`${inputClass} mt-1 w-full font-normal`}
            />
          </label>
        </Card>

        <Card title="Chats">
          <Row label="Reply time target" hint="Chats waiting longer are marked urgent.">
            <select
              value={config.slaSeconds}
              onChange={(event) => updateConfig({ slaSeconds: Number(event.target.value) })}
              aria-label="Reply time target"
              className={inputClass}
            >
              <option value={30}>30 seconds</option>
              <option value={60}>1 minute</option>
              <option value={300}>5 minutes</option>
              <option value={900}>15 minutes</option>
            </select>
          </Row>
          <Toggle
            label="Live typing preview"
            hint="See unsent text while a visitor types. Mention this in your privacy policy."
            checked={config.typingPreview}
            onChange={(on) => updateConfig({ typingPreview: on })}
          />
          <Toggle
            label="Enter key sends"
            checked={prefs.enterToSend}
            onChange={(on) => updatePrefs({ enterToSend: on })}
          />
        </Card>

        <Card title="Appearance and notifications">
          <Toggle label="Dark mode" checked={prefs.dark} onChange={(on) => updatePrefs({ dark: on })} />
          <Toggle label="New message sound" checked={prefs.sound} onChange={(on) => updatePrefs({ sound: on })} />
          <Toggle label="Desktop notifications" checked={prefs.desktop} onChange={(on) => void toggleDesktop(on)} />
        </Card>

        <Card title="Team">
          <div className="flex flex-wrap gap-2">
            {teammates.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => removeTeammate(item)}
                className="rounded-full bg-teal/10 px-3 py-1 text-sm text-teal-dark"
                aria-label={`Remove ${item}`}
              >
                {item} ×
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              addTeammate(teammate)
              setTeammate('')
            }}
          >
            <input
              value={teammate}
              onChange={(event) => setTeammate(event.target.value)}
              placeholder="Add a teammate and press Enter"
              aria-label="Add a teammate"
              className={`${inputClass} w-full`}
            />
          </form>
        </Card>

        <Card title="Data">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportCsv(conversations)}
              className="inline-flex items-center gap-2 rounded-full bg-teal px-4 py-2 text-sm font-semibold text-white"
            >
              <Download size={14} /> Export leads (CSV)
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('Delete all chats and restore the demo data?')) return
                resetDemo()
                setName('Sara Qureshi')
              }}
              className="inline-flex items-center gap-2 rounded-full border border-black/10 px-4 py-2 text-sm font-semibold"
            >
              <RotateCcw size={14} /> Reset demo data
            </button>
          </div>
        </Card>
      </div>
    </div>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint ? <p className="text-xs text-black/50">{hint}</p> : null}
      </div>
      {children}
    </div>
  )
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <Row label={label} hint={hint}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`h-6 w-11 rounded-full p-0.5 transition ${checked ? 'bg-teal' : 'bg-black/20'}`}
      >
        <span className={`block h-5 w-5 rounded-full bg-[#fff] transition ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </Row>
  )
}
