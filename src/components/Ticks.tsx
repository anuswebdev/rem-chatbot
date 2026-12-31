import { Check, CheckCheck, Clock } from 'lucide-react'
import type { DeliveryStatus } from '../types'

export function Ticks({ status }: { status: DeliveryStatus }) {
  const Icon = status === 'sending' ? Clock : status === 'sent' ? Check : CheckCheck
  return (
    <Icon
      className={`ticks ${status === 'read' ? 'read' : ''}`}
      size={14}
      role="img"
      aria-label={status}
    />
  )
}
