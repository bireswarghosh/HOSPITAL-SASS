'use client'

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Search,
} from 'lucide-react'
import { generateOpdReportPDF } from '@/components/opd-report/opd-report-pdf'
import { ReportRecordModal } from '@/components/opd-report/record-modal'
import { chargeName, performGrouping, type GroupBuckets } from '@/components/opd-report/grouping'
import {
  buildOtherChargeInsights,
  buildPatientInsights,
  buildPaymentSlices,
  buildVisitInsights,
  paymentTotal,
} from '@/components/opd-report/insights'
import {
  BucketBars,
  INS_ICONS,
  KpiCard,
  MiniStat,
  Panel,
  PaymentMix,
  RankList,
  TrendChart,
  formatInr,
  formatPct,
} from '@/components/opd-report/insight-panels'
import {
  PAYMENT_LABELS,
  TABS,
  formatPaymentDisplay,
  getRecordPaymentMethods,
  resolvePaymentModeName,
  type ChargeItem,
  type Doctor,
  type OtherCharge,
  type PaymentBreakdown,
  type ReportRow,
  type ReportSummary,
  type Speciality,
  type TabId,
} from '@/components/opd-report/types'
import { swalAlert } from '@/lib/swal'

const OPD_STYLES = `
.opd-root {
  width: 100%;
  font-family: var(--font-sans), ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: #0f172a;
  background:
    radial-gradient(1100px 380px at 12% -8%, #eef2ff 0%, rgba(238, 242, 255, 0) 62%),
    radial-gradient(900px 320px at 95% 0%, #fdf4ff 0%, rgba(253, 244, 255, 0) 58%),
    #f8fafc;
  border-radius: 20px;
  padding: 16px;
}

/* ---------------- header ---------------- */
.opd-root .premium-dashboard-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  box-shadow: 0 14px 34px -28px rgba(15, 23, 42, 0.45);
  border-radius: 16px;
  overflow: hidden;
  margin-bottom: 18px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.opd-root .premium-dashboard-card:hover {
  border-color: #c7d2fe;
  box-shadow: 0 18px 38px -28px rgba(79, 70, 229, 0.45);
}

.opd-root .premium-header-bar {
  background: linear-gradient(90deg, #eef2ff 0%, #ecfdf5 100%);
  border-bottom: 1px solid #e2e8f0;
  padding: 18px 22px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 18px;
}

.opd-root .premium-title-text {
  font-weight: 800;
  font-size: 1.25rem;
  color: #0f172a;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}
.opd-root .premium-subtitle-text {
  color: #64748b;
  font-size: 0.8rem;
  margin: 4px 0 0 0;
}

/* ---------------- filters ---------------- */
.opd-root .premium-filter-container {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.opd-root .premium-input-field {
  background: #ffffff !important;
  border: 1px solid #cbd5e1 !important;
  color: #0f172a !important;
  border-radius: 8px !important;
  padding: 8px 12px !important;
  font-size: 0.85rem !important;
  font-family: inherit !important;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s !important;
}
.opd-root .premium-input-field::placeholder { color: #94a3b8; }
.opd-root .premium-input-field:focus {
  border-color: #6366f1 !important;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15) !important;
  background: #ffffff !important;
}
.opd-root select.premium-input-field { cursor: pointer; }
.opd-root select.premium-input-field option { background: #ffffff !important; color: #0f172a !important; }
.opd-root input[type='date'].premium-input-field::-webkit-calendar-picker-indicator {
  cursor: pointer;
  opacity: 0.6;
}
.opd-root input[type='date'].premium-input-field::-webkit-calendar-picker-indicator:hover { opacity: 1; }

/* ---------------- buttons ---------------- */
.opd-root .premium-btn-primary,
.opd-root .premium-btn-pdf,
.opd-root .premium-btn-excel,
.opd-root .premium-btn-csv,
.opd-root .premium-btn-secondary {
  border: 1px solid transparent !important;
  color: #ffffff !important;
  border-radius: 8px !important;
  padding: 8px 16px !important;
  font-weight: 600 !important;
  font-size: 0.85rem !important;
  font-family: inherit !important;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s !important;
  cursor: pointer;
  white-space: nowrap;
}
.opd-root .premium-btn-primary {
  background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%) !important;
  box-shadow: 0 2px 6px rgba(99, 102, 241, 0.28) !important;
}
.opd-root .premium-btn-primary:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(99, 102, 241, 0.36) !important; }
.opd-root .premium-btn-pdf {
  background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%) !important;
  box-shadow: 0 2px 6px rgba(239, 68, 68, 0.26) !important;
}
.opd-root .premium-btn-pdf:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(239, 68, 68, 0.34) !important; }
.opd-root .premium-btn-excel {
  background: linear-gradient(135deg, #10b981 0%, #059669 100%) !important;
  box-shadow: 0 2px 6px rgba(16, 185, 129, 0.26) !important;
}
.opd-root .premium-btn-excel:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(16, 185, 129, 0.34) !important; }
.opd-root .premium-btn-csv {
  background: linear-gradient(135deg, #64748b 0%, #475569 100%) !important;
  box-shadow: 0 2px 6px rgba(100, 116, 139, 0.26) !important;
}
.opd-root .premium-btn-csv:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(100, 116, 139, 0.34) !important; }
.opd-root .premium-btn-secondary {
  background: #ffffff !important;
  border-color: #cbd5e1 !important;
  color: #334155 !important;
}
.opd-root .premium-btn-secondary:hover:not(:disabled) { background: #f1f5f9 !important; }
.opd-root .premium-btn-primary:disabled,
.opd-root .premium-btn-pdf:disabled,
.opd-root .premium-btn-excel:disabled,
.opd-root .premium-btn-csv:disabled,
.opd-root .premium-btn-secondary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  box-shadow: none !important;
}

.opd-root .premium-badge-id {
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  color: #4338ca;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 7px 14px;
  border-radius: 9999px;
  white-space: nowrap;
}

/* ---------------- tabs ---------------- */
.opd-root .premium-tab-container { display: flex; gap: 8px; margin-bottom: 20px; flex-wrap: wrap; }
.opd-root .premium-tab-button {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  color: #475569;
  font-weight: 700;
  font-size: 0.85rem;
  font-family: inherit;
  padding: 10px 20px;
  border-radius: 9999px;
  transition: transform 0.15s, background 0.15s, color 0.15s, border-color 0.15s, box-shadow 0.15s;
  cursor: pointer;
}
.opd-root .premium-tab-button:hover {
  background: #f5f3ff;
  border-color: #c7d2fe;
  color: #3730a3;
  transform: translateY(-1px);
}
.opd-root .premium-tab-button.active {
  background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 55%, #d946ef 100%);
  border-color: transparent;
  color: #ffffff;
  box-shadow: 0 10px 22px -10px rgba(139, 92, 246, 0.85);
}

/* ---------------- hero ---------------- */
.opd-root .opd-hero {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
  background: radial-gradient(120% 170% at 8% 0%, #1e1b4b 0%, #0b1020 52%, #070a16 100%);
  padding: 16px 18px;
  margin-bottom: 18px;
  color: #ffffff;
  box-shadow: 0 22px 48px -26px rgba(49, 46, 129, 0.85);
}
.opd-root .opd-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.16) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.16) 1px, transparent 1px);
  background-size: 32px 32px;
  opacity: 0.22;
  -webkit-mask-image: radial-gradient(ellipse 90% 130% at 15% 0%, #000 30%, transparent 100%);
  mask-image: radial-gradient(ellipse 90% 130% at 15% 0%, #000 30%, transparent 100%);
  pointer-events: none;
}
.opd-root .opd-hero::after {
  content: '';
  position: absolute;
  right: -60px;
  top: -140px;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(99, 102, 241, 0.5), transparent 65%);
  filter: blur(12px);
  pointer-events: none;
}
.opd-root .opd-hero-inner {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.opd-root .opd-hero-icon {
  width: 46px;
  height: 46px;
  flex: 0 0 auto;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  background: linear-gradient(135deg, #6366f1, #8b5cf6 55%, #ec4899);
  box-shadow: 0 12px 26px -10px rgba(139, 92, 246, 0.8);
}
.opd-root .opd-hero-title { margin: 0; font-size: 1.18rem; font-weight: 800; letter-spacing: -0.02em; color: #ffffff; }
.opd-root .opd-hero-title span {
  background: linear-gradient(90deg, #a5b4fc, #c4b5fd 45%, #f0abfc);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.opd-root .opd-hero-sub { margin: 2px 0 0; font-size: 0.73rem; font-weight: 600; color: #c7d2fe; opacity: 0.82; }
.opd-root .opd-hero-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.opd-root .opd-hero-input {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  padding: 0 10px;
  font-size: 0.78rem;
  font-weight: 700;
  font-family: inherit;
  outline: none;
  color-scheme: dark;
  backdrop-filter: blur(6px);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.opd-root .opd-hero-input:focus {
  border-color: #a5b4fc;
  box-shadow: 0 0 0 3px rgba(129, 140, 248, 0.25);
}
.opd-root .opd-hero-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.16);
  font-size: 0.72rem;
  font-weight: 800;
  color: #e0e7ff;
  white-space: nowrap;
}
.opd-root .opd-hero .premium-btn-primary,
.opd-root .opd-hero .premium-btn-pdf,
.opd-root .opd-hero .premium-btn-excel,
.opd-root .opd-hero .premium-btn-csv {
  height: 36px;
  padding: 0 14px !important;
  border-radius: 10px !important;
}


/* ---------------- table ---------------- */
.opd-root .premium-table-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 20px 46px -34px rgba(15, 23, 42, 0.55);
  overflow: hidden;
}
.opd-root .premium-dashboard-table { margin: 0 !important; width: 100%; border-collapse: collapse; }
.opd-root .premium-dashboard-table th {
  background: linear-gradient(90deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%) !important;
  color: #e0e7ff !important;
  font-weight: 700 !important;
  font-size: 0.68rem !important;
  text-transform: uppercase !important;
  letter-spacing: 0.08em !important;
  padding: 10px 12px !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12) !important;
  text-align: center;
  white-space: nowrap;
}
.opd-root .premium-table-scroll {
  scrollbar-width: thin;
  scrollbar-color: #c7d2fe transparent;
}
.opd-root .premium-table-scroll::-webkit-scrollbar { width: 9px; height: 9px; }
.opd-root .premium-table-scroll::-webkit-scrollbar-track { background: #f8fafc; }
.opd-root .premium-table-scroll::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 9999px;
  border: 2px solid #f8fafc;
}
.opd-root .premium-table-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
.opd-root .premium-dashboard-table td {
  padding: 8px 12px !important;
  border-bottom: 1px solid #f1f5f9 !important;
  color: #334155 !important;
  font-size: 0.79rem !important;
  vertical-align: middle !important;
  text-align: center;
}
.opd-root .premium-table-row { transition: background-color 0.15s ease; }
.opd-root .premium-table-row:hover { background-color: #f8fafc !important; }
.opd-root .cell-strong { color: #0f172a !important; font-weight: 600; }
.opd-root .cell-muted { color: #64748b !important; }
.opd-root .cell-danger { color: #dc2626 !important; }
.opd-root .cell-success { color: #047857 !important; }
.opd-root .cell-info { color: #1d4ed8 !important; }
.opd-root .cell-total { color: #b45309 !important; font-weight: 700; }

/* ---------------- badges ---------------- */
.opd-root .badge-reg {
  background: #eef2ff !important;
  color: #4338ca !important;
  border: 1px solid #c7d2fe !important;
  font-weight: 600;
  padding: 3px 8px;
  border-radius: 6px;
  display: inline-block;
  white-space: nowrap;
}
.opd-root .badge-reg-soft { background: #f1f5f9 !important; color: #475569 !important; border-color: #e2e8f0 !important; }
.opd-root .badge-reg-btn {
  border: 0;
  font-family: inherit;
  cursor: pointer;
  transition: transform 0.12s, box-shadow 0.12s, background 0.12s;
}
.opd-root .badge-reg-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 16px -10px rgba(67, 56, 202, 0.8);
  background: #e0e7ff !important;
}
.opd-root .badge-reg-btn:active { transform: none; }
.opd-root .badge-amount {
  background: #ecfdf5 !important;
  color: #047857 !important;
  border: 1px solid #a7f3d6 !important;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 6px;
  display: inline-block;
  white-space: nowrap;
}
.opd-root .badge-amount-gold { background: #fffbeb !important; color: #b45309 !important; border-color: #fde68a !important; }
.opd-root .badge-due {
  background: #fef2f2 !important;
  color: #dc2626 !important;
  border: 1px solid #fecaca !important;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 6px;
  display: inline-block;
  white-space: nowrap;
}

.opd-root .item-breakdown-row {
  display: flex;
  justify-content: space-between;
  padding: 3px 6px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  font-size: 0.72rem;
  margin-bottom: 2px;
}

.opd-root .premium-pg-container {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 6px 12px;
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: center;
}
.opd-root .pg-label { color: #64748b; font-size: 0.8rem; padding: 0 12px; }
.opd-root .pg-label strong { color: #0f172a; }

/* ---------------- grouping rows ---------------- */
.opd-root .premium-group-header-row { background: #eef2ff !important; border-left: 4px solid #6366f1 !important; }
.opd-root .premium-group-header-cell {
  padding: 10px 15px !important;
  color: #3730a3 !important;
  font-size: 0.85rem !important;
  text-align: left !important;
  font-weight: 700 !important;
}
.opd-root .premium-group-sub-header-row { background: #ecfdf5 !important; border-left: 4px solid #10b981 !important; }
.opd-root .premium-group-sub-header-cell {
  padding: 8px 25px !important;
  color: #065f46 !important;
  font-size: 0.8rem !important;
  text-align: left !important;
  font-weight: 700 !important;
}
.opd-root .premium-group-subtotal-row { background: #f8fafc !important; border-bottom: 1px solid #e2e8f0 !important; }
.opd-root .premium-group-subtotal-label { color: #64748b !important; font-size: 0.78rem; text-align: right !important; font-weight: 700 !important; }
.opd-root .premium-group-subtotal-value { color: #047857 !important; font-size: 0.85rem; font-weight: 700 !important; }
.opd-root .premium-group-total-row { background: #eef2ff !important; border-bottom: 2px solid #c7d2fe !important; }
.opd-root .premium-group-total-label { color: #4338ca !important; font-size: 0.85rem; text-align: right !important; font-weight: 700 !important; }
.opd-root .premium-group-total-value { color: #047857 !important; font-size: 0.9rem; font-weight: 700 !important; }

.opd-root .empty-state { color: #64748b; font-size: 0.85rem; padding: 48px 0; text-align: center; }
.opd-root .loading-state { color: #64748b; font-size: 0.85rem; padding: 48px 0; text-align: center; }

/* ==================== INSIGHT DASHBOARD ==================== */
.opd-root .ins-dash { display: flex; flex-direction: column; gap: 18px; margin-bottom: 22px; }

/* --- KPI row --- */
.opd-root .ins-kpi-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 14px;
}
.opd-root .ins-kpi {
  --tone: #4f46e5;
  --tone-soft: #eef2ff;
  --tone-line: #c7d2fe;
  position: relative;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 15px 17px 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: hidden;
  transition: box-shadow 0.18s, border-color 0.18s, transform 0.18s;
}
.opd-root .ins-kpi::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--tone);
}
.opd-root .ins-kpi:hover {
  border-color: var(--tone-line);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  transform: translateY(-2px);
}
.opd-root .tone-indigo { --tone: #4f46e5; --tone-soft: #eef2ff; --tone-line: #c7d2fe; }
.opd-root .tone-emerald { --tone: #047857; --tone-soft: #ecfdf5; --tone-line: #a7f3d6; }
.opd-root .tone-sky { --tone: #0369a1; --tone-soft: #f0f9ff; --tone-line: #bae6fd; }
.opd-root .tone-amber { --tone: #b45309; --tone-soft: #fffbeb; --tone-line: #fde68a; }
.opd-root .tone-rose { --tone: #be123c; --tone-soft: #fff1f2; --tone-line: #fecdd3; }
.opd-root .tone-violet { --tone: #6d28d9; --tone-soft: #f5f3ff; --tone-line: #ddd6fe; }
.opd-root .tone-slate { --tone: #475569; --tone-soft: #f8fafc; --tone-line: #cbd5e1; }

.opd-root .ins-kpi-top { display: flex; align-items: center; gap: 8px; }
.opd-root .ins-kpi-hist-wrap { margin-top: 8px; }
.opd-root .ins-kpi-hist {
  display: block;
  width: 100%;
  height: 34px;
  overflow: visible;
  color: var(--tone);
}
.opd-root .ins-kpi-hist rect { transition: fill-opacity 0.15s; }
.opd-root .ins-kpi:hover .ins-kpi-hist rect { fill-opacity: 0.75; }
.opd-root .ins-kpi:hover .ins-kpi-hist rect:hover { fill-opacity: 1; }
.opd-root .ins-kpi-hist-labels { position: relative; height: 11px; margin-top: 1px; }
.opd-root .ins-kpi-hist-labels span {
  position: absolute;
  top: 0;
  font-size: 8.5px;
  line-height: 1;
  font-weight: 700;
  color: #94a3b8;
  white-space: nowrap;
  letter-spacing: 0.01em;
}.opd-root .ins-kpi-icon {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--tone-soft);
  color: var(--tone);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.opd-root .ins-kpi-label {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #64748b;
}
.opd-root .ins-kpi-value {
  font-size: 1.5rem;
  font-weight: 800;
  line-height: 1.15;
  color: #0f172a;
  letter-spacing: -0.01em;
}
.opd-root .ins-kpi-sub { font-size: 0.76rem; color: #64748b; }
.opd-root .ins-kpi-sub b { color: #334155; font-weight: 700; }
.opd-root .ins-kpi-share { display: flex; align-items: center; gap: 8px; margin-top: 2px; }
.opd-root .ins-kpi-share-track {
  flex: 1;
  height: 5px;
  border-radius: 9999px;
  background: #f1f5f9;
  overflow: hidden;
}
.opd-root .ins-kpi-share-fill { height: 100%; border-radius: 9999px; background: var(--tone); }
.opd-root .ins-kpi-share-text { font-size: 0.7rem; font-weight: 700; color: var(--tone); white-space: nowrap; }

/* --- mini stat strip --- */
.opd-root .ins-mini-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.opd-root .ins-mini {
  --tone: #475569;
  background: var(--tone-soft);
  border: 1px solid var(--tone-line);
  border-radius: 9px;
  padding: 9px 13px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.opd-root .ins-mini-label {
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #64748b;
}
.opd-root .ins-mini-value { font-size: 1.02rem; font-weight: 700; color: var(--tone); }

/* --- panel shell --- */
.opd-root .ins-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
}
.opd-root .ins-grid-wide { grid-column: 1 / -1; }
.opd-root .ins-panel {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.opd-root .ins-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 17px;
  border-bottom: 1px solid #f1f5f9;
  background: #f8fafc;
  flex-wrap: wrap;
}
.opd-root .ins-panel-head-main { display: flex; align-items: center; gap: 10px; min-width: 0; }
.opd-root .ins-panel-action { display: inline-flex; align-items: center; gap: 8px; }
.opd-root .ins-panel-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #64748b;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}
.opd-root .ins-panel-toggle:hover { background: #eef2ff; border-color: #c7d2fe; color: #4338ca; }
.opd-root .ins-panel-toggle svg { transition: transform 0.2s ease; }
.opd-root .ins-panel-toggle[aria-expanded='false'] svg { transform: rotate(-90deg); }

/* --- accordion panel --- */
.opd-root .ins-acc { display: flex; flex-direction: column; }
.opd-root .ins-acc-item { border-top: 1px solid #f1f5f9; }
.opd-root .ins-acc-item:first-child { border-top: 0; }
.opd-root .ins-acc-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 17px;
  background: #ffffff;
  border: 0;
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  transition: background 0.15s;
}
.opd-root .ins-acc-head:hover { background: #f8fafc; }
.opd-root .ins-acc-item.is-open .ins-acc-head { background: #f8fafc; }
.opd-root .ins-acc-icon {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: #eef2ff;
  color: #4f46e5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.opd-root .ins-acc-title-wrap { flex: 1 1 auto; min-width: 0; }
.opd-root .ins-acc-title { display: block; font-size: 0.85rem; font-weight: 700; color: #0f172a; }
.opd-root .ins-acc-sub { display: block; margin-top: 1px; font-size: 0.72rem; color: #64748b; }
.opd-root .ins-acc-chev { flex: none; color: #94a3b8; transition: transform 0.2s ease, color 0.15s; }
.opd-root .ins-acc-head[aria-expanded='true'] .ins-acc-chev { transform: rotate(180deg); color: #4338ca; }
.opd-root .ins-acc-body { padding: 2px 17px 16px; }

/* --- compact panel variant --- */
.opd-root .ins-panel.is-compact .ins-panel-head { padding: 10px 13px; gap: 8px; }
.opd-root .ins-panel.is-compact .ins-panel-icon { width: 24px; height: 24px; border-radius: 7px; }
.opd-root .ins-panel.is-compact .ins-panel-title { font-size: 0.8rem; }
.opd-root .ins-panel.is-compact .ins-panel-sub { font-size: 0.68rem; margin-top: 1px; }
.opd-root .ins-panel.is-compact .ins-panel-body { padding: 10px 13px 12px; }
.opd-root .ins-panel.is-compact .ins-mix { gap: 9px; }
.opd-root .ins-panel.is-compact .ins-mix-total { padding: 8px 11px; }
.opd-root .ins-panel.is-compact .ins-mix-total-value { font-size: 1rem; }
.opd-root .ins-panel.is-compact .ins-mix-cards {
  grid-template-columns: repeat(auto-fit, minmax(105px, 1fr));
  gap: 7px;
}
.opd-root .ins-panel.is-compact .ins-mix-card { padding: 7px 9px 8px; border-radius: 9px; }
.opd-root .ins-panel.is-compact .ins-mix-card-amt { font-size: 0.85rem; }
.opd-root .ins-panel.is-compact .ins-rank { gap: 7px; }
.opd-root .ins-panel-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: #eef2ff;
  color: #4f46e5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
.opd-root .ins-panel-title {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.2;
}
.opd-root .ins-panel-sub { margin: 2px 0 0; font-size: 0.73rem; color: #64748b; }
.opd-root .ins-panel-body { padding: 15px 17px 17px; }
.opd-root .ins-empty {
  margin: 0;
  padding: 22px 4px;
  text-align: center;
  color: #94a3b8;
  font-size: 0.8rem;
}

/* --- trend chart --- */
.opd-root .ins-trend { display: flex; flex-direction: column; gap: 12px; }
.opd-root .ins-trend-legend { display: flex; flex-wrap: wrap; gap: 8px 18px; }
.opd-root .ins-trend-stat { font-size: 0.75rem; color: #64748b; }
.opd-root .ins-trend-stat b { color: #0f172a; font-weight: 700; }
.opd-root .ins-trend-stat-peak b { color: #be123c; }
.opd-root .ins-trend-plot {
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 168px;
  padding: 8px 4px 22px;
  border-bottom: 1px solid #e2e8f0;
  background: repeating-linear-gradient(
    to top,
    transparent 0,
    transparent 40px,
    #f8fafc 40px,
    #f8fafc 41px
  );
  border-radius: 6px 6px 0 0;
  overflow: hidden;
}
.opd-root .ins-trend-avg {
  position: absolute;
  left: 0;
  right: 0;
  height: 0;
  border-top: 1px dashed #f59e0b;
  z-index: 2;
  pointer-events: none;
}
.opd-root .ins-trend-avg span {
  position: absolute;
  right: 4px;
  top: -15px;
  font-size: 0.62rem;
  font-weight: 700;
  color: #b45309;
  background: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 4px;
  padding: 0 4px;
}
.opd-root .ins-trend-col {
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  position: relative;
}
.opd-root .ins-trend-bars {
  width: 100%;
  max-width: 34px;
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
}
.opd-root .ins-trend-bar {
  flex: 1;
  min-height: 2px;
  border-radius: 3px 3px 0 0;
  transition: opacity 0.15s;
}
.opd-root .ins-trend-bar-count { background: linear-gradient(180deg, #818cf8 0%, #4f46e5 100%); }
.opd-root .ins-trend-bar-rev { background: linear-gradient(180deg, #6ee7b7 0%, #059669 100%); }
.opd-root .ins-trend-col:hover .ins-trend-bar { opacity: 0.75; }
.opd-root .ins-trend-col.is-peak .ins-trend-bar-count {
  background: linear-gradient(180deg, #fb7185 0%, #e11d48 100%);
}
.opd-root .ins-trend-col.is-peak .ins-trend-bar-rev {
  background: linear-gradient(180deg, #fcd34d 0%, #d97706 100%);
}
.opd-root .ins-trend-xlabel {
  position: absolute;
  bottom: 2px;
  font-size: 0.62rem;
  color: #94a3b8;
  white-space: nowrap;
}
.opd-root .ins-trend-col.is-peak .ins-trend-xlabel { color: #be123c; font-weight: 700; }

/* --- rank list --- */
.opd-root .ins-rank { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 11px; }
.opd-root .ins-rank-item { display: flex; gap: 10px; align-items: flex-start; }
.opd-root .ins-rank-pos {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #f1f5f9;
  color: #64748b;
  font-size: 0.68rem;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  margin-top: 1px;
}
.opd-root .ins-rank-pos.is-first { background: #fef3c7; color: #b45309; }
.opd-root .ins-rank-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.opd-root .ins-rank-line { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
.opd-root .ins-rank-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #334155;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.opd-root .ins-rank-label svg { color: #94a3b8; flex: none; }
.opd-root .ins-rank-value { font-size: 0.82rem; font-weight: 700; color: #0f172a; white-space: nowrap; }
.opd-root .ins-rank-track { height: 5px; border-radius: 9999px; background: #f1f5f9; overflow: hidden; }
.opd-root .ins-rank-fill { height: 100%; border-radius: 9999px; background: linear-gradient(90deg, #818cf8, #4f46e5); }
.opd-root .ins-rank-meta { font-size: 0.68rem; color: #94a3b8; }

/* --- payment mix --- */
.opd-root .ins-mix { display: flex; flex-direction: column; gap: 12px; }
.opd-root .ins-mix-total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  background: #ecfdf5;
  border: 1px solid #a7f3d6;
  border-radius: 9px;
  padding: 10px 14px;
}
.opd-root .ins-mix-total-label {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #047857;
}
.opd-root .ins-mix-total-value { font-size: 1.2rem; font-weight: 800; color: #065f46; }
.opd-root .ins-mix-bar {
  display: flex;
  height: 12px;
  border-radius: 9999px;
  overflow: hidden;
  background: #f1f5f9;
}
.opd-root .ins-mix-seg { height: 100%; }
.opd-root .mix-cash { background: #059669; }
.opd-root .mix-upi { background: #4f46e5; }
.opd-root .mix-card { background: #d97706; }
.opd-root .mix-online { background: #0284c7; }
.opd-root .mix-cheque { background: #7e22ce; }
.opd-root .ins-mix-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 7px; }
.opd-root .ins-mix-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
  gap: 10px;
}
.opd-root .ins-mix-card {
  --mix: #059669;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 11px 10px;
  border: 1px solid #e2e8f0;
  border-left: 3px solid var(--mix);
  border-radius: 10px;
  background: #ffffff;
  transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s;
}
.opd-root .ins-mix-card:hover {
  transform: translateY(-1px);
  border-color: var(--mix);
  box-shadow: 0 8px 18px -12px rgba(15, 23, 42, 0.4);
}
.opd-root .ins-mix-card.is-zero { opacity: 0.45; }
.opd-root .ins-mix-card-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #64748b;
}
.opd-root .ins-mix-card-icon { display: inline-flex; color: #94a3b8; flex: none; }
.opd-root .ins-mix-card-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.opd-root .ins-mix-card-share { flex: none; font-size: 0.68rem; font-weight: 800; color: var(--mix); }
.opd-root .ins-mix-card-amt { font-size: 0.95rem; font-weight: 800; color: #0f172a; white-space: nowrap; }
.opd-root .ins-mix-card-track { height: 5px; border-radius: 9999px; background: #f1f5f9; overflow: hidden; }
.opd-root .ins-mix-card-track span { display: block; height: 100%; border-radius: 9999px; background: var(--mix); }
.opd-root .ins-mix-item {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 9px;
  font-size: 0.78rem;
}
.opd-root .ins-mix-item.is-zero { opacity: 0.45; }
.opd-root .ins-mix-dot { width: 9px; height: 9px; border-radius: 3px; }
.opd-root .ins-mix-name {
  color: #334155;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.opd-root .ins-mix-name svg { color: #94a3b8; flex: none; }
.opd-root .ins-mix-amt { font-weight: 700; color: #0f172a; white-space: nowrap; }
.opd-root .ins-mix-share {
  font-size: 0.72rem;
  font-weight: 700;
  color: #64748b;
  min-width: 46px;
  text-align: right;
  white-space: nowrap;
}

/* --- bucket bars --- */
.opd-root .ins-buckets { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 9px; }
.opd-root .ins-bucket { --tone: #4f46e5; display: grid; grid-template-columns: 74px minmax(0, 1fr) auto; align-items: center; gap: 10px; }
.opd-root .ins-bucket-label { font-size: 0.76rem; font-weight: 600; color: #475569; }
.opd-root .ins-bucket-track { height: 9px; border-radius: 9999px; background: #f1f5f9; overflow: hidden; }
.opd-root .ins-bucket-fill { display: block; height: 100%; border-radius: 9999px; background: var(--tone); }
.opd-root .ins-bucket-value { font-size: 0.76rem; font-weight: 700; color: #0f172a; min-width: 34px; text-align: right; }

/* --- table polish --- */
.opd-root .premium-dashboard-table thead th { position: sticky; top: 0; z-index: 3; }
.opd-root .premium-dashboard-table tbody tr:nth-child(even) { background: #fcfdfe; }
.opd-root .premium-dashboard-table tbody tr.premium-table-row:hover { background: #eef2ff !important; }

@media print {
  .opd-root { background: #fff !important; padding: 0 !important; }
  .opd-root .ins-dash { break-inside: avoid; }
  .opd-root .ins-panel, .opd-root .ins-kpi { box-shadow: none; }
  .opd-root .premium-filter-container,
  .opd-root .premium-tab-container,
  .opd-root .opd-hero-actions { display: none !important; }
  .opd-root .opd-hero { box-shadow: none; background: #fff !important; color: #0f172a !important; }
  .opd-root .opd-hero::before, .opd-root .opd-hero::after { display: none; }
  .opd-root .opd-hero-title { color: #0f172a !important; }
  .opd-root .opd-hero-title span { color: #4338ca !important; -webkit-text-fill-color: #4338ca; }
  .opd-root .opd-hero-sub { color: #475569 !important; }
  .opd-root .opd-record-modal { display: none !important; }
}
`

