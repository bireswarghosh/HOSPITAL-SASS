import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSuperAdminSession } from '@/lib/superadmin'

/**
 * GET /api/db-status
 *
 * Platform diagnostic: the driver, the resolved host and database, and row
 * counts.
 *
 * Restricted to platform sessions. It used to accept any signed-in user, which
 * was wrong on two counts: the host and database name are infrastructure detail,
 * and the counts are `SELECT count(*)` over the whole table - every tenant's rows,
 * not the caller's. So tenant 2 could read tenant 3's patient volume, and any
 * authenticated user could map the deployment.
 *
 * A hospital user genuinely does not need this. Anything tenant-specific is
 * already served by `/api/db-status`-style summaries on the tenant's own pages.
 */
export async function GET() {
  const session = await getSuperAdminSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  try {
    const url = process.env.DATABASE_URL || ''
    const m = url.match(/postgresql:\/\/[^@]+@([^\/]+)\/([^?]+)/)
    const host = m ? m[1] : '127.0.0.1:5432'
    const dbName = m ? m[2] : 'db_flinalords_new'

    const [tables, regs, visits] = await Promise.all([
      prisma.$queryRaw`SELECT count(*)::int as c FROM pg_tables WHERE schemaname='public'` as Promise<Array<{ c: number }>>,
      prisma.$queryRaw`SELECT count(*)::int as c FROM patientregistration` as Promise<Array<{ c: number }>>,
      prisma.$queryRaw`SELECT count(*)::int as c FROM patientvisit` as Promise<Array<{ c: number }>>,
    ])

    return NextResponse.json({
      success: true,
      data: {
        type: 'PostgreSQL',
        host,
        database: dbName,
        tables: tables[0]?.c ?? 0,
        rows: { patientregistration: regs[0]?.c ?? 0, patientvisit: visits[0]?.c ?? 0 },
      },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'DB error' },
      { status: 500 }
    )
  }
}
