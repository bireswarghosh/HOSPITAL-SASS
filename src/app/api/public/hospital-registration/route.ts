import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * `POST /api/public/hospital-registration`
 *
 * Public, no session. Records a DEMO LEAD — never a hospital. The lead lands
 * in the super-admin Leads inbox (`/saas-admin/leads`); a tenant is only ever
 * created by an explicit manual onboarding from the console, and demo access
 * is issued per lead from there too.
 *
 * Nothing here touches `hospital`, MRD provisioning, or any tenant table, so
 * registration can never fail on tenant machinery (the old flow created a
 * pending hospital plus MRD seeding inside one transaction and 500'd on slow
 * networks). Anti-spam is deliberately light: honeypot + per-IP throttle plus
 * a duplicate guard stop casual double-submits.
 */

function str(v: unknown, max = 255): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  if (s === '') return null
  return s.slice(0, max)
}

// Tiny in-memory throttle: IP -> last submit timestamp. Resets on restart,
// which is fine — it only stops double-clicks / naive bots, not real abuse.
const lastSubmitByIp = new Map<string, number>()

function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown'
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}

export async function POST(req: Request) {
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid request' }, { status: 400 })
  }

  // Honeypot: real users never fill `website`.
  if (body.website) {
    return NextResponse.json({ success: true, message: 'Demo request received. We will contact you for the demo.', reference: null })
  }

  const ip = clientIp(req)
  const last = lastSubmitByIp.get(ip) ?? 0
  if (Date.now() - last < 60_000) {
    return NextResponse.json(
      { success: false, message: 'Please wait a minute before submitting again.' },
      { status: 429 }
    )
  }

  const hospitalName = str(body.hospital_name, 255)
  const contactName = str(body.contact_name, 255)
  const contactPhone = str(body.contact_phone, 20)
  const contactEmail = str(body.contact_email, 255)
  const hospitalEmail = str(body.hospital_email, 255) ?? contactEmail
  const phone = str(body.phone, 20) ?? contactPhone

  if (!hospitalName) {
    return NextResponse.json({ success: false, message: 'Hospital name is required' }, { status: 400 })
  }
  if (!contactName) {
    return NextResponse.json({ success: false, message: 'Your name is required' }, { status: 400 })
  }
  if (!contactPhone && !contactEmail) {
    return NextResponse.json(
      { success: false, message: 'Give at least a phone number or an email so we can reach you' },
      { status: 400 }
    )
  }
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return NextResponse.json({ success: false, message: 'That email address does not look valid' }, { status: 400 })
  }
  if (hospitalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hospitalEmail)) {
    return NextResponse.json({ success: false, message: 'That hospital email does not look valid' }, { status: 400 })
  }

  // Duplicate guard: same hospital name (case-insensitive) with an open lead.
  const duplicate = await prisma.hospital_lead.findFirst({
    where: {
      hospital_name: { equals: hospitalName, mode: 'insensitive' },
      status: { in: ['new', 'contacted', 'demo_given'] },
    },
    select: { id: true },
  })
  if (duplicate) {
    return NextResponse.json(
      { success: false, message: 'A demo request with this hospital name is already with us. Contact support if this is yours.' },
      { status: 409 }
    )
  }

  const bedsRaw = body.no_of_beds
  const beds = bedsRaw === null || bedsRaw === undefined || String(bedsRaw).trim() === ''
    ? null
    : Number(bedsRaw)

  const businessType = str(body.business_type, 100)
  const speciality = str(body.speciality, 100)
  const noteParts = [
    businessType ? `Business type: ${businessType}` : null,
    speciality ? `Speciality: ${speciality}` : null,
    str(body.notes ?? body.registration_notes, 1000),
  ].filter((p): p is string => Boolean(p))

  const lead = await prisma.hospital_lead.create({
    data: {
      hospital_name: hospitalName,
      business_type: businessType,
      speciality,
      hospital_email: hospitalEmail,
      phone,
      address: str(body.address, 500),
      city: str(body.city, 100),
      state: str(body.state, 100),
      pin_code: str(body.pin_code, 10),
      no_of_beds: Number.isFinite(beds) ? (beds as number) : null,
      contact_name: contactName,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      notes: noteParts.length ? noteParts.join('\n') : null,
      status: 'new',
    },
    select: { id: true },
  })
  lastSubmitByIp.set(ip, Date.now())
  return NextResponse.json(
    {
      success: true,
      message: 'Demo request received. We will contact you with a demo login shortly.',
      reference: `LEAD-${lead.id}`,
    },
    { status: 201 }
  )
}
