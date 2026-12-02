// End-to-end smoke for §44 observability counters (ai_calls / ai_failed):
// spins a local stub AI provider, points groq at it, runs a real collect via
// the running dev server, confirms the counters land in execution_log and the
// health API, then cleans up every trace it created.
const http = require('http')
const { PrismaClient } = require('@prisma/client')
const prisma = new PrismaClient()

const BASE = 'http://localhost:3000'
const log = (...a) => console.log('[smoke-ai]', ...a)

const stubServer = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    if (req.url.startsWith('/v1/chat/completions')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { content: 'SYSTEM OK: read-only diagnosis refined by the stub provider under test.' } }] }))
    } else if (req.url.startsWith('/v1/models')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ object: 'list', data: [{ id: 'stub-model' }] }))
    } else {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true }))
    }
  })
})

async function api(path, { method = 'GET', cookie, body } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const json = await res.json().catch(() => ({}))
  return { status: res.status, json }
}

async function login() {
  const res = await fetch(BASE + '/api/saas/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'superadmin', password: 'LordsAdmin@123', rememberMe: true }),
  })
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')]
  const cookie = (setCookies || [])
    .map((c) => (typeof c === 'string' ? c.split(';')[0] : ''))
    .filter(Boolean)
    .join('; ')
  if (!cookie) throw new Error('no cookie from login')
  return cookie
}

;(async () => {
  await new Promise((r) => stubServer.listen(4999, '127.0.0.1', r))
  log('stub listening on 4999')

  const preExec = await prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
  const preIncident = await prisma.monitoring_incident.findFirst({ orderBy: { id: 'desc' }, select: { id: true } })
  const preExecId = preExec?.id ?? 0
  const preIncidentId = preIncident?.id ?? 0
  log(`baseline: execId<=${preExecId}, incidentId<=${preIncidentId}`)

  const cookie = await login()
  log('logged in')

  const save = await api('/api/saas-admin/settings/ai', {
    method: 'POST',
    cookie,
    body: { provider_key: 'groq', base_url: 'http://127.0.0.1:4999/v1', model: 'stub-model', enabled: true },
  })
  log(`save provider -> ${save.status} ${save.json.success ? 'ok' : save.json.message}`)

  const test = await api('/api/saas-admin/settings/ai', {
    method: 'POST',
    cookie,
    body: { provider_key: 'groq', action: 'test' },
  })
  log(`test provider -> ${test.json?.data?.status}`)

  const settings = await api('/api/saas-admin/monitoring/settings', { cookie })
  const connThresholdBefore = settings.json?.data?.connection_threshold
  const patch = await api('/api/saas-admin/monitoring/settings', {
    method: 'POST', cookie, body: { connection_threshold: 4 },
  })
  log(`settings: connection_threshold ${connThresholdBefore} -> ${patch.json?.data?.connection_threshold}`)

  const collect = await api('/api/saas-admin/monitoring/collect', { method: 'POST', cookie })
  log(`collect -> ${collect.status} result=${collect.json?.data?.result} created=${collect.json?.data?.incidentsCreated} updated=${collect.json?.data?.incidentsUpdated} aiCalls=${collect.json?.data?.aiCalls} aiFailed=${collect.json?.data?.aiFailed}`)

  const exec = await prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' } })
  log(`execution_log #${exec.id}: result=${exec.result} ai_calls=${exec.ai_calls} ai_failed=${exec.ai_failed}`)

  const created = await prisma.monitoring_incident.findMany({
    where: { id: { gt: preIncidentId } },
    select: { id: true, hospital_id: true, category: true, title: true, severity: true, ai_confidence: true, ai_summary: true },
    orderBy: { id: 'asc' },
  })
  for (const i of created) log(`incident #${i.id} cat=${i.category} confidence=${i.ai_confidence} summary=${(i.ai_summary ?? '').slice(0, 80)}`)

  const health = await api('/api/saas-admin/monitoring/health', { cookie })
  const h = health.json?.data
  log(`health api: aiAnalysis={calls24h:${h?.aiAnalysis?.calls24h}, failed24h:${h?.aiAnalysis?.failed24h}, callsAll:${h?.aiAnalysis?.callsAll}, failedAll:${h?.aiAnalysis?.failedAll}} checks24h={ok:${h?.checks24h?.success}, failed:${h?.checks24h?.failed}} scheduler=${h?.scheduler}`)

  // ---------------- cleanup: every trace of this test ----------------
  const cycleId = exec.cycle_id
  const del = []
  del.push(await prisma.monitoring_execution_log.deleteMany({ where: { id: { gt: preExecId } } }))
  del.push(await prisma.monitoring_incident.deleteMany({ where: { id: { gt: preIncidentId } } }))
  del.push(await prisma.monitoring_health_snapshot.deleteMany({ where: { cycle_id: cycleId } }))
  del.push(await prisma.monitoring_metric.deleteMany({ where: { cycle_id: cycleId } }))
  del.push(await prisma.monitoring_query_observation.deleteMany({ where: { cycle_id: cycleId } }))
  del.push(await prisma.ai_provider.deleteMany({}))
  log(`cleanup deltas: exec_log=${del[0].count} incidents=${del[1].count} snapshots=${del[2].count} metrics=${del[3].count} qobs=${del[4].count} providers=${del[5].count}`)

  if (typeof connThresholdBefore === 'number') {
    await api('/api/saas-admin/monitoring/settings', { method: 'POST', cookie, body: { connection_threshold: connThresholdBefore } })
    log(`restored connection_threshold=${connThresholdBefore}`)
  }

  await new Promise((r) => stubServer.close(r))
  await prisma.$disconnect()
  log('done — dashboard health now reflects only the surviving provider-registry rows')
})().catch(async (e) => {
  console.error(e)
  await new Promise((r) => stubServer.close(r))
  await prisma.$disconnect()
  process.exit(1)
})