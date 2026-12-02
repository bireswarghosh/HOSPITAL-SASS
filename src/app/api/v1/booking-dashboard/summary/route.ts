import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Range = { gte: Date; lt: Date }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function dayRange(value: string): Range | null {
  if (!DATE_RE.test(value)) return null
  const gte = new Date(`${value}T00:00:00`)
  const lt = new Date(gte)
  lt.setDate(lt.getDate() + 1)
  return { gte, lt }
}

function spansRange(from: string, to: string): Range | null {
  const start = dayRange(from)
  const end = dayRange(to)
  if (!start || !end) return null
  return { gte: start.gte, lt: end.lt }
}

/** Same status buckets as the legacy controller. */
function countStatuses(list: Array<{ status?: string | null; paymentStatus?: string | null }>, completeKey = 'completed') {
  let pending = 0
  let confirmed = 0
  let completed = 0
  let cancelled = 0
  for (const item of list) {
    const s = (item.status || item.paymentStatus || 'pending').toLowerCase()
    if (s === 'pending') pending++
    else if (
      s === 'confirmed' ||
      s === 'in-progress' ||
      s === 'processing' ||
      s === 'accepted' ||
      s === 'in_transit' ||
      s === 'sample_collected'
    ) confirmed++
    else if (s === 'completed' || s === 'delivered' || s === completeKey) completed++
    else if (s === 'cancelled' || s === 'rejected' || s === 'failed') cancelled++
    else pending++
  }
  return { total: list.length, pending, confirmed, completed, cancelled }
}

const num = (v: unknown) => Number(v ?? 0) || 0

/**
 * Port of legacy `GET /booking-dashboard/summary`
 * (controllers/bookingDashboard.controller.js) — the endpoint behind the Vite
 * `BookingDashboard.jsx` cockpit. Same query parameters and response shape:
 *
 *   ?date=YYYY-MM-DD | ?date=all | ?fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD
 *
 * Returns the six service categories, status buckets, all-time counters,
 * patient stats, system counters and a unified newest-first activity feed.
 */
