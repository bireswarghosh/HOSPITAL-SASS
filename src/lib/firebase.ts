/* eslint-disable @typescript-eslint/no-explicit-any, import/no-anonymous-default-export */
import 'server-only'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import { prisma } from '@/lib/prisma'

let initialized = false

const initFirebase = async () => {
  if (initialized) return
  try {
    let projectId = process.env.FIREBASE_PROJECT_ID
    let clientEmail = process.env.FIREBASE_CLIENT_EMAIL
    let privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')

    // Fall back to the credentials saved from the Firebase Settings screen.
    // The SaaS deployment has no writable credential file, so PostgreSQL is
    // the source of truth when the environment has no Firebase variables.
    if (!projectId || !clientEmail || !privateKey) {
      try {
        const row = await (prisma as any).firebase_settings.findFirst({
          where: { is_active: 1 },
          orderBy: { id: 'desc' },
        })
        if (row?.service_account_json) {
          const parsed = JSON.parse(row.service_account_json)
          projectId = parsed.project_id
          clientEmail = parsed.client_email
          privateKey = parsed.private_key
        }
      } catch (dbErr) {
        console.warn('[Firebase] settings lookup warning:', (dbErr as Error).message)
      }
    }

    if (projectId && clientEmail && privateKey) {
      if (getApps().length === 0) {
        initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        })
      }
      initialized = true
    }
  } catch (err) {
    console.warn('[Firebase] init warning:', (err as Error).message)
  }
}

export const sendPushNotification = async (
  token: string,
  title: string,
  body: string,
  data: Record<string, string> = {},
) => {
  await initFirebase()
  if (getApps().length === 0) return null
  try {
    const message = {
      token,
      notification: { title, body },
      data,
      android: { priority: 'high' as const },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            contentAvailable: true,
          },
        },
      },
    }
    const res = await getMessaging().send(message)
    return res
  } catch (err) {
    console.warn('[Firebase] push warning:', (err as Error).message)
    return null
  }
}

export default { sendPushNotification }
