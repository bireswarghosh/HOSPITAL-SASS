'use client'

/**
 * One certificate, loaded client-side, shared by the summary, advice, MRD and
 * print screens.
 *
 * All four screens need the same six things - the header, the patient, the
 * four text blocks, the medicine lines and the four EMR lists - and the detail
 * endpoint already returns them together under a single tenant check, so
 * loading it once per screen is both cheaper and impossible to desynchronise.
 */

import { useEffect, useState } from 'react'

export type MedLine = {
  SlNo?: number | null
  Medicine?: string | null
  dose?: string | null
  unit?: string | null
  days?: string | null
  Type?: string | null
}

export type EmrBlock = {
  diagnosis: string[]
  complaints: string[]
  pastHistory: string[]
  investigations: string[]
}

export type RelatedEmrCert = {
  disCerId: string
  disCerNo?: string | null
  disCerDate?: string | null
  emr: EmrBlock
}

export type RelatedLabCase = {
  caseId: string
  caseNo?: string | null
  caseDate?: string | null
  tests: string[]
}

export type RelatedRecords = {
  otherCertificates: RelatedEmrCert[]
  labCases: RelatedLabCase[]
}

export type Certificate = {
  DisCerId: string
  DisCerNo?: string | null
  DisCerDate?: string | null
  DisCerTime?: string | null
  AdmitionId?: string | null
  DischargeTemplateId?: number | null
  DiscType?: number | null
  UserId?: number | null
  Remarks?: string | null
  Follow?: string | null
  OtDate?: string | null
  significantFindings?: string | null
  investigationResults?: string | null
  conditionAtDischarge?: string | null
  followUp?: string | null
  PatientName?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  PhoneNo?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  AdmitionDate?: string | null
  AdmitionTime?: string | null
  BedId?: string | null
  Bed?: string | null
  DepartmentName?: string | null
  primaryDoctor?: string
  referringDoctor?: string
  registrationId?: string
  medicines?: MedLine[]
  emr?: EmrBlock
  /** Anything else on file for the same admission (Section 9.1 fallback). */
  related?: RelatedRecords
}

type Loaded = { token: string; cert: Certificate | null; error: string | null }

export function useCertificate(disCerId: string) {
  const [loaded, setLoaded] = useState<Loaded>({ token: '', cert: null, error: null })
  const [nonce, setNonce] = useState(0)
  // Loading is derived from which request the state belongs to rather than
  // stored, so changing the id cannot show the previous patient's data.
  const token = `${disCerId}#${nonce}`
  const settled = loaded.token === token

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const res = await fetch(`/api/discert/${encodeURIComponent(disCerId)}`)
        const j = await res.json().catch(() => ({}))
        if (!live) return
        if (!res.ok || !j.success) {
          setLoaded({ token, cert: null, error: j.message ?? 'This discharge certificate could not be opened.' })
          return
        }
        setLoaded({ token, cert: j.data, error: null })
      } catch {
        if (live) setLoaded({ token, cert: null, error: 'Network error while loading the certificate.' })
      }
    })()
    return () => {
      live = false
    }
  }, [disCerId, token])

  return {
    cert: settled ? loaded.cert : null,
    error: settled ? loaded.error : null,
    loading: !settled,
    reload: () => setNonce((n) => n + 1),
  }
}

/** "3 days ago" style, for the meta strip. Falls back to the raw value. */
export function relativeDay(value: unknown, today: string): string | null {
  if (!value) return null
  const s = String(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const diff = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${s}T00:00:00Z`)) / 86400000
  )
  if (diff === 0) return 'today'
  if (diff === 1) return 'yesterday'
  if (diff > 0 && diff < 31) return `${diff} days ago`
  if (diff < 0 && diff > -31) return `in ${Math.abs(diff)} days`
  return null
}
