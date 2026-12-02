import 'server-only'

import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

export const REVIEW_SOCIAL_KEY = 'review_social_profile'

/** Row types for the repeatable "table data" sections of the public card. */
export type ServiceItem = { name: string; description: string; duration: string }
export type SpecialtyItem = { name: string; description: string }
export type HoursItem = { label: string; value: string }
export type SocialLinkItem = { platform: string; url: string; username: string }
export type TestimonialItem = { name: string; review: string; rating: string }

export type ReviewSocialProfile = {
  publicSlug: string
  displayName: string
  tagline: string
  /** Public logo image URL (uploaded from /review-social). Falls back to initial. */
  logoUrl: string
  /** Badge pill shown on the card header (e.g. "Trusted Multi-Specialty Hospital"). */
  badge: string
  /** Subtitle under the name (e.g. "Nursing Home in Shibpur, Howrah"). */
  subtitle: string
  about: string
  experienceYears: string
  googlePlaceId: string
  googleReviewUrl: string
  facebookUrl: string
  instagramUrl: string
  youtubeUrl: string
  website: string
  phone: string
  emergencyPhone: string
  email: string
  address: string
  /** Clinic hours rows, e.g. { label: "Monday - Sunday", value: "24 Hours" }. */
  businessHours: HoursItem[]
  specialties: SpecialtyItem[]
  services: ServiceItem[]
  bookingPhone: string
  bookingUrl: string
  bookingInstructions: string
  testimonials: TestimonialItem[]
  /** Professional / social profiles grid (platform, url, username). */
  socialLinks: SocialLinkItem[]
  youtubeChannelName: string
  youtubeSubs: string
  youtubeDescription: string
  mapEmbedUrl: string
  directionsUrl: string
  /** Floating "Download App" pill — admin-editable store / APK link. */
  downloadAppUrl: string
  downloadAppLabel: string
  contactFormTitle: string
  contactFormDescription: string
  customSectionTitle: string
  customHtml: string
  showCustomTitle: boolean
  copyrightText: string
  /** Per-section visibility on the public card (admin show/hide). */
  showAbout: boolean
  showContact: boolean
  showHours: boolean
  showSpecialties: boolean
  showServices: boolean
  showBooking: boolean
  showSocial: boolean
  showReview: boolean
  showTestimonials: boolean
  showMap: boolean
  showContactBox: boolean
  showCustom: boolean
  showFloating: boolean
  showDownloadApp: boolean
  /** Public-card theme (hex colors, editable from /review-social). */
  themePrimary: string
  themeInk: string
  themeSoft: string
  themePage: string
  /**
   * Permanent QR (PNG data-URL) for the public URL, generated once and kept
   * forever. `qrForUrl` records which URL it encodes; only a slug/domain
   * change regenerates it. Page content edits never touch it.
   */
  qrDataUrl: string
  qrForUrl: string
  /** PWA install option on the public card (manifest + generated icons). */
  pwaEnabled: boolean
  pwaName: string
  pwaShortName: string
  pwaDescription: string
  pwaThemeColor: string
  pwaBgColor: string
  isPublished: boolean
  viewCount: number
  updatedAt: string | null
}

export const EMPTY_REVIEW_SOCIAL: ReviewSocialProfile = {
  publicSlug: '',
  displayName: '',
  tagline: '',
  logoUrl: '',
  badge: '',
  subtitle: '',
  about: '',
  experienceYears: '',
  googlePlaceId: '',
  googleReviewUrl: '',
  facebookUrl: '',
  instagramUrl: '',
  youtubeUrl: '',
  website: '',
  phone: '',
  emergencyPhone: '',
  email: '',
  address: '',
  businessHours: [],
  specialties: [],
  services: [],
  bookingPhone: '',
  bookingUrl: '',
  bookingInstructions: '',
  testimonials: [],
  socialLinks: [],
  youtubeChannelName: '',
  youtubeSubs: '',
  youtubeDescription: '',
  mapEmbedUrl: '',
  directionsUrl: '',
  downloadAppUrl: '',
  downloadAppLabel: 'Download App',
  contactFormTitle: '',
  contactFormDescription: '',
  customSectionTitle: '',
  customHtml: '',
  showCustomTitle: true,
  copyrightText: '',
  showAbout: true,
  showContact: true,
  showHours: true,
  showSpecialties: true,
  showServices: true,
  showBooking: true,
  showSocial: true,
  showReview: true,
  showTestimonials: true,
  showMap: true,
  showContactBox: true,
  showCustom: true,
  showFloating: true,
  showDownloadApp: true,
  themePrimary: '#0F766E',
  themeInk: '#134E4A',
  themeSoft: '#CCFBF1',
  themePage: '#F0FDFA',
  qrDataUrl: '',
  qrForUrl: '',
  pwaEnabled: true,
  pwaName: '',
  pwaShortName: '',
  pwaDescription: '',
  pwaThemeColor: '#0F766E',
  pwaBgColor: '#F0FDFA',
  isPublished: true,
  viewCount: 0,
  updatedAt: null,
}

