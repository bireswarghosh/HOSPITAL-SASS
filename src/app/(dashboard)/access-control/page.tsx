'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertCircle,
  BadgeCheck,
  BedDouble,
  BrainCircuit,
  CalendarCheck,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Crown,
  FileBarChart,
  FileText,
  Fingerprint,
  FlaskConical,
  FolderLock,
  FolderOpen,
  Gauge,
  Info,
  Layers,
  LayoutGrid,
  Lock,
  Megaphone,
  MessagesSquare,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShieldHalf,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  TestTube2,
  Trash2,
  Pencil,
  Eye,
  UserCircle,
  Users,
  Zap,
} from 'lucide-react'
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_USER_PERMISSIONS,
  PERMISSION_SECTIONS,
  type PermissionItem,
  type PermissionNode,
  ancestorKeys,
  buildPermissionTree,
  descendantKeys,
  filterSections,
  hasRevokedAncestor,
  isGranted,
} from '@/lib/permission-catalogue'

type PermissionState = Record<string, boolean | string[]>

type UserRow = {
  UserId: number
  UserName: string | null
  Active: string | null
  Admin: number | null
}

const CATEGORY_ICONS: Record<string, typeof Gauge> = {
  'Dashboard Sections': Gauge,
  'Outdoor (OPD)': Stethoscope,
  'Outdoor Master': SlidersHorizontal,
  'Outdoor Report': FileBarChart,
  'Indoor (IPD)': BedDouble,
  'Indoor Master': Layers,
  'Indoor Report': FileText,
  Diagnosis: TestTube2,
  'Diagnosis Master': FlaskConical,
  'Diagnosis Report': Activity,
  'Booking App': CalendarCheck,
  'Doctor Section': Users,
  Marketing: Megaphone,
  'MRD Documents': FolderLock,
  'AI Features': BrainCircuit,
  'WhatsApp API': MessagesSquare,
  'Admin Setting & Logs': Settings,
}

const CATEGORY_GRADIENTS: Record<string, string> = {
  'Dashboard Sections': 'from-sky-400 to-blue-600 shadow-sky-500/30',
  'Outdoor (OPD)': 'from-emerald-400 to-teal-600 shadow-emerald-500/30',
  'Outdoor Master': 'from-indigo-400 to-violet-600 shadow-indigo-500/30',
  'Outdoor Report': 'from-amber-400 to-orange-500 shadow-amber-500/30',
  'Indoor (IPD)': 'from-cyan-400 to-sky-600 shadow-cyan-500/30',
  'Indoor Master': 'from-violet-400 to-purple-600 shadow-violet-500/30',
  'Indoor Report': 'from-pink-400 to-rose-600 shadow-pink-500/30',
  Diagnosis: 'from-teal-400 to-emerald-600 shadow-teal-500/30',
  'Diagnosis Master': 'from-purple-400 to-fuchsia-600 shadow-purple-500/30',
  'Diagnosis Report': 'from-rose-400 to-red-500 shadow-rose-500/30',
  'Booking App': 'from-sky-400 to-indigo-500 shadow-sky-500/30',
  'Doctor Section': 'from-emerald-400 to-cyan-600 shadow-emerald-500/30',
  Marketing: 'from-orange-400 to-amber-500 shadow-orange-500/30',
  'MRD Documents': 'from-rose-400 to-pink-600 shadow-rose-500/30',
  'AI Features': 'from-violet-500 to-indigo-600 shadow-violet-500/30',
  'WhatsApp API': 'from-green-400 to-emerald-600 shadow-green-500/30',
  'Admin Setting & Logs': 'from-slate-500 to-slate-800 shadow-slate-500/30',
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-sky-500 to-cyan-500',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-pink-500 to-rose-600',
  'from-violet-500 to-fuchsia-600',
  'from-cyan-500 to-blue-600',
  'from-teal-500 to-green-600',
]

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function avatarGradient(id: number) {
  return AVATAR_GRADIENTS[Math.abs(id) % AVATAR_GRADIENTS.length]
}

