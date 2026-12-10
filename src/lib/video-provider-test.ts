import 'server-only'

import { resolveVideoProviderForTest } from '@/lib/video-providers'
import type { VideoProviderKey } from '@/lib/video-providers'

/**
 * Lightweight "Test connection" checks. These validate credentials and signing
 * without creating billable meetings or consuming provider minutes.
 */
export async function testVideoProvider(
  hospitalId: number,
  providerKey: VideoProviderKey
): Promise<{ ok: boolean; message: string }> {
  const resolved = await resolveVideoProviderForTest(hospitalId, providerKey)
  if (!resolved.provider) {
    return { ok: false, message: 'Unknown video provider' }
  }
  if (resolved.missing.length > 0) {
    return {
      ok: false,
      message: `Missing required credentials: ${resolved.missing.join(', ')}.`,
    }
  }

  const provider = resolved.provider
  const disabledNote = resolved.enabled
    ? ''
    : ' The provider is currently disabled; enable and save it to use it for meetings.'

  try {
    if (providerKey === 'google_meet') {
      const notes: string[] = []
      if (/@gmail\.com$/i.test(provider.config.hostEmail ?? '')) {
        notes.push(
          'The host email is a personal @gmail.com account; Google Meet API requires a Google Workspace account on your hospital domain.'
        )
      }
      if ((provider.config.refreshToken ?? '').startsWith('ya29.')) {
        notes.push(
          'The refresh-token field contains an access token (ya29...). Save a real refresh token (usually starts with 1//) generated with offline access.'
        )
      }

      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: provider.config.clientId,
          client_secret: provider.config.clientSecret,
          refresh_token: provider.config.refreshToken,
          grant_type: 'refresh_token',
        }),
        cache: 'no-store',
      })
      const json = (await response.json().catch(() => null)) as
        | { access_token?: string; error_description?: string; error?: string }
        | null
      if (!response.ok || !json?.access_token) {
        let message =
          json?.error === 'invalid_client'
            ? 'Google rejected the OAuth client secret. Copy the full secret from the same OAuth Client ID (or reset it), then create a new refresh token for that client.'
            : json?.error === 'invalid_grant'
              ? 'Google rejected the OAuth refresh token. Generate a new one with offline access.'
              : json?.error_description ?? json?.error ?? `OAuth failed (${response.status})`
        if (notes.length) message += ` ${notes.join(' ')}`
        return { ok: false, message }
      }
      return {
        ok: true,
        message: notes.length
          ? `OAuth token exchange works, but: ${notes.join(' ')}`
          : 'Google OAuth token exchange succeeded',
      }
    }

    if (providerKey === 'jitsi') {
      const mode = (provider.config.mode || (provider.config.appId ? 'jaas' : 'self_hosted')).toLowerCase()
      if (mode === 'jaas') {
        const { SignJWT, importPKCS8 } = await import('jose')
        const pem = (provider.config.privateKey || '').replace(/\\n/g, '\n')
        const key = await importPKCS8(pem, 'RS256')
        await new SignJWT({ aud: 'jitsi', iss: 'chat', sub: provider.config.appId, room: 'connection-test' })
          .setProtectedHeader({ alg: 'RS256', kid: provider.config.kid, typ: 'JWT' })
          .setIssuedAt()
          .setExpirationTime('5m')
          .sign(key)
        return { ok: true, message: 'JaaS private key and JWT signing are valid' }
      }
      if (!provider.config.domain) return { ok: false, message: 'Jitsi domain is missing' }
      return { ok: true, message: `Self-hosted Jitsi domain: ${provider.config.domain}` }
    }

    if (providerKey === 'agora') {
      const appId = (provider.config.appId || '').trim()
      const appCertificate = (provider.config.appCertificate || '').trim()
      if (!appId || !appCertificate) {
        return {
          ok: false,
          message: 'Agora requires both an App ID and App Certificate.',
        }
      }
      const { RtcRole, RtcTokenBuilder } = await import('agora-token')
      const token = RtcTokenBuilder.buildTokenWithUid(
        appId,
        appCertificate,
        'connection_test_channel',
        100001,
        RtcRole.PUBLISHER,
        300,
        300
      )
      if (!token) {
        return { ok: false, message: 'Agora token generation returned an empty token.' }
      }
      return {
        ok: true,
        message: 'Agora App ID and App Certificate are valid; RTC token generation succeeded.' + disabledNote,
      }
    }

    if (providerKey === 'hundredms') {
      const host = (provider.config.apiHost || 'api.100ms.live')
        .trim()
        .replace(/^https?:\/\//, '')
        .replace(/\/+$/, '')
      const res = await fetch(`https://${host}/v2/templates?limit=100`, {
        headers: { Authorization: `Bearer ${provider.config.managementToken}` },
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => null)) as
        | { data?: Array<{ id?: string; name?: string }>; message?: string; error?: string }
        | null
      if (!res.ok) {
        return {
          ok: false,
          message:
            json?.message ??
            json?.error ??
            (res.status === 401
              ? '100ms rejected the management token (401). Copy a fresh Management token from the dashboard.'
              : `100ms API failed (${res.status})`),
        }
      }
      const templates = json?.data ?? []
      const found = templates.some((t) => t.id === provider.config.templateId)
      const hasKeys = Boolean(provider.config.appAccessKey && provider.config.appSecret)
      if (hasKeys) {
        // Signing is local, so this validates the access key/secret pair without
        // creating a room or consuming minutes.
        const { SignJWT } = await import('jose')
        await new SignJWT({
          access_key: provider.config.appAccessKey,
          room_id: 'connection-test',
          user_id: 'connection-test',
          role: provider.config.doctorRole || 'host',
          type: 'app',
          version: 2,
        })
          .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
          .setIssuedAt()
          .setExpirationTime('5m')
          .sign(new TextEncoder().encode(provider.config.appSecret))
      }
      return {
        ok: true,
        message: !found
          ? 'Management token is valid, but the template ID was not found in this account'
          : hasKeys
            ? 'Management token and template are valid; app access key signs participant tokens'
            : 'Management token and template are valid, but the app access key/secret are missing — participant tokens cannot be signed',
      }
    }

    if (providerKey === 'zego') {
      const appId = Number(provider.config.appId)
      const secret = (provider.config.serverSecret || '').trim()
      if (!Number.isInteger(appId) || appId <= 0 || secret.length !== 32) {
        return {
          ok: false,
          message: 'ZegoCloud requires a valid numeric App ID and a 32-character Server Secret.',
        }
      }
      const { generateZegoToken04 } = await import('@/lib/zego-token')
      generateZegoToken04({
        appId,
        userId: 'connection_test',
        serverSecret: secret,
        effectiveTimeInSeconds: 300,
        roomId: 'connection_test_room',
      })
      return {
        ok: true,
        message: 'ZegoCloud App ID and Server Secret are valid; Token04 generation succeeded.' + disabledNote,
      }
    }

    return { ok: false, message: 'Unknown provider' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Connection test failed' }
  }
}
