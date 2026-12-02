/* eslint-disable @typescript-eslint/no-explicit-any */
import 'server-only'
import { cert, deleteApp, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import { prisma } from '@/lib/prisma'

export const DEFAULT_DATABASE_URL = 'https://lords-user-default-rtdb.firebaseio.com'

type ServiceAccount = {
  project_id: string
  client_email: string
  private_key: string
  private_key_id?: string
  [key: string]: unknown
}

type FirebaseRow = {
  id: number
  hospital_id: number | null
  project_id: string
  client_email: string
  database_url: string | null
  service_account_json: string
  is_active: number | null
  created_at: Date | null
  updated_at: Date | null
}

/** Latest active credentials row for a hospital. */
export async function findFirebaseSettings(hospitalId: number): Promise<FirebaseRow | null> {
  return (await (prisma as any).firebase_settings.findFirst({
    where: { hospital_id: hospitalId, is_active: 1 },
    orderBy: { id: 'desc' },
  })) as FirebaseRow | null
}

function parseServiceAccount(raw: unknown): ServiceAccount {
  let parsed: any = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error('Invalid Firebase Service Account JSON. Could not parse JSON.')
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid Firebase Service Account JSON.')
  }
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(
      'Invalid Firebase Service Account JSON. Missing project_id, client_email, or private_key.'
    )
  }
  return parsed as ServiceAccount
}

function credsFromRow(row: FirebaseRow): ServiceAccount {
  return parseServiceAccount(row.service_account_json)
}

function envCredentials(): ServiceAccount | null {
  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!projectId || !clientEmail || !privateKey) return null
  return { project_id: projectId, client_email: clientEmail, private_key: privateKey }
}

function appCredential(account: ServiceAccount) {
  return cert({
    projectId: account.project_id,
    clientEmail: account.client_email,
    privateKey: account.private_key,
  })
}

/** Initialize a short-lived named app so the shared default app is untouched. */
function withTemporaryApp<T>(
  account: ServiceAccount,
  databaseURL: string,
  fn: (app: ReturnType<typeof initializeApp>) => Promise<T>
): Promise<T> {
  const name = `firebase-settings-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const app = initializeApp(
    {
      credential: appCredential(account),
      databaseURL: databaseURL || DEFAULT_DATABASE_URL,
    },
    name
  )
  return fn(app).finally(async () => {
    try {
      await deleteApp(app)
    } catch {
      // ignore cleanup failures
    }
  })
}

async function countTokens(hospitalId: number) {
  const [patients, doctors, devices] = await Promise.all([
    prisma
      .$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS c FROM appointment_booking_app_patient
          WHERE hospital_id = $1 AND fcm_token IS NOT NULL AND LENGTH(fcm_token) > 10`,
        hospitalId
      )
      .catch(() => [{ c: 0 }]),
    prisma
      .$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS c FROM doctormaster
          WHERE hospital_id = $1 AND fcm_token IS NOT NULL AND LENGTH(fcm_token) > 10`,
        hospitalId
      )
      .catch(() => [{ c: 0 }]),
    prisma
      .$queryRawUnsafe<any[]>(
        `SELECT COUNT(*)::int AS c FROM appointment_booking_app_patient_device
          WHERE hospital_id = $1 AND "fcmToken" IS NOT NULL AND LENGTH("fcmToken") > 10`,
        hospitalId
      )
      .catch(() => [{ c: 0 }]),
  ])
  return {
    patientTokensCount: Number(patients?.[0]?.c || 0),
    doctorTokensCount: Number(doctors?.[0]?.c || 0),
    deviceTokensCount: Number(devices?.[0]?.c || 0),
  }
}

/** Status payload consumed by the `/firebase-settings` screen. */
export async function getFirebaseStatus(hospitalId: number) {
  const row = await findFirebaseSettings(hospitalId)
  const account = row ? credsFromRow(row) : envCredentials()
  const configured = Boolean(account?.project_id && account?.client_email && account?.private_key)
  const counts = await countTokens(hospitalId)

  let fileSize = '0 KB'
  if (row?.service_account_json) {
    fileSize = `${(Buffer.byteLength(row.service_account_json, 'utf8') / 1024).toFixed(1)} KB`
  }

  return {
    configured,
    projectId: account?.project_id || 'Not configured',
    clientEmail: account?.client_email || 'Not configured',
    privateKeyId: account?.private_key_id
      ? String(account.private_key_id).substring(0, 10) + '...'
      : 'N/A',
    databaseURL: row?.database_url || DEFAULT_DATABASE_URL,
    fileName: row ? 'firebase-service-account.json' : 'Not configured',
    fileSize,
    lastModified: row?.updated_at || null,
    appsCount: 0,
    activeApp: null,
    ...counts,
    totalActiveTokens: counts.patientTokensCount + counts.doctorTokensCount,
  }
}

/**
 * Validate and persist service-account credentials for a hospital.
 * Initialising (and immediately deleting) a named app verifies that the key
 * parses and that the credential object is well formed.
 */
export async function saveFirebaseCredentials(
  hospitalId: number,
  credentialsData: unknown,
  databaseURL: string = DEFAULT_DATABASE_URL
) {
  const account = parseServiceAccount(credentialsData)

  await withTemporaryApp(account, databaseURL, async () => true)

  const existing = await (prisma as any).firebase_settings.findFirst({
    where: { hospital_id: hospitalId },
    orderBy: { id: 'desc' },
  })

  const data = {
    project_id: account.project_id,
    client_email: account.client_email,
    database_url: databaseURL || DEFAULT_DATABASE_URL,
    service_account_json: JSON.stringify(account),
    is_active: 1,
    updated_at: new Date(),
  }

  if (existing) {
    await (prisma as any).firebase_settings.update({ where: { id: existing.id }, data })
  } else {
    await (prisma as any).firebase_settings.create({
      data: { ...data, hospital_id: hospitalId },
    })
  }

  return getFirebaseStatus(hospitalId)
}

/**
 * Send a single test push. When `dryRun` is true Firebase validates the
 * message and credentials without delivering to a device.
 */
export async function testPushNotification(
  hospitalId: number,
  token: string,
  dryRun = false
) {
  if (!token) throw new Error('Test FCM registration token is required')

  const row = await findFirebaseSettings(hospitalId)
  const account = row ? credsFromRow(row) : envCredentials()
  if (!account) {
    throw new Error(
      'Firebase credentials are not configured. Upload a service account JSON and save first.'
    )
  }

  return withTemporaryApp(account, row?.database_url || DEFAULT_DATABASE_URL, async (app) => {
    const message = {
      token: token.trim(),
      notification: {
        title: 'Lords Health Care Test Alert 🏥',
        body: 'Your Firebase Push Notification system is connected and working perfectly!',
      },
      data: {
        type: 'TEST_ALERT',
        module: 'system',
        timestamp: String(Date.now()),
        click_action: 'FLUTTER_NOTIFICATION_CLICK',
      },
    }
    const messageId = await getMessaging(app).send(message, dryRun)
    return { success: true, messageId, dryRun }
  })
}