function asStr(v: unknown, max = 500): string {
  if (typeof v !== 'string') return ''
  return v.trim().slice(0, max)
}

function asUrl(v: unknown): string {
  const s = asStr(v, 1000)
  if (!s) return ''
  if (s === '#') return ''
  try {
    const u = new URL(s.startsWith('http') ? s : `https://${s}`)
    return u.toString()
  } catch {
    return ''
  }
}

function slugify(v: string): string {
  return v
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}

/** Clean a repeatable row list: drop empties, trim, cap length. */
function cleanList<T extends Record<string, string>>(
  v: unknown,
  max: number,
  keys: (keyof T)[],
  limits: Partial<Record<keyof T, number>>,
  requireKeys: (keyof T)[] = [],
): T[] {
  if (!Array.isArray(v)) return []
  const out: T[] = []
  for (const row of v.slice(0, max)) {
    if (typeof row !== 'object' || row === null) continue
    const r = row as Record<string, unknown>
    const clean = {} as T
    for (const k of keys) {
      const lim = limits[k] ?? 500
      clean[k] = asStr(r[k as string], lim) as T[keyof T]
    }
    if (requireKeys.length > 0 && requireKeys.every((k) => !clean[k])) continue
    out.push(clean)
  }
  return out
}

function asBool(v: unknown, dflt = true): boolean {
  if (v === undefined || v === null) return dflt
  return !(v === false || v === 0 || v === '0' || v === 'false')
}

/** Logo must be our own uploaded file (or an absolute http URL); anything else is dropped. */
function asLogoUrl(v: unknown): string {
  const s = asStr(v, 500).split('?')[0]
  if (!s) return ''
  if (s.startsWith('/uploads/review-social/') && !s.includes('..')) return asStr(v, 500)
  if (/^https?:\/\//i.test(s)) return asStr(v, 500)
  return ''
}

/** Normalize a hex color from the theme picker; fall back when invalid. */
export function asHex(v: unknown, fallback: string): string {
  let s = typeof v === 'string' ? v.trim() : ''
  if (!s) return fallback
  if (!s.startsWith('#')) s = `#${s}`
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(s)) return fallback
  return s.toUpperCase()
}

export const DEFAULT_THEME = {
  themePrimary: '#0F766E',
  themeInk: '#134E4A',
  themeSoft: '#CCFBF1',
  themePage: '#F0FDFA',
} as const

