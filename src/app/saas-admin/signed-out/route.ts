import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { COOKIE_NAME } from '@/lib/dal'
import { SAAS_ADMIN_LOGIN_PATH } from '@/lib/session-scope'

/**
 * `GET /saas-admin/signed-out` - clear the session cookie, then go to the
 * portal login page.
 *
 * A route handler rather than a redirect from the layout, because clearing a
 * cookie is a Server Action / Route Handler operation: a Server Component can
 * read `cookies()` but not write it.
 *
 * It exists to break one specific loop. If an operator's account is disabled
 * while they hold a session, `src/proxy.ts` still sees a validly-signed
 * super-admin cookie and lets them into `/saas-admin`; the layout then notices
 * the account is no longer active and needs to send them somewhere that is not
 * the login page (which the proxy would bounce straight back). Landing here
 * drops the cookie first, so the next request starts clean.
 */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(
    new URL(SAAS_ADMIN_LOGIN_PATH, request.url)
  )
  response.cookies.delete(COOKIE_NAME)
  return response
}
