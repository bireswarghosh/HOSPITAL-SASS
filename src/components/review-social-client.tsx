'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Star, Globe, QrCode, Copy, Check,
  ExternalLink, Download, Eye, MapPin, Phone, Link2, Megaphone,
  Plus, Trash2, Mail, Clock, Stethoscope, CalendarCheck, MessagesSquare,
  Share2, CirclePlay, Palette, FileText, ChevronDown, ImagePlus, EyeOff, Smartphone,
  ChartColumn,
} from 'lucide-react'
import type {
  ReviewSocialProfile,
  ServiceItem,
  SpecialtyItem,
  HoursItem,
  SocialLinkItem,
  TestimonialItem,
} from '@/lib/review-social'
import { SocialBrandIcon } from '@/components/social-icons'
import PlaceFinderModal, { type FoundPlace } from '@/components/place-finder-modal'

type Props = {
  initial: ReviewSocialProfile | null
  origin: string
  hospitalSlug: string
  hospitalName: string
}

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'
const cellClass =
  'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[13px] outline-none placeholder:text-slate-400 focus:border-teal-500 w-full min-w-0'

type FormState = Omit<ReviewSocialProfile, 'viewCount' | 'updatedAt' | 'qrDataUrl' | 'qrForUrl'>

function blankFrom(p: ReviewSocialProfile | null, hospitalSlug: string, hospitalName: string): FormState {
  return {
    publicSlug: p?.publicSlug || hospitalSlug || 'lords',
    displayName: p?.displayName || hospitalName,
    tagline: p?.tagline || '',
    logoUrl: p?.logoUrl || '',
    badge: p?.badge || '',
    subtitle: p?.subtitle || '',
    about: p?.about || '',
    experienceYears: p?.experienceYears || '',
    googlePlaceId: p?.googlePlaceId || '',
    googleReviewUrl: p?.googleReviewUrl || '',
    facebookUrl: p?.facebookUrl || '',
    instagramUrl: p?.instagramUrl || '',
    youtubeUrl: p?.youtubeUrl || '',
    website: p?.website || '',
    phone: p?.phone || '',
    emergencyPhone: p?.emergencyPhone || '',
    email: p?.email || '',
    address: p?.address || '',
    businessHours: Array.isArray(p?.businessHours) ? p!.businessHours : [],
    specialties: Array.isArray(p?.specialties) ? p!.specialties : [],
    services: Array.isArray(p?.services) ? p!.services : [],
    bookingPhone: p?.bookingPhone || '',
    bookingUrl: p?.bookingUrl || '',
    bookingInstructions: p?.bookingInstructions || '',
    testimonials: Array.isArray(p?.testimonials) ? p!.testimonials : [],
    socialLinks: Array.isArray(p?.socialLinks) ? p!.socialLinks : [],
    youtubeChannelName: p?.youtubeChannelName || '',
    youtubeSubs: p?.youtubeSubs || '',
    youtubeDescription: p?.youtubeDescription || '',
    mapEmbedUrl: p?.mapEmbedUrl || '',
    directionsUrl: p?.directionsUrl || '',
    downloadAppUrl: p?.downloadAppUrl || '',
    downloadAppLabel: p?.downloadAppLabel || 'Download App',
    contactFormTitle: p?.contactFormTitle || '',
    contactFormDescription: p?.contactFormDescription || '',
    customSectionTitle: p?.customSectionTitle || '',
    customHtml: p?.customHtml || '',
    showCustomTitle: p?.showCustomTitle !== false,
    copyrightText: p?.copyrightText || '',
    themePrimary: p?.themePrimary || '#0F766E',
    themeInk: p?.themeInk || '#134E4A',
    themeSoft: p?.themeSoft || '#CCFBF1',
    themePage: p?.themePage || '#F0FDFA',
    pwaEnabled: p?.pwaEnabled !== false,
    pwaName: p?.pwaName || '',
    pwaShortName: p?.pwaShortName || '',
    pwaDescription: p?.pwaDescription || '',
    pwaThemeColor: p?.pwaThemeColor || '#0F766E',
    pwaBgColor: p?.pwaBgColor || '#F0FDFA',
    showAbout: p?.showAbout !== false,
    showContact: p?.showContact !== false,
    showHours: p?.showHours !== false,
    showSpecialties: p?.showSpecialties !== false,
    showServices: p?.showServices !== false,
    showBooking: p?.showBooking !== false,
    showSocial: p?.showSocial !== false,
    showReview: p?.showReview !== false,
    showTestimonials: p?.showTestimonials !== false,
    showMap: p?.showMap !== false,
    showContactBox: p?.showContactBox !== false,
    showCustom: p?.showCustom !== false,
    showFloating: p?.showFloating !== false,
    showDownloadApp: p?.showDownloadApp !== false,
    isPublished: p?.isPublished !== false,
  }
}

function Section({
  icon: Icon,
  title,
  hint,
  children,
  defaultOpen = false,
  live,
}: {
  icon: typeof Star
  title: string
  hint?: string
  children: React.ReactNode
  defaultOpen?: boolean
  /** Visibility of this block on the public card: animated IN USE / HIDDEN mark. */
  live?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition hover:bg-slate-50"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600/10 text-teal-700">
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-black uppercase tracking-wider text-slate-700">{title}</span>
          {hint ? <span className="block truncate text-xs text-slate-400">{hint}</span> : null}
        </span>
        {live !== undefined ? (
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
              live ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
            }`}
          >
            <span className="relative flex h-2 w-2">
              {live ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" /> : null}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${live ? 'bg-emerald-600' : 'bg-slate-400'}`} />
            </span>
            {live ? 'In use' : 'Hidden'}
          </span>
        ) : null}
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? <div className="space-y-3 border-t border-slate-100 p-4">{children}</div> : null}
    </section>
  )
}

const PLATFORMS = ['facebook', 'instagram', 'youtube', 'linkedin', 'x', 'healthgrades', 'practo', 'justdial', 'website', 'other']

const safeCol = (v: string, dflt: string) =>
  /^#[0-9a-fA-F]{6}$/.test((v || '').trim()) ? v.trim().toUpperCase() : dflt

const SOCIAL_COLORS: Record<string, string> = {
  facebook: '#1877F2',
  instagram: '#E1306C',
  youtube: '#FF0000',
  linkedin: '#0A66C2',
  x: '#000000',
  twitter: '#000000',
  practo: '#28328C',
  justdial: '#FF0600',
  healthgrades: '#10715D',
}

