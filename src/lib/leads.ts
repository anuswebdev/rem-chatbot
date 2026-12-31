import type { Conversation } from '../types'

export const LOST_REASONS = [
  'Price too high',
  'Bought elsewhere',
  'Renting for now',
  'No response',
  'Area did not suit',
  'Other',
]

export const LEAD_SOURCES = ['Phone call', 'Walk-in', 'Referral', 'Property portal', 'Social media']

const digits = (value: string) => value.replace(/\D/g, '')

/** Matches on phone digits or email, the two things a repeat enquiry keeps. */
export function findDuplicates(
  leads: Conversation[],
  { phone, email, ignoreId }: { phone: string; email: string; ignoreId?: string },
): Conversation[] {
  const number = digits(phone)
  const mail = email.trim().toLowerCase()
  return leads.filter(
    (lead) =>
      lead.id !== ignoreId &&
      ((number.length >= 7 && digits(lead.visitorPhone) === number) ||
        (mail !== '' && lead.visitorEmail.toLowerCase() === mail)),
  )
}

export function downloadCsv(name: string, rows: string[][]) {
  const cell = (value: string) => {
    // Stop spreadsheet apps from running visitor input as a formula.
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
    return `"${safe.replaceAll('"', '""')}"`
  }
  const csv = rows.map((row) => row.map(cell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
