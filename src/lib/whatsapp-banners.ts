import 'server-only'

import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * Banner storage for the Broadcast Banner Hub.
 *
 * There is no `banner` / `gallery` model in the schema, and adding one would
 * migrate a table the broadcast feature alone reads. Banners are therefore kept
 * in a small JSON file under `.data/`, keyed by hospital so one tenant never
 * sees another's uploads. This survives restarts on a long-running Node server
 * (which is how this app is deployed) and is the smallest thing that makes the
 * hub persistent instead of in-memory.
 *
 * `GALLERY_PRESETS` are bundled stock banners so the picker is never empty
 * before anyone uploads anything.
 */

export type BannerRecord = {
  id: string
  name: string
  image: string
  category: string
  is_active: boolean
  usage_count: number
  click_count: number
  created_at: string
}

const STORE_DIR = path.join(process.cwd(), '.data')
const STORE_FILE = path.join(STORE_DIR, 'whatsapp-banners.json')

type BannerStore = Record<string, BannerRecord[]>

async function readStore(): Promise<BannerStore> {
  try {
    const raw = await fs.readFile(STORE_FILE, 'utf8')
    const parsed = JSON.parse(raw) as BannerStore
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

async function writeStore(store: BannerStore): Promise<void> {
  await fs.mkdir(STORE_DIR, { recursive: true })
  await fs.writeFile(STORE_FILE, JSON.stringify(store, null, 2), 'utf8')
}

export async function listBanners(hospitalId: number): Promise<BannerRecord[]> {
  const store = await readStore()
  return store[String(hospitalId)] ?? []
}

export async function addBanner(
  hospitalId: number,
  input: { name: string; image: string; category?: string }
): Promise<BannerRecord> {
  const store = await readStore()
  const key = String(hospitalId)
  const record: BannerRecord = {
    id: randomUUID(),
    name: input.name.trim() || 'Untitled banner',
    image: input.image,
    category: (input.category || 'uploads').trim(),
    is_active: true,
    usage_count: 0,
    click_count: 0,
    created_at: new Date().toISOString(),
  }
  store[key] = [record, ...(store[key] ?? [])]
  await writeStore(store)
  return record
}

export async function deleteBanner(hospitalId: number, id: string): Promise<boolean> {
  const store = await readStore()
  const key = String(hospitalId)
  const current = store[key] ?? []
  const next = current.filter((banner) => banner.id !== id)
  if (next.length === current.length) return false
  store[key] = next
  await writeStore(store)
  return true
}

/**
 * The single "global" broadcast banner a tenant falls back to when a campaign
 * has no graphic of its own. Kept in its own tiny file rather than reusing the
 * gallery list, because it is one value per hospital, not a collection, and
 * setting it must not append a duplicate gallery entry.
 */
export type GlobalBanner = { url: string; name: string; updated_at: string | null }

const GLOBAL_FILE = path.join(STORE_DIR, 'whatsapp-global-banner.json')

export async function getGlobalBanner(hospitalId: number): Promise<GlobalBanner> {
  try {
    const raw = await fs.readFile(GLOBAL_FILE, 'utf8')
    const parsed = JSON.parse(raw) as Record<string, GlobalBanner>
    return parsed[String(hospitalId)] ?? { url: '', name: '', updated_at: null }
  } catch {
    return { url: '', name: '', updated_at: null }
  }
}

export async function setGlobalBanner(
  hospitalId: number,
  input: { url: string; name?: string }
): Promise<GlobalBanner> {
  let store: Record<string, GlobalBanner> = {}
  try {
    store = JSON.parse(await fs.readFile(GLOBAL_FILE, 'utf8')) as Record<string, GlobalBanner>
  } catch {
    store = {}
  }
  const value: GlobalBanner = {
    url: input.url,
    name: input.name?.trim() || '',
    updated_at: new Date().toISOString(),
  }
  store[String(hospitalId)] = value
  await fs.mkdir(STORE_DIR, { recursive: true })
  await fs.writeFile(GLOBAL_FILE, JSON.stringify(store, null, 2), 'utf8')
  return value
}

/** Bundled stock banners, offered alongside a tenant's own uploads. */
export const GALLERY_PRESETS: BannerRecord[] = [
  { id: 'preset_diwali', name: 'Diwali', image: 'https://images.unsplash.com/photo-1564810169102-6147b2380d4c?w=1000', category: 'festivals' },
  { id: 'preset_holi', name: 'Holi', image: 'https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?w=1000', category: 'festivals' },
  { id: 'preset_christmas', name: 'Christmas', image: 'https://images.unsplash.com/photo-1512389081402-2c16b0a06a7f?w=1000', category: 'festivals' },
  { id: 'preset_newyear', name: 'New Year', image: 'https://images.unsplash.com/photo-1465101178521-c1a9136a3b99?w=1000', category: 'festivals' },
  { id: 'preset_republic', name: 'Republic Day', image: 'https://images.unsplash.com/photo-1516434438705-7545f73ed725?w=1000', category: 'festivals' },
  { id: 'preset_health', name: 'Health Check-up Camp', image: 'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?w=1000', category: 'health-campaigns' },
  { id: 'preset_cardiac', name: 'Cardiac Screening', image: 'https://images.unsplash.com/photo-1628348070889-cb656235b4eb?w=1000', category: 'health-campaigns' },
  { id: 'preset_offer', name: 'Check-up Offer', image: 'https://images.unsplash.com/photo-1579154204601-01588f351e67?w=1000', category: 'promotions' },
].map((preset) => ({
  ...preset,
  is_active: true,
  usage_count: 0,
  click_count: 0,
  created_at: new Date(0).toISOString(),
}))
