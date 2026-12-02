/**
 * Shared validation for the health-package admin endpoints
 * (`/api/health-packages*`), mirroring the legacy `/admin/packages` shapes.
 */

export type PackageServiceInput = { serviceName: string; serviceDescription?: string | null }

/**
 * Accepts the services payload in both shapes the legacy endpoint took:
 * a JSON array under `services`, or FormData `services[i][serviceName]` /
 * `services[i][serviceDescription]` fields (what the Vite drawer sends).
 */
export function parseServices(form: FormData): PackageServiceInput[] {
  const out: PackageServiceInput[] = []
  const raw = form.get('services')
  if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        for (const s of parsed) {
          const rec = s as Record<string, unknown>
          const name = typeof rec?.serviceName === 'string' ? rec.serviceName.trim() : ''
          if (name) {
            out.push({
              serviceName: name.slice(0, 255),
              serviceDescription:
                typeof rec?.serviceDescription === 'string' && rec.serviceDescription.trim() !== ''
                  ? rec.serviceDescription.trim()
                  : null,
            })
          }
        }
        return out.slice(0, 100)
      }
    } catch {
      /* fall through to FormData-style parsing */
    }
  }
  let i = 0
  for (;;) {
    const nameRaw = form.get(`services[${i}][serviceName]`)
    if (nameRaw === null) break
    const name = String(nameRaw).trim()
    if (name) {
      const descRaw = form.get(`services[${i}][serviceDescription]`)
      const desc = descRaw === null ? '' : String(descRaw).trim()
      out.push({ serviceName: name.slice(0, 255), serviceDescription: desc === '' ? null : desc })
    }
    i++
    if (i > 200) break
  }
  return out.slice(0, 100)
}

export function parsePrice(value: FormDataEntryValue | null): number | null | { error: string } {
  if (value === null || String(value).trim() === '') return null
  const n = Number(String(value).trim())
  if (!Number.isFinite(n) || n < 0) return { error: 'Price must be a non-negative number' }
  return Math.round(n * 100) / 100
}

export function parseActive(value: FormDataEntryValue | null): number | undefined | { error: string } {
  if (value === null || String(value).trim() === '') return undefined
  const s = String(value).trim().toLowerCase()
  if (['1', 'true', 'y', 'yes', 'active'].includes(s)) return 1
  if (['0', 'false', 'n', 'no', 'inactive'].includes(s)) return 0
  return { error: 'Status must be active or inactive' }
}
