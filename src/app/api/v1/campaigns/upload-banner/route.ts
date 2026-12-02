import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * POST /api/v1/campaigns/upload-banner — Upload banner to Cloudinary
 * Multipart form with file and optional title
 * Returns { success: true, url: 'cloudinary_url' }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
    const tenant = await getTenant()
    if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    const title = formData.get('title') as string || 'banner'

    if (!file) {
      return NextResponse.json({ success: false, message: 'No file provided' }, { status: 400 })
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ success: false, message: 'Invalid file type. Use JPG, PNG, WebP, or GIF' }, { status: 400 })
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ success: false, message: 'File too large. Max 10MB' }, { status: 400 })
    }

    // Upload to Cloudinary
    const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME
    const cloudinaryApiKey = process.env.CLOUDINARY_API_KEY
    const cloudinaryApiSecret = process.env.CLOUDINARY_API_SECRET

    if (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret) {
      // Fallback: return a placeholder URL for development
      const buffer = await file.arrayBuffer()
      const base64 = Buffer.from(buffer).toString('base64')
      const dataUrl = `data:${file.type};base64,${base64}`
      return NextResponse.json({ success: true, url: dataUrl })
    }

    const uploadFormData = new FormData()
    uploadFormData.append('file', file)
    uploadFormData.append('upload_preset', 'whatsapp_banners') // You'll need to create this unsigned preset in Cloudinary
    uploadFormData.append('folder', `lords-healthcare/${tenant.hospitalId}/banners`)
    uploadFormData.append('public_id', `${title}_${Date.now()}`)

    const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${cloudinaryCloudName}/image/upload`
    const res = await fetch(cloudinaryUrl, {
      method: 'POST',
      body: uploadFormData,
    })

    if (!res.ok) {
      const err = await res.text()
      console.error('Cloudinary upload error:', err)
      return NextResponse.json({ success: false, message: 'Cloudinary upload failed' }, { status: 500 })
    }

    const data = await res.json()
    return NextResponse.json({ success: true, url: data.secure_url })
  } catch (e) {
    console.error('[upload-banner] error:', e)
    return NextResponse.json({ success: false, message: 'Upload failed' }, { status: 500 })
  }
}