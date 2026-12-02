'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Award,
  Ban,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleX,
  Gift,
  HandCoins,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  Tags,
  TriangleAlert,
  UserCog,
  Users,
  Wallet,
  X,
  ChartPie,
} from 'lucide-react'
import {
  agentContributions,
  caseAmounts,
  countCases,
  filterGroupsByDue,
  formatReportDate,
  generateAgentWiseSalePDF,
  money,
  sumCases,
  sumGroups,
  type AgentWiseCase,
  type AgentWiseGroup,
  type DueFilter,
} from '@/components/agent-wise-sale-report/agent-wise-sale-report-pdf'
import { swalAlert, swalError } from '@/lib/swal'

/**
 * Ported from legacy
 * `pages/bireswar_pages/outdoor/Other_Charges/AgentWiseSaleReport.jsx`
 * (route `/AgentWiseSaleReport`, permission `diagReport_agentWiseSale`).
 *
 * Unlike the two sibling report ports this one is a real dashboard: it shows
 * stat cards, a per-agent sales-share bar, one card per agent with the full case
 * table, and a grand total. That screen is reproduced here in the app's own
 * styling; the legacy page's Bootstrap/FontAwesome markup and its dynamically
 * injected Google Fonts (`Outfit`, `Plus Jakarta Sans`) are dropped, since the
 * dashboard shell already supplies the app's fonts and the report is read against
 * the same type scale as the rest of the app.
 *
 * Deviations from the legacy page (all deliberate):
 *
 * 1. Data source. Legacy read `GET /case-dtl-01/agent-wise-report` and
 *    `GET /agents`, both unauthenticated and neither filtered by hospital. The
 *    report now goes to this app's `/api/case-dtl-01/agent-wise-report`, which is
 *    authenticated and scoped by `hospital_id` on `case01`, `casedtl01` and
 *    `moneyreceipt01`.
 * 2. Agent grouping across date chunks. Legacy merged each 30-day chunk's groups
 *    by `agentName`; the merge here keys on `agentId`, which is what the backend
 *    already grouped by. The two agree unless two agents share a display name, in
 *    which case they stay apart instead of being fused.
 * 3. The agent dropdown lists active *and* inactive agents. This app's
 *    `/api/agents` defaults to `status=active`, legacy had no such filter, so the
 *    page asks for `status=all`.
 * 4. A `Select All` shortcut is added next to `Clear All`, because the legacy
 *    list had no way to restore every agent without opening it and clicking 649
 *    rows.
 * 5. Date range. Legacy used two raw `type="date"` inputs; the controlled
 *    dd/mm/yyyy fields with a synced native picker used by the other report ports
 *    are used instead, and the range is validated before the request.
 * 6. Print. Legacy cloned the report markup into a `window.open()` window. That
 *    window carried only the print stylesheet, so the copy rendered unstyled and
 *    leaked both halves of every `d-none`/`d-print-block` pair. The PDF is
 *    generated here instead - see `generateAgentWiseSalePDF` - and it paginates
 *    properly rather than hard-coding "Page 1 of 1".
 * 7. Cancellation state. Legacy only ever marked a test cancelled when
 *    `CancelTast === "1"`, though this database also holds `"2"`. The `2` rows
 *    stay non-cancelled, as in legacy.
 *
 * Legacy quirks that are reproduced rather than corrected, because parity is the
 * point of the port: a case's discount is `max(DescAmt, ReceiptDiscount)` so a
 * discount booked on both the bill and the receipt is counted once; a fully
 * waived case (`net === 0`) always reads as "No Due" and never as "Due"; and
 * cases with no agent on the bill are grouped together under an empty name.
 */

