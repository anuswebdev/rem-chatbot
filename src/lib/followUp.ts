import type { Conversation } from '../types'
import { formatTime, isSameDay } from './format'

export type FollowUpGroup = 'overdue' | 'today' | 'upcoming' | 'none'

export function atHour(from: number, addDays: number, hour: number, minute = 0): number {
  const date = new Date(from)
  date.setDate(date.getDate() + addDays)
  return date.setHours(hour, minute, 0, 0)
}

function nextMonday(from: number): number {
  const day = new Date(from).getDay()
  return atHour(from, (8 - day) % 7 || 7, 9)
}

export const QUICK_TIMES: Array<{ label: string; at: (now: number) => number }> = [
  { label: 'In 1 hour', at: (now) => now + 3_600_000 },
  { label: 'Tomorrow, 09:00', at: (now) => atHour(now, 1, 9) },
  { label: 'Next Monday, 09:00', at: nextMonday },
]

/** Closed leads without a date need nothing, so they belong to no group. */
export function followUpGroup(lead: Conversation, now: number): FollowUpGroup | null {
  if (lead.followUpAt == null) {
    const closed = lead.resolved || lead.leadStage === 'won' || lead.leadStage === 'lost'
    return closed ? null : 'none'
  }
  if (lead.followUpAt <= now) return 'overdue'
  return isSameDay(lead.followUpAt, now) ? 'today' : 'upcoming'
}

export function followUpLabel(at: number, now = Date.now()): string {
  const time = formatTime(at)
  if (isSameDay(at, now)) return `Today, ${time}`
  if (isSameDay(at, atHour(now, 1, 12))) return `Tomorrow, ${time}`
  if (isSameDay(at, atHour(now, -1, 12))) return `Yesterday, ${time}`
  const day = new Date(at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day}, ${time}`
}

/** How late a follow-up is, in the largest useful unit. */
export function lateBy(at: number, now: number): string {
  const mins = Math.floor((now - at) / 60_000)
  if (mins < 1) return 'Due now'
  if (mins < 60) return `${mins} min late`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} hr late`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} late`
}

/** Value for a datetime-local input, which expects local time without a zone. */
export function toInputValue(at: number | null): string {
  if (at == null) return ''
  const date = new Date(at)
  return new Date(at - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
