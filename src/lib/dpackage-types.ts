/**
 * Client-safe Package Master constants and shapes.
 *
 * These must stay free of any `prisma` import: the Package Master page is a
 * client component, and pulling the Prisma client into the browser bundle
 * crashes the whole app at compile time.
 */

/** dpackage."Dpackage" is varchar(50). */
export const DPACKAGE_MAX = 50

export const DEFAULT_LIMIT = 20
export const MAX_LIMIT = 200

/** A package row. Rate is a double precision column in the database. */
export type DpackageRow = {
  DpackageId: number
  Dpackage: string | null
  Rate: number | null
  SubDepartmentId: number | null
  hospital_id: number | null
  /** Joined for display only. */
  SubDepartment?: string | null
  /** Number of dpackageprofiletest lines attached to this package. */
  ItemCount?: number
}

/**
 * One test/profile line inside a package.
 *
 * Profileyn = 'N' means the line points at a test.TestId, 'Y' means it points
 * at a profile.ProfileId. Exactly one of TestId / ProfileID is set.
 */
export type DpackageLine = {
  Profileyn: 'Y' | 'N'
  TestId: number | null
  ProfileID: number | null
  SlNo: number
  /** Joined for display only. */
  Label?: string | null
}

export type Lookup = { id: number; name: string; subDepartmentId?: number | null }

export type Lookups = {
  subdepartments: Lookup[]
  tests: Lookup[]
  profiles: Lookup[]
}
