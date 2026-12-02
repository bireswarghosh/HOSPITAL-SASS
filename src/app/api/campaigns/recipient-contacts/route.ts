import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { normalisePhone } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

/**
 * GET /api/campaigns/recipient-contacts
 *
 * The patient audience picker. Pulls from the live clinical tables the
 * broadcast feature is allowed to read:
 *   - camping_leads       camp leads
 *   - opd_visits          PatientVisit entries + patientregistration rows
 *   - indoor_admissions   admition (IPD)
 *   - case_entries        case01 (lab cases)
 *   - test_numbers        fixed test handsets, always available
 *
 * Rows are deduplicated by normalised phone. `hospital_id` scopes every source,
 * so one tenant's audience never contains another's patients.
 *
 * `limit` mirrors the legacy Express route: it is a **per-source row cap**, not
 * a result cap. The default is 25 000; `all`, `-1` and `unlimited` raise it to
 * 50 000, and anything else is clamped to [100, 50000]. The audience picker
 * sends `limit=all`, so a full "All Sources" sweep matches the legacy screen.
 *
 * The big clinical tables are read with parameterised SQL rather than Prisma's
 * typed client: `case01` alone holds 200 k rows and Prisma's per-row mapping
 * pushed this endpoint past 15 s. The SQL takes the newest `maxLimit` rows per
 * source, then keeps one row per phone (newest wins) — the same set the client
 * used to build by walking the rows in date order. The sources are read
 * concurrently because they are independent.
 */
const DEFAULT_LIMIT = 25000
const UNLIMITED_LIMIT = 50000
const MIN_LIMIT = 100
const MAX_LIMIT = 50000

/** De-duplication priority — earlier sources win a phone collision. */
const SOURCE_ORDER = ['camping_leads', 'opd_visits', 'indoor_admissions', 'case_entries'] as const

type RawPhoneRow = {
  phone: string
  raw: string | null
  name: string | null
  id: string
  d: Date | null
}

type AudienceRow = {
  id: string
  name: string
  phone: string
  rawPhone: string
  category: string
  source_type: string
  record_date: string
  camping_id?: number
  camping_name?: string
}

