import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * `GET /pathologist?page=&limit=` — signatory roster for LaboratoryQuery.
 * (Legacy: `GET /pathologist` → `{ data: [...] }` with `PathologistId` /
 * `Pathologist` name; the screen persists the pick as
 * `SelectedPathologistData` in localStorage and stamps the signature on
 * the WhatsApp report PDF.)
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))

  const rows = await prisma.pathologist.findMany({
    where: { hospital_id: tenant.hospitalId },
    select: { PathologistId: true, Pathologist: true },
    orderBy: { PathologistId: 'asc' },
    skip: (page - 1) * limit,
    take: limit,
  })
  return NextResponse.json({ success: true, data: rows })
}
