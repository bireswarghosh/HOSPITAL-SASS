import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { Building2, Download, Phone } from 'lucide-react'
import {
  getPublicProfileBySlug,
  incrementProfileViews,
  logProfileEvent,
  parseVisitorCtx,
  DEFAULT_THEME,
} from '@/lib/review-social'
import { SaveContactButton, CopyLinkButton, TrackClick } from '@/components/public-profile-actions'
import { PwaRegister, PwaInstallButton } from '@/components/pwa-install'
import { SocialBrandIcon } from '@/components/social-icons'
import { ReviewHeroButton, ReviewFabButton } from '@/components/review-popup'

export const dynamic = 'force-dynamic'

type Params = { slug: string }

const FONT = 'Lato, sans-serif'

export async function generateMetadata(
  { params }: { params: Promise<Params> },
): Promise<Metadata> {
  const { slug } = await params
  const found = await getPublicProfileBySlug(slug)
  const profile = found?.profile
  const name = profile?.displayName || found?.hospital.hospital_name || 'Hospital profile'
  const key = profile?.publicSlug || slug
  const pwa = profile && profile.pwaEnabled !== false
  return {
    title: `${name} — Reviews & Social`,
    description:
      profile?.tagline ||
      `Follow, subscribe and leave a Google review for ${name}.`,
    ...(pwa
      ? {
          manifest: `/v/${key}/manifest.webmanifest`,
          appleWebApp: {
            capable: true,
            title: profile?.pwaShortName || name.slice(0, 12),
            statusBarStyle: 'default' as const,
          },
          icons: {
            apple: `/v/${key}/icon-192.png`,
          },
        }
      : {}),
  }
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^+\d]/g, '')}`
}

export async function generateViewport(
  { params }: { params: Promise<Params> },
): Promise<Viewport> {
  const { slug } = await params
  const found = await getPublicProfileBySlug(slug)
  return {
    themeColor: found?.profile.pwaThemeColor || found?.profile.themePrimary || '#0F766E',
  }
}

/** Brand color per social platform for the floating buttons (fallback: card primary). */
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

function socialColor(platform: string, fallback: string): string {
  return SOCIAL_COLORS[(platform || '').trim().toLowerCase()] || fallback
}

/** Action verb per platform: Like for Facebook, Follow for Instagram, Subscribe for YouTube. */
function fabLabel(platform: string, username: string): string {
  const p = (platform || '').trim().toLowerCase()
  if (p === 'facebook') return 'Like'
  if (p === 'instagram') return 'Follow'
  if (p === 'youtube') return 'Subscribe'
  if (p === 'linkedin') return 'Connect'
  return username || platform || 'Open'
}

export default async function PublicProfilePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params
  const found = await getPublicProfileBySlug(slug)
  if (!found) notFound()

  const { hospital, profile } = found
  if (profile.isPublished === false) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
          <Building2 className="h-7 w-7 text-slate-400" />
        </span>
        <h1 className="mt-4 text-[21px] font-black text-slate-800">This profile is offline</h1>
        <p className="mt-1 text-[15px] text-slate-500">Please contact the hospital directly.</p>
      </main>
    )
  }

  void incrementProfileViews(hospital.hospital_id)

  const h = await headers()
  void logProfileEvent(hospital.hospital_id, profile.publicSlug || slug, 'view', null, parseVisitorCtx(h))
  const proto = h.get('x-forwarded-proto') ?? 'http'
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const pageUrl = `${proto}://${host}/v/${profile.publicSlug || slug}`
  const slugKey = profile.publicSlug || slug

  const name = profile.displayName || hospital.hospital_name
  const phone = profile.phone || hospital.phone || ''
  const address = profile.address || hospital.address || ''

  // Card theme — picked by the admin in /review-social (hex colors).
  const TEAL = profile.themePrimary || DEFAULT_THEME.themePrimary
  const INK = profile.themeInk || DEFAULT_THEME.themeInk
  const SOFT = profile.themeSoft || DEFAULT_THEME.themeSoft
  const PAGE = profile.themePage || DEFAULT_THEME.themePage

  // Merge the professional-profiles table with the legacy quick-link fields.
  const seen = new Set<string>()
  const socials: Array<{ platform: string; url: string; username: string }> = []
  const push = (platform: string, url: string, username: string) => {
    const key = url.trim().toLowerCase().replace(/\/+$/, '')
    if (!url.trim() || seen.has(key)) return
    seen.add(key)
    socials.push({ platform: platform || 'website', url: url.trim(), username })
  }
  for (const l of profile.socialLinks) push(l.platform, l.url, l.username || l.platform)
  push('facebook', profile.facebookUrl, 'Facebook')
  push('instagram', profile.instagramUrl, 'Instagram')
  push('youtube', profile.youtubeUrl, profile.youtubeChannelName || 'YouTube')

  const row: React.CSSProperties = {
    backgroundColor: SOFT,
    fontFamily: FONT,
  }
  const sectionTitle: React.CSSProperties = {
    color: INK,
    fontFamily: FONT,
  }

  return (
    <main className="min-h-screen px-4 py-6" style={{ background: PAGE }}>
      <PwaRegister />
      <style>{`
        @keyframes vcardBlink24h {
          0%, 45% { background-color: #ef4444; color: #ffffff; box-shadow: 0 0 8px rgba(239, 68, 68, 0.7); opacity: 1; }
          50%, 95% { background-color: #fee2e2; color: #ef4444; box-shadow: none; opacity: 1; }
          100% { background-color: #ef4444; color: #ffffff; box-shadow: 0 0 8px rgba(239, 68, 68, 0.7); opacity: 1; }
        }
        .vcard-blink-24h {
          padding: 2px 10px;
          border-radius: 9999px;
          font-weight: 700;
          font-size: 12px;
          line-height: 1.6;
          white-space: nowrap;
          animation: vcardBlink24h 1.2s ease-in-out infinite;
        }
        @keyframes fabPulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.07); }
        }
        .fab-float {
          animation: fabPulse 2.4s ease-in-out infinite;
        }
      `}</style>
      <div
        className="mx-auto w-full max-w-md overflow-hidden rounded-2xl shadow-xl"
        style={{ fontFamily: FONT, background: PAGE, border: '1px solid #e2e8f0' }}
      >
        {/* ── Header: full-width logo banner, then name + subtitle each on its own line ── */}
        <div className="relative rounded-t-2xl border-b-4" style={{ borderColor: TEAL }}>
          {profile.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.logoUrl} alt={`${name} logo`} className="h-auto max-h-52 w-full object-contain p-3" style={{ background: `linear-gradient(135deg, ${PAGE} 0%, ${TEAL}15 100%)` }} />
          ) : (
            <div className="h-28 w-full" style={{ background: `linear-gradient(135deg, ${PAGE} 0%, ${TEAL}15 100%)` }} />
          )}
          <div className="px-6 py-5" style={{ background: `linear-gradient(135deg, ${PAGE} 0%, ${TEAL}15 100%)` }}>
            {(profile.badge || profile.tagline) ? (
              <div className="inline-flex items-center space-x-2 px-3 py-1 bg-white/90 rounded-full shadow-sm">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: TEAL }} />
                <span className="text-[13px] font-semibold tracking-wide" style={{ color: TEAL }}>
                  {profile.badge || profile.tagline}
                </span>
              </div>
            ) : null}
            <h1 className="mt-2 text-[21px] font-semibold" style={{ color: INK, fontFamily: FONT }}>{name}</h1>
            {(profile.subtitle || profile.tagline) ? (
              <p className="mt-1 text-[15px] font-medium" style={{ color: TEAL, fontFamily: FONT }}>{profile.subtitle || profile.tagline}</p>
            ) : null}
          </div>
        </div>

        {/* ── Google review hero ── */}
        {profile.showReview && profile.googleReviewUrl ? (
          <div className="px-6 pt-4">
            <ReviewHeroButton
              hospitalName={name}
              googleReviewUrl={profile.googleReviewUrl}
              slug={slugKey}
              className="flex items-center justify-center gap-2 w-full rounded-xl px-4 py-3 text-white font-bold text-[15px] shadow-lg transition active:scale-[0.98]"
              style={{ background: 'linear-gradient(90deg,#f59e0b,#f97316)', fontFamily: FONT }}
            />
            <p className="mt-1 text-center text-[13px]" style={{ color: INK, fontFamily: FONT }}>
              Tap to leave a ★★★★★ Google review
            </p>
          </div>
        ) : null}

        {/* ── About ── */}
        {profile.showAbout && (profile.about || profile.experienceYears) ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>About</h3>
            {profile.about ? (
              <p className="text-[15px] leading-relaxed whitespace-pre-line" style={{ color: INK, fontFamily: FONT }}>{profile.about}</p>
            ) : null}
            {profile.experienceYears ? (
              <div className="mt-2">
                <p className="text-[13px] font-medium" style={{ color: INK, fontFamily: FONT }}>Experience: {profile.experienceYears} years</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ── Contact ── */}
        {profile.showContact && (phone || profile.emergencyPhone || profile.email || profile.website || address) ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3 flex items-center" style={sectionTitle}>
              <div className="w-1 h-4 rounded-full mr-2" style={{ backgroundColor: TEAL }} />Contact Information
            </h3>
            <div className="space-y-3">
              {phone ? (
                <div className="flex items-center space-x-3 p-2 rounded-lg" style={row}>
                  <a href={telHref(phone)} className="text-[15px] font-medium" style={{ color: INK }}>{phone}</a>
                </div>
              ) : null}
              {profile.emergencyPhone ? (
                <div className="flex items-center space-x-3 p-2 rounded-lg" style={{ backgroundColor: '#fef2f2', fontFamily: FONT }}>
                  <div className="flex-1">
                    <div className="text-[13px] font-medium" style={{ color: '#dc2626' }}>Emergency</div>
                    <a href={telHref(profile.emergencyPhone)} className="text-[15px] font-medium" style={{ color: INK }}>{profile.emergencyPhone}</a>
                  </div>
                </div>
              ) : null}
              {profile.email ? (
                <div className="flex items-center space-x-3 p-2 rounded-lg" style={row}>
                  <a href={`mailto:${profile.email}`} className="text-[15px] font-medium break-all" style={{ color: INK }}>{profile.email}</a>
                </div>
              ) : null}
              {profile.website ? (
                <div className="flex items-center space-x-3 p-2 rounded-lg" style={row}>
                  <a href={profile.website} target="_blank" rel="noreferrer" className="text-[15px] font-medium break-all" style={{ color: INK }}>
                    {profile.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </a>
                </div>
              ) : null}
              {address ? (
                <div className="flex items-center space-x-3 p-2 rounded-lg" style={row}>
                  <span className="text-[15px] font-medium" style={{ color: INK }}>{address}</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* ── Clinic hours ── */}
        {profile.showHours && profile.businessHours.length > 0 ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Clinic Hours</h3>
            <div className="space-y-1 text-[13px]">
              {profile.businessHours.map((r, i) => (
                <div key={i} className="flex justify-between items-center gap-2">
                  <span className="font-medium" style={{ color: INK }}>{r.label}:</span>
                  <span className="vcard-blink-24h" style={{ fontFamily: FONT }}>{r.value}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* ── Specialities ── */}
        {profile.showSpecialties && profile.specialties.length > 0 ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Our Specialities</h3>
            <div className="flex flex-wrap gap-2">
              {profile.specialties.map((s, i) => (
                <span
                  key={i}
                  title={s.description || undefined}
                  className="rounded-full px-3 py-1 text-[13px] font-semibold"
                  style={{ backgroundColor: SOFT, color: INK, fontFamily: FONT }}
                >
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {/* ── Medical services ── */}
        {profile.showServices && profile.services.length > 0 ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Medical Services</h3>
            <div className="space-y-2">
              {profile.services.map((s, i) => (
                <div key={i} className="flex justify-between items-center gap-2 p-2 rounded-lg" style={row}>
                  <div className="flex-1 min-w-0">
                    <span className="text-[15px] font-medium block" style={{ color: INK }}>{s.name}</span>
                    {s.description ? <p className="text-[13px]" style={{ color: INK }}>{s.description}</p> : null}
                  </div>
                  {s.duration ? <span className="text-[13px] shrink-0" style={{ color: INK }}>{s.duration}</span> : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* ── Book appointment ── */}
        {profile.showBooking && (profile.bookingPhone || profile.bookingUrl) ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Book Appointment</h3>
            {profile.bookingInstructions ? (
              <p className="text-[13px] mb-3" style={{ color: INK, fontFamily: FONT }}>{profile.bookingInstructions}</p>
            ) : null}
            <div className="space-y-2">
              {profile.bookingUrl ? (
                <a
                  href={profile.bookingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center w-full h-8 rounded-md px-3 text-[15px] font-medium text-white"
                  style={{ backgroundColor: TEAL, fontFamily: FONT }}
                >
                  Book Online
                </a>
              ) : null}
              {profile.bookingPhone ? (
                <TrackClick
                  slug={slugKey}
                  event="call_click"
                  href={telHref(profile.bookingPhone)}
                  className="flex items-center justify-center w-full h-8 rounded-md px-3 text-[15px] font-medium border"
                  style={{ borderColor: TEAL, color: TEAL, fontFamily: FONT }}
                >
                  Call: {profile.bookingPhone}
                </TrackClick>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* ── YouTube channel info (buttons live as floaters now) ── */}
        {profile.showSocial && (profile.youtubeChannelName || profile.youtubeDescription) ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Professional Profiles</h3>
            <div className="rounded-lg p-3" style={{ backgroundColor: SOFT, fontFamily: FONT }}>
              <p className="text-[15px] font-bold" style={{ color: INK }}>
                {profile.youtubeChannelName}
                {profile.youtubeSubs ? <span className="ml-2 text-[13px] font-semibold" style={{ color: TEAL }}>{profile.youtubeSubs} subscribers</span> : null}
              </p>
              {profile.youtubeDescription ? <p className="mt-1 text-[13px]" style={{ color: INK }}>{profile.youtubeDescription}</p> : null}
            </div>
          </div>
        ) : null}

        {/* ── Patient reviews ── */}
        {profile.showTestimonials && profile.testimonials.length > 0 ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Patient Reviews</h3>
            <div className="space-y-2">
              {profile.testimonials.map((t, i) => (
                <div key={i} className="rounded-lg p-3" style={{ backgroundColor: SOFT, fontFamily: FONT }}>
                  <p className="text-[13px]" style={{ color: '#b45309' }}>{'★'.repeat(Math.max(0, Math.min(5, Number(t.rating) || 5)))}</p>
                  <p className="mt-1 text-sm leading-relaxed" style={{ color: INK }}>“{t.review}”</p>
                  <p className="mt-1 text-[13px] font-bold" style={{ color: TEAL }}>— {t.name}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* ── Map ── */}
        {profile.showMap && (profile.mapEmbedUrl || profile.directionsUrl) ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            <h3 className="font-semibold text-[15px] mb-3" style={sectionTitle}>Find Us</h3>
            {profile.mapEmbedUrl ? (
              <iframe
                title="Hospital location map"
                src={profile.mapEmbedUrl}
                className="w-full rounded-lg border"
                style={{ height: 220, borderColor: '#e2e8f0' }}
                loading="lazy"
              />
            ) : null}
            {profile.directionsUrl ? (
              <a
                href={profile.directionsUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 flex items-center justify-center w-full h-8 rounded-md px-3 text-[15px] font-medium border"
                style={{ borderColor: TEAL, color: TEAL, fontFamily: FONT }}
              >
                Get Directions
              </a>
            ) : null}
          </div>
        ) : null}

        {/* ── Contact box ── */}
        {profile.showContactBox && (profile.contactFormTitle || profile.contactFormDescription) ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            {profile.contactFormTitle ? (
              <h3 className="font-semibold text-[15px] mb-2" style={sectionTitle}>{profile.contactFormTitle}</h3>
            ) : null}
            {profile.contactFormDescription ? (
              <p className="text-[13px] mb-3" style={{ color: INK, fontFamily: FONT }}>{profile.contactFormDescription}</p>
            ) : null}
            {phone ? (
              <a
                href={telHref(phone)}
                className="flex items-center justify-center w-full h-8 rounded-md px-3 text-[15px] font-medium border"
                style={{ borderColor: TEAL, color: TEAL, fontFamily: FONT }}
              >
                Contact Hospital
              </a>
            ) : null}
          </div>
        ) : null}

        {/* ── Custom block ── */}
        {profile.showCustom && profile.customHtml ? (
          <div className="px-6 py-4" style={{ borderBottom: '1px solid #e2e8f0' }}>
            {profile.showCustomTitle && profile.customSectionTitle ? (
              <h3 className="font-semibold text-[15px] mb-3 flex items-center" style={sectionTitle}>
                <div className="w-1 h-4 rounded-full mr-2" style={{ backgroundColor: TEAL }} />
                {profile.customSectionTitle}
              </h3>
            ) : null}
            <div className="p-3 rounded-lg whitespace-pre-line" style={{ backgroundColor: SOFT, fontFamily: FONT, color: INK }}>
              <div className="text-sm leading-relaxed">{profile.customHtml}</div>
            </div>
          </div>
        ) : null}

        {/* ── CTA buttons (no QR here — QR is admin-only) ── */}
        <div className="p-4 space-y-2" style={{ background: `linear-gradient(${PAGE}, ${SOFT})` }}>
          {profile.showBooking && (profile.bookingPhone || phone) ? (
            <TrackClick
              slug={slugKey}
              event="call_click"
              href={telHref(profile.bookingPhone || phone)}
              className="flex items-center justify-center w-full h-10 font-medium rounded-lg px-4 py-2 text-[15px] text-white transition-all hover:shadow-md"
              style={{ backgroundColor: TEAL, fontFamily: FONT }}
            >
              Schedule Appointment
            </TrackClick>
          ) : null}
          {profile.showContactBox && phone ? (
            <TrackClick
              slug={slugKey}
              event="call_click"
              href={telHref(phone)}
              className="flex items-center justify-center w-full h-10 font-medium rounded-lg border-2 px-4 py-2 text-[15px] transition-all hover:shadow-sm"
              style={{ borderColor: TEAL, color: TEAL, backgroundColor: 'transparent', fontFamily: FONT }}
            >
              Contact Hospital
            </TrackClick>
          ) : null}
          <SaveContactButton name={name} phone={phone} email={profile.email} address={address} website={profile.website} slug={slugKey} color={TEAL} />
          <CopyLinkButton url={pageUrl} name={name} slug={slugKey} color={TEAL} />
          {profile.pwaEnabled ? <PwaInstallButton name={name} slug={slugKey} color={TEAL} /> : null}
        </div>

        <div className="px-6 pb-4 pt-2">
          <p className="text-[13px] text-center" style={{ color: `${INK}60`, fontFamily: FONT }}>
            {profile.copyrightText || `© ${new Date().getFullYear()} ${name}. All rights reserved.`}
          </p>
        </div>
      </div>

      {/* ── Floating buttons: review + all social profiles + call ── */}
      {profile.showFloating &&
      ((profile.showReview && profile.googleReviewUrl) ||
        (profile.showSocial && socials.length > 0) ||
        (profile.showDownloadApp && profile.downloadAppUrl) ||
        (profile.showBooking && (profile.bookingPhone || phone))) ? (
        <div className="fixed right-3 top-1/2 z-50 flex -translate-y-1/2 flex-col items-end gap-2.5">
          {profile.showReview && profile.googleReviewUrl ? (
            <ReviewFabButton
              hospitalName={name}
              googleReviewUrl={profile.googleReviewUrl}
              slug={slugKey}
              className="fab-float flex items-center gap-1.5 rounded-full py-2.5 pl-3 pr-4 text-white shadow-2xl ring-2 ring-white/90 transition hover:brightness-110 active:scale-95"
              style={{ background: 'linear-gradient(135deg,#f59e0b,#f97316)', animationDelay: '0s' }}
            />
          ) : null}
          {profile.showSocial
            ? socials.map((s, i) => {
                const label = fabLabel(s.platform, s.username)
                return (
                  <TrackClick
                    key={`${s.platform}-${s.url}`}
                    slug={slugKey}
                    event="social_click"
                    fab
                    platform={s.platform}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    title={`${label} on ${s.platform}`}
                    ariaLabel={`${label} on ${s.platform}`}
                    className="fab-float flex items-center gap-1.5 rounded-full py-2.5 pl-3 pr-4 text-white shadow-2xl ring-2 ring-white/90 transition hover:brightness-110 active:scale-95"
                    style={{ backgroundColor: socialColor(s.platform, TEAL), animationDelay: `${(i + 1) * 0.35}s` }}
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/25">
                      <SocialBrandIcon platform={s.platform} className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[13px] font-black tracking-wide">{label}</span>
                  </TrackClick>
                )
              })
            : null}
          {profile.showDownloadApp && profile.downloadAppUrl ? (
            <TrackClick
              slug={slugKey}
              event="install"
              fab
              href={profile.downloadAppUrl}
              target="_blank"
              rel="noreferrer"
              title={profile.downloadAppLabel || 'Download App'}
              ariaLabel={profile.downloadAppLabel || 'Download App'}
              className="fab-float flex items-center gap-1.5 rounded-full py-2.5 pl-3 pr-4 text-white shadow-2xl ring-2 ring-white/90 transition hover:brightness-110 active:scale-95"
              style={{ background: 'linear-gradient(135deg,#4f46e5,#0ea5e9)', animationDelay: `${(socials.length + 1) * 0.35}s` }}
            >
              <Download className="h-4 w-4" />
              <span className="text-[13px] font-black tracking-wide">{profile.downloadAppLabel || 'Download App'}</span>
            </TrackClick>
          ) : null}
          {profile.showBooking && (profile.bookingPhone || phone) ? (
            <TrackClick
              slug={slugKey}
              event="call_click"
              fab
              href={telHref(profile.bookingPhone || phone)}
              title="Call now"
              ariaLabel="Call now"
              className="fab-float flex items-center gap-1.5 rounded-full py-2.5 pl-3 pr-4 text-white shadow-2xl ring-2 ring-white/90 transition hover:brightness-110 active:scale-95"
              style={{ backgroundColor: TEAL, animationDelay: '1.4s' }}
            >
              <Phone className="h-4 w-4" />
              <span className="text-[13px] font-black tracking-wide">Call</span>
            </TrackClick>
          ) : null}
        </div>
      ) : null}
    </main>
  )
}
