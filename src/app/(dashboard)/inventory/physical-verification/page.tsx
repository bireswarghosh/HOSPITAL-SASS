'use client'

import InventoryListPage from '@/components/inventory/inventory-list-page'
import { inventoryPageConfigs } from '@/lib/inventory-pages'

export default function Page() {
  return <InventoryListPage config={inventoryPageConfigs.physicalVerification} />
}