const STYLES = `
.awsr-root {
  width: 100%;
  font-family: var(--font-sans), system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.awsr-shell {
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  overflow: hidden;
}

.awsr-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 22px;
  background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
  color: #f8fafc;
}
.awsr-head h1 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.awsr-head p {
  margin: 4px 0 0;
  font-size: 0.76rem;
  color: #cbd5e1;
}
.awsr-head-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.awsr-head-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  flex-shrink: 0;
}

.awsr-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}

.awsr-ctl {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.awsr-ctl-label {
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #94a3b8;
}
.awsr-input-group {
  position: relative;
  display: flex;
  align-items: center;
}
.awsr-input {
  height: 34px;
  width: 118px;
  padding: 0 28px 0 10px;
  border: 1px solid #334155;
  border-radius: 8px;
  background: #0f172a;
  color: #f8fafc;
  font-size: 0.8rem;
  font-family: inherit;
}
.awsr-input::placeholder {
  color: #64748b;
}
.awsr-input:focus {
  outline: 2px solid #3b82f6;
  outline-offset: -1px;
}
.awsr-picker {
  position: absolute;
  right: 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
}
.awsr-picker:hover {
  color: #e2e8f0;
  background: rgba(148, 163, 184, 0.16);
}
.awsr-native {
  position: absolute;
  right: 0;
  width: 34px;
  height: 34px;
  opacity: 0;
  border: 0;
  padding: 0;
  cursor: pointer;
}

.awsr-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border: 1px solid transparent;
  border-radius: 8px;
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.awsr-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.awsr-btn-primary {
  background: #2563eb;
  color: #ffffff;
}
.awsr-btn-primary:hover:not(:disabled) {
  background: #1d4ed8;
}
.awsr-btn-success {
  background: #059669;
  color: #ffffff;
}
.awsr-btn-success:hover:not(:disabled) {
  background: #047857;
}
.awsr-btn-ghost {
  background: rgba(148, 163, 184, 0.14);
  border-color: #475569;
  color: #e2e8f0;
}
.awsr-btn-ghost:hover:not(:disabled) {
  background: rgba(148, 163, 184, 0.26);
}

.awsr-select {
  height: 34px;
  padding: 0 8px;
  border: 1px solid #334155;
  border-radius: 8px;
  background: #0f172a;
  color: #f8fafc;
  font-family: inherit;
  font-size: 0.78rem;
}

/* ---------- agent multi-select ---------- */
.awsr-dd {
  position: relative;
}
.awsr-dd-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 40;
  width: 280px;
  max-height: 300px;
  display: flex;
  flex-direction: column;
  padding: 10px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  box-shadow: 0 12px 28px -8px rgba(15, 23, 42, 0.25);
}
.awsr-dd-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  height: 30px;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  background: #f8fafc;
}
.awsr-dd-search input {
  flex: 1;
  border: 0;
  outline: none;
  background: transparent;
  font-family: inherit;
  font-size: 0.76rem;
  color: #0f172a;
}
.awsr-dd-actions {
  display: flex;
  justify-content: space-between;
  padding: 8px 2px 6px;
}
.awsr-dd-link {
  border: 0;
  background: none;
  padding: 0;
  font-family: inherit;
  font-size: 0.7rem;
  font-weight: 700;
  cursor: pointer;
  text-decoration: none;
}
.awsr-dd-link-danger {
  color: #dc2626;
}
.awsr-dd-link-primary {
  color: #2563eb;
}
.awsr-dd-list {
  overflow-y: auto;
  min-height: 0;
}
.awsr-dd-count {
  margin: 0 0 6px;
  padding: 0 2px;
  font-size: 0.68rem;
  font-weight: 600;
  color: #94a3b8;
}
.awsr-dd-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 4px;
  border-radius: 5px;
  font-size: 0.78rem;
  color: #334155;
  cursor: pointer;
}
.awsr-dd-row:hover {
  background: #f1f5f9;
}
.awsr-dd-row input {
  accent-color: #2563eb;
}
.awsr-dd-empty {
  padding: 10px 4px;
  font-size: 0.74rem;
  color: #94a3b8;
}

/* ---------- body ---------- */
.awsr-body {
  padding: 20px 22px 26px;
  background: #f8fafc;
}
.awsr-empty {
  padding: 56px 20px;
  text-align: center;
  color: #64748b;
  background: #ffffff;
  border: 1px dashed #cbd5e1;
  border-radius: 12px;
  font-size: 0.85rem;
}
.awsr-loading {
  padding: 60px 20px;
  text-align: center;
  color: #475569;
}
.awsr-loading span {
  display: block;
  margin-top: 12px;
  font-size: 0.82rem;
  font-weight: 600;
}

.awsr-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}
@media (max-width: 1100px) {
  .awsr-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 620px) {
  .awsr-stats {
    grid-template-columns: minmax(0, 1fr);
  }
}
.awsr-stat {
  position: relative;
  padding: 16px 18px 14px 20px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
}
.awsr-stat::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 4px;
  height: 100%;
  background: var(--awsr-accent, #2563eb);
}
.awsr-stat-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}
.awsr-stat-label {
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #64748b;
}
.awsr-stat-val {
  margin-top: 4px;
  font-size: 1.3rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--awsr-accent, #1e293b);
}
.awsr-stat-ico {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 9px;
  background: var(--awsr-tint, rgba(37, 99, 235, 0.08));
  color: var(--awsr-accent, #2563eb);
  flex-shrink: 0;
}
.awsr-stat-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  font-size: 0.71rem;
  font-weight: 600;
  color: var(--awsr-sub, #64748b);
}

/* ---------- share bar ---------- */
.awsr-share {
  margin-bottom: 18px;
  padding: 14px 16px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}
.awsr-share h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  font-size: 0.85rem;
  font-weight: 700;
  color: #1e293b;
}
.awsr-share h2 svg {
  color: #2563eb;
}
.awsr-share-bar {
  display: flex;
  height: 22px;
  border-radius: 6px;
  overflow: hidden;
  background: #f1f5f9;
}
.awsr-seg {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 0.66rem;
  font-weight: 800;
  overflow: hidden;
  white-space: nowrap;
}
.awsr-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin-top: 10px;
}
.awsr-legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  color: #475569;
}
.awsr-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  flex-shrink: 0;
}

/* ---------- agent card ---------- */
.awsr-card {
  margin-bottom: 16px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
}
.awsr-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}
.awsr-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  font-weight: 700;
  color: #1e293b;
}
.awsr-pill svg {
  color: #2563eb;
}
.awsr-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.awsr-tag {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
}
.awsr-tag-cases {
  background: #f1f5f9;
  color: #475569;
}
.awsr-tag-net {
  background: #dbeafe;
  color: #1d4ed8;
}

/* ---- collapsible agent cards ---- */
.awsr-card-toggle {
  width: 100%;
  cursor: pointer;
  font: inherit;
  text-align: left;
  border: 0;
  background: transparent;
}
.awsr-card-toggle:hover {
  background: #f8fafc;
}
.awsr-card-open {
  border-color: #c7d2fe;
  box-shadow: 0 12px 28px -18px rgba(67, 56, 202, 0.5);
}
.awsr-tag-receipt {
  background: #dcfce7;
  color: #15803d;
}
.awsr-tag-open {
  background: #eef2ff;
  color: #4338ca;
  border: 1px solid #c7d2fe;
}

.awsr-tablebar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 4px 0 10px;
}
.awsr-tablebar-text {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 800;
  color: #475569;
}
.awsr-tablebar-btn {
  cursor: pointer;
  padding: 5px 12px;
  font: inherit;
  font-size: 11px;
  font-weight: 800;
  color: #4338ca;
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  border-radius: 999px;
  transition: background 0.15s;
}
.awsr-tablebar-btn:hover {
  background: #e0e7ff;
}

/* ---- top 10 agent cards ---- */
.awsr-top {
  margin: 14px 0;
  padding: 14px;
  background: linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4338ca 100%);
  border-radius: 16px;
  box-shadow: 0 16px 34px -20px rgba(30, 27, 75, 0.75);
}
.awsr-top-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 10px;
}
.awsr-top-head h2 {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 13px;
  font-weight: 900;
  color: #ffffff;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.awsr-top-sub {
  font-size: 10.5px;
  font-weight: 700;
  color: #c7d2fe;
}
.awsr-top-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 8px;
}
.awsr-top-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  text-align: left;
  cursor: pointer;
  font: inherit;
  background: #ffffff;
  border: 1px solid rgba(199, 210, 254, 0.5);
  border-radius: 13px;
  box-shadow: 0 10px 22px -16px rgba(2, 6, 23, 0.55);
  transition: transform 0.15s, box-shadow 0.15s;
}
.awsr-top-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 16px 28px -16px rgba(2, 6, 23, 0.6);
}
.awsr-rank {
  position: absolute;
  top: 8px;
  right: 9px;
  font-size: 10px;
  font-weight: 900;
  color: #94a3b8;
}
.awsr-rank-1 { color: #b45309; }
.awsr-rank-2 { color: #475569; }
.awsr-rank-3 { color: #9a3412; }
.awsr-top-name {
  padding-right: 26px;
  font-size: 11.5px;
  font-weight: 900;
  color: #1e1b4b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.awsr-top-rev {
  font-size: 17px;
  font-weight: 900;
  color: #4338ca;
  font-variant-numeric: tabular-nums;
}
.awsr-top-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 9.5px;
  font-weight: 800;
  color: #64748b;
}
.awsr-top-net {
  font-size: 9.5px;
  font-weight: 800;
  color: #047857;
}

/* ---- agent popup ---- */
.awsr-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: rgba(2, 6, 23, 0.62);
  backdrop-filter: blur(4px);
}
.awsr-modal {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1100px;
  max-height: 90vh;
  overflow: hidden;
  background: #ffffff;
  border-radius: 18px;
  box-shadow: 0 30px 70px -20px rgba(2, 6, 23, 0.65);
}
.awsr-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  color: #ffffff;
  background: linear-gradient(135deg, #1e1b4b 0%, #4338ca 55%, #6d28d9 100%);
}
.awsr-modal-title {
  margin: 0;
  font-size: 14px;
  font-weight: 900;
}
.awsr-modal-sub {
  margin: 2px 0 0;
  font-size: 11px;
  font-weight: 600;
  color: #ddd6fe;
}
.awsr-modal-x {
  flex: 0 0 auto;
  cursor: pointer;
  padding: 6px;
  color: #ffffff;
  background: rgba(255, 255, 255, 0.16);
  border: 0;
  border-radius: 10px;
}
.awsr-modal-x:hover { background: rgba(255, 255, 255, 0.3); }
.awsr-modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 12px 16px;
}
.awsr-modal-foot {
  display: flex;
  justify-content: flex-end;
  padding: 10px 16px;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
}
.awsr-modal-group { margin-bottom: 16px; }
.awsr-group-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0 0 6px;
  padding: 6px 10px;
  font-size: 11px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-radius: 10px;
  border-left: 4px solid #94a3b8;
  background: #f1f5f9;
  color: #334155;
}
.awsr-group-title span { font-weight: 800; font-size: 10px; color: #64748b; }
.awsr-group-amt { margin-left: auto; color: #1e1b4b !important; font-size: 12px !important; }
.awsr-group-ipd { border-left-color: #7c3aed; background: #f5f3ff; }
.awsr-group-opd { border-left-color: #0284c7; background: #f0f9ff; }
.awsr-group-other { border-left-color: #d97706; background: #fffbeb; }
.awsr-group-diag { border-left-color: #059669; background: #ecfdf5; }
.awsr-modal-scroll { overflow-x: auto; }
.awsr-modal-mono { font-family: Consolas, monospace; font-weight: 700; }

.awsr-scroll {
  overflow-x: auto;
}
.awsr-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  min-width: 1080px;
  font-size: 0.76rem;
}
.awsr-table thead th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 9px 10px;
  background: #eef2ff;
  border-bottom: 2px solid #c7d2fe;
  font-size: 0.67rem;
  font-weight: 900;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #3730a3;
  text-align: left;
  white-space: nowrap;
}
.awsr-table th.num,
.awsr-table td.num {
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.awsr-table td {
  padding: 9px 10px;
  border-bottom: 1px solid #eef2f7;
  color: #334155;
  vertical-align: top;
}
.awsr-table tbody tr:nth-child(even) {
  background: #fbfcff;
}
.awsr-table tbody tr:hover {
  background: #f5f7ff;
}
.awsr-table tbody tr:hover td {
  border-bottom-color: #dbe4ff;
}
.awsr-case {
  display: inline-block;
  padding: 2px 9px;
  border: 1px solid #bfdbfe;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 0.72rem;
  font-weight: 700;
  cursor: pointer;
}
.awsr-case:hover {
  background: #dbeafe;
}
.awsr-muted {
  color: #64748b;
}
.awsr-patient {
  font-weight: 700;
  color: #0f172a;
}
.awsr-doctor {
  margin-top: 1px;
  font-size: 0.7rem;
  font-weight: 500;
  color: #64748b;
}
.awsr-tests {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px dashed #e2e8f0;
  font-size: 0.69rem;
  color: #64748b;
}
.awsr-test {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 1px 0;
}
.awsr-test-cancelled {
  color: #dc2626;
  font-weight: 700;
}
.awsr-cancel-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 0 6px;
  border: 1px solid #fecaca;
  border-radius: 999px;
  background: #fef2f2;
  color: #dc2626;
  font-size: 0.66rem;
  font-weight: 700;
}
.awsr-rate {
  font-size: 0.68rem;
  color: #94a3b8;
}
.awsr-c-cancel {
  color: #dc2626;
}
.awsr-c-disc {
  color: #b45309;
}
.awsr-c-net {
  color: #1d4ed8;
  font-weight: 700;
}
.awsr-c-receipt {
  color: #059669;
}
.awsr-c-balance {
  color: #dc2626;
  font-weight: 700;
}

.awsr-sub {
  background: #f8fafc;
  font-weight: 800;
  color: #1d4ed8;
}
.awsr-table tr.awsr-sub td {
  border-top: 1px dashed #94a3b8;
  border-bottom: 1px dashed #94a3b8;
}

.awsr-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  font-size: 0.74rem;
  color: #64748b;
}
.awsr-given {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border: 1px solid #fde68a;
  border-radius: 8px;
  background: #fffbeb;
  color: #b45309;
  font-weight: 800;
}
.awsr-given svg {
  color: #d97706;
}
.awsr-grand-given {
  border-color: #a7f3d0;
  background: #f0fdf4;
  color: #15803d;
}
.awsr-grand-given svg {
  color: #059669;
}

.awsr-grand {
  margin-top: 4px;
}
.awsr-table tr.awsr-grand-total td {
  padding: 12px 10px;
  border: 2px solid #b91c1c;
  background: #fef2f2;
  font-weight: 800;
  color: #b91c1c;
}
.awsr-grand-wrap {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

/* ================= premium theme overrides (same markup, new look) ================= */
.awsr-root {
  font-family: Tahoma, Arial, sans-serif;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 12px;
}
.awsr-shell {
  border: 0;
  background: transparent;
  box-shadow: none;
  overflow: visible;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.awsr-head {
  position: relative;
  border-radius: 16px;
  padding: 20px 22px;
  align-items: center;
  background:
    radial-gradient(420px 200px at 12% -20%, rgba(129, 140, 248, 0.35), transparent 60%),
    radial-gradient(480px 220px at 95% 120%, rgba(34, 211, 238, 0.2), transparent 60%),
    linear-gradient(135deg, #172554 0%, #312e81 55%, #4338ca 100%);
  box-shadow: 0 14px 30px -14px rgba(49, 46, 129, 0.6);
}
.awsr-head h1 {
  font-size: 1.15rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.awsr-head p {
  color: #c7d2fe;
  font-weight: 600;
}
.awsr-head-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.15);
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.awsr-ctl-label {
  color: #c7d2fe;
}
.awsr-input,
.awsr-select {
  height: 38px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.28);
  color: #ffffff;
}
.awsr-input::placeholder {
  color: #c7d2fe;
}
.awsr-input:focus {
  outline: 2px solid #ffffff;
  outline-offset: -1px;
}
.awsr-picker {
  color: #ddd6fe;
}
.awsr-picker:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.2);
}
.awsr-select option {
  color: #0f172a;
}
.awsr-btn {
  height: 38px;
  border-radius: 10px;
  font-weight: 800;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.25);
}
.awsr-btn-primary {
  background: #ffffff;
  color: #3730a3;
}
.awsr-btn-primary:hover:not(:disabled) {
  background: #eef2ff;
}
.awsr-btn-success {
  background: linear-gradient(135deg, #10b981, #059669);
}
.awsr-btn-success:hover:not(:disabled) {
  background: linear-gradient(135deg, #059669, #047857);
}
.awsr-btn-ghost {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.3);
  color: #ffffff;
  box-shadow: none;
}
.awsr-btn-ghost:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.22);
}
.awsr-dd-panel {
  border-radius: 12px;
  box-shadow: 0 18px 40px -12px rgba(23, 37, 84, 0.35);
}
.awsr-dd-actions {
  gap: 10px;
}
.awsr-dd-link-primary {
  color: #4f46e5;
}
.awsr-dd-row input {
  accent-color: #4f46e5;
}
.awsr-dd-row:hover {
  background: #eef2ff;
}
.awsr-body {
  background: transparent;
  padding: 0;
}
.awsr-empty {
  background: #ffffff;
  border-radius: 14px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
}
.awsr-stat {
  border-radius: 14px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}
.awsr-share {
  border-radius: 14px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
}
.awsr-share h2 svg {
  color: #4f46e5;
}
.awsr-card {
  border-radius: 14px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}
.awsr-card-head {
  background: linear-gradient(90deg, #eef2ff 0%, #e0e7ff 100%);
}
.awsr-pill {
  font-weight: 900;
}
.awsr-pill svg {
  color: #4f46e5;
}
.awsr-table th {
  background: #312e81;
  color: #ffffff;
  border-bottom: none;
}
.awsr-table tbody tr:hover {
  background: #eef2ff;
}
.awsr-sub {
  background: #eef2ff;
  color: #3730a3;
}
.awsr-table tr.awsr-sub td {
  border-top: 2px solid #6366f1;
  border-bottom: 2px solid #6366f1;
}
.awsr-table tr.awsr-grand-total td {
  border: 0;
  background: linear-gradient(135deg, #312e81 0%, #4f46e5 100%);
  color: #ffffff;
}
.awsr-card-foot {
  background: #f8fafc;
}
`


