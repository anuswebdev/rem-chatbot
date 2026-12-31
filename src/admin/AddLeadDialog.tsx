import { useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSupportState } from '../hooks/useSupport'
import { findDuplicates, LEAD_SOURCES } from '../lib/leads'
import { addManualLead } from '../mock/store'
import { field, ghostButton, primaryButton } from './ui'

const EMPTY = { name: '', phone: '', email: '', source: LEAD_SOURCES[0]!, value: '', note: '' }

export function AddLeadDialog({ onClose }: { onClose: () => void }) {
  const { conversations } = useSupportState()
  const [form, setForm] = useState(EMPTY)
  const duplicates = findDuplicates(conversations, form)
  const reachable = Boolean(form.phone.trim() || form.email.trim())
  const set = (key: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function save(event: FormEvent) {
    event.preventDefault()
    if (!form.name.trim() || !reachable) return
    addManualLead({ ...form, value: Number(form.value) || undefined })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/50 p-4 pt-16" onClick={onClose}>
      <form
        role="dialog"
        aria-label="Add lead"
        onSubmit={save}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg space-y-3 rounded-3xl border border-line bg-surface p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">Add lead</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-text-muted hover:bg-surface-muted">
            <X size={16} />
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input autoFocus required value={form.name} onChange={set('name')} placeholder="Name" aria-label="Name" className={field} />
          <select value={form.source} onChange={set('source')} aria-label="Source" className={field}>
            {LEAD_SOURCES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <input value={form.phone} onChange={set('phone')} placeholder="Phone" aria-label="Phone" inputMode="tel" className={field} />
          <input type="email" value={form.email} onChange={set('email')} placeholder="Email" aria-label="Email" className={field} />
          <input type="number" min="0" value={form.value} onChange={set('value')} placeholder="Budget in AED" aria-label="Budget in AED" className={`${field} sm:col-span-2`} />
          <textarea value={form.note} onChange={set('note')} placeholder="What are they looking for?" aria-label="Note" rows={3} className={`${field} py-2 sm:col-span-2`} />
        </div>
        {duplicates.length ? (
          <p role="alert" className="rounded-xl bg-warning-soft px-3 py-2 text-xs font-semibold text-warning">
            This may already be a lead:{' '}
            {duplicates.map((lead) => (
              <Link key={lead.id} to={`/admin?chat=${lead.id}&details=1`} className="mr-2 underline">
                {lead.visitorName}
              </Link>
            ))}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-text-muted">{reachable ? '' : 'Add a phone or an email.'}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={ghostButton}>
              Cancel
            </button>
            <button type="submit" disabled={!form.name.trim() || !reachable} className={primaryButton}>
              {duplicates.length ? 'Add anyway' : 'Add lead'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
