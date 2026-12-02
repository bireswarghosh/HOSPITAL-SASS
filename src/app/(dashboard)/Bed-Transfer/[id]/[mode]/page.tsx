'use client'

import { useRouter, useParams } from 'next/navigation'
import BedTransferDetail from '@/components/bed-transfer/bed-transfer-detail'

/**
 * `/Bed-Transfer/[id]/[mode]` - thin route wrapper around the shared
 * `BedTransferDetail` (also opened as a popup from `/BedTransfer`).
 * Deep-linkable: `/Bed-Transfer/<AdmitionId>/view|edit`.
 */
export default function BedTransferDetailPage() {
  const router = useRouter()
  const params = useParams<{ id: string; mode: string }>()
  const admissionId = decodeURIComponent(String(params?.id ?? ''))
  const mode = String(params?.mode) === 'view' ? 'view' : 'edit'

  return (
    <div
      className="flex h-[calc(100vh-32px)] flex-col lg:h-[calc(100vh-112px)]"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}
    >
      <BedTransferDetail
        admissionId={admissionId}
        mode={mode}
        onModeChange={(m) => router.push(`/Bed-Transfer/${encodeURIComponent(admissionId)}/${m}`)}
        onClose={() => router.push('/BedTransfer')}
      />
    </div>
  )
}
