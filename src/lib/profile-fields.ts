import { prisma } from './prisma'

/**
 * Shared normalisation for the Profile Master write endpoints.
 *
 * The legacy screen only ever submitted Profile / Rate / SubDepartmentId, and
 * its PUT wrote every other column as NULL — silently wiping DeliveryAfter,
 * NotReq, Interpretation and cost. These helpers return `undefined` for
 * fields the client did not send so Prisma leaves them untouched instead.
 */

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const int = (v: unknown): number | null => {
  const n = num(v)
  return n === null ? null : Math.trunc(n)
}

const has = (b: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(b, k)

export type ProfileInput = {
  Profile: string
  Rate: number | null | undefined
  SubDepartmentId: number | null | undefined
  DeliveryAfter: number | null | undefined
  NotReq: number | null | undefined
  Interpretation: string | null | undefined
  cost: number | null | undefined
}

/**
 * A key the client never sent becomes `undefined`, which Prisma omits: on
 * update the column keeps its value, on create it falls back to NULL.
 * A key sent as null/'' is an explicit clear.
 */
export function sanitizeProfile(body: unknown): ProfileInput {
  const b = (body ?? {}) as Record<string, unknown>
  return {
    Profile: (b.Profile ?? '').toString().trim(),
    Rate: has(b, 'Rate') ? num(b.Rate) : undefined,
    SubDepartmentId: has(b, 'SubDepartmentId') ? int(b.SubDepartmentId) : undefined,
    DeliveryAfter: has(b, 'DeliveryAfter') ? int(b.DeliveryAfter) : undefined,
    NotReq: has(b, 'NotReq') ? int(b.NotReq) : undefined,
    Interpretation: has(b, 'Interpretation')
      ? b.Interpretation === null
        ? null
        : String(b.Interpretation ?? '')
      : undefined,
    cost: has(b, 'cost') ? num(b.cost) : undefined,
  }
}

/** profiletest is the only child table holding ProfileId. */
export async function linkedTestCount(ProfileId: number, hospitalId: number): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ count: number }[]>(
    `SELECT COUNT(*)::int AS count FROM "profiletest" WHERE "ProfileId" = $1::integer AND "hospital_id" = $2::integer`,
    ProfileId,
    hospitalId
  )
  return rows[0]?.count ?? 0
}
