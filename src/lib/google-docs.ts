import 'server-only'

import { google } from 'googleapis'
import type { Credentials } from 'google-auth-library'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { platformAdminId } from '@/lib/session-scope'

type OAuth2Client = InstanceType<typeof google.auth.OAuth2>
type DriveClient = ReturnType<typeof google.drive>

export type GoogleConfig = {
  clientId: string
  clientSecret: string
  redirectUri: string
  driveFolderId: string
}

export type StoredTokens = {
  access_token?: string
  refresh_token?: string
  scope?: string
  token_type?: string
  expiry_date?: number
  error?: string
  error_description?: string
}

const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
]

const DOC_MIME = 'application/vnd.google-apps.document'
const HTML_MIME = 'text/html'

/**
 * Sentinel `hospital_id` for install-wide config rows.
 *
 * The OAuth client (id, secret, redirect URI, Drive folder) belongs to one
 * Google Cloud project operated by the platform, so those four keys are shared
 * by every tenant and live at 0. Only the access token is per-tenant, and it is
 * the one key that must never appear in a `INSTALL_WIDE_SCOPE` call.
 */
export const INSTALL_WIDE_SCOPE = 0

async function readConfigValue(key: string, hospitalId: number): Promise<string> {
  const row = await prisma.google_oauth_config.findUnique({
    where: { cfg_key_hospital_id: { cfg_key: key, hospital_id: hospitalId } },
    select: { cfg_value: true },
  })
  return row?.cfg_value?.trim() ?? ''
}

async function writeConfigValue(key: string, value: string, hospitalId: number) {
  await prisma.google_oauth_config.upsert({
    where: { cfg_key_hospital_id: { cfg_key: key, hospital_id: hospitalId } },
    create: { cfg_key: key, hospital_id: hospitalId, cfg_value: value },
    update: { cfg_value: value, updated_at: new Date() },
  })
}

export async function getGoogleConfig(): Promise<GoogleConfig> {
  const [clientId, clientSecret, redirectUri, driveFolderId] = await Promise.all([
    readConfigValue('GOOGLE_CLIENT_ID', INSTALL_WIDE_SCOPE),
    readConfigValue('GOOGLE_CLIENT_SECRET', INSTALL_WIDE_SCOPE),
    readConfigValue('GOOGLE_REDIRECT_URI', INSTALL_WIDE_SCOPE),
    readConfigValue('GOOGLE_DRIVE_FOLDER_ID', INSTALL_WIDE_SCOPE),
  ])
  return { clientId, clientSecret, redirectUri, driveFolderId }
}

const CONFIG_KEYS = {
  clientId: 'GOOGLE_CLIENT_ID',
  clientSecret: 'GOOGLE_CLIENT_SECRET',
  redirectUri: 'GOOGLE_REDIRECT_URI',
  driveFolderId: 'GOOGLE_DRIVE_FOLDER_ID',
} as const

export type GoogleConfigPatch = Partial<Record<keyof typeof CONFIG_KEYS, string>>

/**
 * Saves OAuth client settings. A blank clientSecret keeps the stored value, so
 * the secret never has to be sent back to the browser to be preserved.
 */
export async function updateGoogleConfig(patch: GoogleConfigPatch): Promise<GoogleConfig> {
  for (const [field, key] of Object.entries(CONFIG_KEYS) as [keyof GoogleConfigPatch, string][]) {
    const value = patch[field]
    if (typeof value !== 'string') continue
    if (field === 'clientSecret' && !value.trim()) continue
    await writeConfigValue(key, value.trim(), INSTALL_WIDE_SCOPE)
  }
  return getGoogleConfig()
}

/**
 * The tenant whose Google account is in play, or null when there is none.
 *
 * Returns null - never a fallback hospital - for three separate cases: no
 * session, a platform (super-admin) session, and a session with no resolvable
 * tenant. Each must fail closed, because the alternative is reaching for
 * somebody else's Drive.
 */
