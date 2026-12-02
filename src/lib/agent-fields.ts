import { prisma } from './prisma'

type RefRow = { table_name: string; data_type: string }

/**
 * agent is referenced by nine tables (agentbusn, agentcommissiomdtl,
 * agentcommission, agentpayment, booking01, case01, casewiseagent, eyesalemst,
 * healthmst) and none of them declare a foreign key, so a hard delete would
 * silently detach commission postings and patient sales. Discover the
 * referencing tables at runtime instead of hardcoding a list.
 */
async function referencingTables(): Promise<RefRow[]> {
  return prisma.$queryRawUnsafe<RefRow[]>(
    `SELECT table_name, data_type
     FROM information_schema.columns
     WHERE column_name = 'AgentId'
       AND table_schema = 'public'
       AND table_name <> 'agent'
     ORDER BY table_name`
  )
}

/** Row counts per referencing table, ignoring the 0/''/null "no agent" sentinels. */
export async function agentReferenceCounts(AgentId: number, hospitalId: number): Promise<Record<string, number>> {
  const tables = await referencingTables()
  const counts: Record<string, number> = {}
  for (const t of tables) {
    const isText = t.data_type.startsWith('character') || t.data_type === 'text'
    // Both forms are an equality match on the target id, so the 0/''/null
    // "no agent" sentinels and unrelated agents are excluded by construction.
    const col = isText
      ? `TRIM("AgentId") = $1::text`
      : `"AgentId" = $1::integer`
    const rows = await prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM ${t.table_name} WHERE ${col} AND "hospital_id" = $2::integer`,
      AgentId,
      hospitalId
    )
    const n = rows[0]?.count ?? 0
    if (n > 0) counts[t.table_name] = n
  }
  return counts
}

export const AGENT_REFERENCE_LABELS: Record<string, string> = {
  agentbusn: 'agent business',
  agentcommissiomdtl: 'agent commission detail',
  agentcommission: 'agent commission',
  agentpayment: 'agent payment',
  booking01: 'booking',
  case01: 'case',
  casewiseagent: 'case-wise agent',
  eyesalemst: 'eye sale',
  healthmst: 'health master',
}

export function describeAgentReferences(counts: Record<string, number>): string {
  return Object.entries(counts)
    .map(([t, n]) => `${n} ${AGENT_REFERENCE_LABELS[t] ?? t}`)
    .join(', ')
}

/** Commission is a single-character code column, not a number. */
export const COMMISSION_CODES = ['C', 'G'] as const
