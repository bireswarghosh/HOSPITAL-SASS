import {
  Activity,
  Ambulance,
  BedDouble,
  Boxes,
  CalendarCheck,
  FlaskConical,
  Layers,
  MessageCircle,
  Pill,
  ReceiptText,
  Salad,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  Users,
  type LucideIcon,
} from 'lucide-react'

export type ModuleGroup = 'Clinical' | 'Operations' | 'Growth' | 'Platform'

export type ModuleMeta = {
  key: string
  label: string
  icon: LucideIcon
  group: ModuleGroup
}

export const MODULE_GROUPS = ['Clinical', 'Operations', 'Growth', 'Platform'] as const

/**
 * The canonical module catalogue shared by plan configuration and the
 * per-hospital module manager. `mrd` is stored as `mrd_documents` because the
 * MRD provisioner already owns that row key.
 */
export const MODULE_CATALOG: readonly ModuleMeta[] = [
  { key: 'opd', label: 'OPD', icon: Stethoscope, group: 'Clinical' },
  { key: 'ipd', label: 'IPD', icon: BedDouble, group: 'Clinical' },
  { key: 'ot', label: 'OT', icon: Activity, group: 'Clinical' },
  { key: 'diagnostic', label: 'Diagnostic', icon: FlaskConical, group: 'Clinical' },
  { key: 'emr', label: 'EMR', icon: Layers, group: 'Clinical' },
  { key: 'ivf', label: 'IVF', icon: Salad, group: 'Clinical' },
  { key: 'diet', label: 'Diet', icon: Salad, group: 'Clinical' },
  { key: 'telemedicine', label: 'Telemedicine', icon: MessageCircle, group: 'Clinical' },
  { key: 'masters', label: 'Masters', icon: SlidersHorizontal, group: 'Operations' },
  { key: 'pharmacy', label: 'Pharmacy', icon: Pill, group: 'Operations' },
  { key: 'inventory', label: 'Inventory', icon: Boxes, group: 'Operations' },
  { key: 'blood_bank', label: 'Blood Bank', icon: Activity, group: 'Operations' },
  { key: 'ambulance', label: 'Ambulance', icon: Ambulance, group: 'Operations' },
  { key: 'nursing', label: 'Nursing', icon: ShieldCheck, group: 'Operations' },
  { key: 'booking_app', label: 'Booking App', icon: CalendarCheck, group: 'Growth' },
  { key: 'doctor', label: 'Doctor', icon: Stethoscope, group: 'Growth' },
  { key: 'marketing', label: 'Marketing', icon: MessageCircle, group: 'Growth' },
  { key: 'health_cards', label: 'Health Cards', icon: ReceiptText, group: 'Growth' },
  { key: 'loyalty', label: 'Loyalty', icon: Sparkles, group: 'Growth' },
  { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, group: 'Growth' },
  { key: 'ai', label: 'AI', icon: Sparkles, group: 'Growth' },
  { key: 'mrd', label: 'MRD Documents', icon: ShieldCheck, group: 'Platform' },
  { key: 'reports', label: 'Reports', icon: Activity, group: 'Platform' },
  { key: 'user_management', label: 'User Management', icon: Users, group: 'Platform' },
] as const

/** Module keys that differ from their `hospital_module.module_key` row. */
const MODULE_STORAGE_ALIASES: Record<string, string> = {
  mrd: 'mrd_documents',
}

export function moduleStorageKey(moduleKey: string): string {
  return MODULE_STORAGE_ALIASES[moduleKey] ?? moduleKey
}