export async function GET(req: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  try {
    const sp = req.nextUrl.searchParams
    const date = sp.get('date') ?? ''
    const fromDate = sp.get('fromDate') ?? ''
    const toDate = sp.get('toDate') ?? ''

    let displayFilter = 'Today'
    let range: Range | null = null

    if (fromDate && toDate) {
      const r = spansRange(fromDate, toDate)
      if (!r) {
        return NextResponse.json(
          { success: false, message: 'fromDate and toDate must be YYYY-MM-DD' },
          { status: 400 }
        )
      }
      range = r
      displayFilter = `${fromDate} to ${toDate}`
    } else if (date === 'all') {
      displayFilter = 'All Time'
    } else {
      const target = DATE_RE.test(date) ? date : new Date().toISOString().slice(0, 10)
      range = dayRange(target)
      displayFilter = target
    }

    // Every query is tenant-scoped: the dashboard must never count another
    // hospital's bookings. Prescription deliveries have no hospital column, so
    // they are scoped through the patient relation.
    const hospitalId = session.hospitalId
    const tenant = { hospital_id: hospitalId }
    const pickWhere = { ...tenant, ...(range ? { createdAt: range } : {}) }
    const nursingWhere = {
      ...tenant,
      ...(range ? { OR: [{ createdAt: range }, { start_date: range }] } : {}),
    }
    const diagWhere = {
      ...tenant,
      ...(range ? { OR: [{ booking_date: range }, { created_at: range }] } : {}),
    }
    const prescWhere = {
      appointment_booking_app_patient: { hospital_id: hospitalId },
      ...(range ? { createdAt: range } : {}),
    }
    const pkgWhere = { ...tenant, ...(range ? { purchaseDate: range } : {}) }
    const apptWhere = {
      ...tenant,
      ...(range ? { OR: [{ date: range }, { createdAt: range }] } : {}),
    }
    const patientWhere = { ...tenant, ...(range ? { createdAt: range } : {}) }

    const [
      pickups,
      nursing,
      diagnostic,
      prescriptions,
      packages,
      appointments,
      pickupAll,
      nursingAll,
      diagAll,
      prescAll,
      pkgAllTime,
      apptAll,
      totalPatients,
      newPatients,
      totalAmbulances,
      totalNursingPackages,
      totalBanners,
      razorpay,
      genericMedicines,
    ] = await Promise.all([
      // Explicit selects: some PostgreSQL tables lag behind schema.prisma
      // (columns such as driver_id / assigned_nurse_id are not migrated yet),
      // so selecting `*` makes the whole endpoint fail with P2022.
      prisma.appointment_booking_app_ambulance_pickup.findMany({
        where: pickWhere,
        select: {
          id: true,
          patient_id: true,
          name: true,
          phone_number: true,
          pickup_area: true,
          pickup_address: true,
          destination_area: true,
          destination_address: true,
          status: true,
          createdAt: true,
          appointment_booking_app_patient: { select: { fullName: true } },
        },
        orderBy: { id: 'desc' },
      }),
      prisma.appointment_booking_app_nursing_bookings.findMany({
        where: nursingWhere,
        select: {
          id: true,
          patient_id: true,
          patient_name: true,
          phone_number: true,
          status: true,
          createdAt: true,
          start_date: true,
          nursing_package_id: true,
          appointment_booking_app_patient: { select: { fullName: true } },
          appointment_booking_app_nursing_packages: {
            select: {
              package_name: true,
              duration: true,
              appointment_booking_app_nursing_category: { select: { name: true } },
            },
          },
        },
        orderBy: { id: 'desc' },
      }),
      prisma.diagnostic_bookings.findMany({
        where: diagWhere,
        select: {
          id: true,
          name: true,
          phone: true,
          test_id: true,
          booking_date: true,
          status: true,
          created_at: true,
          appointment_date: true,
        },
        orderBy: { id: 'desc' },
      }),
      prisma.appointment_booking_app_prescription_delivery.findMany({
        where: prescWhere,
        select: {
          id: true,
          name: true,
          phone_number: true,
          delivery_type: true,
          home_delivery_location: true,
          status: true,
          createdAt: true,
          appointment_booking_app_patient: { select: { fullName: true } },
        },
        orderBy: { id: 'desc' },
      }),
      prisma.appointment_booking_app_package_purchases.findMany({
        where: pkgWhere,
        include: {
          appointment_booking_app_patient: { select: { fullName: true, mobileNo: true } },
          appointment_booking_app_health_packages: { select: { packageName: true, packagePrice: true } },
        },
        orderBy: { id: 'desc' },
      }),
      prisma.appointment_booking_app_appointments.findMany({
        where: apptWhere,
        include: {
          appointment_booking_app_patient: { select: { fullName: true, mobileNo: true } },
          doctormaster: { select: { Doctor: true, Qualification: true } },
        },
        orderBy: { id: 'desc' },
      }),
      prisma.appointment_booking_app_ambulance_pickup.count({ where: tenant }),
      prisma.appointment_booking_app_nursing_bookings.count({ where: tenant }),
      prisma.diagnostic_bookings.count({ where: tenant }),
      prisma.appointment_booking_app_prescription_delivery.count({ where: prescWhere }),
      prisma.appointment_booking_app_package_purchases.aggregate({
        where: tenant,
        _count: { id: true },
        _sum: { purchaseAmount: true },
      }),
      prisma.appointment_booking_app_appointments.count({ where: tenant }),
      prisma.appointment_booking_app_patient.count({ where: tenant }),
      prisma.appointment_booking_app_patient.count({ where: patientWhere }),
      prisma.appointment_booking_app_ambulance.count({ where: tenant }),
      prisma.appointment_booking_app_nursing_packages.count({ where: tenant }),
      prisma.appointment_booking_app_banners.count({ where: { ...tenant, is_active: 1 } }),
      prisma.appointment_booking_app_rozerpaysecrect.findFirst({
        select: { razorpay_key: true },
      }),
      prisma.generic_medicines.count().catch(() => 0),
    ])

    // Diagnostic test names for the feed.
    const testIds = [...new Set(diagnostic.map((d) => d.test_id))]
    const tests = testIds.length
      ? await prisma.test.findMany({
          where: { TestId: { in: testIds } },
          select: { TestId: true, Test: true, Rate: true },
        })
      : []
    const testMap = new Map(tests.map((t) => [t.TestId, t]))

    const pickupStats = countStatuses(pickups)
    const nursingStats = countStatuses(nursing)
    const diagnosticStats = countStatuses(diagnostic)
    const prescStats = countStatuses(prescriptions, 'delivered')
    const pkgStats = countStatuses(packages, 'completed')
    const apptStats = countStatuses(appointments, 'completed')

    const totalFiltered =
      pickupStats.total +
      nursingStats.total +
      diagnosticStats.total +
      prescStats.total +
      pkgStats.total +
      apptStats.total
    const totalPending =
      pickupStats.pending +
      nursingStats.pending +
      diagnosticStats.pending +
      prescStats.pending +
      pkgStats.pending +
      apptStats.pending
    const totalConfirmed =
      pickupStats.confirmed +
      nursingStats.confirmed +
      diagnosticStats.confirmed +
      prescStats.confirmed +
      pkgStats.confirmed +
      apptStats.confirmed
    const totalCompleted =
      pickupStats.completed +
      nursingStats.completed +
      diagnosticStats.completed +
      prescStats.completed +
      pkgStats.completed +
      apptStats.completed

    const filteredRevenue = packages.reduce((sum, p) => sum + num(p.purchaseAmount), 0)

    const pkgCount = pkgAllTime._count.id
    const pkgRevenue = num(pkgAllTime._sum.purchaseAmount)

    const feed = [
      ...pickups.map((p) => ({
        id: `pickup-${p.id}`,
        rawId: p.id,
        type: 'Ambulance Pickup',
        icon: 'fa-truck-medical',
        color: '#dc3545',
        badgeBg: 'rgba(220, 53, 69, 0.15)',
        name: p.name || p.appointment_booking_app_patient?.fullName || 'Emergency Patient',
        phone: p.phone_number || 'N/A',
        info: `${p.pickup_area || p.pickup_address || 'Pickup'} ➔ ${p.destination_area || p.destination_address || 'Hospital'}`,
        status: p.status || 'pending',
        time: p.createdAt,
        service: 'pickup',
      })),
      ...nursing.map((n) => {
        const pkg = n.appointment_booking_app_nursing_packages
        return {
          id: `nursing-${n.id}`,
          rawId: n.id,
          type: 'Nursing Care',
          icon: 'fa-user-nurse',
          color: '#0d6efd',
          badgeBg: 'rgba(13, 110, 253, 0.15)',
          name:
            n.patient_name ||
            n.appointment_booking_app_patient?.fullName ||
            'Care Patient',
          phone: n.phone_number || 'N/A',
          info: `${pkg?.package_name || 'Home Nursing'} (${pkg?.duration || 'Care Plan'})`,
          status: n.status || 'pending',
          time: n.createdAt || n.start_date,
          service: 'nursing',
        }
      }),
      ...diagnostic.map((d) => {
        const t = testMap.get(d.test_id)
        return {
          id: `diag-${d.id}`,
          rawId: d.id,
          type: 'Diagnostic Test',
          icon: 'fa-microscope',
          color: '#6f42c1',
          badgeBg: 'rgba(111, 66, 193, 0.15)',
          name: d.name || 'Lab Patient',
          phone: d.phone || 'N/A',
          info: `${t?.Test || 'Clinical Test'} - ${d.appointment_date ? 'Scheduled Visit' : 'Lab Visit'}`,
          status: d.status || 'pending',
          time: d.booking_date || d.created_at,
          service: 'diagnostic',
        }
      }),
      ...prescriptions.map((pr) => ({
        id: `presc-${pr.id}`,
        rawId: pr.id,
        type: 'Prescription Delivery',
        icon: 'fa-prescription-bottle-medical',
        color: '#198754',
        badgeBg: 'rgba(25, 135, 84, 0.15)',
        name: pr.appointment_booking_app_patient?.fullName || pr.name || 'Pharmacy Order',
        phone: pr.phone_number || 'N/A',
        info: `${pr.delivery_type === 'home_delivery' ? 'Home Delivery' : 'Store Pickup'} - ${pr.home_delivery_location || 'Address'}`,
        status: pr.status || 'pending',
        time: pr.createdAt,
        service: 'prescription',
      })),
      ...packages.map((pkg) => ({
        id: `pkg-${pkg.id}`,
        rawId: pkg.id,
        type: 'Health Package',
        icon: 'fa-box-heart',
        color: '#fd7e14',
        badgeBg: 'rgba(253, 126, 20, 0.15)',
        name:
          pkg.appointment_booking_app_patient?.fullName || `Patient #${pkg.patientId}`,
        phone: pkg.appointment_booking_app_patient?.mobileNo || 'N/A',
        info: `${pkg.appointment_booking_app_health_packages?.packageName || 'Package Checkup'} (₹${num(pkg.purchaseAmount)})`,
        status: pkg.paymentStatus || 'completed',
        time: pkg.purchaseDate,
        service: 'package',
      })),
      ...appointments.map((a) => ({
        id: `appt-${a.id}`,
        rawId: a.id,
        type: 'Doctor Consultation',
        icon: 'fa-user-doctor',
        color: '#20c997',
        badgeBg: 'rgba(32, 201, 151, 0.15)',
        name: a.appointment_booking_app_patient?.fullName || `Patient #${a.patient_id}`,
        phone: a.appointment_booking_app_patient?.mobileNo || 'N/A',
        info: `${a.doctormaster?.Doctor || 'Specialist Doctor'} (${a.appointment_type || 'OPD'} - ${a.time || 'Schedule'})`,
        status: a.status || 'confirmed',
        time: a.date || a.createdAt,
        service: 'appointment',
      })),
    ].sort((a, b) => new Date(b.time || 0).getTime() - new Date(a.time || 0).getTime())

    return NextResponse.json({
      success: true,
      displayFilter,
      summary: {
        totalFiltered,
        totalPending,
        totalConfirmed,
        totalCompleted,
        filteredRevenue,
        allTimeTotals: {
          pickup: pickupAll,
          nursing: nursingAll,
          diagnostic: diagAll,
          prescription: prescAll,
          packagePurchases: pkgCount,
          totalRevenue: pkgRevenue,
          appointments: apptAll,
          patients: totalPatients,
          grandTotalBookings:
            pickupAll + nursingAll + diagAll + prescAll + pkgCount + apptAll,
        },
      },
      patientStats: {
        totalPatients,
        newPatientsInRange: newPatients,
      },
      systemCounters: {
        ambulances: totalAmbulances,
        nursingPackages: totalNursingPackages,
        banners: totalBanners,
        genericMedicines,
        razorpayConfigured: Boolean(razorpay?.razorpay_key),
      },
      categories: {
        pickup: { stats: pickupStats, items: pickups },
        nursing: { stats: nursingStats, items: nursing },
        diagnostic: { stats: diagnosticStats, items: diagnostic },
        prescription: { stats: prescStats, items: prescriptions },
        package: { stats: pkgStats, items: packages },
        appointment: { stats: apptStats, items: appointments },
      },
      recentFeed: feed,
    })
  } catch (err) {
    console.error('Booking dashboard summary error:', err)
    return NextResponse.json(
      {
        success: false,
        message: 'Failed to get booking dashboard summary',
        error: err instanceof Error ? err.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
