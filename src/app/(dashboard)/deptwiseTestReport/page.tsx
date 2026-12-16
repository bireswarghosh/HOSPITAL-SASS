'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  Stethoscope,
  TestTubes,
  UserRound,
  X,
} from 'lucide-react'

import {
  buildFilterMeta,
  generateDeptWiseTestPDF,
  grandTotals,
  groupByDepartment,
  money,
  type AdmissionType,
  type DeptWiseRow,
} from '@/components/deptwise-test-report/deptwise-test-report-pdf'
import { swalAlert, swalError } from '@/lib/swal'

/**
 * Ported from legacy
 * `templates/DiagnosisMaster/report/DeptWiseTestReport.jsx`
 * (route `/deptwiseTestReport`, permission `diagReport_deptWiseTest`).
 *
 * The filter card is reproduced as-is - date range, multi-select searchable test
 * name, multi-select department, admission type - in the app's own styling.
 * Legacy's Bootstrap/FontAwesome markup and its injected Google Fonts are
 * dropped, since the dashboard shell already supplies the app's fonts.
 *
 * Deviations from the legacy page (all deliberate):
 *
 * 1. Generate and Print are separate. Legacy had one green `Print Report`
 *    button that fetched the report, stored it in a `display:none` `#print-area`
 *    and then read that element's `innerHTML` 500ms later inside a
 *    `window.open()` window. The generated report is shown on screen here and
 *    `Print` produces the PDF - see `generateDeptWiseTestPDF`. On a slow machine
 *    legacy's 500ms timer could fire before React had rendered the rows, and the
 *    print window then opened empty.
 * 2. Data source. Legacy read `GET /subdepartment`, `GET
 *    /tests/search/advanced` and `GET /case-dtl-01/test-report`, none of them
 *    filtered by hospital, so every hospital in the deployment shared one set of
 *    numbers. The report now goes to this app's `/api/case-dtl-01/test-report`,
 *    which is authenticated and scoped by `hospital_id`, and the department list
 *    comes from `/api/departments/lookups`. (This app's `/api/subdept` is an
 *    in-memory placeholder returning `[]`, so it is not usable here.)
 * 3. Test search. Legacy's `/tests/search/advanced` had no status filter, so it
 *    listed every test ever defined. This app's `/api/tests` defaults to
 *    `status=active`, and only 7 of the 1,722 tests here are flagged active,
 *    so the page asks for `status=all` for the same reason the agent report
 *    does - otherwise a historical range would show no suggestions at all.
 * 4. Delivery dates. `casedtl01."DeliveryDate"` is text holding three different
 *    formats, and legacy compared it with a string `BETWEEN`, so any range
 *    before 2026-04 silently matched nothing. The report endpoint parses all
 *    three formats into real dates; see the route comment. The report now covers
 *    2007 onwards instead of the last six months.
 * 5. Date range. Legacy used two raw `type="date"` inputs; the controlled
 *    dd/mm/yyyy fields with a synced native picker used by the other report
 *    ports are used instead, and the range is validated before the request.
 *
 * Legacy quirks reproduced rather than corrected, because parity is the point:
 * cancelled rows are only those with `CancelTast = "1"`, though this database
 * also holds `"2"`; a test is listed once per distinct rate, so the same test
 * appears on two rows when it was billed at two rates; and the search filter
 * matches a substring of the test name.
 */

