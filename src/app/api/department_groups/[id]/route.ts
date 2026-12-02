import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function PUT(request:Request, {params}:{params:Promise<{id:string}>}){
  const session=await getHospitalSession(); if(!session) return NextResponse.json({success:false},{status:401})
  const {id}=await params; const body=await request.json().catch(()=>null)
  const nid = Number(id)
  await prisma.$executeRaw`UPDATE depgroup SET "DepGroup"=${body.DepGroup ?? ''}, "Anst"=${body.Anst!==undefined? Number(body.Anst): 0}, "Assi"=${body.Assi!==undefined? Number(body.Assi): 0}, "Sour"=${body.Sour!==undefined? Number(body.Sour): 0} WHERE "DepGroupId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer`
  const row = await prisma.$queryRaw`SELECT * FROM depgroup WHERE "DepGroupId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer` as unknown as Array<Record<string,unknown>>
  return NextResponse.json({success:true, data: row[0]})
}
export async function DELETE(_request:Request, {params}:{params:Promise<{id:string}>}){
  const session=await getHospitalSession(); if(!session) return NextResponse.json({success:false},{status:401})
  const {id}=await params; const nid = Number(id)
  await prisma.$executeRaw`DELETE FROM depgroup WHERE "DepGroupId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer`
  return NextResponse.json({success:true})
}
