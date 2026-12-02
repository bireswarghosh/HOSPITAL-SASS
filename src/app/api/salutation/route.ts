import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  // salutation model is @@ignore in Prisma (no unique id) -> use raw query
  const data = await prisma.$queryRawUnsafe(`SELECT * FROM salutation ORDER BY "SalutationId" ASC`)
  return NextResponse.json({ success: true, data })
}
