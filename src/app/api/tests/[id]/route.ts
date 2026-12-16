import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import {
  findDuplicateTest,
  findDuplicateTestCode,
  sanitizeTestMaster,
  testReferenceCount,
} from '@/lib/test-master-fields'

export const dynamic = 'force-dynamic'

async function loadOwnedTest(testId: number) {
  const session = await getSession()
  if (!session) return { error: NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 }) }
  const tenant = await getTenant()
  if (!tenant) {
    return { error: NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 }) }
  }
  const row = await prisma.test.findFirst({ where: { TestId: testId, hospital_id: tenant.hospitalId } })
  if (!row) {
    return {
      error: NextResponse.json({ success: false, message: 'Test not found' }, { status: 404 }),
    }
  }
  return { row, tenant }
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId)) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const loaded = await loadOwnedTest(testId)
  if ('error' in loaded) return loaded.error

  const references = await testReferenceCount(testId)
  return NextResponse.json({ success: true, data: loaded.row, references })
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId)) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const loaded = await loadOwnedTest(testId)
  if ('error' in loaded) return loaded.error

  const body = (await request.json().catch(() => null)) ?? {}
  const payload =
    typeof body === 'object' && body !== null && !Object.prototype.hasOwnProperty.call(body, 'Test')
      ? { ...body, Test: loaded.row.Test ?? '' }
      : body
  const parsed = sanitizeTestMaster(payload)
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 })
  const { fields } = parsed

  try {
    const [nameClash, codeClash] = await Promise.all([
      findDuplicateTest(fields.Test, loaded.tenant.hospitalId, testId),
      findDuplicateTestCode(fields.TestCode, loaded.tenant.hospitalId, testId),
    ])
    if (nameClash) {
      return NextResponse.json(
        { success: false, error: `Test "${fields.Test}" already exists` },
        { status: 409 }
      )
    }
    if (codeClash) {
      return NextResponse.json(
        { success: false, error: `Test code "${fields.TestCode}" is already used by another test` },
        { status: 409 }
      )
    }

    const updated = await prisma.test.update({ where: { TestId: testId }, data: fields })
    return NextResponse.json(
      { success: true, data: updated, message: 'Test updated successfully' },
      { status: 200 }
    )
  } catch (e) {
    console.error('test update error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const testId = parseInt(id, 10)
  if (Number.isNaN(testId)) {
    return NextResponse.json({ success: false, message: 'Invalid test id' }, { status: 400 })
  }

  const loaded = await loadOwnedTest(testId)
  if ('error' in loaded) return loaded.error

  try {
    await prisma.test.update({ where: { TestId: testId }, data: { Active: 0 } })
    const references = await testReferenceCount(testId, loaded.tenant.hospitalId)
    return NextResponse.json({
      success: true,
      references,
      message:
        references > 0
          ? `Test archived. ${references} saved estimate line(s) still reference it and are kept.`
          : 'Test archived successfully',
    })
  } catch (e) {
    console.error('test archive error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