export async function GET(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const source = (searchParams.get('source') ?? 'all').trim().toLowerCase()
  const campingId = searchParams.get('camping_id')?.trim()
  const startDate = searchParams.get('startDate')?.trim()
  const endDate = searchParams.get('endDate')?.trim()
  const search = searchParams.get('search')?.trim()

  const limitParam = (searchParams.get('limit') ?? '').trim().toLowerCase()
  let requestedLimit = DEFAULT_LIMIT
  if (limitParam === 'all' || limitParam === '-1' || limitParam === 'unlimited') {
    requestedLimit = UNLIMITED_LIMIT
  } else if (limitParam) {
    requestedLimit = Number.parseInt(limitParam, 10) || DEFAULT_LIMIT
  }
  const maxLimit = Math.min(Math.max(requestedLimit, MIN_LIMIT), MAX_LIMIT)

  const sources =
    source === 'all'
      ? [...SOURCE_ORDER]
      : source.split(',').map((s) => s.trim()).filter(Boolean)

  const results: AudienceRow[] = []

  if (sources.includes('test_numbers')) {
    const today = new Date().toLocaleDateString('en-IN')
    results.push(
      { id: 'test_1', name: 'Test Contact 1', phone: '917718352050', rawPhone: '917718352050', category: 'Test Number', source_type: 'Test Numbers', record_date: today },
      { id: 'test_2', name: 'Test Contact 2', phone: '917003378414', rawPhone: '917003378414', category: 'Test Number', source_type: 'Test Numbers', record_date: today }
    )
  }

  const dateRange = (): { gte?: Date; lte?: Date } => {
    const range: { gte?: Date; lte?: Date } = {}
    if (startDate) range.gte = new Date(startDate)
    if (endDate) {
      const end = new Date(endDate)
      end.setHours(23, 59, 59, 999)
      range.lte = end
    }
    return range
  }

  /** Legacy drops blank and placeholder phones before normalising. */
  const hasPhone: { notIn: string[] } = { notIn: ['', '-'] }

  // --- shared SQL fragments ----------------------------------------------
  const start = startDate ? new Date(startDate) : null
  const end = endDate
    ? (() => {
        const d = new Date(endDate)
        d.setHours(23, 59, 59, 999)
        return d
      })()
    : null

  /** Inclusive date window on a hard-coded column. */
  const period = (column: string) => {
    const parts: Prisma.Sql[] = []
    if (start) parts.push(Prisma.sql`AND ${Prisma.raw(column)} >= ${start}`)
    if (end) parts.push(Prisma.sql`AND ${Prisma.raw(column)} <= ${end}`)
    return parts.length > 0 ? Prisma.sql`${Prisma.join(parts, ' ')}` : Prisma.empty
  }

  /** `ILIKE` across several hard-coded columns. */
  const searchOn = (columns: string[]) =>
    search
      ? Prisma.sql`AND (${Prisma.join(
          columns.map((column) => Prisma.sql`${Prisma.raw(column)} ILIKE ${`%${search}%`}`),
          ' OR '
        )})`
      : Prisma.empty

  /** Legacy phone normaliser expressed in SQL: `91` prefix added to 10 digits. */
  const normPhone = (column: string) => Prisma.sql`(
    CASE WHEN LENGTH(REGEXP_REPLACE(${Prisma.raw(column)}, '[+\\s-]', '', 'g')) = 10
         THEN '91' || REGEXP_REPLACE(${Prisma.raw(column)}, '[+\\s-]', '', 'g')
         ELSE REGEXP_REPLACE(${Prisma.raw(column)}, '[+\\s-]', '', 'g') END
  )`

  /**
   * Newest `maxLimit` rows, then one row per phone (newest wins) — the exact set
   * the previous row-walking de-duplication produced, de-duplicated in the DB so
   * we do not ship ~200 k rows across the wire.
   */
  const fetchPhones = (opts: {
    table: string
    idColumn: string
    nameColumn: string
    phoneColumn: string
    dateColumn: string
    extra?: Prisma.Sql
  }) => {
    const { table, idColumn, nameColumn, phoneColumn, dateColumn } = opts
    return prisma.$queryRaw<RawPhoneRow[]>(Prisma.sql`
      SELECT DISTINCT ON (phone) phone, raw, name, id, d
      FROM (
        SELECT
          ${normPhone(`"${phoneColumn}"`)} AS phone,
          "${Prisma.raw(phoneColumn)}" AS raw,
          "${Prisma.raw(nameColumn)}" AS name,
          "${Prisma.raw(idColumn)}"::text AS id,
          "${Prisma.raw(dateColumn)}" AS d
        FROM "${Prisma.raw(table)}"
        WHERE hospital_id = ${tenant.hospitalId}
          AND "${Prisma.raw(phoneColumn)}" IS NOT NULL
          AND "${Prisma.raw(phoneColumn)}" <> ''
          AND "${Prisma.raw(phoneColumn)}" <> '-'
          ${period(`"${dateColumn}"`)}
          ${opts.extra ?? Prisma.empty}
        ORDER BY "${Prisma.raw(dateColumn)}" DESC NULLS LAST
        LIMIT ${maxLimit}
      ) s
      WHERE LENGTH(phone) >= 10
      ORDER BY phone, d DESC
    `)
  }

  const buckets: Partial<Record<(typeof SOURCE_ORDER)[number], AudienceRow[]>> = {}
  const tasks: Array<Promise<void>> = []

  // --- Camping Leads ------------------------------------------------------
  if (sources.includes('camping_leads')) {
    tasks.push(
      (async () => {
        const conditions: Prisma.camping_leadsWhereInput[] = [
          { hospital_id: tenant.hospitalId, phone: hasPhone },
        ]
        if (campingId) conditions.push({ camping_id: Number(campingId) })
        if (startDate || endDate) conditions.push({ created_at: dateRange() })
        if (search) {
          conditions.push({
            OR: [
              { lead_name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          })
        }

        const leads = await prisma.camping_leads.findMany({
          where: { AND: conditions },
          orderBy: { created_at: { sort: 'desc', nulls: 'last' } },
          take: maxLimit,
          select: {
            lead_id: true,
            lead_name: true,
            phone: true,
            camping_id: true,
            created_at: true,
            camping: { select: { camping_name: true } },
          },
        })

        const rows: AudienceRow[] = []
        for (const lead of leads) {
          const phone = normalisePhone(lead.phone)
          if (phone.length < 10) continue
          rows.push({
            id: `camp_${lead.lead_id}`,
            name: lead.lead_name || 'Camp Lead',
            phone,
            rawPhone: lead.phone,
            category: 'Camp Lead',
            source_type: 'Camping Leads',
            record_date: lead.created_at ? lead.created_at.toLocaleDateString('en-IN') : 'N/A',
            camping_id: lead.camping_id,
            camping_name: lead.camping?.camping_name,
          })
        }
        buckets.camping_leads = rows
      })()
    )
  }

  // --- OPD Visits ---------------------------------------------------------
  // The legacy route unions two OPD feeds and lets the visit feed win the
  // phone de-duplication, so walk them in that order.
  if (sources.includes('opd_visits')) {
    tasks.push(
      (async () => {
        const [visits, opd] = await Promise.all([
          // 1a. Visit entries — newest visit first, one row per registration.
          prisma.$queryRaw<RawPhoneRow[]>(Prisma.sql`
            SELECT DISTINCT ON (phone) phone, raw, name, id, d
            FROM (
              SELECT
                ${normPhone('pr."PhoneNo"')} AS phone,
                pr."PhoneNo" AS raw,
                pr."PatientName" AS name,
                pr."RegistrationId"::text AS id,
                v.d AS d
              FROM (
                SELECT "RegistrationId", MAX("PVisitDate") AS d
                FROM patientvisit
                WHERE "RegistrationId" IS NOT NULL
                  ${period('"PVisitDate"')}
                GROUP BY "RegistrationId"
                ORDER BY d DESC
                LIMIT ${maxLimit}
              ) v
              JOIN patientregistration pr ON pr."RegistrationId" = v."RegistrationId"
              WHERE pr.hospital_id = ${tenant.hospitalId}
                AND pr."PhoneNo" IS NOT NULL
                AND pr."PhoneNo" <> ''
                AND pr."PhoneNo" <> '-'
                ${searchOn(['pr."PatientName"', 'pr."PhoneNo"', 'pr."RegistrationNo"'])}
            ) s
            WHERE LENGTH(phone) >= 10
            ORDER BY phone, d DESC
          `),
          // 1b. Direct registrations that never produced a visit row.
          fetchPhones({
            table: 'patientregistration',
            idColumn: 'RegistrationId',
            nameColumn: 'PatientName',
            phoneColumn: 'PhoneNo',
            dateColumn: 'RegistrationDate',
            extra: searchOn(['"PatientName"', '"PhoneNo"', '"RegistrationNo"']),
          }),
        ])

        const rows: AudienceRow[] = []
        for (const visit of visits) {
          rows.push({
            id: `opdv_${visit.id}`,
            name: visit.name || 'OPD Patient',
            phone: visit.phone,
            rawPhone: visit.raw || '',
            category: 'OPD Visit',
            source_type: 'OPD Visit Entry',
            record_date: visit.d ? visit.d.toLocaleDateString('en-IN') : 'N/A',
          })
        }
        for (const reg of opd) {
          rows.push({
            id: `opd_${reg.id}`,
            name: reg.name || 'OPD Patient',
            phone: reg.phone,
            rawPhone: reg.raw || '',
            category: 'OPD Patient',
            source_type: 'OPD Registration',
            record_date: reg.d ? reg.d.toLocaleDateString('en-IN') : 'N/A',
          })
        }
        buckets.opd_visits = rows
      })()
    )
  }

  // --- Indoor Admissions --------------------------------------------------
  if (sources.includes('indoor_admissions')) {
    tasks.push(
      (async () => {
        const indoor = await fetchPhones({
          table: 'admition',
          idColumn: 'AdmitionId',
          nameColumn: 'PatientName',
          phoneColumn: 'PhoneNo',
          dateColumn: 'AdmitionDate',
          extra: searchOn(['"PatientName"', '"PhoneNo"', '"AdmitionNo"']),
        })

        buckets.indoor_admissions = indoor.map((adm) => ({
          id: `ipd_${adm.id}`,
          name: adm.name || 'IPD Patient',
          phone: adm.phone,
          rawPhone: adm.raw || '',
          category: 'IPD Patient',
          source_type: 'Indoor Admissions',
          record_date: adm.d ? adm.d.toLocaleDateString('en-IN') : 'N/A',
        }))
      })()
    )
  }

  // --- Case Entries (lab) -------------------------------------------------
  if (sources.includes('case_entries')) {
    tasks.push(
      (async () => {
        const cases = await fetchPhones({
          table: 'case01',
          idColumn: 'CaseId',
          nameColumn: 'PatientName',
          phoneColumn: 'Phone',
          dateColumn: 'CaseDate',
          extra: searchOn(['"PatientName"', '"Phone"', '"CaseNo"']),
        })

        buckets.case_entries = cases.map((cs) => ({
          id: `case_${cs.id}`,
          name: cs.name || 'Lab Patient',
          phone: cs.phone,
          rawPhone: cs.raw || '',
          category: 'Lab Patient',
          source_type: 'Case Entries',
          record_date: cs.d ? cs.d.toLocaleDateString('en-IN') : 'N/A',
        }))
      })()
    )
  }

  await Promise.all(tasks)

  // Concatenate in the legacy priority order so phone de-duplication is stable.
  for (const key of SOURCE_ORDER) {
    const rows = buckets[key]
    if (rows) results.push(...rows)
  }

  const seen = new Set<string>()
  const deduped = results.filter((row) => {
    if (seen.has(row.phone)) return false
    seen.add(row.phone)
    return true
  })

  return NextResponse.json({ success: true, data: deduped, total: deduped.length })
}
