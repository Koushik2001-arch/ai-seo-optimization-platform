import type { SeoScanFrequency } from '@/lib/db/schema'

const hour = 60 * 60 * 1000

export function nextScheduleAt(frequency: SeoScanFrequency, from: Date) {
  const next = new Date(from)
  if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7)
    return next
  }

  const dayOfMonth = next.getUTCDate()
  next.setUTCDate(1)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const lastDayOfMonth = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate()
  next.setUTCDate(Math.min(dayOfMonth, lastDayOfMonth))
  return next
}

export function retryAt(failures: number, from: Date) {
  const delay = failures === 1 ? hour : failures === 2 ? 6 * hour : null
  return delay === null ? null : new Date(from.getTime() + delay)
}
