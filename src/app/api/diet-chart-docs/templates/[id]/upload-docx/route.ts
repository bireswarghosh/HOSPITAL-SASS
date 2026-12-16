import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { uploadDocxBufferToTemplate } from '@/lib/diet-chart'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, ctx: Ctx) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { id } = await ctx.params
  const tplId = parseInt(id, 10)
  if (!Number.isFinite(tplId)) {
    return NextResponse.json({ success: false, message: 'Invalid template id' }, { status: 400 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file')
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ success: false, message: 'No file uploaded.' }, { status: 400 })
    }
    const lower = file.name.toLowerCase()
    if (!lower.endsWith('.docx') && !lower.endsWith('.html') && !lower.endsWith('.htm')) {
      return NextResponse.json(
        { success: false, message: 'Only .docx or .html/.htm files are allowed.' },
        { status: 400 }
      )
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const data = await uploadDocxBufferToTemplate(tenant.hospitalId, tplId, file.name, buffer)
    return NextResponse.json({
      success: true,
      message: 'File uploaded and synchronized successfully.',
      data,
    })
  } catch (e) {
    console.error('diet-chart-docs upload error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message }, { status: 500 })
  }
}
