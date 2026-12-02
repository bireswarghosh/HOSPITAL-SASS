import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * GET /api/v1/campaigns/recipient-contacts — Get recipient contacts from multiple sources
 * Query params: source, camping_id, startDate, endDate, search, limit
 * source: 'camping_leads' | 'opd_visits' | 'indoor_admissions' | 'case_entries' | 'all' | 'test_numbers' | comma-separated list
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const { searchParams } = new URL(req.url)
    const source = searchParams.get('source') || 'all'
    const campingId = searchParams.get('camping_id')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const search = searchParams.get('search') || ''
    const limit = searchParams.get('limit') === 'all' ? null : parseInt(searchParams.get('limit') || '1000')

    const sources = source.split(',').map(s => s.trim())
    const isTestOnly = sources.includes('test_numbers')

    let allContacts: any[] = []

    // Test numbers - return a few test contacts
    if (isTestOnly) {
      const testContacts = await (prisma as any).whatsapp_contacts.findMany({
        where: {
          hospital_id: tenant.hospitalId,
          phone_number: { in: ['919876543210', '919876543211', '919876543212'] },
        },
        take: 10,
      })
      allContacts = testContacts.map((c: any) => ({
        id: c.id,
        name: c.name,
        phone: c.phone_number,
        email: c.email,
        source_type: 'Test Number',
        category: 'Test',
        record_date: c.created_at ? new Date(c.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      }))
      return NextResponse.json({ success: true, data: allContacts, total: allContacts.length })
    }

    // Fetch from each source
    const sourcePromises: Promise<any[]>[] = []

    if (sources.includes('camping_leads') || sources.includes('all')) {
      sourcePromises.push(
        (async () => {
          const where: any = { hospital_id: tenant.hospitalId }
          if (campingId) where.camping_id = Number(campingId)
          if (startDate) where.created_at = { ...where.created_at, gte: new Date(startDate) }
          if (endDate) where.created_at = { ...where.created_at, lte: new Date(endDate) }
          if (search) {
            where.OR = [
              { name: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
            ]
          }

          const leads = await (prisma as any).camping_leads.findMany({
            where,
            orderBy: { created_at: 'desc' },
            take: limit || 500,
          })
          return leads.map((l: any) => ({
            id: `camp_${l.id}`,
            name: l.name,
            phone: l.phone,
            email: l.email,
            source_type: 'Camping Lead',
            category: 'Camping',
            record_date: l.created_at ? new Date(l.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
            camping_id: l.camping_id,
          }))
        })()
      )
    }

    if (sources.includes('opd_visits') || sources.includes('all')) {
      sourcePromises.push(
        (async () => {
          const where: any = { hospital_id: tenant.hospitalId }
          if (startDate) where.pvisit_date = { ...where.pvisit_date, gte: new Date(startDate) }
          if (endDate) where.pvisit_date = { ...where.pvisit_date, lte: new Date(endDate) }
          if (search) {
            where.OR = [
              { patient_name: { contains: search, mode: 'insensitive' as const } },
              { phone_no: { contains: search, mode: 'insensitive' as const } },
            ]
          }

          const visits = await (prisma as any).patientvisit.findMany({
            where,
            orderBy: { pvisit_date: 'desc' },
            take: limit || 500,
          })
          return visits.map((v: any) => ({
            id: `opd_${v.pvisit_id}`,
            name: v.patient_name,
            phone: v.phone_no,
            email: null,
            source_type: 'OPD Visit',
            category: 'OPD',
            record_date: v.pvisit_date ? new Date(v.pvisit_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          }))
        })()
      )
    }

    if (sources.includes('indoor_admissions') || sources.includes('all')) {
      sourcePromises.push(
        (async () => {
          const where: any = { hospital_id: tenant.hospitalId }
          if (startDate) where.admission_date = { ...where.admission_date, gte: new Date(startDate) }
          if (endDate) where.admission_date = { ...where.admission_date, lte: new Date(endDate) }
          if (search) {
            where.OR = [
              { patient_name: { contains: search, mode: 'insensitive' as const } },
              { phone_no: { contains: search, mode: 'insensitive' as const } },
            ]
          }

          const admissions = await (prisma as any).patient_registration.findMany({
            where,
            orderBy: { admission_date: 'desc' },
            take: limit || 500,
          })
          return admissions.map((a: any) => ({
            id: `ipd_${a.id}`,
            name: a.patient_name,
            phone: a.phone_no,
            email: null,
            source_type: 'Indoor Admission',
            category: 'IPD',
            record_date: a.admission_date ? new Date(a.admission_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          }))
        })()
      )
    }

    if (sources.includes('case_entries') || sources.includes('all')) {
      sourcePromises.push(
        (async () => {
          const where: any = { hospital_id: tenant.hospitalId }
          if (startDate) where.case_date = { ...where.case_date, gte: new Date(startDate) }
          if (endDate) where.case_date = { ...where.case_date, lte: new Date(endDate) }
          if (search) {
            where.OR = [
              { patient_name: { contains: search, mode: 'insensitive' as const } },
              { mobile_no: { contains: search, mode: 'insensitive' as const } },
            ]
          }

          const cases = await (prisma as any).case01.findMany({
            where,
            orderBy: { case_date: 'desc' },
            take: limit || 500,
          })
          return cases.map((c: any) => ({
            id: `case_${c.case_id}`,
            name: c.patient_name,
            phone: c.mobile_no,
            email: null,
            source_type: 'Case Entry',
            category: 'Diagnostic',
            record_date: c.case_date ? new Date(c.case_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          }))
        })()
      )
    }

    const results = await Promise.all(sourcePromises)
    allContacts = results.flat()

    // Deduplicate by phone number (keep first occurrence)
    const seen = new Set<string>()
    allContacts = allContacts.filter(c => {
      if (!c.phone) return false
      const normalized = c.phone.replace(/\D/g, '')
      if (seen.has(normalized)) return false
      seen.add(normalized)
      return true
    })

    return NextResponse.json({ success: true, data: allContacts, total: allContacts.length })
  } catch (e) {
    console.error('[recipient-contacts] error:', e)
    return NextResponse.json({ success: false, message: 'Failed to fetch contacts' }, { status: 500 })
  }
}