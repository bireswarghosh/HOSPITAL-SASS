'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, X } from 'lucide-react'
import { trackProfileTap } from '@/components/public-profile-actions'

type NavWithPwa = Navigator & {
  standalone?: boolean
}

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

/** Registers /sw.js (scoped to /v/) so the profile card is installable. Renders nothing. */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/v/' }).catch(() => {
      /* offline / unsupported — the card works without it */
    })
  }, [])
  return null
}

/**
 * "Install App" button for the public card.
 *
 * - Android/desktop Chrome: uses the real `beforeinstallprompt` flow and the
 *   browser shows its own install dialog.
 * - iPhone/iPad (no install prompt API): opens a 3-step
 *   Share → Add to Home Screen guide.
 * Hidden when the app is already installed / running standalone.
 *
 * Render strategy: SSR and the first client pass both render `null`
 * (`mounted` gate), so there is never a hydration mismatch between the
 * server HTML and the client-only install state.
 */
export function PwaInstallButton({ name, slug, color = '#0F766E' }: { name: string; slug?: string; color?: string }) {
  const [mounted, setMounted] = useState(false)
  const [promptReady, setPromptReady] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [help, setHelp] = useState(false)
  const deferred = useRef<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true)
    const onBip = (e: Event) => {
      e.preventDefault()
      deferred.current = e as BeforeInstallPromptEvent
      setPromptReady(true)
    }
    const onInstalled = () => setInstalled(true)
    window.addEventListener('beforeinstallprompt', onBip)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const isIos =
    typeof window !== 'undefined' && /iphone|ipad|ipod/i.test(window.navigator.userAgent || '')
  const isStandalone =
    typeof window !== 'undefined' &&
    ((typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as NavWithPwa).standalone === true)

  if (!mounted || installed || isStandalone) return null
  const mode: 'none' | 'prompt' | 'ios' = promptReady ? 'prompt' : isIos ? 'ios' : 'none'
  if (mode === 'none') return null

  const install = async () => {
    const d = deferred.current
    if (!d) return
    if (slug) trackProfileTap(slug, 'install')
    try {
      await d.prompt()
      await d.userChoice
    } catch {
      /* dismissed */
    }
    deferred.current = null
    setPromptReady(false)
  }

  const openIosHelp = () => {
    if (slug) trackProfileTap(slug, 'install')
    setHelp((h) => !h)
  }

  return (
    <div>
      <button
        onClick={() => (mode === 'prompt' ? void install() : openIosHelp())}
        className="flex w-full items-center justify-center rounded-lg px-4 py-2 text-sm font-medium text-white transition-all hover:shadow-md"
        style={{ backgroundColor: color, fontFamily: 'Lato, sans-serif' }}
      >
        <Download className="mr-2 h-4 w-4" />
        Install App
      </button>
      {help && mode === 'ios' ? (
        <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-black uppercase tracking-wider text-slate-500">Install “{name}”</p>
            <button onClick={() => setHelp(false)} aria-label="Close install help" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          </div>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[13px] leading-relaxed text-slate-600">
            <li>
              Tap the <b>Share</b> button in Safari’s toolbar
            </li>
            <li>
              Scroll down and tap <b>Add to Home Screen</b>
            </li>
            <li>
              Tap <b>Add</b> — the app icon appears next to your other apps
            </li>
          </ol>
        </div>
      ) : null}
    </div>
  )
}
