export type QuotaMode = 'unlimited' | 'daily_fixed' | 'specific_date' | 'date_range'

export type QuotaConfig = {
  mode?: QuotaMode
  daily_limit?: number | string | null
  specific_date?: string | null
  start_date?: string | null
  end_date?: string | null
}

const ALL_7_DAYS = [
  { day: 'SUN', dayName: 'Sunday' },
  { day: 'MON', dayName: 'Monday' },
  { day: 'TUE', dayName: 'Tuesday' },
  { day: 'WED', dayName: 'Wednesday' },
  { day: 'THU', dayName: 'Thursday' },
  { day: 'FRI', dayName: 'Friday' },
  { day: 'SAT', dayName: 'Saturday' },
]

const DEFAULT_ONLINE_SLOTS = [{ startTime: '09:00 AM', endTime: '11:00 AM' }]
const DEFAULT_OFFLINE_SLOTS = [{ startTime: '05:00 PM', endTime: '08:00 PM' }]

export function createDefaultSchedule() {
  return {
    online: ALL_7_DAYS.map((d) => ({ day: d.day, dayName: d.dayName, slots: DEFAULT_ONLINE_SLOTS })),
    offline: ALL_7_DAYS.map((d) => ({ day: d.day, dayName: d.dayName, slots: DEFAULT_OFFLINE_SLOTS })),
  }
}

export function parseTelemedicineSchedule(raw: string | null | undefined) {
  if (!raw) return createDefaultSchedule()
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (parsed && typeof parsed === 'object') return parsed
  } catch {
    // fallback
  }
  return createDefaultSchedule()
}

export function parseQuotaConfig(raw: unknown): QuotaConfig | null {
  if (!raw) return null
  if (typeof raw === 'object') return raw as QuotaConfig
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as QuotaConfig) : null
    } catch {
      return null
    }
  }
  return null
}

export function computeDoctorQuota(input: {
  dateStr: string
  maxDailyBookings: number | null | undefined
  bookingQuotaConfig: unknown
  bookedCount: number
}) {
  const { dateStr, maxDailyBookings, bookedCount } = input
  const config = parseQuotaConfig(input.bookingQuotaConfig)

  let quotaApplies = false
  let quotaLimit: number | null = null
  let mode: QuotaMode = 'unlimited'

  if (config) {
    mode = config.mode ?? 'unlimited'
    if (mode === 'daily_fixed') {
      const l = Number(config.daily_limit)
      if (Number.isFinite(l) && l > 0) {
        quotaApplies = true
        quotaLimit = Math.trunc(l)
      }
    } else if (mode === 'specific_date') {
      const spec = String(config.specific_date ?? '').split('T')[0]
      const l = Number(config.daily_limit)
      if (spec === dateStr && Number.isFinite(l) && l > 0) {
        quotaApplies = true
        quotaLimit = Math.trunc(l)
      }
    } else if (mode === 'date_range') {
      const start = String(config.start_date ?? '').split('T')[0]
      const end = String(config.end_date ?? '').split('T')[0]
      const l = Number(config.daily_limit)
      if (start && end && dateStr >= start && dateStr <= end && Number.isFinite(l) && l > 0) {
        quotaApplies = true
        quotaLimit = Math.trunc(l)
      }
    }
  } else if (maxDailyBookings != null && Number(maxDailyBookings) > 0) {
    mode = 'daily_fixed'
    quotaApplies = true
    quotaLimit = Math.trunc(Number(maxDailyBookings))
  }

  const remainingSlots = quotaApplies && quotaLimit !== null ? Math.max(0, quotaLimit - bookedCount) : null
  const isQueueFull = quotaApplies && quotaLimit !== null ? bookedCount >= quotaLimit : false

  return {
    has_queue_limit: quotaApplies,
    quota_mode: mode,
    max_daily_bookings: quotaLimit,
    booked_count: bookedCount,
    remaining_slots: remainingSlots,
    next_queue_number: bookedCount + 1,
    is_queue_full: isQueueFull,
    booking_quota_config: config,
  }
}

export function getDayMeta(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`)
  const idx = Number.isNaN(d.getTime()) ? new Date().getDay() : d.getDay()
  return ALL_7_DAYS[idx] ?? ALL_7_DAYS[0]
}
