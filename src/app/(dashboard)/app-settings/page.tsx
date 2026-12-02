'use client'

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { Cloud, CreditCard, Image, ScrollText, Settings2, Share2, Sparkles, Video } from 'lucide-react'
import RazorpaySettings from '@/components/app-settings/razorpay-settings'
import SocialMediaSettings from '@/components/app-settings/social-media-settings'
import CloudinarySettings from '@/components/app-settings/cloudinary-settings'
import VideoSettings from '@/components/app-settings/video-settings'

// Quill (used by the terms editor) touches `document` during module
// evaluation, so the editor must never run during SSR.
const AppTermsSettingsPage = dynamic(() => import('../app-terms-settings/page'), { ssr: false })
const AppBannerSettingsPage = dynamic(() => import('../app-banner-settings/page'), { ssr: false })

type Tab = 'razorpay' | 'terms' | 'banner' | 'cloudinary' | 'social' | 'video'

const TABS: Array<{ key: Tab; label: string; hint: string; icon: React.ElementType; activeClass: string }> = [
  { key: 'razorpay', label: 'Razorpay', hint: 'Payment gateway keys', icon: CreditCard, activeClass: 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-md' },
  { key: 'terms', label: 'Terms', hint: 'Terms, privacy & about content', icon: ScrollText, activeClass: 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-md' },
  { key: 'banner', label: 'Banners', hint: 'Home screen banners & sliders', icon: Image, activeClass: 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md' },
  { key: 'cloudinary', label: 'Cloudinary', hint: 'CDN & media credentials', icon: Cloud, activeClass: 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-md' },
  { key: 'social', label: 'Social', hint: 'Social links for the app', icon: Share2, activeClass: 'bg-gradient-to-r from-cyan-500 to-teal-500 text-white shadow-md' },
  { key: 'video', label: 'Video Consultations', hint: 'Meet, Jitsi, Agora and ZegoCloud', icon: Video, activeClass: 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow-md' },
]

export default function AppSettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('razorpay')
  // Platform-controlled features. Video consultations only appear when the
  // platform has at least one provider enabled; a hospital can then override
  // credentials but cannot resurrect a provider the platform switched off.
  const [videoAvailable, setVideoAvailable] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/video-providers', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => {
        if (!active) return
        const count = Array.isArray(json?.data?.providers) ? json.data.providers.length : 0
        setVideoAvailable(json?.success ? count > 0 : false)
      })
      .catch(() => {
        if (active) setVideoAvailable(false)
      })
    return () => {
      active = false
    }
  }, [])

  const tabs = useMemo(
    () => TABS.filter((t) => t.key !== 'video' || videoAvailable === true),
    [videoAvailable]
  )
  const active = tabs.find((t) => t.key === activeTab) ?? tabs[0]

  return (
    <div className="flex h-[calc(100vh-32px)] flex-col gap-2.5 lg:h-[calc(100vh-112px)]" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-[#070a16] px-4 py-3 text-white shadow-lg shadow-indigo-950/30">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[6%] top-[-110%] h-[12rem] w-[12rem] bg-indigo-600/35" />
          <div className="orb bottom-[-120%] left-[38%] h-[11rem] w-[11rem] bg-violet-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent" />
        </div>

        <div className="relative flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-400 text-white shadow-md shadow-indigo-500/40">
            <Settings2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-black tracking-tight">
              App{' '}
              <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-purple-300 bg-clip-text text-transparent">
                Settings
              </span>
            </h1>
            <p className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold text-indigo-100/70">
              <Sparkles className="h-3 w-3 shrink-0" />
              {active?.label} — {active?.hint}
            </p>
          </div>
        </div>

        {/* Compact, scrollable tab strip */}
        <div className="relative mt-3 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => {
            const Icon = t.icon
            const isActive = activeTab === t.key
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                title={t.hint}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition-all duration-150 ${
                  isActive ? t.activeClass : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto pr-0.5">
        {activeTab === 'razorpay' && <RazorpaySettings />}
        {activeTab === 'terms' && <AppTermsSettingsPage />}
        {activeTab === 'banner' && <AppBannerSettingsPage />}
        {activeTab === 'cloudinary' && <CloudinarySettings />}
        {activeTab === 'social' && <SocialMediaSettings />}
        {activeTab === 'video' && videoAvailable === true && <VideoSettings />}
      </div>
    </div>
  )
}
