'use client'
import React, { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'react-toastify'
import { getSocket, playNotificationChime } from '@/lib/socketService'
import axios from 'axios'

const getCategoryBadgeClass = (category: string) => {
  switch ((category || '').toLowerCase()) {
    case 'ambulance':
      return 'bg-danger'
    case 'nursing':
      return 'bg-success'
    case 'diagnostic':
      return 'bg-primary'
    case 'package':
      return 'bg-warning text-dark'
    case 'patient_signup':
      return 'bg-info text-dark'
    default:
      return 'bg-secondary'
  }
}

const getCategoryIcon = (category: string) => {
  switch ((category || '').toLowerCase()) {
    case 'ambulance':
      return 'fa-solid fa-truck-medical'
    case 'nursing':
      return 'fa-solid fa-user-nurse'
    case 'diagnostic':
      return 'fa-solid fa-microscope'
    case 'package':
      return 'fa-solid fa-box-open'
    case 'patient_signup':
      return 'fa-solid fa-user-plus'
    default:
      return 'fa-solid fa-bell'
  }
}

const GlobalNotificationListener = () => {
  const router = useRouter()
  const lastProcessedIdRef = useRef<number | null>(null)

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        Notification.requestPermission().catch(() => {})
      } catch (e) {
        console.warn('Notification permission err:', e)
      }
    }
  }, [])

  useEffect(() => {
    const socket = getSocket()
    const handler = (notif: any) => {
      if (!notif) return
      if (notif.id && lastProcessedIdRef.current === notif.id) return
      if (notif.id) lastProcessedIdRef.current = notif.id

      playNotificationChime()

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const desktop = new Notification(notif.title || 'Lords Hospital Notification', {
            body: notif.description || 'New activity detected',
            icon: '/assets/images/logo-big.png',
            badge: '/assets/images/favicon.png',
          })
          desktop.onclick = () => {
            window.focus()
            if (notif.redirect_link) router.push(notif.redirect_link)
          }
        } catch (err) {
          console.warn('Desktop notify err:', err)
        }
      }

      const badgeClass = getCategoryBadgeClass(notif.category)
      const iconClass = getCategoryIcon(notif.category)

      toast(
        <div
          style={{ cursor: 'pointer', padding: '4px 0' }}
          onClick={async () => {
            if (notif.id) {
              try {
                await axios.patch(`/api/v1/notifications/${notif.id}/read`)
              } catch {}
            }
            if (notif.redirect_link) router.push(notif.redirect_link)
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className={`badge ${badgeClass}`} style={{ fontSize: '11px', textTransform: 'uppercase', padding: '4px 8px' }}>
                <i className={`${iconClass} me-1`}></i>
                {notif.category || 'Hospital'}
              </span>
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>Real-time Alert</span>
            </div>
          </div>
          <div style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a', marginBottom: '4px' }}>
            {notif.title || 'Hospital Event'}
          </div>
          <div style={{ fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>{notif.description || ''}</div>
        </div>,
        {
          position: 'top-right',
          autoClose: 6000,
          hideProgressBar: false,
          closeOnClick: false,
          pauseOnHover: true,
          draggable: true,
          theme: 'light',
        },
      )
    }

    socket.on('hospital_notification', handler)
    socket.on('new_event', handler)

    // Serverless polling fallback (for Vercel where persistent Socket.IO is unavailable)
    let seeded = false
    const pollNotifications = async () => {
      try {
        const res = await fetch('/api/v1/notifications?unreadOnly=true&limit=5', { cache: 'no-store' })
        if (!res.ok) return
        const json = await res.json()
        const list = Array.isArray(json?.data) ? json.data : []
        if (!seeded) {
          seeded = true
          if (list.length > 0 && lastProcessedIdRef.current === null) {
            lastProcessedIdRef.current = Number(list[0].id) || 0
          }
          return
        }
        const newest = list[0]
        if (newest && newest.id && (lastProcessedIdRef.current === null || Number(newest.id) > lastProcessedIdRef.current)) {
          handler(newest)
        }
      } catch {
        // Ignore transient network errors during background polling
      }
    }
    void pollNotifications()
    const pollTimer = setInterval(() => {
      void pollNotifications()
    }, 8000)

    return () => {
      clearInterval(pollTimer)
      socket.off('hospital_notification', handler)
      socket.off('new_event', handler)
    }
  }, [router])

  return null
}

export default GlobalNotificationListener
