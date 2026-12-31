import { useState, type ReactNode } from 'react'
import { Download, RotateCcw, X } from 'lucide-react'
import { useSupportState } from '../hooks/useSupport'
import { toInputValue } from '../lib/followUp'
import { stageLabel } from '../lib/format'
import { updatePrefs, usePrefs } from '../mock/prefs'
import { addTeammate, removeTeammate, resetDemo, setAgentName, updateConfig } from '../mock/store'
import type { Conversation } from '../types'
import { PageShell } from './ui'

const inputClass =
  'min-h-[44px] rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm text-ink outline-none focus:border-action'

function exportCsv(conversations: Conversation[]) {
  const cell = (value: string) => {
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
  const [confirmReset, setConfirmReset] = useState(false)

  async function toggleDesktop(on: boolean) {
    if (!on || typeof Notification === 'undefined') return updatePrefs({ desktop: false })
    updatePrefs({ desktop: (await Notification.requestPermission()) === 'granted' })
  }

  return (
    <PageShell title="Settings" subtitle="Your profile, chat rules, alerts, team, and data.">
      <div className="grid items-start gap-4 lg:grid-cols-2">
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
          <label className="block text-sm font-medium text-ink">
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
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-action/10 px-4 text-sm text-action-dark hover:bg-action/20"
                aria-label={`Remove ${item}`}
              >
                {item} <X size={14} />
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
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-action px-5 text-sm font-semibold text-white hover:bg-action-dark"
            >
              <Download size={14} /> Export leads (CSV)
            </button>
            {confirmReset ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-urgent">Reset all demo chats?</span>
                <button
                  type="button"
                  onClick={() => {
                    resetDemo()
                    setName('Sara Qureshi')
                    setConfirmReset(false)
                  }}
                  className="min-h-[44px] rounded-full bg-urgent px-4 text-xs font-semibold text-white"
                >
                  Yes, reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] rounded-full border border-line px-4 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line px-5 text-sm font-semibold text-ink hover:bg-surface-muted"
              >
                <RotateCcw size={14} /> Reset demo data
              </button>
            )}
          </div>
        </Card>
      </div>
    </PageShell>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rem-pane space-y-4 p-5">
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      {children}
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{label}</p>
        {hint ? <p className="text-xs text-text-muted">{hint}</p> : null}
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
        className="inline-flex min-h-[44px] min-w-[52px] items-center justify-center rounded-full"
      >
        <span
          className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${
            checked ? 'bg-action' : 'bg-surface-subtle border border-line'
          }`}
        >
          <span
            className={`block h-5 w-5 rounded-full bg-white shadow-sm transition ${
              checked ? 'translate-x-5' : ''
            }`}
          />
        </span>
      </button>
    </Row>
  )
}