function todayISODate() {
  return new Date().toISOString().slice(0, 10)
}

function paymentLabel(v: unknown, r?: ReportRow, tab: TabId = 'visit') {
  if (r) return formatPaymentDisplay(r as unknown as Record<string, unknown>, tab)
  return PAYMENT_LABELS[String(v)] || 'Cash'
}

function fmtDate(d: unknown) {
  return d ? new Date(String(d)).toLocaleDateString('en-IN') : '-'
}

function getHeaders(tab: TabId): string[] {
  if (tab === 'visit')
    return ['#', 'Reg ID', 'Patient', 'Phone', 'Doctor', 'Visit Type', 'Date', 'Payment', 'Rate', 'RegCh', 'SrvCh', 'Disc', 'Total', 'Rec', 'Due', 'User']
  if (tab === 'otherCharges')
    return ['#', 'Bill No', 'Reg ID', 'Patient', 'Phone', 'Age/Sex', 'Date', 'Payment Mode', 'Charges Category (Breakdown)', 'Amount', 'Disc', 'G.Total', 'Paid', 'Due']
  if (tab === 'tableData') return ['#', 'Reg ID', 'Patient', 'Phone', 'Age', 'Sex', 'Address', 'Reg Date', 'BillsCount']
  if (tab === 'cardReport')
    return [
      '#',
      'Date & Time',
      'Bill No',
      'Patient Name',
      'Phone',
      'Privilege Type',
      'Card No',
      'Plan / Tier',
      'Source / Dept',
      'Original (₹)',
      'Disc Given (₹)',
      'Net Paid (₹)',
      'Served By',
    ]
  return []
}

