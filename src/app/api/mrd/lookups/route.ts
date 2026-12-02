import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'

export const dynamic = 'force-dynamic'

/** GET /api/mrd/lookups — tenant-scoped selectors for document forms. */
export async function GET() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const [categories, subcategories, tags, stages, folders, users] = await Promise.all([
    prisma.mrd_category.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { title: 'asc' } }),
    prisma.mrd_subcategory.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { title: 'asc' } }),
    prisma.mrd_tag.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { title: 'asc' } }),
    prisma.mrd_stage.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { title: 'asc' } }),
    prisma.mrd_folder.findMany({ where: { hospital_id: access.hospitalId }, orderBy: { name: 'asc' } }),
    prisma.hospital_user.findMany({
      where: { hospital_id: access.hospitalId, is_active: true, user_id: { not: null } },
      select: { user_id: true, role: true },
      orderBy: { id: 'asc' },
    }),
  ])

  const userIds = users.map((user) => user.user_id).filter((id): id is number => id !== null)
  const people = userIds.length
    ? await prisma.authentication.findMany({
        where: { UserId: { in: userIds } },
        select: { UserId: true, UserName: true, display_name: true, Admin: true },
      })
    : []
  const byId = new Map(people.map((person) => [person.UserId, person]))

  return NextResponse.json({
    success: true,
    data: {
      categories,
      subcategories,
      tags,
      stages,
      folders,
      users: users
        .map((member) => {
          const person = member.user_id ? byId.get(member.user_id) : undefined
          return person
            ? { id: person.UserId, name: person.display_name ?? person.UserName ?? `User ${person.UserId}`, role: member.role, admin: person.Admin }
            : null
        })
        .filter(Boolean),
      access: {
        userId: access.userId,
        canCreate: access.canCreate,
        canManage: access.canManage,
        canDelete: access.canDelete,
        canViewAll: access.canViewAll,
        canManageTaxonomy: access.canManageTaxonomy,
        canManageFolders: access.canManageFolders,
        canArchive: access.canArchive,
        canTrash: access.canTrash,
      },
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}
