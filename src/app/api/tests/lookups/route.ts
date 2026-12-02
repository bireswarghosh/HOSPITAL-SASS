import { NextResponse } from 'next/server'
import { getHospitalSession } from '@/lib/dal'
import { listSampleTypeOptions, listSubDepartments } from '@/lib/test-master-fields'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  try {
    const [subDepartments, sampleTypes] = await Promise.all([
      listSubDepartments(session.hospitalId),
      listSampleTypeOptions(session.hospitalId),
    ])
    return NextResponse.json({ success: true, subDepartments, sampleTypes })
  } catch (e) {
    console.error('test lookups error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
