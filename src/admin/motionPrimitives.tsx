import { useEffect, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { ArrowUp, Info } from 'lucide-react'
import { EXPO } from './motion'

/** Animated figure that counts smoothly to its target through a formatter. */
export function Count({
  value,
  format,
  duration = 1.0,
  delay = 0,
  className,
}: {
  value: number
  format: (n: number) => string
  duration?: number
  delay?: number
  className?: string
}) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(reduce ? value : 0)
  const text = useTransform(mv, (v) => format(v))

  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return
    }
    const ctrl = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] })
    return () => ctrl.stop()
  }, [value, duration, delay, reduce, mv])

  return <motion.span className={className}>{text}</motion.span>
}

/** Rolling odometer digit strip for live changing counters. */
export function Odometer({ value }: { value: number }) {
  const s = Math.max(0, Math.round(value)).toLocaleString('en-US')
  return (
    <span className="inline-flex h-[1.3em] overflow-hidden leading-[1.3] tabular-nums" aria-hidden="true">
      {[...s].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={s.length - i} className="inline-block h-[1.3em] w-[0.62em] overflow-hidden text-center">
            <motion.span
              className="flex flex-col"
              initial={false}
              animate={{ y: `${-Number(ch) * 1.3}em` }}
              transition={{ duration: 0.75, ease: EXPO }}
            >
              {'0123456789'.split('').map((d) => (
                <span key={d} className="h-[1.3em]">
                  {d}
                </span>
              ))}
            </motion.span>
          </span>
        ) : (
          <span key={`sep-${s.length - i}`}>{ch}</span>
        ),
      )}
    </span>
  )
}

/** Letters glide smoothly up out of a per-word mask. */
export function RiseTitle({ text, className = '' }: { text: string; className?: string }) {
  const words = text.split(' ')
  let idx = 0
  return (
    <h1
      aria-label={text}
      className={`font-display text-3xl font-semibold leading-[1.06] tracking-[-0.025em] text-ink md:text-[34px] ${className}`}
    >
      {words.map((word, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="inline-block overflow-hidden pb-[0.08em] align-top -mb-[0.08em]">
            {[...word].map((char, ci) => {
              const delay = idx++ * 0.02
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: '110%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.7, ease: EXPO, delay }}
                >
                  {char}
                </motion.span>
              )
            })}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  )
}

/** Card landing smoothly in reading order: gentle rise, tiny scale, settle. */
export function Land({
  i = 0,
  className = '',
  children,
  label,
}: {
  i?: number
  className?: string
  children: ReactNode
  label?: string
}) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 20, scale: 0.988 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, ease: EXPO, delay: 0.04 + i * 0.06 }}
    >
      {children}
    </motion.section>
  )
}

/** Compact trend badge with directional arrow. */
export function Delta({ v, points = false }: { v: number; points?: boolean }) {
  const down = v < 0
  const txt = points ? `${Math.abs(v).toFixed(1)} pt` : `${Math.abs(v).toFixed(1)}%`
  return (
    <span className={`rem-delta ${down ? 'is-down' : ''}`}>
      <ArrowUp size={11} strokeWidth={2.5} aria-hidden="true" />
      <span className="sr-only">{down ? 'down ' : 'up '}</span>
      {txt}
    </span>
  )
}

/** Subtle accessible tooltip trigger icon. */
export function InfoDot({ text }: { text: string }) {
  return (
    <span
      className="inline-grid h-4 w-4 place-items-center rounded-full opacity-65 hover:opacity-100"
      tabIndex={0}
      role="note"
      aria-label={text}
      title={text}
    >
      <Info size={13} aria-hidden="true" />
    </span>
  )
}

/** Equal-column segmented control whose active pill glides purely on translateX. */
export function Segmented<T extends string>({
  items,
  value,
  onChange,
  label,
  small = false,
  compact = false,
  fullWidth = false,
  tabs = false,
  counts,
}: {
  items: ReadonlyArray<{ id: T; label: string }>
  value: T
  onChange: (v: T) => void
  label: string
  small?: boolean
  compact?: boolean
  fullWidth?: boolean
  tabs?: boolean
  counts?: Partial<Record<T, number>>
}) {
  const index = Math.max(0, items.findIndex((item) => item.id === value))

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIdx = (index + (event.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length
    const next = items[nextIdx]
    if (!next) return
    onChange(next.id)
    event.currentTarget.querySelectorAll('button')[nextIdx]?.focus()
  }

  return (
    <div
      role={tabs ? 'tablist' : 'group'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`rem-well relative auto-cols-fr grid-flow-col rounded-full p-[3px] ${
        fullWidth ? 'grid w-full' : 'inline-grid'
      }`}
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] left-[3px]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="rem-seg-thumb block h-full rounded-full"
          initial={false}
          animate={{ x: `${index * 100}%` }}
          transition={{ duration: 0.28, ease: EXPO }}
        />
      </span>
      {items.map((item) => {
        const active = item.id === value
        const count = counts?.[item.id]
        return (
          <button
            key={item.id}
            type="button"
            role={tabs ? 'tab' : undefined}
            aria-selected={tabs ? active : undefined}
            aria-pressed={tabs ? undefined : active}
            tabIndex={tabs && !active ? -1 : 0}
            onClick={() => onChange(item.id)}
            className={`relative z-10 inline-flex items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors ${
              compact
                ? 'min-h-[44px] flex-col gap-0.5 px-1 py-1 text-[11px] leading-none'
                : small
                  ? 'min-h-[30px] gap-1.5 px-3 text-xs'
                  : 'min-h-[36px] gap-1.5 px-3.5 text-xs'
            } ${active ? 'text-ink' : 'text-text-muted hover:text-ink'}`}
          >
            <span>{item.label}</span>
            {count !== undefined ? (
              <span
                className={`rounded-full text-center font-semibold tabular-nums ${
                  compact
                    ? 'min-w-[18px] px-1 text-[10px] leading-[15px]'
                    : 'min-w-5 px-1.5 text-[11px] leading-[18px]'
                } ${active ? 'bg-action/15 text-action-dark' : 'bg-surface-subtle text-text-muted'}`}
              >
                {count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
