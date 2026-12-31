export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function formatRelative(ts: number): string {
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function stageLabel(stage: string): string {
  if (stage === 'proposal') return 'Offer'
  return stage.charAt(0).toUpperCase() + stage.slice(1)
}

export function formatWait(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  if (mins >= 60) {
    const hours = Math.floor(mins / 60)
    return `${hours}h ${mins % 60}m`
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function formatDuration(totalSec: number): string {
  if (totalSec < 60) return `${totalSec}s`
  const mins = Math.floor(totalSec / 60)
  if (mins < 60) return `${mins}m ${totalSec % 60}s`
  return `${Math.floor(mins / 60)}h ${mins % 60}m`
}

export function formatDay(ts: number): string {
  const startOf = (value: number) => new Date(value).setHours(0, 0, 0, 0)
  const days = Math.round((startOf(Date.now()) - startOf(ts)) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatListTime(ts: number): string {
  const day = formatDay(ts)
  if (day === 'Today') return formatTime(ts)
  if (day === 'Yesterday') return day
  return new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export function isSameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

export function messagePreview(message: {
  text: string
  attachments?: Array<{ kind: string; name: string }>
  properties?: string[]
}): string {
  if (message.text) return message.text
  const file = message.attachments?.[0]
  if (file?.kind === 'audio') return '🎤 Voice message'
  if (file?.kind === 'image') return '📷 Photo'
  if (file) return `📄 ${file.name}`
  if (message.properties?.length) return '🏠 Property suggestion'
  return ''
}

export function attentionLabel(reason: string | null): string {
  switch (reason) {
    case 'human_requested':
      return 'Asked for a person'
    case 'upset':
      return 'Needs care'
    case 'ready_to_buy':
      return 'Ready to buy'
    case 'waiting_long':
      return 'Waiting'
    default:
      return 'Needs attention'
  }
}