export function sanitizeReviewSocial(
  input: Record<string, unknown>,
  fallbackSlug: string,
): Omit<ReviewSocialProfile, 'viewCount' | 'updatedAt' | 'qrDataUrl' | 'qrForUrl'> {
  const publicSlug = slugify(asStr(input.publicSlug, 100)) || slugify(fallbackSlug) || 'hospital'
  const googlePlaceId = asStr(input.googlePlaceId, 200)
  let googleReviewUrl = asUrl(input.googleReviewUrl)
  // Auto-build the review link from a Place ID like the reference
  // implementation does (profile.appstrice.com/v/lords).
  if (!googleReviewUrl && googlePlaceId) {
    googleReviewUrl = `https://search.google.com/local/writereview?placeid=${encodeURIComponent(googlePlaceId)}`
  }
  return {
    publicSlug,
    displayName: asStr(input.displayName, 255),
    tagline: asStr(input.tagline, 255),
    logoUrl: asLogoUrl(input.logoUrl),
    badge: asStr(input.badge, 120),
    subtitle: asStr(input.subtitle, 255),
    about: asStr(input.about, 2000),
    experienceYears: asStr(input.experienceYears, 20),
    googlePlaceId,
    googleReviewUrl,
    facebookUrl: asUrl(input.facebookUrl),
    instagramUrl: asUrl(input.instagramUrl),
    youtubeUrl: asUrl(input.youtubeUrl),
    website: asUrl(input.website),
    phone: asStr(input.phone, 60),
    emergencyPhone: asStr(input.emergencyPhone, 60),
    email: asStr(input.email, 255),
    address: asStr(input.address, 500),
    businessHours: cleanList<HoursItem>(input.businessHours, 14, ['label', 'value'], { label: 120, value: 120 }, ['label', 'value']),
    specialties: cleanList<SpecialtyItem>(input.specialties, 50, ['name', 'description'], { name: 200, description: 500 }, ['name']),
    services: cleanList<ServiceItem>(input.services, 50, ['name', 'description', 'duration'], { name: 200, description: 500, duration: 60 }, ['name']),
    bookingPhone: asStr(input.bookingPhone, 60),
    bookingUrl: asUrl(input.bookingUrl),
    bookingInstructions: asStr(input.bookingInstructions, 1000),
    testimonials: cleanList<TestimonialItem>(input.testimonials, 50, ['name', 'review', 'rating'], { name: 200, review: 1000, rating: 10 }, ['name', 'review']),
    socialLinks: cleanList<SocialLinkItem>(input.socialLinks, 30, ['platform', 'url', 'username'], { platform: 60, url: 1000, username: 200 }, ['url']).map((l) => ({
      ...l,
      platform: l.platform || 'website',
      url: l.url.startsWith('http') ? l.url : `https://${l.url}`,
    })),
    youtubeChannelName: asStr(input.youtubeChannelName, 200),
    youtubeSubs: asStr(input.youtubeSubs, 40),
    youtubeDescription: asStr(input.youtubeDescription, 1000),
    mapEmbedUrl: asStr(input.mapEmbedUrl, 2000),
    directionsUrl: asUrl(input.directionsUrl),
    downloadAppUrl: asUrl(input.downloadAppUrl),
    downloadAppLabel: asStr(input.downloadAppLabel, 40) || 'Download App',
    contactFormTitle: asStr(input.contactFormTitle, 200),
    contactFormDescription: asStr(input.contactFormDescription, 1000),
    customSectionTitle: asStr(input.customSectionTitle, 200),
    customHtml: asStr(input.customHtml, 5000),
    showCustomTitle: asBool(input.showCustomTitle, true),
    copyrightText: asStr(input.copyrightText, 300),
    showAbout: asBool(input.showAbout, true),
    showContact: asBool(input.showContact, true),
    showHours: asBool(input.showHours, true),
    showSpecialties: asBool(input.showSpecialties, true),
    showServices: asBool(input.showServices, true),
    showBooking: asBool(input.showBooking, true),
    showSocial: asBool(input.showSocial, true),
    showReview: asBool(input.showReview, true),
    showTestimonials: asBool(input.showTestimonials, true),
    showMap: asBool(input.showMap, true),
    showContactBox: asBool(input.showContactBox, true),
    showCustom: asBool(input.showCustom, true),
    showFloating: asBool(input.showFloating, true),
    showDownloadApp: asBool(input.showDownloadApp, true),
    themePrimary: asHex(input.themePrimary, DEFAULT_THEME.themePrimary),
    themeInk: asHex(input.themeInk, DEFAULT_THEME.themeInk),
    themeSoft: asHex(input.themeSoft, DEFAULT_THEME.themeSoft),
    themePage: asHex(input.themePage, DEFAULT_THEME.themePage),
    pwaEnabled: asBool(input.pwaEnabled, true),
    pwaName: asStr(input.pwaName, 120),
    pwaShortName: asStr(input.pwaShortName, 24),
    pwaDescription: asStr(input.pwaDescription, 500),
    pwaThemeColor: asHex(input.pwaThemeColor, DEFAULT_THEME.themePrimary),
    pwaBgColor: asHex(input.pwaBgColor, DEFAULT_THEME.themePage),
    isPublished: asBool(input.isPublished, true),
  }
}

export function parseStoredProfile(
  raw: string | null | undefined,
  fallback: { slug: string; name: string },
): ReviewSocialProfile {
  if (!raw) {
    return { ...EMPTY_REVIEW_SOCIAL, publicSlug: fallback.slug, displayName: fallback.name }
  }
  try {
    const p = JSON.parse(raw) as Partial<ReviewSocialProfile>
    const merged: ReviewSocialProfile = {
      ...EMPTY_REVIEW_SOCIAL,
      ...p,
      publicSlug: typeof p.publicSlug === 'string' && p.publicSlug ? p.publicSlug : fallback.slug,
      displayName: typeof p.displayName === 'string' && p.displayName ? p.displayName : fallback.name,
      isPublished: p.isPublished === false ? false : true,
      showCustomTitle: p.showCustomTitle === false ? false : true,
      viewCount: typeof p.viewCount === 'number' ? p.viewCount : 0,
    }
    // Guard the repeatable tables against old / hand-edited blobs.
    for (const k of ['businessHours', 'specialties', 'services', 'testimonials', 'socialLinks'] as const) {
      if (!Array.isArray(merged[k])) merged[k] = []
    }
    // Normalize theme colors (old blobs lack them; hand edits may be invalid).
    merged.themePrimary = asHex(merged.themePrimary, DEFAULT_THEME.themePrimary)
    merged.themeInk = asHex(merged.themeInk, DEFAULT_THEME.themeInk)
    merged.themeSoft = asHex(merged.themeSoft, DEFAULT_THEME.themeSoft)
    merged.themePage = asHex(merged.themePage, DEFAULT_THEME.themePage)
    merged.logoUrl = asLogoUrl(merged.logoUrl)
    merged.pwaThemeColor = asHex(merged.pwaThemeColor, DEFAULT_THEME.themePrimary)
    merged.pwaBgColor = asHex(merged.pwaBgColor, DEFAULT_THEME.themePage)
    merged.pwaEnabled = (merged.pwaEnabled as unknown) === false ? false : true
    for (const k of ['showAbout', 'showContact', 'showHours', 'showSpecialties', 'showServices', 'showBooking', 'showSocial', 'showReview', 'showTestimonials', 'showMap', 'showContactBox', 'showCustom', 'showFloating', 'showDownloadApp'] as const) {
      merged[k] = (merged[k] as unknown) === false ? false : true
    }
    return merged
  } catch {
    return { ...EMPTY_REVIEW_SOCIAL, publicSlug: fallback.slug, displayName: fallback.name }
  }
}

