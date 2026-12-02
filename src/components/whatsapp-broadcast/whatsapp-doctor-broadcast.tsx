"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import "./cyberBroadcastHUD.css";
import { getFestivalsForYear } from "./doctor-festivals";

// ---------------------------------------------------------------------------
// Types (mirror the API payloads)
// ---------------------------------------------------------------------------

interface BroadcastUser {
  name?: string | null;
}

interface HospitalLite {
  id: string | number;
  name: string;
  logo_url?: string | null;
}

interface DoctorBroadcastProps {
  user: BroadcastUser | null;
  hospital: HospitalLite | null;
}

interface TemplateOption {
  key: string;
  name: string;
  category: string;
  language: string;
  messageText: string;
}

interface DoctorContact {
  id: string;
  doctor_id: string;
  name: string;
  phone: string;
  email: string;
  qualification: string;
  speciality: string;
  speciality_id: number | null;
  status: string;
  category: string;
  practice_types: string[];
}

interface DoctorCounts {
  all: number;
  active: number;
  opd: number;
  ipd: number;
  diagnostic: number;
  telemedicine: number;
  rmo: number;
  camping: number;
  test_numbers: number;
}

interface SpecialityOption {
  speciality_id: number;
  speciality: string | null;
}

interface Campaign {
  id: number;
  name: string;
  campaign_type: string;
  target_group: string;
  description: string;
  template_key: string;
  template_name: string;
  status: string;
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  festival_name: string | null;
  banner_url: string | null;
  variables: Record<string, string>;
  is_scheduled: boolean;
  scheduled_at: string | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface Banner {
  id: string;
  name: string;
  image: string;
  category: string;
  is_active: boolean;
  created_at?: string;
}

interface Festival {
  date: string;
  name: string;
  emoji: string;
  category: string;
  banner: string;
}

// ---------------------------------------------------------------------------
// Festival calendar (Indian festivals + health observances, dynamic per year)
// ---------------------------------------------------------------------------

/** Flatten the shared doctor-festival library for whichever year is on screen. */
function festivalsForYear(year: number): Festival[] {
  return getFestivalsForYear(year).map((f) => ({
    date: f.date,
    name: f.title,
    emoji: f.emoji,
    category: f.category,
    banner: f.banner,
  }));
}

const CALENDAR_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: "all", label: "All Events" },
  { key: "Festival", label: "Festivals" },
  { key: "Health", label: "Health Days" },
  { key: "National", label: "National Days" },
  { key: "Holiday", label: "Holidays" },
];

/**
 * The labelled festival presets for the Banner Hub. Mirrors the legacy
 * `PRESET_BANNERS_LIST`; stock Cloudinary/Unsplash URLs so the section is never
 * empty before a tenant uploads anything.
 */
