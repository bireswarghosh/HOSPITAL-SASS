import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSuperAdminAccount } from '@/lib/superadmin'
import { prisma } from '@/lib/prisma'
import { Building2, CheckCircle2, ClipboardList, KeyRound, PhoneCall } from 'lucide-react'
import { StatCard } from '@/components/saas-admin/ui'
import LeadsTable from './leads-table'

export const metadata = { title: 'Leads · Platform Administration' }

/**
 * Leads inbox for the platform portal at `/saas-admin/leads`.
 *
 * Every submit on the public `/hospital-registration` page lands here as a
 * `hospital_lead` row — never as a hospital. Tenants are only created by an
 * explicit manual onboarding from `/saas-admin/hospitals`, and trial access
 * is issued per lead onto the demo hospital from the table below.
 */
export default async function LeadsPage() {
  if (!(await getSuperAdminAccount())) redirect('/saas-admin/signed-out')

  const [leads, hospitals] = await Promise.all([
    prisma.hospital_lead.findMany({
      orderBy: { created_at: 'desc' },
      select: {
        id: true,
        hospital_name: true,
        business_type: true,
        speciality: true,
        hospital_email: true,
        phone: true,
        address: true,
        city: true,
        state: true,
        pin_code: true,
        no_of_beds: true,
        contact_name: true,
        contact_email: true,
        contact_phone: true,
        notes: true,
        status: true,
        demo_hospital_id: true,
        demo_username: true,
        demo_issued_at: true,
        converted_hospital_id: true,
        created_at: true,
      },
    }),
    prisma.hospital.findMany({
      where: { status: 'active' },
      orderBy: [{ is_demo: 'desc' }, { hospital_name: 'asc' }],
      select: { hospital_id: true, hospital_name: true, hospital_code: true, is_demo: true },
    }),
  ])

  const counts = new Map<string, number>()
  for (const lead of leads) counts.set(lead.status, (counts.get(lead.status) ?? 0) + 1)
  const pending = (counts.get('new') ?? 0) + (counts.get('contacted') ?? 0)
  const converted = counts.get('converted') ?? 0
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const thisWeek = leads.filter((l) => l.created_at.getTime() >= weekAgo).length

  return (
    <div className="flex flex-col gap-3">
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-6rem] h-72 w-72 rounded-full bg-amber-500/50 blur-3xl" />
          <div className="absolute bottom-[-8rem] left-[28%] h-64 w-64 rounded-full bg-orange-500/35 blur-3xl" style={{ animationDelay: '-3s' }} />
        </div>
        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-amber-500/40"
            style={{ background: 'linear-gradient(135deg,#f59e0b,#ea580c)' }}
          >
            <PhoneCall className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-[0.28em] text-amber-300">Pipeline · Inbox</p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">Leads</h1>
            <p className="mt-1 max-w-2xl text-[12px] font-semibold text-slate-300">
              Every <span className="font-mono text-amber-200">/hospital-registration</span> demo request lands
              here as a lead — <span className="text-white">never as a hospital</span>. Qualify on call,
              issue a demo login, then onboard manually from{' '}
              <Link href="/saas-admin/hospitals" className="underline decoration-amber-400/60 underline-offset-2 hover:text-white">
                Hospitals →
              </Link>
            </p>
          </div>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard
          label="Total leads"
          value={leads.length}
          hint="demo requests"
          icon={<Building2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#f59e0b,#ea580c)"
        />
        <StatCard
          label="Awaiting action"
          value={pending}
          hint="new + contacted"
          icon={<ClipboardList className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#eab308,#a1620f)"
        />
        <StatCard
          label="This week"
          value={thisWeek}
          hint="last 7 days"
          icon={<PhoneCall className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#0ea5e9,#0369a1)"
        />
        <StatCard
          label="Converted"
          value={converted}
          hint="became hospitals"
          icon={<CheckCircle2 className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#047857)"
        />
      </div>

      <LeadsTable
        leads={leads.map((l) => ({
          id: l.id,
          hospital_name: l.hospital_name,
          business_type: l.business_type,
          speciality: l.speciality,
          hospital_email: l.hospital_email,
          phone: l.phone,
          address: l.address,
          city: l.city,
          state: l.state,
          pin_code: l.pin_code,
          no_of_beds: l.no_of_beds,
          contact_name: l.contact_name,
          contact_email: l.contact_email,
          contact_phone: l.contact_phone,
          notes: l.notes,
          status: l.status,
          demo_hospital_id: l.demo_hospital_id,
          demo_username: l.demo_username,
          demo_issued_at: l.demo_issued_at ? l.demo_issued_at.toISOString() : null,
          converted_hospital_id: l.converted_hospital_id,
          created_at: l.created_at.toISOString(),
        }))}
        hospitals={hospitals.map((h) => ({
          id: h.hospital_id,
          name: h.hospital_name,
          code: h.hospital_code,
          isDemo: h.is_demo,
        }))}
      />

      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
        <KeyRound className="h-3.5 w-3.5" />
        Demo logins are trial accounts on the demo hospital — issue one per lead, read the password out once, and delete the lead if it goes cold.
      </p>
    </div>
  )
}
