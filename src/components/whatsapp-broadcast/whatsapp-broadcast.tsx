"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import "./cyberBroadcastHUD.css";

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

interface PatientBroadcastProps {
  user: BroadcastUser | null;
  hospital: HospitalLite | null;
}

/** Shape of `GET /api/campaigns/rules`. */
interface RulesPayload {
  defaultRatePerSecond: number;
  maxRatePerSecond: number;
  maxTestNumbers: number;
  testNumbers: string[];
  adminPhone: string | null;
  sendingEnabled: boolean;
  rules: { key: string; title: string; detail: string }[];
}

interface TemplateOption {
  key: string;
  name: string;
  category: string;
  language: string;
  messageText: string;
}

interface Recipient {
  phone: string;
  name: string;
  id?: string;
  category?: string;
  source_type?: string;
  record_date?: string;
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
  /** Dispatch progress + test gate, added with the broadcast rules. */
  cursor?: number;
  rate_per_second?: number;
  test_sent_at?: string | null;
  test_to?: string | null;
  approved_at?: string | null;
  approved_by?: string | null;
  approved?: boolean;
  stopped_at?: string | null;
  done_at?: string | null;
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
}

// ---------------------------------------------------------------------------
// Festival calendar (Indian festivals + health observances, 2026)
// ---------------------------------------------------------------------------

const FESTIVALS: Festival[] = [
  { date: "2026-01-14", name: "Makar Sankranti", emoji: "🌻", category: "religious" },
  { date: "2026-01-26", name: "Republic Day", emoji: "🇮🇳", category: "national" },
  { date: "2026-03-03", name: "Maha Shivratri", emoji: "🕉️", category: "religious" },
  { date: "2026-03-14", name: "Holi", emoji: "🎨", category: "religious" },
  { date: "2026-03-21", name: "Id-ul-Fitr", emoji: "🌙", category: "religious" },
  { date: "2026-04-02", name: "Ram Navami", emoji: "🪔", category: "religious" },
  { date: "2026-04-07", name: "World Health Day", emoji: "🩺", category: "health" },
  { date: "2026-04-14", name: "Ambedkar Jayanti", emoji: "⚖️", category: "national" },
  { date: "2026-05-12", name: "Nurses Day", emoji: "👩‍⚕️", category: "health" },
  { date: "2026-05-22", name: "Buddha Purnima", emoji: "☸️", category: "religious" },
  { date: "2026-06-25", name: "Eid-ul-Adha", emoji: "🐑", category: "religious" },
  { date: "2026-08-15", name: "Independence Day", emoji: "🇮🇳", category: "national" },
  { date: "2026-08-26", name: "Janmashtami", emoji: "🦚", category: "religious" },
  { date: "2026-09-04", name: "Ganesh Chaturthi", emoji: "🐘", category: "religious" },
  { date: "2026-09-29", name: "World Heart Day", emoji: "❤️", category: "health" },
  { date: "2026-10-02", name: "Gandhi Jayanti", emoji: "🕊️", category: "national" },
  { date: "2026-10-20", name: "Dussehra", emoji: "🏹", category: "religious" },
  { date: "2026-11-08", name: "Diwali", emoji: "🪔", category: "religious" },
  { date: "2026-11-14", name: "World Diabetes Day", emoji: "🩸", category: "health" },
  { date: "2026-11-15", name: "Guru Nanak Jayanti", emoji: "📿", category: "religious" },
  { date: "2026-12-25", name: "Christmas", emoji: "🎄", category: "religious" },
];

const CALENDAR_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: "all", label: "All Events" },
  { key: "religious", label: "Religious & Festivals" },
  { key: "national", label: "National Days" },
  { key: "health", label: "Health Observances" },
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

