import { NextResponse } from 'next/server'
import { clearStoredTokens } from '@/lib/google-docs'
import { currentUserId } from '@/lib/google-oauth-state'

export const dynamic = 'force-dynamic'

/** Disconnects the stored Google account. */
export async function POST() {
  const userId = await currentUserId()
  if (!userId) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  await clearStoredTokens()
  return NextResponse.json({ success: true, connected: false })
}
