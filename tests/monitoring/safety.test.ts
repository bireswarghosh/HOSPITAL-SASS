import { describe, expect, it } from 'vitest'
import {
  assertReadOnly,
  READONLY_FORBIDDEN,
  ReadOnlyViolation,
} from '@/lib/monitoring/safety'

/**
 * §43 security — read-only safety layer (§21). The collector must be
 * technically incapable of issuing a mutating statement against hospital data.
 */
describe('assertReadOnly', () => {
  it('allows the SELECT shapes the collector actually issues', () => {
    const allowed = [
      `SELECT xact_commit::bigint AS commits, xact_rollback::bigint AS rollbacks,
              deadlocks::bigint AS deadlocks, temp_files::bigint AS temp_files,
              numbackends::bigint AS numbackends
         FROM pg_stat_database WHERE datname = current_database()`,
      `SELECT count(*)::int AS c FROM pg_stat_activity
        WHERE datname = current_database() AND state = 'active' AND pid <> pg_backend_pid()`,
      `SELECT hospital_id, COUNT(*)::int AS count FROM activity_log
        WHERE "createdAt" >= now() - ($1::int * interval '1 minute')
          AND hospital_id IS NOT NULL GROUP BY hospital_id`,
      `SELECT hospital_id, COUNT(*)::int AS count FROM activity_log
        WHERE "createdAt" >= now() - ($1::int * interval '1 minute')
          AND hospital_id IS NOT NULL AND action ILIKE '%fail%' GROUP BY hospital_id`,
      `SELECT action, COUNT(*)::int AS count FROM activity_log
        WHERE "createdAt" >= now() - ($1::int * interval '1 minute')
          AND hospital_id = $2::int GROUP BY action ORDER BY count DESC LIMIT 8`,
      `SELECT 1 AS c FROM pg_extension WHERE extname = 'pg_stat_statements'`,
      `SELECT query AS sql, calls::int AS calls FROM pg_stat_statements
        WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
        ORDER BY (mean_exec_time * calls) DESC LIMIT $1::int`,
      `SELECT severity, COUNT(*)::int AS count FROM monitoring_incident
        WHERE status NOT IN ('resolved', 'ignored') GROUP BY severity`,
    ]
    for (const sql of allowed) expect(() => assertReadOnly(sql)).not.toThrow()
  })

  it('rejects every §21 forbidden keyword', () => {
    expect(READONLY_FORBIDDEN).toHaveLength(13)
    for (const kw of READONLY_FORBIDDEN) {
      expect(() => assertReadOnly(`SELECT 1; ${kw} TABLE t`)).toThrow(ReadOnlyViolation)
    }
  })

  it('rejects stacked statements and casing tricks', () => {
    expect(() => assertReadOnly('SELECT 1; drop table activity_log')).toThrow(
      expect.objectContaining({ keyword: 'DROP' })
    )
    expect(() => assertReadOnly('select * from t; Delete from t')).toThrow(
      expect.objectContaining({ keyword: 'DELETE' })
    )
    expect(() => assertReadOnly('/* admin */ UPDATE hospital SET x=1')).toThrow(ReadOnlyViolation)
  })

  it('does not false-positive on identifiers containing keyword substrings', () => {
    // "createdAt"/"updated_by"/"xact_commit" contain keyword prefixes but no
    // word-boundary match, so legitimate telemetry reads must pass.
    expect(() => assertReadOnly('SELECT "createdAt", updated_by, xact_commit FROM t')).not.toThrow()
  })

  it('ignores keywords inside string literals (data cannot trip the guard)', () => {
    expect(() => assertReadOnly(`SELECT * FROM t WHERE note = 'please DROP this'`)).not.toThrow()
  })
})