const SOURCE_OPTIONS: Array<{ key: string; label: string; desc: string }> = [
  { key: "camping_leads", label: "Camping Leads", desc: "Leads captured at health camps" },
  { key: "opd_visits", label: "OPD Visits", desc: "Outpatient registration records" },
  { key: "indoor_admissions", label: "Indoor / IPD", desc: "Admitted patient records" },
  { key: "case_entries", label: "Lab Cases", desc: "Diagnostics & pathology cases" },
  { key: "test_numbers", label: "Test Numbers (2)", desc: "Internal test handsets" },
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

function audienceLabel(key: string): string {
  switch (key) {
    case "all":
      return "All Patients";
    case "opd":
      return "OPD Patients";
    case "indoor":
      return "Indoor Patients";
    case "camping":
      return "Camping Leads";
    case "custom":
      return "Custom Sources";
    default:
      return key || "All Patients";
  }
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
function exportAudience(rows: Recipient[], hospitalName: string, format: ExportFormat) {
  const title = `${hospitalName} — Broadcast Audience`;
  const body = rows
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td><td>${r.name}</td><td>${r.phone}</td>` +
        `<td>${r.category || ""}</td><td>${r.source_type || ""}</td><td>${r.record_date || ""}</td></tr>`
    )
    .join("");
  const table =
    `<table border="1"><tr><th>S.No</th><th>Name</th><th>Phone</th><th>Category</th>` +
    `<th>Source</th><th>Date</th></tr>${body}</table>`;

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
// Patient Broadcast Hub
// ---------------------------------------------------------------------------

type MainView = "scheduler" | "wizard" | "history" | "banners";

export default function WhatsAppBroadcast({ user, hospital }: PatientBroadcastProps) {
  const [view, setView] = useState<MainView>("scheduler");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: "ok" | "err" | "warn"; msg: string } | null>(null);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyStatus, setHistoryStatus] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [templates, setTemplates] = useState<TemplateOption[]>([]);

  const [banners, setBanners] = useState<Banner[]>([]);
  const [globalBannerUrl, setGlobalBannerUrl] = useState("");
  const [globalDraftUrl, setGlobalDraftUrl] = useState("");
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [bannerSearch, setBannerSearch] = useState("");

  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [monthOffset, setMonthOffset] = useState(0);
  const [calCategory, setCalCategory] = useState("all");
  const [scheduleModal, setScheduleModal] = useState(false);
  /** Festival the dialog was opened for, so it can name the broadcast. */
  const [scheduleTitle, setScheduleTitle] = useState<string>("");
  const [wizardMediaUrl, setWizardMediaUrl] = useState<string>("");

  /**
   * Broadcast rules + pacing. The chosen rate is remembered on the device and
   * sent with every trigger; the server clamps it to 100/s regardless.
   */
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [rules, setRules] = useState<RulesPayload | null>(null);
  const [ratePerSecond, setRatePerSecond] = useState<number>(() => {
    if (typeof window === "undefined") return 10;
    const stored = Number(window.localStorage.getItem("wa:broadcast-rate"));
    return Number.isFinite(stored) && stored >= 1 && stored <= 100 ? Math.round(stored) : 10;
  });
  /** Campaign that is currently sending / being tested, and live progress text. */
  const [runningId, setRunningId] = useState<number | null>(null);
  const [stoppingId, setStoppingId] = useState<number | null>(null);
  const [runProgress, setRunProgress] = useState("");
  const [stopPickerOpen, setStopPickerOpen] = useState(false);
  /** Test numbers (max 5) saved with the rules. */
  const [testNumbers, setTestNumbers] = useState<string[]>([]);
  const [testNumberDraft, setTestNumberDraft] = useState("");
  const [savingRules, setSavingRules] = useState(false);
  /** Campaign waiting for the admin's approval popup. */
  const [approval, setApproval] = useState<{ campaignId: number; numbers: string[] } | null>(null);
  const [approving, setApproving] = useState(false);

  const saveRate = (value: number) => {
    const next = Math.min(100, Math.max(1, Math.round(value)));
    setRatePerSecond(next);
    try {
      window.localStorage.setItem("wa:broadcast-rate", String(next));
    } catch {
      /* storage unavailable */
    }
  };

  const galleryInputRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((type: "ok" | "err" | "warn", msg: string) => {
    setNotice({ type, msg });
    window.setTimeout(() => setNotice(null), 4200);
  }, []);

  // Load the saved rules once so the header strip shows real values.
  useEffect(() => {
    let active = true;
    fetch("/api/campaigns/rules")
      .then((r) => r.json())
      .then((j: { success?: boolean; data?: RulesPayload }) => {
        if (!active || !j?.success || !j.data) return;
        setRules(j.data);
        setTestNumbers(j.data.testNumbers ?? []);
        if (typeof j.data.defaultRatePerSecond === "number") saveRate(j.data.defaultRatePerSecond);
      })
      .catch(() => {
        /* header strip falls back to defaults */
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------------
  // Data fetching
  // ------------------------------------------------------------------

  const fetchCampaigns = useCallback(async () => {
    const params = new URLSearchParams();
    if (historyStatus) params.set("status", historyStatus);
    if (historySearch) params.set("search", historySearch);
    params.set("page", String(historyPage));
    params.set("limit", "20");
    const data = await fetchJson<{ campaigns: Campaign[]; pagination: { totalRecords: number } }>(
      `/api/campaigns?${params.toString()}`
    );
    if (!data) return;
    setCampaigns(data.campaigns || []);
    setHistoryTotal(data.pagination?.totalRecords || 0);
  }, [historyStatus, historySearch, historyPage]);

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await Promise.all([fetchCampaigns(), fetchTemplates(), fetchBanners()]);
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchCampaigns, fetchTemplates, fetchBanners]);

  // ------------------------------------------------------------------
  // Derived data
  // ------------------------------------------------------------------

  const scheduledCampaigns = useMemo(
    () => campaigns.filter((c) => (c.status || "").toLowerCase() === "scheduled"),
    [campaigns]
  );

  const stats = useMemo(() => {
    const totalMessages = campaigns.reduce((sum, c) => sum + (c.recipient_count || 0), 0);
    const delivered = campaigns.reduce((sum, c) => sum + (c.sent_count || 0), 0);
    const failed = campaigns.reduce((sum, c) => sum + (c.failed_count || 0), 0);
    return { totalMessages, delivered, failed };
  }, [campaigns]);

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

  const visibleFestivals = useMemo(
    () => (calCategory === "all" ? FESTIVALS : FESTIVALS.filter((f) => f.category === calCategory)),
    [calCategory]
  );

  const upcomingFestivals = useMemo(() => {
    const today = todayIso();
    return FESTIVALS.filter((f) => f.date >= today).slice(0, 7);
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
        setCampaigns((prev) => prev.filter((c) => c.id !== id));
        notify("ok", "Campaign deleted");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleTrigger = async (id: number) => {
    setRunningId(id);
    try {
      // Chunked dispatch: keep calling until the backend reports done, so a 15k
      // campaign never sits in one long request.
      for (let hop = 0; hop < 200; hop += 1) {
        const res = await fetch(`/api/campaigns/${id}/trigger`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rate_per_second: ratePerSecond }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          message?: string;
          done?: boolean;
          stopped?: boolean;
          hasMore?: boolean;
          needsApproval?: boolean;
          testNumbers?: string[];
        };
        if (res.ok && data.needsApproval) {
          setApproval({ campaignId: id, numbers: data.testNumbers ?? [] });
          notify("warn", data.message || "Test messages sent — approve to start.");
          break;
        }
        if (!res.ok) {
          notify("err", data.message || "Failed to trigger campaign");
          break;
        }
        if (data.stopped) {
          notify("warn", data.message || "Campaign stopped");
          break;
        }
        if (!data.hasMore) {
          notify("ok", data.message || "Campaign finished");
          break;
        }
        setRunProgress(data.message || "Sending…");
      }
      await fetchCampaigns();
    } finally {
      setRunningId(null);
      setRunProgress("");
    }
  };

  const sendTest = async (id: number) => {
    setRunningId(id);
    try {
      const res = await fetch(`/api/campaigns/${id}/test`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      notify(res.ok ? "ok" : "err", data.message || "Test message request finished");
      await fetchCampaigns();
    } finally {
      setRunningId(null);
    }
  };

  /** Approve the test inside the popup, then start (or resume) the campaign. */
  const confirmApproval = async () => {
    if (!approval) return;
    setApproving(true);
    try {
      const res = await fetch(`/api/campaigns/${approval.campaignId}/approve`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        notify("err", data.message || "Could not approve the test.");
        return;
      }
      const id = approval.campaignId;
      setApproval(null);
      notify("ok", data.message || "Approved — starting the campaign.");
      await handleTrigger(id);
    } finally {
      setApproving(false);
    }
  };

  const approveCampaign = async (id: number) => {    setRunningId(id);
    try {
      const res = await fetch(`/api/campaigns/${id}/approve`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      notify(res.ok ? "ok" : "err", data.message || "Approval request finished");
      await fetchCampaigns();
    } finally {
      setRunningId(null);
    }
  };

  const stopCampaign = async (id: number) => {
    setStoppingId(id);
    try {
      const res = await fetch(`/api/campaigns/${id}/stop`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      notify(res.ok ? "warn" : "err", data.message || "Stop request finished");
      await fetchCampaigns();
    } finally {
      setStoppingId(null);
    }
  };

  const openRules = async () => {
    setRulesOpen(true);
    setRulesLoading(true);    try {
      const res = await fetch("/api/campaigns/rules");
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; data?: RulesPayload };
      if (res.ok && data.success && data.data) {
        setRules(data.data);
        setTestNumbers(data.data.testNumbers ?? []);
        if (typeof data.data.defaultRatePerSecond === "number") {
          saveRate(data.data.defaultRatePerSecond);
        }
      }
    } finally {
      setRulesLoading(false);
    }
  };

  const addTestNumber = () => {
    const digits = testNumberDraft.replace(/\D/g, "");
    if (digits.length < 8) {
      notify("err", "Enter a valid phone number (at least 8 digits).");
      return;
    }
    if (testNumbers.includes(digits)) {
      notify("warn", "That number is already in the list.");
      return;
    }
    if (testNumbers.length >= 5) {
      notify("err", "You can add at most 5 test numbers.");
      return;
    }
    setTestNumbers((prev) => [...prev, digits]);
    setTestNumberDraft("");
  };

  const saveRules = async () => {
    setSavingRules(true);
    try {
      const res = await fetch("/api/campaigns/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testNumbers, defaultRate: ratePerSecond }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        data?: { testNumbers?: string[] };
      };
      if (!res.ok || !data.success) {
        notify("err", data.message || "Could not save the broadcast rules.");
        return;
      }
      setTestNumbers(data.data?.testNumbers ?? testNumbers);
      notify("ok", data.message || "Broadcast rules saved.");
    } catch {
      notify("err", "Network error while saving the rules.");
    } finally {
      setSavingRules(false);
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
          {/* row 1 — identity + system badges */}
          <div className="cyber-bc-hud-top">
            <div className="cyber-bc-hud-pills">
              <span className="cyber-mode-pill active">
                <span className="hud-beacon" />
                <span>👥 Patient Festival &amp; Broadcast Hub</span>
              </span>
              <Link className="cyber-mode-pill" title="Switch to Doctor Broadcast Hub" href="/whatsapp-doctor-broadcast">
                <span>🩺</span> Doctor Broadcast ➔
              </Link>
            </div>
            <div className="cyber-bc-hud-meta">
              <span className="cyber-bc-sys-badge">SYSTEM: READY • META API 2026</span>
              {user?.name && <span className="cyber-bc-sys-badge">👤 {user.name}</span>}
            </div>
          </div>

          {/* row 2 — title + safety numbers */}
          <div className="cyber-bc-hud-row">
            <div className="cyber-bc-hud-titlewrap">
              <h2 className="cyber-title">WhatsApp Broadcast &amp; Festival Automation Hub</h2>
              <p className="cyber-subtitle">
                Festive greetings &amp; bulk broadcast to Camping Leads, OPD, IPD and Case Patients.
              </p>
            </div>

            {/* safety strip - the three numbers that govern every send */}
            <div className="cyber-bc-safety">
              <button type="button" className="cyber-bc-safety-chip tests" onClick={() => void openRules()} title="Test numbers — click to edit">
                <span className="label">Test numbers</span>
                <span className="value">{testNumbers.length}/5</span>
              </button>
              <button type="button" className="cyber-bc-safety-chip rate" onClick={() => void openRules()} title="Messages per second — click to change">
                <span className="label">Pacing</span>
                <span className="value">{ratePerSecond}/sec</span>
              </button>
              <span className={`cyber-bc-safety-chip ${rules?.sendingEnabled === false ? "off" : "live"}`} title="Live WhatsApp sending">
                <span className="label">Live sending</span>
                <span className="value">
                  {rules?.sendingEnabled === undefined ? "…" : rules.sendingEnabled ? "ON" : "OFF"}
                </span>
              </span>
              <button type="button" className="cyber-bc-safety-rules" onClick={() => void openRules()}>
                ⚙️ Rules
              </button>
            </div>
          </div>

          {/* row 3 — views */}
          <div className="cyber-bc-hud-tabs">
              <button
                type="button"
                className={`hud-nav-tab ${view === "scheduler" ? "active-scheduler" : ""}`}
                onClick={() => setView("scheduler")}
              >
                📅 Post Scheduler &amp; Calendar
              </button>
              <button
                type="button"
                className={`hud-nav-tab ${view === "wizard" ? "active-wizard" : ""}`}
                onClick={() => setView("wizard")}
              >
                ➕ Campaign Wizard
              </button>
              <button
                type="button"
                className={`hud-nav-tab ${view === "history" ? "active-history" : ""}`}
                onClick={() => setView("history")}
              >
                📊 Broadcast Logs ({historyTotal})
              </button>
              <button
                type="button"
                className={`hud-nav-tab ${view === "banners" ? "active-banner" : ""}`}
                onClick={() => setView("banners")}
              >
                🖼️ Banner Hub
              </button>

              <span className="cyber-bc-hud-divider" aria-hidden />

              <button type="button" className="hud-nav-tab rules" onClick={() => void openRules()} title="Broadcast rules & pacing">
                ⚙️ Broadcast Rules
              </button>
              <button
                type="button"
                className="hud-nav-tab stop"
                onClick={() => setStopPickerOpen(true)}
                title="Stop a running campaign"
              >
                ⏹ Stop Campaign
              </button>
            </div>
            {runProgress && <div className="cyber-bc-runbar">🚀 {runProgress}</div>}
        </div>

        {notice && <div className={`cyber-bc-notice ${notice.type}`}>{notice.msg}</div>}

        {loading ? (
          <div className="cyber-bc-loading">Loading broadcast data…</div>
        ) : (
          <div className="cyber-bc-stack">
            {/* ================= VIEW 1: SCHEDULER & FESTIVE CALENDAR ================= */}
            {view === "scheduler" && (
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
                  <div className="cyber-bc-panel">
                    <div className="cyber-bc-panel-head">
                      <div>
                        <h3>⚡ Quick Festive Scheduler</h3>
                        <p className="cyber-bc-panel-sub">Upcoming festivals, ready in one click.</p>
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
            )}

            {/* ================= VIEW 2: CAMPAIGN WIZARD ================= */}
            {view === "wizard" && (
              <CampaignWizard
                templates={templates}
                hospital={hospital}
                defaultDate={selectedDate}
                presets={PRESET_BANNERS}
                initialMediaUrl={wizardMediaUrl}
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
                    <span className="cyber-bc-stat-sub">Campaigns launched</span>
                  </div>
                  <div className="cyber-bc-stat-card accent-cyan">
                    <span className="cyber-bc-stat-label">Total Messages</span>
                    <span className="cyber-bc-stat-value">{stats.totalMessages}</span>
                    <span className="cyber-bc-stat-sub">Recipients targeted</span>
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
                    <h3>📊 Broadcast Logs &amp; Results</h3>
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
                          <th>Audience</th>
                          <th>Recipients</th>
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
                                {(() => {
                                  const status = (c.status || "").toLowerCase();
                                  const approved = Boolean(c.approved);
                                  const busy = runningId === c.id || stoppingId === c.id;
                                  const remaining = Math.max(0, (c.recipient_count || 0) - (c.cursor || 0));
                                  const expired =
                                    c.is_scheduled &&
                                    c.scheduled_at &&
                                    new Date(c.scheduled_at).getTime() < Date.now() &&
                                    status !== "completed";
                                  if (status === "completed") {
                                    return <span className="cyber-bc-status ok">✅ Done</span>;
                                  }
                                  return (
                                    <>
                                      {expired && (
                                        <span className="cyber-bc-status err" title="Scheduled time has passed">
                                          Expired
                                        </span>
                                      )}
                                      {status === "sending" ? (
                                        <button
                                          type="button"
                                          className="cyber-bc-btn tiny danger"
                                          onClick={() => void stopCampaign(c.id)}
                                          disabled={busy}
                                        >
                                          {stoppingId === c.id ? "Stopping…" : "⏹ Stop"}
                                        </button>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            className="cyber-bc-btn tiny ghost"
                                            onClick={() => void sendTest(c.id)}
                                            disabled={busy}
                                            title="Send one test message to the admin number"
                                          >
                                            {c.test_sent_at ? "Resend test" : "🧪 Test"}
                                          </button>
                                          {c.test_sent_at && !approved && (
                                            <button
                                              type="button"
                                              className="cyber-bc-btn tiny"
                                              onClick={() => void approveCampaign(c.id)}
                                              disabled={busy}
                                              title="Approve the test and unlock sending"
                                            >
                                              ✅ Approve
                                            </button>
                                          )}
                                          {approved && (
                                            <button
                                              type="button"
                                              className="cyber-bc-btn tiny"
                                              onClick={() => void handleTrigger(c.id)}
                                              disabled={busy}
                                              title={
                                                remaining > 0
                                                  ? `${remaining} recipient(s) remaining`
                                                  : "Start campaign"
                                              }
                                            >
                                              {runningId === c.id
                                                ? "Sending…"
                                                : status === "stopped"
                                                  ? `▶ Resume (${remaining})`
                                                  : "▶ Start"}
                                            </button>
                                          )}
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        className="cyber-bc-btn tiny danger"
                                        onClick={() => handleDelete(c.id)}
                                        disabled={deletingId === c.id}
                                      >
                                        {deletingId === c.id ? "…" : "Delete"}
                                      </button>
                                    </>
                                  );
                                })()}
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
          onClose={() => setScheduleModal(false)}
          onScheduled={(msg) => {
            setScheduleModal(false);
            notify("ok", msg);
            fetchCampaigns();
          }}
        />
      )}

      {/* ---------------- Broadcast rules ---------------- */}
      {rulesOpen && (
        <div className="cyber-bc-modal-backdrop" onClick={() => setRulesOpen(false)}>
          <div className="cyber-bc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cyber-bc-modal-head">
              <div>
                <h3>⚙️ Broadcast Rules</h3>
                <p>Pacing and safety rules that every campaign follows.</p>
              </div>
              <button type="button" onClick={() => setRulesOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>

            <div className="cyber-bc-modal-body">
              {rulesLoading && <p className="cyber-bc-panel-sub">Loading rules…</p>}

              <div className="cyber-bc-rule-rate">
                <div>
                  <label htmlFor="wa-rate">Messages per second</label>
                  <p>
                    Gateway pacing for every campaign. Hard ceiling{" "}
                    <b>{rules?.maxRatePerSecond ?? 100}</b> per second.
                  </p>
                </div>
                <div className="cyber-bc-rule-rate-ctl">
                  <input
                    id="wa-rate"
                    type="range"
                    min={1}
                    max={rules?.maxRatePerSecond ?? 100}
                    value={ratePerSecond}
                    onChange={(e) => saveRate(Number(e.target.value))}
                  />
                  <input
                    type="number"
                    min={1}
                    max={rules?.maxRatePerSecond ?? 100}
                    value={ratePerSecond}
                    onChange={(e) => saveRate(Number(e.target.value))}
                  />
                  <span>/ sec</span>
                </div>
                <p className="cyber-bc-rule-hint">
                  At {ratePerSecond}/s a 15,000-recipient campaign needs about{" "}
                  {Math.ceil(15000 / Math.max(1, ratePerSecond) / 60)} minute(s).
                </p>
              </div>

              <div className="cyber-bc-rule-flags">
                <span className={`cyber-bc-status ${rules?.sendingEnabled ? "ok" : "warn"}`}>
                  {rules?.sendingEnabled ? "Live sending enabled" : "Live sending disabled (WHATSAPP_SEND_ENABLED)"}
                </span>
                <span className="cyber-bc-status">
                  Fallback admin: <b>{rules?.adminPhone || "not configured"}</b>
                </span>
              </div>

              {/* test numbers */}
              <div className="cyber-bc-rule-tests">
                <div className="cyber-bc-rule-tests-head">
                  <div>
                    <label>Test numbers</label>
                    <p>
                      Each campaign sends the message to these numbers first, then waits for your approval
                      popup. Maximum <b>{rules?.maxTestNumbers ?? 5}</b> numbers.
                    </p>
                  </div>
                  <span className="cyber-bc-status">{testNumbers.length}/{rules?.maxTestNumbers ?? 5}</span>
                </div>

                <div className="cyber-bc-test-chips">
                  {testNumbers.length === 0 ? (
                    <span className="cyber-bc-test-empty">
                      No test numbers yet — the WhatsApp admin number will be used.
                    </span>
                  ) : (
                    testNumbers.map((n) => (
                      <span key={n} className="cyber-bc-test-chip">
                        {n}
                        <button
                          type="button"
                          onClick={() => setTestNumbers((prev) => prev.filter((x) => x !== n))}
                          aria-label={`Remove ${n}`}
                        >
                          ✕
                        </button>
                      </span>
                    ))
                  )}
                </div>

                <div className="cyber-bc-test-add">
                  <input
                    value={testNumberDraft}
                    onChange={(e) => setTestNumberDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTestNumber();
                      }
                    }}
                    placeholder="e.g. 918240358095"
                    inputMode="tel"
                    disabled={testNumbers.length >= (rules?.maxTestNumbers ?? 5)}
                  />
                  <button
                    type="button"
                    className="cyber-bc-btn tiny"
                    onClick={addTestNumber}
                    disabled={testNumbers.length >= (rules?.maxTestNumbers ?? 5)}
                  >
                    + Add
                  </button>
                </div>
              </div>

              <ul className="cyber-bc-rule-list">
                {(rules?.rules ?? []).map((r) => (
                  <li key={r.key}>
                    <b>{r.title}</b>
                    <span>{r.detail}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="cyber-bc-modal-foot">
              <button type="button" className="cyber-bc-btn ghost" onClick={() => setRulesOpen(false)}>
                Close
              </button>
              <button
                type="button"
                className="cyber-bc-btn"
                onClick={() => void saveRules()}
                disabled={savingRules}
              >
                {savingRules ? "Saving…" : "Save rules"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Test approval popup ---------------- */}
      {approval && (
        <div className="cyber-bc-modal-backdrop" onClick={() => !approving && setApproval(null)}>
          <div className="cyber-bc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cyber-bc-modal-head">
              <div>
                <h3>✅ Approve test message to start</h3>
                <p>The campaign has not reached patients yet.</p>
              </div>
              <button type="button" onClick={() => setApproval(null)} aria-label="Close" disabled={approving}>
                ✕
              </button>
            </div>
            <div className="cyber-bc-modal-body">
              <div className="cyber-bc-approve-box">
                <p>
                  A test copy was sent to{" "}
                  <b>{approval.numbers.length} number{approval.numbers.length === 1 ? "" : "s"}</b>. Check the
                  wording, image and link on those handsets.
                </p>
                <ul className="cyber-bc-approve-numbers">
                  {approval.numbers.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
                <p className="cyber-bc-rule-hint">
                  Nothing is sent to the real recipient list until you approve.
                </p>
              </div>
            </div>
            <div className="cyber-bc-modal-foot">
              <button
                type="button"
                className="cyber-bc-btn ghost"
                onClick={() => setApproval(null)}
                disabled={approving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="cyber-bc-btn"
                onClick={() => void confirmApproval()}
                disabled={approving}
              >
                {approving ? "Starting…" : "Approve & start campaign"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- Stop campaign picker ---------------- */}
      {stopPickerOpen && (
        <div className="cyber-bc-modal-backdrop" onClick={() => setStopPickerOpen(false)}>
          <div className="cyber-bc-modal" onClick={(e) => e.stopPropagation()}>
            <div className="cyber-bc-modal-head">
              <div>
                <h3>⏹ Stop a running campaign</h3>
                <p>
                  Stopped campaigns remember who already received the message — a resend continues from the
                  remaining recipients only.
                </p>
              </div>
              <button type="button" onClick={() => setStopPickerOpen(false)} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="cyber-bc-modal-body">
              {campaigns.filter((c) => ["sending", "approved", "scheduled", "pending"].includes((c.status || "").toLowerCase())).length === 0 ? (
                <p className="cyber-bc-panel-sub">No campaign is currently running or waiting to start.</p>
              ) : (
                <ul className="cyber-bc-stop-list">
                  {campaigns
                    .filter((c) => ["sending", "approved", "scheduled", "pending"].includes((c.status || "").toLowerCase()))
                    .map((c) => (
                      <li key={c.id}>
                        <div>
                          <b>{c.name}</b>
                          <span>
                            {c.status} · {c.sent_count}/{c.recipient_count} sent
                            {c.scheduled_date ? ` · ${c.scheduled_date} ${c.scheduled_time ?? ""}` : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="cyber-bc-btn tiny danger"
                          onClick={() => void stopCampaign(c.id)}
                          disabled={stoppingId === c.id}
                        >
                          {stoppingId === c.id ? "Stopping…" : "Stop"}
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </div>
            <div className="cyber-bc-modal-foot">
              <button type="button" className="cyber-bc-btn ghost" onClick={() => setStopPickerOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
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
  { title: "Audience Selection", sub: "Multi-Source Lead Filter" },
  { title: "Timeline & Schedule", sub: "Timing & Launch" },
];

const CAMPAIGN_TYPES = [
  { key: "festival", emoji: "🎉", label: "Festival Greeting" },
  { key: "health-camp", emoji: "🏥", label: "Health Camp" },
  { key: "checkup", emoji: "🩺", label: "Health Check-up" },
  { key: "follow-up", emoji: "📞", label: "Follow-up" },
  { key: "custom", emoji: "✏️", label: "Custom" },
];

const QUICK_RANGES: Array<{ label: string; days: number }> = [
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 90 days", days: 90 },
];

function CampaignWizard({
  templates,
  hospital,
  defaultDate,
  presets,
  initialMediaUrl,
  onCreated,
}: {
  templates: TemplateOption[];
  hospital: HospitalLite | null;
  defaultDate: string;
  presets: Array<{ name: string; image: string }>;
  initialMediaUrl: string;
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

  const [sources, setSources] = useState<string[]>([]);
  const [useDateFilter, setUseDateFilter] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [contactSearch, setContactSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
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

  const effectiveSource = useMemo(() => (sources.length === 0 ? "all" : sources.join(",")), [sources]);

  const recipientQuery = useMemo(() => {
    const params = new URLSearchParams();
    params.set("source", effectiveSource);
    // `all` matches the legacy screens: 50 000 rows per source instead of the
    // 25 000 default, so a full audience sweep is not silently truncated.
    params.set("limit", "all");
    if (useDateFilter) {
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
    }
    if (debouncedSearch) params.set("search", debouncedSearch);
    return params.toString();
  }, [effectiveSource, useDateFilter, startDate, endDate, debouncedSearch]);

  useEffect(() => {
    if (step !== 4) return;
    let cancelled = false;
    (async () => {
      setLoadingRecipients(true);
      const data = await fetchJson<{ data: Recipient[] }>(
        `/api/campaigns/recipient-contacts?${recipientQuery}`
      );
      if (cancelled) return;
      const rows = data?.data || [];
      setRecipients(rows);
      // Default the whole filtered audience to selected.
      setSelected(Object.fromEntries(rows.map((r) => [r.phone, true])));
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
    () => recipients.reduce((sum, r) => sum + (selected[r.phone] ? 1 : 0), 0),
    [recipients, selected]
  );

  const selectedRows = useMemo(() => recipients.filter((r) => selected[r.phone]), [recipients, selected]);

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

  const toggleSource = (key: string) => {
    setSources((prev) => (prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]));
  };

  const applyQuickRange = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    setStartDate(toIso(start));
    setEndDate(toIso(end));
    setUseDateFilter(true);
  };

  const toggleAllRecipients = (checked: boolean) => {
    setSelected(Object.fromEntries(recipients.map((r) => [r.phone, checked])));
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
    const audience = sources.length === 0 ? "all" : "custom";
    const recipientsToSend = selectedRows.length > 0 ? selectedRows : recipients;
    if (launchMode === "immediate" && recipientsToSend.length === 0) {
      setResult({ ok: false, msg: "Select at least one recipient" });
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        description,
        campaign_type: campaignType,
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
              <label>Internal description (not sent to patients)</label>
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
            <h3>Audience Selection</h3>
            <div className="cyber-bc-source-panel">
              <div className="cyber-bc-cat-pills">
                <button
                  type="button"
                  className={`cyber-bc-chip ${sources.length === 0 ? "active" : ""}`}
                  onClick={() => setSources([])}
                >
                  🎯 All Sources Combined
                </button>
                {SOURCE_OPTIONS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className={`cyber-bc-chip ${sources.includes(s.key) ? "active" : ""}`}
                    title={s.desc}
                    onClick={() => toggleSource(s.key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="cyber-bc-date-filter">
                <label className="cyber-bc-switch">
                  <input
                    type="checkbox"
                    checked={useDateFilter}
                    onChange={(e) => setUseDateFilter(e.target.checked)}
                  />
                  <span>Filter by visit date</span>
                </label>
                {useDateFilter && (
                  <>
                    <input
                      type="date"
                      className="cyber-bc-input"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                    <span>to</span>
                    <input
                      type="date"
                      className="cyber-bc-input"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                    {QUICK_RANGES.map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        className="cyber-bc-btn tiny ghost"
                        onClick={() => applyQuickRange(r.days)}
                      >
                        {r.label}
                      </button>
                    ))}
                  </>
                )}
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
                placeholder="Search by name, phone or registration no…"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
              />
              {loadingRecipients && <span className="cyber-bc-panel-sub">Loading recipients…</span>}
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
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Category</th>
                    <th>Source</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recipients.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="cyber-bc-empty">
                        {loadingRecipients ? "Loading recipients…" : "No recipients found for this filter."}
                      </td>
                    </tr>
                  ) : (
                    recipients.slice(0, 300).map((r) => (
                      <tr key={r.phone}>
                        <td>
                          <input
                            type="checkbox"
                            checked={!!selected[r.phone]}
                            onChange={(e) =>
                              setSelected((prev) => ({ ...prev, [r.phone]: e.target.checked }))
                            }
                          />
                        </td>
                        <td>{r.name}</td>
                        <td>{r.phone}</td>
                        <td>{r.category}</td>
                        <td>{r.source_type}</td>
                        <td>{r.record_date}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {recipients.length > 300 && (
              <p className="cyber-bc-panel-sub">
                Showing the first 300 of {recipients.length} recipients. All {recipients.length} will be included.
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
                <strong>{campaignType}</strong>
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
                <span>Audience</span>
                <strong>{sources.length === 0 ? "All Sources Combined" : sources.join(", ")}</strong>
              </div>
              <div className="cyber-bc-review-row">
                <span>Recipients</span>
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

/** Audience pools, mapped to the sources `recipient-contacts` understands. */
const AUDIENCE_OPTIONS: Array<{ key: string; label: string; source: string }> = [
  { key: "test_only", label: "🧪 Testing Numbers (2)", source: "test_numbers" },
  { key: "camping", label: "🏕️ Camping Leads", source: "camping_leads" },
  { key: "opd", label: "🩺 OPD Patient Visits", source: "opd_visits" },
  { key: "indoor", label: "🏥 Indoor Admissions", source: "indoor_admissions" },
  { key: "all", label: "🌐 All Patients Across All Sources", source: "all" },
];

const HOUR_PRESETS: Array<{ value: string; label: string }> = [
  { value: "03:00", label: "3 AM (Mahalaya Dawn)" },
  { value: "08:00", label: "08:00" },
  { value: "10:00", label: "10:00" },
  { value: "18:00", label: "18:00" },
];

type ModalDatePreset = "allTime" | "today" | "last7" | "last30" | "thisMonth";

const MODAL_DATE_PRESETS: Array<{ key: ModalDatePreset; label: string }> = [
  { key: "allTime", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "last7", label: "Last 7 Days" },
  { key: "last30", label: "Last 30 Days" },
  { key: "thisMonth", label: "This Month" },
];

/**
 * The dialog runs as three steps. Splitting the four legacy section cards this
 * way keeps each screen short: 1 schedules it, 2 picks the audience, 3 picks the
 * copy and the banner. Every step is directly reachable from the stepper.
 */
const SCHEDULE_STEPS: Array<{ key: string; label: string }> = [
  { key: "schedule", label: "Schedule" },
  { key: "audience", label: "Audience" },
  { key: "message", label: "Message" },
];

function modalDateRange(preset: ModalDatePreset): {
  useDateFilter: boolean;
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  if (preset === "allTime") return { useDateFilter: false, startDate: "", endDate: "" };
  if (preset === "today") return { useDateFilter: true, startDate: toIso(now), endDate: toIso(now) };
  if (preset === "thisMonth") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { useDateFilter: true, startDate: toIso(first), endDate: toIso(now) };
  }
  const start = new Date();
  start.setDate(now.getDate() - (preset === "last7" ? 7 : 30));
  return { useDateFilter: true, startDate: toIso(start), endDate: toIso(now) };
}

function ScheduleModal({
  templates,
  preselectedDate,
  hospitalName,
  globalBannerUrl,
  presets,
  galleryCount,
  initialTitle,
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
  onClose: () => void;
  onScheduled: (msg: string) => void;
}) {
  const [name, setName] = useState(initialTitle ? `${initialTitle} Broadcast` : "Festival Broadcast");
  const [dateTime, setDateTime] = useState(`${preselectedDate}T09:00`);
  // Test numbers are the safe default: a mis-tap can never reach real patients.
  const [audience, setAudience] = useState("test_only");
  const [searchQuery, setSearchQuery] = useState("");
  const [useDateFilter, setUseDateFilter] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [campingId, setCampingId] = useState("");
  const [campings, setCampings] = useState<Array<{ camping_id: number; camping_name: string }>>([]);
  const [templateKey, setTemplateKey] = useState(templates[0]?.key || "");
  const [bannerUrl, setBannerUrl] = useState(globalBannerUrl || "");

  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [checkingCount, setCheckingCount] = useState(false);
  const [showList, setShowList] = useState(false);
  const [listSearch, setListSearch] = useState("");

  const [uploading, setUploading] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Wizard position. `stepDir` only drives the enter animation, so going back
  // slides the content in from the other side.
  const [step, setStep] = useState(1);
  const [stepDir, setStepDir] = useState<"fwd" | "back">("fwd");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const audienceOption = AUDIENCE_OPTIONS.find((o) => o.key === audience) || AUDIENCE_OPTIONS[0];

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
  const audienceText = audienceOption.label.replace(/^\S+\s*/, "");

  // The camp picker is only interesting for camp leads, so fetch lazily.
  useEffect(() => {
    if (audience !== "camping" || campings.length > 0) return;
    let cancelled = false;
    (async () => {
      const data = await fetchJson<{ data: Array<{ camping_id: number; camping_name: string }> }>(
        "/api/camping?limit=200"
      );
      if (!cancelled) setCampings(data?.data || []);
    })();
    return () => {
      cancelled = true;
    };
  }, [audience, campings.length]);

  const filteredRecipients = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return recipients;
    const digits = q.replace(/[^0-9]/g, "");
    return recipients.filter((r) => {
      const nameMatch = (r.name || "").toLowerCase().includes(q);
      const phoneMatch =
        (r.phone || "").includes(q) || (digits.length >= 3 && (r.phone || "").includes(digits));
      const sourceMatch = String(r.source_type || r.category || "")
        .toLowerCase()
        .includes(q);
      return nameMatch || phoneMatch || sourceMatch;
    });
  }, [recipients, listSearch]);

  const checkRecipients = async (): Promise<Recipient[]> => {
    setCheckingCount(true);
    setError(null);
    try {
      const params = new URLSearchParams({ source: audienceOption.source, limit: "all" });
      if (audience === "camping" && campingId) params.set("camping_id", campingId);
      if (useDateFilter) {
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      }
      if (searchQuery.trim()) params.set("search", searchQuery.trim());

      const data = await fetchJson<{ data: Recipient[]; total?: number }>(
        `/api/campaigns/recipient-contacts?${params.toString()}`
      );
      const rows = data?.data || [];
      setRecipients(rows);
      setRecipientCount(typeof data?.total === "number" ? data.total : rows.length);
      setShowList(false);
      setListSearch("");
      return rows;
    } finally {
      setCheckingCount(false);
    }
  };

  const applyPreset = (preset: ModalDatePreset) => {
    const range = modalDateRange(preset);
    setUseDateFilter(range.useDateFilter);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    // The preview no longer describes the filter, so invalidate it.
    setRecipientCount(null);
  };

  const handleBannerUpload = async (file: File | null) => {
    if (!file) return;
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
        setError("No recipients found for this audience and date filter. Try the test numbers.");
        return;
      }

      const [date, time] = dateTime.split("T");
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          campaign_type: "festival",
          target_group: audience,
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
                <h4 className="cyber-bc-section-title">Target audience</h4>
                <span className="cyber-bc-section-hint">Who receives it</span>
                {recipientCount !== null && (
                  <div className="cyber-bc-section-right">
                    <span className={`cyber-bc-status ${recipientCount > 0 ? "ok" : "err"}`}>
                      {recipientCount.toLocaleString()} found
                    </span>
                  </div>
                )}
              </div>
              <div className="cyber-bc-section-body">
                <div className="cyber-bc-field-row">
                  <div className="cyber-bc-field">
                    <label>Target audience pool</label>
                    <select
                      className="cyber-bc-select"
                      value={audience}
                      onChange={(e) => {
                        setAudience(e.target.value);
                        setRecipientCount(null);
                      }}
                    >
                      {AUDIENCE_OPTIONS.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="cyber-bc-field">
                    <label>Search patient name / phone (optional)</label>
                    <div className="cyber-bc-input-row">
                      <input
                        type="search"
                        className="cyber-bc-input"
                        placeholder="e.g. 7003254697 or Rahul"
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
                </div>

                {audience === "camping" && campings.length > 0 && (
                  <div className="cyber-bc-field">
                    <label>Select camp event (optional)</label>
                    <select
                      className="cyber-bc-select"
                      value={campingId}
                      onChange={(e) => {
                        setCampingId(e.target.value);
                        setRecipientCount(null);
                      }}
                    >
                      <option value="">— All camping leads —</option>
                      {campings.map((c) => (
                        <option key={c.camping_id} value={c.camping_id}>
                          {c.camping_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="cyber-bc-subcard">
                  <div className="cyber-bc-subcard-head">
                    <label className="cyber-bc-switch">
                      <input
                        type="checkbox"
                        checked={useDateFilter}
                        onChange={(e) => {
                          setUseDateFilter(e.target.checked);
                          setRecipientCount(null);
                        }}
                      />
                      <span>📅 Date range filter ({useDateFilter ? "ON" : "All-time leads"})</span>
                    </label>
                    <button
                      type="button"
                      className="cyber-bc-btn tiny"
                      disabled={checkingCount}
                      onClick={() => void checkRecipients()}
                    >
                      {checkingCount ? "⏳ Checking…" : "🔍 Check recipient count"}
                    </button>
                  </div>

                  <div className="cyber-bc-time-presets">
                    <span className="cyber-bc-hint">Quick presets:</span>
                    {MODAL_DATE_PRESETS.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        className={`cyber-bc-chip ${p.key === "allTime" && !useDateFilter ? "active" : ""}`}
                        onClick={() => applyPreset(p.key)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {useDateFilter && (
                    <div className="cyber-bc-field-row">
                      <div className="cyber-bc-field">
                        <label>From date</label>
                        <input
                          type="date"
                          className="cyber-bc-input"
                          value={startDate}
                          onChange={(e) => {
                            setStartDate(e.target.value);
                            setRecipientCount(null);
                          }}
                        />
                      </div>
                      <div className="cyber-bc-field">
                        <label>To date</label>
                        <input
                          type="date"
                          className="cyber-bc-input"
                          value={endDate}
                          onChange={(e) => {
                            setEndDate(e.target.value);
                            setRecipientCount(null);
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {recipientCount !== null &&
                    (recipientCount > 0 ? (
                      <div className="cyber-bc-recipient-summary">
                        <div className="cyber-bc-recipient-summary-head">
                          <span>
                            🎯 <strong>{recipientCount.toLocaleString()}</strong> matching contacts
                            locked for broadcast!
                          </span>
                          <span className="cyber-bc-status ok">Verified active audience</span>
                        </div>
                        <div className="cyber-bc-export-group">
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => setShowList((v) => !v)}
                          >
                            {showList ? "▲ Hide list" : `👁️ View list (${recipientCount.toLocaleString()})`}
                          </button>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => exportAudience(recipients, hospitalName, "excel")}
                          >
                            ⬇ Excel
                          </button>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => exportAudience(recipients, hospitalName, "word")}
                          >
                            ⬇ Word
                          </button>
                          <button
                            type="button"
                            className="cyber-bc-btn tiny ghost"
                            onClick={() => exportAudience(recipients, hospitalName, "pdf")}
                          >
                            ⬇ PDF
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
                                Showing {filteredRecipients.length} of {recipients.length} contacts
                              </span>
                            </div>
                            <div className="cyber-bc-table-wrap cyber-bc-recipient-table cyber-bc-list-scroll">
                              <table className="cyber-bc-table">
                                <thead>
                                  <tr>
                                    <th>#</th>
                                    <th>Phone number</th>
                                    <th>Patient name</th>
                                    <th>Category / source</th>
                                    <th>Record date</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {filteredRecipients.slice(0, 300).map((r, i) => (
                                    <tr key={r.id || r.phone}>
                                      <td>{i + 1}</td>
                                      <td>📞 +{r.phone}</td>
                                      <td>{r.name || "Valued Patient"}</td>
                                      <td>{r.category || r.source_type || "General"}</td>
                                      <td>{r.record_date || "N/A"}</td>
                                    </tr>
                                  ))}
                                  {filteredRecipients.length === 0 && (
                                    <tr>
                                      <td colSpan={5} className="cyber-bc-empty">
                                        No matching recipients for this search.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                            {filteredRecipients.length > 300 && (
                              <p className="cyber-bc-hint">
                                Showing the first 300 in scroll view — use Excel / Word / PDF to export
                                all {recipients.length.toLocaleString()} contacts.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="cyber-bc-notice err">
                        ⚠️ 0 matching contacts found!{" "}
                        {useDateFilter
                          ? `No patients found between ${startDate || "…"} and ${endDate || "…"}. Try "Last 30 Days" or "All Time".`
                          : "No contacts found for this audience pool or search query."}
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
                "Recipients are counted when you schedule."
              ) : (
                <>
                  <strong>{recipientCount.toLocaleString()}</strong> recipients ready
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