/** Legacy's six accent gradients, reduced to a flat fill for the share bar. */
const SEGMENT_COLORS = [
  '#1d4ed8',
  '#047857',
  '#b45309',
  '#5b21b6',
  '#9d174d',
  '#0891b2',
  '#0f766e',
  '#a16207',
]

type AgentOption = { AgentId: number; Agent: string | null }

type ApiGroup = {
  agentId?: number | null
  agentName?: string | null
  cases?: AgentWiseCase[]
}

function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

function isCompleteDate(displayValue: string): boolean {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(displayValue)
}

/** dd/mm/yyyy -> yyyy-mm-dd for the API. */
function toApiDate(displayValue: string): string {
  const [day, month, year] = displayValue.split('/')
  if (!day || !month || !year) return ''
  return `${year}-${month}-${day}`
}

function openNativePicker(input: HTMLInputElement | null) {
  if (!input) return
  const el = input as HTMLInputElement & { showPicker?: () => void }
  try {
    if (el.showPicker) el.showPicker()
    else input.focus()
  } catch {
    input.focus()
  }
}

/**
 * Legacy walked the range in 30-day windows because the backend refused anything
 * over 31 days, and merged the chunks afterwards. `agentId` is the merge key - the
 * same key the legacy handler grouped on.
 */
