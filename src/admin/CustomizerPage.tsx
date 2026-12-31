import { useState } from 'react'
import { addCannedReply, deleteCannedReply, updateConfig } from '../mock/store'
import { useSupportState } from '../hooks/useSupport'

const fieldClass =
  'mt-2 min-h-[44px] w-full rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm font-normal text-ink outline-none focus:border-action'

export function CustomizerPage() {
  const { config, cannedReplies } = useSupportState()
  const [copied, setCopied] = useState(false)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [category, setCategory] = useState('Sales')
  const snippet = `<script src="${window.location.origin}/chat-widget.js" data-company="rem" async></script>`

  async function copySnippet() {
    await navigator.clipboard.writeText(snippet)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="grid min-h-0 flex-1 gap-6 overflow-auto p-6 lg:grid-cols-[1fr_320px]">
      <section>
        <h1 className="font-display text-3xl">Widget customizer</h1>
        <p className="mt-1 text-sm text-text-muted">
          Change the look of the website chat. The demo site updates immediately.
        </p>
        <div className="mt-6 space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <Field
            label="Company name"
            value={config.companyName}
            onChange={(value) => updateConfig({ companyName: value })}
          />
          <Field
            label="Assistant name"
            value={config.productName}
            onChange={(value) => updateConfig({ productName: value })}
          />
          <Field
            label="Greeting"
            value={config.greeting}
            onChange={(value) => updateConfig({ greeting: value })}
          />
          <label className="block text-sm font-semibold text-ink">
            Primary color
            <input
              type="color"
              value={config.primaryColor}
              onChange={(event) => updateConfig({ primaryColor: event.target.value })}
              className="mt-2 h-11 w-24 cursor-pointer rounded-lg border border-line bg-surface"
            />
          </label>
          <label className="block text-sm font-semibold text-ink">
            Position
            <select
              value={config.position}
              onChange={(event) => updateConfig({ position: event.target.value as 'right' | 'left' })}
              className={fieldClass}
            >
              <option value="right">Bottom right</option>
              <option value="left">Bottom left</option>
            </select>
          </label>
        </div>
        <div className="mt-6 space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Canned replies</h2>
          <p className="text-sm text-text-muted">Templates the team can insert with one click.</p>
          <form
            className="grid gap-2 md:grid-cols-3"
            onSubmit={(event) => {
              event.preventDefault()
              addCannedReply(title, text, category)
              setTitle('')
              setText('')
            }}
          >
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Title"
              className="min-h-[44px] rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm text-ink outline-none focus:border-action"
            />
            <input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Category"
              className="min-h-[44px] rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm text-ink outline-none focus:border-action"
            />
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Reply text"
              className="min-h-[44px] rounded-xl border border-line bg-surface-muted px-3 py-2 text-sm text-ink outline-none focus:border-action md:col-span-2"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-action px-4 py-2 text-sm font-bold text-white hover:bg-action-dark"
            >
              Add template
            </button>
          </form>
          <ul className="space-y-2">
            {cannedReplies.map((reply) => (
              <li
                key={reply.id}
                className="flex items-start justify-between gap-3 rounded-2xl bg-surface-muted px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-semibold text-ink">
                    {reply.title} · {reply.category}
                  </p>
                  <p className="text-text-muted">{reply.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteCannedReply(reply.id)}
                  className="min-h-[44px] shrink-0 px-2 text-xs font-semibold text-urgent hover:underline"
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <aside className="space-y-4">
        <div
          className="rounded-3xl p-5 text-white shadow-sm"
          style={{ background: config.primaryColor }}
        >
          <p className="text-sm opacity-90">Preview</p>
          <p className="mt-2 font-display text-2xl">{config.productName}</p>
          <p className="mt-2 text-sm">{config.greeting}</p>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Install on any website</h2>
          <p className="mt-2 text-sm text-text-muted">
            Paste this before the closing body tag. The widget draws itself in a Shadow DOM so the
            host site styles stay intact.
          </p>
          <pre className="mt-3 overflow-auto rounded-2xl bg-[#052844] p-3 text-xs text-white">{snippet}</pre>
          <button
            type="button"
            onClick={() => void copySnippet()}
            className="mt-3 min-h-[44px] rounded-xl bg-action px-4 py-2 text-sm font-bold text-white hover:bg-action-dark"
          >
            {copied ? 'Copied' : 'Copy script'}
          </button>
          <p className="mt-3 text-xs text-text-muted">
            Build the standalone file with <code>npm run build:widget</code>. For this frontend demo,
            open the website and admin in two tabs of the same browser.
          </p>
        </div>
      </aside>
    </div>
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
    <label className="block text-sm font-semibold text-ink">
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass} />
    </label>
  )
}