export async function getReviewSocialForHospital(hospitalId: number) {
  const [hospital, setting, header] = await Promise.all([
    prisma.hospital.findUnique({
      where: { hospital_id: hospitalId },
      select: { hospital_id: true, slug: true, hospital_name: true, phone: true, address: true },
    }),
    prisma.tenant_setting.findUnique({
      where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
    }),
    prisma.hospital_settings.findFirst({ orderBy: { id: 'asc' } }),
  ])
  if (!hospital) return null
  const fallback = { slug: hospital.slug, name: hospital.hospital_name }
  const profile = parseStoredProfile(setting?.value ?? null, fallback)
  // Pre-fill contact details from hospital master when the profile is empty.
  if (!profile.phone && hospital.phone) profile.phone = hospital.phone
  if (!profile.address && hospital.address) profile.address = hospital.address
  if (!profile.displayName) profile.displayName = hospital.hospital_name
  if (!profile.publicSlug) profile.publicSlug = hospital.slug
  return { hospital, profile, header }
}

export async function saveReviewSocialForHospital(
  hospitalId: number,
  input: Record<string, unknown>,
) {
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { slug: true, hospital_name: true },
  })
  if (!hospital) throw new Error('Hospital not found')
  const existing = await prisma.tenant_setting.findUnique({
    where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
  })
  const prev = parseStoredProfile(existing?.value ?? null, {
    slug: hospital.slug,
    name: hospital.hospital_name,
  })
  const clean = sanitizeReviewSocial(input, hospital.slug)

  // Keep the public slug unique across hospitals: if another hospital already
  // claims it, suffix it instead of silently hijacking their public URL.
  const wanted = clean.publicSlug
  const clash = await prisma.tenant_setting.findMany({
    where: { key: REVIEW_SOCIAL_KEY, hospital_id: { not: hospitalId } },
    select: { value: true },
  })
  const taken = new Set<string>()
  for (const r of clash) {
    try {
      const p = JSON.parse(r.value ?? '') as { publicSlug?: string }
      if (p.publicSlug) taken.add(p.publicSlug)
    } catch { /* ignore */ }
  }
  // Also avoid colliding with the hospital.slug namespace.
  const otherHospital = await prisma.hospital.findFirst({
    where: { slug: wanted, hospital_id: { not: hospitalId } },
    select: { hospital_id: true },
  })
  if (taken.has(wanted) || otherHospital) {
    clean.publicSlug = `${wanted}-${hospitalId}`.slice(0, 100)
  }

  const next: ReviewSocialProfile = {
    ...clean,
    // The QR encodes the public URL only, so it survives every content edit.
    // A slug change means a new URL, which drops the stored QR so the next
    // "Generate QR" call mints the one permanent code for the new URL.
    qrDataUrl: clean.publicSlug === prev.publicSlug ? prev.qrDataUrl : '',
    qrForUrl: clean.publicSlug === prev.publicSlug ? prev.qrForUrl : '',
    viewCount: prev.viewCount,
    updatedAt: new Date().toISOString(),
  }
  await prisma.tenant_setting.upsert({
    where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
    create: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY, value: JSON.stringify(next) },
    update: { value: JSON.stringify(next) },
  })
  return next
}

