'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  BadgeCheck,
  ChevronDown,
  Crown,
  Eye,
  EyeOff,
  Fingerprint,
  Info,
  KeyRound,
  LayoutGrid,
  List,
  Network,
  PencilLine,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type UserRow = {
  UserId: number
  UserName: string | null
  Active: string | null
  Admin: number | null
  UserRoleId: number | null
  AllowedIP: string | null
  BlockedIP: string | null
  twoFactorEnabled: string | null
}

type RoleRow = {
  id: number
  name: string
  is_active: boolean
}

type ModalMode = 'add' | 'edit'

const EMPTY_FORM = { UserName: '', Password: '', Active: 'Y', UserRoleId: '0', AllowedIP: '', BlockedIP: '' }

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

export default function UserManagementPage() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [roles, setRoles] = useState<RoleRow[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [currentUserName, setCurrentUserName] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [showModal, setShowModal] = useState(false)
  const [modalMode, setModalMode] = useState<ModalMode>('add')
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)

  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  // Both sections start collapsed (auto-close); tap a header to expand it.
  const [rolesOpen, setRolesOpen] = useState(false)
  const [usersOpen, setUsersOpen] = useState(false)
  // Users directory defaults to the card grid; the table stays as list view.
  const [usersView, setUsersView] = useState<'card' | 'list'>('card')

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [usersRes, rolesRes] = await Promise.all([
        fetch('/api/auth/users').then((r) => r.json()),
        fetch('/api/auth/roles').then((r) => r.json()),
      ])
      if (!usersRes.success) {
        setError(usersRes.message || 'Failed to fetch users')
        setCanEdit(false)
        return
      }
      setUsers(usersRes.data || [])
      setCanEdit(Boolean(usersRes.canEdit))
      setCurrentUserName(usersRes.currentUserName ?? null)
      setRoles(rolesRes.success ? rolesRes.data || [] : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to fetch users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Initial load only; later refreshes are triggered by the actions below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers()
  }, [fetchUsers])

  const closeModal = useCallback(() => {
    setShowModal(false)
    setShowPassword(false)
    setEditing(null)
    setForm(EMPTY_FORM)
  }, [])

  const openAdd = () => {
    setModalMode('add')
    setEditing(null)
    setForm(EMPTY_FORM)
    setShowPassword(false)
    setError('')
    setShowModal(true)
  }

  const openEdit = (u: UserRow) => {
    setModalMode('edit')
    setEditing(u)
    setForm({
      UserName: u.UserName ?? '',
      // Always blank: an empty box means "keep the current password".
      Password: '',
      Active: u.Active === 'Y' ? 'Y' : 'N',
      UserRoleId: String(u.UserRoleId ?? 0),
      AllowedIP: u.AllowedIP ?? '',
      BlockedIP: u.BlockedIP ?? '',
    })
    setShowPassword(false)
    setError('')
    setShowModal(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const isEdit = modalMode === 'edit' && editing
      const res = await fetch(
        isEdit ? `/api/auth/users/${editing.UserId}` : '/api/auth/users',
        {
          method: isEdit ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        }
      ).then((r) => r.json())

      if (!res.success) throw new Error(res.message || 'Operation failed')
      setNotice(res.message || (isEdit ? 'User updated successfully' : 'User created successfully'))
      closeModal()
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operation failed')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (u: UserRow) => {
    setError('')
    const next = u.Active === 'Y' ? 'N' : 'Y'
    try {
      const res = await fetch(`/api/auth/users/${u.UserId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Active: next }),
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to update status')
      setNotice(res.message || 'Status updated successfully')
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update status')
    }
  }

  const handleReset2FA = async (u: UserRow) => {
    const name = u.UserName || u.UserId
    if (
      !(await swalConfirm(
        `Are you sure you want to disable Two-Factor Authentication for ${name}? The user will be able to login with password only.`
      ))
    ) {
      return
    }
    setError('')
    try {
      const res = await fetch(`/api/auth/users/${u.UserId}/reset-2fa`, { method: 'POST' }).then((r) =>
        r.json()
      )
      if (!res.success) throw new Error(res.message || 'Failed to reset 2FA')
      setNotice(res.message || '2FA has been disabled successfully')
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to reset 2FA')
    }
  }

  const roleNameById = useMemo(() => {
    const map = new Map<number, string>()
    for (const r of roles) map.set(r.id, r.name)
    return map
  }, [roles])

  const roleOf = useCallback((u: UserRow) => (u.UserRoleId ? roleNameById.get(u.UserRoleId) ?? null : null), [roleNameById])

  const holdersByRole = useMemo(() => {
    const counts = new Map<number, number>()
    for (const u of users) {
      if (u.UserRoleId) counts.set(u.UserRoleId, (counts.get(u.UserRoleId) ?? 0) + 1)
    }
    return counts
  }, [users])

  const [newRoleName, setNewRoleName] = useState('')
  const [roleBusy, setRoleBusy] = useState(false)
  const [renamingRoleId, setRenamingRoleId] = useState<number | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  const handleAddRole = async () => {
    const name = newRoleName.trim()
    if (!name || roleBusy) return
    setRoleBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to create role')
      setNewRoleName('')
      setNotice(res.message || 'Role created successfully')
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create role')
    } finally {
      setRoleBusy(false)
    }
  }

  const handleRenameRole = async (roleId: number) => {
    const name = renameDraft.trim()
    if (!name || roleBusy) return
    setRoleBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/auth/roles/${roleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to rename role')
      setRenamingRoleId(null)
      setRenameDraft('')
      setNotice(res.message || 'Role updated successfully')
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to rename role')
    } finally {
      setRoleBusy(false)
    }
  }

  const handleDeleteRole = async (role: RoleRow) => {
    const holders = holdersByRole.get(role.id) ?? 0
    if (
      !(await swalConfirm(
        holders > 0
          ? `Delete role "${role.name}"? ${holders} user${holders === 1 ? '' : 's'} holding it will be unassigned (kept as users with no role).`
          : `Delete role "${role.name}"?`
      ))
    ) {
      return
    }
    setError('')
    try {
      const res = await fetch(`/api/auth/roles/${role.id}`, { method: 'DELETE' }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to delete role')
      setNotice(res.message || 'Role deleted successfully')
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete role')
    }
  }

  const [assignRole, setAssignRole] = useState<RoleRow | null>(null)
  const [assignSelected, setAssignSelected] = useState<number[]>([])
  const [assignQuery, setAssignQuery] = useState('')
  const [assignSaving, setAssignSaving] = useState(false)

  const openAssign = (role: RoleRow) => {
    setAssignRole(role)
    setAssignSelected(users.filter((u) => u.UserRoleId === role.id).map((u) => u.UserId))
    setAssignQuery('')
    setError('')
  }

  const closeAssign = () => {
    setAssignRole(null)
    setAssignSelected([])
    setAssignQuery('')
  }

  const toggleAssignUser = (userId: number) => {
    setAssignSelected((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]))
  }

  const assignList = useMemo(() => {
    const needle = assignQuery.trim().toLowerCase()
    return users.filter((u) => {
      if (!needle) return true
      return (
        (u.UserName || '').toLowerCase().includes(needle) ||
        String(u.UserId).includes(needle) ||
        (roleOf(u) || '').toLowerCase().includes(needle)
      )
    })
  }, [users, assignQuery, roleOf])

  const handleSaveAssign = async () => {
    if (!assignRole || assignSaving) return
    setAssignSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/auth/roles/${assignRole.id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds: assignSelected }),
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Failed to assign role')
      setNotice(res.message || 'Role assigned successfully')
      closeAssign()
      fetchUsers()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to assign role')
    } finally {
      setAssignSaving(false)
    }
  }

  const stats = useMemo(() => {
    const total = users.length
    const active = users.filter((u) => u.Active === 'Y').length
    const with2FA = users.filter((u) => u.twoFactorEnabled === 'Y').length
    return { total, active, roles: roles.length, with2FA }
  }, [users, roles])

  const filteredUsers = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return users.filter((u) => {
      if (statusFilter === 'active' && u.Active !== 'Y') return false
      if (statusFilter === 'inactive' && u.Active === 'Y') return false
      if (!needle) return true
      return (
        (u.UserName || '').toLowerCase().includes(needle) ||
        String(u.UserId).includes(needle) ||
        (roleOf(u) || '').toLowerCase().includes(needle)
      )
    })
  }, [users, query, statusFilter, roleOf])

  return (
    <div className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-sky-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-600/50" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 shadow-lg shadow-sky-500/40">
                <Users className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-300 ring-4 ring-[#070a16]">
                <KeyRound className="h-2.5 w-2.5 text-cyan-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" /> Identity and access
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                User{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                  Management
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                Accounts, roles, IP whitelist and two-factor security — all in one command deck.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <Users className="h-4 w-4 text-cyan-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{stats.total}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {stats.active} active
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur">
              <Crown className="h-4 w-4 text-amber-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums">{stats.roles}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  roles
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-3.5 py-2.5 backdrop-blur">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              <div className="leading-none">
                <p className="text-sm font-black tabular-nums text-emerald-200">{stats.with2FA}</p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/60">
                  2FA secured
                </p>
              </div>
            </div>
            {canEdit && (
              <button
                onClick={openAdd}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 px-5 py-3 text-[13px] font-black text-white shadow-lg shadow-sky-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" /> Add User
              </button>
            )}
          </div>
        </div>
      </div>

      {!canEdit && !loading && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 to-cyan-50 px-4 py-3 text-sm font-medium text-sky-800 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-cyan-600 text-white shadow-md shadow-sky-500/30">
            <Info className="h-4 w-4" />
          </span>
          You have view-only access.
        </div>
      )}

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

      {/* ── Roles card (collapsible, starts closed) ── */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <button
          onClick={() => setRolesOpen((v) => !v)}
          aria-expanded={rolesOpen}
          className="flex w-full flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/50 px-5 py-4 text-left transition-colors hover:from-amber-50"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30">
            <Crown className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black tracking-tight text-slate-900">Roles</h2>
            <p className="text-[11px] font-medium text-slate-500">
              Name-only tags for this hospital — assign them to users below. Permissions stay per-user on Access Control.
            </p>
          </div>
          <span className="rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-black tabular-nums text-white">
            {roles.length} roles
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${rolesOpen ? 'rotate-180' : ''}`} />
        </button>
        {rolesOpen && (
        <div className="space-y-2 px-5 py-4">
          {canEdit && (
            <div className="flex gap-2">
              <input
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddRole() } }}
                placeholder="New role name, e.g. Receptionist"
                maxLength={100}
                className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100"
              />
              <button
                onClick={handleAddRole}
                disabled={roleBusy || !newRoleName.trim()}
                className="inline-flex shrink-0 items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-[13px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" /> Add Role
              </button>
            </div>
          )}
          {roles.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 px-4 py-3 text-center text-[13px] font-medium text-slate-500">
              No roles yet{canEdit ? ' — create the first one above.' : '.'}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {roles.map((r) => (
              <div
                key={r.id}
                className="flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-100 bg-slate-50/60 p-3 transition-colors hover:border-amber-200 hover:bg-amber-50/50"
              >
                <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-xs font-black text-white shadow-sm">
                  {initialsOf(r.name)}
                </span>
                {renamingRoleId === r.id ? (
                  <input
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); handleRenameRole(r.id) }
                      if (e.key === 'Escape') { setRenamingRoleId(null); setRenameDraft('') }
                    }}
                    maxLength={100}
                    autoFocus
                    className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 shadow-sm outline-none focus:ring-4 focus:ring-amber-100"
                  />
                ) : (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-900" title={r.name}>{r.name}</span>
                    <span className="block text-[11px] font-semibold text-slate-400">
                      {(holdersByRole.get(r.id) ?? 0)} user{(holdersByRole.get(r.id) ?? 0) === 1 ? '' : 's'}
                    </span>
                  </span>
                )}
                </div>
                {canEdit && (
                  renamingRoleId === r.id ? (
                    <span className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleRenameRole(r.id)}
                        disabled={roleBusy || !renameDraft.trim()}
                        title="Save"
                        className="flex-1 rounded-xl bg-emerald-500 py-1.5 text-xs font-black text-white transition-all hover:brightness-110 disabled:opacity-60"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => { setRenamingRoleId(null); setRenameDraft('') }}
                        title="Cancel"
                        className="flex-1 rounded-xl bg-slate-200 py-1.5 text-xs font-black text-slate-600 transition-all hover:bg-slate-300"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <span className="flex flex-col gap-1.5">
                      <button
                        onClick={() => openAssign(r)}
                        title={`Assign "${r.name}" to users`}
                        className="flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-1.5 text-xs font-black text-white shadow-md shadow-amber-500/25 transition-all hover:brightness-110 active:scale-[0.98]"
                      >
                        <UserCheck className="h-3.5 w-3.5" /> Assign
                      </button>
                      <span className="flex items-center gap-1.5">
                      <button
                        onClick={() => { setRenamingRoleId(r.id); setRenameDraft(r.name); setError('') }}
                        title="Rename role"
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-indigo-50 py-1.5 text-xs font-black text-indigo-500 transition-all hover:bg-indigo-600 hover:text-white"
                      >
                        <PencilLine className="h-3.5 w-3.5" /> Rename
                      </button>
                      <button
                        onClick={() => handleDeleteRole(r)}
                        title="Delete role"
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-red-50 py-1.5 text-xs font-black text-red-500 transition-all hover:bg-red-500 hover:text-white"
                      >
                        <UserX className="h-3.5 w-3.5" /> Delete
                      </button>
                      </span>
                    </span>
                  )
                )}
              </div>
            ))}
            </div>
          )}
        </div>
        )}
      </div>

      {/* ── Directory card (collapsible, starts closed) ── */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <button
          onClick={() => setUsersOpen((v) => !v)}
          aria-expanded={usersOpen}
          className="flex w-full flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-br from-sky-50/70 via-white to-cyan-50/50 px-5 py-4 text-left transition-colors hover:from-sky-50"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-md shadow-sky-500/30">
            <Users className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black tracking-tight text-slate-900">Users</h2>
            <p className="text-[11px] font-medium text-slate-500">
              {filteredUsers.length} shown · {stats.active} active
            </p>
          </div>
          <span className="rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-black tabular-nums text-white">
            {stats.total} total
          </span>
          <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${usersOpen ? 'rotate-180' : ''}`} />
        </button>
        {usersOpen && (
        <>
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-br from-sky-50/70 via-white to-cyan-50/50 px-5 py-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or user ID..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
            />
          </div>
          <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            {(['all', 'active', 'inactive'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`rounded-xl px-3 py-1.5 text-xs font-black capitalize transition-all ${
                  statusFilter === f
                    ? f === 'inactive'
                      ? 'bg-slate-500 text-white shadow-md'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <span className="rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-black tabular-nums text-white">
            {filteredUsers.length} shown
          </span>
          <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1 shadow-sm" title="View style">
            {(['card', 'list'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setUsersView(v)}
                title={v === 'card' ? 'Card view' : 'List view'}
                className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black capitalize transition-all ${
                  usersView === v
                    ? 'bg-gradient-to-r from-sky-500 to-cyan-500 text-white shadow-md shadow-sky-500/25'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                {v === 'card' ? <LayoutGrid className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
                {v}
              </button>
            ))}
          </div>
        </div>

        {usersView === 'card' ? (
        <div className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-4">
          {loading ? (
            [0, 1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-28 rounded bg-slate-200" />
                    <div className="h-2 w-16 rounded bg-slate-100" />
                  </div>
                </div>
              </div>
            ))
          ) : filteredUsers.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm font-bold text-slate-600 sm:col-span-2 xl:col-span-4">
              {users.length === 0 ? 'No users found' : 'No users match your filter'}
            </p>
          ) : (
            filteredUsers.map((u) => {
              const isYou = Boolean(currentUserName) && u.UserName === currentUserName
              const isActive = u.Active === 'Y'
              const twoFactorOn = u.twoFactorEnabled === 'Y'
              const roleName = roleOf(u)
              const name = u.UserName || '-'
              return (
                <div
                  key={u.UserId}
                  className={`flex min-w-0 flex-col gap-2.5 rounded-2xl border p-4 transition-all ${
                    isYou ? 'border-amber-200 bg-amber-50/60' : 'border-slate-100 bg-slate-50/60 hover:border-sky-200 hover:bg-sky-50/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="relative shrink-0">
                      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-[13px] font-black text-white shadow-md ${avatarGradient(u.UserId)}`}>
                        {initialsOf(name)}
                      </span>
                      <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${isActive ? 'bg-emerald-400' : 'bg-slate-300'}`} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                        <span className="truncate text-sm">{name}</span>
                        {isYou && (
                          <span className="rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white shadow-sm">
                            You
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                        <Fingerprint className="h-3 w-3" /> ID {u.UserId}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canEdit ? (
                      <button
                        onClick={() => handleToggleActive(u)}
                        title={isActive ? 'Active — click to deactivate' : 'Inactive — click to activate'}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black text-white shadow-md transition-all active:scale-95 ${
                          isActive ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/25 hover:brightness-110' : 'bg-slate-400 shadow-slate-400/20 hover:bg-slate-500'
                        }`}
                      >
                        {isActive ? <UserCheck className="h-3 w-3" /> : <UserX className="h-3 w-3" />}
                        {isActive ? 'Active' : 'Inactive'}
                      </button>
                    ) : (
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    )}
                    {roleName ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-[11px] font-black text-white shadow-md shadow-amber-500/25">
                        <Crown className="h-3 w-3" /> {roleName}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-black text-slate-500">
                        No role
                      </span>
                    )}
                    {twoFactorOn ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-1 text-[11px] font-black text-white shadow-md shadow-emerald-500/25">
                        <ShieldCheck className="h-3 w-3" /> 2FA
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-black text-slate-500">
                        <ShieldOff className="h-3 w-3" /> No 2FA
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-150 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-slate-600">
                    <Network className="h-3 w-3 text-slate-400" />
                    {u.AllowedIP || 'Any IP'}
                  </span>
                  {canEdit && (
                    <div className="flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                      <button
                        onClick={() => openEdit(u)}
                        title="Edit User"
                        className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-indigo-50 py-1.5 text-xs font-black text-indigo-500 transition-all hover:bg-indigo-600 hover:text-white"
                      >
                        <PencilLine className="h-3.5 w-3.5" /> Edit
                      </button>
                      {twoFactorOn && (
                        <button
                          onClick={() => handleReset2FA(u)}
                          title="Reset/Disable 2FA"
                          className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-red-50 py-1.5 text-xs font-black text-red-500 transition-all hover:bg-red-500 hover:text-white"
                        >
                          <ShieldOff className="h-3.5 w-3.5" /> Reset 2FA
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                <th className="px-5 py-3.5 font-black">User</th>
                <th className="px-4 py-3.5 font-black">Status</th>
                <th className="px-4 py-3.5 font-black">Role</th>
                <th className="px-4 py-3.5 font-black">Allowed IP</th>
                <th className="px-4 py-3.5 font-black">2FA</th>
                {canEdit && <th className="px-4 py-3.5 text-center font-black">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="px-5 py-3.5">
                      <div className="flex animate-pulse items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                        <div className="space-y-1.5">
                          <div className="h-3 w-28 rounded bg-slate-200" />
                          <div className="h-2 w-16 rounded bg-slate-100" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5"><div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="h-6 w-16 animate-pulse rounded-full bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="h-4 w-24 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" /></td>
                    {canEdit && <td className="px-4 py-3.5"><div className="mx-auto h-7 w-16 animate-pulse rounded-lg bg-slate-100" /></td>}
                  </tr>
                ))
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 6 : 5} className="px-4 py-14 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">
                      {users.length === 0 ? 'No users found' : 'No users match your filter'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {users.length === 0 ? 'Add your first user to get started.' : 'Try a different search term.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isYou = Boolean(currentUserName) && u.UserName === currentUserName
                  const isActive = u.Active === 'Y'
                  const twoFactorOn = u.twoFactorEnabled === 'Y'
                  const roleName = roleOf(u)
                  const name = u.UserName || '-'

                  return (
                    <tr
                      key={u.UserId}
                      className={`group border-b border-slate-50 transition-colors last:border-0 ${
                        isYou ? 'bg-amber-50/70' : 'hover:bg-sky-50/50'
                      }`}
                    >
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-3">
                          <span className="relative shrink-0">
                            <span
                              className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br text-[13px] font-black text-white shadow-md ${avatarGradient(u.UserId)}`}
                            >
                              {initialsOf(name)}
                            </span>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${
                                isActive ? 'bg-emerald-400' : 'bg-slate-300'
                              }`}
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                              <span className="truncate">{name}</span>
                              {isYou && (
                                <span className="rounded-full bg-gradient-to-r from-sky-500 to-cyan-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white shadow-sm">
                                  You
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                              <Fingerprint className="h-3 w-3" /> ID {u.UserId}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {canEdit ? (
                          <button
                            onClick={() => handleToggleActive(u)}
                            title={isActive ? 'Active — click to deactivate' : 'Inactive — click to activate'}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black text-white shadow-md transition-all active:scale-95 ${
                              isActive
                                ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/25 hover:brightness-110'
                                : 'bg-slate-400 shadow-slate-400/20 hover:bg-slate-500'
                            }`}
                          >
                            {isActive ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
                            {isActive ? 'Active' : 'Inactive'}
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black ${
                              isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                            {isActive ? 'Active' : 'Inactive'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {roleName ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1 text-xs font-black text-white shadow-md shadow-amber-500/25">
                            <Crown className="h-3.5 w-3.5" /> {roleName}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-500">
                            No role
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="flex flex-col items-start gap-1">
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-150 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-600">
                            <Network className="h-3 w-3 text-slate-400" />
                            {u.AllowedIP || 'Any'}
                          </span>
                          {u.BlockedIP ? (
                            <span className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-[11px] font-bold text-red-600">
                              ⛔ {u.BlockedIP.split(',').filter(Boolean).length} blocked
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {twoFactorOn ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-1 text-xs font-black text-white shadow-md shadow-emerald-500/25">
                            <ShieldCheck className="h-3.5 w-3.5" /> Secured
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-500">
                            <ShieldOff className="h-3.5 w-3.5" /> Off
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => openEdit(u)}
                              title="Edit User"
                              className="rounded-xl bg-indigo-50 p-2 text-indigo-500 transition-all hover:bg-indigo-600 hover:text-white hover:shadow-md hover:shadow-indigo-500/30"
                            >
                              <PencilLine className="h-4 w-4" />
                            </button>
                            {twoFactorOn && (
                              <button
                                onClick={() => handleReset2FA(u)}
                                title="Reset/Disable 2FA"
                                className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-2.5 py-2 text-xs font-black text-red-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"
                              >
                                <ShieldOff className="h-4 w-4" />
                                Reset 2FA
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        )}
        </>
        )}
      </div>

      {assignRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={closeAssign} />
          <div className="rise-in relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-6 py-5 text-white">
              <div className="relative flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 shadow-lg backdrop-blur">
                    <UserCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-black tracking-tight">
                      Assign “{assignRole.name}”
                    </h3>
                    <p className="text-xs text-white/85">
                      {assignSelected.length} user{assignSelected.length === 1 ? '' : 's'} selected · saving replaces the holder set
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeAssign}
                  className="shrink-0 rounded-xl p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={assignQuery}
                  onChange={(e) => setAssignQuery(e.target.value)}
                  placeholder="Search users..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-amber-400 focus:bg-white focus:ring-4 focus:ring-amber-100"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
              {assignList.length === 0 ? (
                <p className="rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm font-bold text-slate-500">
                  No users match.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {assignList.map((u) => {
                    const checked = assignSelected.includes(u.UserId)
                    const current = roleOf(u)
                    const holdsOther = current && u.UserRoleId !== assignRole.id
                    return (
                      <label
                        key={u.UserId}
                        className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition-all ${
                          checked
                            ? 'border-amber-300 bg-amber-50 shadow-sm'
                            : 'border-slate-100 bg-white hover:border-amber-200 hover:bg-amber-50/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAssignUser(u.UserId)}
                          className="h-4 w-4 shrink-0 cursor-pointer accent-amber-500"
                        />
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-black text-white shadow-sm ${avatarGradient(u.UserId)}`}>
                          {initialsOf(u.UserName || '-')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-slate-900">
                            {u.UserName || '-'}
                            <span className="ml-1.5 font-mono text-[11px] font-semibold text-slate-400">#{u.UserId}</span>
                          </span>
                          <span className="block text-[11px] font-semibold text-slate-400">
                            {u.Active === 'Y' ? 'Active' : 'Inactive'}
                            {current ? ` · ${current}` : ' · No role'}
                            {holdsOther ? ' → moves here on save' : ''}
                          </span>
                        </span>
                        {checked && <BadgeCheck className="h-4 w-4 shrink-0 text-amber-500" />}
                      </label>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-2.5 border-t border-slate-100 px-5 py-4">
              <button
                type="button"
                onClick={closeAssign}
                className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAssign}
                disabled={assignSaving}
                className="flex-1 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-sm font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
              >
                {assignSaving ? 'Saving...' : `Save (${assignSelected.length})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={closeModal} />
          <div className="rise-in relative w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-indigo-500/30 blur-3xl" />
                <div className="absolute -left-6 bottom-[-3rem] h-28 w-28 rounded-full bg-cyan-400/20 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-cyan-500 shadow-lg shadow-sky-500/30">
                    {modalMode === 'add' ? <Plus className="h-5 w-5" /> : <PencilLine className="h-5 w-5" />}
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">
                      {modalMode === 'add' ? 'Add User' : 'Edit User'}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {modalMode === 'add'
                        ? 'Create a new account for your team.'
                        : `Updating ${editing?.UserName || 'user'} (ID ${editing?.UserId ?? '-'})`}
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeModal}
                  className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                  Username *
                </span>
                <input
                  value={form.UserName}
                  onChange={(e) => setForm((s) => ({ ...s, UserName: e.target.value }))}
                  required
                  maxLength={20}
                  placeholder="e.g. frontdesk01"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                  Password{modalMode === 'add' ? ' *' : ''}
                </span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.Password}
                    onChange={(e) => setForm((s) => ({ ...s, Password: e.target.value }))}
                    required={modalMode === 'add'}
                    placeholder={modalMode === 'edit' ? 'Leave blank to keep current' : 'Set a strong password'}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 pr-11 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                    Status
                  </span>
                  <select
                    value={form.Active}
                    onChange={(e) => setForm((s) => ({ ...s, Active: e.target.value }))}
                    className="mt-1.5 w-full cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  >
                    <option value="Y">Active</option>
                    <option value="N">Inactive</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                    Role
                  </span>
                  <select
                    value={form.UserRoleId}
                    onChange={(e) => setForm((s) => ({ ...s, UserRoleId: e.target.value }))}
                    className="mt-1.5 w-full cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                  >
                    <option value="0">No role</option>
                    {roles.map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] text-slate-400">
                    Roles are name-only. Create new ones in the Roles section above; permissions stay per-user on Access Control.
                  </span>
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                  Allowed IP(s)
                </span>
                <input
                  value={form.AllowedIP}
                  onChange={(e) => setForm((s) => ({ ...s, AllowedIP: e.target.value }))}
                  placeholder="e.g. 192.168.1.1, 127.0.0.1 (comma separated) or * for any"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 font-mono text-[13px] text-slate-900 shadow-sm outline-none transition-all placeholder:font-sans placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">
                  Blocked IP(s)
                </span>
                <input
                  value={form.BlockedIP}
                  onChange={(e) => setForm((s) => ({ ...s, BlockedIP: e.target.value }))}
                  placeholder="e.g. 198.51.100.9 (comma separated, blank = none)"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 font-mono text-[13px] text-slate-900 shadow-sm outline-none transition-all placeholder:font-sans placeholder:text-slate-400 focus:border-red-300 focus:bg-white focus:ring-4 focus:ring-red-100"
                />
                <span className="mt-1 block text-[11px] text-slate-400">Blocked wins over allowed, even for existing sessions.</span>
              </label>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 py-3 text-sm font-black text-white shadow-lg shadow-sky-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : modalMode === 'add' ? 'Create User' : 'Update User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
