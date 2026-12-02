import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(){
  const session=await getHospitalSession(); if(!session) return NextResponse.json({success:false},{status:401})
  const rows = await prisma.$queryRaw`SELECT "DepGroupId", "DepGroup", "Anst", "Assi", "Sour" FROM depgroup WHERE "hospital_id" = ${session.hospitalId}::integer ORDER BY "DepGroupId" ASC` as unknown as Array<{ DepGroupId:number; DepGroup:string; Anst:number; Assi:number; Sour:number }>
  return NextResponse.json({success:true, data: rows})
}
export async function POST(request:Request){
  const session=await getHospitalSession(); if(!session) return NextResponse.json({success:false},{status:401})
  const body=await request.json().catch(()=>null); if(!body?.DepGroup) return NextResponse.json({success:false, message:'DepGroup required'},{status:400})
  const nextId = await prisma.$queryRaw`SELECT COALESCE(MAX("DepGroupId"),0)+1 as nid FROM depgroup WHERE "hospital_id" = ${session.hospitalId}::integer` as unknown as Array<{nid:number}>
  const nid = Number(nextId[0]?.nid || 1)
  await prisma.$executeRaw`INSERT INTO depgroup ("DepGroupId", "DepGroup", "Anst", "Assi", "Sour", "hospital_id") VALUES (${nid}, ${body.DepGroup}, ${Number(body.Anst)||0}, ${Number(body.Assi)||0}, ${Number(body.Sour)||0}, ${session.hospitalId}::integer)`
  const row = await prisma.$queryRaw`SELECT * FROM depgroup WHERE "DepGroupId"=${nid} AND "hospital_id" = ${session.hospitalId}::integer` as unknown as Array<Record<string,unknown>>
  return NextResponse.json({success:true, data: row[0]},{status:201})
}