/** Resolve a public `/v/[slug]` to its hospital + profile. */
export async function getPublicProfileBySlug(slug: string) {
  const s = slugify(slug)
  if (!s) return null
  // 1) Direct hospital.slug match.
  const byHospital = await prisma.hospital.findUnique({
    where: { slug: s },
    select: { hospital_id: true, slug: true, hospital_name: true, phone: true, address: true },
  })
  if (byHospital) {
    const setting = await prisma.tenant_setting.findUnique({
      where: { hospital_id_key: { hospital_id: byHospital.hospital_id, key: REVIEW_SOCIAL_KEY } },
    })
    const profile = parseStoredProfile(setting?.value ?? null, {
      slug: byHospital.slug,
      name: byHospital.hospital_name,
    })
    return { hospital: byHospital, profile }
  }
  // 2) Custom publicSlug stored inside the JSON blob (e.g. `/v/lords`).
  const rows = await prisma.tenant_setting.findMany({
    where: { key: REVIEW_SOCIAL_KEY },
    select: { hospital_id: true, value: true },
  })
  for (const r of rows) {
    const profile = parseStoredProfile(r.value ?? null, { slug: '', name: '' })
    if (profile.publicSlug === s) {
      const hospital = await prisma.hospital.findUnique({
        where: { hospital_id: r.hospital_id },
        select: { hospital_id: true, slug: true, hospital_name: true, phone: true, address: true },
      })
      if (hospital) return { hospital, profile }
    }
  }
  return null
}

export async function incrementProfileViews(hospitalId: number) {
  try {
    const row = await prisma.tenant_setting.findUnique({
      where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
    })
    if (!row?.value) return
    const p = JSON.parse(row.value) as ReviewSocialProfile
    p.viewCount = (typeof p.viewCount === 'number' ? p.viewCount : 0) + 1
    await prisma.tenant_setting.update({
      where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
      data: { value: JSON.stringify(p) },
    })
  } catch { /* view counting must never break the page */ }
}

/**
 * Persist the one permanent QR for a hospital's public URL.
 *
 * Called only when the stored code is missing or encodes a different URL,
 * so the same image is returned forever afterwards.
 */
export async function setStoredQr(hospitalId: number, url: string, dataUrl: string) {
  const row = await prisma.tenant_setting.findUnique({
    where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
  })
  if (!row?.value) return
  try {
    const p = JSON.parse(row.value) as ReviewSocialProfile
    p.qrDataUrl = dataUrl
    p.qrForUrl = url
    await prisma.tenant_setting.update({
      where: { hospital_id_key: { hospital_id: hospitalId, key: REVIEW_SOCIAL_KEY } },
      data: { value: JSON.stringify(p) },
    })
  } catch { /* a failed QR store must never break the response */ }
}

// ── Profile analytics ─────────────────────────────────────────────
// NOTE: event reads/writes below use raw SQL on purpose. The
// `review_social_event` model exists in schema.prisma, but the generated
// client inside node_modules predates it (regenerating needs the dev server
// restarted), so `prisma.review_social_event` is not yet typed. Raw SQL
// works with the running server today and behaves identically.

export const PROFILE_EVENTS = [
  'view',
  'review_click',
  'social_click',
  'call_click',
  'share',
  'save_contact',
  'install',
  /** Additional marker logged alongside every floating-button tap. */
  'fab_click',
] as const

export type ProfileEventName = (typeof PROFILE_EVENTS)[number]

/** What the request itself reveals — no cookies, no external lookups. */
export type VisitorCtx = {
  ip: string | null
  device: string
  browser: string
  os: string
  referrer: string | null
  language: string | null
}

type HeaderLike = { get: (name: string) => string | null }

/** Build visitor context from request headers (works for route + page requests). */
export function parseVisitorCtx(h: HeaderLike): VisitorCtx {
  const fwd = (h.get('x-forwarded-for') || '').split(',')[0]?.trim()
  const ip = fwd || (h.get('x-real-ip') || '').trim() || null
  const ua = h.get('user-agent') || ''
  const ref = (h.get('referer') || '').trim() || null
  const lang = ((h.get('accept-language') || '').split(',')[0]?.trim() || '').slice(0, 20) || null

  const bot = /bot|crawl|spider|slurp|mediapartners|baidu|yandex|sogou|exabot|facebot|ia_archiver|python-requests|curl|wget/i.test(ua)
  const tablet = !bot && /ipad|tablet|sm-t|kindle|playbook|silk/i.test(ua) && !/mobile/i.test(ua)
  const mobile =
    !bot && !tablet && /mobile|iphone|ipod|android|blackberry|iemobile|opera mini|windows phone/i.test(ua)

  let browser = 'Other'
  if (/edg\//i.test(ua)) browser = 'Edge'
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera'
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung'
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome'
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox'
  else if (/safari/i.test(ua)) browser = 'Safari'

  let os = 'Other'
  if (/android/i.test(ua)) os = 'Android'
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS'
  else if (/windows nt/i.test(ua)) os = 'Windows'
  else if (/mac os x/i.test(ua)) os = 'macOS'
  else if (/linux/i.test(ua)) os = 'Linux'

  return {
    ip: ip ? ip.slice(0, 64) : null,
    device: bot ? 'Bot' : tablet ? 'Tablet' : mobile ? 'Mobile' : 'Desktop',
    browser,
    os,
    referrer: ref ? ref.slice(0, 500) : null,
    language: lang,
  }
}

/** Fire-and-forget event log for `/v/[slug]` visitor actions. Never throws. */
export async function logProfileEvent(
  hospitalId: number,
  slug: string,
  event: string,
  platform?: string | null,
  ctx?: VisitorCtx | null,
): Promise<void> {
  if (!(PROFILE_EVENTS as readonly string[]).includes(event)) return
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) return
  try {
    await prisma.$executeRaw`
      INSERT INTO review_social_event (hospital_id, slug, event, platform, ip, device, browser, os, referrer, language)
      VALUES (${hospitalId}, ${slug.slice(0, 100)}, ${event}, ${platform ? platform.slice(0, 60) : null}, ${ctx?.ip ?? null}, ${ctx?.device ?? null}, ${ctx?.browser ?? null}, ${ctx?.os ?? null}, ${ctx?.referrer ?? null}, ${ctx?.language ?? null})
    `
  } catch {
    /* analytics must never break the page */
  }
}

