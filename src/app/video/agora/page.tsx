'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff, PhoneOff, Video as VideoIcon, VideoOff } from 'lucide-react'

/**
 * Doctor/panel join page for Agora consultations.
 *
 * The patient joins the same channel from the Flutter app. The page receives
 * a short-lived RTC token generated server-side; the App Certificate never
 * reaches the browser.
 */
export default function AgoraCallPage() {
  const remoteRef = useRef<HTMLDivElement | null>(null)
  const localRef = useRef<HTMLDivElement | null>(null)
  const clientRef = useRef<unknown>(null)
  const micTrackRef = useRef<{ setEnabled: (v: boolean) => Promise<void>; close: () => void } | null>(null)
  const camTrackRef = useRef<{ setEnabled: (v: boolean) => Promise<void>; close: () => void } | null>(null)

  const [status, setStatus] = useState('Connecting to the consultation…')
  const [error, setError] = useState<string | null>(null)
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [joined, setJoined] = useState(false)

  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | null = null

    async function start() {
      try {
        const params = new URLSearchParams(window.location.search)
        const appId = params.get('appId') ?? ''
        const channel = params.get('channel') ?? ''
        const token = params.get('token') ?? ''
        const uid = Number(params.get('uid') ?? '0')
        if (!appId || !channel || !token || !Number.isFinite(uid)) {
          throw new Error('This consultation link is incomplete or has expired.')
        }

        const AgoraRTC = (await import('agora-rtc-sdk-ng')).default
        const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' })
        clientRef.current = client

        client.on('user-published', async (user: any, mediaType: 'audio' | 'video') => {
          await client.subscribe(user, mediaType)
          if (mediaType === 'video' && remoteRef.current) {
            remoteRef.current.innerHTML = ''
            user.videoTrack?.play(remoteRef.current)
          }
          if (mediaType === 'audio') user.audioTrack?.play()
        })

        client.on('user-unpublished', () => {
          if (!disposed) setStatus('The other participant left the call.')
        })

        await client.join(appId, channel, token, uid)

        let published: any[] = []
        try {
          const [micTrack, camTrack] = await AgoraRTC.createMicrophoneAndCameraTracks()
          micTrackRef.current = micTrack
          camTrackRef.current = camTrack
          if (localRef.current) {
            localRef.current.innerHTML = ''
            camTrack.play(localRef.current)
          }
          published = [micTrack, camTrack]
        } catch {
          // Laptop/VM without a camera or microphone: stay in the room in
          // listen-only mode instead of failing the whole consultation.
          try {
            const micTrack = await AgoraRTC.createMicrophoneAudioTrack()
            micTrackRef.current = micTrack
            published = [micTrack]
            setError('Camera not found — joined with microphone only.')
          } catch {
            setError('No camera or microphone was found on this device. You are in the room in listen-only mode.')
          }
        }
        if (published.length) await client.publish(published)
        if (disposed) return
        setJoined(true)
        setStatus(
          published.length
            ? 'Connected. Waiting for the patient…'
            : 'Connected in listen-only mode. Waiting for the patient…'
        )
        cleanup = () => {
          micTrackRef.current?.close()
          camTrackRef.current?.close()
          client.removeAllListeners()
          client.leave().catch(() => undefined)
        }
      } catch (e) {
        if (!disposed) setError(e instanceof Error ? e.message : 'Could not join the video call')
      }
    }

    void start()
    return () => {
      disposed = true
      cleanup?.()
      if (!cleanup) {
        const client = clientRef.current as { leave?: () => Promise<void> } | null
        void client?.leave?.().catch(() => undefined)
      }
    }
  }, [])

  async function toggleMic() {
    const track = micTrackRef.current
    if (!track) return
    await track.setEnabled(!micOn)
    setMicOn((v) => !v)
  }

  async function toggleCam() {
    const track = camTrackRef.current
    if (!track) return
    await track.setEnabled(!camOn)
    setCamOn((v) => !v)
  }

  async function leave() {
    const client = clientRef.current as { leave?: () => Promise<void> } | null
    micTrackRef.current?.close()
    camTrackRef.current?.close()
    await client?.leave?.().catch(() => undefined)
    window.close()
    setStatus('You left the consultation.')
  }

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-950 text-white">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-violet-300">Medigo · Video Consultation</p>
          <h1 className="text-sm font-black">Doctor consultation room</h1>
        </div>
        <span className={`rounded-full px-3 py-1 text-[10px] font-black ${joined ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
          {joined ? 'LIVE' : 'CONNECTING'}
        </span>
      </div>

      <div className="relative flex-1 overflow-hidden bg-black">
        <div ref={remoteRef} className="absolute inset-0 flex items-center justify-center bg-slate-900">
          {!joined ? (
            <div className="px-6 text-center">
              <VideoIcon className="mx-auto h-10 w-10 text-violet-300" />
              <p className="mt-3 text-sm font-bold text-slate-200">{error ?? status}</p>
            </div>
          ) : null}
        </div>
        <div ref={localRef} className="absolute bottom-4 right-4 h-40 w-28 overflow-hidden rounded-2xl border-2 border-white/20 bg-slate-800 shadow-2xl sm:h-52 sm:w-36" />
      </div>

      <div className="flex items-center justify-center gap-3 border-t border-white/10 px-4 py-4">
        <button type="button" onClick={() => void toggleMic()} className={`flex h-12 w-12 items-center justify-center rounded-full ${micOn ? 'bg-white/15 hover:bg-white/25' : 'bg-rose-600'}`} aria-label="Toggle microphone">
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>
        <button type="button" onClick={() => void toggleCam()} className={`flex h-12 w-12 items-center justify-center rounded-full ${camOn ? 'bg-white/15 hover:bg-white/25' : 'bg-rose-600'}`} aria-label="Toggle camera">
          {camOn ? <VideoIcon className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>
        <button type="button" onClick={() => void leave()} className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-5 text-[12px] font-black hover:bg-rose-700" aria-label="Leave call">
          <PhoneOff className="h-5 w-5" /> Leave
        </button>
      </div>

      {error ? (
        <div className="border-t border-rose-500/30 bg-rose-950/60 px-4 py-2 text-center text-[11px] font-bold text-rose-200">
          {error}
        </div>
      ) : null}
    </main>
  )
}