function nodeIcon(item: PermissionItem, hasChildren: boolean) {
  const label = item.label.toLowerCase()

  if (label.startsWith('action:')) {
    if (label.includes('delete')) return <Trash2 className="h-3.5 w-3.5" />
    if (label.includes('add') || label.includes('create')) return <Plus className="h-3.5 w-3.5" />
    if (label.includes('edit')) return <Pencil className="h-3.5 w-3.5" />
    if (label.includes('view')) return <Eye className="h-3.5 w-3.5" />
    if (label.includes('print') || label.includes('receipt') || label.includes('bill'))
      return <Printer className="h-3.5 w-3.5" />
    if (label.includes('whatsapp') || label.includes('send')) return <Send className="h-3.5 w-3.5" />
    if (label.includes('search') || label.includes('filter')) return <Search className="h-3.5 w-3.5" />
    return <Zap className="h-3.5 w-3.5" />
  }

  if (hasChildren) return <FolderOpen className="h-3.5 w-3.5" />
  return <FileText className="h-3.5 w-3.5" />
}

function Toggle({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean
  disabled?: boolean
  onChange: () => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onChange}
      className={`group relative h-6 w-11 shrink-0 rounded-full p-0.5 transition-all duration-300 ${
        disabled
          ? 'cursor-not-allowed bg-slate-200'
          : checked
            ? 'bg-gradient-to-r from-emerald-400 to-teal-500 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
            : 'bg-slate-200 hover:bg-slate-300'
      }`}
    >
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-md transition-transform duration-300 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full transition-colors ${
            checked ? 'bg-emerald-500' : 'bg-slate-300'
          }`}
        />
      </span>
    </button>
  )
}

function TreeNode({
  node,
  permissions,
  onPermissionChange,
  depth = 0,
}: {
  node: PermissionNode
  permissions: PermissionState
  onPermissionChange: (key: string) => void
  depth?: number
}) {
  const [isOpen, setIsOpen] = useState(true)
  const hasChildren = node.children.length > 0
  const isAction = node.label.startsWith('Action:')
  const disabled = hasRevokedAncestor(permissions, node.key)
  const checked = isGranted(permissions, node.key)
  const cleanLabel = node.label.replace(/^Action:\s*/, '')
  const grantedChildren = hasChildren
    ? node.children.filter((c) => isGranted(permissions, c.key)).length
    : 0

  return (
    <div className={depth > 0 ? 'ml-4 sm:ml-6' : ''}>
      <div
        className={`group my-1.5 flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 transition-all duration-200 ${
          disabled
            ? 'border-slate-100 bg-slate-50/70 opacity-50'
            : checked
              ? isAction
                ? 'border-emerald-100 bg-gradient-to-r from-emerald-50/60 to-white hover:border-emerald-200 hover:shadow-[0_8px_24px_-12px_rgba(16,185,129,0.4)]'
                : 'border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-white to-white hover:border-indigo-200 hover:shadow-[0_8px_24px_-12px_rgba(99,102,241,0.4)]'
              : 'border-slate-150 bg-white hover:border-slate-300 hover:shadow-[0_8px_24px_-14px_rgba(15,23,42,0.35)]'
        }`}
        style={{ borderColor: undefined }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setIsOpen((v) => !v)}
              aria-label={isOpen ? `Collapse ${node.label}` : `Expand ${node.label}`}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors ${
                checked
                  ? 'bg-indigo-100 text-indigo-600 hover:bg-indigo-200'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-sm transition-transform duration-200 group-hover:scale-105 ${
              isAction
                ? cleanLabel.toLowerCase().includes('delete')
                  ? 'bg-gradient-to-br from-red-400 to-rose-600 text-white shadow-red-500/25'
                  : cleanLabel.toLowerCase().includes('add') ||
                      cleanLabel.toLowerCase().includes('create')
                    ? 'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-emerald-500/25'
                    : cleanLabel.toLowerCase().includes('edit')
                      ? 'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-sky-500/25'
                      : cleanLabel.toLowerCase().includes('view')
                        ? 'bg-gradient-to-br from-cyan-400 to-teal-600 text-white shadow-cyan-500/25'
                        : 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-amber-500/25'
                : checked
                  ? 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-indigo-500/25'
                  : 'bg-slate-100 text-slate-400'
            }`}
          >
            {nodeIcon(node, hasChildren)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`truncate text-[13px] leading-tight ${
                  isAction ? 'font-semibold text-slate-600' : 'font-bold text-slate-900'
                }`}
                title={node.label}
              >
                {cleanLabel}
              </span>
              <span
                className={`hidden shrink-0 rounded-full px-1.5 py-px text-[9px] font-black uppercase tracking-wider sm:inline-block ${
                  isAction ? 'bg-amber-100 text-amber-700' : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                {isAction ? 'Action' : 'Page'}
              </span>
            </div>
            {hasChildren && (
              <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                {grantedChildren}/{node.children.length} enabled
              </p>
            )}
          </div>
          {hasChildren && (
            <div className="hidden h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-slate-100 sm:block">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-500"
                style={{ width: `${node.children.length ? (grantedChildren / node.children.length) * 100 : 0}%` }}
              />
            </div>
          )}
        </div>
        <Toggle
          checked={checked}
          disabled={disabled}
          onChange={() => onPermissionChange(node.key)}
          label={`${cleanLabel} for this user`}
        />
      </div>

      {hasChildren && isOpen && (
        <div className="ml-3 border-l-2 border-dashed border-indigo-100 pl-3 sm:ml-4">
          {node.children.map((child) => (
            <TreeNode
              key={child.key}
              node={child}
              permissions={permissions}
              onPermissionChange={onPermissionChange}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function AccessControlPage() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [selected, setSelected] = useState<UserRow | null>(null)
  const [permissions, setPermissions] = useState<PermissionState>({
    ...DEFAULT_USER_PERMISSIONS,
  })
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [userSearch, setUserSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'on' | 'off'>('all')

  const [canEdit, setCanEdit] = useState(false)
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [loadingPerms, setLoadingPerms] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dirty, setDirty] = useState(false)

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true)
    setError('')
    try {
      const res = await fetch('/api/auth/users').then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to fetch users')
        return
      }
      setUsers(res.data || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to fetch users')
    } finally {
      setLoadingUsers(false)
    }
  }, [])

  useEffect(() => {
    // Initial load only; later refreshes are triggered by the actions below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers()
  }, [fetchUsers])

  const selectUser = useCallback(async (user: UserRow) => {
    setSelected(user)
    setSearchTerm('')
    setStatusFilter('all')
    setNotice('')
    setError('')
    setLoadingPerms(true)
    setDirty(false)

    try {
      const res = await fetch(`/api/auth/users/${user.UserId}/permissions`).then((r) =>
        r.json()
      )
      if (!res.success) {
        setError(res.message || 'Failed to fetch permissions')
        setPermissions({ ...DEFAULT_USER_PERMISSIONS })
        return
      }
      setPermissions({ ...DEFAULT_USER_PERMISSIONS, ...(res.permissions || {}) })
      setCanEdit(Boolean(res.canEdit))
      // Auto-open the first two sections for instant context
      const first = filterSections('').slice(0, 2)
      const seed: Record<string, boolean> = {}
      for (const s of first) seed[s.category] = true
      setExpanded(seed)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to fetch permissions')
      setPermissions({ ...DEFAULT_USER_PERMISSIONS })
    } finally {
      setLoadingPerms(false)
    }
  }, [])

  const handlePermissionChange = useCallback((key: string) => {
    setDirty(true)
    setNotice('')
    setPermissions((prev) => {
      const next = { ...prev }
      const turningOff = isGranted(prev, key)
      next[key] = !turningOff

      if (turningOff) {
        for (const child of descendantKeys(key)) next[child] = false
      } else {
        for (const parent of ancestorKeys(key)) next[parent] = true
        // MRD is opt-in: switching the section on should grant its child
        // modules too, otherwise the section appears but every menu is hidden.
        if (key === 'mrd') {
          for (const child of descendantKeys('mrd')) next[child] = true
        }
      }

      return next
    })
  }, [])

  const toggleWholeSection = useCallback((keys: string[], turnOn: boolean) => {
    setDirty(true)
    setNotice('')
    setPermissions((prev) => {
      const next = { ...prev }
      for (const k of keys) next[k] = turnOn
      return next
    })
  }, [])

  const expandAll = () => {
    const next: Record<string, boolean> = {}
    for (const section of filterSections(searchTerm)) next[section.category] = true
    setExpanded(next)
  }

  const collapseAll = () => setExpanded({})

  const save = async () => {
    if (!selected) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/auth/users/${selected.UserId}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(permissions),
      }).then((r) => r.json())

      if (!res.success) {
        setError(res.message || 'Failed to save permissions')
        return
      }
      setPermissions({ ...DEFAULT_USER_PERMISSIONS, ...(res.permissions || permissions) })
      setDirty(false)
      setNotice(res.message || 'Permissions updated successfully')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save permissions')
    } finally {
      setSaving(false)
    }
  }

  const sections = useMemo(() => filterSections(searchTerm), [searchTerm])
  const trees = useMemo(() => {
    return sections.map((s) => {
      let items = s.items
      if (statusFilter === 'on') items = items.filter((i) => isGranted(permissions, i.key))
      if (statusFilter === 'off') items = items.filter((i) => !isGranted(permissions, i.key))
      return { ...s, items, tree: buildPermissionTree(items) }
    }).filter((s) => s.items.length > 0)
  }, [sections, statusFilter, permissions])

  const filteredUsers = useMemo(() => {
    const needle = userSearch.trim().toLowerCase()
    if (!needle) return users
    return users.filter((u) => (u.UserName || '').toLowerCase().includes(needle))
  }, [users, userSearch])

  const revoked = useMemo(
    () => ALL_PERMISSION_KEYS.filter((key) => permissions[key] === false).length,
    [permissions]
  )
  const granted = ALL_PERMISSION_KEYS.length - revoked
  const grantedPct = ALL_PERMISSION_KEYS.length
    ? Math.round((granted / ALL_PERMISSION_KEYS.length) * 100)
    : 0

  const activeUsers = useMemo(() => users.filter((u) => u.Active === 'Y').length, [users])

  return (
    <div className="space-y-5">
      {/*        Hero                                                                                                                                   */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-600/50" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-cyan-500/40" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-fuchsia-500/30" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 shadow-lg shadow-indigo-500/40">
                <ShieldCheck className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <Lock className="h-2.5 w-2.5 text-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" /> Identity    Roles    Permissions
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Access Control{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">
                  Studio
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Design per-user access in seconds     pick a teammate, flip switches, ship secure roles.
                Parent OFF revokes the whole subtree automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <Users className="h-4 w-4 text-cyan-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{users.length}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {activeUsers} active
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <LayoutGrid className="h-4 w-4 text-violet-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{ALL_PERMISSION_KEYS.length}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  permissions
                </p>
              </div>
            </div>
            {selected && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3.5 py-2.5 backdrop-blur">
                <div className="relative h-10 w-10">
                  <svg viewBox="0 0 36 36" className="h-10 w-10 -rotate-90">
                    <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
                    <circle
                      cx="18" cy="18" r="15.5" fill="none" stroke="url(#acGrad)" strokeWidth="4"
                      strokeLinecap="round" strokeDasharray={`${(grantedPct / 100) * 97.4} 97.4`}
                      className="transition-all duration-700"
                    />
                    <defs>
                      <linearGradient id="acGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#34d399" />
                        <stop offset="100%" stopColor="#22d3ee" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span className="absolute inset-0 grid place-items-center text-[10px] font-black">{grantedPct}%</span>
                </div>
                <div className="leading-none">
                  <p className="text-sm font-black text-emerald-200 tabular-nums">{granted} on</p>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/60">
                    {revoked} revoked
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <AlertCircle className="h-4 w-4" />
          </span>
          {error}
        </div>
      )}

      {notice && !error && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 text-sm font-medium text-emerald-800 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-md shadow-emerald-500/30">
            <BadgeCheck className="h-4 w-4" />
          </span>
          {notice}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/*        Users        */}
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] lg:col-span-4 xl:col-span-4">
          <div className="relative border-b border-slate-100 bg-gradient-to-br from-indigo-50/80 via-white to-cyan-50/60 px-5 pb-4 pt-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-black tracking-tight text-slate-900">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md shadow-indigo-500/30">
                  <UserCircle className="h-4 w-4" />
                </span>
                Team Members
              </h2>
              <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-black tabular-nums text-white">
                {filteredUsers.length}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">Select a profile to sculpt their access.</p>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search teammates..."
                className="w-full rounded-2xl border border-slate-200 bg-white/80 py-2.5 pl-10 pr-9 text-sm font-medium text-slate-800 shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              />
              {userSearch && (
                <button
                  onClick={() => setUserSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-1.5 py-0.5 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                     
                </button>
              )}
            </div>
          </div>
          <div className="theme-scroll max-h-[68vh] space-y-2 overflow-y-auto p-3">
            {loadingUsers ? (
              <div className="space-y-2 p-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl bg-slate-50 p-3">
                    <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-2/3 rounded bg-slate-200" />
                      <div className="h-2 w-1/3 rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No teammates found</p>
                <p className="mt-0.5 text-xs text-slate-400">Try a different search term.</p>
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isActive = selected?.UserId === user.UserId
                const name = user.UserName || '   '
                const isOnline = user.Active === 'Y'
                const isAdmin = (user.Admin ?? 0) > 0
                return (
                  <button
                    key={user.UserId}
                    onClick={() => selectUser(user)}
                    className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border p-3 text-left transition-all duration-200 ${
                      isActive
                        ? 'border-indigo-300 bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/30'
                        : 'border-slate-100 bg-white hover:-translate-y-px hover:border-indigo-200 hover:shadow-[0_12px_32px_-16px_rgba(99,102,241,0.45)]'
                    }`}
                  >
                    <span className="relative shrink-0">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-[13px] font-black text-white shadow-md ${isActive ? 'bg-white/20 ring-1 ring-white/40' : avatarGradient(user.UserId) + ' shadow-slate-900/10'}`}
                      >
                        {initialsOf(name)}
                      </span>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ${
                          isActive ? 'ring-indigo-600' : 'ring-white'
                        } ${isOnline ? 'bg-emerald-400' : 'bg-slate-300'}`}
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`flex items-center gap-1.5 truncate text-sm font-bold ${isActive ? 'text-white' : 'text-slate-900'}`}>
                        <span className="truncate">{name}</span>
                        {isAdmin && (
                          <Crown className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-amber-300' : 'text-amber-500'}`} />
                        )}
                      </span>
                      <span className={`mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold ${isActive ? 'text-indigo-100' : 'text-slate-400'}`}>
                        <Fingerprint className="h-3 w-3" /> ID {user.UserId}
                        <span className={isActive ? 'text-indigo-200' : 'text-slate-300'}>   </span>
                        <span className={isOnline ? (isActive ? 'text-emerald-200' : 'text-emerald-600') : ''}>
                          {isOnline ? 'Active' : 'Inactive'}
                        </span>
                      </span>
                    </span>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                        isActive ? 'text-white/80' : 'text-slate-300 group-hover:text-indigo-400'
                      }`}
                    />
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/*        Permissions        */}
        <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] lg:col-span-8">
          {!selected ? (
            <div className="relative overflow-hidden px-6 py-16 text-center sm:py-20">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute left-1/2 top-0 h-56 w-[36rem] -translate-x-1/2 rounded-full bg-gradient-to-r from-indigo-200/50 via-cyan-200/40 to-fuchsia-200/50 blur-3xl" />
              </div>
              <div className="relative">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white shadow-xl shadow-indigo-500/30">
                  <ShieldHalf className="h-8 w-8" />
                </div>
                <h3 className="mt-5 text-lg font-black tracking-tight text-slate-900">
                  Pick a teammate to begin
                </h3>
                <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-slate-500">
                  Choose any profile on the left and their full permission galaxy appears here    
                  grouped, searchable and one click away from saving.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                  {[`${PERMISSION_SECTIONS.length} modules`, `${ALL_PERMISSION_KEYS.length} switches`, 'Auto-save guard'].map((t) => (
                    <span key={t} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-600">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div>
              {/* Selected user banner */}
              <div className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-5 py-5 text-white">
                <div aria-hidden className="pointer-events-none absolute inset-0">
                  <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-indigo-500/30 blur-3xl" />
                  <div className="absolute -left-8 bottom-[-4rem] h-40 w-40 rounded-full bg-cyan-400/20 blur-3xl" />
                </div>
                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-base font-black text-white shadow-lg ring-1 ring-white/30 ${avatarGradient(selected.UserId)}`}>
                      {initialsOf(selected.UserName || '   ')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-black tracking-tight">{selected.UserName}</h2>
                        {dirty ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-300 ring-1 ring-amber-300/30">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" /> Unsaved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-300/25">
                            <CheckCheck className="h-3 w-3" /> Synced
                          </span>
                        )}
                        {!canEdit && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-sky-300 ring-1 ring-sky-300/25">
                            <Eye className="h-3 w-3" /> View only
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        ID {selected.UserId}    {selected.Active === 'Y' ? 'Active account' : 'Inactive account'}   {' '}
                        <span className="font-bold text-cyan-300">{grantedPct}% access granted</span>
                      </p>
                      <div className="mt-2 h-1.5 w-56 max-w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-300 transition-all duration-700"
                          style={{ width: `${grantedPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={save}
                    disabled={!canEdit || saving || !dirty}
                    className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-5 py-3 text-[13px] font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? 'Publishing...' : 'Publish Access'}
                  </button>
                </div>
              </div>

              <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search anything     try    delete   ,    bill   ,    whatsapp      "
                      className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                    />
                  </div>
                  <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                    {(['all', 'on', 'off'] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setStatusFilter(f)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-black transition-all ${
                          statusFilter === f
                            ? f === 'off'
                              ? 'bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-md shadow-red-500/25'
                              : f === 'on'
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25'
                                : 'bg-slate-900 text-white shadow-md'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                        }`}
                      >
                        {f === 'all' ? 'All' : f === 'on' ? 'Granted' : 'Revoked'}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={expandAll}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-black text-slate-600 shadow-sm transition-all hover:border-indigo-300 hover:text-indigo-600"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5" /> Expand
                  </button>
                  <button
                    onClick={collapseAll}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-black text-slate-600 shadow-sm transition-all hover:border-indigo-300 hover:text-indigo-600"
                  >
                    <ChevronsDownUp className="h-3.5 w-3.5" /> Collapse
                  </button>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Info className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  Turning a parent OFF revokes its whole subtree    turning a child ON re-enables its parents.
                </p>
              </div>

              <div className="p-4 sm:p-5">
                {loadingPerms ? (
                  <div className="space-y-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="animate-pulse rounded-3xl border border-slate-100 bg-slate-50 p-4">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-11 rounded-2xl bg-slate-200" />
                          <div className="flex-1 space-y-2">
                            <div className="h-3 w-1/3 rounded bg-slate-200" />
                            <div className="h-2 w-full rounded bg-slate-100" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : trees.length === 0 ? (
                  <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 px-6 py-14 text-center">
                    <Search className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">Nothing matches your filter</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {searchTerm ? `No permission matches    ${searchTerm}   ` : 'No permissions in this state.'}
                    </p>
                    <button
                      onClick={() => { setSearchTerm(''); setStatusFilter('all') }}
                      className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="theme-scroll max-h-[58vh] space-y-3.5 overflow-y-auto pr-1">
                    {trees.map((section) => {
                      const Icon = CATEGORY_ICONS[section.category] ?? FolderOpen
                      const grad = CATEGORY_GRADIENTS[section.category] ?? 'from-slate-400 to-slate-600 shadow-slate-500/25'
                      const isOpen = Boolean(expanded[section.category])
                      const total = section.items.length
                      const off = section.items.filter((i) => !isGranted(permissions, i.key)).length
                      const on = total - off
                      const pct = total ? Math.round((on / total) * 100) : 0
                      const allKeys = section.items.map((i) => i.key)

                      return (
                        <div
                          key={section.category}
                          className={`rise-in overflow-hidden rounded-3xl border bg-white transition-all duration-200 ${
                            isOpen
                              ? 'border-indigo-200 shadow-[0_18px_50px_-20px_rgba(99,102,241,0.4)]'
                              : 'border-slate-150 shadow-sm hover:border-indigo-200 hover:shadow-[0_14px_40px_-20px_rgba(99,102,241,0.35)]'
                          }`}
                        >
                          <button
                            onClick={() =>
                              setExpanded((prev) => ({
                                ...prev,
                                [section.category]: !prev[section.category],
                              }))
                            }
                            className="w-full px-4 py-3.5 text-left"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="flex min-w-0 flex-1 items-center gap-3">
                                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${grad}`}>
                                  <Icon className="h-5 w-5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-2">
                                    <span className="truncate text-[13px] font-black tracking-tight text-slate-900">
                                      {section.category}
                                    </span>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black tabular-nums text-slate-500">
                                      {on}/{total}
                                    </span>
                                    {off > 0 && (
                                      <span className="rounded-full bg-gradient-to-r from-rose-500 to-red-500 px-2 py-0.5 text-[10px] font-black text-white shadow-sm shadow-red-500/30">
                                        {off} off
                                      </span>
                                    )}
                                    {off === 0 && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700">
                                        <BadgeCheck className="h-3 w-3" /> Full access
                                      </span>
                                    )}
                                  </span>
                                  <span className="mt-1.5 flex items-center gap-2">
                                    <span className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:w-40">
                                      <span
                                        className={`block h-full rounded-full transition-all duration-500 ${off === 0 ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-gradient-to-r from-indigo-500 to-cyan-400'}`}
                                        style={{ width: `${pct}%` }}
                                      />
                                    </span>
                                    <span className="text-[10px] font-black tabular-nums text-slate-400">{pct}%</span>
                                  </span>
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5">
                                <span
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => { e.stopPropagation(); toggleWholeSection(allKeys, true) }}
                                  onKeyDown={(e) => { if (e.key === 'Enter') toggleWholeSection(allKeys, true) }}
                                  title={`Enable all in ${section.category}`}
                                  className="hidden rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 transition-all hover:bg-emerald-500 hover:text-white sm:inline-block"
                                >
                                  All on
                                </span>
                                <span
                                  role="button"
                                  tabIndex={0}
                                  onClick={(e) => { e.stopPropagation(); toggleWholeSection(allKeys, false) }}
                                  onKeyDown={(e) => { if (e.key === 'Enter') toggleWholeSection(allKeys, false) }}
                                  title={`Disable all in ${section.category}`}
                                  className="hidden rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500 transition-all hover:border-red-300 hover:bg-red-500 hover:text-white sm:inline-block"
                                >
                                  All off
                                </span>
                                <span className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-300 ${isOpen ? 'rotate-180 bg-indigo-600 text-white shadow-md shadow-indigo-500/30' : 'bg-slate-100 text-slate-500'}`}>
                                  <ChevronDown className="h-4 w-4" />
                                </span>
                              </span>
                            </div>
                          </button>
                          {isOpen && (
                            <div className="fade-in border-t border-slate-100 bg-gradient-to-b from-slate-50/70 to-white p-3 sm:p-4">
                              {section.tree.map((node) => (
                                <TreeNode
                                  key={node.key}
                                  node={node}
                                  permissions={permissions}
                                  onPermissionChange={handlePermissionChange}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Sticky save dock */}
                <div className="sticky bottom-0 -mx-4 mt-4 border-t border-slate-100 bg-white/85 px-4 py-3 backdrop-blur-xl sm:-mx-5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                      <ShieldCheck className="h-4 w-4 text-emerald-500" />
                      <span>
                        <strong className="font-black text-slate-800">{granted}</strong> granted   {' '}
                        <strong className="font-black text-slate-800">{revoked}</strong> revoked
                      </span>
                      {dirty && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-700">
                          Unsaved
                        </span>
                      )}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => selected && selectUser(selected)}
                        className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-600 transition-all hover:bg-slate-50"
                      >
                        Discard
                      </button>
                      <button
                        onClick={save}
                        disabled={!canEdit || saving || !dirty}
                        className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-2.5 text-[13px] font-black text-white shadow-lg transition-all hover:bg-gradient-to-r hover:from-indigo-600 hover:to-cyan-500 hover:shadow-indigo-500/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Save className="h-4 w-4" />
                        {saving ? 'Saving...' : 'Save Configuration'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
}