const STYLES = `
.dwtr-root {
  width: 100%;
  font-family: var(--font-sans), system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.dwtr-shell {
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  overflow: hidden;
}

.dwtr-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 22px;
  background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%);
  color: #f8fafc;
}
.dwtr-head h1 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: -0.01em;
}
.dwtr-head p {
  margin: 4px 0 0;
  font-size: 0.76rem;
  color: #cbd5e1;
}
.dwtr-head-title {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dwtr-head-icon {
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

.dwtr-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px;
}

.dwtr-ctl {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dwtr-ctl-label {
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: #94a3b8;
}
.dwtr-input-group {
  position: relative;
  display: flex;
  align-items: center;
}
.dwtr-input {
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
.dwtr-input::placeholder {
  color: #64748b;
}
.dwtr-input:focus {
  outline: 2px solid #3b82f6;
  outline-offset: -1px;
}
.dwtr-picker {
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
.dwtr-picker:hover {
  color: #e2e8f0;
  background: rgba(148, 163, 184, 0.16);
}
.dwtr-native {
  position: absolute;
  right: 0;
  width: 34px;
  height: 34px;
  opacity: 0;
  border: 0;
  padding: 0;
  cursor: pointer;
}

.dwtr-btn {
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
.dwtr-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.dwtr-btn-primary {
  background: #2563eb;
  color: #ffffff;
}
.dwtr-btn-primary:hover:not(:disabled) {
  background: #1d4ed8;
}
.dwtr-btn-success {
  background: #059669;
  color: #ffffff;
}
.dwtr-btn-success:hover:not(:disabled) {
  background: #047857;
}
.dwtr-btn-ghost {
  background: rgba(148, 163, 184, 0.14);
  border-color: #475569;
  color: #e2e8f0;
}
.dwtr-btn-ghost:hover:not(:disabled) {
  background: rgba(148, 163, 184, 0.26);
}

.dwtr-select {
  height: 34px;
  padding: 0 8px;
  border: 1px solid #334155;
  border-radius: 8px;
  background: #0f172a;
  color: #f8fafc;
  font-family: inherit;
  font-size: 0.78rem;
  min-width: 150px;
}

/* ---------- pickers ---------- */
.dwtr-picker-wrap {
  position: relative;
}
.dwtr-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 40;
  width: 300px;
  max-height: 320px;
  display: flex;
  flex-direction: column;
  padding: 10px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  box-shadow: 0 12px 28px -8px rgba(15, 23, 42, 0.25);
}
.dwtr-panel-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  height: 30px;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  background: #f8fafc;
}
.dwtr-panel-search input {
  flex: 1;
  border: 0;
  outline: none;
  background: transparent;
  font-family: inherit;
  font-size: 0.76rem;
  color: #0f172a;
}
.dwtr-panel-list {
  overflow-y: auto;
  min-height: 0;
  margin-top: 6px;
}
.dwtr-panel-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 4px;
  border-radius: 5px;
  font-size: 0.78rem;
  color: #334155;
  cursor: pointer;
}
.dwtr-panel-row:hover {
  background: #f1f5f9;
}
.dwtr-panel-row input {
  accent-color: #2563eb;
}
.dwtr-panel-row-rate {
  margin-left: auto;
  font-size: 0.7rem;
  color: #94a3b8;
  white-space: nowrap;
}
.dwtr-panel-empty {
  padding: 10px 4px;
  font-size: 0.74rem;
  color: #94a3b8;
}
.dwtr-panel-count {
  margin: 6px 0 0;
  padding: 0 2px;
  font-size: 0.68rem;
  font-weight: 600;
  color: #94a3b8;
}

/* ---------- chips ---------- */
.dwtr-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-width: 460px;
}
.dwtr-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 230px;
  padding: 3px 6px 3px 10px;
  border: 1px solid #bfdbfe;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 0.7rem;
  font-weight: 700;
}
.dwtr-chip > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dwtr-chip button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: #bfdbfe;
  color: #1d4ed8;
  cursor: pointer;
}
.dwtr-chip button:hover {
  background: #93c5fd;
}

/* ---------- body ---------- */
.dwtr-body {
  padding: 20px 22px 26px;
  background: #f8fafc;
}
.dwtr-empty {
  padding: 56px 20px;
  text-align: center;
  color: #64748b;
  background: #ffffff;
  border: 1px dashed #cbd5e1;
  border-radius: 12px;
  font-size: 0.85rem;
}
.dwtr-loading {
  padding: 60px 20px;
  text-align: center;
  color: #475569;
}
.dwtr-loading span {
  display: block;
  margin-top: 12px;
  font-size: 0.82rem;
  font-weight: 600;
}

.dwtr-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
  margin-bottom: 16px;
  padding: 12px 16px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}
.dwtr-summary-item {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.74rem;
  color: #475569;
}
.dwtr-summary-item svg {
  color: #2563eb;
}
.dwtr-summary-item b {
  color: #0f172a;
  font-weight: 800;
}
.dwtr-summary-meta {
  width: 100%;
  font-size: 0.7rem;
  color: #64748b;
}

.dwtr-card {
  margin-bottom: 16px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
}
.dwtr-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
}
.dwtr-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  font-weight: 700;
  color: #1e293b;
}
.dwtr-pill svg {
  color: #2563eb;
}
.dwtr-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.dwtr-tag {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 700;
}
.dwtr-tag-qty {
  background: #f1f5f9;
  color: #475569;
}
.dwtr-tag-amt {
  background: #dbeafe;
  color: #1d4ed8;
}

.dwtr-scroll {
  overflow-x: auto;
}
.dwtr-table {
  width: 100%;
  border-collapse: collapse;
  min-width: 620px;
  font-size: 0.76rem;
}
.dwtr-table th {
  padding: 9px 10px;
  background: #f1f5f9;
  border-bottom: 1px solid #e2e8f0;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #334155;
  text-align: left;
  white-space: nowrap;
}
.dwtr-table th.num,
.dwtr-table td.num {
  text-align: right;
  white-space: nowrap;
}
.dwtr-table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f1f5f9;
  color: #334155;
  vertical-align: top;
}
.dwtr-table tbody tr:hover {
  background: #f8fafc;
}
.dwtr-table tr.dwtr-sub td {
  background: #f8fafc;
  font-weight: 800;
  color: #1d4ed8;
  border-top: 1px dashed #94a3b8;
  border-bottom: 1px dashed #94a3b8;
}

.dwtr-grand {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 18px;
  background: #fef2f2;
  border: 2px solid #b91c1c;
  border-radius: 12px;
}
.dwtr-grand-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.95rem;
  font-weight: 800;
  color: #b91c1c;
}
.dwtr-grand-value {
  font-size: 1.05rem;
  font-weight: 800;
  color: #b91c1c;
}

/* ================= premium theme overrides (same markup, new look) ================= */
.dwtr-root {
  font-family: Tahoma, Arial, sans-serif;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 12px;
}
.dwtr-shell {
  border: 0;
  background: transparent;
  box-shadow: none;
  overflow: visible;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dwtr-head {
  position: relative;
  border-radius: 16px;
  padding: 20px 22px;
  align-items: center;
  background:
    radial-gradient(420px 200px at 12% -20%, rgba(167, 139, 250, 0.35), transparent 60%),
    radial-gradient(480px 220px at 95% 120%, rgba(34, 211, 238, 0.22), transparent 60%),
    linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #6d28d9 100%);
  box-shadow: 0 14px 30px -14px rgba(76, 29, 149, 0.6);
}
.dwtr-head h1 {
  font-size: 1.15rem;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.dwtr-head p {
  color: #ddd6fe;
  font-weight: 600;
}
.dwtr-head-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.15);
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
}
.dwtr-ctl-label {
  color: #c4b5fd;
}
.dwtr-input,
.dwtr-select {
  height: 38px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.28);
  color: #ffffff;
}
.dwtr-input::placeholder {
  color: #c4b5fd;
}
.dwtr-input:focus {
  outline: 2px solid #ffffff;
  outline-offset: -1px;
}
.dwtr-picker {
  color: #ddd6fe;
}
.dwtr-picker:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.2);
}
.dwtr-select option {
  color: #0f172a;
}
.dwtr-btn {
  height: 38px;
  border-radius: 10px;
  font-weight: 800;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.25);
}
.dwtr-btn-primary {
  background: #ffffff;
  color: #4c1d95;
}
.dwtr-btn-primary:hover:not(:disabled) {
  background: #f5f3ff;
}
.dwtr-btn-success {
  background: linear-gradient(135deg, #10b981, #059669);
}
.dwtr-btn-success:hover:not(:disabled) {
  background: linear-gradient(135deg, #059669, #047857);
}
.dwtr-btn-ghost {
  background: rgba(255, 255, 255, 0.12);
  border-color: rgba(255, 255, 255, 0.3);
  color: #ffffff;
  box-shadow: none;
}
.dwtr-btn-ghost:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.22);
}
.dwtr-panel {
  border-radius: 12px;
  box-shadow: 0 18px 40px -12px rgba(30, 27, 75, 0.35);
}
.dwtr-panel-row input {
  accent-color: #6d28d9;
}
.dwtr-panel-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.dwtr-panel-actions button {
  flex: 1;
  height: 28px;
  padding: 0 10px;
  border: 1px solid #c4b5fd;
  border-radius: 7px;
  background: #f5f3ff;
  color: #6d28d9;
  font-family: inherit;
  font-size: 0.7rem;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
}
.dwtr-panel-actions button:hover:not(:disabled) {
  background: #ede9fe;
}
.dwtr-panel-actions button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dwtr-panel-actions button.plain {
  flex: 0 0 auto;
  border-color: #e2e8f0;
  background: #f8fafc;
  color: #64748b;
}
.dwtr-panel-actions button.plain:hover {
  background: #f1f5f9;
}
.dwtr-panel-row-rate {
  color: #7c3aed;
  font-weight: 700;
}
.dwtr-body {
  background: transparent;
  padding: 0;
}
.dwtr-empty {
  background: #ffffff;
  border-radius: 14px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
}
.dwtr-summary {
  border-radius: 14px;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
}
.dwtr-summary-item svg {
  color: #7c3aed;
}
.dwtr-chip {
  border-color: #c4b5fd;
  background: #f5f3ff;
  color: #6d28d9;
}
.dwtr-chip button {
  background: #ddd6fe;
  color: #6d28d9;
}
.dwtr-chip button:hover {
  background: #c4b5fd;
}
.dwtr-card {
  border-radius: 14px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
}
.dwtr-card-head {
  background: linear-gradient(90deg, #f5f3ff 0%, #ede9fe 100%);
}
.dwtr-pill {
  font-weight: 900;
}
.dwtr-pill svg {
  color: #7c3aed;
}
.dwtr-tag-qty {
  background: #f1f5f9;
  color: #475569;
}
.dwtr-tag-amt {
  background: #ede9fe;
  color: #6d28d9;
}
.dwtr-table th {
  background: #312e81;
  color: #ffffff;
  border-bottom: none;
}
.dwtr-table tbody tr:hover {
  background: #f5f3ff;
}
.dwtr-table tr.dwtr-sub td {
  background: #ede9fe;
  color: #5b21b6;
  border-top: 2px solid #7c3aed;
  border-bottom: 2px solid #7c3aed;
}
.dwtr-grand {
  background: linear-gradient(135deg, #312e81 0%, #6d28d9 100%);
  border: 0;
  border-radius: 14px;
  box-shadow: 0 12px 26px -12px rgba(76, 29, 149, 0.55);
}
.dwtr-grand-label,
.dwtr-grand-value {
  color: #ffffff;
}

/* ---- clickable summary tiles ---- */
.dwtr-summary-btn {
  cursor: pointer;
  font: inherit;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
}
.dwtr-summary-btn:hover {
  border-color: #a5b4fc;
  box-shadow: 0 6px 16px -8px rgba(79, 70, 229, 0.45);
  transform: translateY(-1px);
}

/* ---- department header toggle ---- */
.dwtr-pill-btn {
  cursor: pointer;
  font: inherit;
  background: transparent;
  border: 0;
  gap: 6px;
}
.dwtr-pill-btn:hover { color: #4338ca; }

.dwtr-tag-open {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  font: inherit;
  background: #eef2ff;
  color: #4338ca;
  border: 1px solid #c7d2fe;
}
.dwtr-tag-open:hover { background: #e0e7ff; }

/* ---- agent revenue ---- */
.dwtr-agents { margin: 6px 0 14px; }
.dwtr-agents-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.dwtr-agents-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 800;
  color: #0f172a;
}
.dwtr-agents-empty {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  font-size: 12px;
  font-weight: 700;
  color: #64748b;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}
.dwtr-agent-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 8px;
}
.dwtr-agent-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  text-align: left;
  cursor: pointer;
  font: inherit;
  background: linear-gradient(135deg, #ffffff 0%, #f5f3ff 100%);
  border: 1px solid #e0e7ff;
  border-radius: 14px;
  box-shadow: 0 6px 16px -12px rgba(67, 56, 202, 0.5);
  transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
}
.dwtr-agent-card:hover {
  transform: translateY(-1px);
  border-color: #a5b4fc;
  box-shadow: 0 10px 22px -12px rgba(67, 56, 202, 0.55);
}
.dwtr-agent-name {
  font-size: 11.5px;
  font-weight: 900;
  color: #1e1b4b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dwtr-agent-paid {
  font-size: 16px;
  font-weight: 900;
  color: #4338ca;
  font-variant-numeric: tabular-nums;
}
.dwtr-agent-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 10px;
  font-weight: 700;
  color: #64748b;
}
.dwtr-agent-due { color: #b91c1c; }

/* ---- detail popup ---- */
.dwtr-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: rgba(2, 6, 23, 0.6);
  backdrop-filter: blur(4px);
}
.dwtr-modal {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 1080px;
  max-height: 90vh;
  overflow: hidden;
  background: #ffffff;
  border-radius: 18px;
  box-shadow: 0 30px 70px -20px rgba(2, 6, 23, 0.6);
}
.dwtr-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  color: #ffffff;
  background: linear-gradient(135deg, #1e1b4b 0%, #4338ca 55%, #6d28d9 100%);
}
.dwtr-modal-title {
  margin: 0;
  font-size: 14px;
  font-weight: 900;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dwtr-modal-sub {
  margin: 2px 0 0;
  font-size: 11px;
  font-weight: 600;
  color: #ddd6fe;
}
.dwtr-modal-x {
  flex: 0 0 auto;
  cursor: pointer;
  padding: 6px;
  color: #ffffff;
  background: rgba(255, 255, 255, 0.16);
  border: 0;
  border-radius: 10px;
}
.dwtr-modal-x:hover { background: rgba(255, 255, 255, 0.3); }
.dwtr-modal-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: 12px 16px;
}
.dwtr-modal-body .dwtr-table { width: 100%; }
.dwtr-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 16px;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
}
.dwtr-modal-dept {
  display: inline-block;
  margin-right: 6px;
  padding: 1px 6px;
  font-size: 9.5px;
  font-weight: 900;
  color: #4338ca;
  background: #eef2ff;
  border-radius: 999px;
}
.dwtr-modal-mono { font-family: Consolas, monospace; font-weight: 700; }
.dwtr-modal-tests {
  max-width: 220px;
  font-size: 10.5px;
  color: #475569;
}
`

