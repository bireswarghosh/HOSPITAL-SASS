'use client'

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  ClipboardCheck,
  Download,
  FileText,
  IndianRupee,
  Package,
  Printer,
  Search,
  ShoppingCart,
  Truck,
  UserShield,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  mockAuditTrailReport,
  mockDamageReturnReport,
  mockDepartmentConsumption,
  mockGRNReportData,
  mockIssueReportData,
  mockLowStockExpiry,
  mockPurchaseReportData,
  mockStockFlowData,
  mockStockValuationData,
  mockTransferReportData,
  mockVendorPerformanceData,
  mockVerificationReport,
} from '@/lib/inventory-data'

type Row = Record<string, unknown>
type Column = { header: string; accessor: string; money?: boolean; status?: boolean; date?: boolean }

type ReportDef = {
  title: string
  desc: string
  icon: LucideIcon
  tone: string
  data: Row[]
  dateField?: string
  columns: Column[]
}

const reports: ReportDef[] = [
  {
    title: 'Product Flow & Lifecycle',
    desc: 'Complete chain: PR > PO > GRN > Stock > Issue > Transfer > Return',
    icon: Package,
    tone: 'from-blue-500 to-indigo-600',
    data: mockStockFlowData as Row[],
    dateField: 'date',
    columns: [
      { header: 'Date', accessor: 'date', date: true },
      { header: 'Product', accessor: 'product' },
      { header: 'Category', accessor: 'category' },
      { header: 'Event', accessor: 'event', status: true },
      { header: 'Reference', accessor: 'reference' },
      { header: 'Department', accessor: 'department' },
      { header: 'Qty', accessor: 'quantity' },
      { header: 'Value', accessor: 'total', money: true },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'Purchase Summary',
    desc: 'All POs, PRs with vendor, amounts, delivery status',
    icon: ShoppingCart,
    tone: 'from-emerald-500 to-teal-600',
    data: mockPurchaseReportData as Row[],
    dateField: 'po_date',
    columns: [
      { header: 'PO Number', accessor: 'po_number' },
      { header: 'Date', accessor: 'po_date', date: true },
      { header: 'Vendor', accessor: 'vendor' },
      { header: 'Department', accessor: 'department' },
      { header: 'Priority', accessor: 'priority', status: true },
      { header: 'Qty', accessor: 'total_qty' },
      { header: 'Value', accessor: 'total_value', money: true },
      { header: 'Status', accessor: 'status', status: true },
      { header: 'Payment', accessor: 'payment_status', status: true },
    ],
  },
  {
    title: 'Department Consumption',
    desc: 'Department-wise product usage and spending',
    icon: Building2,
    tone: 'from-cyan-500 to-sky-600',
    data: mockDepartmentConsumption as Row[],
    dateField: 'date',
    columns: [
      { header: 'Date', accessor: 'date', date: true },
      { header: 'Department', accessor: 'department' },
      { header: 'Product', accessor: 'product' },
      { header: 'Category', accessor: 'category' },
      { header: 'Qty', accessor: 'quantity' },
      { header: 'Unit Cost', accessor: 'unit_cost', money: true },
      { header: 'Total', accessor: 'total', money: true },
      { header: 'Issued By', accessor: 'issued_by' },
    ],
  },
  {
    title: 'Vendor Performance',
    desc: 'Vendor scores, delivery times, order history',
    icon: Truck,
    tone: 'from-amber-400 to-orange-600',
    data: mockVendorPerformanceData as Row[],
    columns: [
      { header: 'Vendor', accessor: 'vendor' },
      { header: 'Orders', accessor: 'total_orders' },
      { header: 'Value', accessor: 'total_value', money: true },
      { header: 'On Time', accessor: 'on_time_delivery' },
      { header: 'Late', accessor: 'late_delivery' },
      { header: 'Quality', accessor: 'quality_score' },
      { header: 'Rating', accessor: 'rating' },
      { header: 'Outstanding', accessor: 'outstanding_amount', money: true },
    ],
  },
  {
    title: 'Stock Valuation',
    desc: 'Current stock levels with cost & MRP value',
    icon: IndianRupee,
    tone: 'from-emerald-500 to-green-600',
    data: mockStockValuationData as Row[],
    columns: [
      { header: 'Product', accessor: 'product' },
      { header: 'Category', accessor: 'category' },
      { header: 'Store', accessor: 'store' },
      { header: 'Batch', accessor: 'batch' },
      { header: 'Qty', accessor: 'quantity' },
      { header: 'Cost Value', accessor: 'cost_value', money: true },
      { header: 'MRP Value', accessor: 'mrp_value', money: true },
      { header: 'Expiry', accessor: 'expiry', date: true },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'Low Stock & Expiry',
    desc: 'Items below reorder level and near expiry',
    icon: AlertTriangle,
    tone: 'from-rose-500 to-red-600',
    data: mockLowStockExpiry as Row[],
    columns: [
      { header: 'Product', accessor: 'product' },
      { header: 'Category', accessor: 'category' },
      { header: 'Store', accessor: 'store' },
      { header: 'Current', accessor: 'current_stock' },
      { header: 'Reorder', accessor: 'reorder_level' },
      { header: 'Deficit', accessor: 'deficit' },
      { header: 'Expiry', accessor: 'expiry', date: true },
      { header: 'Days', accessor: 'days_to_expiry' },
      { header: 'Severity', accessor: 'severity', status: true },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'Goods Receipt Report',
    desc: 'GRN details with QC status and invoices',
    icon: FileText,
    tone: 'from-blue-500 to-cyan-600',
    data: mockGRNReportData as Row[],
    dateField: 'grn_date',
    columns: [
      { header: 'GRN', accessor: 'grn_number' },
      { header: 'Date', accessor: 'grn_date', date: true },
      { header: 'PO', accessor: 'po_number' },
      { header: 'Vendor', accessor: 'vendor' },
      { header: 'Items', accessor: 'total_items' },
      { header: 'Value', accessor: 'total_value', money: true },
      { header: 'QC', accessor: 'quality_check', status: true },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'Issue & Distribution',
    desc: 'Department and employee issue tracking',
    icon: Package,
    tone: 'from-sky-500 to-blue-600',
    data: mockIssueReportData as Row[],
    dateField: 'issue_date',
    columns: [
      { header: 'Issue No', accessor: 'issue_number' },
      { header: 'Date', accessor: 'issue_date', date: true },
      { header: 'Issued To', accessor: 'issued_to' },
      { header: 'Department', accessor: 'department' },
      { header: 'Items', accessor: 'items' },
      { header: 'Qty', accessor: 'total_qty' },
      { header: 'Value', accessor: 'total_value', money: true },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'Stock Transfer Report',
    desc: 'Inter-store stock movements and approvals',
    icon: ArrowLeftRight,
    tone: 'from-violet-500 to-purple-600',
    data: mockTransferReportData as Row[],
    dateField: 'transfer_date',
    columns: [
      { header: 'Transfer', accessor: 'transfer_number' },
      { header: 'Date', accessor: 'transfer_date', date: true },
      { header: 'From', accessor: 'from_store' },
      { header: 'To', accessor: 'to_store' },
      { header: 'Qty', accessor: 'total_qty' },
      { header: 'Value', accessor: 'total_value', money: true },
      { header: 'Status', accessor: 'status', status: true },
      { header: 'Approved By', accessor: 'approved_by' },
    ],
  },
  {
    title: 'Damage & Returns',
    desc: 'Damages, purchase returns, stock returns',
    icon: AlertTriangle,
    tone: 'from-pink-500 to-rose-600',
    data: mockDamageReturnReport as Row[],
    dateField: 'date',
    columns: [
      { header: 'Type', accessor: 'type', status: true },
      { header: 'Number', accessor: 'number' },
      { header: 'Date', accessor: 'date', date: true },
      { header: 'Product', accessor: 'product' },
      { header: 'Qty', accessor: 'quantity' },
      { header: 'Total', accessor: 'total', money: true },
      { header: 'Reason', accessor: 'reason' },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'Physical Verification',
    desc: 'Stock count vs system — variance analysis',
    icon: ClipboardCheck,
    tone: 'from-teal-500 to-emerald-600',
    data: mockVerificationReport as Row[],
    dateField: 'verification_date',
    columns: [
      { header: 'Verification', accessor: 'verification_number' },
      { header: 'Date', accessor: 'verification_date', date: true },
      { header: 'Type', accessor: 'verification_type' },
      { header: 'Store', accessor: 'store' },
      { header: 'Items', accessor: 'total_items' },
      { header: 'Matched', accessor: 'matched_items' },
      { header: 'Mismatch', accessor: 'mismatched_items' },
      { header: 'Variance', accessor: 'variance' },
      { header: 'Status', accessor: 'status', status: true },
    ],
  },
  {
    title: 'User Activity Audit',
    desc: 'All user actions across inventory modules',
    icon: UserShield,
    tone: 'from-slate-600 to-slate-900',
    data: mockAuditTrailReport as Row[],
    dateField: 'date',
    columns: [
      { header: 'Date', accessor: 'date', date: true },
      { header: 'Time', accessor: 'time' },
      { header: 'User', accessor: 'user' },
      { header: 'Role', accessor: 'role' },
      { header: 'Action', accessor: 'action' },
      { header: 'Entity', accessor: 'entity' },
      { header: 'Department', accessor: 'department' },
      { header: 'IP', accessor: 'ip' },
    ],
  },
]

const emptyFilters = {
  dateFrom: '',
  dateTo: '',
  department: '',
  product: '',
  category: '',
  vendor: '',
  store: '',
  user: '',
  status: '',
  type: '',
  severity: '',
}

type Filters = typeof emptyFilters

const inputClass =
  'h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100'

function money(value: unknown): string {
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value ?? '—')
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n)
}

function formatDate(value: unknown): string {
  if (!value) return '—'
  const d = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString()
}

function statusTone(value: string): string {
  const v = value.toLowerCase()
  if (/(approved|completed|received|issued|verified|matched|active|paid|passed|success)/.test(v)) return 'bg-emerald-50 text-emerald-700 ring-emerald-200'
  if (/(pending|draft|sent|in_transit|partially|scheduled|warning|monitor|reviewed)/.test(v)) return 'bg-amber-50 text-amber-700 ring-amber-200'
  if (/(rejected|cancelled|expired|critical|failed|inactive|reorder)/.test(v)) return 'bg-rose-50 text-rose-700 ring-rose-200'
  return 'bg-slate-50 text-slate-600 ring-slate-200'
}

function applyFilters(data: Row[], filters: Filters, def: ReportDef): Row[] {
  const has = (key: string) => data.some((row) => row[key] !== undefined)
  const equal = (row: Row, key: string, value: string) =>
    String(row[key] ?? '').toLowerCase() === value.toLowerCase()
  const contains = (row: Row, key: string, value: string) =>
    String(row[key] ?? '').toLowerCase().includes(value.toLowerCase())

  return data.filter((row) => {
    if (filters.dateFrom && def.dateField && String(row[def.dateField] ?? '') < filters.dateFrom) return false
    if (filters.dateTo && def.dateField && String(row[def.dateField] ?? '') > filters.dateTo) return false
    if (filters.department && has('department') && !equal(row, 'department', filters.department)) return false
    if (filters.product && has('product') && !equal(row, 'product', filters.product)) return false
    if (filters.category && has('category') && !equal(row, 'category', filters.category)) return false
    if (filters.vendor && has('vendor') && !equal(row, 'vendor', filters.vendor)) return false
    if (filters.store) {
      if (has('store') && !equal(row, 'store', filters.store)) return false
      if (!has('store') && (has('from_store') || has('to_store'))) {
        if (!equal(row, 'from_store', filters.store) && !equal(row, 'to_store', filters.store)) return false
      }
    }
    if (filters.user && has('user') && !equal(row, 'user', filters.user)) return false
    if (filters.status && has('status') && !equal(row, 'status', filters.status)) return false
    if (filters.severity && has('severity') && !equal(row, 'severity', filters.severity)) return false
    if (filters.type) {
      if (has('type') && !equal(row, 'type', filters.type)) return false
      if (has('event') && !equal(row, 'event', filters.type)) return false
      if (has('verification_type') && !equal(row, 'verification_type', filters.type)) return false
      if (has('action') && !contains(row, 'action', filters.type)) return false
    }
    return true
  })
}

export default function InventoryReportsPage() {
  const [active, setActive] = useState<number | null>(null)
  const [reportData, setReportData] = useState<Row[]>([])
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [applied, setApplied] = useState<Filters>(emptyFilters)
  const [query, setQuery] = useState('')

  const def = active !== null ? reports[active] : null

  const openReport = (index: number) => {
    setActive(index)
    setReportData(reports[index].data)
    setFilters(emptyFilters)
    setApplied(emptyFilters)
    setQuery('')
    window.setTimeout(() => document.getElementById('inventory-report-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
  }

  const filtered = useMemo(() => {
    if (!def) return []
    const base = applyFilters(reportData, applied, def)
    const q = query.trim().toLowerCase()
    if (!q) return base
    return base.filter((row) => Object.values(row).some((value) => String(value ?? '').toLowerCase().includes(q)))
  }, [def, reportData, applied, query])

  const stats = useMemo(() => {
    if (!def) return []
    const moneyColumn = def.columns.find((column) => column.money)
    const totalValue = moneyColumn
      ? filtered.reduce((sum, row) => sum + Number(row[moneyColumn.accessor] || 0), 0)
      : 0
    const distinctPrimary = new Set(filtered.map((row) => String(row[def.columns[0]?.accessor] ?? ''))).size
    return [
      { label: 'Records', value: filtered.length, tone: 'text-slate-900' },
      { label: 'Distinct', value: distinctPrimary, tone: 'text-cyan-600' },
      { label: moneyColumn ? 'Total Value' : 'Columns', value: moneyColumn ? money(totalValue) : def.columns.length, tone: 'text-emerald-600' },
      { label: 'Report', value: active !== null ? `#${active + 1}` : '—', tone: 'text-indigo-600' },
    ]
  }, [def, filtered, active])

  const print = () => {
    if (!def) return
    const win = window.open('', '_blank')
    if (!win) return
    const body = filtered
      .map((row) => `<tr>${def.columns.map((column) => `<td>${String(row[column.accessor] ?? '')}</td>`).join('')}</tr>`)
      .join('')
    win.document.write(`<!doctype html><html><head><title>${def.title}</title><style>
      @page{size:A4 landscape;margin:10mm}body{font-family:Segoe UI,Arial,sans-serif;font-size:11px;color:#0f172a}
      h1{font-size:18px;margin:0}h2{font-size:11px;font-weight:400;color:#64748b;margin:2px 0 12px}
      table{width:100%;border-collapse:collapse}th{background:#0f172a;color:#fff;text-align:left;padding:6px;font-size:10px}
      td{border:1px solid #e2e8f0;padding:5px}tr:nth-child(even) td{background:#f8fafc}
      .foot{margin-top:12px;border-top:1px solid #cbd5e1;padding-top:4px;font-size:9px;color:#64748b}
    </style></head><body><h1>Inventory Reports — ${def.title}</h1>
      <h2>${filters.dateFrom || 'Start'} to ${filters.dateTo || 'End'} · ${filtered.length} records · ${new Date().toLocaleString()}</h2>
      <table><thead><tr>${def.columns.map((c) => `<th>${c.header}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
      <div class="foot">Generated by Lords Health Care · Inventory &amp; Store</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  const exportCsv = () => {
    if (!def) return
    const header = def.columns.map((c) => c.header)
    const lines = filtered.map((row) =>
      def.columns.map((c) => `"${String(row[c.accessor] ?? '').replace(/"/g, '""')}"`).join(',')
    )
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `inventory-${def.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl shadow-indigo-950/25">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <BarChart3 className="h-7 w-7 text-indigo-200" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-indigo-200">Inventory &amp; Store</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">Reports &amp; Tracking</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Stock flow, procurement, consumption, vendor performance, valuation, expiry, verification and audit — all in one workspace.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-full bg-white/10 px-3 py-1 font-bold text-indigo-100 ring-1 ring-white/15">{reports.length} report types</span>
                <span className="rounded-full bg-emerald-400/15 px-3 py-1 font-bold text-emerald-200 ring-1 ring-emerald-300/20">Print ready</span>
                <span className="rounded-full bg-cyan-400/15 px-3 py-1 font-bold text-cyan-200 ring-1 ring-cyan-300/20">CSV export</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {reports.map((report, index) => {
          const Icon = report.icon
          return (
            <button
              key={report.title}
              type="button"
              onClick={() => openReport(index)}
              className={`group relative overflow-hidden rounded-2xl border bg-white p-4 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-2 hover:ring-cyan-100 ${
                active === index ? 'border-cyan-300 ring-2 ring-cyan-100' : 'border-slate-200'
              }`}
            >
              <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${report.tone}`} />
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-slate-900 group-hover:text-cyan-700">{report.title}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{report.desc}</p>
                </div>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${report.tone} text-white shadow transition-transform group-hover:scale-110`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-[10px] font-black text-slate-500">
                <FileText className="h-3 w-3" /> {report.data.length} sample records
              </span>
            </button>
          )
        })}
      </div>

      {def && active !== null ? (
        <div id="inventory-report-workspace" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
                <BarChart3 className="h-4 w-4 text-cyan-600" /> {def.title}
              </h2>
              <p className="text-[10px] text-slate-400">{filtered.length} rows · {applied.dateFrom || 'all dates'} → {applied.dateTo || 'today'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={print} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
              <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button type="button" onClick={() => setActive(null)} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-black">
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
          </div>

          <div className="border-b border-slate-100 p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">From</span>
                <input type="date" value={filters.dateFrom} onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))} className={inputClass} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">To</span>
                <input type="date" value={filters.dateTo} onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))} className={inputClass} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Department</span>
                <input value={filters.department} onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))} className={inputClass} placeholder="e.g. ICU" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Product</span>
                <input value={filters.product} onChange={(e) => setFilters((f) => ({ ...f, product: e.target.value }))} className={inputClass} placeholder="Product name" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Category</span>
                <input value={filters.category} onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))} className={inputClass} placeholder="e.g. Medicine" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Vendor</span>
                <input value={filters.vendor} onChange={(e) => setFilters((f) => ({ ...f, vendor: e.target.value }))} className={inputClass} placeholder="Vendor name" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Store</span>
                <input value={filters.store} onChange={(e) => setFilters((f) => ({ ...f, store: e.target.value }))} className={inputClass} placeholder="Store name" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Status</span>
                <input value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} className={inputClass} placeholder="e.g. approved" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Type / Event</span>
                <input value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))} className={inputClass} placeholder="e.g. Low Stock" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Severity</span>
                <input value={filters.severity} onChange={(e) => setFilters((f) => ({ ...f, severity: e.target.value }))} className={inputClass} placeholder="e.g. Critical" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">User</span>
                <input value={filters.user} onChange={(e) => setFilters((f) => ({ ...f, user: e.target.value }))} className={inputClass} placeholder="User name" />
              </label>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search this report..." className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100" />
              </div>
              <button type="button" onClick={() => setApplied(filters)} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-5 text-xs font-black text-white shadow hover:brightness-110">
                <Search className="h-3.5 w-3.5" /> Generate Report
              </button>
              <button type="button" onClick={() => { setFilters(emptyFilters); setApplied(emptyFilters); setQuery('') }} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-600 hover:bg-slate-50">
                Reset
              </button>
            </div>
          </div>

          <div className="grid gap-2 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{stat.label}</p>
                <p className={`mt-0.5 text-lg font-black ${stat.tone}`}>{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  {def.columns.map((column) => <th key={column.accessor} className="whitespace-nowrap px-3 py-3 font-black">{column.header}</th>)}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={def.columns.length} className="px-4 py-14 text-center text-sm text-slate-500">No records match the selected filters.</td></tr>
                ) : (
                  filtered.map((row, index) => (
                    <tr key={String(row.id ?? index)} className="border-b border-slate-50 last:border-0 hover:bg-cyan-50/30">
                      {def.columns.map((column) => {
                        const raw = row[column.accessor]
                        return (
                          <td key={column.accessor} className="px-3 py-2.5 text-slate-600">
                            {column.status && raw ? (
                              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ring-1 ring-inset ${statusTone(String(raw))}`}>
                                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" /> {String(raw)}
                              </span>
                            ) : column.money ? (
                              <span className="font-semibold text-slate-700">{money(raw)}</span>
                            ) : column.date ? (
                              <span className="whitespace-nowrap">{formatDate(raw)}</span>
                            ) : (
                              String(raw ?? '—')
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-bold text-slate-700">Select a report card to open the workspace</p>
          <p className="text-[11px] text-slate-400">Every report supports date/product/vendor/store filters, print and CSV export.</p>
        </div>
      )}
    </div>
  )
}