export type ProfileAnalytics = {
  days: number
  from: string
  to: string
  totals: Record<string, number>
  allTime: Record<string, number>
  visitors: number
  daily: Array<{ date: string; views: number; clicks: number }>
  platforms: Array<{ platform: string; count: number }>
  devices: Array<{ device: string; count: number }>
  browsers: Array<{ name: string; count: number }>
  systems: Array<{ name: string; count: number }>
  referrers: Array<{ referrer: string; count: number }>
  recent: Array<{
    event: string
    platform: string | null
    device: string | null
    browser: string | null
    ip: string | null
    at: string
  }>
}

export type AnalyticsQuery = { days?: number; from?: string; to?: string }

type DayRow = { day: Date; event: string; count: number }
type NameCountRow = { name: string | null; count: number }
type TotalRow = { event: string; count: number }
type RecentRow = {
  event: string
  platform: string | null
  device: string | null
  browser: string | null
  ip: string | null
  at: Date
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Aggregates for the `/review-social/analytics` dashboard. Tenant-scoped. */
export async function getProfileAnalytics(
  hospitalId: number,
  query: number | AnalyticsQuery = 30,
): Promise<ProfileAnalytics> {
  const q: AnalyticsQuery = typeof query === 'number' ? { days: query } : query

  // Resolve the window: explicit from/to (capped at 366 days) wins over presets.
  let from = ''
  let to = ''
  let days = [7, 30, 90].includes(q.days ?? 30) ? (q.days as number) : 30
  if (q.from && q.to && DAY_RE.test(q.from) && DAY_RE.test(q.to)) {
    const f = new Date(`${q.from}T00:00:00Z`)
    const t = new Date(`${q.to}T00:00:00Z`)
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && f <= t) {
      const span = Math.min(366, Math.round((t.getTime() - f.getTime()) / 86400000) + 1)
      from = q.from
      to = new Date(f.getTime() + (span - 1) * 86400000).toISOString().slice(0, 10)
      days = span
    }
  }
  if (!from) {
    to = new Date().toISOString().slice(0, 10)
    from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10)
  }

  const cond =
    q.from && q.to && from === q.from
      ? Prisma.sql`created_at >= ${from}::date AND created_at < (${to}::date + INTERVAL '1 day')`
      : Prisma.sql`created_at >= NOW() - (${days} * INTERVAL '1 day')`

  const [
    dayRows,
    platformRows,
    deviceRows,
    browserRows,
    osRows,
    referrerRows,
    rangeTotals,
    allTimeTotals,
    visitorRows,
    recentRows,
  ] = await Promise.all([
    prisma.$queryRaw<DayRow[]>`
      SELECT date_trunc('day', created_at)::date AS day, event, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND ${cond}
      GROUP BY 1, 2
      ORDER BY 1
    `,
    prisma.$queryRaw<NameCountRow[]>`
      SELECT COALESCE(platform, 'unknown') AS name, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND event = 'social_click' AND ${cond}
      GROUP BY 1
      ORDER BY 2 DESC
    `,
    prisma.$queryRaw<NameCountRow[]>`
      SELECT COALESCE(device, 'Unknown') AS name, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND ${cond}
      GROUP BY 1
      ORDER BY 2 DESC
    `,
    prisma.$queryRaw<NameCountRow[]>`
      SELECT COALESCE(browser, 'Other') AS name, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND ${cond}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 6
    `,
    prisma.$queryRaw<NameCountRow[]>`
      SELECT COALESCE(os, 'Other') AS name, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND ${cond}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 6
    `,
    prisma.$queryRaw<NameCountRow[]>`
      SELECT referrer AS name, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND referrer IS NOT NULL AND ${cond}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 10
    `,
    prisma.$queryRaw<TotalRow[]>`
      SELECT event, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND ${cond}
      GROUP BY 1
    `,
    prisma.$queryRaw<TotalRow[]>`
      SELECT event, COUNT(*)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId}
      GROUP BY 1
    `,
    prisma.$queryRaw<Array<{ count: number }>>`
      SELECT COUNT(DISTINCT ip)::int AS count
      FROM review_social_event
      WHERE hospital_id = ${hospitalId} AND ip IS NOT NULL AND ${cond}
    `,
    prisma.$queryRaw<RecentRow[]>`
      SELECT event, platform, device, browser, ip, created_at AS at
      FROM review_social_event
      WHERE hospital_id = ${hospitalId}
      ORDER BY created_at DESC
      LIMIT 50
    `,
  ])

  const totals: Record<string, number> = {}
  for (const r of rangeTotals) totals[r.event] = r.count
  const allTime: Record<string, number> = {}
  for (const r of allTimeTotals) allTime[r.event] = r.count

  const byDay = new Map<string, { views: number; clicks: number }>()
  {
    const f = new Date(`${from}T00:00:00Z`).getTime()
    const t = new Date(`${to}T00:00:00Z`).getTime()
    for (let ts = f; ts <= t; ts += 86400000) {
      byDay.set(new Date(ts).toISOString().slice(0, 10), { views: 0, clicks: 0 })
    }
  }
  for (const r of dayRows) {
    const key = r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day).slice(0, 10)
    const slot = byDay.get(key)
    if (!slot) continue
    if (r.event === 'view') slot.views += r.count
    // fab_click is logged alongside each real tap — skip it so the daily
    // clicks total does not double-count floating-button taps.
    else if (r.event !== 'fab_click') slot.clicks += r.count
  }

  const shortHost = (u: string) => {
    try {
      return new URL(u).hostname.replace(/^www\./, '')
    } catch {
      return u.slice(0, 60)
    }
  }

  return {
    days,
    from,
    to,
    totals,
    allTime,
    visitors: visitorRows[0]?.count ?? 0,
    daily: [...byDay.entries()].map(([date, v]) => ({ date, ...v })),
    platforms: platformRows.map((r) => ({ platform: r.name || 'unknown', count: r.count })),
    devices: deviceRows.map((r) => ({ device: r.name || 'Unknown', count: r.count })),
    browsers: browserRows.map((r) => ({ name: r.name || 'Other', count: r.count })),
    systems: osRows.map((r) => ({ name: r.name || 'Other', count: r.count })),
    referrers: referrerRows.map((r) => ({ referrer: shortHost(r.name || ''), count: r.count })),
    recent: recentRows.map((r) => ({
      event: r.event,
      platform: r.platform,
      device: r.device,
      browser: r.browser,
      ip: r.ip,
      at: r.at instanceof Date ? r.at.toISOString() : String(r.at),
    })),
  }
}

