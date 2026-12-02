// Creates the first platform super-admin account for the /saas-admin portal.
//
// Run:
//   node --env-file=.env scripts/seed-superadmin.mts <username> <password> [email] [fullName]
//
// The password is taken from argv or SAAS_SUPERADMIN_PASSWORD and is never
// stored anywhere but the bcrypt hash. There is deliberately no default and no
// "reset to a known value" path in this file: a committed default password on
// the one door that can read every hospital's data is how platforms get breached.
//
// Usage notes:
// - Re-running with an existing username does NOT overwrite the password. It
//   reports the existing account and exits 0, so a second operator cannot
//   silently take over the first one's credentials. Use --reset-password to
//   change one on purpose (and confirm the username out loud first).
// - Password minimum is 12 characters, above the 8 used for hospital accounts:
//   this account is worth more to an attacker.

import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const MIN_PASSWORD = 12
const BCRYPT_ROUNDS = 12

type Args = {
  username: string
  password: string
  email: string | null
  fullName: string | null
  resetPassword: boolean
}

function parseArgs(argv: string[]): Args | null {
  const positional = argv.filter((a) => a !== '--reset-password')
  const resetPassword = argv.includes('--reset-password')

  const username = positional[0]?.trim()
  const password = positional[1] ?? process.env.SAAS_SUPERADMIN_PASSWORD

  if (!username || !password) {
    console.error(
      'Usage: node --env-file=.env scripts/seed-superadmin.mts <username> <password> [email] [fullName] [--reset-password]'
    )
    return null
  }

  if (username.length > 50) {
    console.error('Username must be 50 characters or fewer (saas_superadmin.username)')
    return null
  }

  if (password.length < MIN_PASSWORD) {
    console.error(
      `Password must be at least ${MIN_PASSWORD} characters. This account has read access to every tenant, so it gets a longer password than a hospital user.`
    )
    return null
  }

  return {
    username,
    password,
    email: positional[2]?.trim() || null,
    fullName: positional[3]?.trim() || null,
    resetPassword,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args) process.exit(1)

  const existing = await prisma.saas_superadmin.findFirst({
    where: { username: { equals: args.username, mode: 'insensitive' } },
    select: { id: true, username: true, role: true, status: true },
  })

  if (existing) {
    if (!args.resetPassword) {
      console.log(`Super-admin "${existing.username}" already exists (id ${existing.id}, role ${existing.role}, ${existing.status}).`)
      console.log('Password left untouched. Re-run with --reset-password to change it deliberately.')
      return
    }

    const passwordHash = await bcrypt.hash(args.password, BCRYPT_ROUNDS)
    await prisma.saas_superadmin.update({
      where: { id: existing.id },
      data: { passwordHash, updatedAt: new Date() },
    })
    console.log(`Password reset for super-admin "${existing.username}" (id ${existing.id}).`)
    return
  }

  const passwordHash = await bcrypt.hash(args.password, BCRYPT_ROUNDS)

  const created = await prisma.saas_superadmin.create({
    data: {
      username: args.username,
      passwordHash,
      email: args.email,
      fullName: args.fullName,
      role: 'superadmin',
      status: 'active',
    },
    select: { id: true, username: true, role: true, status: true },
  })

  console.log(`Super-admin created: id ${created.id}, username "${created.username}", role ${created.role}, status ${created.status}`)
  console.log('Sign in at /saas-admin/login')
  console.log('Next: set twoFactorEnabled + twoFactorSecret, and pin allowedIp to the office/VPN.')
}

main()
  .catch((err) => {
    console.error('seed-superadmin failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