async function tokenScope(): Promise<number | null> {
  if (platformAdminId((await getSession())?.userId) !== null) return null
  return (await getTenant())?.hospitalId ?? null
}

export async function getStoredTokens(): Promise<StoredTokens | null> {
  const scope = await tokenScope()
  if (scope === null) return null
  const raw = await readConfigValue('GOOGLE_TOKENS', scope)
  if (!raw) return null
  try {
    return JSON.parse(raw) as StoredTokens
  } catch {
    return null
  }
}

async function storeTokens(tokens: StoredTokens) {
  const scope = await tokenScope()
  if (scope === null) return null
  // keep the existing refresh token when Google omits it on a refresh
  const current = await getStoredTokens()
  const merged: StoredTokens = {
    ...tokens,
    refresh_token: tokens.refresh_token ?? current?.refresh_token,
  }
  await writeConfigValue('GOOGLE_TOKENS', JSON.stringify(merged), scope)
  return merged
}

export async function clearStoredTokens() {
  const scope = await tokenScope()
  if (scope === null) return
  // Scoped to the caller, so disconnecting account A cannot log account B out.
  await prisma.google_oauth_config.deleteMany({
    where: { cfg_key: 'GOOGLE_TOKENS', hospital_id: scope },
  })
}

/** Config safe to send to the browser: no secret material is included at all. */
export async function getPublicGoogleConfig(): Promise<{
  clientId: string
  hasClientSecret: boolean
  redirectUri: string
  driveFolderId: string
}> {
  const cfg = await getGoogleConfig()
  return {
    clientId: cfg.clientId,
    hasClientSecret: Boolean(cfg.clientSecret),
    redirectUri: cfg.redirectUri,
    driveFolderId: cfg.driveFolderId,
  }
}

export function buildOAuthClient(config: GoogleConfig): OAuth2Client {
  return new google.auth.OAuth2(config.clientId, config.clientSecret, config.redirectUri)
}

export function buildAuthUrl(config: GoogleConfig, state: string): string {
  return buildOAuthClient(config).generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: true,
    scope: SCOPES,
    state,
  })
}

export async function exchangeCodeForTokens(config: GoogleConfig, code: string): Promise<StoredTokens> {
  const client = buildOAuthClient(config)
  const { tokens } = await client.getToken(code)
  const stored = await storeTokens(tokens as StoredTokens)
  if (!stored) {
    // Thrown rather than returned as null: the callback route already has a
    // catch that turns this into a user-facing error. Swallowing it would mean
    // Google had just handed us a working token that we then dropped, and the
    // UI would report a successful connection that does not exist.
    throw new Error('No hospital is bound to this session, so the Google token cannot be stored')
  }
  return stored
}

export type GoogleAuthResult =
  | { ok: true; auth: OAuth2Client }
  | { ok: false; reason: 'not_configured' | 'not_connected' | 'token_error'; message: string }

/**
 * Builds an authenticated client from the stored refresh token. The access token
 * is refreshed automatically and the new value is written back so the stored
 * copy never goes stale.
 */
export async function getGoogleAuth(): Promise<GoogleAuthResult> {
  const config = await getGoogleConfig()
  if (!config.clientId || !config.clientSecret || !config.redirectUri) {
    return { ok: false, reason: 'not_configured', message: 'Google OAuth client is not configured' }
  }

  const tokens = await getStoredTokens()
  if (!tokens?.refresh_token) {
    return { ok: false, reason: 'not_connected', message: 'No Google account connected' }
  }

  const client = buildOAuthClient(config)
  client.setCredentials({
    refresh_token: tokens.refresh_token,
    access_token: tokens.access_token,
    expiry_date: tokens.expiry_date,
  })
  client.on('tokens', (newTokens: Credentials) => {
    void storeTokens(newTokens as StoredTokens).catch(() => undefined)
  })

  return { ok: true, auth: client }
}