export default function OpdReportSection() {
  const [activeTab, setActiveTab] = useState<TabId>('visit')
  const [fromDate, setFromDate] = useState(todayISODate)
  const [toDate, setToDate] = useState(todayISODate)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<ReportRow[]>([])

  const [selectedDeptId, setSelectedDeptId] = useState('')
  const [selectedDoctorId, setSelectedDoctorId] = useState('')
  const [filterUser, setFilterUser] = useState('')
  const [filterVisitType, setFilterVisitType] = useState('')
  const [filterPayment, setFilterPayment] = useState('')
  const [filterCharge, setFilterCharge] = useState('')
  const [filterCardType, setFilterCardType] = useState('')
  const [filterDepartment, setFilterDepartment] = useState('')
  const [searchText, setSearchText] = useState('')
  const [groupBy, setGroupBy] = useState('')
  const [subGroupBy, setSubGroupBy] = useState('')

  const [departmentList, setDepartmentList] = useState<Speciality[]>([])
  const [doctorsOfDeptList, setDoctorsOfDeptList] = useState<Doctor[]>([])
  const [chargeList, setChargeList] = useState<OtherCharge[]>([])

  const [page, setPage] = useState(1)
  const [detailRow, setDetailRow] = useState<ReportRow | null>(null)
  const pageSize = 50

  useEffect(() => {
    fetch('/api/speciality')
      .then((r) => r.json())
      .then((res) => {
        if (res && res.success) setDepartmentList(res.data || [])
      })
      .catch(() => {})

    fetch('/api/other-charges-list')
      .then((r) => r.json())
      .then((res) => setChargeList(res?.data || []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!selectedDeptId) return
    let cancelled = false
    fetch(`/api/doctors/opd/department/${selectedDeptId}`)
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return
        if (res && res.success) setDoctorsOfDeptList(res.data || [])
      })
      .catch(() => {
        if (!cancelled) setDoctorsOfDeptList([])
      })
      .finally(() => {
        if (!cancelled) setSelectedDoctorId('')
      })
    return () => {
      cancelled = true
    }
  }, [selectedDeptId])

  const userList = useMemo(() => {
    if (activeTab === 'visit') return [...new Set(data.map((r) => r.UserName).filter(Boolean))].sort() as string[]
    return []
  }, [data, activeTab])

  const visitTypeList = useMemo(() => {
    if (activeTab === 'visit') return [...new Set(data.map((r) => r.VisitTypeName).filter(Boolean))].sort() as string[]
    return []
  }, [data, activeTab])

  const fetchData = useCallback(async () => {
    if (!fromDate || !toDate) return
    setLoading(true)
    setPage(1)

    setSelectedDeptId('')
    setSelectedDoctorId('')
    setFilterUser('')
    setFilterVisitType('')
    setFilterPayment('')
    setSearchText('')
    setFilterCharge('')
    setFilterCardType('')
    setFilterDepartment('')

    try {
      if (activeTab === 'visit') {
        const res = await fetch(
          `/api/patient-visits-enhanced/date-range?fromDate=${fromDate}&toDate=${toDate}`
        ).then((r) => r.json())
        setData(res?.data || [])
      } else if (activeTab === 'otherCharges') {
        const res = await fetch(
          `/api/opd-other-charges-with-items/search/date-range?startDate=${fromDate}&endDate=${toDate}&limit=999999`
        ).then((r) => r.json())
        setData(res?.data || [])
      } else if (activeTab === 'cardReport') {
        const res = await fetch(
          `/api/cards/outdoor-report?fromDate=${fromDate}&toDate=${toDate}`
        ).then((r) => r.json())
        setData(res?.success ? res.records || [] : [])
      } else {
        const first = await fetch(`/api/patient-with-bills?page=1&limit=100&date=${fromDate}`).then(
          (r) => r.json()
        )
        const firstPage = first?.data || []
        const totalPg = first?.pagination?.totalPages || 1
        if (totalPg > 1) {
          const promises: Promise<{ data?: ReportRow[] }>[] = []
          for (let p = 2; p <= Math.min(totalPg, 50); p++) {
            promises.push(
              fetch(`/api/patient-with-bills?page=${p}&limit=100&date=${fromDate}`).then((r) =>
                r.json()
              )
            )
          }
          const results = await Promise.all(promises)
          setData([...firstPage, ...results.flatMap((r) => r?.data || [])])
        } else {
          setData(firstPage)
        }
      }
    } catch {
      setData([])
    } finally {
      setLoading(false)
    }
  }, [activeTab, fromDate, toDate])

  const filteredData = useMemo(() => {
    let d = [...data]
    if (activeTab === 'visit') {
      if (selectedDeptId) {
        if (selectedDoctorId) {
          const docObj = doctorsOfDeptList.find((x) => String(x.DoctorId) === selectedDoctorId)
          if (docObj) {
            d = d.filter(
              (r) => r.DoctorName?.toLowerCase() === docObj.Doctor?.toLowerCase()
            )
          }
        } else {
          const deptDocNames = doctorsOfDeptList.map((x) => x.Doctor?.toLowerCase())
          d = d.filter((r) => deptDocNames.includes(r.DoctorName?.toLowerCase()))
        }
      }

      if (filterUser) d = d.filter((r) => r.UserName === filterUser)
      if (filterVisitType) d = d.filter((r) => r.VisitTypeName === filterVisitType)
      if (filterPayment) {
        const targetLabel = resolvePaymentModeName(filterPayment, {}, activeTab).toLowerCase()
        d = d.filter((r) => {
          const methods = getRecordPaymentMethods(r as unknown as Record<string, unknown>)
          if (methods && methods.length > 0) {
            return methods.some(
              (m) =>
                String(m.type) === filterPayment ||
                resolvePaymentModeName(m.type, m, activeTab).toLowerCase() === targetLabel
            )
          }
          return (
            String(r.PaymentType) === filterPayment ||
            resolvePaymentModeName(r.PaymentType, r as unknown as Record<string, unknown>, activeTab).toLowerCase() ===
              targetLabel
          )
        })
      }
      if (searchText) {
        const s = searchText.toLowerCase()
        d = d.filter(
          (r) =>
            r.PatientName?.toLowerCase().includes(s) ||
            r.RegistrationId?.toLowerCase().includes(s) ||
            r.PhoneNo?.includes(s)
        )
      }
    } else if (activeTab === 'otherCharges') {
      if (filterCharge) {
        d = d.filter((r) =>
          r.items?.some(
            (it) =>
              it.ChargeName?.toLowerCase() === filterCharge.toLowerCase() ||
              it.OtherCharge?.toLowerCase() === filterCharge.toLowerCase()
          )
        )
      }
      if (searchText) {
        const s = searchText.toLowerCase()
        d = d.filter(
          (r) =>
            r.PatientName?.toLowerCase().includes(s) ||
            r.RegistrationId?.toLowerCase().includes(s) ||
            r.OutBillNo?.toLowerCase().includes(s)
        )
      }
    } else if (activeTab === 'cardReport') {
      if (filterCardType) d = d.filter((r) => r.type === filterCardType)
      if (filterDepartment) {
        d = d.filter((r) => String(r.department || 'OPD').toUpperCase() === filterDepartment.toUpperCase())
      }
      if (searchText) {
        const s = searchText.toLowerCase()
        d = d.filter(
          (r) =>
            r.patient_name?.toLowerCase().includes(s) ||
            r.phone_no?.includes(s) ||
            r.card_number?.toLowerCase().includes(s) ||
            r.bill_no?.toLowerCase().includes(s) ||
            r.plan_name?.toLowerCase().includes(s)
        )
      }
    } else if (searchText) {
      const s = searchText.toLowerCase()
      d = d.filter(
        (r) =>
          r.PatientName?.toLowerCase().includes(s) ||
          r.RegistrationId?.toLowerCase().includes(s) ||
          r.PhoneNo?.includes(s)
      )
    }
    return d
  }, [data, selectedDeptId, selectedDoctorId, doctorsOfDeptList, filterUser, filterVisitType, filterPayment, filterCharge, filterCardType, filterDepartment, searchText, activeTab])

  const groupedData = useMemo<GroupBuckets | Record<string, GroupBuckets> | null>(() => {
    if (!groupBy) return null
    const primaryGroups = performGrouping(filteredData, groupBy)
    if (!subGroupBy) return primaryGroups

    const nested: Record<string, GroupBuckets> = {}
    Object.entries(primaryGroups).forEach(([pName, pItems]) => {
      nested[pName] = performGrouping(pItems, subGroupBy)
    })
    return nested
  }, [filteredData, groupBy, subGroupBy])

  const paginatedData = useMemo(() => {
    if (groupBy) return filteredData
    return filteredData.slice((page - 1) * pageSize, page * pageSize)
  }, [filteredData, page, groupBy])
  const totalPages = Math.ceil(filteredData.length / pageSize)

  const summary = useMemo<ReportSummary>(() => {
    if (activeTab === 'visit') {
      return {
        totalRecords: filteredData.length,
        totalAmount: filteredData.reduce((s, r) => s + (r.TotAmount || 0), 0),
        totalRegCh: filteredData.reduce((s, r) => s + (r.RegCh || 0), 0),
        totalServiceCh: filteredData.reduce((s, r) => s + (r.ServiceCh || 0), 0),
        totalDiscount: filteredData.reduce((s, r) => s + (r.Discount || 0), 0),
        totalRecAmt: filteredData.reduce((s, r) => s + (r.RecAmt || 0), 0),
        totalDue: filteredData.reduce((s, r) => s + (r.DueAmt || 0), 0),
      }
    }
    if (activeTab === 'otherCharges') {
      return {
        totalRecords: filteredData.length,
        totalAmount: filteredData.reduce((s, r) => s + (r.Amount || 0), 0),
        totalGTotal: filteredData.reduce((s, r) => s + (r.GTotal || 0), 0),
        totalPaid: filteredData.reduce((s, r) => s + (r.paidamt || 0), 0),
        totalDue: filteredData.reduce((s, r) => s + (r.dueamt || 0), 0),
        totalDisc: filteredData.reduce((s, r) => s + (r.DiscAmt || 0), 0),
      }
    }
    if (activeTab === 'cardReport') {
      return {
        totalRecords: filteredData.length,
        totalOriginal: filteredData.reduce((s, r) => s + (Number(r.original_amount) || 0), 0),
        totalDiscount: filteredData.reduce((s, r) => s + (Number(r.discount_amount) || 0), 0),
        totalHealthCardDisc: filteredData
          .filter((r) => r.type === 'HEALTH_CARD')
          .reduce((s, r) => s + (Number(r.discount_amount) || 0), 0),
        totalLoyaltyDisc: filteredData
          .filter((r) => r.type === 'LOYALTY_POINTS')
          .reduce((s, r) => s + (Number(r.discount_amount) || 0), 0),
        totalPaid: filteredData.reduce((s, r) => s + (Number(r.payable_amount) || 0), 0),
        uniquePatients: new Set(filteredData.map((r) => r.phone_no).filter(Boolean)).size,
      }
    }
    return { totalRecords: filteredData.length }
  }, [filteredData, activeTab])

  const paymentBreakdown = useMemo<PaymentBreakdown | null>(() => {
    if (activeTab !== 'visit' && activeTab !== 'otherCharges') return null
    const totals: PaymentBreakdown = { cash: 0, cheque: 0, card: 0, upi: 0, online: 0 }
    const addByMode = (mode: string, amount: number) => {
      if (mode === 'UPI') totals.upi += amount
      else if (mode === 'Cheque' || mode === 'Bank') totals.cheque += amount
      else if (mode === 'Card') totals.card += amount
      else if (mode === 'Online') totals.online += amount
      else totals.cash += amount
    }
    filteredData.forEach((r) => {
      const methods = getRecordPaymentMethods(r as unknown as Record<string, unknown>)
      if (methods && methods.length > 0) {
        methods.forEach((m) => {
          const amt = Number(m.amount || 0)
          addByMode(resolvePaymentModeName(m.type, m, activeTab), amt)
        })
      } else {
        const val = activeTab === 'visit' ? Number(r.RecAmt || 0) : Number(r.paidamt || 0)
        addByMode(resolvePaymentModeName(r.PaymentType, r as unknown as Record<string, unknown>, activeTab), val)
      }
    })
    return totals
  }, [filteredData, activeTab])

  const paymentSlices = useMemo(
    () => (paymentBreakdown ? buildPaymentSlices(paymentBreakdown) : []),
    [paymentBreakdown]
  )
  const collectedTotal = useMemo(
    () => (paymentBreakdown ? paymentTotal(paymentBreakdown) : 0),
    [paymentBreakdown]
  )

  // Dashboard insights are always derived from the *filtered* set so the tiles,
  // the charts and the table can never disagree with each other.
  const visitInsights = useMemo(
    () => (activeTab === 'visit' ? buildVisitInsights(filteredData) : null),
    [activeTab, filteredData]
  )
  const chargeInsights = useMemo(
    () => (activeTab === 'otherCharges' ? buildOtherChargeInsights(filteredData) : null),
    [activeTab, filteredData]
  )
  const patientInsights = useMemo(
    () => (activeTab === 'tableData' ? buildPatientInsights(filteredData) : null),
    [activeTab, filteredData]
  )

  const handlePDF = async () => {
    if (filteredData.length === 0) {
      swalAlert('No data to generate PDF')
      return
    }
    await generateOpdReportPDF(
      filteredData,
      activeTab,
      fromDate,
      toDate,
      summary,
      groupBy,
      subGroupBy
    )
  }

  const getRowCellsForCSV = (r: ReportRow, tab: TabId, idx: number): (string | number)[] => {
    if (tab === 'visit') {
      return [
        idx,
        r.RegistrationId || '',
        r.PatientName || '',
        r.PhoneNo || '',
        r.DoctorName || '',
        r.VisitTypeName || '',
        fmtDate(r.PVisitDate),
        paymentLabel(r.PaymentType, r, 'visit'),
        r.Rate || 0,
        r.RegCh || 0,
        r.ServiceCh || 0,
        r.Discount || 0,
        r.TotAmount || 0,
        r.RecAmt || 0,
        r.DueAmt || 0,
        r.UserName || '',
      ]
    }
    if (tab === 'otherCharges') {
      const itemsText =
        r.items && r.items.length > 0
          ? r.items
              .map(
                (it) =>
                  `${it.ChargeName || it.OtherCharge || 'Charge'} (${Number(it.Qty) > 1 ? `${it.Qty}x` : ''}Rs.${it.Amount})`
              )
              .join('; ')
          : 'No items'
      return [
        idx,
        r.OutBillNo || '',
        r.RegistrationId || '',
        r.PatientName || '',
        r.PhoneNo || '',
        `${r.Age || '-'}/${r.Sex || '-'}`,
        fmtDate(r.OutBillDate),
        paymentLabel(r.PaymentType, r, 'visit'),
        itemsText,
        r.Amount || 0,
        r.DiscAmt || 0,
        r.GTotal || 0,
        r.paidamt || 0,
        r.dueamt || 0,
      ]
    }
    if (tab === 'cardReport') {
      return [
        idx,
        r.date
          ? new Date(r.date).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            })
          : '',
        r.bill_no || '',
        r.patient_name || '',
        r.phone_no || '',
        r.type === 'HEALTH_CARD' ? 'Health Card' : 'Loyalty Points',
        r.card_number || '',
        r.plan_name || '',
        r.department || '',
        r.original_amount || 0,
        r.discount_amount || 0,
        r.payable_amount || 0,
        r.served_by || '',
      ]
    }
    if (tab === 'tableData') {
      return [
        idx,
        r.RegistrationId || '',
        r.PatientName || '',
        r.PhoneNo || '',
        r.Age || '',
        r.Sex === 'M' ? 'Male' : r.Sex === 'F' ? 'Female' : r.Sex || '',
        r.Add1 || '',
        fmtDate(r.RegDate || r.RegistrationDate),
        r.billCount || 0,
      ]
    }
    return []
  }

  const downloadBlob = (content: string, mime: string, filename: string) => {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', filename)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const exportToCSV = (
    dataList: ReportRow[],
    tab: TabId,
    pGroup: string,
    sGroup: string
  ) => {
    const headers = getHeaders(tab)
    const rows: (string | number)[][] = []

    if (pGroup && groupedData) {
      rows.push(['Primary Group', 'Sub Group', ...headers])
      if (sGroup) {
        Object.entries(groupedData).forEach(([pName, subGroups]) => {
          Object.entries(subGroups as GroupBuckets).forEach(([sName, items]) => {
            items.forEach((r, idx) => {
              rows.push([pName, sName, ...getRowCellsForCSV(r, tab, idx + 1)])
            })
          })
        })
      } else {
        Object.entries(groupedData).forEach(([pName, items]) => {
          ;(items as ReportRow[]).forEach((r, idx) => {
            rows.push([pName, '-', ...getRowCellsForCSV(r, tab, idx + 1)])
          })
        })
      }
    } else {
      rows.push(headers)
      dataList.forEach((r, idx) => {
        rows.push(getRowCellsForCSV(r, tab, idx + 1))
      })
    }

    const csvContent =
      '\uFEFF' +
      rows
        .map((row) =>
          row
            .map((val) => {
              let text = String(val ?? '')
              if (text.includes(',') || text.includes('"') || text.includes('\n') || text.includes('\r')) {
                text = `"${text.replace(/"/g, '""')}"`
              }
              return text
            })
            .join(',')
        )
        .join('\n')

    downloadBlob(
      csvContent,
      'text/csv;charset=utf-8;',
      `OPD_${tab}_Report_${todayISODate()}.csv`
    )
  }

  const exportToExcel = (
    dataList: ReportRow[],
    tab: TabId,
    pGroup: string,
    sGroup: string
  ) => {
    const headers = getHeaders(tab)
    const thStyle = `style="background-color: #0f172a; color: #ffffff; font-weight: bold; padding: 6px; text-align: center;"`
    const tdStyle = `style="padding: 5px; text-align: center; mso-number-format: '\\@';"`
    const tdRightStyle = `style="padding: 5px; text-align: right; mso-number-format: '0\\.00';"`
    const primaryHeaderStyle = `style="background-color: #cbd5e1; font-weight: bold; font-size: 11pt; padding: 8px; text-align: left;"`
    const secondaryHeaderStyle = `style="background-color: #f1f5f9; font-weight: bold; font-size: 10pt; padding: 6px; text-align: left;"`
    const subtotalStyle = `style="background-color: #fafafa; font-weight: bold; padding: 6px; text-align: right;"`

    const renderCells = (cells: (string | number)[]) =>
      cells
        .map((cell) => {
          const alignment = typeof cell === 'number' ? tdRightStyle : tdStyle
          return `<td ${alignment}>${cell}</td>`
        })
        .join('')

    let tableHTML = `<table border="1">`

    if (pGroup && groupedData) {
      tableHTML += `<thead><tr><th ${thStyle}>Primary Group</th><th ${thStyle}>Sub Group</th>${headers
        .map((h) => `<th ${thStyle}>${h}</th>`)
        .join('')}</th></tr></thead><tbody>`

      const chargeSubtotalFor = (r: ReportRow, groupName: string) =>
        (r.items || []).reduce((sum, item) => {
          return chargeName(item).toUpperCase() === groupName.trim().toUpperCase()
            ? sum + Number(item.Amount || 0)
            : sum
        }, 0)

      if (sGroup) {
        Object.entries(groupedData).forEach(([pName, subGroups]) => {
          tableHTML += `<tr><td colspan="${headers.length + 2}" ${primaryHeaderStyle}>&#128193; PRIMARY GROUP: ${pName}</td></tr>`
          Object.entries(subGroups as GroupBuckets).forEach(([sName, items]) => {
            if (items.length === 0) return
            tableHTML += `<tr><td colspan="${headers.length + 2}" ${secondaryHeaderStyle}>&#8627; SUB-GROUP: ${sName} (${items.length} records)</td></tr>`
            let secondarySubtotal = 0
            items.forEach((r, idx) => {
              const cells = getRowCellsForCSV(r, tab, idx + 1)
              let itemSubtotal = Number(r.RecAmt || r.paidamt || 0)
              if (sGroup === 'charge') itemSubtotal = chargeSubtotalFor(r, sName)
              else if (pGroup === 'charge') itemSubtotal = chargeSubtotalFor(r, pName)
              secondarySubtotal += itemSubtotal
              tableHTML += `<tr><td ${tdStyle}>${pName}</td><td ${tdStyle}>${sName}</td>${renderCells(cells)}</tr>`
            })
            tableHTML += `<tr><td colspan="${tab === 'otherCharges' ? 14 : 15}" ${subtotalStyle}>SUB-TOTAL (${sName}):</td><td ${subtotalStyle}>&#8377;${secondarySubtotal.toFixed(2)}</td><td colspan="2" ${subtotalStyle}></td></tr>`
          })
        })
      } else {
        Object.entries(groupedData).forEach(([pName, items]) => {
          const list = items as ReportRow[]
          tableHTML += `<tr><td colspan="${headers.length + 2}" ${primaryHeaderStyle}>&#128193; GROUP: ${pName} (${list.length} records)</td></tr>`
          let subtotal = 0
          list.forEach((r, idx) => {
            const cells = getRowCellsForCSV(r, tab, idx + 1)
            const itemSubtotal =
              pGroup === 'charge' ? chargeSubtotalFor(r, pName) : Number(r.RecAmt || r.paidamt || 0)
            subtotal += itemSubtotal
            tableHTML += `<tr><td ${tdStyle}>${pName}</td><td ${tdStyle}>-</td>${renderCells(cells)}</tr>`
          })
          tableHTML += `<tr><td colspan="${tab === 'otherCharges' ? 14 : 15}" ${subtotalStyle}>SUB-TOTAL (${pName}):</td><td ${subtotalStyle}>&#8377;${subtotal.toFixed(2)}</td><td colspan="2" ${subtotalStyle}></td></tr>`
        })
      }
    } else {
      tableHTML += `<thead><tr>${headers
        .map((h) => `<th ${thStyle}>${h}</th>`)
        .join('')}</tr></thead><tbody>`
      dataList.forEach((r, idx) => {
        tableHTML += `<tr>${renderCells(getRowCellsForCSV(r, tab, idx + 1))}</tr>`
      })
    }

    tableHTML += `</tbody></table>`

    const excelTemplate = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <!--[if gte mso 9]>
          <xml>
            <x:ExcelWorkbook>
              <x:ExcelWorksheets>
                <x:ExcelWorksheet>
                  <x:Name>${tab.toUpperCase()}_Report</x:Name>
                  <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
                </x:ExcelWorksheet>
              </x:ExcelWorksheets>
            </x:ExcelWorkbook>
          </xml>
          <![endif]-->
          <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
        </head>
        <body>${tableHTML}</body>
      </html>
    `

    downloadBlob(
      excelTemplate,
      'application/vnd.ms-excel;charset=utf-8;',
      `OPD_${tab}_Report_${todayISODate()}.xls`
    )
  }

  const groupChargeSubtotal = (rows: ReportRow[], groupName: string) =>
    rows.reduce((sum, x) => {
      return (
        sum +
        (x.items || []).reduce((s, item) => {
          return chargeName(item).toUpperCase() === groupName.trim().toUpperCase()
            ? s + Number(item.Amount || 0)
            : s
        }, 0)
      )
    }, 0)

  return (
    <div className="opd-root">
      <style dangerouslySetInnerHTML={{ __html: OPD_STYLES }} />

      {/* ================= HERO ================= */}
      <div className="opd-hero">
        <div className="opd-hero-inner">
          <div className="flex min-w-0 items-center gap-3">
            <span className="opd-hero-icon" aria-hidden>📊</span>
            <div className="min-w-0">
              <h1 className="opd-hero-title">
                OPD Report <span>Center</span>
              </h1>
              <p className="opd-hero-sub">
                Hospital outpatient clinical registers &amp; financial summaries
              </p>
            </div>
          </div>

          <div className="opd-hero-actions">
            <div className="flex items-center gap-1.5">
              <CalendarDays size={14} className="shrink-0 text-indigo-200/80" aria-hidden />
              <input
                type="date"
                className="opd-hero-input"
                style={{ width: 140 }}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                title="From Date"
                aria-label="From Date"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <CalendarDays size={14} className="shrink-0 text-indigo-200/80" aria-hidden />
              <input
                type="date"
                className="opd-hero-input"
                style={{ width: 140 }}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                title="To Date"
                aria-label="To Date"
              />
            </div>

            <button onClick={fetchData} disabled={loading} className="premium-btn-primary">
              {loading ? (
                <Loader2 size={14} className="animate-spin" aria-hidden />
              ) : (
                <Search size={14} aria-hidden />
              )}{' '}
              {loading ? 'Fetching...' : 'Fetch'}
            </button>

            <button
              onClick={() => {
                void handlePDF()
              }}
              disabled={filteredData.length === 0}
              className="premium-btn-pdf"
              title="Export to PDF Portrait Audit Report"
            >
              <FileText size={14} aria-hidden /> PDF
            </button>

            <button
              onClick={() => exportToExcel(filteredData, activeTab, groupBy, subGroupBy)}
              disabled={filteredData.length === 0}
              className="premium-btn-excel"
              title="Export to fully formatted Excel Sheet"
            >
              <FileSpreadsheet size={14} aria-hidden /> Excel
            </button>

            <button
              onClick={() => exportToCSV(filteredData, activeTab, groupBy, subGroupBy)}
              disabled={filteredData.length === 0}
              className="premium-btn-csv"
              title="Export to raw CSV file"
            >
              <FileDown size={14} aria-hidden /> CSV
            </button>

            <span className="opd-hero-chip">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
              {filteredData.length.toLocaleString('en-IN')} records
            </span>
          </div>
        </div>
      </div>

      {/* ================= TABS ================= */}
      <div className="premium-tab-container">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setActiveTab(t.id)
              setData([])
              setSearchText('')
              setSelectedDeptId('')
              setSelectedDoctorId('')
              setFilterUser('')
              setFilterVisitType('')
              setFilterPayment('')
              setFilterCharge('')
              setFilterCardType('')
              setFilterDepartment('')
              setGroupBy('')
              setSubGroupBy('')
            }}
            className={`premium-tab-button ${activeTab === t.id ? 'active' : ''}`}
          >
            <span aria-hidden>{t.icon}</span> {t.label}
          </button>
        ))}
      </div>

      {/* ================= FILTERS PANEL ================= */}
      <div className="premium-dashboard-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-[220px] flex-1">
            <input
              type="text"
              placeholder="🔍 Search name / registration / phone..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="premium-input-field w-full"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {activeTab === 'cardReport' && (
              <>
                <select
                  value={filterCardType}
                  onChange={(e) => setFilterCardType(e.target.value)}
                  className="premium-input-field"
                  style={{ minWidth: '180px' }}
                  aria-label="Privilege Type"
                >
                  <option value="">All Privilege Types</option>
                  <option value="HEALTH_CARD">💳 Health Card (Paribar)</option>
                  <option value="LOYALTY_POINTS">🎁 Loyalty Points</option>
                </select>

                <select
                  value={filterDepartment}
                  onChange={(e) => setFilterDepartment(e.target.value)}
                  className="premium-input-field"
                  style={{ minWidth: '160px' }}
                  aria-label="Source / Department"
                >
                  <option value="">All Sources / Depts</option>
                  <option value="OPD">OPD Visit / Charges</option>
                  <option value="DIAGNOSTIC">Diagnostic Outdoor</option>
                </select>
              </>
            )}

            {activeTab === 'otherCharges' && (
              <select
                value={filterCharge}
                onChange={(e) => setFilterCharge(e.target.value)}
                className="premium-input-field"
                style={{ minWidth: '180px' }}
                aria-label="Charge Filter"
              >
                <option value="">All Charges ({chargeList.length})</option>
                {chargeList.map((c) => (
                  <option key={c.OtherChId} value={c.OtherCharge || ''}>
                    {c.OtherCharge}
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'visit' && (
              <>
                <select
                  value={selectedDeptId}
                  onChange={(e) => {
                    setSelectedDeptId(e.target.value)
                    setSelectedDoctorId('')
                    setDoctorsOfDeptList([])
                  }}
                  className="premium-input-field"
                  style={{ minWidth: '160px' }}
                  aria-label="Department"
                >
                  <option value="">All Departments ({departmentList.length})</option>
                  {departmentList.map((dept) => (
                    <option key={dept.SpecialityId} value={String(dept.SpecialityId)}>
                      {dept.Speciality}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="premium-input-field"
                  disabled={!selectedDeptId}
                  style={{ minWidth: '160px', opacity: selectedDeptId ? 1 : 0.6 }}
                  aria-label="Doctor"
                >
                  <option value="">
                    {!selectedDeptId
                      ? 'Select Department First'
                      : `All Doctors (${doctorsOfDeptList.length})`}
                  </option>
                  {doctorsOfDeptList.map((doc) => (
                    <option key={doc.DoctorId} value={String(doc.DoctorId)}>
                      {doc.Doctor}
                    </option>
                  ))}
                </select>

                <select
                  value={filterUser}
                  onChange={(e) => setFilterUser(e.target.value)}
                  className="premium-input-field"
                  style={{ minWidth: '130px' }}
                  aria-label="User"
                >
                  <option value="">All Users</option>
                  {userList.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>

                <select
                  value={filterVisitType}
                  onChange={(e) => setFilterVisitType(e.target.value)}
                  className="premium-input-field"
                  style={{ minWidth: '140px' }}
                  aria-label="Visit Type"
                >
                  <option value="">All Visit Types</option>
                  {visitTypeList.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>

                <select
                  value={filterPayment}
                  onChange={(e) => setFilterPayment(e.target.value)}
                  className="premium-input-field"
                  style={{ minWidth: '130px' }}
                  aria-label="Payment Mode"
                >
                  <option value="">All Payment</option>
                  <option value="0">Cash</option>
                  <option value="1">Cheque</option>
                  <option value="2">Card</option>
                  <option value="3">UPI</option>
                  <option value="4">Online</option>
                </select>
              </>
            )}

            <select
              value={groupBy}
              onChange={(e) => {
                setGroupBy(e.target.value)
                setSubGroupBy('')
              }}
              className="premium-input-field"
              style={{ minWidth: '150px', border: '1.5px solid #818cf8', fontWeight: 'bold' }}
              title="Primary Grouping"
              aria-label="Primary Grouping"
            >
              <option value="">All (No Grouping)</option>
              {activeTab === 'visit' && (
                <>
                  <option value="payment">Group: Payment Wise</option>
                  <option value="doctor">Group: Doctor Wise</option>
                  <option value="user">Group: User Wise</option>
                </>
              )}
              {activeTab === 'otherCharges' && (
                <>
                  <option value="payment">Group: Payment Mode Wise</option>
                  <option value="date">Group: Date Wise</option>
                  <option value="patient">Group: Patient Wise</option>
                  <option value="charge">Group: Charges Category Wise</option>
                </>
              )}
              {activeTab === 'tableData' && (
                <>
                  <option value="sex">Group: Sex Wise</option>
                  <option value="address">Group: Address Wise</option>
                </>
              )}
            </select>

            {groupBy && (
              <select
                value={subGroupBy}
                onChange={(e) => setSubGroupBy(e.target.value)}
                className="premium-input-field"
                style={{ minWidth: '150px', border: '1.5px solid #10b981', fontWeight: 'bold' }}
                title="Secondary Grouping"
                aria-label="Secondary Grouping"
              >
                <option value="">No Sub-grouping</option>
                {activeTab === 'visit' && (
                  <>
                    {groupBy !== 'payment' && <option value="payment">Sub: Payment Wise</option>}
                    {groupBy !== 'doctor' && <option value="doctor">Sub: Doctor Wise</option>}
                    {groupBy !== 'user' && <option value="user">Sub: User Wise</option>}
                  </>
                )}
                {activeTab === 'otherCharges' && (
                  <>
                    {groupBy !== 'payment' && <option value="payment">Sub: Payment Mode Wise</option>}
                    {groupBy !== 'date' && <option value="date">Sub: Date Wise</option>}
                    {groupBy !== 'patient' && <option value="patient">Sub: Patient Wise</option>}
                    {groupBy !== 'charge' && <option value="charge">Sub: Charges Category Wise</option>}
                  </>
                )}
                {activeTab === 'tableData' && (
                  <>
                    {groupBy !== 'sex' && <option value="sex">Sub: Sex Wise</option>}
                    {groupBy !== 'address' && <option value="address">Sub: Address Wise</option>}
                  </>
                )}
              </select>
            )}

            <span className="premium-badge-id">{filteredData.length} records</span>
          </div>
        </div>
      </div>

      {/* ================= INSIGHT DASHBOARD ================= */}
      {data.length > 0 && (
        <div className="ins-dash">
          {/* ---------- VISIT ENTRY ---------- */}
          {activeTab === 'visit' && visitInsights && (
            <>
              <div className="ins-kpi-row">
                <KpiCard
                  label="Total Visits"
                  value={visitInsights.totalVisits.toLocaleString('en-IN')}
                  sub={
                    <>
                      <b>{visitInsights.uniquePatients.toLocaleString('en-IN')}</b> unique patients
                    </>
                  }
                  icon={INS_ICONS.activity}
                  tone="indigo"
                  spark={visitInsights.daily.map((d) => d.count)}
                  sparkLabels={visitInsights.daily.map((d) => d.label)}
                />
                <KpiCard
                  label="Total Amount"
                  value={formatInr(summary.totalAmount ?? 0)}
                  sub={
                    <>
                      avg <b>{formatInr(visitInsights.avgBill)}</b> per visit
                    </>
                  }
                  icon={INS_ICONS.wallet}
                  tone="emerald"
                  spark={visitInsights.daily.map((d) => d.amount)}
                  sparkLabels={visitInsights.daily.map((d) => d.label)}
                />
                <KpiCard
                  label="Collection Rate"
                  value={formatPct(visitInsights.collectionRate)}
                  sub={
                    <>
                      <b>{formatInr(summary.totalRecAmt ?? 0)}</b> received
                    </>
                  }
                  icon={INS_ICONS.trending}
                  tone={visitInsights.collectionRate >= 90 ? 'emerald' : 'amber'}
                  share={visitInsights.collectionRate}
                  shareLabel="collected"
                />
                <KpiCard
                  label="Outstanding Due"
                  value={formatInr(summary.totalDue ?? 0)}
                  sub={
                    <>
                      <b>{formatPct(visitInsights.dueRate)}</b> of total amount
                    </>
                  }
                  icon={INS_ICONS.percent}
                  tone={visitInsights.dueRate > 0 ? 'rose' : 'emerald'}
                  share={visitInsights.dueRate}
                  shareLabel="due"
                />
              </div>

              <div className="ins-mini-row">
                <MiniStat label="Reg Charges" value={formatInr(summary.totalRegCh ?? 0)} tone="amber" />
                <MiniStat
                  label="Service Fees"
                  value={formatInr(summary.totalServiceCh ?? 0)}
                  tone="violet"
                />
                <MiniStat
                  label="Discount Given"
                  value={formatInr(summary.totalDiscount ?? 0)}
                  tone="rose"
                />
                <MiniStat
                  label="Repeat Visits"
                  value={`${visitInsights.repeatVisits.toLocaleString('en-IN')} (${formatPct(visitInsights.repeatRate, 0)})`}
                  tone="sky"
                />
                <MiniStat
                  label="Avg / Patient"
                  value={formatInr(visitInsights.avgPerPatient)}
                  tone="indigo"
                />
                <MiniStat
                  label="Busiest Day"
                  value={
                    visitInsights.peakDay
                      ? `${visitInsights.peakDay.label} (${visitInsights.peakDay.count})`
                      : '-'
                  }
                  tone="slate"
                />
              </div>

              <div className="ins-grid">
                <Panel
                  compact
                  title="Collection by Payment Mode"
                  subtitle="How the received amount splits across cashier modes"
                  icon={INS_ICONS.wallet}
                >
                  <PaymentMix slices={paymentSlices} total={collectedTotal} />
                </Panel>

                <Panel
                  compact
                  title="Top Doctors by Revenue"
                  subtitle="Ranked on total visit amount"
                  icon={INS_ICONS.award}
                >
                  <RankList items={visitInsights.topDoctors} />
                </Panel>

                <Panel compact title="Top Visit Types" subtitle="Ranked on total visit amount">
                  <RankList items={visitInsights.topVisitTypes} />
                </Panel>

                <Panel compact title="Top Cashiers" subtitle="Ranked on amount received">
                  <RankList items={visitInsights.topCashiers} />
                </Panel>
              </div>
            </>
          )}

          {/* ---------- OPD OTHER CHARGES ---------- */}
          {activeTab === 'otherCharges' && chargeInsights && (
            <>
              <div className="ins-kpi-row">
                <KpiCard
                  label="Total Bills"
                  value={chargeInsights.totalBills.toLocaleString('en-IN')}
                  sub={
                    <>
                      <b>{chargeInsights.totalItems.toLocaleString('en-IN')}</b> line items
                    </>
                  }
                  icon={INS_ICONS.activity}
                  tone="indigo"
                />
                <KpiCard
                  label="Grand Total"
                  value={formatInr(summary.totalGTotal ?? 0)}
                  sub={
                    <>
                      avg <b>{formatInr(chargeInsights.avgBill)}</b> per bill
                    </>
                  }
                  icon={INS_ICONS.wallet}
                  tone="emerald"
                />
                <KpiCard
                  label="Collection Rate"
                  value={formatPct(chargeInsights.collectionRate)}
                  sub={
                    <>
                      <b>{formatInr(summary.totalPaid ?? 0)}</b> received
                    </>
                  }
                  icon={INS_ICONS.trending}
                  tone={chargeInsights.collectionRate >= 90 ? 'emerald' : 'amber'}
                  share={chargeInsights.collectionRate}
                  shareLabel="collected"
                />
                <KpiCard
                  label="Outstanding Due"
                  value={formatInr(summary.totalDue ?? 0)}
                  sub={
                    <>
                      <b>{formatPct(chargeInsights.dueRate)}</b> of grand total
                    </>
                  }
                  icon={INS_ICONS.percent}
                  tone={chargeInsights.dueRate > 0 ? 'rose' : 'emerald'}
                  share={chargeInsights.dueRate}
                  shareLabel="due"
                />
              </div>

              <div className="ins-mini-row">
                <MiniStat label="Subtotal" value={formatInr(summary.totalAmount ?? 0)} tone="sky" />
                <MiniStat label="Discount" value={formatInr(summary.totalDisc ?? 0)} tone="rose" />
                <MiniStat
                  label="Busiest Day"
                  value={
                    chargeInsights.peakDay
                      ? `${chargeInsights.peakDay.label} (${chargeInsights.peakDay.count})`
                      : '-'
                  }
                  tone="slate"
                />
                <MiniStat
                  label="Items / Bill"
                  value={
                    chargeInsights.totalBills > 0
                      ? (chargeInsights.totalItems / chargeInsights.totalBills).toFixed(1)
                      : '0'
                  }
                  tone="violet"
                />
              </div>

              <div className="ins-grid">
                <Panel
                  className="ins-grid-wide"
                  title="Daily Billing &amp; Revenue Trend"
                  subtitle="Bars: bills raised (indigo) against grand total (green). Dashed line = daily average; peak day in red."
                  icon={INS_ICONS.calendar}
                >
                  <TrendChart data={chargeInsights.daily} amountLabel="Grand total" />
                </Panel>

                <Panel
                  title="Collection by Payment Mode"
                  subtitle="How the paid amount splits across modes"
                  icon={INS_ICONS.wallet}
                  collapsible
                  defaultOpen={false}
                >
                  <PaymentMix slices={paymentSlices} total={collectedTotal} />
                </Panel>

                <Panel
                  title="Top Charge Categories"
                  subtitle={
                    chargeInsights.billsNotReconciled > 0
                      ? `Aggregated from bill line items. Note: ${chargeInsights.billsNotReconciled} of ${chargeInsights.totalBills} legacy bills carry line items that do not add up to their own header amount (items total ${formatInr(chargeInsights.lineItemTotal)} vs grand total ${formatInr(summary.totalGTotal ?? 0)}), so this panel will not tie to the Grand Total tile.`
                      : 'Aggregated from every bill line item'
                  }
                  icon={INS_ICONS.award}
                >
                  <RankList
                    items={chargeInsights.topCategories}
                    emptyText="No charge line items in this selection."
                  />
                </Panel>
              </div>
            </>
          )}

          {/* ---------- PATIENT TABLE ---------- */}
          {activeTab === 'tableData' && patientInsights && (
            <>
              <div className="ins-kpi-row">
                <KpiCard
                  label="Registered Patients"
                  value={patientInsights.totalPatients.toLocaleString('en-IN')}
                  icon={INS_ICONS.users}
                  tone="indigo"
                />
                <KpiCard
                  label="Total Bills"
                  value={patientInsights.totalBills.toLocaleString('en-IN')}
                  sub={
                    <>
                      max <b>{patientInsights.maxBills}</b> for a single patient
                    </>
                  }
                  icon={INS_ICONS.activity}
                  tone="emerald"
                />
                <KpiCard
                  label="Bills / Patient"
                  value={patientInsights.avgBillsPerPatient.toFixed(2)}
                  sub="average across the filtered set"
                  icon={INS_ICONS.trending}
                  tone="sky"
                />
                <KpiCard
                  label="Returning Patients"
                  value={patientInsights.returningPatients.toLocaleString('en-IN')}
                  sub={
                    <>
                      <b>{formatPct(patientInsights.returningRate, 0)}</b> visited more than once
                    </>
                  }
                  icon={INS_ICONS.users}
                  tone={patientInsights.returningRate > 0 ? 'violet' : 'slate'}
                  share={patientInsights.returningRate}
                  shareLabel="returning"
                />
              </div>

              <div className="ins-grid">
                <Panel title="Age Distribution" subtitle="Patient count per age band" icon={INS_ICONS.users}>
                  <BucketBars buckets={patientInsights.ageBuckets} tone="indigo" />
                </Panel>
                <Panel title="Gender Split" subtitle="As recorded at registration" icon={INS_ICONS.users}>
                  <BucketBars buckets={patientInsights.genderSplit} tone="emerald" />
                </Panel>
                <Panel
                  className="ins-grid-wide"
                  title="Most Frequent Patients"
                  subtitle="Ranked on bills held"
                  icon={INS_ICONS.award}
                >
                  <RankList
                    items={patientInsights.topPatients}
                    metric="count"
                    amountLabel="Bills"
                  />
                </Panel>
              </div>
            </>
          )}
          {/* ---------- CARDS & LOYALTY ---------- */}
          {activeTab === 'cardReport' && filteredData.length > 0 && (
            <>
              <div className="ins-kpi-row">
                <KpiCard
                  label="Total Privileges"
                  value={filteredData.length.toLocaleString('en-IN')}
                  sub={
                    <>
                      <b>{summary.uniquePatients ?? 0}</b> unique members
                    </>
                  }
                  icon={INS_ICONS.activity}
                  tone="indigo"
                />
                <KpiCard
                  label="Original Revenue"
                  value={formatInr(summary.totalOriginal ?? 0)}
                  sub="before any privilege discount"
                  icon={INS_ICONS.wallet}
                  tone="emerald"
                />
                <KpiCard
                  label="Total Privilege Discount"
                  value={formatInr(summary.totalDiscount ?? 0)}
                  sub={
                    <>
                      <b>
                        {formatPct(
                          ((summary.totalDiscount ?? 0) / Math.max(1, summary.totalOriginal ?? 0)) * 100,
                          1
                        )}
                      </b>{' '}
                      of original
                    </>
                  }
                  icon={INS_ICONS.percent}
                  tone="rose"
                />
                <KpiCard
                  label="Net Paid Collection"
                  value={formatInr(summary.totalPaid ?? 0)}
                  sub="after privilege discount"
                  icon={INS_ICONS.trending}
                  tone="sky"
                />
              </div>

              <div className="ins-mini-row">
                <MiniStat
                  label="Health Card Disc"
                  value={formatInr(summary.totalHealthCardDisc ?? 0)}
                  tone="amber"
                />
                <MiniStat
                  label="Loyalty Redemption"
                  value={formatInr(summary.totalLoyaltyDisc ?? 0)}
                  tone="violet"
                />
                <MiniStat
                  label="Unique Members"
                  value={String(summary.uniquePatients ?? 0)}
                  tone="sky"
                />
              </div>
            </>
          )}
        </div>
      )}
      <div className="premium-table-card">
        <div className="premium-table-scroll" style={{ maxHeight: '62vh', overflow: 'auto' }}>
          {activeTab === 'otherCharges' && !groupBy ? (
            <OtherChargesTable
              data={paginatedData}
              loading={loading}
              page={page}
              pageSize={pageSize}
              onOpenRecord={setDetailRow}
            />
          ) : (
            <table className="premium-dashboard-table">
              <thead>
                <tr>
                  {getHeaders(activeTab).map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={20} className="loading-state">
                      <Loader2 size={18} className="mx-auto mb-2 animate-spin" aria-hidden />
                      Fetching records dynamically...
                    </td>
                  </tr>
                ) : paginatedData.length === 0 ? (
                  <tr>
                    <td colSpan={20} className="empty-state">
                      <FolderOpen size={32} className="mx-auto mb-2" aria-hidden />
                      No records found. Adjust date filters and click &#39;Fetch&#39;.
                    </td>
                  </tr>
                ) : groupBy && groupedData ? (
                  (() => {
                    const totalCols = getHeaders(activeTab).length || 20
                    const subtotalSpan = activeTab === 'otherCharges' ? 12 : 13

                    if (subGroupBy) {
                      return Object.entries(groupedData).map(
                        ([primaryGroupName, secondaryGroups]) => {
                          let primarySubtotal = 0

                          return (
                            <Fragment key={primaryGroupName}>
                              <tr className="premium-group-header-row">
                                <td colSpan={totalCols} className="premium-group-header-cell">
                                  📁 PRIMARY GROUP: {primaryGroupName}
                                </td>
                              </tr>

                              {Object.entries(secondaryGroups as GroupBuckets).map(
                                ([secondaryGroupName, items]) => {
                                  if (items.length === 0) return null
                                  const secondarySubtotal =
                                    subGroupBy === 'charge'
                                      ? groupChargeSubtotal(items, secondaryGroupName)
                                      : groupBy === 'charge'
                                        ? groupChargeSubtotal(items, primaryGroupName)
                                        : items.reduce(
                                            (s, x) => s + Number(x.RecAmt || x.paidamt || 0),
                                            0
                                          )
                                  primarySubtotal += secondarySubtotal

                                  return (
                                    <Fragment key={secondaryGroupName}>
                                      <tr className="premium-group-sub-header-row">
                                        <td
                                          colSpan={totalCols}
                                          className="premium-group-sub-header-cell"
                                        >
                                          ↳ SUB-GROUP: {secondaryGroupName} ({items.length}{' '}
                                          records)
                                        </td>
                                      </tr>
                                      {items.map((r, idx) => (
                                        <tr
                                          key={`${r.RegistrationId}-${primaryGroupName}-${secondaryGroupName}-${idx}`}
                                          className="premium-table-row"
                                        >
                                          {getRowCells(r, activeTab, idx + 1, setDetailRow)}
                                        </tr>
                                      ))}
                                      <tr className="premium-group-subtotal-row">
                                        <td colSpan={subtotalSpan} className="premium-group-subtotal-label">
                                          SUB-TOTAL ({secondaryGroupName}):
                                        </td>
                                        <td className="premium-group-subtotal-value">
                                          ₹
                                          {secondarySubtotal.toLocaleString('en-IN', {
                                            minimumFractionDigits: 2,
                                          })}
                                        </td>
                                        <td colSpan={2} />
                                      </tr>
                                    </Fragment>
                                  )
                                }
                              )}

                              <tr className="premium-group-total-row">
                                <td colSpan={subtotalSpan} className="premium-group-total-label">
                                  TOTAL FOR {primaryGroupName}:
                                </td>
                                <td className="premium-group-total-value">
                                  ₹
                                  {primarySubtotal.toLocaleString('en-IN', {
                                    minimumFractionDigits: 2,
                                  })}
                                </td>
                                <td colSpan={2} />
                              </tr>
                            </Fragment>
                          )
                        }
                      )
                    }

                    return Object.entries(groupedData).map(([groupName, items]) => {
                      const list = items as ReportRow[]
                      if (list.length === 0 && groupBy !== 'payment' && groupBy !== 'sex') {
                        return null
                      }
                      const groupSubtotal =
                        groupBy === 'charge'
                          ? groupChargeSubtotal(list, groupName)
                          : list.reduce((s, x) => s + Number(x.RecAmt || x.paidamt || 0), 0)

                      return (
                        <Fragment key={groupName}>
                          <tr className="premium-group-header-row">
                            <td colSpan={totalCols} className="premium-group-header-cell">
                              📁 {groupName} ({list.length} records)
                            </td>
                          </tr>
                          {list.length === 0 ? (
                            <tr>
                              <td colSpan={totalCols} className="cell-muted">
                                No records in this group
                              </td>
                            </tr>
                          ) : (
                            list.map((r, idx) => (
                              <tr key={`${r.RegistrationId}-${idx}`} className="premium-table-row">
                                {getRowCells(r, activeTab, idx + 1, setDetailRow)}
                              </tr>
                            ))
                          )}
                          <tr className="premium-group-subtotal-row">
                            <td colSpan={subtotalSpan} className="premium-group-subtotal-label">
                              SUBTOTAL FOR {groupName}:
                            </td>
                            <td className="premium-group-subtotal-value">
                              ₹
                              {groupSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td colSpan={2} />
                          </tr>
                        </Fragment>
                      )
                    })
                  })()
                ) : (
                  paginatedData.map((r, idx) => (
                    <tr key={idx} className="premium-table-row">
                      {getRowCells(r, activeTab, (page - 1) * pageSize + idx + 1, setDetailRow)}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* PAGINATION PANEL */}
        {totalPages > 1 && !groupBy && (
          <div
            className="flex justify-center border-t p-3"
            style={{ borderColor: 'rgba(255,255,255,0.06)', background: 'rgba(15,23,42,0.1)' }}
          >
            <div className="premium-pg-container">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="premium-btn-secondary"
              >
                <ChevronLeft size={13} aria-hidden /> Prev
              </button>

              <span className="pg-label">
                Page <strong>{page}</strong> of <strong>{totalPages}</strong>
              </span>

              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="premium-btn-secondary"
              >
                Next <ChevronRight size={13} aria-hidden />
              </button>
            </div>
          </div>
        )}
      </div>

      {detailRow && (
        <ReportRecordModal
          row={detailRow}
          tab={activeTab}
          onClose={() => setDetailRow(null)}
        />
      )}
    </div>
  )
}

function ItemBreakdown({ items }: { items?: ChargeItem[] }) {
  if (!items || items.length === 0) {
    return <span className="cell-muted text-xs">No items breakdown</span>
  }
  return (
    <div className="flex flex-col gap-[3px]">
      {items.map((item, i) => {
        const qty = Number(item.Qty) || 1
        const amt = Number(item.Amount || 0)
        const rate = qty > 0 && amt > 0 ? amt / qty : Number(item.Rate) || 0
        return (
          <div key={i} className="item-breakdown-row">
            <span className="font-medium">{item.ChargeName || item.OtherCharge || 'Charge'}</span>
            <span className="cell-info font-semibold" style={{ marginLeft: '10px' }}>
              {qty > 1 ? `${qty} × ₹${rate.toLocaleString('en-IN')} = ` : ''}₹
              {amt.toLocaleString('en-IN')}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function OtherChargesTable({
  data,
  loading,
  page,
  pageSize,
  onOpenRecord,
}: {
  data: ReportRow[]
  loading: boolean
  page: number
  pageSize: number
  onOpenRecord?: (row: ReportRow) => void
}) {
  if (loading) {
    return (
      <div className="loading-state">
        <Loader2 size={18} className="mx-auto mb-2 animate-spin" aria-hidden />
        Loading Charges Breakdown...
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="empty-state">
        <FolderOpen size={32} className="mx-auto mb-2" aria-hidden />
        No other charges invoices found for this date.
      </div>
    )
  }

  const n = (v: unknown) =>
    v != null
      ? Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '0.00'

  return (
    <table className="premium-dashboard-table">
      <thead>
        <tr>
          {[
            '#', 'Bill No', 'Reg ID', 'Patient', 'Phone', 'Age/Sex', 'Date', 'Payment Mode',
            'Charges Category (Breakdown)', 'Amount', 'Disc', 'G.Total', 'Paid', 'Due',
          ].map((h, i) => (
            <th key={i}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((r, idx) => (
          <tr key={idx} className="premium-table-row">
            <td className="cell-muted">{(page - 1) * pageSize + idx + 1}</td>
            <td>
              <span className="badge-reg">{r.OutBillNo || '-'}</span>
            </td>
            <td>
              {onOpenRecord ? (
                <button
                  type="button"
                  className="badge-reg badge-reg-btn"
                  onClick={() => onOpenRecord(r)}
                  title="View record details"
                >
                  {r.RegistrationId || '-'}
                </button>
              ) : (
                <span className="badge-reg">{r.RegistrationId || '-'}</span>
              )}
            </td>
            <td className="cell-strong">{r.PatientName || '-'}</td>
            <td>{r.PhoneNo || '-'}</td>
            <td>
              {r.Age || '-'}/{r.Sex || '-'}
            </td>
            <td>{fmtDate(r.OutBillDate)}</td>
            <td>
              <span className="badge-reg badge-reg-soft">{paymentLabel(r.PaymentType, r, 'otherCharges')}</span>
            </td>
            <td style={{ minWidth: '220px', textAlign: 'left' }}>
              <ItemBreakdown items={r.items} />
            </td>
            <td className="cell-success font-semibold">₹{n(r.Amount)}</td>
            <td className="cell-danger">₹{n(r.DiscAmt)}</td>
            <td>
              <span className="badge-amount">₹{n(r.GTotal)}</span>
            </td>
            <td className="cell-info font-semibold">₹{n(r.paidamt)}</td>
            <td>
              <span className={Number(r.dueamt) > 0 ? 'badge-due' : 'badge-amount'}>
                ₹{n(r.dueamt)}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function getRowCells(
  r: ReportRow,
  tab: TabId,
  idx: number,
  onOpen?: (row: ReportRow) => void
) {
  const td = (v: ReactNode) => <td style={{ whiteSpace: 'nowrap' }}>{v ?? '-'}</td>
  const n = (v: unknown) =>
    v != null
      ? Number(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
      : '0'

  /** Reg ID chip; becomes a button that opens the record popup when wired. */
  const regChip = (value: ReactNode, cls = 'badge-reg') =>
    onOpen ? (
      <button
        type="button"
        className={`${cls} badge-reg-btn`}
        onClick={() => onOpen(r)}
        title="View record details"
      >
        {value}
      </button>
    ) : (
      <span className={cls}>{value}</span>
    )

  if (tab === 'visit') {
    return (
      <>
        <td className="cell-muted">{idx}</td>
        <td>{regChip(r.RegistrationId)}</td>
        <td className="cell-strong">{r.PatientName}</td>
        {td(r.PhoneNo)}
        <td className="cell-strong">{r.DoctorName}</td>
        {td(r.VisitTypeName)}
        {td(fmtDate(r.PVisitDate))}
        <td>
          <span className="badge-reg badge-reg-soft">{paymentLabel(r.PaymentType, r, tab)}</span>
        </td>
        {td(n(r.Rate))}
        {td(n(r.RegCh))}
        {td(n(r.ServiceCh))}
        <td className="cell-danger">₹{n(r.Discount)}</td>
        <td>
          <span className="badge-amount badge-amount-gold">₹{n(r.TotAmount)}</span>
        </td>
        <td className="cell-success">₹{n(r.RecAmt)}</td>
        <td>
          <span className={Number(r.DueAmt) > 0 ? 'badge-due' : 'badge-amount'}>
            ₹{n(r.DueAmt)}
          </span>
        </td>
        {td(r.UserName)}
      </>
    )
  }

  if (tab === 'otherCharges') {
    const n2 = (v: unknown) =>
      v != null
        ? Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '0.00'
    return (
      <>
        <td className="cell-muted">{idx}</td>
        <td>
          <span className="badge-reg">{r.OutBillNo || '-'}</span>
        </td>
        <td>
          {regChip(r.RegistrationId || '-')}
        </td>
        <td className="cell-strong">{r.PatientName || '-'}</td>
        {td(r.PhoneNo)}
        {td(`${r.Age || '-'}/${r.Sex || '-'}`)}
        {td(fmtDate(r.OutBillDate))}
        <td>
          <span className="badge-reg badge-reg-soft">{paymentLabel(r.PaymentType, r, tab)}</span>
        </td>
        <td style={{ minWidth: '220px', textAlign: 'left' }}>
          <ItemBreakdown items={r.items} />
        </td>
        <td className="cell-success font-semibold">₹{n2(r.Amount)}</td>
        <td className="cell-danger">₹{n2(r.DiscAmt)}</td>
        <td>
          <span className="badge-amount">₹{n2(r.GTotal)}</span>
        </td>
        <td className="cell-info font-semibold">₹{n2(r.paidamt)}</td>
        <td>
          <span className={Number(r.dueamt) > 0 ? 'badge-due' : 'badge-amount'}>
            ₹{n2(r.dueamt)}
          </span>
        </td>
      </>
    )
  }

  if (tab === 'cardReport') {
    const n0 = (v: unknown) =>
      Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
    const dateTime = r.date
      ? new Date(r.date).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      : '-'
    const isHealthCard = r.type === 'HEALTH_CARD'
    return (
      <>
        <td className="cell-muted">{idx}</td>
        <td style={{ whiteSpace: 'nowrap' }}>{dateTime}</td>
        <td>
          <span className="badge-reg">{r.bill_no || '-'}</span>
        </td>
        <td className="cell-strong">{r.patient_name || '-'}</td>
        {td(r.phone_no)}
        <td>
          <span className={`badge-amount ${isHealthCard ? 'badge-amount' : 'badge-amount-gold'}`}>
            {isHealthCard ? 'Health Card' : 'Loyalty Points'}
          </span>
        </td>
        <td>
          {regChip(r.card_number || '-', 'badge-reg badge-reg-soft')}
        </td>
        {td(r.plan_name)}
        {td(r.department)}
        {td(`₹${n0(r.original_amount)}`)}
        <td className="cell-danger">₹{n0(r.discount_amount)}</td>
        <td className="cell-success">₹{n0(r.payable_amount)}</td>
        {td(r.served_by)}
      </>
    )
  }

  return (
    <>
      <td className="cell-muted">{idx}</td>
      <td>{regChip(r.RegistrationId)}</td>
      <td className="cell-strong">{r.PatientName}</td>
      {td(r.PhoneNo)}
      {td(r.Age)}
      {td(r.Sex === 'M' ? 'Male' : r.Sex === 'F' ? 'Female' : r.Sex)}
      {td(r.Add1)}
      {td(fmtDate(r.RegDate || r.RegistrationDate))}
      <td>
        <span className="badge-amount">{r.billCount || 0}</span>
      </td>
    </>
  )
}

