import type { WidgetConfig } from '../types'

export function isOfficeOpen(config: WidgetConfig, date = new Date()): boolean {
  const day = date.getDay()
  if (!config.officeDays.includes(day)) return false
  const hour = date.getHours()
  return hour >= config.officeOpenHour && hour < config.officeCloseHour
}

export function officeHoursLabel(config: WidgetConfig): string {
  return `Mon–Fri, ${String(config.officeOpenHour).padStart(2, '0')}:00–${String(config.officeCloseHour).padStart(2, '0')}:00`
}