type TestOption = { TestId: number; Test: string | null; Rate: number | null }
type DepartmentOption = { Department: string; DepartmentId: number | null }
type ApiRow = DeptWiseRow

type ApiResponse = {
  success?: boolean
  message?: string
  data?: ApiRow[]
  count?: number
  departmentCount?: number
  dateRange?: { fromDate?: string; toDate?: string }
}

/** One case inside an agent group from `/api/case-dtl-01/agent-wise-report`. */
type AgentCase = {
  CaseId: string
  CaseNo?: string
  CaseDate?: string | null
  PatientName?: string
  DoctorName?: string
  Total?: number
  DescAmt?: number
  GrossAmt?: number
  Advance?: number
  ReceiptDiscount?: number
  ReceiptPaid?: number
  Balance?: number
  tests?: { TestId?: string; TestName?: string; Rate?: number; CancelTast?: string | null }[]
}

type AgentGroup = { agentId: number; agentName: string; cases: AgentCase[] }

/** What the shared detail popup is currently showing. */
type DetailPopup =
  | { kind: 'all'; title: string; subtitle: string }
  | {
      kind: 'dept'
      title: string
      subtitle: string
      dept: { name: string; tests: DeptWiseRow[]; deptTotalQty: number; deptTotalAmount: number }
    }
  | { kind: 'agent'; title: string; subtitle: string; agent: AgentGroup }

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

