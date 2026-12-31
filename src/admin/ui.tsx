import type { ReactNode } from 'react'
import { Count, Land, RiseTitle } from './motionPrimitives'

/* Shared look taken from the Stats page: drifting mesh, pastel tiles, glass panes. */

export function PageShell({
  title,
  subtitle,
  actions,
  fill = false,
  narrow = false,
  children,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  /** The page manages its own scrolling (kanban). */
  fill?: boolean
  narrow?: boolean
  children: ReactNode
}) {
  return (
    <div className={`rem-dash relative min-h-0 flex-1 ${fill ? 'flex flex-col' : 'overflow-auto'}`}>
      <div className="rem-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-75" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div
        className={`relative mx-auto w-full p-4 md:p-6 ${narrow ? 'max-w-5xl' : 'max-w-[1440px]'} ${
          fill ? 'flex min-h-0 flex-1 flex-col gap-4' : 'space-y-5 pb-10'
        }`}
      >
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <RiseTitle text={title} />
            {subtitle ? <p className="mt-1 text-sm text-text-muted tabular-nums">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
        {children}
      </div>
    </div>
  )
}

const whole = (n: number) => String(Math.round(n))

export function StatTile({
  tone,
  label,
  value,
  format = whole,
  hint,
}: {
  tone: 'sky' | 'mint' | 'lemon' | 'coral'
  label: string
  value: number
  format?: (n: number) => string
  hint?: string
}) {
  return (
    <div className={`rem-tile rem-tile-${tone} min-w-0 px-5 py-4`}>
      <p className="text-[12.5px] font-semibold" style={{ color: 'var(--tile-muted)' }}>
        {label}
      </p>
      <p className="mt-1.5 whitespace-nowrap font-display text-xl sm:text-[26px] font-semibold leading-tight tabular-nums">
        <Count value={value} format={format} duration={1} />
      </p>
      {hint ? (
        <p className="mt-1 text-xs" style={{ color: 'var(--tile-muted)' }}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function TileRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Land i={0} label={label} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {children}
    </Land>
  )
}

export const primaryButton =
  'inline-flex min-h-[40px] items-center gap-2 rounded-full bg-action px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-action-dark disabled:opacity-50'
export const ghostButton =
  'inline-flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-surface/80 px-4 text-xs font-semibold text-ink shadow-sm hover:border-action'
export const field =
  'min-h-[40px] rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none placeholder:text-text-muted focus:border-action'
