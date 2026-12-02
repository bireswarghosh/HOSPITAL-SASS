'use client'

/**
 * `/discharge/[id]/edit` - loads the certificate and hands it to the shared
 * form. The load happens here rather than in the server component because the
 * same form is used by the add screen, and duplicating the fetch in a layout
 * would make the two drift.
 */

import { use, useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { CertificateForm } from '../../_form'
import type { Certificate } from '../../_cert'

type Cert = Certificate

export default function EditDischargePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const disCerId = decodeURIComponent(id)
  const [cert, setCert] = useState<Cert | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const res = await fetch(`/api/discert/${encodeURIComponent(disCerId)}`)
        const j = await res.json().catch(() => ({}))
        if (!live) return
        if (!res.ok || !j.success) {
          setError(j.message ?? 'This discharge certificate could not be opened.')
          return
        }
        setCert(j.data)
      } catch {
        if (live) setError('Network error while loading the certificate.')
      } finally {
        if (live) setLoading(false)
      }
    })()
    return () => {
      live = false
    }
  }, [disCerId])

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
      </div>
    )
  }

  if (error || !cert) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="max-w-sm rounded-3xl bg-rose-50 px-5 py-4 text-center ring-1 ring-rose-200">
          <AlertTriangle className="mx-auto h-5 w-5 text-rose-500" />
          <p className="mt-2 text-xs font-black text-rose-700">{error ?? 'Certificate not found'}</p>
        </div>
      </div>
    )
  }

  return <CertificateForm mode="edit" cert={cert} disCerId={disCerId} />
}
