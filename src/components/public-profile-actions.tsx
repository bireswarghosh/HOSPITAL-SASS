'use client'

import { useState } from 'react'
import { UserPlus, Check, Share2 } from 'lucide-react'

type NavWithShare = Navigator & {
  canShare?: (data: { files?: File[] }) => boolean
  share?: (data: { title?: string; text?: string; url?: string; files?: File[] }) => Promise<void>
}

/** Fire-and-forget analytics beacon for a profile-card tap. Never blocks navigation. */
export function trackProfileTap(slug: string, event: string, platform?: string | null) {
  try {
    const body = JSON.stringify({ slug, event, platform: platform ?? null })
    if (typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
      navigator.sendBeacon('/api/public/review-social/track', body)
    } else {
      void fetch('/api/public/review-social/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {})
    }
  } catch {
    /* analytics must never break the tap */
  }
}

/** Anchor that logs a profile-analytics event, then follows the link normally. */
export function TrackClick({
  slug,
  event,
  platform,
  href,
  target,
  rel,
  title,
  ariaLabel,
  className,
  style,
  /** Also log the floating-button marker (`fab_click`) for this tap. */
  fab,
  children,
}: {
  slug: string
  event: string
  platform?: string
  href: string
  target?: string
  rel?: string
  title?: string
  ariaLabel?: string
  className?: string
  style?: React.CSSProperties
  fab?: boolean
  children: React.ReactNode
}) {
  return (
    <a
      href={href}
      target={target}
      rel={rel}
      title={title}
      aria-label={ariaLabel}
      className={className}
      style={style}
      onClick={() => {
        trackProfileTap(slug, event, platform)
        if (fab) trackProfileTap(slug, 'fab_click', platform)
      }}
    >
      {children}
    </a>
  )
}

function buildVcf(name: string, phone: string, email: string, address: string, website: string): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${name}`,
    'N:;;;;',
    phone ? `TEL;TYPE=WORK,VOICE:${phone}` : '',
    email ? `EMAIL;TYPE=WORK:${email}` : '',
    address ? `ADR;TYPE=WORK:;;${address};;;;` : '',
    website ? `URL:${website}` : '',
    'END:VCARD',
  ].filter(Boolean)
  return lines.join('\r\n')
}

/**
 * Save Contact — on mobile opens the native share sheet with the contact
 * card (.vcf), so the phone offers "Save to Contacts" directly in the
 * contacts/phone app. On desktop (no file sharing) it downloads the .vcf.
 */
export function SaveContactButton({
  name,
  phone,
  email,
  address,
  website,
  slug,
  color = '#0F766E',
}: {
  name: string
  phone: string
  email: string
  address: string
  website: string
  slug?: string
  color?: string
}) {
  const [done, setDone] = useState(false)

  const save = async () => {
    const filename = `${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 60) || 'hospital'}.vcf`
    const blob = new Blob([buildVcf(name, phone, email, address, website)], {
      type: 'text/vcard;charset=utf-8',
    })

    // Mobile path: hand the .vcf to the OS share sheet (contacts app can
    // import it straight into the phone book).
    try {
      const nav = window.navigator as NavWithShare
      if (typeof File !== 'undefined') {
        const file = new File([blob], filename, { type: 'text/vcard' })
        if (nav.canShare?.({ files: [file] })) {
          await nav.share({ files: [file], title: name, text: `Contact card — ${name}` })
          if (slug) trackProfileTap(slug, 'save_contact')
          setDone(true)
          setTimeout(() => setDone(false), 1600)
          return
        }
      }
    } catch {
      // Share dismissed or failed — fall through to the download below only
      // when sharing was never attempted (handled by return above). A
      // dismissed sheet must not trigger a surprise download.
      return
    }

    // Desktop fallback: download the contact card file.
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    if (slug) trackProfileTap(slug, 'save_contact')
    setDone(true)
    setTimeout(() => setDone(false), 1600)
  }

  return (
    <button
      onClick={save}
      className="flex w-full items-center justify-center rounded-lg border-2 px-4 py-2 text-sm font-medium transition-all hover:shadow-sm"
      style={{ borderColor: color, color, fontFamily: 'Lato, sans-serif' }}
    >
      {done ? <Check className="mr-2 h-4 w-4" /> : <UserPlus className="mr-2 h-4 w-4" />}
      {done ? 'Saved' : 'Save Contact'}
    </button>
  )
}

/**
 * Share Profile — on mobile opens the native share sheet (WhatsApp, SMS,
 * Bluetooth, nearby share…); on desktop copies the link to the clipboard.
 */
export function CopyLinkButton({
  url,
  name,
  slug,
  color = '#0F766E',
}: {
  url: string
  name?: string
  slug?: string
  color?: string
}) {
  const [done, setDone] = useState(false)
  const [label, setLabel] = useState('Share Profile')

  const share = async () => {
    // Mobile path: native share sheet with all installed targets.
    try {
      const nav = window.navigator as NavWithShare
      if (nav.share) {
        await nav.share({
          title: name || 'Hospital profile',
          text: name ? `Follow ${name} — reviews & social links` : 'Hospital profile — reviews & social links',
          url,
        })
        if (slug) trackProfileTap(slug, 'share')
        return
      }
    } catch {
      // Dismissed — do nothing rather than surprising with a copy.
      return
    }
    // Desktop fallback: copy the link.
    try {
      await window.navigator.clipboard.writeText(url)
      if (slug) trackProfileTap(slug, 'share')
      setDone(true)
      setLabel('Link copied')
      setTimeout(() => {
        setDone(false)
        setLabel('Share Profile')
      }, 1600)
    } catch { /* clipboard unavailable */ }
  }

  return (
    <button
      onClick={share}
      className="flex w-full items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-white transition-all hover:shadow-md"
      style={{ backgroundColor: color, fontFamily: 'Lato, sans-serif' }}
    >
      {done ? <Check className="mr-2 h-4 w-4" /> : <Share2 className="mr-2 h-4 w-4" />}
      {label}
    </button>
  )
}
