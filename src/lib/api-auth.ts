export type ApiAuthKind = 'session' | 'device-radiology' | 'device-lab' | 'public'

export type ApiAuthInfo = {
  kind: ApiAuthKind
  label: string
  badgeClass: string
  description: string
  cookie: boolean
  headerName?: string
  headerExample?: string
}

/**
 * Authentication metadata for one API endpoint. Device API endpoints are
 * detected by their public paths because they authenticate with a generated
 * device key, not the hospital session cookie.
 */
export function getApiAuth(pathname: string, authenticated: boolean): ApiAuthInfo {
  if (pathname === '/api/imaging/dicom/stow') {
    return {
      kind: 'device-radiology',
      label: 'Device API key',
      badgeClass: 'bg-violet-50 text-violet-700 ring-violet-200',
      description: 'Uses the API key generated for a radiology device. Send it in the X-Device-API-Key header.',
      cookie: false,
      headerName: 'X-Device-API-Key',
      headerExample: 'img_your_device_api_key',
    }
  }

  if (pathname === '/api/lab/device-results') {
    return {
      kind: 'device-lab',
      label: 'Device API key',
      badgeClass: 'bg-teal-50 text-teal-700 ring-teal-200',
      description: 'Uses the API key generated for a laboratory analyzer. Send it in the X-Device-API-Key header.',
      cookie: false,
      headerName: 'X-Device-API-Key',
      headerExample: 'lab_your_device_api_key',
    }
  }

  if (!authenticated) {
    return {
      kind: 'public',
      label: 'Public',
      badgeClass: 'bg-slate-100 text-slate-600 ring-slate-200',
      description: 'No authentication required.',
      cookie: false,
    }
  }

  return {
    kind: 'session',
    label: 'Session cookie',
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
    description: 'Uses the httpOnly hospital session cookie created by POST /api/auth/login.',
    cookie: true,
  }
}