const PRESET_BANNERS: Array<{ name: string; image: string }> = [
  { name: "🌺 Shubho Mahalaya", image: "https://images.unsplash.com/photo-1601662528567-526cd06f6582?w=1000" },
  { name: "🪔 Durga Puja Sharadiya", image: "https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1000" },
  { name: "🪔 Diwali & Deepavali", image: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1000" },
  { name: "🌙 Eid Mubarak", image: "https://images.unsplash.com/photo-1564769625905-50e93615e769?w=1000" },
  { name: "🎄 Merry Christmas", image: "https://images.unsplash.com/photo-1512389142860-9c449e58a543?w=1000" },
  { name: "🎆 Happy New Year", image: "https://images.unsplash.com/photo-1467810563316-b5476525c0f9?w=1000" },
  { name: "🇮🇳 Independence Day", image: "https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1000" },
  { name: "🇮🇳 Republic Day", image: "https://images.unsplash.com/photo-1597058712635-3182d1eacc1e?w=1000" },
  { name: "🩺 Free Health Checkup Camp", image: "https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=1000" },
  { name: "👨‍⚕️ Specialist Doctor OPD", image: "https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=1000" },
  { name: "🧪 Diagnostics & Pathology Test", image: "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=1000" },
];

const DEFAULT_GLOBAL_BANNER = "https://images.unsplash.com/photo-1579684385127-1ef15d508118?w=800";

/**
 * The doctor loadout pools — mirrors the legacy "Targeted Doctor Loadout
 * Pool" pills and the keys `/api/campaigns/doctor-contacts` understands.
 */
const DOCTOR_TYPE_OPTIONS: Array<{ key: string; label: string; desc: string }> = [
  { key: "all", label: "🌟 All Doctors", desc: "Every doctor in the verified directory" },
  { key: "active", label: "🟢 Active Doctors", desc: "Only currently active doctors" },
  { key: "opd", label: "🩺 OPD Doctors", desc: "Doctors on the OPD roster" },
  { key: "ipd", label: "🏥 IPD / Indoor", desc: "Indoor & ward consultants" },
  { key: "diagnostic", label: "🧪 Diagnostic", desc: "Diagnostics & pathology" },
  { key: "telemedicine", label: "📱 Telemedicine", desc: "Remote consultation doctors" },
  { key: "rmo", label: "👨‍⚕️ RMO", desc: "Resident medical officers" },
  { key: "camping", label: "🏕️ Health Camp", desc: "Health camp deployments" },
  { key: "test_numbers", label: "🧪 Test Numbers", desc: "Internal test handsets" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtTimeAgo(iso?: string | null): string {
  if (!iso) return "—";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function statusClass(status?: string | null): string {
  switch ((status || "").toLowerCase()) {
    case "completed":
    case "sent":
    case "active":
      return "ok";
    case "scheduled":
    case "pending":
    case "sending":
      return "warn";
    case "failed":
    case "error":
      return "err";
    default:
      return "";
  }
}

/** Human label for a stored `target_group` (legacy rows used bare keys or `doctors_*`). */
function audienceLabel(key: string): string {
  const bare = key.startsWith("doctors_") ? key.slice("doctors_".length) : key;
  const option = DOCTOR_TYPE_OPTIONS.find((o) => o.key === bare);
  if (option) return option.label.replace(/^[^\s]+\s/, "");
  return key || "All Doctors";
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function toIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getSlots(text: string): string[] {
  const matches = text.match(/\{\{[^{}]+\}\}|\{[^{}]+\}/g) || [];
  return Array.from(new Set(matches));
}

function renderPreview(text: string, variables: Record<string, string>): string {
  let out = text;
  for (const [slot, value] of Object.entries(variables)) {
    out = out.split(slot).join(value || slot);
  }
  return out;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type ExportFormat = "excel" | "word" | "pdf";

/**
 * Exports the loaded audience without pulling in a spreadsheet library.
 *
 * Excel and Word both open an HTML table natively, so the file is an HTML
 * document with the right MIME type and extension; PDF is delegated to the
 * browser's own print-to-PDF, which needs no dependency at all.
 */
function exportAudience(rows: DoctorContact[], hospitalName: string, format: ExportFormat) {
  const title = `${hospitalName} — Doctor Broadcast Audience`;
  const body = rows
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td><td>${r.name}</td><td>${r.phone}</td><td>${r.speciality}</td>` +
        `<td>${r.qualification}</td><td>${r.status}</td></tr>`
    )
    .join("");
  const table =
    `<table border="1"><tr><th>S.No</th><th>Doctor</th><th>Phone</th><th>Speciality</th>` +
    `<th>Qualification</th><th>Status</th></tr>${body}</table>`;

  if (format === "pdf") {
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(
      `<html><head><title>${title}</title></head><body><h2>${title}</h2>${table}` +
        `<script>window.onload=function(){window.print()}<\/script></body></html>`
    );
    win.document.close();
    return;
  }

  const isExcel = format === "excel";
  const html =
    `<html xmlns:o="urn:schemas-microsoft-com:office:office" ` +
    (isExcel ? `xmlns:x="urn:schemas-microsoft-com:office:excel"` : `xmlns:w="urn:schemas-microsoft-com:office:word"`) +
    `><head><meta charset="utf-8"></head><body><h2>${title}</h2>${table}</body></html>`;
  const blob = new Blob([html], { type: isExcel ? "application/vnd.ms-excel" : "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = isExcel ? "broadcast-audience.xls" : "broadcast-audience.doc";
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Doctor Broadcast Hub
// ---------------------------------------------------------------------------

type MainView = "scheduler" | "wizard" | "history" | "banners";

export default function WhatsAppDoctorBroadcast({ user, hospital }: DoctorBroadcastProps) {
  const [view, setView] = useState<MainView>("scheduler");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const [doctorCampaigns, setDoctorCampaigns] = useState<Campaign[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyStatus, setHistoryStatus] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [templates, setTemplates] = useState<TemplateOption[]>([]);

  /** Unfiltered loadout counts + speciality list, fetched once for the pills. */
  const [doctorCounts, setDoctorCounts] = useState<DoctorCounts | null>(null);
  const [specialities, setSpecialities] = useState<SpecialityOption[]>([]);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [globalBannerUrl, setGlobalBannerUrl] = useState("");
  const [globalDraftUrl, setGlobalDraftUrl] = useState("");
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [bannerSearch, setBannerSearch] = useState("");

  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [monthOffset, setMonthOffset] = useState(0);
  const [calCategory, setCalCategory] = useState("all");
  /** Festival Cards Deck filters — the legacy deck keeps these separate. */
  const [deckSearch, setDeckSearch] = useState("");
  const [deckCategory, setDeckCategory] = useState("All");
  const [scheduleModal, setScheduleModal] = useState(false);
  /** Festival the dialog was opened for, so it can name the broadcast. */
  const [scheduleTitle, setScheduleTitle] = useState<string>("");
  /** Banner artwork for the festival the dialog was opened for. */
  const [scheduleBanner, setScheduleBanner] = useState<string>("");
  const [wizardMediaUrl, setWizardMediaUrl] = useState<string>("");

  const galleryInputRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setNotice({ type, msg });
    window.setTimeout(() => setNotice(null), 4200);
  }, []);

  // ------------------------------------------------------------------
  // Data fetching
  // ------------------------------------------------------------------

  const fetchCampaigns = useCallback(async () => {
    const params = new URLSearchParams();
    if (historyStatus) params.set("status", historyStatus);
    if (historySearch) params.set("search", historySearch);
    params.set("limit", "100");
    const data = await fetchJson<{ campaigns: Campaign[] }>(`/api/campaigns?${params.toString()}`);
    if (!data) return;
    // The API serves every campaign type for the tenant; only doctor
    // broadcasts belong on this screen (same rule the legacy page used).
    setDoctorCampaigns(
      (data.campaigns || []).filter(
        (c) => c.campaign_type === "doctor" || (c.target_group || "").startsWith("doctor")
      )
    );
  }, [historyStatus, historySearch]);

  const fetchTemplates = useCallback(async () => {
    const data = await fetchJson<{
      data: Array<{ templateKey: string; templateName: string; templateCategory: string; language: string; messageText: string }>;
    }>("/api/whatsapp-settings/templates");
    if (!data) return;
    setTemplates(
      (data.data || []).map((t) => ({
        key: t.templateKey,
        name: t.templateName,
        category: t.templateCategory,
        language: t.language,
        messageText: t.messageText,
      }))
    );
  }, []);

  const fetchBanners = useCallback(async () => {
    const gallery = await fetchJson<{ banners: Banner[] }>("/api/campaigns/gallery");
    if (gallery) setBanners(gallery.banners || []);
    const g = await fetchJson<{ banner: { banner_url: string; banner_title: string } }>(
      "/api/campaigns/global-banner"
    );
    if (g?.banner) {
      setGlobalBannerUrl(g.banner.banner_url || "");
      setGlobalDraftUrl(g.banner.banner_url || "");
    }
  }, []);

  /**
   * Pill counts must be the *unfiltered* totals, so this runs once with no
   * query params; the per-filter recipient fetches inside the wizard and the
   * schedule dialog deliberately do not overwrite these.
   */
  const fetchDoctorAudience = useCallback(async () => {
    const [countsRes, specRes] = await Promise.all([
      fetchJson<{ counts: DoctorCounts }>("/api/campaigns/doctor-contacts"),
      fetchJson<{ data: SpecialityOption[] }>("/api/campaigns/doctor-specialities"),
    ]);
    if (countsRes?.counts) setDoctorCounts(countsRes.counts);
    if (specRes?.data) setSpecialities(specRes.data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await Promise.all([fetchCampaigns(), fetchTemplates(), fetchBanners(), fetchDoctorAudience()]);
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchCampaigns, fetchTemplates, fetchBanners, fetchDoctorAudience]);

  // ------------------------------------------------------------------
  // Derived data
  // ------------------------------------------------------------------

  /** Client-side pagination over the doctor-only campaign list (legacy parity). */
  const historyTotal = doctorCampaigns.length;
  const HISTORY_PAGE_SIZE = 20;
  const campaigns = useMemo(
    () => doctorCampaigns.slice((historyPage - 1) * HISTORY_PAGE_SIZE, historyPage * HISTORY_PAGE_SIZE),
    [doctorCampaigns, historyPage]
  );

  const scheduledCampaigns = useMemo(
    () => doctorCampaigns.filter((c) => (c.status || "").toLowerCase() === "scheduled"),
    [doctorCampaigns]
  );

  const stats = useMemo(() => {
    const totalMessages = doctorCampaigns.reduce((sum, c) => sum + (c.recipient_count || 0), 0);
    const delivered = doctorCampaigns.reduce((sum, c) => sum + (c.sent_count || 0), 0);
    const failed = doctorCampaigns.reduce((sum, c) => sum + (c.failed_count || 0), 0);
    return { totalMessages, delivered, failed };
  }, [doctorCampaigns]);

  const calDate = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return d;
  }, [monthOffset]);

  const calendarCells = useMemo(() => {
    const year = calDate.getFullYear();
    const month = calDate.getMonth();
    const startDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startDay; i += 1) cells.push({ day: null, iso: null });
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, iso: toIso(new Date(year, month, d)) });
    }
    return cells;
  }, [calDate]);

  /** All festivals for the calendar year on screen, from the shared library. */
  const yearFestivals = useMemo(() => festivalsForYear(calDate.getFullYear()), [calDate]);

  const visibleFestivals = useMemo(
    () =>
      calCategory === "all"
        ? yearFestivals
        : yearFestivals.filter((f) => f.category === calCategory),
    [yearFestivals, calCategory]
  );

  const upcomingFestivals = useMemo(() => {
    const year = new Date().getFullYear();
    const today = todayIso();
    return [...festivalsForYear(year), ...festivalsForYear(year + 1)]
      .filter((f) => f.date >= today)
      .slice(0, 8);
  }, []);

  /** Festival deck: searched + category-filtered cards for the visible year. */
  const deckFestivals = useMemo(() => {
    const q = deckSearch.trim().toLowerCase();
    return yearFestivals.filter((f) => {
      if (deckCategory !== "All" && f.category !== deckCategory) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
    });
  }, [yearFestivals, deckCategory, deckSearch]);

  /** Days until a festival — drives the Passed / Today / Upcoming badge. */
  const daysUntil = useCallback((iso: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${iso}T00:00:00`);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }, []);

  const uploads = useMemo(() => banners.filter((b) => !b.id.startsWith("preset_")), [banners]);

  const filteredUploads = useMemo(() => {
    const q = bannerSearch.trim().toLowerCase();
    if (!q) return uploads;
    return uploads.filter((b) => b.name.toLowerCase().includes(q));
  }, [uploads, bannerSearch]);

  const activeGlobalUrl = globalBannerUrl || DEFAULT_GLOBAL_BANNER;

  // ------------------------------------------------------------------
  // Actions
  // ------------------------------------------------------------------

  const handleDelete = async (id: number) => {
    if (!window.confirm("Delete this campaign?")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/campaigns/${id}`, { method: "DELETE" });
      if (res.ok) {
        setDoctorCampaigns((prev) => prev.filter((c) => c.id !== id));
        notify("ok", "Campaign deleted");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleTrigger = async (id: number) => {
    const res = await fetch(`/api/campaigns/${id}/trigger`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    if (res.ok) {
      await fetchCampaigns();
      notify("ok", data.message || "Campaign triggered");
    } else {
      notify("err", data.message || "Failed to trigger campaign");
    }
  };

  const handleBulkUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingGallery(true);
    let saved = 0;
    try {
      for (const file of Array.from(files)) {
        const name = file.name.replace(/\.[^.]+$/, "");
        const fd = new FormData();
        fd.append("file", file);
        fd.append("name", name);
        const uploadRes = await fetch("/api/campaigns/upload-banner", { method: "POST", body: fd });
        const uploadData = (await uploadRes.json().catch(() => ({}))) as { url?: string; message?: string };
        if (!uploadRes.ok || !uploadData.url) continue;
        const reg = await fetch("/api/campaigns/gallery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, image: uploadData.url, category: "uploads" }),
        });
        if (reg.ok) saved += 1;
      }
      if (saved > 0) {
        await fetchBanners();
        notify("ok", `${saved} banner(s) uploaded to Cloudinary`);
      } else {
        notify("err", "No banners were uploaded");
      }
    } finally {
      setUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const handleDeleteBanner = async (id: string) => {
    if (!window.confirm("Delete this banner from the gallery?")) return;
    const res = await fetch(`/api/campaigns/gallery/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      await fetchBanners();
      notify("ok", "Banner deleted");
    } else {
      notify("err", "Failed to delete banner");
    }
  };

  const handleSaveGlobalBanner = async (url?: string) => {
    const target = (url ?? globalDraftUrl).trim();
    if (!target) {
      notify("err", "Enter a banner URL first");
      return;
    }
    setSavingGlobal(true);
    try {
      const res = await fetch("/api/campaigns/global-banner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: target, name: "Global Broadcast Banner" }),
      });
      if (res.ok) {
        setGlobalBannerUrl(target);
        setGlobalDraftUrl(target);
        notify("ok", "Global banner saved");
      } else {
        notify("err", "Failed to save global banner");
      }
    } finally {
      setSavingGlobal(false);
    }
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify("ok", "Banner URL copied");
    } catch {
      notify("err", "Could not copy URL");
    }
  };

  const handleUseInWizard = (url: string) => {
    setWizardMediaUrl(url);
    setView("wizard");
  };

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------

  return (
    <div className="cyber-hud-wrapper">
      <div className="cyber-hud-content">
        <div className="cyber-hud-header hud-corner-bracket cyber-bc-hud-header">
          <div className="cyber-bc-hud-top">
            <div className="cyber-bc-hud-left">
              <div className="cyber-bc-hud-pills">
                <span className="cyber-mode-pill active">
                  <span className="hud-beacon" />
                  <span>🩺 Doctor Festival &amp; Broadcast Hub</span>
                </span>
                <Link className="cyber-mode-pill" title="Switch to Patient Broadcast Hub" href="/whatsapp-broadcast">
                  <span>👥</span> Switch to Patient Broadcast ➔
                </Link>
                <span className="cyber-bc-sys-badge">SYSTEM: READY • META API 2026</span>
                {user?.name && <span className="cyber-bc-sys-badge">👤 {user.name}</span>}
              </div>
              <h2 className="cyber-title">Doctor Broadcast &amp; Festival Automation Hub</h2>
              <p className="cyber-subtitle">
                Targeted WhatsApp greetings &amp; bulk broadcasts to the verified doctor directory — festival wishes,
                OPD/IPD announcements and department-wise campaigns.
              </p>
            </div>
            <div className="cyber-bc-hud-tabs">
              <button
                type="button"
                className={`hud-nav-tab ${view === "scheduler" ? "active-scheduler" : ""}`}
                onClick={() => setView("scheduler")}
              >
                📅 Doctor Post Scheduler
              </button>
              <button
                type="button"
                className={`hud-nav-tab ${view === "wizard" ? "active-wizard" : ""}`}
                onClick={() => setView("wizard")}
              >
                ➕ Doctor Broadcast Wizard
              </button>
              <button
                type="button"
                className={`hud-nav-tab ${view === "history" ? "active-history" : ""}`}
                onClick={() => setView("history")}
              >
                📊 Doctor Logs ({historyTotal})
              </button>
              <button
                type="button"
                className={`hud-nav-tab ${view === "banners" ? "active-banner" : ""}`}
                onClick={() => setView("banners")}
              >
                🖼️ Banner Hub
              </button>
            </div>
          </div>
        </div>

        {notice && <div className={`cyber-bc-notice ${notice.type}`}>{notice.msg}</div>}

        {loading ? (
          <div className="cyber-bc-loading">Loading broadcast data…</div>
        ) : (
          <div className="cyber-bc-stack">
            {/* ================= VIEW 1: SCHEDULER & FESTIVE CALENDAR ================= */}
            {view === "scheduler" && (
              <>
                {scheduledCampaigns.length > 0 && (
                  <div className="cyber-bc-queue-banner">
                    <div className="cyber-bc-queue-banner-left">
                      <span className="hud-beacon" />
                      <span>
                        <strong>{scheduledCampaigns.length}</strong> doctor broadcast
                        {scheduledCampaigns.length === 1 ? "" : "s"} queued
                      </span>
                    </div>
                    <div className="cyber-bc-queue-banner-chips">
                      {scheduledCampaigns.slice(0, 4).map((c) => (
                        <span key={c.id} className="cyber-bc-queue-chip" title={c.name}>
                          🕐 {c.scheduled_date} {c.scheduled_time || ""} · {c.name}
                        </span>
                      ))}
                      {scheduledCampaigns.length > 4 && (
                        <span className="cyber-bc-queue-chip">+{scheduledCampaigns.length - 4} more</span>
                      )}
                    </div>
                    <button type="button" className="cyber-bc-btn tiny ghost" onClick={() => setView("history")}>
                      View queue →
                    </button>
                  </div>
                )}
                <div className="cyber-bc-columns">
                <div className="cyber-bc-panel">
                  <div className="cyber-bc-panel-head">
                    <div>
                      <h3>
                        🗓️{" "}
                        {calDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                      </h3>
                      <p className="cyber-bc-panel-sub">
                        Plan festive &amp; health-campaign greetings across the month. Click a day to inspect it.
                      </p>
                    </div>
                    <div className="cyber-bc-cal-toolbar">
                      <button
                        type="button"
                        className="cyber-bc-btn tiny ghost"
                        onClick={() => setMonthOffset((m) => m - 1)}
                      >
                        ← Prev
                      </button>
                      <button type="button" className="cyber-bc-btn tiny ghost" onClick={() => setMonthOffset(0)}>
                        Today
                      </button>
                      <button
                        type="button"
                        className="cyber-bc-btn tiny ghost"
                        onClick={() => setMonthOffset((m) => m + 1)}
                      >
                        Next →
                      </button>
                    </div>
                  </div>

                  <div className="cyber-bc-year-pills">
                    {[2025, 2026, 2027, 2028, 2029].map((year) => (
                      <button
                        key={year}
                        type="button"
                        className={`cyber-bc-year-pill ${calDate.getFullYear() === year ? "active" : ""}`}
                        onClick={() => setMonthOffset((year - new Date().getFullYear()) * 12)}
                      >
                        {year}
                      </button>
                    ))}
                    <button type="button" className="cyber-bc-btn tiny" onClick={() => setView("wizard")}>
                      ➕ Add Custom Post
                    </button>
                  </div>

                  <div className="cyber-bc-cat-pills">
                    {CALENDAR_CATEGORIES.map((cat) => (
                      <button
                        key={cat.key}
                        type="button"
                        className={`cyber-bc-chip ${calCategory === cat.key ? "active" : ""}`}
                        onClick={() => setCalCategory(cat.key)}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="cyber-bc-calendar">
                    <div className="cyber-bc-cal-header">
                      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </div>
                    <div className="cyber-bc-cal-body">
                      {calendarCells.map((cell, idx) => {
                        const dayFestivals = cell.iso
                          ? visibleFestivals.filter((f) => f.date === cell.iso)
                          : [];
                        const dayCampaigns = cell.iso
                          ? scheduledCampaigns.filter((c) => c.scheduled_date?.startsWith(cell.iso as string))
                          : [];
                        const isToday = cell.iso === todayIso();
                        return (
                          <div
                            key={idx}
                            className={[
                              "cyber-bc-cal-cell",
                              dayFestivals.length ? "festival" : "",
                              isToday ? "today" : "",
                              cell.iso === selectedDate ? "selected" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <div className="cyber-bc-cal-cell-top">
                              <button
                                type="button"
                                className="cyber-bc-cal-day"
                                disabled={!cell.iso}
                                onClick={() => cell.iso && setSelectedDate(cell.iso)}
                              >
                                {cell.day}
                              </button>
                              {cell.iso && (
                                <button
                                  type="button"
                                  className="cyber-bc-cal-add"
                                  title="Schedule a broadcast"
                                  onClick={() => {
                                    setSelectedDate(cell.iso as string);
                                    setScheduleTitle("");
                                    setScheduleBanner("");
                                    setScheduleModal(true);
                                  }}
                                >
                                  +
                                </button>
                              )}
                            </div>
                            {dayFestivals.map((f) => (
                              <button
                                key={f.date + f.name}
                                type="button"
                                className="cyber-bc-cal-fest"
                                title={`Schedule ${f.name}`}
                                onClick={() => {
                                  setSelectedDate(f.date);
                                  setScheduleTitle(f.name);
                                  setScheduleBanner(f.banner);
                                  setScheduleModal(true);
                                }}
                              >
                                {f.emoji} {f.name}
                              </button>
                            ))}
                            {dayCampaigns.slice(0, 2).map((c) => (
                              <span key={c.id} className="cyber-bc-cal-sched" title={c.name}>
                                {c.scheduled_time || "—"} {c.name}
                              </span>
                            ))}
                            {dayCampaigns.length > 2 && (
                              <span className="cyber-bc-cal-more">+{dayCampaigns.length - 2} more</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="cyber-bc-cal-foot">
                    <span>💡 Tip: click any festival chip to schedule a greeting for that day.</span>
                    <span className="cyber-bc-status ok">Active Meta API Connection</span>
                  </div>
                </div>

                <div className="cyber-bc-col-side">
                  <div className="cyber-bc-flagship">
                    <span className="cyber-bc-flagship-badge">⭐ FLAGSHIP CAMPAIGN</span>
                    <h3>🩺 National Doctors&apos; Day</h3>
                    <p>
                      Honour the doctors who keep the hospital running — send a personalised wish to the whole
                      verified directory on 1 July.
                    </p>
                    <div className="cyber-bc-flagship-meta">
                      <span>📅 1 July</span>
                      <span>👥 {doctorCounts?.all ?? "—"} doctors</span>
                    </div>
                    <button
                      type="button"
                      className="cyber-bc-btn"
                      onClick={() => {
                        setSelectedDate(`${new Date().getFullYear()}-07-01`);
                        setScheduleTitle("National Doctors' Day");
                        setScheduleBanner("https://images.unsplash.com/photo-1629909613654-28e377c37b09?w=1000");
                        setScheduleModal(true);
                      }}
                    >
                      🎯 Plan Doctors&apos; Day Broadcast
                    </button>
                  </div>

                  <div className="cyber-bc-panel">
                    <div className="cyber-bc-panel-head">
                      <div>
                        <h3>⚡ Quick Doctor Scheduler</h3>
                        <p className="cyber-bc-panel-sub">Upcoming festivals &amp; observances for the doctor panel.</p>
                      </div>
                      <span className="cyber-bc-status warn">Trending</span>
                    </div>
                    <div className="cyber-bc-quick-list">
                      {upcomingFestivals.length === 0 && <div className="cyber-bc-empty">No upcoming festivals.</div>}
                      {upcomingFestivals.map((f) => (
                        <div key={f.date} className="cyber-bc-quick-row">
                          <span className="cyber-bc-quick-emoji">{f.emoji}</span>
                          <div className="cyber-bc-quick-info">
                            <span className="cyber-bc-quick-name">{f.name}</span>
                            <span className="cyber-bc-quick-date">
                              {new Date(`${f.date}T00:00:00`).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny"
                            onClick={() => {
                              setSelectedDate(f.date);
                              setScheduleTitle(f.name);
                              setScheduleBanner(f.banner);
                              setScheduleModal(true);
                            }}
                          >
                            Schedule
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="cyber-bc-panel">
                    <div className="cyber-bc-panel-head">
                      <div>
                        <h3>⏰ Scheduled Broadcasts Queue</h3>
                        <p className="cyber-bc-panel-sub">Campaigns waiting for their send time.</p>
                      </div>
                      <button type="button" className="cyber-bc-btn tiny ghost" onClick={() => fetchCampaigns()}>
                        🔄 Refresh
                      </button>
                    </div>
                    {scheduledCampaigns.length === 0 ? (
                      <div className="cyber-bc-empty">Nothing scheduled yet.</div>
                    ) : (
                      <div className="cyber-bc-campaign-list">
                        {scheduledCampaigns.map((c) => (
                          <div key={c.id} className="cyber-bc-campaign-card">
                            <div className="cyber-bc-campaign-info">
                              <div className="cyber-bc-campaign-name">{c.name}</div>
                              <div className="cyber-bc-campaign-meta">
                                🕐 {c.scheduled_date} {c.scheduled_time || ""} · 👥 {audienceLabel(c.target_group)} ·{" "}
                                {c.recipient_count} recipients
                              </div>
                            </div>
                            <div className="cyber-bc-campaign-actions">
                              <span className={`cyber-bc-status ${statusClass(c.status)}`}>{c.status}</span>
                              <button type="button" className="cyber-bc-btn tiny" onClick={() => handleTrigger(c.id)}>
                                ▶ Run Now
                              </button>
                              <button
                                type="button"
                                className="cyber-bc-btn tiny danger"
                                onClick={() => handleDelete(c.id)}
                                disabled={deletingId === c.id}
                              >
                                🗑
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                </div>

                {/* ============== FESTIVAL CARDS DECK (doctor hub) ============== */}
                <div className="cyber-bc-panel cyber-bc-deck">
                  <div className="cyber-bc-panel-head">
                    <div>
                      <h3>🎉 Festival Cards Deck</h3>
                      <p className="cyber-bc-panel-sub">
                        {deckFestivals.length} festival &amp; observance cards for {calDate.getFullYear()} — wish the
                        doctor panel or schedule a broadcast in one click.
                      </p>
                    </div>
                    <input
                      type="search"
                      className="cyber-bc-input"
                      placeholder="Search festivals…"
                      value={deckSearch}
                      onChange={(e) => setDeckSearch(e.target.value)}
                    />
                  </div>

                  <div className="cyber-bc-cat-pills">
                    {["All", "Festival", "Health", "National", "Holiday"].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`cyber-bc-chip ${deckCategory === cat ? "active" : ""}`}
                        onClick={() => setDeckCategory(cat)}
                      >
                        {cat === "All" ? "🎯 All Cards" : cat}
                      </button>
                    ))}
                  </div>

                  <div className="cyber-bc-festival-grid">
                    {deckFestivals.length === 0 && (
                      <div className="cyber-bc-empty">No festivals match this filter.</div>
                    )}
                    {deckFestivals.map((f) => {
                      const delta = daysUntil(f.date);
                      return (
                        <article key={f.date + f.name} className="cyber-bc-festival-card">
                          <div className="cyber-bc-festival-img">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={f.banner} alt={f.name} loading="lazy" />
                            <span className={`cyber-bc-festival-badge ${f.category.toLowerCase()}`}>
                              {f.category}
                            </span>
                            <span
                              className={`cyber-bc-festival-status ${
                                delta < 0 ? "passed" : delta === 0 ? "today" : "upcoming"
                              }`}
                            >
                              {delta < 0 ? "Passed" : delta === 0 ? "Today!" : "Upcoming"}
                            </span>
                          </div>
                          <div className="cyber-bc-festival-body">
                            <h4>
                              {f.emoji} {f.name}
                            </h4>
                            <p className="cyber-bc-festival-date">
                              {new Date(`${f.date}T00:00:00`).toLocaleDateString("en-IN", {
                                weekday: "short",
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                            <p className="cyber-bc-festival-target">
                              🎯 Target: <strong>{doctorCounts?.all ?? "—"}</strong> verified doctors
                            </p>
                            <div className="cyber-bc-festival-actions">
                              <button
                                type="button"
                                className="cyber-bc-btn tiny ghost"
                                onClick={() => {
                                  setSelectedDate(f.date);
                                  setScheduleTitle(f.name);
                                  setScheduleBanner(f.banner);
                                  setScheduleModal(true);
                                }}
                              >
                                💌 Wish
                              </button>
                              <button
                                type="button"
                                className="cyber-bc-btn tiny"
                                onClick={() => {
                                  setSelectedDate(f.date);
                                  setScheduleTitle(f.name);
                                  setScheduleBanner(f.banner);
                                  setScheduleModal(true);
                                }}
                              >
                                📅 Schedule
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* ================= VIEW 2: CAMPAIGN WIZARD ================= */}
            {view === "wizard" && (
              <CampaignWizard
                templates={templates}
                hospital={hospital}
                defaultDate={selectedDate}
                presets={PRESET_BANNERS}
                initialMediaUrl={wizardMediaUrl}
                doctorCounts={doctorCounts}
                specialities={specialities}
                onCreated={(msg) => {
                  setWizardMediaUrl("");
                  notify("ok", msg);
                  fetchCampaigns();
                  setView("history");
                }}
              />
            )}

            {/* ================= VIEW 3: BROADCAST LOGS & HISTORY ================= */}
            {view === "history" && (
              <div className="cyber-bc-stack">
                <div className="cyber-bc-stats">
                  <div className="cyber-bc-stat-card accent-primary">
                    <span className="cyber-bc-stat-label">Total Campaigns</span>
                    <span className="cyber-bc-stat-value">{historyTotal}</span>
                    <span className="cyber-bc-stat-sub">Doctor campaigns launched</span>
                  </div>
                  <div className="cyber-bc-stat-card accent-cyan">
                    <span className="cyber-bc-stat-label">Total Messages</span>
                    <span className="cyber-bc-stat-value">{stats.totalMessages}</span>
                    <span className="cyber-bc-stat-sub">Doctors targeted</span>
                  </div>
                  <div className="cyber-bc-stat-card accent-emerald">
                    <span className="cyber-bc-stat-label">Delivered</span>
                    <span className="cyber-bc-stat-value">{stats.delivered}</span>
                    <span className="cyber-bc-stat-sub">Successful sends</span>
                  </div>
                  <div className="cyber-bc-stat-card accent-amber">
                    <span className="cyber-bc-stat-label">Scheduled Queue</span>
                    <span className="cyber-bc-stat-value">{scheduledCampaigns.length}</span>
                    <span className="cyber-bc-stat-sub">Awaiting send time</span>
                  </div>
                </div>

                <div className="cyber-bc-panel">
                  <div className="cyber-bc-panel-head">
                    <h3>📊 Doctor Broadcast Logs &amp; Results</h3>
                    <div className="cyber-bc-filters">
                      <input
                        type="search"
                        placeholder="Search campaigns…"
                        value={historySearch}
                        onChange={(e) => {
                          setHistorySearch(e.target.value);
                          setHistoryPage(1);
                        }}
                        className="cyber-bc-input"
                      />
                      <select
                        value={historyStatus}
                        onChange={(e) => {
                          setHistoryStatus(e.target.value);
                          setHistoryPage(1);
                        }}
                        className="cyber-bc-select"
                      >
                        <option value="">All statuses</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="pending">Pending</option>
                        <option value="failed">Failed</option>
                      </select>
                      <button type="button" className="cyber-bc-btn ghost tiny" onClick={() => fetchCampaigns()}>
                        🔄 Refresh
                      </button>
                    </div>
                  </div>

                  <div className="cyber-bc-table-wrap">
                    <table className="cyber-bc-table">
                      <thead>
                        <tr>
                          <th>Campaign</th>
                          <th>Doctor Loadout</th>
                          <th>Doctors</th>
                          <th>Sent</th>
                          <th>Failed</th>
                          <th>Status</th>
                          <th>Scheduled</th>
                          <th>Created</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {campaigns.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="cyber-bc-empty">
                              No campaigns found.
                            </td>
                          </tr>
                        ) : (
                          campaigns.map((c) => (
                            <tr key={c.id}>
                              <td>
                                <div className="cyber-bc-table-primary">{c.name}</div>
                                <div className="cyber-bc-table-sub">{c.template_name || "—"}</div>
                              </td>
                              <td>{audienceLabel(c.target_group)}</td>
                              <td>{c.recipient_count}</td>
                              <td>{c.sent_count}</td>
                              <td>{c.failed_count}</td>
                              <td>
                                <span className={`cyber-bc-status ${statusClass(c.status)}`}>{c.status}</span>
                              </td>
                              <td>
                                {c.scheduled_date
                                  ? `${c.scheduled_date}${c.scheduled_time ? ` ${c.scheduled_time}` : ""}`
                                  : "—"}
                              </td>
                              <td>{fmtTimeAgo(c.created_at)}</td>
                              <td className="cyber-bc-table-actions">
                                {["scheduled", "pending", "failed"].includes((c.status || "").toLowerCase()) && (
                                  <button
                                    type="button"
                                    className="cyber-bc-btn tiny"
                                    onClick={() => handleTrigger(c.id)}
                                  >
                                    Send
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="cyber-bc-btn tiny danger"
                                  onClick={() => handleDelete(c.id)}
                                  disabled={deletingId === c.id}
                                >
                                  {deletingId === c.id ? "…" : "Delete"}
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {historyTotal > 20 && (
                    <div className="cyber-bc-pagination">
                      <button
                        type="button"
                        className="cyber-bc-btn ghost"
                        disabled={historyPage <= 1}
                        onClick={() => setHistoryPage((p) => p - 1)}
                      >
                        ← Prev
                      </button>
                      <span>
                        Page {historyPage} of {Math.ceil(historyTotal / 20)}
                      </span>
                      <button
                        type="button"
                        className="cyber-bc-btn ghost"
                        disabled={historyPage >= Math.ceil(historyTotal / 20)}
                        onClick={() => setHistoryPage((p) => p + 1)}
                      >
                        Next →
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ================= VIEW 4: GLOBAL BANNER & MEDIA HUB ================= */}
            {view === "banners" && (
              <div className="cyber-bc-stack">
                {/* Section 1: Cloudinary Media Gallery */}
                <div className="cyber-bc-panel">
                  <div className="cyber-bc-panel-head">
                    <div>
                      <div className="cyber-bc-hub-badges">
                        <span className="cyber-bc-status ok">Cloudinary CDN Storage</span>
                        <span className="cyber-bc-status warn">{uploads.length} Banners Ready</span>
                      </div>
                      <h3>🖼️ Cloudinary Hospital Media Gallery</h3>
                      <p className="cyber-bc-panel-sub">
                        Upload your hospital banners and festival posters in free time. All images are stored on
                        Cloudinary CDN and ready to be pulled into any broadcast with 1-click!
                      </p>
                    </div>
                    <div className="cyber-bc-hub-actions">
                      <label className="cyber-bc-btn" htmlFor="galleryBulkUploadInput">
                        📁 {uploadingGallery ? "Uploading…" : "Upload New Banners (Select Files)"}
                      </label>
                      <input
                        ref={galleryInputRef}
                        id="galleryBulkUploadInput"
                        type="file"
                        multiple
                        accept="image/*"
                        className="cyber-bc-hidden-input"
                        onChange={(e) => handleBulkUpload(e.target.files)}
                      />
                      <button type="button" className="cyber-bc-btn ghost" onClick={() => fetchBanners()}>
                        🔄 Refresh Gallery
                      </button>
                    </div>
                  </div>

                  <div className="cyber-bc-search-row">
                    <input
                      type="text"
                      className="cyber-bc-input"
                      placeholder="Search banner by name..."
                      value={bannerSearch}
                      onChange={(e) => setBannerSearch(e.target.value)}
                    />
                    <span className="cyber-bc-search-count">
                      Showing {filteredUploads.length} of {uploads.length} banners
                    </span>
                  </div>

                  {filteredUploads.length === 0 ? (
                    <div className="cyber-bc-hub-empty">
                      <div className="cyber-bc-hub-empty-icon">☁️</div>
                      <h4>No Banners Uploaded Yet</h4>
                      <p>
                        Upload multiple festival or hospital images using the green button above so you can easily
                        pick them when creating campaigns.
                      </p>
                      <label className="cyber-bc-btn" htmlFor="galleryBulkUploadInput">
                        📁 Upload Images Now
                      </label>
                    </div>
                  ) : (
                    <div className="cyber-bc-banner-grid">
                      {filteredUploads.map((b) => (
                        <div key={b.id} className="cyber-bc-banner-card">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={b.image} alt={b.name} loading="lazy" />
                          <div className="cyber-bc-banner-info">
                            <span className="cyber-bc-banner-name">{b.name}</span>
                          </div>
                          <div className="cyber-bc-banner-actions">
                            <button
                              type="button"
                              className="cyber-bc-btn tiny"
                              onClick={() => handleUseInWizard(b.image)}
                            >
                              Use in Wizard
                            </button>
                            <button
                              type="button"
                              className="cyber-bc-btn tiny ghost"
                              onClick={() => handleSaveGlobalBanner(b.image)}
                            >
                              Set Global
                            </button>
                            <button
                              type="button"
                              className="cyber-bc-btn tiny ghost"
                              onClick={() => handleCopyUrl(b.image)}
                            >
                              Copy
                            </button>
                            <button
                              type="button"
                              className="cyber-bc-btn tiny danger"
                              onClick={() => handleDeleteBanner(b.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Section 2: Global banner + festival presets */}
                <div className="cyber-bc-columns">
                  <div className="cyber-bc-panel">
                    <h3>⭐ Current Global Hospital Broadcast Banner</h3>
                    <p className="cyber-bc-panel-sub">
                      This banner is automatically attached whenever a campaign has no specific graphic selected.
                    </p>
                    <div className="cyber-bc-field">
                      <label>Current Global Banner URL</label>
                      <div className="cyber-bc-input-row">
                        <input
                          type="url"
                          className="cyber-bc-input"
                          value={globalDraftUrl}
                          placeholder="https://…"
                          onChange={(e) => setGlobalDraftUrl(e.target.value)}
                        />
                        <button
                          type="button"
                          className="cyber-bc-btn"
                          onClick={() => handleSaveGlobalBanner()}
                          disabled={savingGlobal}
                        >
                          {savingGlobal ? "Saving…" : "Save Banner"}
                        </button>
                      </div>
                    </div>
                    <div className="cyber-bc-global-preview">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={activeGlobalUrl} alt="Global banner" />
                    </div>
                  </div>

                  <div className="cyber-bc-panel">
                    <h3>🌺 Indian Festivals Banner Presets</h3>
                    <p className="cyber-bc-panel-sub">
                      Click on any graphic to set it as your global broadcast banner.
                    </p>
                    <div className="cyber-bc-preset-list">
                      {PRESET_BANNERS.map((preset) => {
                        const active = activeGlobalUrl === preset.image;
                        return (
                          <div key={preset.name} className={`cyber-bc-preset-row ${active ? "active" : ""}`}>
                            <div className="cyber-bc-preset-info">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={preset.image} alt={preset.name} loading="lazy" />
                              <span className="cyber-bc-preset-name">{preset.name}</span>
                            </div>
                            <button
                              type="button"
                              className={`cyber-bc-btn tiny ${active ? "" : "ghost"}`}
                              onClick={() => handleSaveGlobalBanner(preset.image)}
                            >
                              {active ? "Selected" : "Select"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {scheduleModal && (
        <ScheduleModal
          templates={templates}
          preselectedDate={selectedDate}
          hospitalName={hospital?.name || "Hospital"}
          globalBannerUrl={activeGlobalUrl}
          presets={PRESET_BANNERS}
          galleryCount={banners.length}
          initialTitle={scheduleTitle}
          initialBanner={scheduleBanner}
          doctorCounts={doctorCounts}
          specialities={specialities}
          onClose={() => setScheduleModal(false)}
          onScheduled={(msg) => {
            setScheduleModal(false);
            notify("ok", msg);
            fetchCampaigns();
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Campaign Wizard (5 steps — mirrors the legacy layout)
// ---------------------------------------------------------------------------

const WIZARD_STEPS: Array<{ title: string; sub: string }> = [
  { title: "General Information", sub: "Name and description" },
  { title: "WhatsApp Settings", sub: "Account & Template" },
  { title: "Data Mapping & Image", sub: "Local upload & Variables" },
  { title: "Doctor Audience", sub: "Verified doctor directory" },
  { title: "Timeline & Schedule", sub: "Timing & Launch" },
];

const CAMPAIGN_TYPES = [
  { key: "festival", emoji: "🎉", label: "Festival Wish" },
  { key: "announcement", emoji: "📣", label: "Doctor Announcement" },
  { key: "camp", emoji: "🏕️", label: "Health Camp" },
  { key: "meeting", emoji: "🗓️", label: "Doctor Meeting" },
  { key: "custom", emoji: "✏️", label: "Custom" },
];

function CampaignWizard({
  templates,
  hospital,
  defaultDate,
  presets,
  initialMediaUrl,
  doctorCounts,
  specialities,
  onCreated,
}: {
  templates: TemplateOption[];
  hospital: HospitalLite | null;
  defaultDate: string;
  presets: Array<{ name: string; image: string }>;
  initialMediaUrl: string;
  doctorCounts: DoctorCounts | null;
  specialities: SpecialityOption[];
  onCreated: (msg: string) => void;
}) {
  const [step, setStep] = useState(1);
  const [campaignType, setCampaignType] = useState("festival");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [templateSearch, setTemplateSearch] = useState("");
  const [templateCategory, setTemplateCategory] = useState("all");
  const [templateKey, setTemplateKey] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});

  const [imageMode, setImageMode] = useState<"upload" | "presets" | "url">("presets");
  const [mediaUrl, setMediaUrl] = useState(initialMediaUrl);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);

  const [doctorType, setDoctorType] = useState("all");
  const [doctorStatus, setDoctorStatus] = useState("all");
  const [specialityId, setSpecialityId] = useState("all");
  const [contactSearch, setContactSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [recipients, setRecipients] = useState<DoctorContact[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loadingRecipients, setLoadingRecipients] = useState(false);

  const [launchMode, setLaunchMode] = useState<"immediate" | "scheduled">("scheduled");
  const [scheduledDate, setScheduledDate] = useState(defaultDate);
  const [scheduledTime, setScheduledTime] = useState("10:00");
  const [festivalName, setFestivalName] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);

  const selectedTemplate = useMemo(() => templates.find((t) => t.key === templateKey), [templates, templateKey]);

  const templateCategories = useMemo(
    () => Array.from(new Set(templates.map((t) => t.category).filter(Boolean))),
    [templates]
  );

  const filteredTemplates = useMemo(() => {
    const q = templateSearch.trim().toLowerCase();
    return templates.filter((t) => {
      const matchesCat = templateCategory === "all" || t.category === templateCategory;
      const matchesQ =
        !q || t.name.toLowerCase().includes(q) || t.key.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [templates, templateSearch, templateCategory]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(contactSearch), 400);
    return () => window.clearTimeout(t);
  }, [contactSearch]);

  const recipientQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (doctorType !== "all") params.set("doctorType", doctorType);
    if (doctorStatus !== "all") params.set("status", doctorStatus);
    if (specialityId !== "all") params.set("speciality_id", specialityId);
    if (debouncedSearch) params.set("search", debouncedSearch);
    return params.toString();
  }, [doctorType, doctorStatus, specialityId, debouncedSearch]);

  /** Two doctors can share a phone (front-desk lines); the id is the stable key. */
  const rowKey = (r: DoctorContact) => r.id || r.phone;

  useEffect(() => {
    if (step !== 4) return;
    let cancelled = false;
    (async () => {
      setLoadingRecipients(true);
      const data = await fetchJson<{ data: DoctorContact[] }>(
        `/api/campaigns/doctor-contacts?${recipientQuery}`
      );
      if (cancelled) return;
      const rows = data?.data || [];
      setRecipients(rows);
      // Default the whole filtered doctor pool to selected.
      setSelected(Object.fromEntries(rows.map((r) => [r.id || r.phone, true])));
      setLoadingRecipients(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [step, recipientQuery]);

  // Rebuild the variable slots whenever the chosen template changes.
  useEffect(() => {
    if (!selectedTemplate) return;
    const slots = getSlots(selectedTemplate.messageText);
    // Deriving the slot list from the chosen template is exactly the
    // "sync to an external value" case the rule carves out.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVariables((prev) => {
      const next: Record<string, string> = {};
      for (const slot of slots) next[slot] = prev[slot] || "";
      return next;
    });
  }, [selectedTemplate]);

  const selectedCount = useMemo(
    () => recipients.reduce((sum, r) => sum + (selected[r.id || r.phone] ? 1 : 0), 0),
    [recipients, selected]
  );

  const selectedRows = useMemo(
    () => recipients.filter((r) => selected[r.id || r.phone]),
    [recipients, selected]
  );

  const handleImageUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingImage(true);
    try {
      const name2 = file.name.replace(/\.[^.]+$/, "");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("name", name2);
      const res = await fetch("/api/campaigns/upload-banner", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok || !data.url) {
        setResult({ ok: false, msg: data.message || "Image upload failed" });
        return;
      }
      setMediaUrl(data.url);
      await fetch("/api/campaigns/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name2, image: data.url, category: "uploads" }),
      });
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const toggleDoctorType = (key: string) => {
    setDoctorType(key);
    setSelected({});
  };

  const toggleAllRecipients = (checked: boolean) => {
    setSelected(Object.fromEntries(recipients.map((r) => [r.id || r.phone, checked])));
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      setResult({ ok: false, msg: "Campaign name is required" });
      return;
    }
    if (!templateKey) {
      setResult({ ok: false, msg: "Choose a WhatsApp template" });
      return;
    }
    const audience = doctorType === "all" ? "doctors" : `doctors_${doctorType}`;
    const recipientsToSend = selectedRows.length > 0 ? selectedRows : recipients;
    if (launchMode === "immediate" && recipientsToSend.length === 0) {
      setResult({ ok: false, msg: "Select at least one doctor" });
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        description,
        campaign_type: "doctor",
        target_group: audience,
        template_key: templateKey,
        variables,
        recipients: recipientsToSend.map((r) => ({ phone: r.phone, name: r.name })),
        banner_url: mediaUrl || null,
        festival_name: festivalName || null,
      };
      if (launchMode === "scheduled" && scheduledDate) {
        body.scheduled_date = scheduledDate;
        body.scheduled_time = scheduledTime;
      }
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setResult({ ok: false, msg: data.message || "Failed to create campaign" });
        return;
      }
      setResult({ ok: true, msg: data.message || "Campaign created" });
      onCreated(data.message || "Campaign created");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cyber-bc-wizard-layout">
      <div className="cyber-bc-rail">
        <h6 className="cyber-bc-rail-title">Campaign Setup Steps</h6>
        {WIZARD_STEPS.map((s, i) => {
          const num = i + 1;
          const state = step === num ? "active" : step > num ? "done" : "";
          return (
            <button
              key={s.title}
              type="button"
              className={`cyber-bc-rail-item ${state}`}
              onClick={() => step > num && setStep(num)}
            >
              <span className="cyber-bc-rail-num">{step > num ? "✓" : num}</span>
              <span className="cyber-bc-rail-text">
                <span className="cyber-bc-rail-name">{s.title}</span>
                <span className="cyber-bc-rail-sub">{s.sub}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="cyber-bc-wizard-main">
        {step === 1 && (
          <div className="cyber-bc-step-body">
            <h3>General Information</h3>
            <div className="cyber-bc-field">
              <label>Campaign name</label>
              <input
                type="text"
                className="cyber-bc-input"
                placeholder="e.g. Diwali Greetings 2026"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="cyber-bc-field">
              <label>Internal description (not sent to doctors)</label>
              <textarea
                className="cyber-bc-input cyber-bc-textarea"
                rows={2}
                placeholder="What is this campaign for?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="cyber-bc-field">
              <label>Campaign type</label>
              <div className="cyber-bc-type-grid">
                {CAMPAIGN_TYPES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`cyber-bc-type-card ${campaignType === t.key ? "active" : ""}`}
                    onClick={() => setCampaignType(t.key)}
                  >
                    <span className="cyber-bc-type-icon">{t.emoji}</span>
                    <span className="cyber-bc-type-label">{t.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="cyber-bc-wizard-nav">
              <span />
              <button type="button" className="cyber-bc-btn" onClick={() => setStep(2)}>
                Next →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="cyber-bc-step-body">
            <h3>WhatsApp Settings &amp; Template</h3>
            <div className="cyber-bc-filters">
              <input
                type="search"
                className="cyber-bc-input"
                placeholder="Search templates…"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
              />
              <select
                className="cyber-bc-select"
                value={templateCategory}
                onChange={(e) => setTemplateCategory(e.target.value)}
              >
                <option value="all">All categories</option>
                {templateCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="cyber-bc-template-grid">
              {filteredTemplates.length === 0 && <div className="cyber-bc-empty">No templates match.</div>}
              {filteredTemplates.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`cyber-bc-template-card ${templateKey === t.key ? "active" : ""}`}
                  onClick={() => setTemplateKey(t.key)}
                >
                  <span className="cyber-bc-template-name">{t.name}</span>
                  <span className="cyber-bc-template-cat">
                    {t.category} · {t.language}
                  </span>
                  <span className="cyber-bc-template-body">
                    {(t.messageText || "").slice(0, 110)}
                    {(t.messageText || "").length > 110 ? "…" : ""}
                  </span>
                </button>
              ))}
            </div>

            <div className="cyber-bc-wizard-nav">
              <button type="button" className="cyber-bc-btn ghost" onClick={() => setStep(1)}>
                ← Back
              </button>
              <button
                type="button"
                className="cyber-bc-btn"
                disabled={!templateKey}
                onClick={() => setStep(3)}
              >
                Next →
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="cyber-bc-step-body">
            <h3>Data Mapping &amp; Image</h3>
            <div className="cyber-bc-columns">
              <div className="cyber-bc-col-main">
                <div className="cyber-bc-field">
                  <label>Banner image</label>
                  <div className="cyber-bc-mode-tabs">
                    {(
                      [
                        ["presets", "🎨 Presets"],
                        ["upload", "📤 Device Upload"],
                        ["url", "🔗 Image URL"],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={`cyber-bc-chip ${imageMode === key ? "active" : ""}`}
                        onClick={() => setImageMode(key)}
                      >
                        {label}
                      </button>
                    ))}
                    <button type="button" className="cyber-bc-chip" onClick={() => setGalleryOpen(true)}>
                      ☁️ Cloudinary Gallery
                    </button>
                  </div>
                </div>

                {imageMode === "presets" && (
                  <div className="cyber-bc-preset-strip">
                    {presets.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        className={`cyber-bc-preset-thumb ${mediaUrl === p.image ? "active" : ""}`}
                        title={p.name}
                        onClick={() => setMediaUrl(p.image)}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.image} alt={p.name} loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}

                {imageMode === "upload" && (
                  <div className="cyber-bc-upload-row">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="cyber-bc-hidden-input"
                      id="wizardImageInput"
                      onChange={(e) => handleImageUpload(e.target.files?.[0] || null)}
                    />
                    <label className="cyber-bc-btn" htmlFor="wizardImageInput">
                      {uploadingImage ? "Uploading…" : "📁 Select Image"}
                    </label>
                    <span className="cyber-bc-panel-sub">PNG / JPG / WEBP · stored on Cloudinary</span>
                  </div>
                )}

                {imageMode === "url" && (
                  <div className="cyber-bc-field">
                    <input
                      type="url"
                      className="cyber-bc-input"
                      placeholder="https://…"
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                    />
                  </div>
                )}

                {mediaUrl && (
                  <div className="cyber-bc-global-preview">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={mediaUrl} alt="Selected banner" />
                  </div>
                )}

                <div className="cyber-bc-field">
                  <label>Variable mapping</label>
                  {!selectedTemplate ? (
                    <div className="cyber-bc-empty">Choose a template in step 2 to map variables.</div>
                  ) : Object.keys(variables).length === 0 ? (
                    <div className="cyber-bc-notice ok">
                      This template has no dynamic placeholders. No mapping required!
                    </div>
                  ) : (
                    <div className="cyber-bc-var-grid">
                      {Object.entries(variables).map(([slot, value]) => (
                        <div key={slot} className="cyber-bc-field">
                          <label>Placeholder: {slot}</label>
                          <input
                            type="text"
                            className="cyber-bc-input"
                            placeholder={`Value for ${slot}`}
                            value={value}
                            onChange={(e) => setVariables((prev) => ({ ...prev, [slot]: e.target.value }))}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="cyber-bc-col-side">
                <div className="cyber-bc-mockup">
                  <div className="cyber-bc-mockup-head">WhatsApp Preview</div>
                  <div className="cyber-bc-mockup-body">
                    {mediaUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl} alt="Banner" className="cyber-bc-mockup-banner" />
                    )}
                    <div className="cyber-bc-mockup-bubble">
                      {selectedTemplate
                        ? renderPreview(selectedTemplate.messageText, variables)
                        : "Select a template to preview the message."}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="cyber-bc-wizard-nav">
              <button type="button" className="cyber-bc-btn ghost" onClick={() => setStep(2)}>
                ← Back
              </button>
              <button type="button" className="cyber-bc-btn" onClick={() => setStep(4)}>
                Next →
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="cyber-bc-step-body">
            <h3>Doctor Audience</h3>
            <div className="cyber-bc-source-panel">
              <div className="cyber-bc-cat-pills">
                {DOCTOR_TYPE_OPTIONS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className={`cyber-bc-chip ${doctorType === s.key ? "active" : ""}`}
                    title={s.desc}
                    onClick={() => toggleDoctorType(s.key)}
                  >
                    {s.label}
                    {s.key === "test_numbers" ? (
                      <span className="cyber-bc-chip-count">{doctorCounts?.test_numbers ?? 2}</span>
                    ) : (
                      <span className="cyber-bc-chip-count">
                        {doctorCounts ? doctorCounts[s.key as keyof DoctorCounts] : "—"}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="cyber-bc-date-filter">
                <select
                  className="cyber-bc-select"
                  value={doctorStatus}
                  onChange={(e) => setDoctorStatus(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="on">Active only</option>
                  <option value="off">Inactive only</option>
                </select>
                <select
                  className="cyber-bc-select"
                  value={specialityId}
                  onChange={(e) => setSpecialityId(e.target.value)}
                >
                  <option value="all">All Departments &amp; Specialities</option>
                  {specialities.map((s) => (
                    <option key={s.speciality_id} value={String(s.speciality_id)}>
                      {s.speciality || `Speciality #${s.speciality_id}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="cyber-bc-audience-strip">
              <span className="cyber-bc-status">Showing {recipients.length} loaded</span>
              <span className="cyber-bc-status ok">{selectedCount} selected</span>
              <div className="cyber-bc-export-group">
                <span className="cyber-bc-panel-sub">Export:</span>
                <button
                  type="button"
                  className="cyber-bc-btn tiny ghost"
                  disabled={recipients.length === 0}
                  onClick={() => exportAudience(selectedRows.length ? selectedRows : recipients, hospital?.name || "Hospital", "excel")}
                >
                  ⬇ Excel
                </button>
                <button
                  type="button"
                  className="cyber-bc-btn tiny ghost"
                  disabled={recipients.length === 0}
                  onClick={() => exportAudience(selectedRows.length ? selectedRows : recipients, hospital?.name || "Hospital", "word")}
                >
                  ⬇ Word
                </button>
                <button
                  type="button"
                  className="cyber-bc-btn tiny ghost"
                  disabled={recipients.length === 0}
                  onClick={() => exportAudience(selectedRows.length ? selectedRows : recipients, hospital?.name || "Hospital", "pdf")}
                >
                  ⬇ PDF
                </button>
              </div>
            </div>

            <div className="cyber-bc-search-row">
              <input
                type="search"
                className="cyber-bc-input"
                placeholder="Search by doctor name, phone or email…"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
              />
              {loadingRecipients && <span className="cyber-bc-panel-sub">Loading doctors…</span>}
            </div>

            <div className="cyber-bc-table-wrap cyber-bc-recipient-table">
              <table className="cyber-bc-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={recipients.length > 0 && selectedCount === recipients.length}
                        onChange={(e) => toggleAllRecipients(e.target.checked)}
                      />
                    </th>
                    <th>Doctor</th>
                    <th>Phone</th>
                    <th>Speciality</th>
                    <th>Qualification</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recipients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="cyber-bc-empty">
                        {loadingRecipients ? "Loading doctors…" : "No doctors found for this filter."}
                      </td>
                    </tr>
                  ) : (
                    recipients.slice(0, 300).map((r) => (
                      <tr key={rowKey(r)}>
                        <td>
                          <input
                            type="checkbox"
                            checked={!!selected[rowKey(r)]}
                            onChange={(e) =>
                              setSelected((prev) => ({ ...prev, [rowKey(r)]: e.target.checked }))
                            }
                          />
                        </td>
                        <td>{r.name}</td>
                        <td>{r.phone}</td>
                        <td>{r.speciality}</td>
                        <td>{r.qualification}</td>
                        <td>
                          <span className={`cyber-bc-status ${r.status === "Active" ? "ok" : ""}`}>{r.status}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {recipients.length > 300 && (
              <p className="cyber-bc-panel-sub">
                Showing the first 300 of {recipients.length} doctors. All {recipients.length} will be included.
              </p>
            )}

            <div className="cyber-bc-wizard-nav">
              <button type="button" className="cyber-bc-btn ghost" onClick={() => setStep(3)}>
                ← Back
              </button>
              <button type="button" className="cyber-bc-btn" onClick={() => setStep(5)}>
                Next →
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="cyber-bc-step-body">
            <h3>Timeline &amp; Schedule</h3>
            <div className="cyber-bc-mode-tabs">
              <button
                type="button"
                className={`cyber-bc-chip ${launchMode === "scheduled" ? "active" : ""}`}
                onClick={() => setLaunchMode("scheduled")}
              >
                🗓️ Schedule for later
              </button>
              <button
                type="button"
                className={`cyber-bc-chip ${launchMode === "immediate" ? "active" : ""}`}
                onClick={() => setLaunchMode("immediate")}
              >
                🚀 Launch immediately
              </button>
            </div>

            {launchMode === "scheduled" && (
              <>
                <div className="cyber-bc-field-row">
                  <div className="cyber-bc-field">
                    <label>Date</label>
                    <input
                      type="date"
                      className="cyber-bc-input"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                    />
                  </div>
                  <div className="cyber-bc-field">
                    <label>Time</label>
                    <input
                      type="time"
                      className="cyber-bc-input"
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                    />
                  </div>
                </div>
                <div className="cyber-bc-field">
                  <label>Festival name (optional)</label>
                  <input
                    type="text"
                    className="cyber-bc-input"
                    placeholder="e.g. Diwali"
                    value={festivalName}
                    onChange={(e) => setFestivalName(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="cyber-bc-review">
              <div className="cyber-bc-review-row">
                <span>Campaign</span>
                <strong>{name || "Untitled campaign"}</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Type</span>
                <strong>Doctor Broadcast</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Template</span>
                <strong>{selectedTemplate?.name || "—"}</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Banner</span>
                <strong>{mediaUrl ? "Attached" : "Global fallback"}</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Doctor Loadout</span>
                <strong>{audienceLabel(doctorType === "all" ? "doctors" : `doctors_${doctorType}`)}</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Doctors</span>
                <strong>{selectedCount || recipients.length}</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Timing</span>
                <strong>
                  {launchMode === "immediate" ? "Immediate" : `${scheduledDate} ${scheduledTime}`}
                </strong>
              </div>
            </div>

            {result && <div className={`cyber-bc-notice ${result.ok ? "ok" : "err"}`}>{result.msg}</div>}

            <div className="cyber-bc-wizard-nav">
              <button type="button" className="cyber-bc-btn ghost" onClick={() => setStep(4)}>
                ← Back
              </button>
              <button type="button" className="cyber-bc-btn" disabled={submitting} onClick={handleCreate}>
                {submitting ? "Launching…" : launchMode === "immediate" ? "🚀 Launch Campaign" : "📅 Schedule Campaign"}
              </button>
            </div>
          </div>
        )}
      </div>

      {galleryOpen && (
        <GalleryPickerModal
          onClose={() => setGalleryOpen(false)}
          onPick={(url) => {
            setMediaUrl(url);
            setGalleryOpen(false);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cloudinary gallery picker (used inside the wizard)
// ---------------------------------------------------------------------------

function GalleryPickerModal({ onClose, onPick }: { onClose: () => void; onPick: (url: string) => void }) {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await fetchJson<{ banners: Banner[] }>("/api/campaigns/gallery");
      if (!cancelled) {
        setBanners(data?.banners || []);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="cyber-bc-modal-backdrop" onClick={onClose}>
      <div className="cyber-bc-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cyber-bc-modal-head">
          <h3>☁️ Cloudinary Gallery</h3>
          <button type="button" className="cyber-bc-btn tiny ghost" onClick={onClose}>
            ✕
          </button>
        </div>
        {loading ? (
          <div className="cyber-bc-empty">Loading banners…</div>
        ) : (
          <div className="cyber-bc-banner-grid">
            {banners.map((b) => (
              <button key={b.id} type="button" className="cyber-bc-banner-card" onClick={() => onPick(b.image)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.image} alt={b.name} loading="lazy" />
                <div className="cyber-bc-banner-info">
                  <span className="cyber-bc-banner-name">{b.name}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Schedule modal (quick scheduling from the calendar)
//
// Mirrors the legacy "Schedule Broadcast" dialog: campaign name, one combined
// date/time plus hour presets, the audience pool with an optional name/phone
// search, a date-range card that previews (and exports) the matched audience,
// the template picker and the header-banner controls. The calendar entry
// points open it, so the festival title and date arrive as props.
// ---------------------------------------------------------------------------

const HOUR_PRESETS: Array<{ value: string; label: string }> = [
  { value: "08:00", label: "08:00" },
  { value: "10:00", label: "10:00" },
  { value: "12:00", label: "12:00" },
  { value: "18:00", label: "18:00" },
];

/**
 * The dialog runs as three steps. Splitting the four legacy section cards this
 * way keeps each screen short: 1 schedules it, 2 picks the doctor loadout,
 * 3 picks the copy and the banner. Every step is directly reachable from the
 * stepper.
 */
const SCHEDULE_STEPS: Array<{ key: string; label: string }> = [
  { key: "schedule", label: "Schedule" },
  { key: "audience", label: "Doctors" },
  { key: "message", label: "Message" },
];

function ScheduleModal({
  templates,
  preselectedDate,
  hospitalName,
  globalBannerUrl,
  presets,
  galleryCount,
  initialTitle,
  initialBanner,
  doctorCounts,
  specialities,
  onClose,
  onScheduled,
}: {
  templates: TemplateOption[];
  preselectedDate: string;
  hospitalName: string;
  globalBannerUrl: string;
  presets: Array<{ name: string; image: string }>;
  galleryCount: number;
  initialTitle?: string;
  initialBanner?: string;
  doctorCounts: DoctorCounts | null;
  specialities: SpecialityOption[];
  onClose: () => void;
  onScheduled: (msg: string) => void;
}) {
  const [name, setName] = useState(initialTitle ? `${initialTitle} Broadcast` : "Doctor Broadcast");
  const [dateTime, setDateTime] = useState(`${preselectedDate}T09:00`);
  const [doctorType, setDoctorType] = useState("all");
  const [doctorStatus, setDoctorStatus] = useState("all");
  const [specialityId, setSpecialityId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [templateKey, setTemplateKey] = useState(templates[0]?.key || "");
  const [bannerUrl, setBannerUrl] = useState(initialBanner || globalBannerUrl || "");

  const [recipients, setRecipients] = useState<DoctorContact[]>([]);
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [checkingCount, setCheckingCount] = useState(false);
  const [showList, setShowList] = useState(false);
  const [listSearch, setListSearch] = useState("");

  const [uploading, setUploading] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Wizard position. `stepDir` only drives the enter animation, so going back
  // slides the content in from the other side.
  const [step, setStep] = useState(1);
  const [stepDir, setStepDir] = useState<"fwd" | "back">("fwd");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.key === templateKey) || null,
    [templates, templateKey]
  );

  /** "08 Nov 2026, 03:00 pm" — shown in the sheet's subtitle. */
  const scheduleLabel = useMemo(() => {
    const [day, time] = (dateTime || "").split("T");
    if (!day) return "Pick a date & time";
    const parsed = new Date(`${day}T${time || "00:00"}`);
    if (Number.isNaN(parsed.getTime())) return day;
    return parsed.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [dateTime]);

  /** The audience label without its leading emoji, for the subtitle. */
  const audienceText = (
    DOCTOR_TYPE_OPTIONS.find((o) => o.key === doctorType) || DOCTOR_TYPE_OPTIONS[0]
  ).label.replace(/^\S+\s*/, "");

  const loadoutCount = (key: string) => {
    if (!doctorCounts) return "—";
    return doctorCounts[key as keyof DoctorCounts] ?? 0;
  };

  const filteredRecipients = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return recipients;
    const digits = q.replace(/[^0-9]/g, "");
    return recipients.filter((r) => {
      const nameMatch = (r.name || "").toLowerCase().includes(q);
      const phoneMatch =
        (r.phone || "").includes(q) || (digits.length >= 3 && (r.phone || "").includes(digits));
      const specMatch = (r.speciality || "").toLowerCase().includes(q);
      return nameMatch || phoneMatch || specMatch;
    });
  }, [recipients, listSearch]);

  const checkRecipients = async (): Promise<DoctorContact[]> => {
    setCheckingCount(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (doctorType !== "all") params.set("doctorType", doctorType);
      if (doctorStatus !== "all") params.set("status", doctorStatus);
      if (specialityId !== "all") params.set("speciality_id", specialityId);
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const data = await fetchJson<{ data: DoctorContact[] }>(
        `/api/campaigns/doctor-contacts?${params.toString()}`
      );
      const rows = data?.data || [];
      setRecipients(rows);
      setRecipientCount(rows.length);
      setShowList(false);
      setListSearch("");
      return rows;
    } finally {
      setCheckingCount(false);
    }
  };

  /** Mirrors the legacy "Copy all matching phone numbers" pill action. */
  const copyPhones = async () => {
    try {
      await navigator.clipboard.writeText(recipients.map((r) => r.phone).join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy phone numbers");
    }
  };

  const handleBannerUpload = async (file: File | null) => {    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const label = file.name.replace(/\.[^.]+$/, "");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("name", label);
      const res = await fetch("/api/campaigns/upload-banner", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok || !data.url) {
        setError(data.message || "Banner upload failed");
        return;
      }
      setBannerUrl(data.url);
      // Register it so the Cloudinary gallery picker lists it next time.
      await fetch("/api/campaigns/gallery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label, image: data.url, category: "uploads" }),
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  /** Jump to any step; the stepper nodes and the footer buttons share this. */
  const goToStep = (next: number) => {
    const target = Math.min(Math.max(next, 1), SCHEDULE_STEPS.length);
    if (target === step) return;
    setStepDir(target > step ? "fwd" : "back");
    setStep(target);
  };

  /** "Next" only gates the fields the schedule genuinely cannot do without. */
  const nextStep = () => {
    if (step === 1) {
      if (!name.trim()) {
        setError("Campaign name is required");
        return;
      }
      if (!dateTime) {
        setError("Pick a date and time");
        return;
      }
      setError(null);
    }
    goToStep(step + 1);
  };

  const handleSchedule = async () => {
    setError(null);
    if (!name.trim()) {
      setError("Campaign name is required");
      goToStep(1);
      return;
    }
    if (!dateTime) {
      setError("Pick a date and time");
      goToStep(1);
      return;
    }
    if (!templateKey) {
      setError("Choose a WhatsApp template");
      goToStep(3);
      return;
    }

    setSubmitting(true);
    try {
      // Reuse the previewed audience when it is still current, else fetch it.
      const rows = recipientCount !== null ? recipients : await checkRecipients();
      if (rows.length === 0) {
        setError("No doctors found for this loadout. Try another pool or speciality.");
        return;
      }

      const [date, time] = dateTime.split("T");
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          campaign_type: "doctor",
          target_group: doctorType === "all" ? "doctors" : `doctors_${doctorType}`,
          template_key: templateKey,
          recipients: rows.map((r) => ({ phone: r.phone, name: r.name })),
          banner_url: bannerUrl || null,
          scheduled_date: date,
          scheduled_time: (time || "09:00").slice(0, 5),
          festival_name: initialTitle || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setError(data.message || "Failed to schedule broadcast");
        return;
      }
      onScheduled(data.message || `Broadcast scheduled for ${name.trim()} (${rows.length} recipients)`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="cyber-bc-modal-backdrop" onClick={onClose}>
        <div className="cyber-bc-modal wide" onClick={(e) => e.stopPropagation()}>
          <div className="cyber-bc-sheet-head">
            <span className="cyber-bc-sheet-icon" aria-hidden="true">
              📅
            </span>
            <div className="cyber-bc-sheet-titles">
              <h3>Schedule Broadcast</h3>
              <span className="cyber-bc-sheet-sub">
                {initialTitle ? `${initialTitle} · ` : ""}
                {scheduleLabel} · {audienceText}
              </span>
            </div>
            <button
              type="button"
              className="cyber-bc-btn tiny ghost"
              onClick={onClose}
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          {/* Animated stepper — the connectors fill as each step is cleared and
              every node is clickable, so any step can be opened directly. */}
          <div className="cyber-bc-stepper">
            {SCHEDULE_STEPS.map((s, i) => {
              const isActive = step === i + 1;
              const isDone = step > i + 1;
              return (
                <Fragment key={s.key}>
                  {i > 0 && (
                    <span
                      className={`cyber-bc-step-line ${step > i ? "done" : ""}`}
                      aria-hidden="true"
                    >
                      <span className="cyber-bc-step-line-fill" />
                    </span>
                  )}
                  <button
                    type="button"
                    className={`cyber-bc-step ${isActive ? "active" : ""} ${isDone ? "done" : ""}`}
                    onClick={() => goToStep(i + 1)}
                    aria-current={isActive ? "step" : undefined}
                  >
                    <span className="cyber-bc-step-num">{isDone ? "✓" : i + 1}</span>
                    <span className="cyber-bc-step-label">{s.label}</span>
                  </button>
                </Fragment>
              );
            })}
          </div>

          <div className={`cyber-bc-sheet-body ${stepDir}`} key={step}>
            {/* 1 — campaign name and the send time */}
            <section className={`cyber-bc-section ${step === 1 ? "" : "cyber-bc-step-hidden"}`}>
              <div className="cyber-bc-section-head">
                <h4 className="cyber-bc-section-title">Campaign &amp; schedule</h4>
                <span className="cyber-bc-section-hint">When the broadcast goes out</span>
              </div>
              <div className="cyber-bc-section-body">
                <div className="cyber-bc-field-row">
                  <div className="cyber-bc-field">
                    <label>Campaign name</label>
                    <input
                      type="text"
                      className="cyber-bc-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>

                  <div className="cyber-bc-field">
                    <label>Scheduled execution date &amp; time *</label>
                    <input
                      type="datetime-local"
                      className="cyber-bc-input"
                      value={dateTime}
                      onChange={(e) => setDateTime(e.target.value)}
                    />
                    <div className="cyber-bc-time-presets">
                      <span className="cyber-bc-hint">Quick times:</span>
                      {HOUR_PRESETS.map((hr) => (
                        <button
                          key={hr.value}
                          type="button"
                          className={`cyber-bc-chip ${dateTime.slice(11, 16) === hr.value ? "active" : ""}`}
                          onClick={() =>
                            setDateTime(`${dateTime.split("T")[0] || preselectedDate}T${hr.value}`)
                          }
                        >
                          {hr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 2 — who receives the broadcast */}
            <section className={`cyber-bc-section ${step === 2 ? "" : "cyber-bc-step-hidden"}`}>
              <div className="cyber-bc-section-head">
                <h4 className="cyber-bc-section-title">🎯 Targeted doctor loadout pool</h4>
                <span className="cyber-bc-section-hint">Choose doctor category loadout</span>
                {recipientCount !== null && (
                  <div className="cyber-bc-section-right">
                    <span className={`cyber-bc-status ${recipientCount > 0 ? "ok" : "err"}`}>
                      {recipientCount.toLocaleString()} found
                    </span>
                  </div>
                )}
              </div>
              <div className="cyber-bc-section-body">
                <div className="cyber-bc-cat-pills">
                  {DOCTOR_TYPE_OPTIONS.map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      className={`cyber-bc-chip ${doctorType === o.key ? "active" : ""}`}
                      title={o.desc}
                      onClick={() => {
                        setDoctorType(o.key);
                        setRecipientCount(null);
                        setShowList(false);
                      }}
                    >
                      {o.label}
                      <span className="cyber-bc-chip-count">{loadoutCount(o.key)}</span>
                    </button>
                  ))}
                </div>

                <div className="cyber-bc-field-row">
                  <div className="cyber-bc-field">
                    <label>Speciality / department</label>
                    <select
                      className="cyber-bc-select"
                      value={specialityId}
                      onChange={(e) => {
                        setSpecialityId(e.target.value);
                        setRecipientCount(null);
                      }}
                    >
                      <option value="all">All Departments &amp; Specialities</option>
                      {specialities.map((s) => (
                        <option key={s.speciality_id} value={String(s.speciality_id)}>
                          {s.speciality || `Speciality #${s.speciality_id}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="cyber-bc-field">
                    <label>Doctor status</label>
                    <select
                      className="cyber-bc-select"
                      value={doctorStatus}
                      onChange={(e) => {
                        setDoctorStatus(e.target.value);
                        setRecipientCount(null);
                      }}
                    >
                      <option value="all">All statuses</option>
                      <option value="on">Active only</option>
                      <option value="off">Inactive only</option>
                    </select>
                  </div>
                </div>

                <div className="cyber-bc-field">
                  <label>Search doctor name / phone / email (optional)</label>
                  <div className="cyber-bc-input-row">
                    <input
                      type="search"
                      className="cyber-bc-input"
                      placeholder="e.g. Dr. Sharma or 98300…"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setRecipientCount(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void checkRecipients();
                        }
                      }}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        className="cyber-bc-btn tiny ghost"
                        onClick={() => {
                          setSearchQuery("");
                          setRecipientCount(null);
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="cyber-bc-subcard">
                  <div className="cyber-bc-subcard-head">
                    <span className="cyber-bc-panel-sub">
                      🎯 Verify the doctor loadout before scheduling the broadcast.
                    </span>
                    <button
                      type="button"
                      className="cyber-bc-btn tiny"
                      disabled={checkingCount}
                      onClick={() => void checkRecipients()}
                    >
                      {checkingCount ? "⏳ Checking…" : "🔍 Verify doctor count"}
                    </button>
                  </div>

                  {recipientCount !== null &&
                    (recipientCount > 0 ? (
                      <div className="cyber-bc-recipient-summary">
                        <div className="cyber-bc-recipient-summary-head">
                          <span>
                            🎯 <strong>{recipientCount.toLocaleString()}</strong> verified doctors locked for
                            broadcast!
                          </span>
                          <span className="cyber-bc-status ok">VERIFIED DIRECTORY</span>
                        </div>
                        <div className="cyber-bc-export-group">
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => setShowList((v) => !v)}
                          >
                            {showList ? "▲ Hide list" : `👁️ View List (${recipientCount.toLocaleString()})`}
                          </button>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => exportAudience(recipients, hospitalName, "excel")}
                          >
                            📥 Excel
                          </button>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => exportAudience(recipients, hospitalName, "pdf")}
                          >
                            📄 PDF
                          </button>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => exportAudience(recipients, hospitalName, "word")}
                          >
                            📝 Word
                          </button>
                          <button type="button" className="cyber-bc-btn tiny ghost" onClick={() => void copyPhones()}>
                            {copied ? "✅ Copied" : "📋 Copy"}
                          </button>
                        </div>

                        {showList && (
                          <>
                            <div className="cyber-bc-search-row">
                              <input
                                type="search"
                                className="cyber-bc-input"
                                placeholder="🔍 Search in this list…"
                                value={listSearch}
                                onChange={(e) => setListSearch(e.target.value)}
                              />
                              <span className="cyber-bc-panel-sub">
                                Showing {filteredRecipients.length} of {recipients.length} doctors
                              </span>
                            </div>
                            <div className="cyber-bc-table-wrap cyber-bc-recipient-table cyber-bc-list-scroll">
                              <table className="cyber-bc-table">
                                <thead>
                                  <tr>
                                    <th>#</th>
                                    <th>Doctor</th>
                                    <th>Phone number</th>
                                    <th>Speciality</th>
                                    <th>Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {filteredRecipients.slice(0, 300).map((r, i) => (
                                    <tr key={r.id || r.phone}>
                                      <td>{i + 1}</td>
                                      <td>{r.name || "Doctor"}</td>
                                      <td>📞 +{r.phone}</td>
                                      <td>{r.speciality || "General Medicine"}</td>
                                      <td>
                                        <span className={`cyber-bc-status ${r.status === "Active" ? "ok" : ""}`}>
                                          {r.status}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                  {filteredRecipients.length === 0 && (
                                    <tr>
                                      <td colSpan={5} className="cyber-bc-empty">
                                        No matching doctors for this search.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                            {filteredRecipients.length > 300 && (
                              <p className="cyber-bc-hint">
                                Showing the first 300 in scroll view — use Excel / Word / PDF to export
                                all {recipients.length.toLocaleString()} doctors.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="cyber-bc-notice err">
                        ⚠️ 0 matching doctors found! Try another loadout, speciality or search query.
                      </div>
                    ))}
                </div>
              </div>
            </section>

            {/* 3 — the approved WhatsApp copy */}
            <section className={`cyber-bc-section ${step === 3 ? "" : "cyber-bc-step-hidden"}`}>
              <div className="cyber-bc-section-head">
                <h4 className="cyber-bc-section-title">Message template</h4>
                <span className="cyber-bc-section-hint">The approved WhatsApp copy</span>
              </div>
              <div className="cyber-bc-section-body">
                <div className="cyber-bc-field">
                  <label>WhatsApp template</label>
                  <select
                    className="cyber-bc-select"
                    value={templateKey}
                    onChange={(e) => setTemplateKey(e.target.value)}
                  >
                    {templates.length === 0 && <option value="">— No templates available —</option>}
                    {templates.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.name} ({t.key})
                      </option>
                    ))}
                  </select>
                </div>
                {selectedTemplate && (
                  <div className="cyber-bc-template-preview">
                    {selectedTemplate.messageText || "This template has no body to preview."}
                  </div>
                )}
              </div>
            </section>

            {/* 4 — the optional header image */}
            <section className={`cyber-bc-section ${step === 3 ? "" : "cyber-bc-step-hidden"}`}>
              <div className="cyber-bc-section-head">
                <h4 className="cyber-bc-section-title">Header banner</h4>
                <span className="cyber-bc-section-hint">Optional image above the text</span>
                <div className="cyber-bc-section-right">
                  <button
                    type="button"
                    className="cyber-bc-btn tiny ghost"
                    onClick={() => setBannerUrl(globalBannerUrl)}
                  >
                    Use global hospital banner
                  </button>
                </div>
              </div>
              <div className="cyber-bc-section-body">
                <div className="cyber-bc-upload-row">
                  <input
                    ref={fileInputRef}
                    id="scheduleBannerInput"
                    type="file"
                    accept="image/*"
                    className="cyber-bc-hidden-input"
                    disabled={uploading}
                    onChange={(e) => void handleBannerUpload(e.target.files?.[0] || null)}
                  />
                  <label className="cyber-bc-btn tiny" htmlFor="scheduleBannerInput">
                    {uploading ? "Uploading…" : "📁 Upload banner image"}
                  </label>
                  <button
                    type="button"
                    className="cyber-bc-btn tiny ghost"
                    onClick={() => setGalleryOpen(true)}
                  >
                    🖼️ Pick from Cloudinary gallery ({galleryCount})
                  </button>
                  {bannerUrl && (
                    <button
                      type="button"
                      className="cyber-bc-btn tiny danger"
                      onClick={() => setBannerUrl("")}
                    >
                      ✕ Remove
                    </button>
                  )}
                </div>
                <p className="cyber-bc-hint">
                  1-click direct upload: pick any image from your computer or phone — auto-uploaded to
                  Cloudinary for instant WhatsApp delivery.
                </p>

                <div className="cyber-bc-input-row">
                  <input
                    type="url"
                    className="cyber-bc-input"
                    placeholder="Or paste a direct Cloudinary / HTTPS image URL"
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                  />
                </div>

                <div className="cyber-bc-time-presets">
                  <span className="cyber-bc-hint">Or pick from festive presets:</span>
                  {presets.slice(0, 6).map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      className="cyber-bc-chip"
                      onClick={() => setBannerUrl(p.image)}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                {bannerUrl && (
                  <div className="cyber-bc-banner-preview">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={bannerUrl} alt="Banner preview" />
                    <span className="cyber-bc-banner-caption">
                      ✅ Banner ready for broadcast dispatch
                    </span>
                  </div>
                )}
              </div>
            </section>

            {error && <div className="cyber-bc-notice err">{error}</div>}
          </div>

          <div className="cyber-bc-sheet-foot">
            <span className="cyber-bc-sheet-summary">
              Step <strong>{step}</strong> of {SCHEDULE_STEPS.length}
              <span aria-hidden="true">·</span>
              {recipientCount === null ? (
                "Doctors are counted when you schedule."
              ) : (
                <>
                  <strong>{recipientCount.toLocaleString()}</strong> doctors ready
                </>
              )}
            </span>
            <div className="cyber-bc-export-group">
              <button type="button" className="cyber-bc-btn ghost" onClick={onClose}>
                Cancel
              </button>
              {step > 1 && (
                <button
                  type="button"
                  className="cyber-bc-btn ghost"
                  onClick={() => goToStep(step - 1)}
                >
                  ← Back
                </button>
              )}
              {step < SCHEDULE_STEPS.length ? (
                <button type="button" className="cyber-bc-btn" onClick={nextStep}>
                  Next: {SCHEDULE_STEPS[step].label} →
                </button>
              ) : (
                <button
                  type="button"
                  className="cyber-bc-btn"
                  disabled={submitting || checkingCount}
                  onClick={() => void handleSchedule()}
                >
                  {submitting ? "Scheduling…" : "🚀 Confirm & schedule broadcast"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {galleryOpen && (
        <GalleryPickerModal
          onClose={() => setGalleryOpen(false)}
          onPick={(url) => {
            setBannerUrl(url);
            setGalleryOpen(false);
          }}
        />
      )}
    </>
  );
}