export async function getDrive(): Promise<{ ok: true; drive: ReturnType<typeof google.drive> } | { ok: false; message: string }> {
  const auth = await getGoogleAuth()
  if (!auth.ok) return { ok: false, message: auth.message }
  return { ok: true, drive: google.drive({ version: 'v3', auth: auth.auth }) }
}

function friendlyGoogleError(err: unknown): string {
  const e = err as { response?: { data?: { error_description?: string; error?: string } }; message?: string }
  const desc = e?.response?.data?.error_description || e?.response?.data?.error || e?.message
  if (!desc) return 'Unknown Google error'
  if (/unauthorized_client/i.test(desc)) {
    return 'Google rejected the OAuth client (unauthorized_client). The client secret in the Cloud console no longer matches this app - update GOOGLE_CLIENT_SECRET and reconnect.'
  }
  if (/invalid_grant/i.test(desc)) {
    return 'The Google authorization expired or was revoked. Please reconnect your Google account.'
  }
  return desc
}

/** Makes the doc editable by anyone holding the link, matching the legacy behaviour. */
async function shareWithAnyone(
  drive: DriveClient,
  docId: string
): Promise<void> {
  try {
    const existing = await drive.permissions.list({
      fileId: docId,
      fields: 'permissions(id,type,role)',
    })
    const already = existing.data.permissions?.some(
      (p) => p.type === 'anyone' && (p.role === 'writer' || p.role === 'owner')
    )
    if (already) return
    await drive.permissions.create({
      fileId: docId,
      sendNotificationEmail: false,
      requestBody: { role: 'writer', type: 'anyone' },
    })
  } catch {
    // sharing is best-effort: a doc owned by a shared drive may reject it while
    // remaining perfectly editable for anyone with the link
  }
}

export type TemplateDocResult = {
  docId: string
  created: boolean
  editorUrl: string
}

export const editorUrlFor = (docId: string) =>
  `https://docs.google.com/document/d/${docId}/edit`

/**
 * Reproduces the legacy /google-docs/template/get-or-create behaviour:
 * reuse the stored doc when it is still reachable, otherwise create a new
 * Google Doc seeded from html_content, share it, and persist the id.
 */
export async function getOrCreateTemplateDoc(input: {
  testId: number
  test: string | null
  htmlContent: string | null
  googleDocId: string | null
  title?: string
}): Promise<TemplateDocResult> {
  const driveRes = await getDrive()
  if (!driveRes.ok) throw new Error(driveRes.message)
  const { drive } = driveRes

  const { testId, test, htmlContent, googleDocId } = input

  if (googleDocId) {
    try {
      await drive.files.get({ fileId: googleDocId, fields: 'id' })
      await shareWithAnyone(drive, googleDocId)
      return { docId: googleDocId, created: false, editorUrl: editorUrlFor(googleDocId) }
    } catch {
      // stale id (deleted, or owned by an account we can no longer read) - fall
      // through and create a replacement
    }
  }

  const finalTitle = input.title || `${test || `Test ${testId}`} Template`
  const resource: { name: string; mimeType: string; parents?: string[] } = {
    name: finalTitle,
    mimeType: DOC_MIME,
  }
  const config = await getGoogleConfig()
  if (config.driveFolderId) resource.parents = [config.driveFolderId]

  try {
    const res = htmlContent
      ? await drive.files.create({
          requestBody: resource,
          media: { mimeType: HTML_MIME, body: htmlContent },
          fields: 'id',
        })
      : await drive.files.create({ requestBody: resource, fields: 'id' })

    const docId = res.data.id
    if (!docId) throw new Error('Google did not return a document id')
    await shareWithAnyone(drive, docId)
    return { docId, created: true, editorUrl: editorUrlFor(docId) }
  } catch (err) {
    throw new Error(friendlyGoogleError(err))
  }
}

/** Pulls the current Google Doc content back down as HTML. */
export async function exportDocAsHtml(docId: string): Promise<string> {
  const driveRes = await getDrive()
  if (!driveRes.ok) throw new Error(driveRes.message)
  try {
    const res = await driveRes.drive.files.export({ fileId: docId, mimeType: HTML_MIME })
    return typeof res.data === 'string' ? res.data : ''
  } catch (err) {
    throw new Error(friendlyGoogleError(err))
  }
}