// ── Review submissions ────────────────────────────────────────────
// Same raw-SQL note as analytics above: the `review_submission` model is in
// schema.prisma, but the running generated client predates it.

export type ReviewSubmissionInput = {
  rating: number
  name: string
  email?: string
  phone?: string
  review?: string
}

export type ReviewSubmission = {
  id: string
  rating: number
  name: string
  email: string | null
  phone: string | null
  review: string | null
  at: string
  comments: ReviewSubmissionComment[]
}

export type ReviewSubmissionComment = {
  id: string
  author: string
  comment: string
  at: string
}

type SubmissionRow = {
  id: bigint
  rating: number
  name: string
  email: string | null
  phone: string | null
  review: string | null
  at: Date
}

/** Validate + store one visitor review. Returns an error message or null on success. */
export async function saveReviewSubmission(
  hospitalId: number,
  slug: string,
  input: Record<string, unknown>,
): Promise<string | null> {
  const rating = Number(input.rating)
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 200) : ''
  const email = typeof input.email === 'string' ? input.email.trim().slice(0, 255) : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim().slice(0, 60) : ''
  const review = typeof input.review === 'string' ? input.review.trim().slice(0, 2000) : ''

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return 'Please select a star rating'
  if (!name) return 'Please enter your name'
  if (!review) return 'Please write a few words about your experience'
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Please enter a valid email address'
  if (!Number.isInteger(hospitalId) || hospitalId <= 0) return 'Unknown hospital'

  try {
    await prisma.$executeRaw`
      INSERT INTO review_submission (hospital_id, slug, rating, name, email, phone, review)
      VALUES (${hospitalId}, ${slug.slice(0, 100)}, ${rating}, ${name}, ${email || null}, ${phone || null}, ${review || null})
    `
    return null
  } catch {
    return 'Could not save your review — please try again'
  }
}

