import { NextResponse, type NextRequest } from 'next/server'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * POST /api/campaigns/upload-banner
 * Uploads a banner image to Cloudinary. Expects multipart/form-data with `file`
 * and an optional `name` / `title`. Falls back to a stock placeholder URL when
 * the CLOUDINARY_* credentials are not configured, so the Banner Hub still works
 * on a dev box.
 */
export async function POST(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const title = (formData.get('name') as string | null) ?? (formData.get('title') as string | null)

    if (!file) {
      return NextResponse.json({ success: false, message: 'No file provided' }, { status: 400 })
    }

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ success: false, message: 'Invalid file type. Only images are allowed.' }, { status: 400 })
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024
    if (file.size > maxSize) {
      return NextResponse.json({ success: false, message: 'File size exceeds 10MB limit' }, { status: 400 })
    }

    // Upload to Cloudinary
    const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME
    const cloudinaryApiKey = process.env.CLOUDINARY_API_KEY
    const cloudinaryApiSecret = process.env.CLOUDINARY_API_SECRET

    if (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret) {
      // Fallback: return a placeholder URL for development
      console.warn('Cloudinary credentials not configured, returning placeholder URL')
      const placeholderUrl = `https://images.unsplash.com/photo-1601662528567-526cd06f6582?w=1000&auto=format&fit=crop&q=80`
      return NextResponse.json({
        success: true,
        url: placeholderUrl,
        message: 'Cloudinary not configured - using placeholder (configure CLOUDINARY_* env vars for real uploads)',
      })
    }

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer())
    
    // Create form data for Cloudinary
    const cloudinaryFormData = new FormData()
    const blob = new Blob([buffer], { type: file.type })
    cloudinaryFormData.append('file', blob, file.name)
    cloudinaryFormData.append('upload_preset', 'lords_healthcare') // Use unsigned upload preset or signed
    cloudinaryFormData.append('folder', `lords-healthcare/${tenant.hospitalId}/banners`)
    if (title) cloudinaryFormData.append('context', `alt=${title}`)

    // For signed uploads, we need to generate a signature
    // Using unsigned upload preset for simplicity (configure in Cloudinary dashboard)
    const cloudinaryUrl = `https://api.cloudinary.com/v1_1/${cloudinaryCloudName}/image/upload`
    
    const response = await fetch(cloudinaryUrl, {
      method: 'POST',
      body: cloudinaryFormData,
    })

    const result = await response.json()

    if (!response.ok) {
      console.error('Cloudinary upload error:', result)
      return NextResponse.json({ 
        success: false, 
        message: `Upload failed: ${result.error?.message || 'Unknown error'}` 
      }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      url: result.secure_url,
      public_id: result.public_id,
      width: result.width,
      height: result.height,
      format: result.format,
      message: 'Banner uploaded to Cloudinary successfully',
    })
  } catch (error) {
    console.error('Banner upload error:', error)
    return NextResponse.json({ 
      success: false, 
      message: 'Failed to upload banner' 
    }, { status: 500 })
  }
}