export default function DeptWiseTestReportPage() {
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
  const [admissionType, setAdmissionType] = useState<AdmissionType>('')

  const [selectedTests, setSelectedTests] = useState<TestOption[]>([])
  const [selectedDepts, setSelectedDepts] = useState<string[]>([])

  const [testSearch, setTestSearch] = useState('')
  const [testSuggestions, setTestSuggestions] = useState<TestOption[]>([])
  const [showTestSuggestions, setShowTestSuggestions] = useState(false)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [departments, setDepartments] = useState<DepartmentOption[]>([])
  const [deptFilter, setDeptFilter] = useState('')
  const [showDeptDropdown, setShowDeptDropdown] = useState(false)

  const [loading, setLoading] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [rows, setRows] = useState<DeptWiseRow[]>([])
  const [hasRun, setHasRun] = useState(false)

  /** Agent revenue cards (who generated the collections in this window). */
  const [agents, setAgents] = useState<AgentGroup[]>([])
  const [agentsLoading, setAgentsLoading] = useState(false)
  /** Department cards are collapsed by default; this remembers the open ones. */
  const [expandedDepts, setExpandedDepts] = useState<Record<string, boolean>>({})
  /** Detail popup - `null` means closed (nothing is open by default). */
  const [popup, setPopup] = useState<DetailPopup | null>(null)

  const testRef = useRef<HTMLDivElement | null>(null)
  const deptRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/departments/lookups')
      .then((res) => res.json())
      .then((json: { data?: DepartmentOption[] }) => {
        if (!cancelled) setDepartments(json.data ?? [])
      })
      .catch((err) => console.error(err))
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (testRef.current && !testRef.current.contains(e.target as Node)) {
        setShowTestSuggestions(false)
      }
      if (deptRef.current && !deptRef.current.contains(e.target as Node)) {
        setShowDeptDropdown(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  // Legacy debounced the suggestion lookup by 300ms and required 2 characters.
  // `status=all` for the reason in the header comment: only 7 of 1,722 tests are
  // flagged active, so the default would return nothing for a historical range.
  const handleTestSearch = useCallback((value: string) => {
    setTestSearch(value)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    if (!value || value.length < 2) {
      setTestSuggestions([])
      setShowTestSuggestions(false)
      return
    }
    searchTimeout.current = setTimeout(() => {
      fetch(`/api/tests?test=${encodeURIComponent(value)}&page=1&limit=20&status=all`)
        .then((res) => res.json())
        .then((json: { data?: TestOption[] }) => {
          setTestSuggestions(json.data ?? [])
          setShowTestSuggestions(true)
        })
        .catch((err) => console.error(err))
    }, 300)
  }, [])

  useEffect(
    () => () => {
      if (searchTimeout.current) clearTimeout(searchTimeout.current)
    },
    []
  )

  const addTest = useCallback((t: TestOption) => {
    setSelectedTests((prev) => (prev.some((x) => x.TestId === t.TestId) ? prev : [...prev, t]))
    setTestSearch('')
    setTestSuggestions([])
    setShowTestSuggestions(false)
  }, [])

  const removeTest = useCallback((testId: number) => {
    setSelectedTests((prev) => prev.filter((t) => t.TestId !== testId))
  }, [])

  const toggleDept = useCallback((name: string) => {
    setSelectedDepts((prev) => (prev.includes(name) ? prev.filter((d) => d !== name) : [...prev, name]))
  }, [])

  const visibleTests = useMemo(() => {
    const chosen = new Set(selectedTests.map((t) => t.TestId))
    return testSuggestions.filter((t) => !chosen.has(t.TestId))
  }, [testSuggestions, selectedTests])

  const filteredDepts = useMemo(
    () =>
      departments.filter((d) =>
        d.Department.toLowerCase().includes(deptFilter.trim().toLowerCase())
      ),
    [departments, deptFilter]
  )

  const testNames = useMemo(
    () => selectedTests.map((t) => t.Test ?? '').filter(Boolean),
    [selectedTests]
  )

  const fetchReport = useCallback(async () => {
    if (!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay)) {
      swalAlert('Select date range')
      return
    }
    const fromDate = toApiDate(fromDisplay)
    const toDate = toApiDate(toDisplay)
    if (fromDate > toDate) {
      swalError('Date From cannot be after Date To')
      return
    }

    const params = new URLSearchParams({ fromDate, toDate })
    if (testNames.length > 0) params.set('testName', testNames.join(','))
    if (selectedDepts.length > 0) params.set('department', selectedDepts.join(','))
    if (admissionType) params.set('admissionType', admissionType)

    setLoading(true)
    setAgentsLoading(true)
    try {
      const res = await fetch(`/api/case-dtl-01/test-report?${params.toString()}`)
      const json = (await res.json()) as ApiResponse
      if (!res.ok || !json.success) throw new Error(json.message || 'Request failed')
      setRows(json.data ?? [])
      setHasRun(true)
      setExpandedDepts({})
      setPopup(null)
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }

    // Agent revenue for the same window. Runs alongside the report and never
    // blocks it: the agency section simply stays hidden if this call fails.
    try {
      const agentRes = await fetch(
        `/api/case-dtl-01/agent-wise-report?${new URLSearchParams({ fromDate, toDate }).toString()}`
      )
      const agentJson = (await agentRes.json()) as { success?: boolean; data?: AgentGroup[] }
      setAgents(agentRes.ok && agentJson.success ? (agentJson.data ?? []) : [])
    } catch {
      setAgents([])
    } finally {
      setAgentsLoading(false)
    }
  }, [fromDisplay, toDisplay, testNames, selectedDepts, admissionType])

  const departmentsOut = useMemo(() => groupByDepartment(rows), [rows])
  const grand = useMemo(() => grandTotals(departmentsOut), [departmentsOut])
  const totalQty = useMemo(
    () => departmentsOut.reduce((n, d) => n + d.tests.length, 0),
    [departmentsOut]
  )
  const filterMeta = useMemo(
    () => buildFilterMeta({ tests: testNames, departments: selectedDepts, admissionType }),
    [testNames, selectedDepts, admissionType]
  )

  const handlePrint = useCallback(async () => {
    setPrinting(true)
    try {
      const doc = await generateDeptWiseTestPDF(
        departmentsOut,
        fromDisplay,
        toDisplay,
        filterMeta
      )
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error generating PDF:', error)
      swalError('Error generating PDF')
    } finally {
      setPrinting(false)
    }
  }, [departmentsOut, fromDisplay, toDisplay, filterMeta])

  /** Escape closes the popup and the page behind must not scroll. */
  useEffect(() => {
    if (!popup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopup(null)
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [popup])

  const agentTotals = useCallback((agent: AgentGroup) => {
    let bill = 0
    let disc = 0
    let paid = 0
    let due = 0
    for (const c of agent.cases) {
      bill += Number(c.GrossAmt ?? c.Total ?? 0) || 0
      disc += Math.max(Number(c.DescAmt ?? 0) || 0, Number(c.ReceiptDiscount ?? 0) || 0)
      paid += Number(c.ReceiptPaid ?? 0) || 0
      due += Math.max(0, Number(c.Balance ?? 0) || 0)
    }
    return { bill, disc, paid, due, cases: agent.cases.length }
  }, [])

  const agentSummary = useMemo(() => {
    const list = agents.map((a) => ({ agent: a, totals: agentTotals(a) }))
    list.sort((a, b) => b.totals.paid - a.totals.paid || b.totals.bill - a.totals.bill)
    const total = list.reduce(
      (acc, x) => ({
        paid: acc.paid + x.totals.paid,
        bill: acc.bill + x.totals.bill,
        cases: acc.cases + x.totals.cases,
      }),
      { paid: 0, bill: 0, cases: 0 }
    )
    return { list, total }
  }, [agents, agentTotals])

  const testLabel =
    selectedTests.length === 0
      ? 'All Tests'
      : `${selectedTests.length} Test${selectedTests.length === 1 ? '' : 's'}`
  const deptLabel =
    selectedDepts.length === 0
      ? 'All Departments'
      : `${selectedDepts.length} Department${selectedDepts.length === 1 ? '' : 's'}`

  return (
    <div className="dwtr-root">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      <div className="dwtr-shell">
        <div className="dwtr-head">
          <div className="dwtr-head-title">
            <span className="dwtr-head-icon" aria-hidden>
              <TestTubes size={20} />
            </span>
            <div>
              <h1>Dept Wise Test Report</h1>
              <p>Test-wise count and amount grouped under each department.</p>
            </div>
          </div>

          <div className="dwtr-controls">
            {/* ---- multi-select test name */}
            <div className="dwtr-ctl" ref={testRef}>
              <span className="dwtr-ctl-label">Test Name (multiple)</span>
              <div className="dwtr-picker-wrap">
                <button
                  type="button"
                  className="dwtr-btn dwtr-btn-ghost"
                  onClick={() => setShowTestSuggestions((o) => !o)}
                  aria-expanded={showTestSuggestions}
                >
                  <FlaskConical size={14} aria-hidden />
                  {testLabel}
                  <ChevronDown size={14} aria-hidden />
                </button>
                {showTestSuggestions && (
                  <div className="dwtr-panel">
                    <div className="dwtr-panel-search">
                      <Search size={13} aria-hidden />
                      <input
                        type="text"
                        placeholder="Type to search tests..."
                        value={testSearch}
                        onChange={(e) => handleTestSearch(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div className="dwtr-panel-actions">
                      <button
                        type="button"
                        disabled={visibleTests.length === 0}
                        onClick={() =>
                          setSelectedTests((prev) => [
                            ...prev,
                            ...visibleTests.filter((t) => !prev.some((x) => x.TestId === t.TestId)),
                          ])
                        }
                      >
                        Select all ({visibleTests.length})
                      </button>
                      {selectedTests.length > 0 && (
                        <button
                          type="button"
                          className="plain"
                          onClick={() => setSelectedTests([])}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="dwtr-panel-list">
                      {visibleTests.length === 0 ? (
                        <p className="dwtr-panel-empty">
                          {testSearch.length < 2
                            ? 'Type at least 2 characters to search.'
                            : `No test matches “${testSearch}”.`}
                        </p>
                      ) : (
                        visibleTests.map((t) => (
                          <label key={t.TestId} className="dwtr-panel-row">
                            <input
                              type="checkbox"
                              checked={false}
                              onChange={() => addTest(t)}
                            />
                            {t.Test}
                            {t.Rate != null && (
                              <span className="dwtr-panel-row-rate">&#8377;{money(t.Rate)}</span>
                            )}
                          </label>
                        ))
                      )}
                    </div>
                    {selectedTests.length > 0 && (
                      <p className="dwtr-panel-count">
                        {selectedTests.length} selected
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* ---- multi-select department */}
            <div className="dwtr-ctl" ref={deptRef}>
              <span className="dwtr-ctl-label">Department (multiple)</span>
              <div className="dwtr-picker-wrap">
                <button
                  type="button"
                  className="dwtr-btn dwtr-btn-ghost"
                  onClick={() => setShowDeptDropdown((o) => !o)}
                  aria-expanded={showDeptDropdown}
                >
                  <Building2 size={14} aria-hidden />
                  {deptLabel}
                  <ChevronDown size={14} aria-hidden />
                </button>
                {showDeptDropdown && (
                  <div className="dwtr-panel">
                    <div className="dwtr-panel-search">
                      <Search size={13} aria-hidden />
                      <input
                        type="text"
                        placeholder="Type to filter departments..."
                        value={deptFilter}
                        onChange={(e) => setDeptFilter(e.target.value)}
                        autoFocus
                      />
                    </div>
                    <div className="dwtr-panel-actions">
                      <button
                        type="button"
                        disabled={filteredDepts.length === 0}
                        onClick={() =>
                          setSelectedDepts((prev) =>
                            Array.from(new Set([...prev, ...filteredDepts.map((d) => d.Department)]))
                          )
                        }
                      >
                        Select all ({filteredDepts.length})
                      </button>
                      {selectedDepts.length > 0 && (
                        <button
                          type="button"
                          className="plain"
                          onClick={() => setSelectedDepts([])}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="dwtr-panel-list">
                      {filteredDepts.length === 0 ? (
                        <p className="dwtr-panel-empty">No departments found</p>
                      ) : (
                        filteredDepts.map((d) => (
                          <label key={d.DepartmentId ?? d.Department} className="dwtr-panel-row">
                            <input
                              type="checkbox"
                              checked={selectedDepts.includes(d.Department)}
                              onChange={() => toggleDept(d.Department)}
                            />
                            {d.Department}
                          </label>
                        ))
                      )}
                    </div>
                    <p className="dwtr-panel-count">
                      Showing {filteredDepts.length} of {departments.length}
                      {selectedDepts.length > 0 ? ` · ${selectedDepts.length} selected` : ''}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* ---- admission type */}
            <div className="dwtr-ctl">
              <label className="dwtr-ctl-label" htmlFor="dwtr-adm">
                Admission Type
              </label>
              <select
                id="dwtr-adm"
                className="dwtr-select"
                value={admissionType}
                onChange={(e) => setAdmissionType(e.target.value as AdmissionType)}
              >
                <option value="">-- All (Indoor + Outdoor) --</option>
                <option value="indoor">Indoor</option>
                <option value="outdoor">Outdoor</option>
              </select>
            </div>

            {/* ---- dates */}
            <div className="dwtr-ctl">
              <label className="dwtr-ctl-label" htmlFor="dwtr-from">
                Date From
              </label>
              <div className="dwtr-input-group">
                <input
                  id="dwtr-from"
                  type="text"
                  className="dwtr-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={fromDisplay}
                  onChange={(e) => setFromDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="dwtr-picker"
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
                  className="dwtr-native"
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

            <div className="dwtr-ctl">
              <label className="dwtr-ctl-label" htmlFor="dwtr-to">
                Date To
              </label>
              <div className="dwtr-input-group">
                <input
                  id="dwtr-to"
                  type="text"
                  className="dwtr-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={toDisplay}
                  onChange={(e) => setToDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="dwtr-picker"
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
                  className="dwtr-native"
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
              className="dwtr-btn dwtr-btn-primary"
              onClick={fetchReport}
              disabled={loading}
            >
              {loading ? (
                <Loader2 size={14} className="animate-spin" aria-hidden />
              ) : (
                <RefreshCw size={14} aria-hidden />
              )}
              {loading ? 'Generating...' : 'Generate'}
            </button>

            {hasRun && rows.length > 0 && (
              <button
                type="button"
                className="dwtr-btn dwtr-btn-success"
                onClick={handlePrint}
                disabled={printing}
              >
                {printing ? (
                  <Loader2 size={14} className="animate-spin" aria-hidden />
                ) : (
                  <Printer size={14} aria-hidden />
                )}
                Print
              </button>
            )}

            <button
              type="button"
              className="dwtr-btn dwtr-btn-ghost"
              onClick={() => router.back()}
            >
              Back
            </button>
          </div>
        </div>

        <div className="dwtr-body">
          {loading ? (
            <div className="dwtr-loading">
              <Loader2 size={30} className="animate-spin mx-auto" aria-hidden />
              <span>Generating report...</span>
            </div>
          ) : !hasRun ? (
            <div className="dwtr-empty">
              Select a date range and click Generate to load the report
            </div>
          ) : departmentsOut.length === 0 ? (
            <div className="dwtr-empty">
              <TestTubes size={34} className="mx-auto mb-3" aria-hidden />
              No tests matched the selected range
            </div>
          ) : (
            <>
              {/* summary strip - each tile opens the records behind it */}
              <div className="dwtr-summary">
                <span className="dwtr-summary-item">
                  <CalendarDays size={13} aria-hidden />
                  From <b>{fromDisplay}</b> to <b>{toDisplay}</b>
                </span>
                <button
                  type="button"
                  className="dwtr-summary-item dwtr-summary-btn"
                  onClick={() =>
                    setPopup({
                      kind: 'dept',
                      title: 'Departments in this range',
                      subtitle: `${fromDisplay} → ${toDisplay} · ${departmentsOut.length} departments`,
                      dept: {
                        name: 'All departments',
                        tests: departmentsOut.flatMap((d) =>
                          d.tests.map((t) => ({ ...t, Department: d.name }))
                        ),
                        deptTotalQty: grand.totalQty,
                        deptTotalAmount: grand.totalAmount,
                      },
                    })
                  }
                  title="Show department breakdown"
                >
                  <Building2 size={13} aria-hidden />
                  <b>{departmentsOut.length}</b> departments
                </button>
                <button
                  type="button"
                  className="dwtr-summary-item dwtr-summary-btn"
                  onClick={() =>
                    setPopup({
                      kind: 'all',
                      title: 'All test lines',
                      subtitle: `${fromDisplay} → ${toDisplay} · ${totalQty} rows · ₹${money(grand.totalAmount)}`,
                    })
                  }
                  title="Show every test line"
                >
                  <FlaskConical size={13} aria-hidden />
                  <b>{totalQty}</b> test rows
                </button>
                <button
                  type="button"
                  className="dwtr-summary-item dwtr-summary-btn"
                  onClick={() =>
                    setPopup({
                      kind: 'all',
                      title: 'Revenue detail',
                      subtitle: `${fromDisplay} → ${toDisplay} · total ₹${money(grand.totalAmount)}`,
                    })
                  }
                  title="Show revenue detail"
                >
                  <Stethoscope size={13} aria-hidden />
                  <b>&#8377;{money(grand.totalAmount)}</b> total
                </button>
                {filterMeta && <span className="dwtr-summary-meta">{filterMeta}</span>}
              </div>

              {/* selected chips */}
              {(selectedTests.length > 0 || selectedDepts.length > 0) && (
                <div className="dwtr-chips" style={{ marginBottom: 14 }}>
                  {selectedTests.map((t) => (
                    <span key={`t-${t.TestId}`} className="dwtr-chip">
                      <span>{t.Test}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${t.Test}`}
                        onClick={() => removeTest(t.TestId)}
                      >
                        <X size={10} aria-hidden />
                      </button>
                    </span>
                  ))}
                  {selectedDepts.map((d) => (
                    <span key={`d-${d}`} className="dwtr-chip">
                      <span>{d}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${d}`}
                        onClick={() => toggleDept(d)}
                      >
                        <X size={10} aria-hidden />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* one card per department - collapsed by default, click to open */}
              {departmentsOut.map((dept) => {
                const open = Boolean(expandedDepts[dept.name])
                return (
                  <div key={dept.name} className="dwtr-card">
                    <div className="dwtr-card-head">
                      <button
                        type="button"
                        className="dwtr-pill dwtr-pill-btn"
                        onClick={() =>
                          setExpandedDepts((prev) => ({ ...prev, [dept.name]: !open }))
                        }
                        aria-expanded={open}
                        title={open ? 'Collapse' : 'Expand'}
                      >
                        {open ? (
                          <ChevronDown size={15} aria-hidden />
                        ) : (
                          <ChevronRight size={15} aria-hidden />
                        )}
                        <Building2 size={15} aria-hidden />
                        {dept.name}
                      </button>
                      <span className="dwtr-tags">
                        <span className="dwtr-tag dwtr-tag-qty">{dept.deptTotalQty} Qty</span>
                        <span className="dwtr-tag dwtr-tag-amt">
                          &#8377;{money(dept.deptTotalAmount)}
                        </span>
                        <button
                          type="button"
                          className="dwtr-tag dwtr-tag-open"
                          onClick={() =>
                            setPopup({
                              kind: 'dept',
                              title: dept.name,
                              subtitle: `${fromDisplay} → ${toDisplay} · ${dept.deptTotalQty} qty · ₹${money(dept.deptTotalAmount)}`,
                              dept,
                            })
                          }
                          title={`Open ${dept.name} details`}
                        >
                          <ExternalLink size={11} aria-hidden /> Details
                        </button>
                      </span>
                    </div>

                    {open && (
                      <div className="dwtr-scroll">
                        <table className="dwtr-table">
                          <thead>
                            <tr>
                              <th>Particulars</th>
                              <th className="num">Qty</th>
                              <th className="num">Rate</th>
                              <th className="num">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {dept.tests.map((t, i) => (
                              <tr key={`${t.Test}-${i}`}>
                                <td>{t.Test}</td>
                                <td className="num">{t.totalTestCount}</td>
                                <td className="num">{money(t.Rate)}</td>
                                <td className="num">{money(t.totalAmount)}</td>
                              </tr>
                            ))}
                            <tr className="dwtr-sub">
                              <td>Sub Total</td>
                              <td className="num">{dept.deptTotalQty}</td>
                              <td className="num" />
                              <td className="num">&#8377;{money(dept.deptTotalAmount)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}

              {/* agent revenue - who generated the collections in this window */}
              {(agentsLoading || agentSummary.list.length > 0) && (
                <div className="dwtr-agents">
                  <div className="dwtr-agents-head">
                    <span className="dwtr-agents-title">
                      <UserRound size={14} aria-hidden /> Agent Revenue
                      <span className="dwtr-tag dwtr-tag-qty">{agentSummary.total.cases} cases</span>
                      <span className="dwtr-tag dwtr-tag-amt">
                        &#8377;{money(agentSummary.total.paid)} collected
                      </span>
                    </span>
                    <button
                      type="button"
                      className="dwtr-tag dwtr-tag-open"
                      onClick={() =>
                        setPopup({
                          kind: 'all',
                          title: 'Agent revenue summary',
                          subtitle: `${fromDisplay} → ${toDisplay} · ${agentSummary.list.length} agents · ₹${money(agentSummary.total.paid)} collected`,
                        })
                      }
                    >
                      <ExternalLink size={11} aria-hidden /> All records
                    </button>
                  </div>

                  {agentsLoading ? (
                    <p className="dwtr-agents-empty">
                      <Loader2 size={13} className="animate-spin" aria-hidden /> Loading agent revenue…
                    </p>
                  ) : (
                    <div className="dwtr-agent-grid">
                      {agentSummary.list.map(({ agent, totals }) => (
                        <button
                          key={agent.agentId}
                          type="button"
                          className="dwtr-agent-card"
                          onClick={() =>
                            setPopup({
                              kind: 'agent',
                              title: agent.agentName || 'Direct / No agent',
                              subtitle: `${fromDisplay} → ${toDisplay} · ${totals.cases} cases · ₹${money(totals.paid)} collected`,
                              agent,
                            })
                          }
                          title="Open agent records"
                        >
                          <span className="dwtr-agent-name">
                            {agent.agentName || 'Direct / No agent'}
                          </span>
                          <span className="dwtr-agent-paid">&#8377;{money(totals.paid)}</span>
                          <span className="dwtr-agent-meta">
                            <span>{totals.cases} cases</span>
                            <span>Bill &#8377;{money(totals.bill)}</span>
                            {totals.due > 0 && (
                              <span className="dwtr-agent-due">Due &#8377;{money(totals.due)}</span>
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* grand total */}
              <div className="dwtr-grand">
                <span className="dwtr-grand-label">
                  <TestTubes size={17} aria-hidden />
                  Grand Total
                </span>
                <span className="dwtr-grand-value">
                  {grand.totalQty} / &#8377;{money(grand.totalAmount)}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ---- detail popup (closed by default) ---- */}
      {popup && (
        <div
          className="dwtr-overlay"
          onClick={() => setPopup(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="dwtr-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dwtr-modal-head">
              <div className="min-w-0">
                <h3 className="dwtr-modal-title">{popup.title}</h3>
                <p className="dwtr-modal-sub">{popup.subtitle}</p>
              </div>
              <button
                type="button"
                className="dwtr-modal-x"
                onClick={() => setPopup(null)}
                title="Close"
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>

            <div className="dwtr-modal-body">
              {popup.kind === 'dept' && (
                <table className="dwtr-table">
                  <thead>
                    <tr>
                      <th>Particulars</th>
                      <th className="num">Qty</th>
                      <th className="num">Rate</th>
                      <th className="num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {popup.dept.tests.map((t, i) => (
                      <tr key={`p-${t.Test}-${i}`}>
                        <td>
                          {'Department' in t && (t as { Department?: string }).Department ? (
                            <span className="dwtr-modal-dept">
                              {(t as { Department?: string }).Department}
                            </span>
                          ) : null}
                          {t.Test}
                        </td>
                        <td className="num">{t.totalTestCount}</td>
                        <td className="num">{money(t.Rate)}</td>
                        <td className="num">{money(t.totalAmount)}</td>
                      </tr>
                    ))}
                    <tr className="dwtr-sub">
                      <td>Sub Total</td>
                      <td className="num">{popup.dept.deptTotalQty}</td>
                      <td className="num" />
                      <td className="num">&#8377;{money(popup.dept.deptTotalAmount)}</td>
                    </tr>
                  </tbody>
                </table>
              )}

              {popup.kind === 'agent' && (
                <table className="dwtr-table">
                  <thead>
                    <tr>
                      <th>Case No</th>
                      <th>Date</th>
                      <th>Patient</th>
                      <th>Doctor</th>
                      <th>Tests</th>
                      <th className="num">Bill</th>
                      <th className="num">Disc</th>
                      <th className="num">Paid</th>
                      <th className="num">Due</th>
                    </tr>
                  </thead>
                  <tbody>
                    {popup.agent.cases.map((c) => (
                      <tr key={c.CaseId}>
                        <td className="dwtr-modal-mono">{c.CaseNo || c.CaseId}</td>
                        <td>{c.CaseDate ? String(c.CaseDate).slice(0, 10) : '—'}</td>
                        <td>{c.PatientName || '—'}</td>
                        <td>{c.DoctorName || '—'}</td>
                        <td className="dwtr-modal-tests">
                          {(c.tests ?? []).map((t) => t.TestName).filter(Boolean).join(', ') || '—'}
                        </td>
                        <td className="num">{money(c.GrossAmt ?? c.Total)}</td>
                        <td className="num">{money(c.ReceiptDiscount ?? c.DescAmt)}</td>
                        <td className="num">{money(c.ReceiptPaid)}</td>
                        <td className="num">{money(c.Balance)}</td>
                      </tr>
                    ))}
                    {(() => {
                      const t = agentTotals(popup.agent)
                      return (
                        <tr className="dwtr-sub">
                          <td colSpan={5}>Total ({t.cases} cases)</td>
                          <td className="num">{money(t.bill)}</td>
                          <td className="num">{money(t.disc)}</td>
                          <td className="num">{money(t.paid)}</td>
                          <td className="num">{money(t.due)}</td>
                        </tr>
                      )
                    })()}
                  </tbody>
                </table>
              )}

              {popup.kind === 'all' && (
                <>
                  <table className="dwtr-table">
                    <thead>
                      <tr>
                        <th>Department</th>
                        <th>Particulars</th>
                        <th className="num">Qty</th>
                        <th className="num">Rate</th>
                        <th className="num">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {departmentsOut.flatMap((d) =>
                        d.tests.map((t, i) => (
                          <tr key={`all-${d.name}-${t.Test}-${i}`}>
                            <td className="dwtr-modal-dept">{d.name}</td>
                            <td>{t.Test}</td>
                            <td className="num">{t.totalTestCount}</td>
                            <td className="num">{money(t.Rate)}</td>
                            <td className="num">{money(t.totalAmount)}</td>
                          </tr>
                        ))
                      )}
                      <tr className="dwtr-sub">
                        <td colSpan={2}>Grand total</td>
                        <td className="num">{grand.totalQty}</td>
                        <td className="num" />
                        <td className="num">&#8377;{money(grand.totalAmount)}</td>
                      </tr>
                    </tbody>
                  </table>

                  {agentSummary.list.length > 0 && (
                    <table className="dwtr-table" style={{ marginTop: 14 }}>
                      <thead>
                        <tr>
                          <th>Agent</th>
                          <th className="num">Cases</th>
                          <th className="num">Bill</th>
                          <th className="num">Collected</th>
                          <th className="num">Due</th>
                        </tr>
                      </thead>
                      <tbody>
                        {agentSummary.list.map(({ agent, totals }) => (
                          <tr key={`sum-${agent.agentId}`}>
                            <td>{agent.agentName || 'Direct / No agent'}</td>
                            <td className="num">{totals.cases}</td>
                            <td className="num">{money(totals.bill)}</td>
                            <td className="num">{money(totals.paid)}</td>
                            <td className="num">{money(totals.due)}</td>
                          </tr>
                        ))}
                        <tr className="dwtr-sub">
                          <td>Total</td>
                          <td className="num">{agentSummary.total.cases}</td>
                          <td className="num">{money(agentSummary.total.bill)}</td>
                          <td className="num">{money(agentSummary.total.paid)}</td>
                          <td className="num" />
                        </tr>
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>

            <div className="dwtr-modal-foot">
              <button type="button" className="dwtr-btn dwtr-btn-ghost" onClick={() => setPopup(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