function previewSocialColor(platform: string, fallback = '#0F766E'): string {
  return SOCIAL_COLORS[(platform || '').trim().toLowerCase()] || fallback
}

function previewFabLabel(platform: string, username: string): string {
  const p = (platform || '').trim().toLowerCase()
  if (p === 'facebook') return 'Like'
  if (p === 'instagram') return 'Follow'
  if (p === 'youtube') return 'Subscribe'
  if (p === 'linkedin') return 'Connect'
  return username || platform || ''
}

/**
 * Live public-card preview for the admin sidebar.
 *
 * Renders from the unsaved form state (theme + visibility + content), so the
 * design can be finalized before pressing Save.
 */
function CardPreview({ form, hospitalName }: { form: FormState; hospitalName: string }) {
  const T = safeCol(form.themePrimary, '#0F766E')
  const INKC = safeCol(form.themeInk, '#134E4A')
  const SOFTC = safeCol(form.themeSoft, '#CCFBF1')
  const PAGEC = safeCol(form.themePage, '#F0FDFA')
  const F = 'Lato, sans-serif'
  const name = form.displayName || hospitalName

  const seen = new Set<string>()
  const socials: Array<{ platform: string; url: string; username: string }> = []
  const push = (platform: string, url: string, username: string) => {
    const key = (url || '').trim().toLowerCase().replace(/\/+$/, '')
    if (!key || seen.has(key)) return
    seen.add(key)
    socials.push({ platform: platform || 'website', url: url.trim(), username })
  }
  for (const l of form.socialLinks) push(l.platform, l.url, l.username || l.platform)
  push('facebook', form.facebookUrl, 'Facebook')
  push('instagram', form.instagramUrl, 'Instagram')
  push('youtube', form.youtubeUrl, form.youtubeChannelName || 'YouTube')

  const showReview = form.showReview && !!form.googleReviewUrl
  const showAbout = form.showAbout && (!!form.about || !!form.experienceYears)
  const showContact = form.showContact && (!!form.phone || !!form.emergencyPhone || !!form.email || !!form.website || !!form.address)
  const showHours = form.showHours && form.businessHours.length > 0
  const showSpecs = form.showSpecialties && form.specialties.length > 0
  const showServices = form.showServices && form.services.length > 0
  const showBooking = form.showBooking && (!!form.bookingPhone || !!form.bookingUrl || !!form.bookingInstructions)
  const showSocials = form.showSocial && socials.length > 0
  const showReviews = form.showTestimonials && form.testimonials.length > 0

  const h3: React.CSSProperties = { color: INKC, fontFamily: F, fontSize: 11, fontWeight: 700, marginBottom: 6 }

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <p className="flex items-center gap-1.5 px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
        <Smartphone className="h-4 w-4 text-teal-600" /> Live card preview
      </p>
      <div className="max-h-[72vh] overflow-y-auto px-4 pb-4">
        <style>{`@keyframes vcardBlink24h{0%,45%{background-color:#ef4444;color:#fff;box-shadow:0 0 8px rgba(239,68,68,.7)}50%,95%{background-color:#fee2e2;color:#ef4444;box-shadow:none}100%{background-color:#ef4444;color:#fff;box-shadow:0 0 8px rgba(239,68,68,.7)}}.pv-blink{padding:1px 8px;border-radius:9999px;font-weight:700;font-size:10px;white-space:nowrap;animation:vcardBlink24h 1.2s ease-in-out infinite;}@keyframes fabPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}.fab-float{animation:fabPulse 2.4s ease-in-out infinite;}`}</style>
        <div className="relative overflow-hidden rounded-2xl border" style={{ fontFamily: F, background: PAGEC, borderColor: '#e2e8f0' }}>
          {/* header — full-width logo banner, then name + subtitle each on its own line */}
          <div className="border-b-4" style={{ borderColor: T }}>
            {form.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logoUrl} alt="" className="h-auto max-h-32 w-full object-contain p-2" style={{ background: `linear-gradient(135deg, ${PAGEC} 0%, ${T}15 100%)` }} />
            ) : (
              <div className="h-20 w-full" style={{ background: `linear-gradient(135deg, ${PAGEC} 0%, ${T}15 100%)` }} />
            )}
            <div className="px-3 py-2.5" style={{ background: `linear-gradient(135deg, ${PAGEC} 0%, ${T}15 100%)` }}>
              {(form.badge || form.tagline) ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-bold" style={{ color: T }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: T }} />{(form.badge || form.tagline || '').slice(0, 40)}
                </span>
              ) : null}
              <span className="mt-1 block text-[15px] font-bold leading-snug" style={{ color: INKC }}>{name}</span>
              {(form.subtitle || form.tagline) ? (
                <span className="mt-0.5 block text-[11px]" style={{ color: T }}>{form.subtitle || form.tagline}</span>
              ) : null}
            </div>
          </div>
          <div className="space-y-2.5 px-3 py-3">
            {showReview ? (
              <span className="block rounded-lg px-2 py-1.5 text-center text-[11px] font-black text-white" style={{ background: 'linear-gradient(90deg,#f59e0b,#f97316)' }}>
                ★ Review us on Google
              </span>
            ) : null}
            {showAbout ? (
              <span className="block">
                <span className="block" style={h3}>About</span>
                {form.about ? <span className="block text-[10px] leading-snug" style={{ color: INKC }}>{form.about}</span> : null}
                {form.experienceYears ? <span className="mt-0.5 block text-[10px]" style={{ color: INKC }}>Experience: {form.experienceYears} years</span> : null}
              </span>
            ) : null}
            {showContact ? (
              <span className="block">
                <span className="block" style={h3}>Contact</span>
                {[form.phone, form.emergencyPhone, form.email, form.website, form.address].filter(Boolean).map((c, i) => (
                  <span key={i} className="mb-1 block truncate rounded-md px-2 py-1 text-[10px]" style={{ background: SOFTC, color: INKC }}>{c}</span>
                ))}
              </span>
            ) : null}
            {showHours ? (
              <span className="block">
                <span className="block" style={h3}>Clinic Hours</span>
                {form.businessHours.map((r, i) => (
                  <span key={i} className="flex items-center justify-between text-[10px]" style={{ color: INKC }}>
                    <span>{r.label}</span>
                    <span className="pv-blink" style={{ fontFamily: F }}>{r.value}</span>
                  </span>
                ))}
              </span>
            ) : null}
            {showSpecs ? (
              <span className="block">
                <span className="block" style={h3}>Specialities</span>
                <span className="flex flex-wrap gap-1">
                  {form.specialties.map((s, i) => (
                    <span key={i} className="rounded-full px-2 py-0.5 text-[9px] font-bold" style={{ background: SOFTC, color: INKC }}>{s.name}</span>
                  ))}
                </span>
              </span>
            ) : null}
            {showServices ? (
              <span className="block">
                <span className="block" style={h3}>Medical Services</span>
                {form.services.map((s, i) => (
                  <span key={i} className="mb-1 flex items-center justify-between gap-1 rounded-md px-2 py-1 text-[10px]" style={{ background: SOFTC, color: INKC }}>
                    <span className="min-w-0">
                      <span className="block truncate font-bold">{s.name}</span>
                      {s.description ? <span className="block truncate">{s.description}</span> : null}
                    </span>
                    {s.duration ? <span className="shrink-0">{s.duration}</span> : null}
                  </span>
                ))}
              </span>
            ) : null}
            {showBooking ? (
              <span className="block">
                <span className="block" style={h3}>Book Appointment</span>
                {form.bookingInstructions ? <span className="mb-1 block text-[10px]" style={{ color: INKC }}>{form.bookingInstructions}</span> : null}
                {form.bookingUrl ? (
                  <span className="mb-1 block rounded-md px-2 py-1.5 text-center text-[11px] font-black text-white" style={{ backgroundColor: T }}>Book Online</span>
                ) : null}
                {form.bookingPhone ? (
                  <span className="block rounded-md border px-2 py-1.5 text-center text-[11px] font-black" style={{ borderColor: T, color: T }}>Call: {form.bookingPhone}</span>
                ) : null}
              </span>
            ) : null}
            {form.showSocial && (form.youtubeChannelName || form.youtubeDescription) ? (
              <span className="block">
                <span className="block" style={h3}>Professional Profiles</span>
                <span className="block rounded-md p-2" style={{ background: SOFTC }}>
                  <span className="block text-[10px] font-bold" style={{ color: INKC }}>
                    {form.youtubeChannelName}
                    {form.youtubeSubs ? <span className="ml-1" style={{ color: T }}>{form.youtubeSubs} subs</span> : null}
                  </span>
                  {form.youtubeDescription ? <span className="mt-0.5 block text-[10px]" style={{ color: INKC }}>{form.youtubeDescription}</span> : null}
                </span>
              </span>
            ) : null}
            {showReviews ? (
              <span className="block">
                <span className="block" style={h3}>Patient Reviews</span>
                {form.testimonials.map((t, i) => (
                  <span key={i} className="mb-1 block rounded-md p-2" style={{ background: SOFTC }}>
                    <span className="block text-[10px]" style={{ color: '#b45309' }}>{'★'.repeat(Math.max(0, Math.min(5, Number(t.rating) || 5)))}</span>
                    <span className="mt-0.5 block text-[10px]" style={{ color: INKC }}>“{t.review}”</span>
                    <span className="block text-[10px] font-bold" style={{ color: T }}>— {t.name}</span>
                  </span>
                ))}
              </span>
            ) : null}
            {form.showMap && (form.mapEmbedUrl || form.directionsUrl) ? (
              <span className="block">
                <span className="block" style={h3}>Find Us</span>
                {form.mapEmbedUrl ? (
                  <span className="block overflow-hidden rounded-md border" style={{ borderColor: '#e2e8f0' }}>
                    <iframe title="map preview" src={form.mapEmbedUrl} className="h-36 w-full" loading="lazy" />
                  </span>
                ) : null}
                {form.directionsUrl ? (
                  <span className="mt-1 block rounded-md border px-2 py-1.5 text-center text-[11px] font-black" style={{ borderColor: T, color: T }}>Get Directions</span>
                ) : null}
              </span>
            ) : null}
            {form.showContactBox && (form.contactFormTitle || form.contactFormDescription) ? (
              <span className="block">
                {form.contactFormTitle ? <span className="block" style={h3}>{form.contactFormTitle}</span> : null}
                {form.contactFormDescription ? <span className="mb-1 block text-[10px]" style={{ color: INKC }}>{form.contactFormDescription}</span> : null}
                {form.phone ? (
                  <span className="block rounded-md border px-2 py-1.5 text-center text-[11px] font-black" style={{ borderColor: T, color: T }}>Contact Hospital</span>
                ) : null}
              </span>
            ) : null}
            {form.showCustom && form.customHtml ? (
              <span className="block">
                {form.showCustomTitle && form.customSectionTitle ? <span className="block" style={h3}>{form.customSectionTitle}</span> : null}
                <span className="block whitespace-pre-line rounded-md p-2 text-[10px]" style={{ background: SOFTC, color: INKC }}>{form.customHtml}</span>
              </span>
            ) : null}
            <span className="block space-y-1 pt-1">
              {form.showBooking && (form.bookingPhone || form.phone) ? (
                <span className="block rounded-md px-2 py-1.5 text-center text-[11px] font-black text-white" style={{ backgroundColor: T }}>Schedule Appointment</span>
              ) : null}
              {form.showContactBox && form.phone ? (
                <span className="block rounded-md border px-2 py-1.5 text-center text-[11px] font-black" style={{ borderColor: T, color: T, background: 'transparent' }}>Contact Hospital</span>
              ) : null}
              <span className="block rounded-md border-2 px-2 py-1.5 text-center text-[11px] font-bold" style={{ borderColor: T, color: T }}>⊕ Save Contact</span>
              <span className="block rounded-md px-2 py-1.5 text-center text-[11px] font-bold text-white" style={{ backgroundColor: T }}>⤴ Share Profile</span>
              {form.pwaEnabled ? (
                <span className="block rounded-md px-2 py-1.5 text-center text-[11px] font-bold text-white" style={{ backgroundColor: T }}>⬇ Install App</span>
              ) : null}
            </span>
            <span className="block pt-1 text-center text-[9px]" style={{ color: `${INKC}99` }}>
              {form.copyrightText || `© ${new Date().getFullYear()} ${name}. All rights reserved.`}
            </span>
            {!showReview && !showAbout && !showContact && !showHours && !showSpecs && !showServices && !showSocials && !showReviews ? (
              <span className="block rounded-lg bg-slate-50 px-2 py-4 text-center text-[10px] text-slate-400">
                Fill a section on the left — it appears here instantly.
              </span>
            ) : null}
          </div>
          {form.showFloating &&
          ((form.showReview && form.googleReviewUrl) ||
            (form.showSocial && socials.length > 0) ||
            (form.showDownloadApp && form.downloadAppUrl) ||
            (form.showBooking && (form.bookingPhone || form.phone))) ? (
            <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 flex-col items-end gap-1.5">
              {form.showReview && form.googleReviewUrl ? (
                <span className="fab-float flex items-center gap-1 rounded-full py-1.5 pl-2 pr-2.5 text-[10px] font-black text-white shadow-xl ring-1 ring-white/80" style={{ background: 'linear-gradient(135deg,#f59e0b,#f97316)', animationDelay: '0s' }}>
                  ★ Review
                </span>
              ) : null}
              {form.showSocial
                ? socials.map((s, i) => (
                    <span
                      key={`${s.platform}-${s.url}`}
                      title={s.username || s.platform}
                      className="fab-float flex items-center gap-1 rounded-full py-1.5 pl-2 pr-2.5 text-[10px] font-black text-white shadow-xl ring-1 ring-white/80"
                      style={{ backgroundColor: previewSocialColor(s.platform), animationDelay: `${(i + 1) * 0.35}s` }}
                    >
                      <SocialBrandIcon platform={s.platform} className="h-3 w-3" />
                      <span>{previewFabLabel(s.platform, s.username)}</span>                    </span>
                  ))
                : null}
              {form.showDownloadApp && form.downloadAppUrl ? (
                <span className="fab-float flex items-center gap-1 rounded-full py-1.5 pl-2 pr-2.5 text-[10px] font-black text-white shadow-xl ring-1 ring-white/80" style={{ background: 'linear-gradient(135deg,#4f46e5,#0ea5e9)', animationDelay: `${(socials.length + 1) * 0.35}s` }}>
                  ⬇ {form.downloadAppLabel || 'Download App'}
                </span>
              ) : null}
              {form.showBooking && (form.bookingPhone || form.phone) ? (
                <span className="fab-float flex items-center gap-1 rounded-full py-1.5 pl-2 pr-2.5 text-[10px] font-black text-white shadow-xl ring-1 ring-white/80" style={{ backgroundColor: T, animationDelay: '1.4s' }}>
                  ✆ Call
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        <p className="mt-1.5 text-center text-[10px] text-slate-400">Unsaved changes show here too — press Save to publish.</p>
      </div>
    </div>
  )
}

export default function ReviewSocialClient({ initial, origin, hospitalSlug, hospitalName }: Props) {
  const [form, setForm] = useState<FormState>(() => blankFrom(initial, hospitalSlug, hospitalName))
  const [saved, setSaved] = useState<ReviewSocialProfile | null>(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState<string | null>(null)
  const [qrLoading, setQrLoading] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const [finderOpen, setFinderOpen] = useState(false)

  const applyFoundPlace = (place: FoundPlace) => {
    const reviewUrl = `https://search.google.com/local/writereview?placeid=${encodeURIComponent(place.placeId)}`
    setForm((f) => ({ ...f, googlePlaceId: place.placeId, googleReviewUrl: reviewUrl }))
    setNotice(`Place ID filled for “${place.name || place.placeId}” — press Save to publish.`)
  }

  const publicUrl = useMemo(() => {
    const slug = (saved?.publicSlug || form.publicSlug || hospitalSlug || 'lords').trim() || 'lords'
    return `${origin}/v/${slug}`
  }, [saved, form.publicSlug, hospitalSlug, origin])

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }))

  const patchRow = <T extends object>(key: 'businessHours' | 'services' | 'specialties' | 'socialLinks' | 'testimonials', idx: number, patch: Partial<T>) =>
    setForm((f) => ({
      ...f,
      [key]: (f[key] as T[]).map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }))

  const dropRow = (key: 'businessHours' | 'services' | 'specialties' | 'socialLinks' | 'testimonials', idx: number) =>
    setForm((f) => ({ ...f, [key]: (f[key] as object[]).filter((_, i) => i !== idx) }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const r = await fetch('/api/review-social', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save')
      setSaved(r.data as ReviewSocialProfile)
      setForm(blankFrom(r.data as ReviewSocialProfile, hospitalSlug, hospitalName))
      setNotice('Public profile saved — the /v/ link now shows all sections.')
      setQr(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setError('Copy failed — select the URL manually')
    }
  }

  const uploadLogo = async (file: File | undefined) => {
    if (!file || logoBusy) return
    setLogoBusy(true)
    setError(null)
    setNotice(null)
    try {
      const fd = new FormData()
      fd.append('logo', file)
      const r = await fetch('/api/review-social/logo', { method: 'POST', body: fd }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Logo upload failed')
      set('logoUrl', r.data.logoUrl as string)
      setNotice('Logo uploaded — it shows on the public card header.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed')
    } finally {
      setLogoBusy(false)
    }
  }

  const removeLogo = async () => {
    if (logoBusy) return
    setLogoBusy(true)
    setError(null)
    try {
      const r = await fetch('/api/review-social/logo', { method: 'DELETE' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Logo removal failed')
      set('logoUrl', '')
      setNotice('Logo removed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo removal failed')
    } finally {
      setLogoBusy(false)
    }
  }

  const loadQr = useCallback(async () => {
    setQrLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/review-social/qr', { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'QR failed')
      setQr(r.data.dataUrl as string)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build QR code')
    } finally {
      setQrLoading(false)
    }
  }, [])

  // The permanent QR shows all the time — generated once server-side and
  // kept forever, so just load the stored code on mount.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadQr()
  }, [loadQr])

  const downloadQr = () => {
    if (!qr) return
    const a = document.createElement('a')
    a.href = qr
    a.download = `profile-qr-${saved?.publicSlug || form.publicSlug || 'hospital'}.png`
    a.click()
  }

  const rowDel = 'rounded-lg bg-red-50 p-1.5 text-red-500 transition hover:bg-red-100 shrink-0'
  const addBtn = 'inline-flex items-center gap-1.5 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 px-3 py-2 text-xs font-black uppercase tracking-wider text-teal-700 transition hover:bg-teal-50'

  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-amber-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-rose-500/30" style={{ animationDelay: '-3s' }} />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 shadow-lg">
              <Megaphone className="h-7 w-7 text-white" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-amber-300">Review and Social</p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">Public profile &amp; links</h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Fill every section below — the public link <span className="font-mono text-amber-200">/v/{form.publicSlug || hospitalSlug}</span> shows
                all of it. The QR code is generated here in admin only.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white backdrop-blur transition hover:bg-white/[0.12]"
            >
              <Eye className="h-4 w-4 text-amber-300" /> View public page
            </a>
          <Link
            href="/review-social/analytics"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110"
          >
            <ChartColumn className="h-4 w-4" /> Analytics
          </Link>
          </div>
        </div>
      </div>

      {error ? (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">✕</button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
          {notice}
          <button onClick={() => setNotice(null)} className="rounded-lg px-2 hover:bg-emerald-100">✕</button>
        </div>
      ) : null}

      <form onSubmit={save} className="grid items-start gap-5 lg:grid-cols-[1fr_410px]">
        <div className="space-y-4">
          {/* Slug + identity */}
          <Section icon={Link2} title="Public URL & identity" hint="Slug, name, badge, about">
            <div className="flex items-center gap-2">
              <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-2 font-mono text-xs text-slate-500">{origin}/v/</span>
              <input
                value={form.publicSlug}
                onChange={(e) => set('publicSlug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                maxLength={100}
                placeholder="lords"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Hospital / display name</span>
                <input value={form.displayName} onChange={(e) => set('displayName', e.target.value)} maxLength={255} placeholder="Lords Health Care" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Badge pill (header)</span>
                <input value={form.badge} onChange={(e) => set('badge', e.target.value)} maxLength={120} placeholder="Trusted Multi-Specialty Hospital" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Tagline</span>
                <input value={form.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={255} placeholder="Short tagline" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Subtitle (under name)</span>
                <input value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} maxLength={255} placeholder="Nursing Home in Shibpur, Howrah" className={inputClass} />
              </label>
            </div>
            <label className="block">
              <span className={labelClass}>About</span>
              <textarea value={form.about} onChange={(e) => set('about', e.target.value)} maxLength={2000} rows={3} placeholder="About the hospital…" className={inputClass} />
            </label>
            <label className="block max-w-52">
              <span className={labelClass}>Experience (years)</span>
              <input value={form.experienceYears} onChange={(e) => set('experienceYears', e.target.value.replace(/[^0-9]/g, ''))} maxLength={20} placeholder="20" inputMode="numeric" className={inputClass} />
            </label>
            <div>
              <span className={labelClass}>Hospital logo (public card header)</span>
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 bg-white text-2xl font-black" style={{ borderColor: form.themePrimary, color: form.themePrimary }}>
                  {form.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.logoUrl} alt="Hospital logo" className="h-full w-full object-cover" />
                  ) : (
                    (form.displayName || hospitalName).trim().charAt(0).toUpperCase() || 'H'
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-black uppercase tracking-wider text-white transition hover:bg-slate-700">
                    <ImagePlus className="h-4 w-4" /> {logoBusy ? 'Uploading…' : form.logoUrl ? 'Replace' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={logoBusy}
                      onChange={(e) => { void uploadLogo(e.target.files?.[0]); e.target.value = '' }}
                    />
                  </label>
                  {form.logoUrl ? (
                    <button type="button" onClick={removeLogo} disabled={logoBusy} className="ml-2 inline-flex items-center gap-1 rounded-xl border border-red-300 px-3 py-2 text-xs font-black uppercase tracking-wider text-red-600 transition hover:bg-red-50 disabled:opacity-50">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  ) : null}
                  <p className="mt-1.5 text-[11px] text-slate-400">PNG / JPG / WebP / GIF, under 2 MB. Without a logo the card shows the name initial.</p>
                </div>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-600">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => set('isPublished', e.target.checked)} className="h-4 w-4 accent-teal-600" />
              Public page is live (visitors can open the URL)
            </label>
          </Section>

          {/* Contact */}
          <Section icon={Phone} title="Contact information" live={form.showContact} hint="Phone, emergency, email, website, address">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Phone</span>
                <input value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={60} placeholder="Toll-Free: 18003090895" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Emergency phone</span>
                <input value={form.emergencyPhone} onChange={(e) => set('emergencyPhone', e.target.value)} maxLength={60} placeholder="+91 …" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}><Mail className="mr-1 inline h-3 w-3" />Email</span>
                <input value={form.email} onChange={(e) => set('email', e.target.value)} maxLength={255} placeholder="patientdesk@…" inputMode="email" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}><Globe className="mr-1 inline h-3 w-3" />Website</span>
                <input value={form.website} onChange={(e) => set('website', e.target.value)} maxLength={1000} placeholder="https://…" inputMode="url" className={inputClass} />
              </label>
            </div>
            <label className="block">
              <span className={labelClass}><MapPin className="mr-1 inline h-3 w-3" />Clinic address</span>
              <input value={form.address} onChange={(e) => set('address', e.target.value)} maxLength={500} placeholder="Street, City, PIN" className={inputClass} />
            </label>
          </Section>

          {/* Hours table */}
          <Section icon={Clock} title="Clinic hours" live={form.showHours} hint={`${form.businessHours.length} row(s)`}>
            {form.businessHours.map((r: HoursItem, i: number) => (
              <div key={i} className="flex items-center gap-2">
                <input value={r.label} onChange={(e) => patchRow<HoursItem>('businessHours', i, { label: e.target.value })} maxLength={120} placeholder="Monday - Sunday" className={cellClass} />
                <input value={r.value} onChange={(e) => patchRow<HoursItem>('businessHours', i, { value: e.target.value })} maxLength={120} placeholder="24 Hours" className={cellClass} />
                <button type="button" onClick={() => dropRow('businessHours', i)} title="Remove" className={rowDel}><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => set('businessHours', [...form.businessHours, { label: '', value: '' }])} className={addBtn}>
              <Plus className="h-3.5 w-3.5" /> Add hours row
            </button>
          </Section>

          {/* Services table */}
          <Section icon={Stethoscope} title="Medical services" live={form.showServices} hint={`${form.services.length} service(s)`}>
            {form.services.map((r: ServiceItem, i: number) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center gap-2">
                  <input value={r.name} onChange={(e) => patchRow<ServiceItem>('services', i, { name: e.target.value })} maxLength={200} placeholder="Service name *" className={`${cellClass} font-bold`} />
                  <input value={r.duration} onChange={(e) => patchRow<ServiceItem>('services', i, { duration: e.target.value })} maxLength={60} placeholder="60 min" className={`${cellClass} max-w-28`} />
                  <button type="button" onClick={() => dropRow('services', i)} title="Remove" className={rowDel}><Trash2 className="h-4 w-4" /></button>
                </div>
                <input value={r.description} onChange={(e) => patchRow<ServiceItem>('services', i, { description: e.target.value })} maxLength={500} placeholder="Short description" className={`${cellClass} mt-2`} />
              </div>
            ))}
            <button type="button" onClick={() => set('services', [...form.services, { name: '', description: '', duration: '' }])} className={addBtn}>
              <Plus className="h-3.5 w-3.5" /> Add service
            </button>
          </Section>

          {/* Specialties table */}
          <Section icon={Star} title="Specialities" live={form.showSpecialties} hint={`${form.specialties.length} speciality(ies)`}>
            {form.specialties.map((r: SpecialtyItem, i: number) => (
              <div key={i} className="flex items-center gap-2">
                <input value={r.name} onChange={(e) => patchRow<SpecialtyItem>('specialties', i, { name: e.target.value })} maxLength={200} placeholder="Speciality name *" className={`${cellClass} font-bold`} />
                <input value={r.description} onChange={(e) => patchRow<SpecialtyItem>('specialties', i, { description: e.target.value })} maxLength={500} placeholder="Description" className={cellClass} />
                <button type="button" onClick={() => dropRow('specialties', i)} title="Remove" className={rowDel}><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => set('specialties', [...form.specialties, { name: '', description: '' }])} className={addBtn}>
              <Plus className="h-3.5 w-3.5" /> Add speciality
            </button>
          </Section>

          {/* Appointment booking */}
          <Section icon={CalendarCheck} title="Book appointment" live={form.showBooking} hint="Call button, online link, instructions">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Booking phone (call button)</span>
                <input value={form.bookingPhone} onChange={(e) => set('bookingPhone', e.target.value)} maxLength={60} placeholder="8272904444" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Online booking URL</span>
                <input value={form.bookingUrl} onChange={(e) => set('bookingUrl', e.target.value)} maxLength={1000} placeholder="https://…" inputMode="url" className={inputClass} />
              </label>
            </div>
            <label className="block">
              <span className={labelClass}>Booking instructions</span>
              <textarea value={form.bookingInstructions} onChange={(e) => set('bookingInstructions', e.target.value)} maxLength={1000} rows={2} placeholder="Please call 24 hours in advance…" className={inputClass} />
            </label>
          </Section>

          {/* Google review */}
          <Section icon={Star} title="Google review" live={form.showReview} hint="Place ID and/or review link">
            <button
              type="button"
              onClick={() => setFinderOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-500 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow transition hover:brightness-110"
            >
              <MapPin className="h-4 w-4" /> Find Place ID on map
            </button>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Google Place ID</span>
                <input value={form.googlePlaceId} onChange={(e) => set('googlePlaceId', e.target.value)} maxLength={200} placeholder="ChIJ…" className={`${inputClass} font-mono`} />
              </label>
              <label className="block">
                <span className={labelClass}>Google review link</span>
                <input value={form.googleReviewUrl} onChange={(e) => set('googleReviewUrl', e.target.value)} maxLength={1000} placeholder="https://search.google.com/local/writereview?placeid=…" inputMode="url" className={inputClass} />
              </label>
            </div>
            <p className="text-xs text-amber-700">Fill just the Place ID and the review link is auto-built on save. Also used as quick links:</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className={labelClass}>Facebook URL</span>
                <input value={form.facebookUrl} onChange={(e) => set('facebookUrl', e.target.value)} maxLength={1000} placeholder="https://www.facebook.com/…" inputMode="url" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Instagram URL</span>
                <input value={form.instagramUrl} onChange={(e) => set('instagramUrl', e.target.value)} maxLength={1000} placeholder="https://www.instagram.com/…" inputMode="url" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>YouTube URL</span>
                <input value={form.youtubeUrl} onChange={(e) => set('youtubeUrl', e.target.value)} maxLength={1000} placeholder="https://www.youtube.com/@…?sub_confirmation=1" inputMode="url" className={inputClass} />
              </label>
            </div>
          </Section>

          {/* Professional profiles table */}
          <Section icon={Share2} title="Professional profiles" live={form.showSocial} hint={`${form.socialLinks.length} link(s) — shown in a grid on the card`}>
            {form.socialLinks.map((r: SocialLinkItem, i: number) => (
              <div key={i} className="flex items-center gap-2">
                <select value={r.platform} onChange={(e) => patchRow<SocialLinkItem>('socialLinks', i, { platform: e.target.value })} className={`${cellClass} max-w-36 shrink-0`}>
                  {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <input value={r.url} onChange={(e) => patchRow<SocialLinkItem>('socialLinks', i, { url: e.target.value })} maxLength={1000} placeholder="https://… *" inputMode="url" className={cellClass} />
                <input value={r.username} onChange={(e) => patchRow<SocialLinkItem>('socialLinks', i, { username: e.target.value })} maxLength={200} placeholder="Display name" className={`${cellClass} max-w-40`} />
                <button type="button" onClick={() => dropRow('socialLinks', i)} title="Remove" className={rowDel}><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => set('socialLinks', [...form.socialLinks, { platform: 'facebook', url: '', username: '' }])} className={addBtn}>
              <Plus className="h-3.5 w-3.5" /> Add profile link
            </button>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className={labelClass}><CirclePlay className="mr-1 inline h-3 w-3" />Channel name</span>
                <input value={form.youtubeChannelName} onChange={(e) => set('youtubeChannelName', e.target.value)} maxLength={200} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Subscribers</span>
                <input value={form.youtubeSubs} onChange={(e) => set('youtubeSubs', e.target.value)} maxLength={40} placeholder="24.8K" className={inputClass} />
              </label>
              <label className="block sm:col-span-1">
                <span className={labelClass}>Channel description</span>
                <input value={form.youtubeDescription} onChange={(e) => set('youtubeDescription', e.target.value)} maxLength={1000} className={inputClass} />
              </label>
            </div>
          </Section>

          {/* Testimonials table */}
          <Section icon={MessagesSquare} title="Patient reviews" live={form.showTestimonials} hint={`${form.testimonials.length} review(s)`}>
            {form.testimonials.map((r: TestimonialItem, i: number) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center gap-2">
                  <input value={r.name} onChange={(e) => patchRow<TestimonialItem>('testimonials', i, { name: e.target.value })} maxLength={200} placeholder="Patient name *" className={`${cellClass} font-bold`} />
                  <select value={r.rating} onChange={(e) => patchRow<TestimonialItem>('testimonials', i, { rating: e.target.value })} className={`${cellClass} max-w-24 shrink-0`}>
                    {['5', '4', '3', '2', '1'].map((s) => <option key={s} value={s}>{s} ★</option>)}
                  </select>
                  <button type="button" onClick={() => dropRow('testimonials', i)} title="Remove" className={rowDel}><Trash2 className="h-4 w-4" /></button>
                </div>
                <textarea value={r.review} onChange={(e) => patchRow<TestimonialItem>('testimonials', i, { review: e.target.value })} maxLength={1000} rows={2} placeholder="Review text *" className={`${cellClass} mt-2`} />
              </div>
            ))}
            <button type="button" onClick={() => set('testimonials', [...form.testimonials, { name: '', review: '', rating: '5' }])} className={addBtn}>
              <Plus className="h-3.5 w-3.5" /> Add review
            </button>
          </Section>

          {/* Map */}
          <Section icon={MapPin} title="Map & directions" live={form.showMap} hint="Embed iframe + directions link">
            <label className="block">
              <span className={labelClass}>Google Maps embed URL (iframe src)</span>
              <input value={form.mapEmbedUrl} onChange={(e) => set('mapEmbedUrl', e.target.value)} maxLength={2000} placeholder="https://www.google.com/maps/embed?…" inputMode="url" className={`${inputClass} font-mono`} />
            </label>
            <label className="block">
              <span className={labelClass}>Directions URL</span>
              <input value={form.directionsUrl} onChange={(e) => set('directionsUrl', e.target.value)} maxLength={1000} placeholder="https://maps.google.com/…" inputMode="url" className={inputClass} />
            </label>
          </Section>

          {/* Theme — public card colors */}
          <Section icon={Palette} title="Card theme" hint="Hex colors applied all over the public page">
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ['themePrimary', 'Primary (borders, buttons, badges)'],
                ['themeInk', 'Text ink (headings, body text)'],
                ['themeSoft', 'Soft tint (contact rows, chips)'],
                ['themePage', 'Page background'],
              ] as Array<[keyof FormState, string]>).map(([key, label]) => (
                <label key={key} className="block">
                  <span className={labelClass}>{label}</span>
                  <span className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(form[key] as string) ? (form[key] as string) : '#0F766E'}
                      onChange={(e) => set(key, e.target.value.toUpperCase() as FormState[typeof key])}
                      className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                    />
                    <input
                      value={form[key] as string}
                      onChange={(e) => set(key, e.target.value as FormState[typeof key])}
                      maxLength={7}
                      placeholder="#0F766E"
                      spellCheck={false}
                      className={`${inputClass} font-mono uppercase`}
                    />
                  </span>
                </label>
              ))}
            </div>
            {/* Live preview */}
            <div className="rounded-2xl border border-slate-200 p-4" style={{ background: form.themePage }}>
              <p className={labelClass}>Live preview</p>
              <div className="rounded-xl border-2 bg-white p-3" style={{ borderColor: form.themePrimary }}>
                <p className="text-sm font-bold" style={{ color: form.themeInk }}>{form.displayName || hospitalName}</p>
                <p className="mt-1 rounded-lg px-2 py-1 text-xs" style={{ background: form.themeSoft, color: form.themeInk }}>
                  {form.phone || 'Contact row tint'}
                </p>
                <span className="mt-2 inline-block rounded-xl px-4 py-1.5 text-xs font-black text-white" style={{ background: form.themePrimary }}>
                  Button
                </span>
              </div>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, themePrimary: '#0F766E', themeInk: '#134E4A', themeSoft: '#CCFBF1', themePage: '#F0FDFA' }))}
                className="mt-2 text-xs font-bold text-slate-500 underline hover:text-slate-700"
              >
                Reset to Trust Teal
              </button>
            </div>
          </Section>

          {/* PWA — installable app */}
          <Section icon={Smartphone} title="PWA — install app" hint="Let visitors install the card as an app">
            <button
              type="button"
              role="switch"
              aria-checked={form.pwaEnabled}
              onClick={() => set('pwaEnabled', !form.pwaEnabled)}
              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.98] ${
                form.pwaEnabled
                  ? 'border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 shadow-sm'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${form.pwaEnabled ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-300'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${form.pwaEnabled ? 'left-[22px]' : 'left-0.5'}`} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[13px] font-black leading-tight ${form.pwaEnabled ? 'text-slate-800' : 'text-slate-400'}`}>
                  Install option on public page
                </span>
                <span className={`block text-[10px] font-bold uppercase tracking-wider ${form.pwaEnabled ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {form.pwaEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </span>
            </button>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>App name</span>
                <input value={form.pwaName} onChange={(e) => set('pwaName', e.target.value)} maxLength={120} placeholder={form.displayName || hospitalName} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Short name (home screen)</span>
                <input value={form.pwaShortName} onChange={(e) => set('pwaShortName', e.target.value)} maxLength={24} placeholder="Lords" className={inputClass} />
              </label>
            </div>
            <label className="block">
              <span className={labelClass}>App description</span>
              <input value={form.pwaDescription} onChange={(e) => set('pwaDescription', e.target.value)} maxLength={500} placeholder="Follow, review and reach us from your home screen" className={inputClass} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ['pwaThemeColor', 'App theme color'],
                ['pwaBgColor', 'Splash background'],
              ] as Array<['pwaThemeColor' | 'pwaBgColor', string]>).map(([key, label]) => (
                <label key={key} className="block">
                  <span className={labelClass}>{label}</span>
                  <span className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(form[key]) ? form[key] : '#0F766E'}
                      onChange={(e) => set(key, e.target.value.toUpperCase())}
                      className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-slate-300 bg-white p-1"
                    />
                    <input
                      value={form[key]}
                      onChange={(e) => set(key, e.target.value)}
                      maxLength={7}
                      placeholder="#0F766E"
                      spellCheck={false}
                      className={`${inputClass} font-mono uppercase`}
                    />
                  </span>
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              The install button, app manifest and home-screen icons are generated automatically.
              Icons use the uploaded hospital logo{form.logoUrl ? '' : ' (upload one in Identity for a branded icon)'}.
            </p>
          </Section>

          {/* Download app floating button */}
          <Section
            icon={Download}
            title="Download app button"
            hint="Floating pill on the public page — link is editable"
            live={form.showDownloadApp && !!form.downloadAppUrl}
          >
            <button
              type="button"
              role="switch"
              aria-checked={form.showDownloadApp}
              onClick={() => set('showDownloadApp', !form.showDownloadApp)}
              className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.98] ${
                form.showDownloadApp
                  ? 'border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 shadow-sm'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${form.showDownloadApp ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-300'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${form.showDownloadApp ? 'left-[22px]' : 'left-0.5'}`} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[13px] font-black leading-tight ${form.showDownloadApp ? 'text-slate-800' : 'text-slate-400'}`}>
                  Show Download App floating button
                </span>
                <span className={`block text-[10px] font-bold uppercase tracking-wider ${form.showDownloadApp ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {form.showDownloadApp ? 'Enabled' : 'Disabled'}
                </span>
              </span>
            </button>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>App download link</span>
                <input
                  value={form.downloadAppUrl}
                  onChange={(e) => set('downloadAppUrl', e.target.value)}
                  maxLength={1000}
                  placeholder="https://play.google.com/store/apps/details?id=…"
                  inputMode="url"
                  className={`${inputClass} font-mono`}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Button label</span>
                <input
                  value={form.downloadAppLabel}
                  onChange={(e) => set('downloadAppLabel', e.target.value)}
                  maxLength={40}
                  placeholder="Download App"
                  className={inputClass}
                />
              </label>
            </div>
            <p className="text-xs text-slate-400">
              Paste any link (Play Store, App Store, APK). The button appears with the other floating buttons
              only while a link is filled in.
            </p>
          </Section>

          {/* Section visibility */}
          <Section icon={EyeOff} title="Card sections" hint="Show or hide each block on the public page">
            <div className="grid gap-2 sm:grid-cols-2">
              {([
                ['showAbout', 'About + experience'],
                ['showContact', 'Contact information'],
                ['showHours', 'Clinic hours'],
                ['showSpecialties', 'Specialities'],
                ['showServices', 'Medical services'],
                ['showBooking', 'Book appointment'],
                ['showReview', 'Google review button'],
                ['showSocial', 'Professional profiles'],
                ['showTestimonials', 'Patient reviews'],
                ['showMap', 'Map & directions'],
                ['showContactBox', 'Contact box'],
                ['showCustom', 'Custom block'],
                ['showFloating', 'Floating buttons'],
                ['showDownloadApp', 'Download app floating button'],
              ] as Array<[keyof FormState, string]>).map(([key, label]) => {
                const on = !!form[key]
                return (
                  <button
                    key={key}
                    type="button"
                    role="switch"
                    aria-checked={on}
                    onClick={() => set(key, (!on) as FormState[typeof key])}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all active:scale-[0.98] ${
                      on
                        ? 'border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 shadow-sm'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <span
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${
                        on ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${
                          on ? 'left-[22px]' : 'left-0.5'
                        }`}
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[13px] font-black leading-tight ${on ? 'text-slate-800' : 'text-slate-400'}`}>
                        {label}
                      </span>
                      <span className={`block text-[10px] font-bold uppercase tracking-wider ${on ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {on ? 'Shown' : 'Hidden'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-slate-400">Hidden blocks disappear from the public card and the preview instantly — their data is kept.</p>
          </Section>

          {/* Contact form + custom + footer */}
          <Section icon={FileText} title="Contact box, custom block & footer" hint="Texts shown on the card">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Contact box title</span>
                <input value={form.contactFormTitle} onChange={(e) => set('contactFormTitle', e.target.value)} maxLength={200} placeholder="Schedule a Consultation" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Contact box text</span>
                <input value={form.contactFormDescription} onChange={(e) => set('contactFormDescription', e.target.value)} maxLength={1000} className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}><Palette className="mr-1 inline h-3 w-3" />Custom block title</span>
                <input value={form.customSectionTitle} onChange={(e) => set('customSectionTitle', e.target.value)} maxLength={200} placeholder="Medical Excellence" className={inputClass} />
              </label>
              <label className="block">
                <span className={labelClass}>Copyright line</span>
                <input value={form.copyrightText} onChange={(e) => set('copyrightText', e.target.value)} maxLength={300} placeholder="© 2025 … All rights reserved." className={inputClass} />
              </label>
            </div>
            <label className="block">
              <span className={labelClass}>Custom block text</span>
              <textarea value={form.customHtml} onChange={(e) => set('customHtml', e.target.value)} maxLength={5000} rows={3} className={inputClass} />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-600">
              <input type="checkbox" checked={form.showCustomTitle} onChange={(e) => set('showCustomTitle', e.target.checked)} className="h-4 w-4 accent-teal-600" />
              Show custom block title
            </label>
          </Section>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-500 px-4 py-3 text-sm font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save public profile'}
          </button>
        </div>

        {/* Share panel — QR lives here in admin only */}
        <div className="space-y-5 lg:sticky lg:top-4">
          <CardPreview form={form} hospitalName={hospitalName} />
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
              <ExternalLink className="h-4 w-4 text-teal-600" /> Share this profile
            </h2>
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700">{publicUrl}</code>
              <button type="button" onClick={copyUrl} title="Copy URL" className="rounded-lg bg-slate-900 p-2 text-white transition hover:bg-slate-700">
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <a href={publicUrl} target="_blank" rel="noreferrer" className="flex-1 rounded-xl bg-slate-900 px-3 py-2.5 text-center text-xs font-black uppercase tracking-wider text-white transition hover:bg-slate-700">
                Open page
              </a>
              <button type="button" onClick={loadQr} disabled={qrLoading} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-600 px-3 py-2.5 text-xs font-black uppercase tracking-wider text-teal-700 transition hover:bg-teal-50 disabled:opacity-50">
                <QrCode className="h-4 w-4" /> {qrLoading ? 'Building…' : qr ? 'Refresh QR' : 'Generate QR'}
              </button>
            </div>
            {qr ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="Profile QR code" className="mx-auto h-52 w-52 rounded-xl border border-slate-100" />
                <p className="mt-2 text-xs text-slate-500">Scan to open<br /><span className="font-mono">{publicUrl}</span></p>
                <button type="button" onClick={downloadQr} className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-500 px-4 py-2 text-xs font-black uppercase tracking-wider text-white shadow transition hover:brightness-110">
                  <Download className="h-4 w-4" /> Download PNG
                </button>
                <p className="mt-2 text-[11px] text-slate-400">
                  Permanent code — page edits never change it; only a slug change mints a new one.
                </p>
              </div>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-center text-xs text-slate-400">
                {qrLoading ? 'Preparing your permanent QR…' : 'One permanent QR per URL — generated once, kept forever. Visitors never see it here.'}
              </p>
            )}
            <p className="mt-3 text-center text-[11px] text-slate-400">
              Views so far: <b className="tabular-nums">{saved?.viewCount ?? 0}</b>
            </p>
          </section>
        </div>
      </form>
      {finderOpen ? (
        <PlaceFinderModal
          initialQuery={[form.displayName, form.address].filter(Boolean).join(' ') || hospitalName}
          onSelect={applyFoundPlace}
          onClose={() => setFinderOpen(false)}
        />
      ) : null}
    </div>
  )
}
