import { NextResponse } from 'next/server'
import { COOKIE_NAME } from '@/lib/dal'

export async function POST() {
  const response = NextResponse.json({ message: 'Logout successful' })
  response.cookies.delete(COOKIE_NAME)
  return response
}