function buildChunks(fromDate: string, toDate: string): Array<{ from: string; to: string }> {
  const chunks: Array<{ from: string; to: string }> = []
  const end = new Date(`${toDate}T00:00:00`)
  const cursor = new Date(`${fromDate}T00:00:00`)
  while (cursor.getTime() <= end.getTime()) {
    const chunkEnd = new Date(cursor.getTime())
    chunkEnd.setDate(chunkEnd.getDate() + 30)
    const capped = chunkEnd.getTime() > end.getTime() ? end : chunkEnd
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`
    chunks.push({ from: iso(cursor), to: iso(capped) })
    cursor.setTime(capped.getTime())
    cursor.setDate(cursor.getDate() + 1)
  }
  return chunks
}

export default function AgentWiseSaleReportPage() {
  const router = useRouter()
  const today = useMemo(() => new Date(), [])
  const defaultDisplay = useMemo(
    () =>
      `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(
        2,
        '0'
      )}/${today.getFullYear()}`,
    [today]
  )

  const [fromDisplay, setFromDisplay] = useState(defaultDisplay)
  const [toDisplay, setToDisplay] = useState(defaultDisplay)
  const [loading, setLoading] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [groups, setGroups] = useState<AgentWiseGroup[]>([])
  const [hasRun, setHasRun] = useState(false)
  const [allAgents, setAllAgents] = useState<AgentOption[]>([])
  const [agentsTotal, setAgentsTotal] = useState(0)
  const [selectedAgentIds, setSelectedAgentIds] = useState<number[]>([])
  const [agentSearch, setAgentSearch] = useState('')
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [dueFilter, setDueFilter] = useState<DueFilter>('all')
  /** Agent tables are collapsed by default; this remembers the opened ones. */
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  /** Top-10 agent card whose IPD / OPD / Diagnostics breakdown is open. */
  const [agentPopup, setAgentPopup] = useState<AgentWiseGroup | null>(null)
  const dropdownRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false
    // `status=all`, not this route's `status=active` default: only 7 of the 649
    // agent rows are flagged active, yet 644 distinct agents appear on cases in
    // this database, so an active-only list would silently hide every retired
    // agent from a historical date range. Legacy listed them all too.
    fetch('/api/agents?page=1&limit=1000&status=all')
      .then((res) => res.json())
      .then((json: { data?: AgentOption[]; pagination?: { total?: number } }) => {
        if (cancelled) return
        const rows = json.data ?? []
        setAllAgents(rows)
        setAgentsTotal(json.pagination?.total ?? rows.length)
      })
      .catch((err) => console.error(err))
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  const toggleAgent = useCallback((id: number) => {
    setSelectedAgentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }, [])

  const filteredAgents = useMemo(
    () =>
      allAgents.filter((a) =>
        (a.Agent ?? '').toLowerCase().includes(agentSearch.trim().toLowerCase())
      ),
    [allAgents, agentSearch]
  )

  const fetchReport = useCallback(async () => {
    if (!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay)) {
      swalAlert('Please select both From and To dates')
      return
    }
    const fromDate = toApiDate(fromDisplay)
    const toDate = toApiDate(toDisplay)
    if (fromDate > toDate) {
      swalError('Date From cannot be after Date To')
      return
    }

    setLoading(true)
    setDueFilter('all')
    try {
      const merged = new Map<number, { agentId: number; agentName: string; cases: AgentWiseCase[] }>()
      for (const chunk of buildChunks(fromDate, toDate)) {
        const params = new URLSearchParams({ fromDate: chunk.from, toDate: chunk.to })
        if (selectedAgentIds.length > 0) params.set('agentIds', selectedAgentIds.join(','))
        const res = await fetch(`/api/case-dtl-01/agent-wise-report?${params.toString()}`)
        const json = (await res.json()) as { success?: boolean; data?: ApiGroup[]; message?: string }
        if (!res.ok || !json.success) throw new Error(json.message || 'Request failed')
        for (const g of json.data ?? []) {
          const key = g.agentId ?? 0
          const existing = merged.get(key)
          if (existing) existing.cases.push(...(g.cases ?? []))
          else merged.set(key, { agentId: key, agentName: g.agentName ?? '', cases: [...(g.cases ?? [])] })
        }
      }
      setGroups([...merged.values()])
      setHasRun(true)
      setOpenGroups({})
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [fromDisplay, toDisplay, selectedAgentIds])

  const filteredGroups = useMemo(() => filterGroupsByDue(groups, dueFilter), [groups, dueFilter])
  const groupKeys = useMemo(
    () => filteredGroups.map((g, i) => `${g.agentName || 'unknown'}-${i}`),
    [filteredGroups]
  )
  const anyOpen = groupKeys.some((k) => openGroups[k])

  /**
   * A case is indoor (`IP...`), outdoor (`OP...`) or neither. Only the first two
   * exist in this database (verified: 141 OP / 109 IP in a week), so the third
   * bucket holds anything unclassified and the "Diagnostics" view below is the
   * test-line breakdown, which is what actually carries diagnostic revenue.
   */
  const caseKind = useCallback((c: AgentWiseCase): 'ipd' | 'opd' | 'other' => {
    const key = String(c.CaseNo ?? c.CaseId ?? '').trim().toUpperCase()
    if (key.startsWith('IP')) return 'ipd'
    if (key.startsWith('OP')) return 'opd'
    return 'other'
  }, [])

  /** Top 10 agents by money actually received in the window. */
  const topAgents = useMemo(() => {
    const ranked = filteredGroups
      .map((group) => {
        const sub = sumCases(group.cases)
        const ipd = (group.cases ?? []).filter((c) => caseKind(c) === 'ipd')
        const opd = (group.cases ?? []).filter((c) => caseKind(c) === 'opd')
        return {
          group,
          sub,
          ipdCount: ipd.length,
          opdCount: opd.length,
          cases: group.cases?.length ?? 0,
        }
      })
      .sort((a, b) => b.sub.receipt - a.sub.receipt || b.sub.net - a.sub.net)
    return ranked.slice(0, 10)
  }, [filteredGroups, caseKind])

  /** IPD / OPD / diagnostics breakdown for the open agent card. */
  const agentPopupData = useMemo(() => {
    if (!agentPopup) return null
    const ipd: AgentWiseCase[] = []
    const opd: AgentWiseCase[] = []
    const other: AgentWiseCase[] = []
    const tests = new Map<string, { qty: number; amount: number; cancelled: number }>()
    for (const c of agentPopup.cases ?? []) {
      const kind = caseKind(c)
      if (kind === 'ipd') ipd.push(c)
      else if (kind === 'opd') opd.push(c)
      else other.push(c)
      for (const t of c.tests ?? []) {
        const name = t.TestName || t.TestId || 'Unknown test'
        const entry = tests.get(name) ?? { qty: 0, amount: 0, cancelled: 0 }
        entry.qty += 1
        if (String(t.CancelTast ?? '') === '1') entry.cancelled += 1
        else entry.amount += Number(t.Rate) || 0
        tests.set(name, entry)
      }
    }
    const diagRows = [...tests.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.amount - a.amount)
    return {
      ipd,
      opd,
      other,
      diagRows,
      ipdSub: sumCases(ipd),
      opdSub: sumCases(opd),
      otherSub: sumCases(other),
      diagQty: diagRows.reduce((n, r) => n + r.qty, 0),
      diagAmount: diagRows.reduce((n, r) => n + r.amount, 0),
    }
  }, [agentPopup, caseKind])

  useEffect(() => {
    if (!agentPopup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAgentPopup(null)
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [agentPopup])
  const totals = useMemo(() => sumGroups(filteredGroups), [filteredGroups])
  const caseCount = useMemo(() => countCases(filteredGroups), [filteredGroups])
  const contributions = useMemo(() => agentContributions(filteredGroups), [filteredGroups])
  const totalAgentNet = useMemo(
    () => contributions.reduce((acc, c) => acc + c.amount, 0),
    [contributions]
  )
  const cancelPct = totals.bill > 0 ? ((totals.cancel / totals.bill) * 100).toFixed(1) : '0.0'
  const discPct = totals.bill > 0 ? ((totals.disc / totals.bill) * 100).toFixed(1) : '0.0'

  const handlePrint = useCallback(async () => {
    setPrinting(true)
    try {
      const doc = await generateAgentWiseSalePDF(filteredGroups, fromDisplay, toDisplay)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error generating PDF:', error)
      swalError('Error generating PDF')
    } finally {
      setPrinting(false)
    }
  }, [filteredGroups, fromDisplay, toDisplay])

  const agentLabel =
    selectedAgentIds.length === 0
      ? 'All Agents'
      : `${selectedAgentIds.length} Agent${selectedAgentIds.length === 1 ? '' : 's'}`

  return (
    <div className="awsr-root">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      <div className="awsr-shell">
        <div className="awsr-head">
          <div className="awsr-head-title">
            <span className="awsr-head-icon" aria-hidden>
              <UserCog size={20} />
            </span>
            <div>
              <h1>Agent Wise Sale Report</h1>
              <p>Comprehensive performance overview of doctor and agent collections.</p>
            </div>
          </div>

          <div className="awsr-controls">
            {/* multi-agent dropdown */}
            <div className="awsr-ctl" ref={dropdownRef}>
              <span className="awsr-ctl-label">Agents</span>
              <div className="awsr-dd">
                <button
                  type="button"
                  className="awsr-btn awsr-btn-ghost"
                  onClick={() => setDropdownOpen((o) => !o)}
                  aria-expanded={dropdownOpen}
                >
                  <Users size={14} aria-hidden />
                  {agentLabel}
                  <ChevronDown size={14} aria-hidden />
                </button>
                {dropdownOpen && (
                  <div className="awsr-dd-panel">
                    <div className="awsr-dd-search">
                      <Search size={13} aria-hidden />
                      <input
                        type="text"
                        placeholder="Search agent..."
                        value={agentSearch}
                        onChange={(e) => setAgentSearch(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div className="awsr-dd-actions">
                      <button
                        type="button"
                        className="awsr-dd-link awsr-dd-link-danger"
                        onClick={() => setSelectedAgentIds([])}
                      >
                        Clear All
                      </button>
                      <button
                        type="button"
                        className="awsr-dd-link awsr-dd-link-primary"
                        onClick={() => setSelectedAgentIds(filteredAgents.map((a) => a.AgentId))}
                      >
                        Select Shown
                      </button>
                      <button
                        type="button"
                        className="awsr-dd-link awsr-dd-link-primary"
                        onClick={() => setSelectedAgentIds(allAgents.map((a) => a.AgentId))}
                      >
                        Select All ({allAgents.length})
                      </button>
                    </div>
                    <p className="awsr-dd-count">
                      Showing {filteredAgents.length} of {allAgents.length}
                      {agentsTotal > allAgents.length ? ` of ${agentsTotal} on file` : ''}
                      {selectedAgentIds.length > 0 ? ` · ${selectedAgentIds.length} selected` : ''}
                    </p>
                    <div className="awsr-dd-list">
                      {filteredAgents.length === 0 ? (
                        <p className="awsr-dd-empty">No agent matches “{agentSearch}”.</p>
                      ) : (
                        filteredAgents.map((a) => (
                          <label key={a.AgentId} className="awsr-dd-row">
                            <input
                              type="checkbox"
                              checked={selectedAgentIds.includes(a.AgentId)}
                              onChange={() => toggleAgent(a.AgentId)}
                            />
                            {a.Agent}
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="awsr-ctl">
              <label className="awsr-ctl-label" htmlFor="awsr-from">
                From
              </label>
              <div className="awsr-input-group">
                <input
                  id="awsr-from"
                  type="text"
                  className="awsr-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={fromDisplay}
                  onChange={(e) => setFromDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="awsr-picker"
                  title="Pick from date"
                  aria-label="Pick from date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>(
                        'input[type="date"]'
                      ) ?? null
                    )
                  }
                >
                  <CalendarDays size={15} aria-hidden />
                </button>
                <input
                  type="date"
                  className="awsr-native"
                  tabIndex={-1}
                  aria-hidden
                  value={fromDisplay && isCompleteDate(fromDisplay) ? toApiDate(fromDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-')
                      setFromDisplay(`${day}/${month}/${year}`)
                    }
                  }}
                />
              </div>
            </div>

            <div className="awsr-ctl">
              <label className="awsr-ctl-label" htmlFor="awsr-to">
                To
              </label>
              <div className="awsr-input-group">
                <input
                  id="awsr-to"
                  type="text"
                  className="awsr-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={toDisplay}
                  onChange={(e) => setToDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="awsr-picker"
                  title="Pick to date"
                  aria-label="Pick to date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>(
                        'input[type="date"]'
                      ) ?? null
                    )
                  }
                >
                  <CalendarDays size={15} aria-hidden />
                </button>
                <input
                  type="date"
                  className="awsr-native"
                  tabIndex={-1}
                  aria-hidden
                  value={toDisplay && isCompleteDate(toDisplay) ? toApiDate(toDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-')
                      setToDisplay(`${day}/${month}/${year}`)
                    }
                  }}
                />
              </div>
            </div>

            <button
              type="button"
              className="awsr-btn awsr-btn-primary"
              onClick={fetchReport}
              disabled={loading}
            >
              {loading ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />}
              {loading ? 'Generating...' : 'Generate'}
            </button>

            {hasRun && groups.length > 0 && (
              <>
                <button
                  type="button"
                  className="awsr-btn awsr-btn-success"
                  onClick={handlePrint}
                  disabled={printing}
                >
                  {printing ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Printer size={14} aria-hidden />}
                  Print
                </button>

                <div className="awsr-ctl">
                  <label className="awsr-ctl-label" htmlFor="awsr-due">
                    Records
                  </label>
                  <select
                    id="awsr-due"
                    className="awsr-select"
                    value={dueFilter}
                    onChange={(e) => setDueFilter(e.target.value as DueFilter)}
                  >
                    <option value="all">All Records</option>
                    <option value="due">Due Only</option>
                    <option value="nodue">No Due</option>
                  </select>
                </div>
              </>
            )}

            <button
              type="button"
              className="awsr-btn awsr-btn-ghost"
              onClick={() => router.back()}
            >
              Back
            </button>
          </div>
        </div>

        <div className="awsr-body">
          {loading ? (
            <div className="awsr-loading">
              <Loader2 size={30} className="animate-spin mx-auto" aria-hidden />
              <span>Generating report...</span>
            </div>
          ) : !hasRun ? (
            <div className="awsr-empty">
              Select a date range and click Generate to load the report
            </div>
          ) : groups.length === 0 ? (
            <div className="awsr-empty">
              <ChartPie size={34} className="mx-auto mb-3" aria-hidden />
              No cases were found for the selected range
            </div>
          ) : (
            <>
              {/* stat cards */}
              <div className="awsr-stats">
                <div
                  className="awsr-stat"
                  style={
                    {
                      '--awsr-accent': '#2563eb',
                      '--awsr-tint': 'rgba(37,99,235,0.08)',
                    } as React.CSSProperties
                  }
                >
                  <div className="awsr-stat-top">
                    <div>
                      <div className="awsr-stat-label">Total Sales</div>
                      <div className="awsr-stat-val">&#8377;{money(totals.bill)}</div>
                    </div>
                    <span className="awsr-stat-ico" aria-hidden>
                      <Wallet size={18} />
                    </span>
                  </div>
                  <div className="awsr-stat-sub">
                    Across {caseCount} patient visits
                  </div>
                </div>

                <div
                  className="awsr-stat"
                  style={
                    {
                      '--awsr-accent': '#dc2626',
                      '--awsr-tint': 'rgba(220,38,38,0.08)',
                      '--awsr-sub': '#ef4444',
                    } as React.CSSProperties
                  }
                >
                  <div className="awsr-stat-top">
                    <div>
                      <div className="awsr-stat-label">Cancellations</div>
                      <div className="awsr-stat-val">&#8377;{money(totals.cancel)}</div>
                    </div>
                    <span className="awsr-stat-ico" aria-hidden>
                      <CircleX size={18} />
                    </span>
                  </div>
                  <div className="awsr-stat-sub">
                    <TriangleAlert size={12} aria-hidden />
                    {cancelPct}% cancellation rate
                  </div>
                </div>

                <div
                  className="awsr-stat"
                  style={
                    {
                      '--awsr-accent': '#b45309',
                      '--awsr-tint': 'rgba(217,119,6,0.08)',
                      '--awsr-sub': '#d97706',
                    } as React.CSSProperties
                  }
                >
                  <div className="awsr-stat-top">
                    <div>
                      <div className="awsr-stat-label">Agent Given</div>
                      <div className="awsr-stat-val">&#8377;{money(totals.disc)}</div>
                    </div>
                    <span className="awsr-stat-ico" aria-hidden>
                      <Gift size={18} />
                    </span>
                  </div>
                  <div className="awsr-stat-sub">
                    <Tags size={12} aria-hidden />
                    {discPct}% discount share
                  </div>
                </div>

                <div
                  className="awsr-stat"
                  style={
                    {
                      '--awsr-accent': '#059669',
                      '--awsr-tint': 'rgba(5,150,105,0.08)',
                      '--awsr-sub': '#10b981',
                    } as React.CSSProperties
                  }
                >
                  <div className="awsr-stat-top">
                    <div>
                      <div className="awsr-stat-label">Net Sales</div>
                      <div className="awsr-stat-val">&#8377;{money(totals.net)}</div>
                    </div>
                    <span className="awsr-stat-ico" aria-hidden>
                      <HandCoins size={18} />
                    </span>
                  </div>
                  <div className="awsr-stat-sub">
                    <CircleCheck size={12} aria-hidden />
                    &#8377;{money(totals.receipt)} collected paid
                  </div>
                </div>
              </div>

              {/* top 10 agents by revenue - click a card for the IPD / OPD / diagnostics split */}
              {topAgents.length > 0 && (
                <div className="awsr-top">
                  <div className="awsr-top-head">
                    <h2>
                      <Award size={15} aria-hidden />
                      Top 10 Agents by Revenue
                    </h2>
                    <span className="awsr-top-sub">
                      {fromDisplay} → {toDisplay} · click a card for IPD / OPD / diagnostics
                    </span>
                  </div>
                  <div className="awsr-top-grid">
                    {topAgents.map(({ group, sub, cases, ipdCount, opdCount }, idx) => (
                      <button
                        key={`top-${group.agentName}-${idx}`}
                        type="button"
                        className="awsr-top-card"
                        onClick={() => setAgentPopup(group)}
                        title={`Open ${group.agentName || 'agent'} records`}
                      >
                        <span className={`awsr-rank awsr-rank-${idx + 1}`}>#{idx + 1}</span>
                        <span className="awsr-top-name">{group.agentName || 'Direct / No agent'}</span>
                        <span className="awsr-top-rev">&#8377;{money(sub.receipt)}</span>
                        <span className="awsr-top-meta">
                          <span>{cases} case{cases === 1 ? '' : 's'}</span>
                          <span>IPD {ipdCount}</span>
                          <span>OPD {opdCount}</span>
                        </span>
                        <span className="awsr-top-net">Net &#8377;{money(sub.net)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* agent sales share */}
              {contributions.length > 0 && (
                <div className="awsr-share">
                  <h2>
                    <ChartPie size={15} aria-hidden />
                    Agent Sales Share
                  </h2>
                  <div className="awsr-share-bar">
                    {contributions.map((c, idx) => {
                      const pct = totalAgentNet > 0 ? (c.amount / totalAgentNet) * 100 : 0
                      return (
                        <div
                          key={`${c.name}-${idx}`}
                          className="awsr-seg"
                          style={{
                            width: `${pct}%`,
                            background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                          }}
                          title={`${c.name}: ₹${money(c.amount)} (${pct.toFixed(1)}%)`}
                        >
                          {pct > 8 ? `${pct.toFixed(0)}%` : ''}
                        </div>
                      )
                    })}
                  </div>
                  <div className="awsr-legend">
                    {contributions.map((c, idx) => {
                      const pct = totalAgentNet > 0 ? (c.amount / totalAgentNet) * 100 : 0
                      return (
                        <span key={`${c.name}-legend-${idx}`} className="awsr-legend-item">
                          <span
                            className="awsr-dot"
                            style={{ background: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                          />
                          {c.name} ({pct.toFixed(1)}%)
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* agent tables toolbar - collapses are per agent, closed by default */}
              {filteredGroups.length > 0 && (
                <div className="awsr-tablebar">
                  <span className="awsr-tablebar-text">
                    <Users size={13} aria-hidden />
                    {filteredGroups.length} agent{filteredGroups.length === 1 ? '' : 's'} ·{' '}
                    {caseCount} case{caseCount === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    className="awsr-tablebar-btn"
                    onClick={() => {
                      if (anyOpen) {
                        setOpenGroups({})
                      } else {
                        setOpenGroups(Object.fromEntries(groupKeys.map((k) => [k, true])))
                      }
                    }}
                  >
                    {anyOpen ? 'Collapse all' : 'Expand all'}
                  </button>
                </div>
              )}

              {/* one card per agent */}
              {filteredGroups.map((group, gi) => {
                const sub = sumCases(group.cases)
                const key = groupKeys[gi] ?? `g-${gi}`
                const open = Boolean(openGroups[key])
                return (
                  <div key={gi} className={`awsr-card${open ? ' awsr-card-open' : ''}`}>
                    <button
                      type="button"
                      className="awsr-card-head awsr-card-toggle"
                      onClick={() => setOpenGroups((prev) => ({ ...prev, [key]: !open }))}
                      aria-expanded={open}
                      title={open ? 'Collapse agent table' : 'Expand agent table'}
                    >
                      <span className="awsr-pill">
                        {open ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
                        <Users size={15} aria-hidden />
                        {group.agentName || 'Unknown'}
                      </span>
                      <span className="awsr-tags">
                        <span className="awsr-tag awsr-tag-cases">
                          {group.cases?.length ?? 0} Cases
                        </span>
                        <span className="awsr-tag awsr-tag-net">Net: &#8377;{money(sub.net)}</span>
                        <span className="awsr-tag awsr-tag-receipt">
                          Rcvd: &#8377;{money(sub.receipt)}
                        </span>
                        <span className="awsr-tag awsr-tag-open">{open ? 'Hide' : 'Show'}</span>
                      </span>
                    </button>

                    {open && (
                      <div className="awsr-scroll">
                        <table className="awsr-table">
                          <thead>
                            <tr>
                              <th>Case No</th>
                              <th>Date</th>
                              <th>Patient / Doctor / Tests</th>
                              <th className="num">Bill Amt</th>
                              <th className="num">Cancel Amt</th>
                              <th className="num">Discount</th>
                              <th className="num">NetAmt</th>
                              <th className="num">Receipt</th>
                              <th className="num">Balance</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(group.cases ?? []).map((c, ci) => {
                              const a = caseAmounts(c)
                              return (
                                <tr key={ci}>
                                  <td>
                                    <span
                                      className="awsr-case"
                                      onClick={() =>
                                        router.push(`/CaseEntry?caseId=${encodeURIComponent(String(c.CaseId ?? ''))}`)
                                      }
                                    >
                                      {c.CaseNo}
                                    </span>
                                  </td>
                                  <td className="awsr-muted">{formatReportDate(c.CaseDate)}</td>
                                  <td>
                                    <div className="awsr-patient">{c.PatientName}</div>
                                    <div className="awsr-doctor">Dr. {c.DoctorName || 'SELF'}</div>
                                    <div className="awsr-tests">
                                      {(c.tests ?? []).map((t, ti) => {
                                        const isCancelled = String(t.CancelTast ?? '') === '1'
                                        return (
                                          <div
                                            key={ti}
                                            className={`awsr-test ${isCancelled ? 'awsr-test-cancelled' : ''}`}
                                          >
                                            <span>&bull; {t.TestName || t.TestId}</span>
                                            {isCancelled ? (
                                              <span className="awsr-cancel-pill">
                                                <Ban size={9} aria-hidden />
                                                Cancel: &#8377;{money(t.Rate)}
                                              </span>
                                            ) : (
                                              <span className="awsr-rate">(&#8377;{money(t.Rate)})</span>
                                            )}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </td>
                                  <td className="num">{money(a.bill)}</td>
                                  <td className="num awsr-c-cancel">{money(a.cancel)}</td>
                                  <td className="num awsr-c-disc">{money(a.disc)}</td>
                                  <td className="num awsr-c-net">{money(a.net)}</td>
                                  <td className="num awsr-c-receipt">{money(a.receipt)}</td>
                                  <td className="num awsr-c-balance">{money(a.balance)}</td>
                                </tr>
                              )
                            })}

                            <tr className="awsr-sub">
                              <td colSpan={3} className="num">
                                SUB TOTAL :
                              </td>
                              <td className="num">{money(sub.bill)}</td>
                              <td className="num">{money(sub.cancel)}</td>
                              <td className="num">{money(sub.disc)}</td>
                              <td className="num">{money(sub.net)}</td>
                              <td className="num">{money(sub.receipt)}</td>
                              <td className="num">{money(sub.balance)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="awsr-card-foot">
                      <span>
                        Summary for {group.agentName || 'Unknown'} &middot;{' '}
                        {group.cases?.length ?? 0} cases
                      </span>
                      <span className="awsr-given">
                        <Tags size={13} aria-hidden />
                        Agent Given: &#8377;{money(sub.disc)}
                      </span>
                    </div>
                  </div>
                )
              })}

              {/* grand total */}
              <div className="awsr-card awsr-grand">
                <div className="awsr-scroll">
                  <table className="awsr-table">
                    <tbody>
                      <tr className="awsr-grand-total">
                        <td colSpan={3} className="num">
                          Grand Total :
                        </td>
                        <td className="num">{money(totals.bill)}</td>
                        <td className="num">{money(totals.cancel)}</td>
                        <td className="num">{money(totals.disc)}</td>
                        <td className="num">{money(totals.net)}</td>
                        <td className="num">{money(totals.receipt)}</td>
                        <td className="num">{money(totals.balance)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="awsr-grand-wrap">
                <span className="awsr-given awsr-grand-given">
                  <Award size={15} aria-hidden />
                  Grand Total Agent Given: &#8377;{money(totals.disc)}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ---- top-10 agent popup: IPD / OPD / diagnostics ---- */}
      {agentPopup && agentPopupData && (
        <div className="awsr-overlay" onClick={() => setAgentPopup(null)} role="dialog" aria-modal="true">
          <div className="awsr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="awsr-modal-head">
              <div className="min-w-0">
                <h3 className="awsr-modal-title">{agentPopup.agentName || 'Direct / No agent'}</h3>
                <p className="awsr-modal-sub">
                  {fromDisplay} → {toDisplay} · {agentPopup.cases?.length ?? 0} cases · Rcvd &#8377;
                  {money(agentPopupData.ipdSub.receipt + agentPopupData.opdSub.receipt + agentPopupData.otherSub.receipt)}
                </p>
              </div>
              <button
                type="button"
                className="awsr-modal-x"
                onClick={() => setAgentPopup(null)}
                title="Close"
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>

            <div className="awsr-modal-body">
              {(
                [
                  { key: 'ipd', label: 'IPD', cases: agentPopupData.ipd, sub: agentPopupData.ipdSub },
                  { key: 'opd', label: 'OPD', cases: agentPopupData.opd, sub: agentPopupData.opdSub },
                  {
                    key: 'other',
                    label: 'Unclassified',
                    cases: agentPopupData.other,
                    sub: agentPopupData.otherSub,
                  },
                ] as const
              )
                .filter((g) => g.cases.length > 0)
                .map((g) => (
                  <section key={g.key} className="awsr-modal-group">
                    <h4 className={`awsr-group-title awsr-group-${g.key}`}>
                      {g.label}
                      <span>{g.cases.length} cases</span>
                      <span className="awsr-group-amt">&#8377;{money(g.sub.receipt)}</span>
                    </h4>
                    <div className="awsr-modal-scroll">
                      <table className="awsr-table">
                        <thead>
                          <tr>
                            <th>Case No</th>
                            <th>Date</th>
                            <th>Patient / Doctor</th>
                            <th className="num">Bill</th>
                            <th className="num">Disc</th>
                            <th className="num">Net</th>
                            <th className="num">Receipt</th>
                            <th className="num">Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.cases.map((c) => {
                            const a = caseAmounts(c)
                            return (
                              <tr key={`${g.key}-${c.CaseId}`}>
                                <td className="awsr-modal-mono">{c.CaseNo || c.CaseId}</td>
                                <td className="awsr-muted">{formatReportDate(c.CaseDate)}</td>
                                <td>
                                  <div className="awsr-patient">{c.PatientName}</div>
                                  <div className="awsr-doctor">Dr. {c.DoctorName || 'SELF'}</div>
                                </td>
                                <td className="num">{money(a.bill)}</td>
                                <td className="num">{money(a.disc)}</td>
                                <td className="num">{money(a.net)}</td>
                                <td className="num awsr-c-receipt">{money(a.receipt)}</td>
                                <td className="num">{money(a.balance)}</td>
                              </tr>
                            )
                          })}
                          <tr className="awsr-sub">
                            <td colSpan={3} className="num">
                              {g.label} SUB TOTAL :
                            </td>
                            <td className="num">{money(g.sub.bill)}</td>
                            <td className="num">{money(g.sub.disc)}</td>
                            <td className="num">{money(g.sub.net)}</td>
                            <td className="num">{money(g.sub.receipt)}</td>
                            <td className="num">{money(g.sub.balance)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}

              {agentPopupData.diagRows.length > 0 && (
                <section className="awsr-modal-group">
                  <h4 className="awsr-group-title awsr-group-diag">
                    Diagnostics
                    <span>{agentPopupData.diagQty} lines</span>
                    <span className="awsr-group-amt">&#8377;{money(agentPopupData.diagAmount)}</span>
                  </h4>
                  <div className="awsr-modal-scroll">
                    <table className="awsr-table">
                      <thead>
                        <tr>
                          <th>Test</th>
                          <th className="num">Qty</th>
                          <th className="num">Cancelled</th>
                          <th className="num">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {agentPopupData.diagRows.map((r) => (
                          <tr key={`diag-${r.name}`}>
                            <td>{r.name}</td>
                            <td className="num">{r.qty}</td>
                            <td className="num">{r.cancelled || ''}</td>
                            <td className="num">{money(r.amount)}</td>
                          </tr>
                        ))}
                        <tr className="awsr-sub">
                          <td className="num" colSpan={3}>
                            DIAGNOSTICS TOTAL :
                          </td>
                          <td className="num">{money(agentPopupData.diagAmount)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>

            <div className="awsr-modal-foot">
              <button
                type="button"
                className="awsr-btn awsr-btn-ghost"
                onClick={() => setAgentPopup(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
