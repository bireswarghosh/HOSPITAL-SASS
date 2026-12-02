import { NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'

export const dynamic = 'force-dynamic'

/**
 * GET /api/health — public deployment diagnostic (no secrets, no counts).
 *
 * Deliberately imports nothing from `src/lib`: `lib/env.ts` throws at import
 * when a required variable is missing, which would turn this very probe into
 * another blind 500. Everything is read off `process.env` inline and the
 * Prisma client is constructed lazily with an explicit URL.
 *
 * Response shape:
 * - `env`: which required variables are present (booleans only, never values)
 * - `usesLocalDatabase`: true when DATABASE_URL points at localhost/127.0.0.1
 *   — the classic "copied the laptop .env to Vercel" failure behind login 500s
 * - `db.reachable` + `db.errorCode`: P1001 = server unreachable (wrong URL),
 *   P2021/P42P01 = schema never applied (empty database)
 * - `db.hasSuperAdminTable`: whether the login table exists at all
 */
export async function GET() {
  const databaseUrl = process.env.DATABASE_URL ?? ''
  const env = {
    databaseUrl: databaseUrl !== '',
    jwtSecret: (process.env.JWT_SECRET ?? '') !== '',
    sessionSecret: (process.env.SESSION_SECRET ?? '') !== '',
  }

  const usesLocalDatabase =
    databaseUrl !== '' &&
    (databaseUrl.includes('@127.0.0.1') ||
      databaseUrl.includes('@localhost') ||
      databaseUrl.includes('127.0.0.1:5432'))

  if (!env.databaseUrl) {
    return NextResponse.json({
      success: false,
      env,
      usesLocalDatabase: false,
      db: { reachable: false, errorCode: 'NO_DATABASE_URL', hasSuperAdminTable: false },
    })
  }

  const prisma = new PrismaClient({ datasourceUrl: databaseUrl })
  try {
    await prisma.$queryRawUnsafe('SELECT 1')
    const tables = (await prisma.$queryRawUnsafe(
      "SELECT to_regclass('public.saas_superadmin')::text AS t"
    )) as Array<{ t: string | null }>
    return NextResponse.json({
      success: true,
      env,
      usesLocalDatabase,
      db: {
        reachable: true,
        errorCode: null,
        hasSuperAdminTable: tables[0]?.t !== null,
      },
    })
  } catch (e) {
    const err = e as { code?: string; message?: string }
    // Include the engine message with any embedded credentials redacted —
    // Prisma connection errors name the host:port but never the password;
    // the regex is belt-and-braces in case a driver echoes a full URL.
    const detail = (err?.message ?? 'unknown')
      .replace(/:\/\/[^@\s]+@/g, '://***@')
      .slice(0, 300)
    return NextResponse.json({
      success: false,
      env,
      usesLocalDatabase,
      db: {
        reachable: false,
        errorCode: err?.code ?? 'UNKNOWN',
        detail,
        hasSuperAdminTable: false,
      },
    })
  } finally {
    await prisma.$disconnect().catch(() => null)
  }
}