export type GoogleDocMeta = {
  docId: string
  /** Drive's monotonic counter; comparing it is far cheaper than exporting. */
  version: string
  modifiedTime: string | null
  trashed: boolean
}

/**
 * Cheap metadata read used to decide whether a re-export is worth doing.
 * Drive bumps `version` on every real edit, so this is the sync's
 * change detector.
 */
export async function getGoogleDocMeta(docId: string): Promise<GoogleDocMeta> {
  const driveRes = await getDrive()
  if (!driveRes.ok) throw new Error(driveRes.message)
  try {
    const res = await driveRes.drive.files.get({
      fileId: docId,
      fields: 'id,version,modifiedTime,trashed',
    })
    return {
      docId,
      version: String(res.data.version ?? ''),
      modifiedTime: res.data.modifiedTime ?? null,
      trashed: Boolean(res.data.trashed),
    }
  } catch (err) {
    throw new Error(friendlyGoogleError(err))
  }
}

export type TokenCheck = {
  ok: boolean
  message: string
  accountEmail: string | null
  scopes: string[]
}

/**
 * Actively verifies the stored credentials by forcing a token refresh and
 * identifying the account. This is what tells an operator whether Google will
 * actually accept the client, rather than guessing from stored values.
 */
export async function verifyGoogleConnection(): Promise<TokenCheck> {
  const auth = await getGoogleAuth()
  if (!auth.ok) {
    return { ok: false, message: auth.message, accountEmail: null, scopes: [] }
  }
  try {
    const client = auth.auth as unknown as {
      getAccessToken(): Promise<{ token?: string | null }>
      getCredentials(): { scope?: string }
    }
    const { token } = await client.getAccessToken()
    if (!token) {
      return { ok: false, message: 'Google did not return an access token', accountEmail: null, scopes: [] }
    }
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (!res.ok) {
      return {
        ok: false,
        message: `Google accepted the token but the account lookup failed (HTTP ${res.status})`,
        accountEmail: null,
        scopes: (client.getCredentials().scope ?? '').split(/\s+/).filter(Boolean),
      }
    }
    const info = (await res.json()) as { email?: string; email_verified?: string | boolean }
    return {
      ok: true,
      message: `Connected as ${info.email ?? 'unknown account'}`,
      accountEmail: info.email ?? null,
      scopes: (client.getCredentials().scope ?? '').split(/\s+/).filter(Boolean),
    }
  } catch (err) {
    return {
      ok: false,
      message: friendlyGoogleError(err),
      accountEmail: null,
      scopes: [],
    }
  }
}
export type GoogleStatus = {
  configured: boolean
  connected: boolean
  hasRefreshToken: boolean
  tokenExpired: boolean
  scopes: string[]
  editorBase: string
  problems: string[]
}

export async function getGoogleStatus(): Promise<GoogleStatus> {
  const config = await getGoogleConfig()
  const tokens = await getStoredTokens()
  const problems: string[] = []

  const configured = Boolean(config.clientId && config.clientSecret && config.redirectUri)
  if (!config.clientId || !config.clientSecret) {
    problems.push('GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are missing')
  }
  if (!config.redirectUri) problems.push('GOOGLE_REDIRECT_URI is missing')

  const hasRefreshToken = Boolean(tokens?.refresh_token)
  const tokenExpired = Boolean(tokens?.expiry_date && tokens.expiry_date < Date.now())
  if (!hasRefreshToken) problems.push('No Google account connected')

  return {
    configured,
    connected: configured && hasRefreshToken,
    hasRefreshToken,
    tokenExpired,
    scopes: tokens?.scope ? tokens.scope.split(/\s+/).filter(Boolean) : [],
    editorBase: 'https://docs.google.com/document/d/',
    problems,
  }
}
