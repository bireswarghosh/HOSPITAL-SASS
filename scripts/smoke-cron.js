const fs = require('fs')
const path = require('path')
const { PrismaClient } = require('@prisma/client')

const BASE = 'http://localhost:3000'
const log = (...a) => console.log('[smoke-cron]', ...a)

function readSecret() {
  const envPath = path.join(__dirname, '..', '.env')
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.trim().match(/^CRON_SECRET\s*=\s*"?([^"\s]+)"?$/)
    if (m) return m[1]
  }
  throw new Error('CRON_SECRET not found in .env')
}

async function login() {
  const res = await fetch(BASE + '/api/saas/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'superadmin', password: 'LordsAdmin@123', rememberMe: true }),
  })
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  const cookie = setCookies.map((c) => String(c).split(';')[0]).filter(Boolean).join('; ')
  if (!cookie) throw new Error('login cookie missing')
  return cookie
}

;(async () => {
  const secret = readSecret()
  log(`secret loaded (${secret.length} chars)`)

  const prisma = new PrismaClient()
  const preExec = await prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
  const preExecId = preExec?.id ?? 0
  const preMetric = await prisma.monitoring_metric.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
  const preMetricId = preMetric?.id ?? 0
  const preSnap = await prisma.monitoring_health_snapshot.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
  const preSnapId = preSnap?.id ?? 0
  const preIncident = await prisma.monitoring_incident.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
  const preIncidentId = preIncident?.id ?? 0
  log(`baseline: exec<=${preExecId} metric<=${preMetricId} snap<=${preSnapId} incident<=${preIncidentId}`)

  // 1) no auth header -> 401
  const noAuth = await fetch(BASE + '/api/cron/monitoring-collect')
  log(`no header -> ${noAuth.status} (expect 401)`)

  // 2) wrong bearer -> 401
  const wrong = await fetch(BASE + '/api/cron/monitoring-collect', { headers: { authorization: 'Bearer wrong-secret' } })
  log(`wrong bearer -> ${wrong.status} (expect 401)`)

  // 3) correct bearer -> real cron cycle
  const ok = await fetch(BASE + '/api/cron/monitoring-collect', { headers: { authorization: `Bearer ${secret}` } })
  const okJson = await ok.json().catch(() => ({}))
  log(`correct bearer -> ${ok.status} result=${okJson?.data?.result} trigger-wrote cycle=${okJson?.data?.cycleId}`)

  const exec = await prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' } })
  log(`execution_log #${exec.id}: trigger=${exec.trigger} result=${exec.result} ai_calls=${exec.ai_calls} ai_failed=${exec.ai_failed}`)

  const cookie = await login()
  const healthRes = await fetch(BASE + '/api/saas-admin/monitoring/health', { headers: { cookie } })
  const health = await healthRes.json()
  const h = health?.data
  log(`health: scheduler=${h?.scheduler} checks24h={ok:${h?.checks24h?.success}, failed:${h?.checks24h?.failed}} rows=${h?.monitoringRowsTotal}`)

  // 4) cleanup the cron test cycle back to baseline
  const del = {}
  del.exec = (await prisma.monitoring_execution_log.deleteMany({ where: { id: { gt: preExecId } } })).count
  del.incidents = (await prisma.monitoring_incident.deleteMany({ where: { id: { gt: preIncidentId } } })).count
  del.metrics = (await prisma.monitoring_metric.deleteMany({ where: { id: { gt: preMetricId } } })).count
  del.snapshots = (await prisma.monitoring_health_snapshot.deleteMany({ where: { id: { gt: preSnapId } } })).count
  del.qobs = (await prisma.monitoring_query_observation.deleteMany({ where: { observed_at: { gte: new Date(Date.now() - 30 * 60 * 1000) } } })).count
  log(`cleanup: ${JSON.stringify(del)}`)

  const health2 = await (await fetch(BASE + '/api/saas-admin/monitoring/health', { headers: { cookie } })).json()
  log(`after cleanup: scheduler=${health2?.data?.scheduler} rows=${health2?.data?.monitoringRowsTotal}`)

  await prisma.$disconnect()
  log('done')
})().catch(async (e) => { console.error(e); process.exit(1) })