export type SubmissionSummary = {
  total: number
  avg: number
  promoters: number
  critics: number
}

/** Paginated submissions + summary for the admin report. Tenant-scoped. */
export async function getReviewSubmissions(
  hospitalId: number,
  page: number,
  limit: number,
): Promise<{ summary: SubmissionSummary; data: ReviewSubmission[]; total: number; pages: number }> {
  const lim = Math.min(100, Math.max(1, Math.floor(limit) || 20))
  const pg = Math.max(1, Math.floor(page) || 1)
  const offset = (pg - 1) * lim

  const [sumRows, totalRows, rows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number; avg: number | null; promoters: number; critics: number }>>`
      SELECT COUNT(*)::int AS total,
             COALESCE(AVG(rating), 0)::float AS avg,
             COUNT(*) FILTER (WHERE rating >= 4)::int AS promoters,
             COUNT(*) FILTER (WHERE rating <= 3)::int AS critics
      FROM review_submission
      WHERE hospital_id = ${hospitalId}
    `,
    prisma.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::int AS total FROM review_submission WHERE hospital_id = ${hospitalId}
    `,
    prisma.$queryRaw<SubmissionRow[]>`
      SELECT id, rating, name, email, phone, review, created_at AS at
      FROM review_submission
      WHERE hospital_id = ${hospitalId}
      ORDER BY created_at DESC
      LIMIT ${lim} OFFSET ${offset}
    `,
  ])

  const s = sumRows[0]
  const total = totalRows[0]?.total ?? 0

  const commentRows = await prisma.$queryRaw<
    Array<{ id: bigint; submission_id: bigint; author: string; comment: string; at: Date }>
  >`
    SELECT c.id, c.submission_id, c.author, c.comment, c.created_at AS at
    FROM review_submission_comment c
    JOIN review_submission sub ON sub.id = c.submission_id
    WHERE sub.hospital_id = ${hospitalId}
    ORDER BY c.created_at ASC
    LIMIT 1000
  `
  const commentsBySubmission = new Map<string, ReviewSubmissionComment[]>()
  for (const c of commentRows) {
    const key = String(c.submission_id)
    const list = commentsBySubmission.get(key) ?? []
    list.push({
      id: String(c.id),
      author: c.author,
      comment: c.comment,
      at: c.at instanceof Date ? c.at.toISOString() : String(c.at),
    })
    commentsBySubmission.set(key, list)
  }

  return {
    summary: {
      total,
      avg: s ? Math.round(Number(s.avg ?? 0) * 10) / 10 : 0,
      promoters: s?.promoters ?? 0,
      critics: s?.critics ?? 0,
    },
    data: rows.map((r) => ({
      id: String(r.id),
      rating: r.rating,
      name: r.name,
      email: r.email,
      phone: r.phone,
      review: r.review,
      at: r.at instanceof Date ? r.at.toISOString() : String(r.at),
      comments: commentsBySubmission.get(String(r.id)) ?? [],
    })),
    total,
    pages: Math.max(1, Math.ceil(total / lim)),
  }
}

/**
 * Add one admin comment to a visitor review. The submission must belong to
 * the hospital — otherwise null is returned. Never throws.
 */
export async function addSubmissionComment(
  hospitalId: number,
  submissionId: string,
  author: string,
  comment: string,
): Promise<ReviewSubmissionComment | null> {
  const clean = (typeof comment === 'string' ? comment : '').trim().slice(0, 1000)
  const who = (typeof author === 'string' && author.trim() ? author.trim() : 'Admin').slice(0, 200)
  if (!clean || !/^\d+$/.test(submissionId)) return null
  try {
    const owner = await prisma.$queryRaw<Array<{ hospital_id: number }>>`
      SELECT hospital_id FROM review_submission WHERE id = ${BigInt(submissionId)}
    `
    if (!owner[0] || owner[0].hospital_id !== hospitalId) return null
    const inserted = await prisma.$queryRaw<
      Array<{ id: bigint; author: string; comment: string; at: Date }>
    >`
      INSERT INTO review_submission_comment (submission_id, author, comment)
      VALUES (${BigInt(submissionId)}, ${who}, ${clean})
      RETURNING id, author, comment, created_at AS at
    `
    const row = inserted[0]
    if (!row) return null
    return {
      id: String(row.id),
      author: row.author,
      comment: row.comment,
      at: row.at instanceof Date ? row.at.toISOString() : String(row.at),
    }
  } catch {
    return null
  }
}
