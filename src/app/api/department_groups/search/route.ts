import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request:Request){
  const session=await getHospitalSession(); if(!session) return NextResponse.json({success:false},{status:401})
  const { searchParams } = new URL(request.url); const q=searchParams.get('search')||''
  const rows = q
    ? await prisma.$queryRaw`SELECT * FROM depgroup WHERE "hospital_id" = ${session.hospitalId}::integer AND LOWER("DepGroup") LIKE ${'%' + q.toLowerCase() + '%'} ORDER BY "DepGroupId" ASC` as unknown as Array<Record<string,unknown>>
    : await prisma.$queryRaw`SELECT * FROM depgroup WHERE "hospital_id" = ${session.hospitalId}::integer ORDER BY "DepGroupId" ASC` as unknown as Array<Record<string,unknown>>
  return NextResponse.json({success:true, data: rows})
}
