import 'server-only'

const requiredEnv = ['DATABASE_URL', 'SESSION_SECRET', 'JWT_SECRET'] as const

function assertEnv() {
  for (const key of requiredEnv) {
    if (!process.env[key]) {
      throw new Error(`Missing required environment variable: ${key}`)
    }
  }
}

assertEnv()

export const env = {
  databaseUrl: process.env.DATABASE_URL!,
  sessionSecret: process.env.SESSION_SECRET!,
  jwtSecret: process.env.JWT_SECRET!,
  appUrl: process.env.APP_URL ?? 'http://localhost:3000',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction: process.env.NODE_ENV === 'production',
  /** Shared secret for Vercel cron -> /api/cron/monitoring-collect (Bearer auth). */
  cronSecret: process.env.CRON_SECRET ?? '',
} as const