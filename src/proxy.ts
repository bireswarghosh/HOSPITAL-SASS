import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { jwtVerify } from 'jose'
import {
  SESSION_SCOPE_SUPERADMIN,
  SAAS_ADMIN_LOGIN_PATH,
  SAAS_ADMIN_PREFIX,
  isSaasAdminPath,
} from '@/lib/session-scope'

const publicPaths = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/v',
  '/hospital-registration',
  '/patient-login',
  '/patient',
  '/doctor-login',
  '/doctor-signin',
  '/doctor-portal',
  // Token-gated Agora call page used by the doctor panel. The short-lived RTC
  // token in the query string is the credential; the page renders no hospital
  // data and does not expose any tenant API.
  '/video/agora',
]
const apiPublicPaths = [
  '/api/auth/login',
  '/api/auth/2fa',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/public',
  // The platform sign-in endpoints are public by virtue of their own handler
  // logic (a wrong credential is a 401, not a redirect). Listed here for
  // symmetry with the hospital pair; the matcher below skips /api entirely, so
  // in practice this entry is documentation rather than behaviour.
  '/api/saas/auth/login',
  '/api/saas/auth/2fa',
]

/**
 * The platform portal's own login page is public - it is the front door, so it
 * cannot require the session it exists to obtain. The rest of the prefix is not
 * in this list and is handled by `guardSaasAdmin`.
 */
const saasAdminPublicPaths = [SAAS_ADMIN_LOGIN_PATH]

function isPublicPath(pathname: string): boolean {
  if (publicPaths.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return true
  }
  if (saasAdminPublicPaths.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return true
  }
  if (
    apiPublicPaths.some(
      (p) => pathname === p || pathname.startsWith(p + '/')
    )
  ) {
    return true
  }
  return false
}

type SessionScopeClaim = { scope?: string }

/**
 * Read just the `scope` claim out of the session cookie.
 *
 * The signature is verified - a cookie is attacker-controlled input, and
 * skipping verification would make `scope` a value anyone can set by editing
 * their own cookie. Returns null for missing, malformed, expired or
 * wrong-signed cookies, which is the same "no session" answer for all of them.
 *
 * The secret is read from `process.env` rather than `@/lib/env`, because that
 * module is `server-only` and proxy cannot import it.
 */
async function readSessionScope(token: string | undefined): Promise<string | null> {
  if (!token) return null
  const secret = process.env.SESSION_SECRET
  if (!secret) return null
  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ['HS256'] }
    )
    const scope = (payload as SessionScopeClaim).scope
    return typeof scope === 'string' ? scope : null
  } catch {
    return null
  }
}

/**
 * Gate everything under `/saas-admin` except its login page.
 *
 * Three outcomes, and the third is the one that matters:
 *
 * - no session            -> the portal login page
 * - a hospital session    -> `/login`, because that identity has no business in
 *                            the console. Redirecting it to the portal login
 *                            instead would be a loop (portal login, no
 *                            platform session, back to portal login).
 * - a platform session    -> through
 *
 * The page under `/saas-admin` re-checks the same thing server-side before
 * rendering. This gate exists so an unauthenticated visitor gets a redirect
 * rather than a rendered shell; it is not the only check, because proxy runs
 * before render and cannot know which data a page will load.
 */
async function guardSaasAdmin(
  request: NextRequest,
  sessionCookie: string | undefined
): Promise<NextResponse | null> {
  const scope = await readSessionScope(sessionCookie)

  if (scope === SESSION_SCOPE_SUPERADMIN) return null

  if (scope === null) {
    return NextResponse.redirect(new URL(SAAS_ADMIN_LOGIN_PATH, request.url))
  }

  return NextResponse.redirect(new URL('/login', request.url))
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname === '/favicon.ico') return NextResponse.next()

  // Redirect mixed-case /Saas-admin/... URLs to lowercase /saas-admin/... so
  // users pasting capitalized links never fall through to the hospital /login.
  if (
    pathname.toLowerCase().startsWith(SAAS_ADMIN_PREFIX) &&
    !pathname.startsWith(SAAS_ADMIN_PREFIX)
  ) {
    const lowerUrl = new URL(request.url)
    lowerUrl.pathname = pathname.toLowerCase()
    return NextResponse.redirect(lowerUrl)
  }

  const sessionCookie = request.cookies.get('session')?.value
  const isLoggedIn = Boolean(sessionCookie)

  // The portal is handled before the generic public-path check so that a signed
  // -in operator is moved off the login form instead of being let back onto it.
  if (isSaasAdminPath(pathname)) {
    if (saasAdminPublicPaths.includes(pathname)) {
      const scope = await readSessionScope(sessionCookie)
      if (scope === SESSION_SCOPE_SUPERADMIN) {
        return NextResponse.redirect(
          new URL(SAAS_ADMIN_PREFIX, request.url)
        )
      }
      return NextResponse.next()
    }
    return (await guardSaasAdmin(request, sessionCookie)) ?? NextResponse.next()
  }

  if (isPublicPath(pathname)) {
    // A platform operator who walks into a hospital URL is not asked to sign in
    // as a hospital user. `/login` would render a form that can only fail, so
    // they are sent to the console they actually hold a session for. This is a
    // convenience, not a security boundary: the hospital layouts reject the
    // session server-side either way, because `getHospitalSession` refuses a
    // platform id and `getTenant` returns null.
    const scope = await readSessionScope(sessionCookie)
    if (scope === SESSION_SCOPE_SUPERADMIN) {
      return NextResponse.redirect(new URL(SAAS_ADMIN_PREFIX, request.url))
    }
    return NextResponse.next()
  }

  if (!isLoggedIn) {
    const loginUrl = new URL('/login', request.url)
    const t = request.nextUrl.searchParams.get('t')
    if (t) {
      loginUrl.searchParams.set('from', pathname)
      loginUrl.searchParams.set('t', t)
    } else if (pathname !== '/login') {
      loginUrl.searchParams.set('from', pathname)
    }
    return NextResponse.redirect(loginUrl)
  }

  // Signed in, but as a platform operator rather than a hospital user. The
  // hospital app has nothing to show them and no route under it can resolve a
  // tenant for them, so send them to the console rather than rendering a shell
  // whose every panel would come back empty or 401.
  if (await readSessionScope(sessionCookie) === SESSION_SCOPE_SUPERADMIN) {
    return NextResponse.redirect(new URL(SAAS_ADMIN_PREFIX, request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Run on all routes except static assets:
     * - api (route handlers handle their own auth)
     * - _next (framework internals: static/image assets AND the HMR
     *   websocket `/_next/hmr`. Intercepting it returns a login redirect
     *   instead of a websocket upgrade, which breaks hot reload with
     *   `ERR_INVALID_HTTP_RESPONSE`.)
     * - assets (public branding: hospital logos, favicon, print images)
     * - favicon.ico, sitemap.xml, robots.txt (metadata)
     *
     * `assets` is public on purpose. The hospital logos under /assets are
     * branding, not records, and the legacy app served them from `public/`
     * with no session. They are also needed where no cookie is sent: the login
     * screen, a print/PDF render, and a browser tab whose session has expired -
     * all of which would otherwise be handed an HTML login page instead of a
     * PNG. The hospital *details* (address, phone, email) are not in here; they
     * come from /api/hospital-settings, which requires a session.
     *
     * Because /api is excluded, EVERY route handler under /api is responsible
     * for its own authentication and tenant scoping. There is no net behind it.
     */
    '/((?!api|_next|assets|uploads|favicon.ico|sitemap.xml|robots.txt|sw.js|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*)',
  ],
}
