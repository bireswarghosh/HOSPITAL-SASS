import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  Archive,
  ArrowRight,
  FileText,
  FolderHeart,
  HardDrive,
  Layers,
  Plus,
  ShieldCheck,
  Tags,
  Trash2,
} from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'

export const dynamic = 'force-dynamic'

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

export default async function MrdDashboardPage() {
  const access = await getMrdAccess()
  if (!access) redirect('/')

  const ownScope = access.canViewAll ? {} : { created_by: access.userId }
  const [documents, archived, trashed, categories, folders, tags, files, recent] = await Promise.all([
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: null, archived: false, ...ownScope } }),
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: null, archived: true, ...ownScope } }),
    prisma.mrd_document.count({ where: { hospital_id: access.hospitalId, deleted_at: { not: null }, ...ownScope } }),
    prisma.mrd_category.count({ where: { hospital_id: access.hospitalId } }),
    prisma.mrd_folder.count({ where: { hospital_id: access.hospitalId } }),
    prisma.mrd_tag.count({ where: { hospital_id: access.hospitalId } }),
    prisma.mrd_document_file.aggregate({ where: { hospital_id: access.hospitalId }, _count: { id: true }, _sum: { size_bytes: true } }),
    prisma.mrd_document.findMany({
      where: { hospital_id: access.hospitalId, deleted_at: null, archived: false, ...ownScope },
      orderBy: { created_at: 'desc' },
      take: 6,
      select: { id: true, document_no: true, name: true, created_at: true, created_by_name: true, category_id: true },
    }),
  ])

  const categoryIds = recent.map((document) => document.category_id).filter((id): id is number => Boolean(id))
  const categoryRows = categoryIds.length
    ? await prisma.mrd_category.findMany({ where: { hospital_id: access.hospitalId, id: { in: categoryIds } }, select: { id: true, title: true } })
    : []
  const categoryById = new Map(categoryRows.map((category) => [category.id, category.title]))

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-6rem] h-72 w-72 rounded-full bg-indigo-500/35 blur-3xl" />
          <div className="absolute bottom-[-7rem] left-[30%] h-64 w-64 rounded-full bg-fuchsia-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
              <FolderHeart className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-cyan-300">Medical Records Department</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">MRD Documents</h1>
              <p className="mt-1 max-w-2xl text-xs text-slate-300">Secure hospital document storage, versioning, folders and record audit in one workspace.</p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                <span className="rounded-full bg-white/10 px-2.5 py-1 ring-1 ring-white/15">{documents} active documents</span>
                <span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">{folders} folders</span>
                <span className="rounded-full bg-white/5 px-2.5 py-1 text-slate-300 ring-1 ring-white/10">{formatBytes(files._sum.size_bytes ?? 0)} stored</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/mrd/documents" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-indigo-900 shadow-lg shadow-black/20 transition hover:bg-cyan-50"><FileText className="h-4 w-4" /> All Documents</Link>
            {access.canCreate ? <Link href="/mrd/documents?upload=1" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"><Plus className="h-4 w-4" /> Upload</Link> : null}
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            { label: 'Active Documents', value: documents, icon: FileText, tone: 'from-sky-500 to-blue-600 shadow-sky-500/30' },
            { label: 'Folders', value: folders, icon: FolderHeart, tone: 'from-indigo-500 to-violet-600 shadow-indigo-500/30' },
            { label: 'Files Stored', value: files._count.id, icon: HardDrive, tone: 'from-fuchsia-500 to-pink-600 shadow-fuchsia-500/30' },
            { label: 'Storage Used', value: formatBytes(files._sum.size_bytes ?? 0), icon: HardDrive, tone: 'from-emerald-500 to-teal-600 shadow-emerald-500/30' },
          ].map((stat) => (
            <div key={stat.label} className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2.5 backdrop-blur">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${stat.tone} text-white shadow`}>
                <stat.icon className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black">{String(stat.value)}</span>
                <span className="mt-1 block text-[9px] font-black uppercase tracking-[0.14em] text-slate-300">{stat.label}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Categories', value: categories, href: '/mrd/categories', icon: Layers, desc: 'Record types', border: 'border-l-sky-500', iconTone: 'bg-sky-50 text-sky-600' },
          { label: 'Tags', value: tags, href: '/mrd/tags', icon: Tags, desc: 'Labels', border: 'border-l-violet-500', iconTone: 'bg-violet-50 text-violet-600' },
          { label: 'Archived', value: archived, href: '/mrd/archive', icon: Archive, desc: 'Closed records', border: 'border-l-amber-500', iconTone: 'bg-amber-50 text-amber-600' },
          { label: 'Trash', value: trashed, href: '/mrd/trash', icon: Trash2, desc: 'Recover or remove', border: 'border-l-rose-500', iconTone: 'bg-rose-50 text-rose-600' },
        ].map((card) => {
          const Icon = card.icon
          return (
            <Link key={card.label} href={card.href} className={`group flex items-center gap-3 rounded-xl border border-slate-200 border-l-4 ${card.border} bg-white px-3 py-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md`}>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconTone}`}><Icon className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">{card.label}</p>
                <p className="text-xl leading-none font-black text-slate-900">{card.value}</p>
                <p className="mt-0.5 text-[9px] font-semibold text-slate-400">{card.desc}</p>
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
            </Link>
          )
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-indigo-50/50 px-4 py-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
              <FileText className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-black text-slate-900">Recent Documents</h2>
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Latest records in your scope</p>
            </div>
            <Link href="/mrd/documents" className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-black text-indigo-700 ring-1 ring-indigo-100 transition hover:bg-indigo-50">View all <ArrowRight className="h-3 w-3" /></Link>
          </div>
          {recent.length ? (
            <div className="divide-y divide-slate-100 p-2">
              {recent.map((document, index) => (
                <Link key={document.id} href={`/mrd/documents/${document.id}`} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-indigo-50/40">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${
                    ['from-sky-500 to-blue-600', 'from-indigo-500 to-violet-600', 'from-fuchsia-500 to-pink-500', 'from-emerald-500 to-teal-600', 'from-amber-500 to-orange-500', 'from-rose-500 to-red-500'][index % 6]
                  }`}>
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-slate-900 transition group-hover:text-indigo-700">{document.name}</p>
                    <p className="text-[10px] text-slate-500">
                      <span className="font-mono text-slate-600">{document.document_no}</span>
                      <span className="mx-1 text-slate-300">·</span>
                      {document.category_id ? categoryById.get(document.category_id) ?? 'Uncategorised' : 'Uncategorised'}
                    </p>
                  </div>
                  <div className="hidden text-right text-[10px] text-slate-400 sm:block">
                    <p className="font-semibold text-slate-600">{new Date(document.created_at).toLocaleDateString('en-IN')}</p>
                    <p>{document.created_by_name ?? ''}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="px-4 py-12 text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-400 ring-1 ring-indigo-100"><FileText className="h-8 w-8" /></span>
              <p className="mt-3 text-xs font-black text-slate-700">No documents yet</p>
              <p className="text-[10px] text-slate-500">Upload the first medical record to get started.</p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-600 p-4 text-white shadow-lg shadow-emerald-500/25">
            <div aria-hidden className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-white/15 blur-2xl" />
            <div className="relative flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"><ShieldCheck className="h-4 w-4" /></span>
              <div>
                <h2 className="text-xs font-black">Tenant-safe document vault</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-100">Hospital #{access.hospitalId}</p>
              </div>
            </div>
            <p className="relative mt-2 text-[10px] leading-relaxed text-emerald-50">Every document is scoped to your hospital. Files are stored privately with SHA-256 fingerprints and an append-only audit chain.</p>
            <div className="relative mt-2 flex flex-wrap gap-1">
              {['AES-256-GCM', 'SHA-256', 'Audit chain', 'Code-gated download'].map((chip) => (
                <span key={chip} className="rounded-full bg-white/15 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide ring-1 ring-white/20">{chip}</span>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-cyan-50/50 px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-md shadow-cyan-500/20">
                <FolderHeart className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-black text-slate-900">Quick Links</h2>
                <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">Jump to a workspace</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3">
              {[
                { label: 'All Documents', href: '/mrd/documents', icon: FileText, gradient: 'from-sky-500 to-blue-600' },
                { label: 'My Documents', href: '/mrd/my-documents', icon: FileText, gradient: 'from-indigo-500 to-violet-600' },
                { label: 'Folders', href: '/mrd/folders', icon: FolderHeart, gradient: 'from-amber-500 to-orange-500' },
                { label: 'Categories', href: '/mrd/categories', icon: Layers, gradient: 'from-fuchsia-500 to-pink-600' },
                { label: 'Tags', href: '/mrd/tags', icon: Tags, gradient: 'from-violet-500 to-purple-600' },
                { label: 'Stages', href: '/mrd/stages', icon: Layers, gradient: 'from-emerald-500 to-teal-600' },
                { label: 'Reminders', href: '/mrd/reminders', icon: FileText, gradient: 'from-rose-500 to-red-600' },
                { label: 'Archive', href: '/mrd/archive', icon: Archive, gradient: 'from-slate-600 to-slate-800' },
              ].map((link) => (
                <Link key={link.label} href={link.href} className="group flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2 transition hover:-translate-y-0.5 hover:border-indigo-100 hover:bg-white hover:shadow-sm">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${link.gradient} text-white shadow-sm`}>
                    <link.icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate text-[10px] font-bold text-slate-700 group-hover:text-indigo-700">{link.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
