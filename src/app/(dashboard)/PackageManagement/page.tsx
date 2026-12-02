/* eslint-disable react/no-unescaped-entities, @next/next/no-css-tags, react-hooks/exhaustive-deps, @typescript-eslint/ban-ts-comment */
// @ts-nocheck
'use client'
/**
 * Full port of the legacy Vite PackageManagement page (Booking App).
 * Kept close to the original markup/logic so the Dashboard, Packages,
 * Purchases and Date-Wise Report tabs behave exactly like the live app.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'react-toastify'

function OverlayScrollbarsComponent({ children, style }) {
  return (
    <div style={{ ...style, overflowY: 'auto' }}>
      {children}
    </div>
  )
}

const axiosInstance = {
  async request(method, url, body, config) {
    let target = String(url).replace(/^\/admin\/packages/, '/api/health-packages')
    if (config?.params) {
      const qs = new URLSearchParams()
      for (const [key, value] of Object.entries(config.params)) {
        if (value !== undefined && value !== null && value !== '') qs.set(key, String(value))
      }
      const q = qs.toString()
      if (q) target += (target.includes('?') ? '&' : '?') + q
    }
    const init = { method, cache: 'no-store' }
    if (body !== undefined) {
      if (body instanceof FormData) {
        init.body = body
      } else if (typeof body === 'string') {
        init.body = body
        init.headers = { 'Content-Type': 'application/json' }
      } else {
        init.body = JSON.stringify(body)
        init.headers = { 'Content-Type': 'application/json' }
      }
    }
    const res = await fetch(target, init)
    let data
    try {
      data = await res.json()
    } catch {
      data = { success: false, message: `Request failed (${res.status})` }
    }
    if (!res.ok || data?.success === false) {
      const err = new Error(data?.message || `Request failed (${res.status})`)
      err.response = { data, status: res.status }
      throw err
    }
    return { data }
  },
  get(url, config) {
    return this.request('GET', url, undefined, config)
  },
  post(url, body, config) {
    return this.request('POST', url, body, config)
  },
  put(url, body, config) {
    return this.request('PUT', url, body, config)
  },
  patch(url, body, config) {
    return this.request('PATCH', url, body, config)
  },
  delete(url, config) {
    return this.request('DELETE', url, undefined, config)
  },
}

function getHtmlReportHeader(reportTitle, reportMeta = '') {
  let hospitalSettings = {}
  try {
    hospitalSettings = JSON.parse(localStorage.getItem('hospitalSettings')) || {}
  } catch {
    /* ignore */
  }
  const hospitalName = hospitalSettings.hospitalName || 'LORDS HEALTH CARE (NURSING HOME)'
  const addressDetails =
    hospitalSettings.address ||
    '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.'
  const phone = hospitalSettings.phone || '8272904444 | Helpline: 7003378414 | Toll Free: 1800-309-0895'
  const email = hospitalSettings.email || 'patientdesk@lordshealthcare.org'
  const website = hospitalSettings.website || 'www.lordshealthcare.org'
  const logoTimestamp = hospitalSettings.logoTimestamp || Date.now()
  const logoUrl = `/assets/lords.png?t=${logoTimestamp}`

  return `
    <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px; font-family: 'Segoe UI', Arial, sans-serif;">
      <tr>
        <td style="width: 80px; text-align: left; vertical-align: middle; border: none; padding: 0;">
          <img src="${logoUrl}" style="width: 80px; height: auto; display: block;" alt="Logo"/>
        </td>
        <td style="text-align: center; padding: 0 10px; vertical-align: middle; border: none;">
          <div style="font-size: 20px; font-weight: 800; margin: 0; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">${hospitalName}</div>
          ${hospitalName.toUpperCase().includes('LORDS') ? '<div style="font-size: 11px; font-weight: bold; margin: 3px 0 0 0; color: #555;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
          <div style="font-size: 11px; line-height: 1.4; margin-top: 5px; color: #333;">
            ${addressDetails.split('\\n').join('<br/>').split('\n').join('<br/>')}<br/>
            Email: ${email} | Website: ${website}<br/>
            Phone: ${phone}
          </div>
        </td>
        <td style="width: 180px; text-align: right; vertical-align: middle; border: none; padding: 0; font-size: 10px; font-weight: bold; color: #000; line-height: 1.4;">
          <div style="font-size: 13px; color: red; text-transform: uppercase; margin-bottom: 4px; font-weight: 800;">${reportTitle}</div>
          ${reportMeta}
        </td>
      </tr>
    </table>
    <hr style="margin: 8px 0; border: none; border-top: 2px solid #000;"/>
  `
}


/**
 * High-performance client-side image compressor.
 * Downscales and compresses images in ~50ms using HTML5 Canvas.
 * Reduces 5MB-10MB photos to ~100KB-150KB WebP/JPEG, making uploads near-instantaneous.
 */
const compressImageClientSide = (file, maxWidth = 1200, quality = 0.82) => {
  return new Promise((resolve) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      return resolve(file);
    }
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (e) => {
      const img = new Image();
      img.src = e.target.result;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let { width, height } = img;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            const compressed = new File(
              [blob],
              file.name.replace(/\.[^/.]+$/, "") + ".webp",
              { type: "image/webp", lastModified: Date.now() }
            );
            resolve(compressed);
          },
          "image/webp",
          quality
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
};

export default function PackageManagementPage() {
  const router = useRouter();
  const navigate = (path, options) => {
    if (options?.state) {
      try {
        sessionStorage.setItem('lords:package-entry-prefill', JSON.stringify(options.state))
      } catch {
        /* ignore */
      }
    }
    router.push(path)
  };

  // Redirect to Case Entry with prefilled package data and tests
  const handleRedirectToCaseEntry = (purchase) => {
    const masterPkg = packages.find((x) => x.id === purchase.packageId);
    const services = purchase.package?.services?.length
      ? purchase.package.services
      : masterPkg?.services || [];

    const packageTests = services.map((s, idx) => ({
      id: s.id || ('pkg_srv_' + idx),
      test_name: s.serviceName || s.name || 'Test',
      serviceName: s.serviceName || s.name || 'Test',
      price: 0,
      rate: 0,
    }));

    navigate('/CaseEntry', {
      state: {
        fromPackageBooking: true,
        packageBookingId: purchase.id,
        packageData: {
          ...purchase,
          patient_name: purchase.patient?.fullName || purchase.patientName || '',
          patient_phone: purchase.patient?.mobileNo || purchase.patientPhone || '',
          patient_email: purchase.patient?.email || '',
          patient_id: purchase.patient?.id || purchase.patientId || '',
          patient_gender: purchase.patient?.gender || '',
          patient_age: purchase.patient?.age || '',
          patient_address: purchase.patient?.address || '',
          package_name: purchase.package?.packageName || '',
          package_price: purchase.purchaseAmount || purchase.package?.packagePrice || 0,
          payment_status: purchase.paymentStatus || '',
          payment_method: purchase.paymentMethod || '',
          transaction_id: purchase.transactionId || '',
          services: services,
          tests: packageTests,
        },
      },
    });
  };

  // Master data
  const [packages, setPackages] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [statistics, setStatistics] = useState({});
  const [loading, setLoading] = useState(true);

  // Tabs: 'dashboard' | 'packages' | 'purchases' | 'report'
  const [activeTab, setActiveTab] = useState("dashboard");

  // Filter & Search states
  const [packageTypeFilter, setPackageTypeFilter] = useState("all"); // 'all' | 'normal' | 'diagnostic' | 'active' | 'inactive'
  const [packageSearchQuery, setPackageSearchQuery] = useState("");

  // Purchases filter state (Default to TODAY)
  const todayStr = useMemo(() => new Date().toISOString().split("T")[0], []);
  const [purchaseDatePreset, setPurchaseDatePreset] = useState("today");
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [purchaseTypeFilter, setPurchaseTypeFilter] = useState("all");
  const [purchaseSearchQuery, setPurchaseSearchQuery] = useState("");

  // Super Premium Report Generator states
  const [reportDatePreset, setReportDatePreset] = useState("all"); // 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'last_month' | 'year' | 'custom'
  const [reportFromDate, setReportFromDate] = useState("");
  const [reportToDate, setReportToDate] = useState("");
  const [reportCategoryFilter, setReportCategoryFilter] = useState("all"); // 'all' | 'normal' | 'diagnostic'
  const [reportPackageFilter, setReportPackageFilter] = useState("all");
  const [reportPaymentStatusFilter, setReportPaymentStatusFilter] = useState("all"); // 'all' | 'completed' | 'pending' | 'failed'
  const [reportSearchQuery, setReportSearchQuery] = useState("");
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportPage, setReportPage] = useState(1);
  const [reportPerPage, setReportPerPage] = useState(10);
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  // Pagination states
  const [packagePage, setPackagePage] = useState(1);
  const [packagePerPage, setPackagePerPage] = useState(10);

  const [purchasePage, setPurchasePage] = useState(1);
  const [purchasePerPage, setPurchasePerPage] = useState(10);

  const [dashboardPage, setDashboardPage] = useState(1);
  const [dashboardPerPage, setDashboardPerPage] = useState(5);

  // Drawer & Form state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [imageCompressing, setImageCompressing] = useState(false);

  const [formData, setFormData] = useState({
    packageName: "",
    packagePrice: "",
    packageDescription: "",
    packageType: "normal",
    isDiagnostic: 0,
    isActive: 1,
    services: [{ serviceName: "", serviceDescription: "" }],
  });

  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [imageSizeInfo, setImageSizeInfo] = useState(null);

  // Diagnostic test-master picker inside the Add/Edit package popup
  const [testPickerQuery, setTestPickerQuery] = useState("");
  const [testPickerResults, setTestPickerResults] = useState([]);
  const [testPickerOpen, setTestPickerOpen] = useState(false);
  const [testPickerLoading, setTestPickerLoading] = useState(false);

  const drawerRef = useRef(null);
  const testSearchSeq = useRef(0);

  // Initial load
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchPackages(),
        fetchPurchases(todayStr, todayStr, "all"),
        fetchStatistics(),
        fetchReport("", "", "all", "all", "all"),
      ]);
    } catch (err) {
      console.error("Error loading initial data:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPackages = async () => {
    try {
      const response = await axiosInstance.get("/admin/packages");
      if (response.data.success) {
        setPackages(response.data.packages || []);
      }
    } catch (err) {
      console.error("Error fetching packages:", err);
    }
  };

  const fetchPurchases = async (from = fromDate, to = toDate, type = purchaseTypeFilter) => {
    try {
      let url = "/admin/packages/purchases";
      const params = [];
      if (from) params.push(`fromDate=${from}`);
      if (to) params.push(`toDate=${to}`);
      if (type && type !== "all") params.push(`packageType=${type}`);
      if (params.length > 0) url += `?${params.join("&")}`;

      const response = await axiosInstance.get(url);
      if (response.data.success) {
        setPurchases(response.data.purchases || []);
        setPurchasePage(1); // Reset to page 1 on new filter
      }
    } catch (err) {
      console.error("Error fetching purchases:", err);
    }
  };

  const fetchStatistics = async () => {
    try {
      const response = await axiosInstance.get("/admin/packages/statistics");
      if (response.data.success) {
        setStatistics(response.data.statistics || {});
      }
    } catch (err) {
      console.error("Error fetching statistics:", err);
    }
  };

  // Date Preset handlers for purchases
  const applyDatePreset = (preset) => {
    setPurchaseDatePreset(preset);
    const now = new Date();
    const today = now.toISOString().split("T")[0];

    if (preset === "today") {
      setFromDate(today);
      setToDate(today);
      fetchPurchases(today, today, purchaseTypeFilter);
    } else if (preset === "yesterday") {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      const yStr = y.toISOString().split("T")[0];
      setFromDate(yStr);
      setToDate(yStr);
      fetchPurchases(yStr, yStr, purchaseTypeFilter);
    } else if (preset === "week") {
      const w = new Date(now);
      w.setDate(w.getDate() - 7);
      const wStr = w.toISOString().split("T")[0];
      setFromDate(wStr);
      setToDate(today);
      fetchPurchases(wStr, today, purchaseTypeFilter);
    } else if (preset === "month") {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      const mStr = m.toISOString().split("T")[0];
      setFromDate(mStr);
      setToDate(today);
      fetchPurchases(mStr, today, purchaseTypeFilter);
    } else if (preset === "all") {
      setFromDate("");
      setToDate("");
      fetchPurchases("", "", purchaseTypeFilter);
    }
  };

  const handleCustomDateSearch = () => {
    setPurchaseDatePreset("custom");
    fetchPurchases(fromDate, toDate, purchaseTypeFilter);
  };

  // Super Premium Report Generator Date Preset Handlers
  const applyReportPreset = (preset) => {
    setReportDatePreset(preset);
    const now = new Date();
    const today = now.toISOString().split("T")[0];

    let from = "";
    let to = "";

    if (preset === "today") {
      from = today;
      to = today;
    } else if (preset === "yesterday") {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      from = y.toISOString().split("T")[0];
      to = from;
    } else if (preset === "week") {
      const w = new Date(now);
      w.setDate(w.getDate() - 7);
      from = w.toISOString().split("T")[0];
      to = today;
    } else if (preset === "month") {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      from = m.toISOString().split("T")[0];
      to = today;
    } else if (preset === "last_month") {
      const firstDayLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastDayLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      from = firstDayLastMonth.toISOString().split("T")[0];
      to = lastDayLastMonth.toISOString().split("T")[0];
    } else if (preset === "year") {
      const y = new Date(now.getFullYear(), 0, 1);
      from = y.toISOString().split("T")[0];
      to = today;
    } else if (preset === "all") {
      from = "";
      to = "";
    }

    setReportFromDate(from);
    setReportToDate(to);
    fetchReport(from, to, reportCategoryFilter, reportPackageFilter, reportPaymentStatusFilter);
  };

  const handleCustomReportSearch = () => {
    setReportDatePreset("custom");
    fetchReport(reportFromDate, reportToDate, reportCategoryFilter, reportPackageFilter, reportPaymentStatusFilter);
  };

  // Fetch or Compute Date-Range Report
  const fetchReport = async (
    from = reportFromDate,
    to = reportToDate,
    category = reportCategoryFilter,
    pkgId = reportPackageFilter,
    status = reportPaymentStatusFilter
  ) => {
    setReportLoading(true);
    try {
      let reportResult = null;

      // The Next API exposes the purchase ledger; build the report client-side
      // from it (same computation the legacy page used as its fallback).
      {
        let purUrl = "/admin/packages/purchases";
        const pParams = [];
        if (from) pParams.push(`fromDate=${from}`);
        if (to) pParams.push(`toDate=${to}`);
        if (category && category !== "all") pParams.push(`packageType=${category}`);
        if (pParams.length > 0) purUrl += `?${pParams.join("&")}`;

        const purRes = await axiosInstance.get(purUrl);
        const rawPurchases = purRes.data.success ? purRes.data.purchases || [] : [];

        // Filter by package ID
        let filtered = rawPurchases;
        if (pkgId && pkgId !== "all") {
          filtered = filtered.filter((p) => String(p.packageId) === String(pkgId));
        }
        // Filter by payment status
        if (status && status !== "all") {
          filtered = filtered.filter((p) => String(p.paymentStatus).toLowerCase() === String(status).toLowerCase());
        }

        let totalRev = 0;
        let diagRev = 0;
        let normRev = 0;
        let diagCount = 0;
        let normCount = 0;
        let completed = 0;
        let pending = 0;
        let failed = 0;

        const packageMap = {};

        filtered.forEach((p) => {
          const amt = Number(p.purchaseAmount) || 0;
          const isDiag =
            p.package?.packageType === "diagnostic" ||
            p.package?.isDiagnostic === 1 ||
            p.isDiagnostic === 1;

          if (p.paymentStatus === "completed") {
            totalRev += amt;
            completed++;
            if (isDiag) {
              diagRev += amt;
            } else {
              normRev += amt;
            }
          } else if (p.paymentStatus === "pending") {
            pending++;
          } else {
            failed++;
          }

          if (isDiag) {
            diagCount++;
          } else {
            normCount++;
          }

          const pid = p.packageId || (p.package && p.package.id) || "unknown";
          if (!packageMap[pid]) {
            const masterPkg = packages.find((x) => x.id === pid) || p.package || {};
            packageMap[pid] = {
              id: pid,
              packageName: p.package?.packageName || masterPkg.packageName || `Package #${pid}`,
              packagePrice: p.package?.packagePrice || masterPkg.packagePrice || amt,
              packageType: isDiag ? "diagnostic" : "normal",
              isDiagnostic: isDiag ? 1 : 0,
              packageImage: p.package?.packageImage || masterPkg.packageImage,
              isActive: masterPkg.isActive !== undefined ? masterPkg.isActive : 1,
              services: masterPkg.services || [],
              purchasesCount: 0,
              revenue: 0,
            };
          }
          packageMap[pid].purchasesCount += 1;
          if (p.paymentStatus === "completed") {
            packageMap[pid].revenue += amt;
          }
        });

        // Enrich purchases with full services / tests if available
        const enrichedPurchases = filtered.map((p) => {
          const pid = p.packageId || (p.package && p.package.id);
          const masterPkg = packages.find((x) => x.id === pid);
          return {
            ...p,
            package: {
              ...(p.package || {}),
              services: p.package?.services?.length ? p.package.services : masterPkg?.services || [],
            },
          };
        });

        const packageBreakdown = Object.values(packageMap).sort(
          (a, b) => b.revenue - a.revenue || b.purchasesCount - a.purchasesCount
        );

        reportResult = {
          period: { fromDate: from || null, toDate: to || null },
          summary: {
            totalPurchases: filtered.length,
            totalRevenue: totalRev,
            diagnosticPurchases: diagCount,
            diagnosticRevenue: diagRev,
            normalPurchases: normCount,
            normalRevenue: normRev,
            completedCount: completed,
            pendingCount: pending,
            failedCount: failed,
            avgOrderValue: filtered.length > 0 ? Math.round(totalRev / filtered.length) : 0,
          },
          packageBreakdown,
          purchases: enrichedPurchases,
        };
      }

      setReportData(reportResult);
      setReportPage(1);
    } catch (err) {
      console.error("Error generating package report:", err);
      toast.error("Failed to generate package report");
    } finally {
      setReportLoading(false);
    }
  };

  // Official Printable Report Generator
  const handlePrintReport = () => {
    if (!reportData) return;
    const { summary, packageBreakdown = [], purchases: reportPurchases = [] } = reportData;

    const fromFormatted = reportFromDate
      ? new Date(reportFromDate).toLocaleDateString("en-IN", { dateStyle: "medium" })
      : "Inception";
    const toFormatted = reportToDate
      ? new Date(reportToDate).toLocaleDateString("en-IN", { dateStyle: "medium" })
      : "Present (All Time)";

    const metaInfo = `
      <div style="font-size: 11px; color: #1e3a8a; font-weight: bold;">
        Period: ${fromFormatted} &nbsp;to&nbsp; ${toFormatted}
      </div>
      <div style="font-size: 10px; color: #555; margin-top: 2px;">
        Generated: ${new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
      </div>
      <div style="font-size: 10px; color: #333; margin-top: 2px;">
        Total Orders: <strong>${summary?.totalPurchases || 0}</strong> &nbsp;|&nbsp; Gross Revenue: <strong>${formatCurrency(summary?.totalRevenue)}</strong>
      </div>
    `;

    // Package breakdown table rows
    const packageRows = packageBreakdown
      .map((pkg, idx) => {
        const share =
          (summary?.totalRevenue || 0) > 0
            ? Math.round(((Number(pkg.revenue) || 0) / summary.totalRevenue) * 100)
            : 0;
        return `
          <tr>
            <td style="text-align: center;">${idx + 1}</td>
            <td>
              <strong>${pkg.packageName}</strong>
              <div style="font-size: 10px; color: #666;">ID: #${pkg.id}</div>
            </td>
            <td style="text-align: center;">
              <span style="display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; background: ${
                pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1 ? "#ede9fe; color: #6d28d9" : "#e0f2fe; color: #0369a1"
              };">
                ${pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1 ? "Diagnostic" : "Normal"}
              </span>
            </td>
            <td style="text-align: right;">${formatCurrency(pkg.packagePrice)}</td>
            <td style="text-align: center; font-weight: bold;">${pkg.purchasesCount || 0}</td>
            <td style="text-align: right; font-weight: bold; color: #166534;">${formatCurrency(pkg.revenue)}</td>
            <td style="text-align: center;">${share}%</td>
          </tr>
        `;
      })
      .join("");

    // Detailed patient purchases table rows
    const purchaseRows = reportPurchases
      .map((p, idx) => {
        const tests = p.package?.services?.map((s) => s.serviceName).join(", ") || "Standard Package Tests";
        const dateStr = p.purchaseDate
          ? new Date(p.purchaseDate).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
          : "N/A";
        return `
          <tr>
            <td style="text-align: center;">${idx + 1}</td>
            <td>${dateStr}</td>
            <td>
              <strong>${p.patient?.fullName || `Patient #${p.patientId}`}</strong>
              <div style="font-size: 10px; color: #555;">${p.patient?.mobileNo || "N/A"}</div>
            </td>
            <td>
              <strong>${p.package?.packageName || `Package #${p.packageId}`}</strong>
              <div style="font-size: 9px; color: #666; max-width: 250px;">${tests}</div>
            </td>
            <td style="text-align: center;">
              <span style="font-size: 10px; font-weight: bold;">
                ${p.package?.packageType === "diagnostic" || p.package?.isDiagnostic === 1 ? "Diagnostic" : "Normal"}
              </span>
            </td>
            <td style="text-align: right; font-weight: bold;">${formatCurrency(p.purchaseAmount)}</td>
            <td style="text-align: center; text-transform: uppercase; font-size: 10px;">${p.paymentMethod || "Online"}</td>
            <td style="text-align: center;">
              <span style="display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; background: ${
                p.paymentStatus === "completed" ? "#dcfce7; color: #15803d" : "#fee2e2; color: #b91c1c"
              };">
                ${p.paymentStatus}
              </span>
            </td>
            <td style="font-family: monospace; font-size: 10px;">${p.transactionId || "N/A"}</td>
          </tr>
        `;
      })
      .join("");

    const printHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Package Sales Report - Lords Health Care</title>
          <style>
            @page { size: A4 portrait; margin: 13mm 11mm 15mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; font-size: 10.5px; margin: 0; padding: 0; background: #fff; }
            .report-band {
              display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
              margin: 6px 0 14px; padding: 10px 14px; border-radius: 8px;
              background: linear-gradient(135deg, #0f172a 0%, #312e81 55%, #6d28d9 100%);
              color: #fff;
            }
            .report-band .label { font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.18em; color: #c7d2fe; font-weight: 700; }
            .report-band .value { font-size: 12px; font-weight: 800; color: #fff; margin-top: 2px; }
            .report-band .chips { display: flex; flex-wrap: wrap; gap: 6px; }
            .report-band .chip {
              display: inline-block; padding: 4px 9px; border-radius: 999px; font-size: 9px; font-weight: 700;
              background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.22); color: #e0e7ff;
            }
            .kpi-container { display: flex; gap: 8px; margin: 12px 0 16px; }
            .kpi-box { flex: 1; position: relative; overflow: hidden; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 8px; text-align: center; }
            .kpi-box::before { content: ""; position: absolute; top: 0; left: 0; right: 0; height: 3px; background: var(--accent, #4f46e5); }
            .kpi-title { font-size: 9px; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
            .kpi-value { font-size: 17px; font-weight: 900; color: #0f172a; margin-top: 4px; letter-spacing: -0.02em; }
            .kpi-sub { font-size: 8.5px; color: #16a34a; font-weight: 700; margin-top: 2px; }
            .section-title {
              display: flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 800; color: #1e3a8a;
              text-transform: uppercase; letter-spacing: 0.06em; margin: 18px 0 6px; padding-bottom: 5px;
              border-bottom: 2px solid #4f46e5;
            }
            .section-title .num {
              display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px;
              border-radius: 6px; background: linear-gradient(135deg, #4f46e5, #7c3aed); color: #fff; font-size: 10px;
            }
            table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10px; }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            th {
              background: #0f172a; color: #fff; font-weight: 700; border: 1px solid #1e293b;
              padding: 6px 5px; text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.04em;
            }
            td { border: 1px solid #e2e8f0; padding: 5px; vertical-align: middle; }
            tbody tr:nth-child(even) { background: #f8fafc; }
            tfoot td { background: #eef2ff; font-weight: 800; }
            .footer-sign { margin-top: 34px; display: flex; justify-content: space-between; page-break-inside: avoid; }
            .sign-box { text-align: center; border-top: 1px solid #94a3b8; width: 170px; padding-top: 6px; font-size: 10px; font-weight: bold; color: #334155; }
            .sign-box small { display: block; font-weight: normal; color: #64748b; font-size: 8.5px; margin-top: 2px; }
            .report-footer {
              margin-top: 18px; padding-top: 7px; border-top: 1px dashed #cbd5e1;
              display: flex; justify-content: space-between; gap: 10px; font-size: 8px; color: #64748b;
            }
          </style>
        </head>
        <body>
          ${getHtmlReportHeader("PACKAGE SALES & PERFORMANCE REPORT", metaInfo)}

          <div class="report-band">
            <div>
              <div class="label">Active Report Period</div>
              <div class="value">${fromFormatted} &nbsp;→&nbsp; ${toFormatted}</div>
            </div>
            <div class="chips">
              <span class="chip">${summary?.totalPurchases || 0} Orders</span>
              <span class="chip">${formatCurrency(summary?.totalRevenue)} Gross Revenue</span>
              <span class="chip">AOV: ${formatCurrency(summary?.avgOrderValue)}</span>
            </div>
          </div>

          <!-- Executive Summary KPI Cards -->
          <div class="kpi-container">
            <div class="kpi-box" style="border-top: 3px solid #2563eb;">
              <div class="kpi-title">Gross Revenue</div>
              <div class="kpi-value">${formatCurrency(summary?.totalRevenue)}</div>
              <div class="kpi-sub">Total Collected</div>
            </div>
            <div class="kpi-box" style="border-top: 3px solid #7c3aed;">
              <div class="kpi-title">Packages Sold</div>
              <div class="kpi-value">${summary?.totalPurchases || 0}</div>
              <div class="kpi-sub">Bookings Count</div>
            </div>
            <div class="kpi-box" style="border-top: 3px solid #0284c7;">
              <div class="kpi-title">Diagnostic Sales</div>
              <div class="kpi-value">${formatCurrency(summary?.diagnosticRevenue)}</div>
              <div class="kpi-sub">${summary?.diagnosticPurchases || 0} Bundles Sold</div>
            </div>
            <div class="kpi-box" style="border-top: 3px solid #059669;">
              <div class="kpi-title">Normal Packages</div>
              <div class="kpi-value">${formatCurrency(summary?.normalRevenue)}</div>
              <div class="kpi-sub">${summary?.normalPurchases || 0} Checkups Sold</div>
            </div>
            <div class="kpi-box" style="border-top: 3px solid #f59e0b;">
              <div class="kpi-title">Avg Order Value</div>
              <div class="kpi-value">${formatCurrency(summary?.avgOrderValue)}</div>
              <div class="kpi-sub">Per Booking</div>
            </div>
          </div>

          <!-- Section 1: Package Performance Breakdown -->
          <div class="section-title"><span class="num">1</span>Package-Wise Performance & Revenue Contribution</div>
          <table>
            <thead>
              <tr>
                <th style="width: 35px; text-align: center;">#</th>
                <th>Package Name</th>
                <th style="width: 90px; text-align: center;">Category</th>
                <th style="width: 85px; text-align: right;">Unit Price</th>
                <th style="width: 75px; text-align: center;">Sold Qty</th>
                <th style="width: 100px; text-align: right;">Revenue (₹)</th>
                <th style="width: 70px; text-align: center;">Share (%)</th>
              </tr>
            </thead>
            <tbody>
              ${packageRows || '<tr><td colspan="7" style="text-align: center; padding: 10px;">No package records for this period</td></tr>'}
            </tbody>
            <tfoot>
              <tr style="background: #f8fafc; font-weight: bold;">
                <td colspan="4" style="text-align: right;">Total Summary:</td>
                <td style="text-align: center;">${summary?.totalPurchases || 0}</td>
                <td style="text-align: right; color: #166534;">${formatCurrency(summary?.totalRevenue)}</td>
                <td style="text-align: center;">100%</td>
              </tr>
            </tfoot>
          </table>

          <!-- Section 2: Detailed Patient Purchase Ledger -->
          <div class="section-title" style="margin-top: 25px;"><span class="num">2</span>Itemized Patient Booking Ledger & Audit Trail</div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px; text-align: center;">#</th>
                <th style="width: 110px;">Date & Time</th>
                <th style="width: 130px;">Patient Details</th>
                <th>Package & Inclusions</th>
                <th style="width: 75px; text-align: center;">Type</th>
                <th style="width: 75px; text-align: right;">Amount</th>
                <th style="width: 65px; text-align: center;">Payment</th>
                <th style="width: 65px; text-align: center;">Status</th>
                <th style="width: 120px;">Txn Reference</th>
              </tr>
            </thead>
            <tbody>
              ${purchaseRows || '<tr><td colspan="9" style="text-align: center; padding: 10px;">No transaction records found</td></tr>'}
            </tbody>
          </table>

          <!-- Signatures -->
          <div class="footer-sign">
            <div class="sign-box">Prepared By<small>(Billing / Operations)</small></div>
            <div class="sign-box">Verified By<small>(Accounts Dept.)</small></div>
            <div class="sign-box">Authorized Signatory<small>LORDS HEALTH CARE</small></div>
          </div>

          <div class="report-footer">
            <span>Computer-generated report · LORDS HEALTH CARE · Confidential internal use</span>
            <span>Prepared by ${(typeof window !== "undefined" && localStorage.getItem("username")) || "Admin"} · ${new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
        </body>
      </html>
    `;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Please allow popups to print the report");
      return;
    }
    printWindow.document.write(printHtml);
    printWindow.document.close();
    printWindow.onload = () => {
      printWindow.focus();
      setTimeout(() => printWindow.print(), 350);
    };
  };

  // CSV Export Handler
  const handleExportCSV = () => {
    if (!reportData || !reportData.purchases || reportData.purchases.length === 0) {
      toast.warning("No records to export in the selected range");
      return;
    }

    const headers = [
      "Sl No",
      "Order ID",
      "Purchase Date",
      "Purchase Time",
      "Patient Name",
      "Patient Mobile",
      "Patient Email",
      "Patient ID",
      "Package Name",
      "Package Category",
      "Unit Price (INR)",
      "Amount Paid (INR)",
      "Payment Method",
      "Payment Status",
      "Transaction ID",
      "Included Tests",
    ];

    const rows = reportData.purchases.map((p, idx) => {
      const dt = p.purchaseDate ? new Date(p.purchaseDate) : null;
      const dateStr = dt ? dt.toLocaleDateString("en-IN") : "";
      const timeStr = dt ? dt.toLocaleTimeString("en-IN") : "";
      const tests = (p.package?.services || []).map((s) => s.serviceName).join("; ");
      const isDiag = p.package?.packageType === "diagnostic" || p.package?.isDiagnostic === 1;

      return [
        idx + 1,
        p.id,
        `"${dateStr}"`,
        `"${timeStr}"`,
        `"${p.patient?.fullName || ""}"`,
        `"${p.patient?.mobileNo || ""}"`,
        `"${p.patient?.email || ""}"`,
        p.patientId || "",
        `"${p.package?.packageName || ""}"`,
        isDiag ? "Diagnostic" : "Normal",
        p.package?.packagePrice || "",
        p.purchaseAmount || "",
        `"${p.paymentMethod || "online"}"`,
        `"${p.paymentStatus || ""}"`,
        `"${p.transactionId || ""}"`,
        `"${tests}"`,
      ].join(",");
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    const fromStr = reportFromDate || "all";
    const toStr = reportToDate || "all";
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Lords_Package_Report_${fromStr}_to_${toStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("CSV report exported successfully!");
  };

  // Single Order Money Receipt Printable Slip
  const handlePrintSingleReceipt = (order) => {
    if (!order) return;
    const isDiag = order.package?.packageType === "diagnostic" || order.package?.isDiagnostic === 1;
    const services = order.package?.services || [];
    const testsList = services
      .map(
        (s, idx) => `
        <div class="test-row">
          <span>${idx + 1}. <strong>${s.serviceName}</strong></span>
          <span class="test-note">${s.serviceDescription || "Included"}</span>
        </div>
      `
      )
      .join("");
    const receiptNo = `LHC-PKG-${String(order.id).padStart(5, "0")}`;
    const purchaseDate = order.purchaseDate ? new Date(order.purchaseDate) : new Date();
    const paidStatus = String(order.paymentStatus || "").toLowerCase() === "completed";

    const receiptHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Package Purchase Receipt ${receiptNo}</title>
          <style>
            @page { size: A5 portrait; margin: 9mm 9mm 11mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; font-size: 10px; margin: 0; padding: 0; background: #fff; }

            .receipt-band {
              display: flex; justify-content: space-between; align-items: center; gap: 10px;
              margin: 5px 0 11px; padding: 9px 13px; border-radius: 8px;
              background: linear-gradient(135deg, #0f172a 0%, #312e81 55%, #6d28d9 100%);
              color: #fff;
            }
            .receipt-band .label { font-size: 8px; letter-spacing: 0.18em; text-transform: uppercase; color: #c7d2fe; font-weight: 800; }
            .receipt-band .no { font-size: 14px; font-weight: 900; letter-spacing: 0.02em; margin-top: 2px; }
            .receipt-band .right { text-align: right; }
            .receipt-band .date { font-size: 9px; color: #e0e7ff; margin-top: 2px; }
            .status-pill {
              display: inline-block; margin-top: 5px; padding: 3px 9px; border-radius: 999px;
              font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;
              background: ${paidStatus ? "rgba(16,185,129,0.22)" : "rgba(245,158,11,0.22)"};
              border: 1px solid ${paidStatus ? "rgba(52,211,153,0.55)" : "rgba(251,191,36,0.55)"};
              color: ${paidStatus ? "#a7f3d0" : "#fde68a"};
            }

            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
            .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 11px; background: #fff; }
            .card-title {
              font-size: 8px; letter-spacing: 0.12em; text-transform: uppercase; color: #64748b;
              font-weight: 800; margin-bottom: 5px; padding-bottom: 4px; border-bottom: 1px solid #eef2f7;
            }
            .row { display: flex; justify-content: space-between; gap: 10px; padding: 3px 0; border-bottom: 1px dashed #e2e8f0; }
            .row:last-child { border-bottom: 0; }
            .lbl { color: #64748b; }
            .val { font-weight: 700; text-align: right; color: #0f172a; }
            .val.mono { font-family: "Consolas", monospace; font-size: 9px; }

            .pkg-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
            .pkg-name { font-size: 13px; font-weight: 900; color: #1e3a8a; }
            .pkg-desc { margin-top: 3px; font-size: 9px; line-height: 1.45; color: #64748b; }
            .pill {
              flex-shrink: 0; padding: 3px 8px; border-radius: 999px; font-size: 8px; font-weight: 800;
              background: ${isDiag ? "#ede9fe" : "#e0f2fe"}; color: ${isDiag ? "#6d28d9" : "#0369a1"};
              border: 1px solid ${isDiag ? "#ddd6fe" : "#bae6fd"};
            }

            .tests { margin-top: 5px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px; max-height: 145px; overflow: hidden; }
            .card, .total-box, .sign { page-break-inside: avoid; }
            .test-row { display: flex; justify-content: space-between; gap: 10px; padding: 3px 0; border-bottom: 1px dotted #dbe3ec; }
            .test-row:last-child { border-bottom: 0; }
            .test-note { color: #64748b; font-size: 8.5px; text-align: right; }

            .total-box {
              display: flex; justify-content: space-between; align-items: center;
              margin-top: 9px; padding: 9px 12px; border-radius: 8px;
              background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
              border: 1px solid #a7f3d0;
            }
            .total-box .lbl { font-size: 8px; letter-spacing: 0.14em; text-transform: uppercase; color: #047857; font-weight: 800; }
            .total-amt { font-size: 18px; font-weight: 900; color: #047857; letter-spacing: -0.02em; }

            .sign { display: flex; justify-content: space-between; gap: 12px; margin-top: 24px; page-break-inside: avoid; }
            .sign div { flex: 1; text-align: center; border-top: 1px solid #94a3b8; padding-top: 5px; font-size: 8.5px; font-weight: 700; color: #334155; }
            .sign small { display: block; font-weight: normal; color: #94a3b8; font-size: 8px; margin-top: 1px; }

            .footer {
              display: flex; justify-content: space-between; gap: 10px;
              margin-top: 12px; padding-top: 6px; border-top: 1px dashed #cbd5e1;
              font-size: 7.5px; color: #94a3b8;
            }
          </style>
        </head>
        <body>
          ${getHtmlReportHeader("PACKAGE PURCHASE RECEIPT", `Receipt No: <strong>${receiptNo}</strong><br/>Date: ${purchaseDate.toLocaleDateString("en-IN", { dateStyle: "medium" })}`)}

          <div class="receipt-band">
            <div>
              <div class="label">Official Payment Receipt</div>
              <div class="no">${receiptNo}</div>
            </div>
            <div class="right">
              <div class="label">Purchase Date</div>
              <div class="date">${purchaseDate.toLocaleDateString("en-IN", { dateStyle: "medium" })} · ${purchaseDate.toLocaleTimeString("en-IN", { timeStyle: "short" })}</div>
              <span class="status-pill">${paidStatus ? "Paid" : order.paymentStatus || "Pending"}</span>
            </div>
          </div>

          <div class="grid">
            <div class="card">
              <div class="card-title">Patient Information</div>
              <div class="row"><span class="lbl">Patient Name</span><span class="val">${order.patient?.fullName || `Patient #${order.patientId}`}</span></div>
              <div class="row"><span class="lbl">Patient ID</span><span class="val">#PID-${order.patientId}</span></div>
              <div class="row"><span class="lbl">Mobile</span><span class="val">${order.patient?.mobileNo || "N/A"}</span></div>
              <div class="row"><span class="lbl">Email</span><span class="val">${order.patient?.email || "N/A"}</span></div>
            </div>

            <div class="card">
              <div class="card-title">Payment Information</div>
              <div class="row"><span class="lbl">Payment Mode</span><span class="val" style="text-transform: uppercase;">${order.paymentMethod || "Online"}</span></div>
              <div class="row"><span class="lbl">Status</span><span class="val" style="text-transform: uppercase;">${order.paymentStatus || "Pending"}</span></div>
              <div class="row"><span class="lbl">Transaction ID</span><span class="val mono">${order.transactionId || "N/A"}</span></div>
              <div class="row"><span class="lbl">Order ID</span><span class="val">#${order.id}</span></div>
            </div>
          </div>

          <div class="card" style="margin-top: 9px;">
            <div class="card-title">Package Details</div>
            <div class="pkg-head">
              <div>
                <div class="pkg-name">${order.package?.packageName || `Package #${order.packageId}`}</div>
                ${order.package?.packageDescription ? `<div class="pkg-desc">${order.package.packageDescription}</div>` : ""}
              </div>
              <span class="pill">${isDiag ? "Diagnostic" : "Normal"}</span>
            </div>
            <div style="margin-top: 7px;">
              <div class="lbl" style="font-size: 8px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 3px;">Tests &amp; Inclusions (${services.length})</div>
              <div class="tests">
                ${testsList || '<div style="color: #94a3b8; font-style: italic;">Standard package tests included</div>'}
              </div>
            </div>
          </div>

          <div class="total-box">
            <div>
              <div class="lbl">Total Amount Paid</div>
              <div style="font-size: 8px; color: #047857; margin-top: 2px;">Inclusive of all package charges</div>
            </div>
            <div class="total-amt">${formatCurrency(order.purchaseAmount)}</div>
          </div>

          <div class="sign">
            <div>Patient / Attendant<small>Signature</small></div>
            <div>Cashier / Billing Officer<small>Signature</small></div>
            <div>Authorized Signatory<small>LORDS HEALTH CARE</small></div>
          </div>

          <div class="footer">
            <span>Computer-generated receipt · No signature required for electronic copy</span>
            <span>Printed ${new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
        </body>
      </html>
    `;

    const printWin = window.open("", "_blank");
    if (!printWin) {
      toast.error("Please allow popups to print receipt");
      return;
    }
    printWin.document.write(receiptHtml);
    printWin.document.close();
    printWin.onload = () => {
      printWin.focus();
      setTimeout(() => printWin.print(), 300);
    };
  };

  // Open Drawer to Add
  const openAddDrawer = (type = "normal") => {
    resetForm();
    setFormData((prev) => ({
      ...prev,
      packageType: type === "diagnostic" ? "diagnostic" : "normal",
      isDiagnostic: type === "diagnostic" ? 1 : 0,
      isActive: 1,
    }));
    setEditingPackage(null);
    setDrawerOpen(true);
  };

  // Open Drawer to Edit
  const handleEdit = (pkg) => {
    const isDiag = pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1 || pkg.isDiagnostic === true;
    setEditingPackage(pkg);
    setFormData({
      packageName: pkg.packageName || "",
      packagePrice: pkg.packagePrice !== undefined ? String(pkg.packagePrice) : "",
      packageDescription: pkg.packageDescription || "",
      packageType: isDiag ? "diagnostic" : "normal",
      isDiagnostic: isDiag ? 1 : 0,
      isActive: pkg.isActive === 0 ? 0 : 1,
      services:
        pkg.services?.length > 0
          ? pkg.services.map((s) => ({
              serviceName: s.serviceName || "",
              serviceDescription: s.serviceDescription || "",
            }))
          : [{ serviceName: "", serviceDescription: "" }],
    });
    setSelectedImage(null);
    setImagePreview(pkg.packageImage || null);
    setImageSizeInfo(null);
    setTestPickerQuery("");
    setTestPickerResults([]);
    setTestPickerOpen(false);
    setTestPickerLoading(false);
    setDrawerOpen(true);
  };

  // Instant Status Toggle with Optimistic UI
  const handleToggleStatus = async (pkg) => {
    const originalStatus = pkg.isActive;
    const newStatus = originalStatus === 1 ? 0 : 1;

    // Optimistically update
    setPackages((prev) =>
      prev.map((p) => (p.id === pkg.id ? { ...p, isActive: newStatus } : p))
    );

    try {
      const response = await axiosInstance.patch(`/admin/packages/${pkg.id}/toggle-status`);
      if (response.data.success) {
        toast.success(response.data.message || "Status updated!");
        fetchStatistics();
      } else {
        // Revert on failure
        setPackages((prev) =>
          prev.map((p) => (p.id === pkg.id ? { ...p, isActive: originalStatus } : p))
        );
        toast.error("Failed to update status");
      }
    } catch (err) {
      // Revert on failure
      setPackages((prev) =>
        prev.map((p) => (p.id === pkg.id ? { ...p, isActive: originalStatus } : p))
      );
      toast.error("Error updating status");
    }
  };

  // Permanent Delete Package
  const handleDelete = async (pkg) => {
    const confirmMsg = `Are you sure you want to permanently delete "${pkg.packageName}"?\n\nThis will remove the package, its included tests, and Cloudinary media permanently.`;
    if (!window.confirm(confirmMsg)) return;

    setDeletingId(pkg.id);
    try {
      const response = await axiosInstance.delete(`/admin/packages/${pkg.id}`);
      if (response.data.success) {
        // Optimistically remove from state
        setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
        toast.success("Package deleted permanently!");
        await Promise.all([fetchPackages(), fetchStatistics()]);
      } else {
        toast.error(response.data.message || "Failed to delete package");
      }
    } catch (err) {
      console.error("Error deleting package:", err);
      toast.error(err.response?.data?.message || "Failed to delete package");
    } finally {
      setDeletingId(null);
    }
  };

  // Services builder
  const addService = () => {
    setFormData((prev) => ({
      ...prev,
      services: [...prev.services, { serviceName: "", serviceDescription: "" }],
    }));
  };

  const removeService = (index) => {
    setFormData((prev) => ({
      ...prev,
      services: prev.services.filter((_, i) => i !== index),
    }));
  };

  const updateService = (index, field, value) => {
    setFormData((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      copy.services[index][field] = value;
      return copy;
    });
  };

  const searchPackageTests = async (value) => {
    setTestPickerQuery(value);
    const q = value.trim();
    if (q.length < 2) {
      setTestPickerResults([]);
      setTestPickerOpen(false);
      return;
    }
    const seq = ++testSearchSeq.current;
    setTestPickerLoading(true);
    setTestPickerOpen(true);
    try {
      const res = await axiosInstance.get(
        `/api/tests?page=1&limit=12&test=${encodeURIComponent(q)}`
      );
      if (seq === testSearchSeq.current) {
        setTestPickerResults(res.data?.data || []);
      }
    } catch {
      if (seq === testSearchSeq.current) setTestPickerResults([]);
    } finally {
      if (seq === testSearchSeq.current) setTestPickerLoading(false);
    }
  };

  const addDiagnosticTest = (t) => {
    const name = String(t?.Test || (t?.TestId ? `Test #${t.TestId}` : "")).trim();
    if (!name) return;
    if (
      formData.services.some(
        (s) => String(s.serviceName || "").trim().toLowerCase() === name.toLowerCase()
      )
    ) {
      toast.info("This test is already included");
      return;
    }
    const desc = [
      t?.TestCode,
      t?.Rate !== undefined && t?.Rate !== null && Number(t.Rate) > 0
        ? `₹${Number(t.Rate).toLocaleString("en-IN")}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    setFormData((prev) => {
      const rows = prev.services.filter(
        (s) => String(s.serviceName || "").trim() || String(s.serviceDescription || "").trim()
      );
      return {
        ...prev,
        services: [...rows, { serviceName: name, serviceDescription: desc }],
      };
    });
    setTestPickerQuery("");
    setTestPickerResults([]);
    setTestPickerOpen(false);
  };

  const resetForm = () => {
    setFormData({
      packageName: "",
      packagePrice: "",
      packageDescription: "",
      packageType: "normal",
      isDiagnostic: 0,
      isActive: 1,
      services: [{ serviceName: "", serviceDescription: "" }],
    });
    setEditingPackage(null);
    setSelectedImage(null);
    setImagePreview(null);
    setImageSizeInfo(null);
    setTestPickerQuery("");
    setTestPickerResults([]);
    setTestPickerOpen(false);
    setTestPickerLoading(false);
  };

  // Image change with instant client-side compression
  const handleImageChange = async (e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    setImageCompressing(true);
    const origSizeKb = (rawFile.size / 1024).toFixed(0);

    try {
      const compressedFile = await compressImageClientSide(rawFile, 1200, 0.82);
      const newSizeKb = (compressedFile.size / 1024).toFixed(0);

      setSelectedImage(compressedFile);
      setImageSizeInfo({
        original: `${origSizeKb} KB`,
        compressed: `${newSizeKb} KB`,
      });

      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result);
      reader.readAsDataURL(compressedFile);
    } catch (err) {
      console.warn("Client compression error, using raw file:", err);
      setSelectedImage(rawFile);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result);
      reader.readAsDataURL(rawFile);
    } finally {
      setImageCompressing(false);
    }
  };

  // Save Package (Add / Edit)
  const handleSave = async (e) => {
    e?.preventDefault?.();
    if (!formData.packageName.trim()) {
      toast.error("Please enter a package name");
      return;
    }
    if (!formData.packagePrice || isNaN(formData.packagePrice)) {
      toast.error("Please enter a valid price");
      return;
    }

    setSaving(true);
    try {
      const url = editingPackage ? `/admin/packages/${editingPackage.id}` : "/admin/packages";
      const method = editingPackage ? "put" : "post";

      const fd = new FormData();
      fd.append("packageName", formData.packageName.trim());
      fd.append("packagePrice", formData.packagePrice);
      fd.append("packageDescription", formData.packageDescription || "");
      fd.append("packageType", formData.packageType || "normal");
      fd.append("isDiagnostic", formData.packageType === "diagnostic" ? "1" : "0");
      fd.append("isActive", formData.isActive ? "1" : "0");

      formData.services.forEach((s, idx) => {
        if (s.serviceName && s.serviceName.trim()) {
          fd.append(`services[${idx}][serviceName]`, s.serviceName.trim());
          fd.append(`services[${idx}][serviceDescription]`, s.serviceDescription || "");
        }
      });

      if (selectedImage) {
        fd.append("packageImage", selectedImage);
      }

      const response = await axiosInstance[method](url, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (response.data.success) {
        setDrawerOpen(false);
        resetForm();
        toast.success(
          editingPackage
            ? "Package updated and Cloudinary image synchronized!"
            : "Package created and image uploaded to Cloudinary!"
        );
        await Promise.all([fetchPackages(), fetchStatistics()]);
      } else {
        toast.error(response.data.message || "Failed to save package");
      }
    } catch (err) {
      console.error("Error saving package:", err);
      toast.error(err.response?.data?.message || "Failed to save package");
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount || 0);

  // Fallback image thumbnail
  const renderPackageThumbnail = (pkg, size = 44) => {
    const isDiag = pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1;
    const isBrokenLocal =
      pkg.packageImage &&
      (pkg.packageImage.includes("localhost") || pkg.packageImage.includes("127.0.0.1"));

    if (pkg.packageImage && !isBrokenLocal) {
      return (
        <img
          src={pkg.packageImage}
          alt={pkg.packageName}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
          style={{
            width: size,
            height: size,
            objectFit: "cover",
            borderRadius: 10,
            boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
            border: "1px solid rgba(0,0,0,0.06)",
          }}
        />
      );
    }

    return (
      <div
        style={{
          width: size,
          height: size,
          background: isDiag
            ? "linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)"
            : "linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)",
          borderRadius: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
          fontSize: size > 40 ? "1.1rem" : "0.85rem",
          boxShadow: "0 2px 6px rgba(0,0,0,0.1)",
        }}
        title={pkg.packageName}
      >
        <i className={isDiag ? "fas fa-microscope" : "fas fa-heart-pulse"}></i>
      </div>
    );
  };

  const openImagePreview = (pkg) => {
    if (!pkg?.packageImage) return;
    setPreviewImage({
      src: pkg.packageImage,
      name: pkg.packageName || "Package",
      type:
        pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1
          ? "Diagnostic Package"
          : "Normal Health Package",
      price: pkg.packagePrice,
    });
  };

  const getPackageTypeBadge = (pkg) => {
    const isDiag = pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1 || pkg.isDiagnostic === true;
    if (isDiag) {
      return (
        <span
          className="badge"
          style={{
            backgroundColor: "#7c3aed",
            color: "#ffffff",
            padding: "5px 10px",
            borderRadius: "6px",
            fontSize: "11px",
            fontWeight: "600",
            letterSpacing: "0.3px",
          }}
        >
          <i className="fas fa-microscope me-1"></i> Diagnostic
        </span>
      );
    }
    return (
      <span
        className="badge"
        style={{
          backgroundColor: "#0284c7",
          color: "#ffffff",
          padding: "5px 10px",
          borderRadius: "6px",
          fontSize: "11px",
          fontWeight: "600",
          letterSpacing: "0.3px",
        }}
      >
        <i className="fas fa-heart-pulse me-1"></i> Normal
      </span>
    );
  };

  // Filtered packages
  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      const isDiag = pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1 || pkg.isDiagnostic === true;

      if (packageTypeFilter === "diagnostic" && !isDiag) return false;
      if (packageTypeFilter === "normal" && isDiag) return false;
      if (packageTypeFilter === "active" && !pkg.isActive) return false;
      if (packageTypeFilter === "inactive" && pkg.isActive) return false;

      if (packageSearchQuery.trim()) {
        const q = packageSearchQuery.toLowerCase();
        const matchName = pkg.packageName?.toLowerCase().includes(q);
        const matchDesc = pkg.packageDescription?.toLowerCase().includes(q);
        const matchService = pkg.services?.some((s) => s.serviceName?.toLowerCase().includes(q));
        if (!matchName && !matchDesc && !matchService) return false;
      }

      return true;
    });
  }, [packages, packageTypeFilter, packageSearchQuery]);

  // Paginated packages
  const paginatedPackages = useMemo(() => {
    const start = (packagePage - 1) * packagePerPage;
    return filteredPackages.slice(start, start + packagePerPage);
  }, [filteredPackages, packagePage, packagePerPage]);

  const totalPackagePages = Math.ceil(filteredPackages.length / packagePerPage) || 1;

  // Filtered purchases
  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => {
      const isDiag =
        p.package?.packageType === "diagnostic" ||
        p.package?.isDiagnostic === 1 ||
        p.isDiagnostic === 1;

      if (purchaseTypeFilter === "diagnostic" && !isDiag) return false;
      if (purchaseTypeFilter === "normal" && isDiag) return false;

      if (purchaseSearchQuery.trim()) {
        const q = purchaseSearchQuery.toLowerCase();
        const matchPatient = p.patient?.fullName?.toLowerCase().includes(q);
        const matchPhone = p.patient?.mobileNo?.toLowerCase().includes(q);
        const matchPkg = p.package?.packageName?.toLowerCase().includes(q);
        const matchTxn = p.transactionId?.toLowerCase().includes(q);
        if (!matchPatient && !matchPhone && !matchPkg && !matchTxn) return false;
      }

      return true;
    });
  }, [purchases, purchaseTypeFilter, purchaseSearchQuery]);

  // Paginated purchases
  const paginatedPurchases = useMemo(() => {
    const start = (purchasePage - 1) * purchasePerPage;
    return filteredPurchases.slice(start, start + purchasePerPage);
  }, [filteredPurchases, purchasePage, purchasePerPage]);

  const totalPurchasePages = Math.ceil(filteredPurchases.length / purchasePerPage) || 1;

  // Dashboard paginated performance
  const performanceList = statistics.packagePerformance || [];
  const paginatedPerformance = useMemo(() => {
    const start = (dashboardPage - 1) * dashboardPerPage;
    return performanceList.slice(start, start + dashboardPerPage);
  }, [performanceList, dashboardPage, dashboardPerPage]);

  const totalDashboardPages = Math.ceil(performanceList.length / dashboardPerPage) || 1;

  // Total sales calculations for proportions
  const todayTotalCount = Number(statistics.todayPurchases) || 0;
  const todayDiagCount = Number(statistics.todayDiagnosticPurchases) || 0;
  const todayNormalCount = Number(statistics.todayNormalPurchases) || 0;
  const diagRatio = todayTotalCount > 0 ? Math.round((todayDiagCount / todayTotalCount) * 100) : 50;
  const normalRatio = todayTotalCount > 0 ? 100 - diagRatio : 50;

  // Copy helper
  const copyToClipboard = (text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    toast.info("Transaction ID copied!");
  };

  // Filtered & Paginated Report Purchases
  const reportPurchasesList = reportData?.purchases || [];
  const filteredReportPurchases = useMemo(() => {
    return reportPurchasesList.filter((p) => {
      if (reportSearchQuery.trim()) {
        const q = reportSearchQuery.toLowerCase();
        const matchPatient = p.patient?.fullName?.toLowerCase().includes(q);
        const matchPhone = p.patient?.mobileNo?.toLowerCase().includes(q);
        const matchEmail = p.patient?.email?.toLowerCase().includes(q);
        const matchPkg = p.package?.packageName?.toLowerCase().includes(q);
        const matchTxn = p.transactionId?.toLowerCase().includes(q);
        if (!matchPatient && !matchPhone && !matchEmail && !matchPkg && !matchTxn) return false;
      }
      return true;
    });
  }, [reportPurchasesList, reportSearchQuery]);

  const paginatedReportPurchases = useMemo(() => {
    const start = (reportPage - 1) * reportPerPage;
    return filteredReportPurchases.slice(start, start + reportPerPage);
  }, [filteredReportPurchases, reportPage, reportPerPage]);

  const totalReportPages = Math.ceil(filteredReportPurchases.length / reportPerPage) || 1;

  // Report Summary & Distribution Ratios
  const reportSummary = reportData?.summary || {
    totalPurchases: 0,
    totalRevenue: 0,
    diagnosticPurchases: 0,
    diagnosticRevenue: 0,
    normalPurchases: 0,
    normalRevenue: 0,
    avgOrderValue: 0,
    completedCount: 0,
    pendingCount: 0,
    failedCount: 0,
  };

  const reportTotalCount = Number(reportSummary.totalPurchases) || 0;
  const reportDiagCount = Number(reportSummary.diagnosticPurchases) || 0;
  const reportNormalCount = Number(reportSummary.normalPurchases) || 0;
  const reportDiagRatio =
    reportTotalCount > 0 ? Math.round((reportDiagCount / reportTotalCount) * 100) : 50;
  const reportNormalRatio = reportTotalCount > 0 ? 100 - reportDiagRatio : 50;

  return (
    <>
      <link rel="stylesheet" href="/assets/css/pm-bootstrap.css" precedence="pm" />
      <link rel="stylesheet" href="/assets/css/pm-fontawesome.css" precedence="pm" />
      <link rel="stylesheet" href="/assets/css/pm-extra.css" precedence="pm" />
      <div className="main-content legacy-pm">
        <div className="row">
          <div className="col-12">
            {/* ======================================================== */}
            {/* PAGE HERO */}
            {/* ======================================================== */}
            <div className="pm-hero mb-4">
              <div className="pm-hero-orb pm-hero-orb-1" />
              <div className="pm-hero-orb pm-hero-orb-2" />
              <div className="pm-hero-content">
                <div className="pm-hero-copy">
                  <span className="pm-hero-eyebrow">Booking App · Health Packages</span>
                  <h2 className="pm-hero-title">
                    Package <span>Management</span>
                  </h2>
                  <p className="pm-hero-sub">
                    Create and price health packages, track sales performance and generate
                    date-wise reports — all from one place.
                  </p>
                </div>
                <div className="pm-hero-actions">
                  <button
                    type="button"
                    className="pm-hero-btn pm-hero-btn-ghost"
                    onClick={() => {
                      fetchInitialData();
                      toast.info("Refreshed all package data");
                    }}
                  >
                    <i className="fa-light fa-arrows-rotate me-1"></i> Refresh
                  </button>
                  <button
                    type="button"
                    className="pm-hero-btn pm-hero-btn-primary"
                    onClick={() => openAddDrawer("normal")}
                  >
                    <i className="fa-light fa-plus me-1"></i> Add New Package
                  </button>
                </div>
              </div>
            </div>

            {/* ======================================================== */}
            {/* SUPER PREMIUM TOP KPI METRIC CARDS */}
            {/* ======================================================== */}
            <div className="pm-kpi-row mb-4">
              {/* Card 1: Today Purchases & Revenue */}
              <div className="pm-kpi-col">
                <div
                  className="pm-kpi-card pm-kpi-blue card border-0 shadow-sm h-100 position-relative overflow-hidden"
                  style={{
                    borderRadius: "16px",
                    background: "linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)",
                    color: "#fff",
                    boxShadow: "0 10px 20px -5px rgba(37,99,235,0.25)",
                  }}
                >
                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <span className="badge bg-white text-primary fw-bold px-2 py-1 mb-2" style={{ fontSize: "11px" }}>
                          ● TODAY'S ORDERS
                        </span>
                        <h2 className="fw-bold mb-0 text-white display-6">{statistics.todayPurchases || 0}</h2>
                        <div className="small text-white-50 mt-1">Total Packages Bought Today</div>
                      </div>
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center"
                        style={{
                          width: "50px",
                          height: "50px",
                          background: "rgba(255,255,255,0.18)",
                          backdropFilter: "blur(6px)",
                        }}
                      >
                        <i className="fas fa-shopping-bag text-white fs-4"></i>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-top border-white border-opacity-20 d-flex justify-content-between align-items-center">
                      <span className="small text-white-50">Today's Revenue:</span>
                      <strong className="text-white fs-6">{formatCurrency(statistics.todayRevenue)}</strong>
                    </div>
                  </div>
                  {/* Decorative ambient circle */}
                  <div
                    style={{
                      position: "absolute",
                      right: "-20px",
                      bottom: "-20px",
                      width: "120px",
                      height: "120px",
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.06)",
                    }}
                  ></div>
                </div>
              </div>

              {/* Card 2: Diagnostic Packages Today */}
              <div className="pm-kpi-col">
                <div
                  className="pm-kpi-card pm-kpi-violet card border-0 shadow-sm h-100 position-relative overflow-hidden"
                  style={{
                    borderRadius: "16px",
                    background: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
                    color: "#fff",
                    boxShadow: "0 10px 20px -5px rgba(124,58,237,0.25)",
                  }}
                >
                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <span className="badge bg-white text-purple fw-bold px-2 py-1 mb-2" style={{ color: "#7c3aed", fontSize: "11px" }}>
                          ● DIAGNOSTIC TODAY
                        </span>
                        <h2 className="fw-bold mb-0 text-white display-6">{statistics.todayDiagnosticPurchases || 0}</h2>
                        <div className="small text-white-50 mt-1">Tests & Diagnostic Bundles</div>
                      </div>
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center"
                        style={{
                          width: "50px",
                          height: "50px",
                          background: "rgba(255,255,255,0.18)",
                          backdropFilter: "blur(6px)",
                        }}
                      >
                        <i className="fas fa-microscope text-white fs-4"></i>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-top border-white border-opacity-20 d-flex justify-content-between align-items-center">
                      <span className="small text-white-50">Diagnostic Earnings:</span>
                      <strong className="text-white fs-6">{formatCurrency(statistics.todayDiagnosticRevenue)}</strong>
                    </div>
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      right: "-20px",
                      bottom: "-20px",
                      width: "120px",
                      height: "120px",
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.06)",
                    }}
                  ></div>
                </div>
              </div>

              {/* Card 3: Normal Health Packages Today */}
              <div className="pm-kpi-col">
                <div
                  className="pm-kpi-card pm-kpi-cyan card border-0 shadow-sm h-100 position-relative overflow-hidden"
                  style={{
                    borderRadius: "16px",
                    background: "linear-gradient(135deg, #0369a1 0%, #0284c7 100%)",
                    color: "#fff",
                    boxShadow: "0 10px 20px -5px rgba(2,132,199,0.25)",
                  }}
                >
                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <span className="badge bg-white text-info fw-bold px-2 py-1 mb-2" style={{ color: "#0284c7", fontSize: "11px" }}>
                          ● NORMAL PACKAGES TODAY
                        </span>
                        <h2 className="fw-bold mb-0 text-white display-6">{statistics.todayNormalPurchases || 0}</h2>
                        <div className="small text-white-50 mt-1">General Health Checkups</div>
                      </div>
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center"
                        style={{
                          width: "50px",
                          height: "50px",
                          background: "rgba(255,255,255,0.18)",
                          backdropFilter: "blur(6px)",
                        }}
                      >
                        <i className="fas fa-heart-pulse text-white fs-4"></i>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-top border-white border-opacity-20 d-flex justify-content-between align-items-center">
                      <span className="small text-white-50">Normal Earnings:</span>
                      <strong className="text-white fs-6">{formatCurrency(statistics.todayNormalRevenue)}</strong>
                    </div>
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      right: "-20px",
                      bottom: "-20px",
                      width: "120px",
                      height: "120px",
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.06)",
                    }}
                  ></div>
                </div>
              </div>

              {/* Card 4: Inventory & Lifetime Revenue */}
              <div className="pm-kpi-col">
                <div
                  className="pm-kpi-card pm-kpi-emerald card border-0 shadow-sm h-100 position-relative overflow-hidden"
                  style={{
                    borderRadius: "16px",
                    background: "linear-gradient(135deg, #047857 0%, #10b981 100%)",
                    color: "#fff",
                    boxShadow: "0 10px 20px -5px rgba(16,185,129,0.25)",
                  }}
                >
                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                    <div className="d-flex justify-content-between align-items-start">
                      <div>
                        <span className="badge bg-white text-success fw-bold px-2 py-1 mb-2" style={{ color: "#059669", fontSize: "11px" }}>
                          ● ACTIVE INVENTORY
                        </span>
                        <h2 className="fw-bold mb-0 text-white display-6">
                          {statistics.activePackages || 0}
                          <span className="fs-6 fw-normal text-white-50 ms-2">/ {statistics.totalPackages || 0}</span>
                        </h2>
                        <div className="small text-white-50 mt-1">Available in Patient App</div>
                      </div>
                      <div
                        className="rounded-circle d-flex align-items-center justify-content-center"
                        style={{
                          width: "50px",
                          height: "50px",
                          background: "rgba(255,255,255,0.18)",
                          backdropFilter: "blur(6px)",
                        }}
                      >
                        <i className="fas fa-boxes-stacked text-white fs-4"></i>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-top border-white border-opacity-20 d-flex justify-content-between align-items-center">
                      <span className="small text-white-50">Lifetime Revenue:</span>
                      <strong className="text-white fs-6">{formatCurrency(statistics.totalRevenue)}</strong>
                    </div>
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      right: "-20px",
                      bottom: "-20px",
                      width: "120px",
                      height: "120px",
                      borderRadius: "50%",
                      background: "rgba(255,255,255,0.06)",
                    }}
                  ></div>
                </div>
              </div>
            </div>

            {/* ======================================================== */}
            {/* MAIN NAVIGATION TABS & QUICK CONTROLS */}
            {/* ======================================================== */}
            <div className="panel shadow-sm border-0" style={{ borderRadius: "16px" }}>
              <div className="panel-header bg-white border-bottom p-3" style={{ borderTopLeftRadius: "16px", borderTopRightRadius: "16px" }}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                  {/* Modern Pill Tabs */}
                  <div className="nav nav-pills gap-2 p-1 bg-light rounded-pill border">
                    <button
                      className={`nav-link rounded-pill px-3 py-2 fw-semibold ${activeTab === "dashboard" ? "active bg-primary text-white shadow-sm" : "text-muted"}`}
                      onClick={() => setActiveTab("dashboard")}
                      style={{ transition: "all 0.2s" }}
                    >
                      <i className="fas fa-chart-pie me-2"></i> Package Dashboard
                    </button>
                    <button
                      className={`nav-link rounded-pill px-3 py-2 fw-semibold ${activeTab === "packages" ? "active bg-primary text-white shadow-sm" : "text-muted"}`}
                      onClick={() => setActiveTab("packages")}
                      style={{ transition: "all 0.2s" }}
                    >
                      <i className="fas fa-box-open me-2"></i> Packages ({packages.length})
                    </button>
                    <button
                      className={`nav-link rounded-pill px-3 py-2 fw-semibold ${activeTab === "purchases" ? "active bg-primary text-white shadow-sm" : "text-muted"}`}
                      onClick={() => setActiveTab("purchases")}
                      style={{ transition: "all 0.2s" }}
                    >
                      <i className="fas fa-receipt me-2"></i> Purchases ({statistics.totalPurchases || purchases.length})
                    </button>
                    <button
                      className={`nav-link rounded-pill px-3 py-2 fw-semibold ${activeTab === "report" ? "active text-white shadow" : "text-dark"}`}
                      style={{
                        background: activeTab === "report" ? "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)" : "transparent",
                        transition: "all 0.2s",
                      }}
                      onClick={() => {
                        setActiveTab("report");
                        if (!reportData) applyReportPreset("all");
                      }}
                    >
                      <i className="fas fa-file-invoice-dollar me-2 text-warning"></i> 📊 Date-Wise Report
                    </button>
                  </div>

                  {/* Header Actions */}
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <button
                      className="btn btn-outline-secondary btn-sm rounded-pill px-3"
                      onClick={() => {
                        fetchInitialData();
                        if (activeTab === "report") {
                          fetchReport(reportFromDate, reportToDate, reportCategoryFilter, reportPackageFilter, reportPaymentStatusFilter);
                        }
                        toast.info("Refreshed all package data");
                      }}
                      title="Reload fresh data"
                    >
                      <i className="fa-light fa-arrows-rotate me-1"></i> Refresh
                    </button>
                    <button
                      className="btn btn-sm rounded-pill px-3 shadow-sm fw-bold border-0 text-white"
                      style={{ background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)" }}
                      onClick={() => {
                        setActiveTab("report");
                        if (!reportData) applyReportPreset("all");
                      }}
                      title="Open Date Range Report Generator"
                    >
                      <i className="fas fa-chart-line-up me-1 text-warning"></i> ⚡ Generate Report
                    </button>
                    <button
                      className="btn btn-primary btn-sm rounded-pill px-3 shadow-sm"
                      onClick={() => openAddDrawer("normal")}
                    >
                      <i className="fa-light fa-plus me-1"></i> + Add New Package
                    </button>
                  </div>
                </div>
              </div>

              <div className="panel-body p-4">
                {loading ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" style={{ width: "3rem", height: "3rem" }}></div>
                    <h6 className="mt-3 text-muted fw-semibold">Loading Package Management System...</h6>
                  </div>
                ) : (
                  <>
                    {/* ======================================================== */}
                    {/* TAB 1: PACKAGE DASHBOARD (ওয়ার্ল্ড ক্লাস ড্যাশবোর্ড) */}
                    {/* ======================================================== */}
                    {activeTab === "dashboard" && (
                      <div className="dashboard-content">
                        {/* Date Range Report Promo / Quick Action Banner */}
                        <div
                          className="alert border-0 shadow-sm d-flex flex-wrap justify-content-between align-items-center mb-4 p-3 rounded-4"
                          style={{
                            background: "linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%)",
                            borderLeft: "5px solid #4f46e5",
                          }}
                        >
                          <div className="d-flex align-items-center gap-3">
                            <span
                              className="rounded-circle d-flex align-items-center justify-content-center"
                              style={{ width: "42px", height: "42px", background: "#4f46e5", color: "#fff" }}
                            >
                              <i className="fas fa-file-invoice-dollar fs-5"></i>
                            </span>
                            <div>
                              <strong className="text-dark fs-6 d-block">
                                Generate Date-Range Wise Sales & Performance Reports
                              </strong>
                              <span className="text-muted small">
                                Filter by custom date periods, review itemized patient bookings, and print official hospital reports with letterhead
                              </span>
                            </div>
                          </div>
                          <button
                            className="btn btn-primary btn-sm rounded-pill px-4 shadow-sm fw-bold border-0"
                            style={{ background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)" }}
                            onClick={() => {
                              setActiveTab("report");
                              if (!reportData) applyReportPreset("all");
                            }}
                          >
                            <i className="fas fa-chart-line-up me-1 text-warning"></i> Open Report Generator ➜
                          </button>
                        </div>

                        {/* Section 1: Today's Visual Proportions Banner */}
                        <div
                          className="card border-0 mb-4 p-4 shadow-sm"
                          style={{
                            borderRadius: "16px",
                            background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
                            border: "1px solid #e2e8f0",
                          }}
                        >
                          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                            <div>
                              <h5 className="fw-bold mb-1 text-dark">
                                <i className="fas fa-chart-simple text-primary me-2"></i>
                                Today's Sales Distribution Ratio
                              </h5>
                              <div className="text-muted small">
                                Proportion of Diagnostic vs Normal health packages sold today
                              </div>
                            </div>
                            <span className="badge bg-primary px-3 py-2 rounded-pill fs-6">
                              {todayTotalCount} Orders Processed Today
                            </span>
                          </div>

                          {/* Distribution Progress Bar */}
                          <div className="progress mb-3" style={{ height: "14px", borderRadius: "10px", backgroundColor: "#e2e8f0" }}>
                            <div
                              className="progress-bar"
                              role="progressbar"
                              style={{
                                width: `${todayTotalCount > 0 ? diagRatio : 50}%`,
                                backgroundColor: "#7c3aed",
                                borderRadius: "10px 0 0 10px",
                              }}
                              title={`Diagnostic: ${diagRatio}%`}
                            ></div>
                            <div
                              className="progress-bar"
                              role="progressbar"
                              style={{
                                width: `${todayTotalCount > 0 ? normalRatio : 50}%`,
                                backgroundColor: "#0284c7",
                                borderRadius: "0 10px 10px 0",
                              }}
                              title={`Normal: ${normalRatio}%`}
                            ></div>
                          </div>

                          <div className="row g-3">
                            <div className="col-md-6">
                              <div className="p-3 bg-white rounded-3 shadow-sm border-start border-4" style={{ borderColor: "#7c3aed" }}>
                                <div className="d-flex justify-content-between align-items-center">
                                  <div>
                                    <div className="text-muted small fw-semibold">Diagnostic Packages Ratio</div>
                                    <h4 className="fw-bold mb-0" style={{ color: "#7c3aed" }}>
                                      {todayDiagCount} Sold ({diagRatio}%)
                                    </h4>
                                  </div>
                                  <div className="text-end">
                                    <div className="small text-muted">Today Revenue</div>
                                    <strong className="fs-6">{formatCurrency(statistics.todayDiagnosticRevenue)}</strong>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="col-md-6">
                              <div className="p-3 bg-white rounded-3 shadow-sm border-start border-4" style={{ borderColor: "#0284c7" }}>
                                <div className="d-flex justify-content-between align-items-center">
                                  <div>
                                    <div className="text-muted small fw-semibold">Normal Health Packages Ratio</div>
                                    <h4 className="fw-bold mb-0" style={{ color: "#0284c7" }}>
                                      {todayNormalCount} Sold ({normalRatio}%)
                                    </h4>
                                  </div>
                                  <div className="text-end">
                                    <div className="small text-muted">Today Revenue</div>
                                    <strong className="fs-6">{formatCurrency(statistics.todayNormalRevenue)}</strong>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Section 2: Top Selling Packages Ranking Cards */}
                        <div className="mb-4">
                          <h6 className="fw-bold mb-3 text-dark">
                            <i className="fas fa-trophy text-warning me-2"></i>
                            Top Performing Packages (By All-Time Orders)
                          </h6>
                          <div className="row g-3">
                            {performanceList.slice(0, 3).map((pkg, idx) => (
                              <div className="col-md-4" key={pkg.id}>
                                <div className="card border-0 shadow-sm p-3 h-100" style={{ borderRadius: "14px", background: "#fff" }}>
                                  <div className="d-flex align-items-center gap-3">
                                    <div className="position-relative">
                                      {renderPackageThumbnail(pkg, 52)}
                                      <span
                                        className="position-absolute top-0 start-0 translate-middle badge rounded-pill"
                                        style={{
                                          backgroundColor: idx === 0 ? "#f59e0b" : idx === 1 ? "#94a3b8" : "#b45309",
                                          fontSize: "10px",
                                        }}
                                      >
                                        #{idx + 1}
                                      </span>
                                    </div>
                                    <div className="flex-grow-1 overflow-hidden">
                                      <div className="fw-bold text-truncate" title={pkg.packageName}>
                                        {pkg.packageName}
                                      </div>
                                      <div className="d-flex gap-2 align-items-center mt-1">
                                        {getPackageTypeBadge(pkg)}
                                        <span className="fw-semibold text-success small">{formatCurrency(pkg.packagePrice)}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="mt-3 pt-2 border-top d-flex justify-content-between text-muted small">
                                    <span>Today: <strong>{pkg.todayPurchases || 0}</strong></span>
                                    <span>Lifetime: <strong className="text-primary">{pkg.allTimePurchases || 0} orders</strong></span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Section 3: Detailed Performance Table with Pagination */}
                        <div className="card border-0 shadow-sm" style={{ borderRadius: "16px" }}>
                          <div className="card-header bg-white border-0 py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                            <div>
                              <h6 className="fw-bold mb-0">
                                <i className="fas fa-list-check text-primary me-2"></i>
                                Complete Package Performance Matrix
                              </h6>
                              <small className="text-muted">Rankings and sales breakdown for all packages</small>
                            </div>

                            <div className="d-flex align-items-center gap-2">
                              <span className="small text-muted">Rows:</span>
                              <select
                                className="form-select form-select-sm"
                                style={{ width: "80px" }}
                                value={dashboardPerPage}
                                onChange={(e) => {
                                  setDashboardPerPage(Number(e.target.value));
                                  setDashboardPage(1);
                                }}
                              >
                                <option value={5}>5</option>
                                <option value={10}>10</option>
                                <option value={20}>20</option>
                              </select>
                            </div>
                          </div>

                          <div className="card-body p-0">
                            <div className="table-responsive">
                              <table className="table table-hover align-middle mb-0">
                                <thead className="table-light">
                                  <tr>
                                    <th style={{ width: "50px" }}>#</th>
                                    <th style={{ width: "70px" }}>Image</th>
                                    <th>Package Name</th>
                                    <th>Type</th>
                                    <th>Unit Price</th>
                                    <th className="text-center">Today Orders</th>
                                    <th className="text-end">Today Revenue</th>
                                    <th className="text-center">Lifetime Orders</th>
                                    <th className="text-end">Total Revenue</th>
                                    <th className="text-center">App Status</th>
                                    <th className="text-center">Action</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {paginatedPerformance.length === 0 ? (
                                    <tr>
                                      <td colSpan="11" className="text-center py-4 text-muted">
                                        No performance data available
                                      </td>
                                    </tr>
                                  ) : (
                                    paginatedPerformance.map((pkg, idx) => (
                                      <tr key={pkg.id}>
                                        <td className="text-muted small">
                                          {(dashboardPage - 1) * dashboardPerPage + idx + 1}
                                        </td>
                                        <td>
                                          <button
                                            type="button"
                                            className="pm-thumb-btn"
                                            onClick={() => openImagePreview(pkg)}
                                            title="View package image"
                                          >
                                            {renderPackageThumbnail(pkg, 42)}
                                            <span className="pm-thumb-zoom">
                                              <i className="fas fa-expand"></i>
                                            </span>
                                          </button>
                                        </td>
                                        <td>
                                          <div className="fw-bold">{pkg.packageName}</div>
                                          <div className="text-muted small">Package ID: #{pkg.id}</div>
                                        </td>
                                        <td>{getPackageTypeBadge(pkg)}</td>
                                        <td className="fw-semibold">{formatCurrency(pkg.packagePrice)}</td>
                                        <td className="text-center">
                                          <span
                                            className={`badge rounded-pill ${
                                              pkg.todayPurchases > 0 ? "bg-success" : "bg-light text-muted border"
                                            }`}
                                            style={{ fontSize: "12px", padding: "5px 12px" }}
                                          >
                                            {pkg.todayPurchases || 0}
                                          </span>
                                        </td>
                                        <td className="text-end fw-bold text-success">
                                          {formatCurrency(pkg.todayRevenue)}
                                        </td>
                                        <td className="text-center">
                                          <span className="badge bg-primary rounded-pill" style={{ fontSize: "12px", padding: "5px 12px" }}>
                                            {pkg.allTimePurchases || 0}
                                          </span>
                                        </td>
                                        <td className="text-end fw-bold text-primary">
                                          {formatCurrency(pkg.allTimeRevenue)}
                                        </td>
                                        <td className="text-center">
                                          <span className={`badge ${pkg.isActive ? "bg-success" : "bg-danger"}`}>
                                            {pkg.isActive ? "Active" : "Inactive"}
                                          </span>
                                        </td>
                                        <td className="text-center">
                                          <button
                                            className="btn btn-sm btn-outline-primary rounded-pill px-3"
                                            onClick={() => handleEdit(pkg)}
                                          >
                                            <i className="fas fa-edit me-1"></i> Edit
                                          </button>
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>

                            {/* Pagination Controls */}
                            {totalDashboardPages > 1 && (
                              <div className="d-flex justify-content-between align-items-center p-3 border-top">
                                <div className="text-muted small">
                                  Showing {(dashboardPage - 1) * dashboardPerPage + 1} to{" "}
                                  {Math.min(dashboardPage * dashboardPerPage, performanceList.length)} of {performanceList.length} packages
                                </div>
                                <div className="btn-group btn-group-sm">
                                  <button
                                    className="btn btn-outline-secondary"
                                    disabled={dashboardPage === 1}
                                    onClick={() => setDashboardPage((p) => p - 1)}
                                  >
                                    Previous
                                  </button>
                                  {[...Array(totalDashboardPages)].map((_, i) => (
                                    <button
                                      key={i}
                                      className={`btn ${dashboardPage === i + 1 ? "btn-primary" : "btn-outline-secondary"}`}
                                      onClick={() => setDashboardPage(i + 1)}
                                    >
                                      {i + 1}
                                    </button>
                                  ))}
                                  <button
                                    className="btn btn-outline-secondary"
                                    disabled={dashboardPage === totalDashboardPages}
                                    onClick={() => setDashboardPage((p) => p + 1)}
                                  >
                                    Next
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ======================================================== */}
                    {/* TAB 2: PACKAGES (FAST CRUD, CLOUDINARY, PAGINATED) */}
                    {/* ======================================================== */}
                    {activeTab === "packages" && (
                      <div className="packages-tab-content">
                        {/* Search, Filter Pills & Pagination bar */}
                        <div className="row g-2 mb-3 align-items-center">
                          <div className="col-md-4">
                            <div className="input-group input-group-sm">
                              <span className="input-group-text bg-white">
                                <i className="fa-light fa-search"></i>
                              </span>
                              <input
                                type="text"
                                className="form-control"
                                placeholder="Search by name, test, description..."
                                value={packageSearchQuery}
                                onChange={(e) => {
                                  setPackageSearchQuery(e.target.value);
                                  setPackagePage(1);
                                }}
                              />
                              {packageSearchQuery && (
                                <button className="btn btn-outline-secondary" onClick={() => setPackageSearchQuery("")}>
                                  ✕
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="col-md-5">
                            <div className="btn-group btn-group-sm w-100" role="group">
                              <button
                                className={`btn ${packageTypeFilter === "all" ? "btn-primary" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPackageTypeFilter("all");
                                  setPackagePage(1);
                                }}
                              >
                                All ({packages.length})
                              </button>
                              <button
                                className={`btn ${packageTypeFilter === "normal" ? "btn-primary" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPackageTypeFilter("normal");
                                  setPackagePage(1);
                                }}
                              >
                                Normal ({packages.filter((p) => !(p.packageType === "diagnostic" || p.isDiagnostic === 1)).length})
                              </button>
                              <button
                                className={`btn ${packageTypeFilter === "diagnostic" ? "btn-primary" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPackageTypeFilter("diagnostic");
                                  setPackagePage(1);
                                }}
                              >
                                Diagnostic ({packages.filter((p) => p.packageType === "diagnostic" || p.isDiagnostic === 1).length})
                              </button>
                              <button
                                className={`btn ${packageTypeFilter === "active" ? "btn-success text-white" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPackageTypeFilter("active");
                                  setPackagePage(1);
                                }}
                              >
                                Active
                              </button>
                            </div>
                          </div>

                          <div className="col-md-3 text-md-end d-flex justify-content-md-end align-items-center gap-2">
                            <span className="small text-muted">Per page:</span>
                            <select
                              className="form-select form-select-sm"
                              style={{ width: "75px" }}
                              value={packagePerPage}
                              onChange={(e) => {
                                setPackagePerPage(Number(e.target.value));
                                setPackagePage(1);
                              }}
                            >
                              <option value={10}>10</option>
                              <option value={20}>20</option>
                              <option value={50}>50</option>
                            </select>
                          </div>
                        </div>

                        {/* Packages Table */}
                        <div className="table-responsive border rounded-3 bg-white">
                          <table className="table table-hover align-middle mb-0">
                            <thead className="table-light">
                              <tr>
                                <th style={{ width: "95px" }}>Actions</th>
                                <th style={{ width: "65px" }}>Image</th>
                                <th>Package Details</th>
                                <th style={{ width: "130px" }}>Category</th>
                                <th style={{ width: "110px" }}>Price</th>
                                <th style={{ width: "130px" }}>Tests Included</th>
                                <th style={{ width: "120px" }}>Patient App Status</th>
                                <th style={{ width: "85px" }}>Orders</th>
                              </tr>
                            </thead>
                            <tbody>
                              {paginatedPackages.length === 0 ? (
                                <tr>
                                  <td colSpan="8" className="text-center py-5 text-muted">
                                    <i className="fas fa-box-open mb-2 text-muted" style={{ fontSize: "2.5rem", opacity: 0.4 }}></i>
                                    <div className="fw-semibold">No packages found</div>
                                    <small>Try adjusting your search query or filter</small>
                                  </td>
                                </tr>
                              ) : (
                                paginatedPackages.map((pkg) => (
                                  <tr key={pkg.id}>
                                    {/* Action Buttons */}
                                    <td>
                                      <div className="d-flex gap-1">
                                        <button
                                          className="btn btn-sm btn-outline-primary p-1 px-2"
                                          title="Edit Package"
                                          onClick={() => handleEdit(pkg)}
                                        >
                                          <i className="fas fa-edit"></i>
                                        </button>
                                        <button
                                          className="btn btn-sm btn-outline-danger p-1 px-2"
                                          title="Delete Package Permanently"
                                          disabled={deletingId === pkg.id}
                                          onClick={() => handleDelete(pkg)}
                                        >
                                          {deletingId === pkg.id ? (
                                            <span className="spinner-border spinner-border-sm"></span>
                                          ) : (
                                            <i className="fas fa-trash"></i>
                                          )}
                                        </button>
                                      </div>
                                    </td>

                                    {/* Image with Cloudinary / Fallback */}
                                    <td>
                                      <button
                                        type="button"
                                        className="pm-thumb-btn"
                                        onClick={() => openImagePreview(pkg)}
                                        title="View package image"
                                      >
                                        {renderPackageThumbnail(pkg, 44)}
                                        <span className="pm-thumb-zoom">
                                          <i className="fas fa-expand"></i>
                                        </span>
                                      </button>
                                    </td>

                                    {/* Name & Services */}
                                    <td>
                                      <div className="fw-bold text-dark">{pkg.packageName}</div>
                                      {pkg.packageDescription ? (
                                        <div className="text-muted small text-truncate" style={{ maxWidth: "320px" }}>
                                          {pkg.packageDescription}
                                        </div>
                                      ) : (
                                        <div className="text-muted small fst-italic">No description provided</div>
                                      )}
                                    </td>

                                    {/* Type */}
                                    <td>{getPackageTypeBadge(pkg)}</td>

                                    {/* Price */}
                                    <td className="fw-bold text-success fs-6">{formatCurrency(pkg.packagePrice)}</td>

                                    {/* Tests */}
                                    <td>
                                      <span className="badge bg-light text-dark border">
                                        {pkg.services?.length || 0}{" "}
                                        {pkg.packageType === "diagnostic" || pkg.isDiagnostic === 1 ? "Tests" : "Services"}
                                      </span>
                                    </td>

                                    {/* Instant Toggle Switch */}
                                    <td>
                                      <div className="form-check form-switch m-0" style={{ cursor: "pointer" }}>
                                        <input
                                          className="form-check-input"
                                          type="checkbox"
                                          role="switch"
                                          checked={Boolean(pkg.isActive)}
                                          onChange={() => handleToggleStatus(pkg)}
                                          style={{ cursor: "pointer", width: "36px", height: "18px" }}
                                          title="Toggle Active / Inactive"
                                        />
                                        <label className="form-check-label small ms-1">
                                          {pkg.isActive ? (
                                            <span className="badge bg-success-subtle text-success border border-success">Active</span>
                                          ) : (
                                            <span className="badge bg-danger-subtle text-danger border border-danger">Inactive</span>
                                          )}
                                        </label>
                                      </div>
                                    </td>

                                    {/* Purchases Count */}
                                    <td>
                                      <span className="badge bg-primary rounded-pill">
                                        {pkg._count?.purchases || 0}
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>

                        {/* Packages Pagination */}
                        {totalPackagePages > 1 && (
                          <div className="d-flex flex-wrap justify-content-between align-items-center mt-3 gap-2">
                            <div className="text-muted small">
                              Showing {(packagePage - 1) * packagePerPage + 1} to{" "}
                              {Math.min(packagePage * packagePerPage, filteredPackages.length)} of {filteredPackages.length} packages
                            </div>
                            <div className="btn-group btn-group-sm">
                              <button
                                className="btn btn-outline-secondary"
                                disabled={packagePage === 1}
                                onClick={() => setPackagePage((p) => p - 1)}
                              >
                                &laquo; Prev
                              </button>
                              {[...Array(totalPackagePages)].map((_, i) => (
                                <button
                                  key={i}
                                  className={`btn ${packagePage === i + 1 ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => setPackagePage(i + 1)}
                                >
                                  {i + 1}
                                </button>
                              ))}
                              <button
                                className="btn btn-outline-secondary"
                                disabled={packagePage === totalPackagePages}
                                onClick={() => setPackagePage((p) => p + 1)}
                              >
                                Next &raquo;
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* ======================================================== */}
                    {/* TAB 3: PURCHASES (DEFAULT TODAY, PAGINATED) */}
                    {/* ======================================================== */}
                    {activeTab === "purchases" && (
                      <div className="purchases-tab-content">
                        {/* Date Filter Bar */}
                        <div className="card border-0 bg-light p-3 mb-3" style={{ borderRadius: "12px" }}>
                          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                            {/* Preset Buttons */}
                            <div className="d-flex flex-wrap gap-1 align-items-center">
                              <span className="small text-muted fw-bold me-1">Range:</span>
                              <div className="btn-group btn-group-sm">
                                <button
                                  className={`btn ${purchaseDatePreset === "today" ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => applyDatePreset("today")}
                                >
                                  Today (Default)
                                </button>
                                <button
                                  className={`btn ${purchaseDatePreset === "yesterday" ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => applyDatePreset("yesterday")}
                                >
                                  Yesterday
                                </button>
                                <button
                                  className={`btn ${purchaseDatePreset === "week" ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => applyDatePreset("week")}
                                >
                                  Last 7 Days
                                </button>
                                <button
                                  className={`btn ${purchaseDatePreset === "month" ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => applyDatePreset("month")}
                                >
                                  This Month
                                </button>
                                <button
                                  className={`btn ${purchaseDatePreset === "all" ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => applyDatePreset("all")}
                                >
                                  All Time
                                </button>
                              </div>
                            </div>

                            {/* Custom Date Pickers */}
                            <div className="d-flex align-items-center gap-1">
                              <input
                                type="date"
                                className="form-control form-control-sm"
                                value={fromDate}
                                onChange={(e) => setFromDate(e.target.value)}
                              />
                              <span className="text-muted small">to</span>
                              <input
                                type="date"
                                className="form-control form-control-sm"
                                value={toDate}
                                onChange={(e) => setToDate(e.target.value)}
                              />
                              <button className="btn btn-sm btn-primary" onClick={handleCustomDateSearch}>
                                Apply
                              </button>
                              <button
                                className="btn btn-sm btn-outline-primary rounded-pill px-3 ms-2 text-nowrap shadow-sm"
                                onClick={() => {
                                  setActiveTab("report");
                                  if (!reportData) applyReportPreset("all");
                                }}
                                title="Open full date-range sales & performance report"
                              >
                                <i className="fas fa-file-invoice-dollar me-1"></i> Full Report View ➜
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Search & Category Filter */}
                        <div className="row g-2 mb-3 align-items-center">
                          <div className="col-md-5">
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Search patient name, phone, txn id..."
                              value={purchaseSearchQuery}
                              onChange={(e) => {
                                setPurchaseSearchQuery(e.target.value);
                                setPurchasePage(1);
                              }}
                            />
                          </div>

                          <div className="col-md-4">
                            <div className="btn-group btn-group-sm w-100">
                              <button
                                className={`btn ${purchaseTypeFilter === "all" ? "btn-primary" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPurchaseTypeFilter("all");
                                  fetchPurchases(fromDate, toDate, "all");
                                }}
                              >
                                All Orders
                              </button>
                              <button
                                className={`btn ${purchaseTypeFilter === "normal" ? "btn-primary" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPurchaseTypeFilter("normal");
                                  fetchPurchases(fromDate, toDate, "normal");
                                }}
                              >
                                Normal Only
                              </button>
                              <button
                                className={`btn ${purchaseTypeFilter === "diagnostic" ? "btn-primary" : "btn-outline-secondary"}`}
                                onClick={() => {
                                  setPurchaseTypeFilter("diagnostic");
                                  fetchPurchases(fromDate, toDate, "diagnostic");
                                }}
                              >
                                Diagnostic Only
                              </button>
                            </div>
                          </div>

                          <div className="col-md-3 text-md-end d-flex justify-content-md-end align-items-center gap-2">
                            <span className="small text-muted">Rows:</span>
                            <select
                              className="form-select form-select-sm"
                              style={{ width: "75px" }}
                              value={purchasePerPage}
                              onChange={(e) => {
                                setPurchasePerPage(Number(e.target.value));
                                setPurchasePage(1);
                              }}
                            >
                              <option value={10}>10</option>
                              <option value={20}>20</option>
                              <option value={50}>50</option>
                            </select>
                          </div>
                        </div>

                        {/* Purchases Table */}
                        <div className="table-responsive border rounded-3 bg-white">
                          <table className="table table-hover align-middle mb-0">
                            <thead className="table-light">
                              <tr>
                                <th>Patient Details</th>
                                <th>Package Purchased</th>
                                <th>Category</th>
                                <th>Amount</th>
                                <th>Payment</th>
                                <th>Purchase Date & Time</th>
                                <th>Transaction Ref</th>
                                <th style={{ width: "120px" }} className="text-center">Outdoor Case</th>
                                <th style={{ width: "95px" }} className="text-center">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {paginatedPurchases.length === 0 ? (
                                <tr>
                                  <td colSpan="9" className="text-center py-5 text-muted">
                                    <i className="fas fa-receipt mb-2 text-muted" style={{ fontSize: "2.5rem", opacity: 0.4 }}></i>
                                    <div className="fw-semibold">No purchases recorded for the selected filter</div>
                                    <small>Try choosing "All Time" to review past records</small>
                                  </td>
                                </tr>
                              ) : (
                                paginatedPurchases.map((purchase) => (
                                  <tr key={purchase.id}>
                                    {/* Patient Info */}
                                    <td>
                                      <div className="d-flex align-items-center gap-2">
                                        <div
                                          className="rounded-circle bg-light d-flex align-items-center justify-content-center fw-bold text-primary"
                                          style={{ width: "36px", height: "36px", border: "1px solid #e2e8f0" }}
                                        >
                                          {purchase.patient?.fullName?.charAt(0) || "P"}
                                        </div>
                                        <div>
                                          <div className="fw-bold">{purchase.patient?.fullName || `Patient #${purchase.patientId}`}</div>
                                          {purchase.patient?.mobileNo && (
                                            <a
                                              href={`tel:${purchase.patient.mobileNo}`}
                                              className="text-muted small text-decoration-none"
                                            >
                                              <i className="fa-light fa-phone me-1"></i>
                                              {purchase.patient.mobileNo}
                                            </a>
                                          )}
                                        </div>
                                      </div>
                                    </td>

                                    {/* Package Info */}
                                    <td>
                                      <div className="d-flex align-items-center gap-2">
                                        {purchase.package && (
                                                    <button
                                                      type="button"
                                                      className="pm-thumb-btn"
                                                      onClick={() => openImagePreview(purchase.package)}
                                                      title="View package image"
                                                    >
                                                      {renderPackageThumbnail(purchase.package, 36)}
                                                      <span className="pm-thumb-zoom">
                                                        <i className="fas fa-expand"></i>
                                                      </span>
                                                    </button>
                                                  )}
                                        <div>
                                          <div className="fw-semibold">{purchase.package?.packageName || `Package #${purchase.packageId}`}</div>
                                          {purchase.notes && <div className="text-muted small">{purchase.notes}</div>}
                                        </div>
                                      </div>
                                    </td>

                                    {/* Category */}
                                    <td>
                                      {purchase.package ? (
                                        getPackageTypeBadge(purchase.package)
                                      ) : (
                                        <span className="badge bg-secondary">Package</span>
                                      )}
                                    </td>

                                    {/* Amount Paid */}
                                    <td className="fw-bold text-success fs-6">{formatCurrency(purchase.purchaseAmount)}</td>

                                    {/* Payment Status */}
                                    <td>
                                      <span
                                        className={`badge rounded-pill ${
                                          purchase.paymentStatus === "completed"
                                            ? "bg-success"
                                            : purchase.paymentStatus === "pending"
                                            ? "bg-warning text-dark"
                                            : "bg-danger"
                                        }`}
                                        style={{ padding: "5px 10px", fontSize: "11px" }}
                                      >
                                        ● {purchase.paymentStatus}
                                      </span>
                                    </td>

                                    {/* Date & Time */}
                                    <td>
                                      <div>{new Date(purchase.purchaseDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}</div>
                                      <div className="text-muted small">
                                        {new Date(purchase.purchaseDate).toLocaleTimeString("en-IN", { timeStyle: "short" })}
                                      </div>
                                    </td>

                                    {/* Transaction ID with Copy Button */}
                                    <td>
                                      <div className="d-flex align-items-center gap-1">
                                        <code className="text-dark bg-light px-2 py-1 rounded small">
                                          {purchase.transactionId || "N/A"}
                                        </code>
                                        {purchase.transactionId && (
                                          <button
                                            className="btn btn-sm btn-link p-0 text-muted"
                                            onClick={() => copyToClipboard(purchase.transactionId)}
                                            title="Copy transaction ID"
                                          >
                                            <i className="fa-light fa-copy"></i>
                                          </button>
                                        )}
                                      </div>
                                    </td>

                                    {/* Outdoor Case Entry Link */}
                                    <td className="text-center">
                                      <button
                                        type="button"
                                        className="btn btn-outline-success btn-sm rounded-pill px-2.5 py-0.5 d-inline-flex align-items-center gap-1 shadow-sm fw-semibold"
                                        style={{ fontSize: "11px" }}
                                        onClick={() => handleRedirectToCaseEntry(purchase)}
                                        title="Auto-fill Case Entry as Outdoor Patient with Package Tests"
                                      >
                                        <i className="fa-solid fa-arrow-up-right-from-square"></i> Case Entry
                                      </button>
                                    </td>

                                    {/* Action: Receipt */}
                                    <td className="text-center">
                                      <button
                                        className="btn btn-sm btn-outline-primary rounded-pill px-2 py-1 text-nowrap"
                                        style={{ fontSize: "11px" }}
                                        title="View Booking Receipt & Inclusions"
                                        onClick={() => {
                                          const masterPkg = packages.find((x) => x.id === purchase.packageId);
                                          setSelectedReceiptOrder({
                                            ...purchase,
                                            package: {
                                              ...(purchase.package || {}),
                                              services: purchase.package?.services?.length
                                                ? purchase.package.services
                                                : masterPkg?.services || [],
                                            },
                                          });
                                        }}
                                      >
                                        <i className="fas fa-eye me-1"></i> Receipt
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>

                        {/* Purchases Pagination */}
                        {totalPurchasePages > 1 && (
                          <div className="d-flex flex-wrap justify-content-between align-items-center mt-3 gap-2">
                            <div className="text-muted small">
                              Showing {(purchasePage - 1) * purchasePerPage + 1} to{" "}
                              {Math.min(purchasePage * purchasePerPage, filteredPurchases.length)} of {filteredPurchases.length} purchases
                            </div>
                            <div className="btn-group btn-group-sm">
                              <button
                                className="btn btn-outline-secondary"
                                disabled={purchasePage === 1}
                                onClick={() => setPurchasePage((p) => p - 1)}
                              >
                                &laquo; Prev
                              </button>
                              {[...Array(totalPurchasePages)].map((_, i) => (
                                <button
                                  key={i}
                                  className={`btn ${purchasePage === i + 1 ? "btn-primary" : "btn-outline-secondary"}`}
                                  onClick={() => setPurchasePage(i + 1)}
                                >
                                  {i + 1}
                                </button>
                              ))}
                              <button
                                className="btn btn-outline-secondary"
                                disabled={purchasePage === totalPurchasePages}
                                onClick={() => setPurchasePage((p) => p + 1)}
                              >
                                Next &raquo;
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* ======================================================== */}
                    {/* TAB 4: SUPER PREMIUM DATE-RANGE REPORT GENERATOR */}
                    {/* ======================================================== */}
                    {activeTab === "report" && (
                      <div className="report-tab-content">
                        {/* 1. Top Filter & Search Control Panel */}
                        <div
                          className="card border-0 mb-4 shadow-sm"
                          style={{
                            borderRadius: "16px",
                            background: "linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)",
                            border: "1px solid #e2e8f0",
                          }}
                        >
                          <div className="card-body p-4">
                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3 pb-3 border-bottom">
                              <div>
                                <h5 className="fw-bold mb-1 text-dark d-flex align-items-center gap-2">
                                  <span
                                    className="rounded-circle d-inline-flex align-items-center justify-content-center"
                                    style={{
                                      width: "36px",
                                      height: "36px",
                                      background: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
                                      color: "#fff",
                                    }}
                                  >
                                    <i className="fas fa-file-chart-pie fs-6"></i>
                                  </span>
                                  Date-Range Package Sales & Performance Report
                                </h5>
                                <div className="text-muted small">
                                  Filter by any date period, category, or package to generate executive revenue audits and official printable reports
                                </div>
                              </div>

                              {/* Action Buttons: Print & Export */}
                              <div className="d-flex flex-wrap align-items-center gap-2">
                                <button
                                  className="btn btn-sm rounded-pill px-3 shadow-sm pm-print-btn"
                                  onClick={handlePrintReport}
                                  disabled={reportLoading || !reportData || reportPurchasesList.length === 0}
                                  title="Print official hospital report with letterhead & seal"
                                >
                                  <i className="fas fa-print me-1"></i> Print Official Report
                                </button>
                                <button
                                  className="btn btn-success btn-sm rounded-pill px-3 shadow-sm text-white border-0"
                                  onClick={handleExportCSV}
                                  disabled={reportLoading || !reportData || reportPurchasesList.length === 0}
                                  title="Export filtered records to Excel / CSV"
                                  style={{ background: "linear-gradient(135deg, #059669 0%, #10b981 100%)" }}
                                >
                                  <i className="fas fa-file-excel me-1"></i> Export CSV
                                </button>
                                <button
                                  className="btn btn-outline-secondary btn-sm rounded-pill px-3"
                                  onClick={() =>
                                    fetchReport(
                                      reportFromDate,
                                      reportToDate,
                                      reportCategoryFilter,
                                      reportPackageFilter,
                                      reportPaymentStatusFilter
                                    )
                                  }
                                  disabled={reportLoading}
                                  title="Reload report data"
                                >
                                  <i className={`fas fa-arrows-rotate me-1 ${reportLoading ? "fa-spin" : ""}`}></i> Refresh
                                </button>
                              </div>
                            </div>

                            {/* Date Presets Row */}
                            <div className="row g-3 align-items-center">
                              <div className="col-12 col-xl-7">
                                <div className="d-flex flex-wrap gap-1 align-items-center">
                                  <span className="small text-muted fw-bold me-2">
                                    <i className="fas fa-calendar-days text-primary me-1"></i> Quick Presets:
                                  </span>
                                  <div className="pm-preset-group btn-group btn-group-sm flex-wrap" role="group">
                                    <button
                                      className={`btn ${reportDatePreset === "all" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("all")}
                                    >
                                      <i className="fas fa-infinity me-1"></i> All Time
                                    </button>
                                    <button
                                      className={`btn ${reportDatePreset === "today" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("today")}
                                    >
                                      Today
                                    </button>
                                    <button
                                      className={`btn ${reportDatePreset === "yesterday" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("yesterday")}
                                    >
                                      Yesterday
                                    </button>
                                    <button
                                      className={`btn ${reportDatePreset === "week" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("week")}
                                    >
                                      Last 7 Days
                                    </button>
                                    <button
                                      className={`btn ${reportDatePreset === "month" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("month")}
                                    >
                                      This Month
                                    </button>
                                    <button
                                      className={`btn ${reportDatePreset === "last_month" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("last_month")}
                                    >
                                      Last Month
                                    </button>
                                    <button
                                      className={`btn ${reportDatePreset === "year" ? "btn-primary shadow-sm" : "btn-outline-secondary"}`}
                                      onClick={() => applyReportPreset("year")}
                                    >
                                      This Year
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Custom Date Pickers & Generate Button */}
                              <div className="col-12 col-xl-5">
                                <div className="d-flex align-items-center gap-2 justify-content-xl-end">
                                  <div className="input-group input-group-sm" style={{ maxWidth: "160px" }}>
                                    <span className="input-group-text bg-white small text-muted">From</span>
                                    <input
                                      type="date"
                                      className="form-control"
                                      value={reportFromDate}
                                      onChange={(e) => setReportFromDate(e.target.value)}
                                    />
                                  </div>
                                  <div className="input-group input-group-sm" style={{ maxWidth: "160px" }}>
                                    <span className="input-group-text bg-white small text-muted">To</span>
                                    <input
                                      type="date"
                                      className="form-control"
                                      value={reportToDate}
                                      onChange={(e) => setReportToDate(e.target.value)}
                                    />
                                  </div>
                                  <button
                                    className="btn btn-sm btn-primary px-3 rounded-pill fw-semibold shadow-sm text-nowrap"
                                    onClick={handleCustomReportSearch}
                                    disabled={reportLoading}
                                  >
                                    {reportLoading ? (
                                      <>
                                        <span className="spinner-border spinner-border-sm me-1"></span> Filtering...
                                      </>
                                    ) : (
                                      <>
                                        <i className="fas fa-filter me-1"></i> Filter
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* Filter Dropdowns & Search Row */}
                            <div className="row g-2 mt-2 pt-2 border-top align-items-center">
                              {/* Search */}
                              <div className="col-md-4 col-lg-3">
                                <div className="input-group input-group-sm">
                                  <span className="input-group-text bg-white">
                                    <i className="fa-light fa-search"></i>
                                  </span>
                                  <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Search patient, phone, txn ID..."
                                    value={reportSearchQuery}
                                    onChange={(e) => {
                                      setReportSearchQuery(e.target.value);
                                      setReportPage(1);
                                    }}
                                  />
                                  {reportSearchQuery && (
                                    <button
                                      className="btn btn-outline-secondary"
                                      onClick={() => setReportSearchQuery("")}
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Category Filter */}
                              <div className="col-md-3 col-lg-3">
                                <select
                                  className="form-select form-select-sm"
                                  value={reportCategoryFilter}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setReportCategoryFilter(val);
                                    fetchReport(reportFromDate, reportToDate, val, reportPackageFilter, reportPaymentStatusFilter);
                                  }}
                                >
                                  <option value="all">All Categories (Normal & Diagnostic)</option>
                                  <option value="normal">Normal Health Packages Only</option>
                                  <option value="diagnostic">Diagnostic Packages Only</option>
                                </select>
                              </div>

                              {/* Package Selector */}
                              <div className="col-md-3 col-lg-3">
                                <select
                                  className="form-select form-select-sm"
                                  value={reportPackageFilter}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setReportPackageFilter(val);
                                    fetchReport(reportFromDate, reportToDate, reportCategoryFilter, val, reportPaymentStatusFilter);
                                  }}
                                >
                                  <option value="all">All Packages ({packages.length})</option>
                                  {packages.map((pkg) => (
                                    <option key={pkg.id} value={pkg.id}>
                                      {pkg.packageName} ({formatCurrency(pkg.packagePrice)})
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* Payment Status Filter */}
                              <div className="col-md-2 col-lg-3">
                                <select
                                  className="form-select form-select-sm"
                                  value={reportPaymentStatusFilter}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setReportPaymentStatusFilter(val);
                                    fetchReport(reportFromDate, reportToDate, reportCategoryFilter, reportPackageFilter, val);
                                  }}
                                >
                                  <option value="all">All Payment Statuses</option>
                                  <option value="completed">Completed Only</option>
                                  <option value="pending">Pending Only</option>
                                  <option value="failed">Failed Only</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Loading State or Report Content */}
                        {reportLoading ? (
                          <div className="text-center py-5">
                            <div className="spinner-border text-primary" style={{ width: "3rem", height: "3rem" }}></div>
                            <h6 className="mt-3 text-muted fw-semibold">Generating Executive Date-Range Report...</h6>
                          </div>
                        ) : (
                          <>
                            {/* 2. Active Period Banner */}
                            <div
                              className="pm-glass-period card border-0 mb-4 p-3 shadow-sm text-white"
                              style={{ borderRadius: "18px" }}
                            >
                              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                                <div>
                                  <span className="badge bg-primary px-2 py-1 mb-1 text-uppercase" style={{ fontSize: "10px" }}>
                                    Active Report Period
                                  </span>
                                  <h6 className="fw-bold mb-0 text-white">
                                    {reportFromDate && reportToDate
                                      ? `${new Date(reportFromDate).toLocaleDateString("en-IN", { dateStyle: "medium" })} to ${new Date(reportToDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}`
                                      : reportFromDate
                                      ? `From ${new Date(reportFromDate).toLocaleDateString("en-IN", { dateStyle: "medium" })} onwards`
                                      : reportToDate
                                      ? `Up to ${new Date(reportToDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}`
                                      : "All-Time Lifetime Records (Complete Repository History)"}
                                  </h6>
                                </div>

                                <div className="d-flex flex-wrap gap-2 align-items-center">
                                  <span className="badge bg-white text-dark px-3 py-2 rounded-pill fw-bold shadow-sm">
                                    <i className="fas fa-boxes-stacked text-primary me-1"></i>
                                    {reportSummary.totalPurchases} Orders
                                  </span>
                                  <span className="badge bg-success px-3 py-2 rounded-pill fw-bold shadow-sm">
                                    <i className="fas fa-indian-rupee-sign me-1"></i>
                                    {formatCurrency(reportSummary.totalRevenue)} Gross Revenue
                                  </span>
                                  <span className="badge bg-info text-dark px-3 py-2 rounded-pill fw-bold shadow-sm">
                                    <i className="fas fa-calculator me-1"></i>
                                    AOV: {formatCurrency(reportSummary.avgOrderValue)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* 3. 5 Super Premium Glassmorphic / Gradient Metric KPI Cards */}
                            <div className="row g-3 mb-4">
                              {/* Card 1: Gross Revenue */}
                              <div className="col-xl col-md-6">
                                <div
                                  className="pm-report-kpi card border-0 shadow-sm h-100 position-relative overflow-hidden text-white"
                                  style={{
                                    borderRadius: "16px",
                                    background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
                                    boxShadow: "0 10px 25px -5px rgba(15,23,42,0.3)",
                                  }}
                                >
                                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                                    <div className="d-flex justify-content-between align-items-start">
                                      <div>
                                        <span className="badge bg-white text-primary fw-bold px-2 py-1 mb-2" style={{ fontSize: "10px" }}>
                                          ● PERIOD REVENUE
                                        </span>
                                        <h3 className="fw-bold mb-0 text-white">{formatCurrency(reportSummary.totalRevenue)}</h3>
                                        <div className="small text-white-50 mt-1">Gross Collections</div>
                                      </div>
                                      <div
                                        className="rounded-circle d-flex align-items-center justify-content-center"
                                        style={{ width: "42px", height: "42px", background: "rgba(255,255,255,0.18)" }}
                                      >
                                        <i className="fas fa-wallet text-white fs-5"></i>
                                      </div>
                                    </div>
                                    <div className="mt-2 pt-2 border-top border-white border-opacity-20 small text-white-50">
                                      Avg Order Value: <strong className="text-white">{formatCurrency(reportSummary.avgOrderValue)}</strong>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Card 2: Total Orders */}
                              <div className="col-xl col-md-6">
                                <div
                                  className="pm-report-kpi card border-0 shadow-sm h-100 position-relative overflow-hidden text-white"
                                  style={{
                                    borderRadius: "16px",
                                    background: "linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)",
                                    boxShadow: "0 10px 25px -5px rgba(37,99,235,0.3)",
                                  }}
                                >
                                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                                    <div className="d-flex justify-content-between align-items-start">
                                      <div>
                                        <span className="badge bg-white text-primary fw-bold px-2 py-1 mb-2" style={{ fontSize: "10px" }}>
                                          ● PACKAGES BOUGHT
                                        </span>
                                        <h3 className="fw-bold mb-0 text-white display-7">{reportSummary.totalPurchases}</h3>
                                        <div className="small text-white-50 mt-1">Bookings in Range</div>
                                      </div>
                                      <div
                                        className="rounded-circle d-flex align-items-center justify-content-center"
                                        style={{ width: "42px", height: "42px", background: "rgba(255,255,255,0.18)" }}
                                      >
                                        <i className="fas fa-boxes-stacked text-white fs-5"></i>
                                      </div>
                                    </div>
                                    <div className="mt-2 pt-2 border-top border-white border-opacity-20 small text-white-50">
                                      <strong className="text-white">{reportSummary.completedCount} Completed</strong> • {reportSummary.pendingCount} Pending
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Card 3: Diagnostic Packages */}
                              <div className="col-xl col-md-6">
                                <div
                                  className="pm-report-kpi card border-0 shadow-sm h-100 position-relative overflow-hidden text-white"
                                  style={{
                                    borderRadius: "16px",
                                    background: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)",
                                    boxShadow: "0 10px 25px -5px rgba(124,58,237,0.3)",
                                  }}
                                >
                                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                                    <div className="d-flex justify-content-between align-items-start">
                                      <div>
                                        <span className="badge bg-white text-purple fw-bold px-2 py-1 mb-2" style={{ color: "#7c3aed", fontSize: "10px" }}>
                                          ● DIAGNOSTIC TESTS
                                        </span>
                                        <h3 className="fw-bold mb-0 text-white">{reportSummary.diagnosticPurchases}</h3>
                                        <div className="small text-white-50 mt-1">Diagnostic Bundles</div>
                                      </div>
                                      <div
                                        className="rounded-circle d-flex align-items-center justify-content-center"
                                        style={{ width: "42px", height: "42px", background: "rgba(255,255,255,0.18)" }}
                                      >
                                        <i className="fas fa-microscope text-white fs-5"></i>
                                      </div>
                                    </div>
                                    <div className="mt-2 pt-2 border-top border-white border-opacity-20 small text-white-50">
                                      Revenue: <strong className="text-white">{formatCurrency(reportSummary.diagnosticRevenue)}</strong>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Card 4: Normal Health Packages */}
                              <div className="col-xl col-md-6">
                                <div
                                  className="pm-report-kpi card border-0 shadow-sm h-100 position-relative overflow-hidden text-white"
                                  style={{
                                    borderRadius: "16px",
                                    background: "linear-gradient(135deg, #0369a1 0%, #0284c7 100%)",
                                    boxShadow: "0 10px 25px -5px rgba(2,132,199,0.3)",
                                  }}
                                >
                                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                                    <div className="d-flex justify-content-between align-items-start">
                                      <div>
                                        <span className="badge bg-white text-info fw-bold px-2 py-1 mb-2" style={{ color: "#0284c7", fontSize: "10px" }}>
                                          ● NORMAL PACKAGES
                                        </span>
                                        <h3 className="fw-bold mb-0 text-white">{reportSummary.normalPurchases}</h3>
                                        <div className="small text-white-50 mt-1">General Health Checkups</div>
                                      </div>
                                      <div
                                        className="rounded-circle d-flex align-items-center justify-content-center"
                                        style={{ width: "42px", height: "42px", background: "rgba(255,255,255,0.18)" }}
                                      >
                                        <i className="fas fa-heart-pulse text-white fs-5"></i>
                                      </div>
                                    </div>
                                    <div className="mt-2 pt-2 border-top border-white border-opacity-20 small text-white-50">
                                      Revenue: <strong className="text-white">{formatCurrency(reportSummary.normalRevenue)}</strong>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Card 5: Payment Success Rate */}
                              <div className="col-xl col-md-12">
                                <div
                                  className="pm-report-kpi card border-0 shadow-sm h-100 position-relative overflow-hidden text-white"
                                  style={{
                                    borderRadius: "16px",
                                    background: "linear-gradient(135deg, #047857 0%, #10b981 100%)",
                                    boxShadow: "0 10px 25px -5px rgba(16,185,129,0.3)",
                                  }}
                                >
                                  <div className="card-body p-3 d-flex flex-column justify-content-between position-relative" style={{ zIndex: 1 }}>
                                    <div className="d-flex justify-content-between align-items-start">
                                      <div>
                                        <span className="badge bg-white text-success fw-bold px-2 py-1 mb-2" style={{ color: "#059669", fontSize: "10px" }}>
                                          ● SETTLEMENT RATE
                                        </span>
                                        <h3 className="fw-bold mb-0 text-white">
                                          {reportTotalCount > 0 ? Math.round((reportSummary.completedCount / reportTotalCount) * 100) : 100}%
                                        </h3>
                                        <div className="small text-white-50 mt-1">Payment Success</div>
                                      </div>
                                      <div
                                        className="rounded-circle d-flex align-items-center justify-content-center"
                                        style={{ width: "42px", height: "42px", background: "rgba(255,255,255,0.18)" }}
                                      >
                                        <i className="fas fa-shield-check text-white fs-5"></i>
                                      </div>
                                    </div>
                                    <div className="mt-2 pt-2 border-top border-white border-opacity-20 small text-white-50">
                                      <strong className="text-white">Razorpay & Online Gateways</strong>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* 4. Sales Distribution Proportions Visual Bar */}
                            <div
                              className="card border-0 mb-4 p-4 shadow-sm"
                              style={{
                                borderRadius: "16px",
                                background: "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
                                border: "1px solid #e2e8f0",
                              }}
                            >
                              <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                                <div>
                                  <h6 className="fw-bold mb-1 text-dark">
                                    <i className="fas fa-chart-pie text-primary me-2"></i>
                                    Diagnostic vs Normal Package Sales Ratio in Selected Period
                                  </h6>
                                  <div className="text-muted small">
                                    Proportional visual breakdown of packages sold across this date range
                                  </div>
                                </div>
                                <span className="badge bg-primary px-3 py-2 rounded-pill fs-6">
                                  {reportTotalCount} Total Orders
                                </span>
                              </div>

                              <div className="progress mb-3" style={{ height: "14px", borderRadius: "10px", backgroundColor: "#e2e8f0" }}>
                                <div
                                  className="progress-bar"
                                  role="progressbar"
                                  style={{
                                    width: `${reportTotalCount > 0 ? reportDiagRatio : 50}%`,
                                    backgroundColor: "#7c3aed",
                                    borderRadius: "10px 0 0 10px",
                                  }}
                                  title={`Diagnostic: ${reportDiagRatio}%`}
                                ></div>
                                <div
                                  className="progress-bar"
                                  role="progressbar"
                                  style={{
                                    width: `${reportTotalCount > 0 ? reportNormalRatio : 50}%`,
                                    backgroundColor: "#0284c7",
                                    borderRadius: "0 10px 10px 0",
                                  }}
                                  title={`Normal: ${reportNormalRatio}%`}
                                ></div>
                              </div>

                              <div className="row g-3">
                                <div className="col-md-6">
                                  <div className="p-3 bg-white rounded-3 shadow-sm border-start border-4" style={{ borderColor: "#7c3aed" }}>
                                    <div className="d-flex justify-content-between align-items-center">
                                      <div>
                                        <div className="text-muted small fw-semibold">Diagnostic Share</div>
                                        <h5 className="fw-bold mb-0" style={{ color: "#7c3aed" }}>
                                          {reportDiagCount} Sold ({reportDiagRatio}%)
                                        </h5>
                                      </div>
                                      <div className="text-end">
                                        <div className="small text-muted">Period Revenue</div>
                                        <strong className="fs-6">{formatCurrency(reportSummary.diagnosticRevenue)}</strong>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="col-md-6">
                                  <div className="p-3 bg-white rounded-3 shadow-sm border-start border-4" style={{ borderColor: "#0284c7" }}>
                                    <div className="d-flex justify-content-between align-items-center">
                                      <div>
                                        <div className="text-muted small fw-semibold">Normal Health Share</div>
                                        <h5 className="fw-bold mb-0" style={{ color: "#0284c7" }}>
                                          {reportNormalCount} Sold ({reportNormalRatio}%)
                                        </h5>
                                      </div>
                                      <div className="text-end">
                                        <div className="small text-muted">Period Revenue</div>
                                        <strong className="fs-6">{formatCurrency(reportSummary.normalRevenue)}</strong>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* 5. Package-Wise Performance Summary Matrix for Date Range */}
                            <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: "16px" }}>
                              <div className="card-header bg-white border-0 py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                                <div>
                                  <h6 className="fw-bold mb-0 text-dark">
                                    <i className="fas fa-trophy text-warning me-2"></i>
                                    Package Sales & Revenue Matrix (Ranked by Revenue in Period)
                                  </h6>
                                  <small className="text-muted">Breakdown of each package's sales contribution in the selected date range</small>
                                </div>
                                <span className="badge bg-light text-dark border px-3 py-1 rounded-pill small">
                                  {(reportData?.packageBreakdown || []).length} Packages with Orders
                                </span>
                              </div>

                              <div className="card-body p-0">
                                <div className="table-responsive">
                                  <table className="pm-report-table table table-hover align-middle mb-0">
                                    <thead className="table-light">
                                      <tr>
                                        <th style={{ width: "50px" }}>Rank</th>
                                        <th style={{ width: "65px" }}>Image</th>
                                        <th>Package Name</th>
                                        <th>Category</th>
                                        <th>Unit Price</th>
                                        <th className="text-center">Orders in Range</th>
                                        <th className="text-end">Revenue in Range</th>
                                        <th style={{ width: "160px" }}>Contribution Share</th>
                                        <th className="text-center">Included Tests</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(!reportData?.packageBreakdown || reportData.packageBreakdown.length === 0) ? (
                                        <tr>
                                          <td colSpan="9" className="text-center py-4 text-muted">
                                            No package sales recorded for the selected date range
                                          </td>
                                        </tr>
                                      ) : (
                                        reportData.packageBreakdown.map((pkg, idx) => {
                                          const share =
                                            reportSummary.totalRevenue > 0
                                              ? Math.round(((Number(pkg.revenue) || 0) / reportSummary.totalRevenue) * 100)
                                              : 0;
                                          return (
                                            <tr key={pkg.id}>
                                              <td className="text-muted fw-bold">
                                                <span
                                                  className="badge rounded-pill"
                                                  style={{
                                                    backgroundColor: idx === 0 ? "#f59e0b" : idx === 1 ? "#94a3b8" : idx === 2 ? "#b45309" : "#e2e8f0",
                                                    color: idx < 3 ? "#fff" : "#475569",
                                                    fontSize: "11px",
                                                    padding: "4px 8px",
                                                  }}
                                                >
                                                  #{idx + 1}
                                                </span>
                                              </td>
                                              <td>
                                          <button
                                            type="button"
                                            className="pm-thumb-btn"
                                            onClick={() => openImagePreview(pkg)}
                                            title="View package image"
                                          >
                                            {renderPackageThumbnail(pkg, 42)}
                                            <span className="pm-thumb-zoom">
                                              <i className="fas fa-expand"></i>
                                            </span>
                                          </button>
                                        </td>
                                              <td>
                                                <div className="fw-bold">{pkg.packageName}</div>
                                                <div className="text-muted small">Package ID: #{pkg.id}</div>
                                              </td>
                                              <td>{getPackageTypeBadge(pkg)}</td>
                                              <td className="fw-semibold">{formatCurrency(pkg.packagePrice)}</td>
                                              <td className="text-center">
                                                <span className="badge bg-primary rounded-pill px-3 py-1 fs-6">
                                                  {pkg.purchasesCount || 0}
                                                </span>
                                              </td>
                                              <td className="text-end fw-bold text-success fs-6">
                                                {formatCurrency(pkg.revenue)}
                                              </td>
                                              <td>
                                                <div className="d-flex align-items-center gap-2">
                                                  <div className="progress flex-grow-1" style={{ height: "7px", borderRadius: "4px" }}>
                                                    <div
                                                      className="progress-bar bg-success"
                                                      role="progressbar"
                                                      style={{ width: `${share}%` }}
                                                    ></div>
                                                  </div>
                                                  <span className="small text-muted fw-bold">{share}%</span>
                                                </div>
                                              </td>
                                              <td className="text-center">
                                                <span className="badge bg-light text-dark border">
                                                  {pkg.services?.length || 0} Tests
                                                </span>
                                              </td>
                                            </tr>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </div>

                            {/* 6. Comprehensive Itemized Patient Purchase Ledger */}
                            <div className="card border-0 shadow-sm" style={{ borderRadius: "16px" }}>
                              <div className="card-header bg-white border-0 py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                                <div>
                                  <h6 className="fw-bold mb-0 text-dark">
                                    <i className="fas fa-list-check text-primary me-2"></i>
                                    Itemized Patient Booking Audit Ledger (Full Details)
                                  </h6>
                                  <small className="text-muted">Complete patient, package, tests and transaction log for this period</small>
                                </div>

                                <div className="d-flex align-items-center gap-3">
                                  <span className="badge bg-primary rounded-pill px-3 py-2">
                                    {filteredReportPurchases.length} Records Found
                                  </span>
                                  <div className="d-flex align-items-center gap-2">
                                    <span className="small text-muted">Rows:</span>
                                    <select
                                      className="form-select form-select-sm"
                                      style={{ width: "75px" }}
                                      value={reportPerPage}
                                      onChange={(e) => {
                                        setReportPerPage(Number(e.target.value));
                                        setReportPage(1);
                                      }}
                                    >
                                      <option value={10}>10</option>
                                      <option value={25}>25</option>
                                      <option value={50}>50</option>
                                      <option value={100}>100</option>
                                    </select>
                                  </div>
                                </div>
                              </div>

                              <div className="card-body p-0">
                                <div className="table-responsive">
                                  <table className="pm-ledger-table pm-report-table table table-hover align-middle mb-0">
                                    <thead className="table-light">
                                      <tr>
                                        <th style={{ width: "40px" }}>#</th>
                                        <th>Booking Date & Time</th>
                                        <th>Patient Details</th>
                                        <th>Package Name</th>
                                        <th>Category</th>
                                        <th>Included Tests</th>
                                        <th>Amount</th>
                                        <th>Payment</th>
                                        <th>Status</th>
                                        <th>Transaction ID</th>
                                        <th className="text-center">Action</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {paginatedReportPurchases.length === 0 ? (
                                        <tr>
                                          <td colSpan="11" className="text-center py-5 text-muted">
                                            <i className="fas fa-receipt mb-2 text-muted" style={{ fontSize: "2.5rem", opacity: 0.4 }}></i>
                                            <div className="fw-semibold">No bookings found for the selected criteria</div>
                                            <small>Try selecting "🌟 All Time" to see all patient orders</small>
                                          </td>
                                        </tr>
                                      ) : (
                                        paginatedReportPurchases.map((purchase, idx) => {
                                          const tests = purchase.package?.services || [];
                                          return (
                                            <tr key={purchase.id}>
                                              <td className="text-muted small">
                                                {(reportPage - 1) * reportPerPage + idx + 1}
                                              </td>

                                              {/* Date & Time */}
                                              <td>
                                                <div className="fw-semibold text-dark">
                                                  {new Date(purchase.purchaseDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                                                </div>
                                                <div className="text-muted small">
                                                  <i className="fa-light fa-clock me-1"></i>
                                                  {new Date(purchase.purchaseDate).toLocaleTimeString("en-IN", { timeStyle: "short" })}
                                                </div>
                                              </td>

                                              {/* Patient Details */}
                                              <td>
                                                <div className="d-flex align-items-center gap-2">
                                                  <div
                                                    className="rounded-circle bg-light d-flex align-items-center justify-content-center fw-bold text-primary"
                                                    style={{ width: "36px", height: "36px", border: "1px solid #e2e8f0" }}
                                                  >
                                                    {purchase.patient?.fullName?.charAt(0) || "P"}
                                                  </div>
                                                  <div>
                                                    <div className="fw-bold">{purchase.patient?.fullName || `Patient #${purchase.patientId}`}</div>
                                                    {purchase.patient?.mobileNo && (
                                                      <a
                                                        href={`tel:${purchase.patient.mobileNo}`}
                                                        className="text-muted small text-decoration-none"
                                                      >
                                                        <i className="fa-light fa-phone me-1"></i>
                                                        {purchase.patient.mobileNo}
                                                      </a>
                                                    )}
                                                  </div>
                                                </div>
                                              </td>

                                              {/* Package */}
                                              <td>
                                                <div className="d-flex align-items-center gap-2">
                                                  {purchase.package && (
                                                    <button
                                                      type="button"
                                                      className="pm-thumb-btn"
                                                      onClick={() => openImagePreview(purchase.package)}
                                                      title="View package image"
                                                    >
                                                      {renderPackageThumbnail(purchase.package, 36)}
                                                      <span className="pm-thumb-zoom">
                                                        <i className="fas fa-expand"></i>
                                                      </span>
                                                    </button>
                                                  )}
                                                  <div>
                                                    <div className="fw-semibold text-dark">
                                                      {purchase.package?.packageName || `Package #${purchase.packageId}`}
                                                    </div>
                                                    <div className="text-muted small">ID: #{purchase.packageId}</div>
                                                  </div>
                                                </div>
                                              </td>

                                              {/* Category */}
                                              <td>
                                                {purchase.package ? (
                                                  getPackageTypeBadge(purchase.package)
                                                ) : (
                                                  <span className="badge bg-secondary">Package</span>
                                                )}
                                              </td>

                                              {/* Tests Included Preview */}
                                              <td>
                                                {tests.length > 0 ? (
                                                  <div className="d-flex flex-wrap gap-1" style={{ maxWidth: "220px" }}>
                                                    {tests.slice(0, 2).map((t, i) => (
                                                      <span
                                                        key={i}
                                                        className="badge bg-light text-dark border"
                                                        style={{ fontSize: "10px" }}
                                                      >
                                                        {t.serviceName}
                                                      </span>
                                                    ))}
                                                    {tests.length > 2 && (
                                                      <span
                                                        className="badge bg-primary-subtle text-primary border"
                                                        style={{ fontSize: "10px" }}
                                                        title={tests.map((t) => t.serviceName).join(", ")}
                                                      >
                                                        +{tests.length - 2} more
                                                      </span>
                                                    )}
                                                  </div>
                                                ) : (
                                                  <span className="text-muted small fst-italic">Standard Tests</span>
                                                )}
                                              </td>

                                              {/* Amount */}
                                              <td className="fw-bold text-success fs-6">
                                                {formatCurrency(purchase.purchaseAmount)}
                                              </td>

                                              {/* Payment Mode */}
                                              <td>
                                                <span className="badge bg-light text-dark border text-uppercase" style={{ fontSize: "11px" }}>
                                                  {purchase.paymentMethod || "online"}
                                                </span>
                                              </td>

                                              {/* Payment Status */}
                                              <td>
                                                <span
                                                  className={`badge rounded-pill ${
                                                    purchase.paymentStatus === "completed"
                                                      ? "bg-success"
                                                      : purchase.paymentStatus === "pending"
                                                      ? "bg-warning text-dark"
                                                      : "bg-danger"
                                                  }`}
                                                  style={{ padding: "5px 10px", fontSize: "11px" }}
                                                >
                                                  ● {purchase.paymentStatus}
                                                </span>
                                              </td>

                                              {/* Txn ID */}
                                              <td>
                                                <div className="d-flex align-items-center gap-1">
                                                  <code className="text-dark bg-light px-2 py-1 rounded small">
                                                    {purchase.transactionId || "N/A"}
                                                  </code>
                                                  {purchase.transactionId && (
                                                    <button
                                                      className="btn btn-sm btn-link p-0 text-muted"
                                                      onClick={() => copyToClipboard(purchase.transactionId)}
                                                      title="Copy transaction ID"
                                                    >
                                                      <i className="fa-light fa-copy"></i>
                                                    </button>
                                                  )}
                                                </div>
                                              </td>

                                              {/* Outdoor Case Entry & Receipt */}
                                              <td className="text-center">
                                                <div className="d-flex align-items-center justify-content-center gap-1">
                                                  <button
                                                    type="button"
                                                    className="btn btn-sm pm-mini-btn pm-mini-success rounded-pill d-inline-flex align-items-center gap-1 fw-semibold"
                                                    style={{ fontSize: "11px" }}
                                                    onClick={() => handleRedirectToCaseEntry(purchase)}
                                                    title="Auto-fill Case Entry as Outdoor Patient with Package Tests"
                                                  >
                                                    <i className="fa-solid fa-arrow-up-right-from-square"></i> Case Entry
                                                  </button>
                                                  <button
                                                    className="btn btn-sm pm-mini-btn pm-mini-primary rounded-pill text-nowrap"
                                                    onClick={() => setSelectedReceiptOrder(purchase)}
                                                    title="View Full Booking Invoice & Receipt"
                                                  >
                                                    <i className="fas fa-eye me-1"></i> View Receipt
                                                  </button>
                                                </div>
                                              </td>
                                            </tr>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>

                                {/* Pagination Controls */}
                                {totalReportPages > 1 && (
                                  <div className="d-flex flex-wrap justify-content-between align-items-center p-3 border-top gap-2">
                                    <div className="text-muted small">
                                      Showing {(reportPage - 1) * reportPerPage + 1} to{" "}
                                      {Math.min(reportPage * reportPerPage, filteredReportPurchases.length)} of {filteredReportPurchases.length} bookings
                                    </div>
                                    <div className="btn-group btn-group-sm">
                                      <button
                                        className="btn btn-outline-secondary"
                                        disabled={reportPage === 1}
                                        onClick={() => setReportPage((p) => p - 1)}
                                      >
                                        &laquo; Prev
                                      </button>
                                      {[...Array(totalReportPages)].map((_, i) => (
                                        <button
                                          key={i}
                                          className={`btn ${reportPage === i + 1 ? "btn-primary" : "btn-outline-secondary"}`}
                                          onClick={() => setReportPage(i + 1)}
                                        >
                                          {i + 1}
                                        </button>
                                      ))}
                                      <button
                                        className="btn btn-outline-secondary"
                                        disabled={reportPage === totalReportPages}
                                        onClick={() => setReportPage((p) => p + 1)}
                                      >
                                        Next &raquo;
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ======================================================== */}
        {/* RIGHT SIDEBAR DRAWER (FAST ADD / EDIT + INSTANT COMPRESSOR) */}
        {/* ======================================================== */}
        {drawerOpen && (
          <>
            <div className="modal-backdrop fade show" onClick={() => setDrawerOpen(false)} style={{ zIndex: 9998 }}></div>

            <div className="pm-modal-card" role="dialog" aria-modal="true">
              <div className="pm-modal-head">
                <span className="pm-modal-icon">
                  <i className={editingPackage ? "fa-solid fa-pen-to-square" : "fa-solid fa-box-open"}></i>
                </span>
                <div className="pm-modal-title-wrap">
                  <h5>{editingPackage ? "Edit Package" : "Create Health Package"}</h5>
                  <small>Uploads directly to Cloudinary CDN</small>
                </div>
                <button
                  type="button"
                  className="pm-modal-close"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close"
                >
                  <i className="fa-light fa-xmark"></i>
                </button>
              </div>

              <div className="pm-modal-body" ref={drawerRef}>
                <form onSubmit={handleSave}>
                      {/* Package Type Selector */}
                      <div className="mb-3 p-3 rounded-3 bg-light border">
                        <label className="form-label fw-bold mb-2">Package Category *</label>
                        <div className="d-flex gap-4">
                          <div className="form-check">
                            <input
                              className="form-check-input"
                              type="radio"
                              name="packageTypeRadio"
                              id="pkgTypeNormal"
                              checked={formData.packageType === "normal"}
                              onChange={() => setFormData({ ...formData, packageType: "normal", isDiagnostic: 0 })}
                            />
                            <label className="form-check-label fw-semibold" htmlFor="pkgTypeNormal" style={{ cursor: "pointer" }}>
                              <i className="fas fa-heart-pulse text-info me-1"></i> Normal Package
                              <div className="text-muted small fw-normal">e.g. Full Body, Senior Citizen</div>
                            </label>
                          </div>
                          <div className="form-check">
                            <input
                              className="form-check-input"
                              type="radio"
                              name="packageTypeRadio"
                              id="pkgTypeDiagnostic"
                              checked={formData.packageType === "diagnostic"}
                              onChange={() => setFormData({ ...formData, packageType: "diagnostic", isDiagnostic: 1 })}
                            />
                            <label className="form-check-label fw-semibold" htmlFor="pkgTypeDiagnostic" style={{ cursor: "pointer" }}>
                              <i className="fas fa-microscope text-purple me-1" style={{ color: "#7c3aed" }}></i> Diagnostic Package
                              <div className="text-muted small fw-normal">e.g. KFT, CBC, Lipid Profile</div>
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Package Name & Price */}
                      <div className="row g-3 mb-3">
                        <div className="col-md-7">
                          <label className="form-label fw-semibold">Package Name *</label>
                          <input
                            type="text"
                            className="form-control"
                            required
                            placeholder={formData.packageType === "diagnostic" ? "e.g. Lipid Profile Package" : "e.g. Executive Full Body Checkup"}
                            value={formData.packageName}
                            onChange={(e) => setFormData({ ...formData, packageName: e.target.value })}
                          />
                        </div>

                        <div className="col-md-5">
                          <label className="form-label fw-semibold">Price (₹) *</label>
                          <input
                            type="number"
                            step="0.01"
                            className="form-control"
                            required
                            placeholder="0.00"
                            value={formData.packagePrice}
                            onChange={(e) => setFormData({ ...formData, packagePrice: e.target.value })}
                          />
                        </div>
                      </div>

                      {/* Description */}
                      <div className="mb-3">
                        <label className="form-label fw-semibold">Description</label>
                        <textarea
                          className="form-control"
                          rows="3"
                          placeholder="Fasting instructions, doctor notes, package inclusions..."
                          value={formData.packageDescription}
                          onChange={(e) => setFormData({ ...formData, packageDescription: e.target.value })}
                        ></textarea>
                      </div>

                      {/* Active Status Switch */}
                      <div className="mb-3 p-3 bg-light rounded-3 border">
                        <div className="form-check form-switch m-0">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            id="drawerActiveSwitch"
                            checked={Boolean(formData.isActive)}
                            onChange={(e) => setFormData({ ...formData, isActive: e.target.checked ? 1 : 0 })}
                            style={{ cursor: "pointer" }}
                          />
                          <label className="form-check-label fw-semibold ms-2" htmlFor="drawerActiveSwitch" style={{ cursor: "pointer" }}>
                            Package is Active (Visible & Bookable in Patient Mobile App)
                          </label>
                        </div>
                      </div>

                      {/* Image Upload with Client-Side Auto Compression */}
                      <div className="mb-3 p-3 bg-light rounded-3 border">
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <label className="form-label fw-semibold mb-0">
                            <i className="fa-light fa-cloud-arrow-up text-primary me-1"></i>
                            Package Image (Cloudinary CDN)
                          </label>
                          {imageCompressing && (
                            <span className="badge bg-warning text-dark small">
                              <span className="spinner-border spinner-border-sm me-1"></span> Optimizing image...
                            </span>
                          )}
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          className="form-control"
                          onChange={handleImageChange}
                          disabled={imageCompressing}
                        />
                        <div className="small text-muted mt-1">
                          Auto-compressed client-side for lightning-fast Cloudinary upload (&lt; 200 KB).
                        </div>

                        {/* Image Preview */}
                        {imagePreview && (
                          <div className="mt-3 p-2 bg-white rounded-3 border d-flex align-items-center gap-3">
                            <img
                              src={imagePreview}
                              alt="Package preview"
                              style={{ width: 90, height: 65, objectFit: "cover", borderRadius: 8 }}
                              onError={(e) => (e.currentTarget.style.display = "none")}
                            />
                            <div className="small">
                              {selectedImage ? (
                                <>
                                  <div className="text-success fw-bold">
                                    <i className="fas fa-check-circle me-1"></i> Ready to upload
                                  </div>
                                  {imageSizeInfo && (
                                    <div className="text-muted">
                                      Compressed: <strong>{imageSizeInfo.compressed}</strong> (was {imageSizeInfo.original})
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="text-muted">Current Saved Image</div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Included Tests / Services List */}
                      <div className="mb-4">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <label className="form-label mb-0 fw-semibold">
                            {formData.packageType === "diagnostic" ? "Diagnostic Tests Included *" : "Services Included *"}
                          </label>
                          <button type="button" className="btn btn-sm btn-outline-primary" onClick={addService}>
                            <i className="fas fa-plus me-1"></i> {formData.packageType === "diagnostic" ? "Custom Test" : "Add Item"}
                          </button>
                        </div>

                        {formData.packageType === "diagnostic" && (
                          <div className="pm-test-picker mb-3">
                            <div className="pm-test-picker-input">
                              <i className="fa-light fa-vial" />
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Type to search test master (e.g. CBC, Lipid, Thyroid)…"
                                value={testPickerQuery}
                                onChange={(e) => searchPackageTests(e.target.value)}
                                onFocus={() => {
                                  if (testPickerResults.length > 0) setTestPickerOpen(true);
                                }}
                              />
                              {testPickerLoading && (
                                <span className="spinner-border spinner-border-sm text-primary" />
                              )}
                            </div>
                            {testPickerOpen && (
                              <div className="pm-test-picker-dropdown">
                                {testPickerLoading && testPickerResults.length === 0 ? (
                                  <div className="pm-test-picker-empty">Searching tests…</div>
                                ) : testPickerResults.length === 0 ? (
                                  <div className="pm-test-picker-empty">No matching test found</div>
                                ) : (
                                  testPickerResults.map((t) => (
                                    <button
                                      type="button"
                                      key={t.TestId}
                                      className="pm-test-picker-item"
                                      onClick={() => addDiagnosticTest(t)}
                                    >
                                      <span className="pm-test-picker-name">{t.Test}</span>
                                      <span className="pm-test-picker-meta">
                                        {t.TestCode ? <em>{t.TestCode}</em> : null}
                                        {t.Rate ? (
                                          <b>₹{Number(t.Rate).toLocaleString("en-IN")}</b>
                                        ) : null}
                                        <i className="fas fa-plus" />
                                      </span>
                                    </button>
                                  ))
                                )}
                              </div>
                            )}
                            <div className="small text-muted mt-1">
                              Pick from the test master — the test is added to the package immediately.
                            </div>
                          </div>
                        )}

                        {formData.services.map((service, idx) => (
                          <div key={idx} className="border rounded-3 p-2 mb-2 bg-light">
                            <div className="row g-2 align-items-center">
                              <div className="col-5">
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  placeholder={formData.packageType === "diagnostic" ? "Test Name (e.g. CBC)" : "Service Name"}
                                  required
                                  value={service.serviceName}
                                  onChange={(e) => updateService(idx, "serviceName", e.target.value)}
                                />
                              </div>
                              <div className="col-6">
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  placeholder="Note / parameter count (optional)"
                                  value={service.serviceDescription}
                                  onChange={(e) => updateService(idx, "serviceDescription", e.target.value)}
                                />
                              </div>
                              <div className="col-1 text-end">
                                {formData.services.length > 1 && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger p-1"
                                    onClick={() => removeService(idx)}
                                    title="Remove item"
                                  >
                                    <i className="fas fa-trash" style={{ fontSize: "12px" }}></i>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Form Actions */}
                      <div className="pm-modal-actions d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-secondary w-50"
                          onClick={() => setDrawerOpen(false)}
                          disabled={saving}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-primary w-50" disabled={saving || imageCompressing}>
                          {saving ? (
                            <>
                              <span className="spinner-border spinner-border-sm me-2"></span>
                              Uploading...
                            </>
                          ) : editingPackage ? (
                            "Update Package"
                          ) : (
                            "Create Package"
                          )}
                        </button>
                      </div>
                </form>
              </div>
            </div>
          </>
        )}
        {/* ======================================================== */}
        {/* MODAL: SINGLE ORDER MONEY RECEIPT & INVOICE */}
        {/* ======================================================== */}
        {selectedReceiptOrder && (
          <>
            <div
              className="modal-backdrop fade show"
              onClick={() => setSelectedReceiptOrder(null)}
              style={{ zIndex: 10000 }}
            ></div>
            <div
              className="modal fade show d-block"
              tabIndex="-1"
              style={{ zIndex: 10001 }}
            >
              <div className="modal-dialog modal-dialog-centered modal-lg">
                <div className="modal-content shadow-lg border-0" style={{ borderRadius: "16px" }}>
                  <div
                    className="modal-header border-0 text-white p-4"
                    style={{
                      background: "linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)",
                      borderTopLeftRadius: "16px",
                      borderTopRightRadius: "16px",
                    }}
                  >
                    <div>
                      <span className="badge bg-white text-primary px-2 py-1 mb-1 fw-bold text-uppercase" style={{ fontSize: "10px" }}>
                        Official Booking Receipt
                      </span>
                      <h5 className="modal-title fw-bold text-white mb-0">
                        Package Purchase Receipt #{selectedReceiptOrder.id}
                      </h5>
                    </div>
                    <button
                      type="button"
                      className="btn-close btn-close-white"
                      onClick={() => setSelectedReceiptOrder(null)}
                    ></button>
                  </div>

                  <div className="modal-body p-4">
                    {/* Patient & Booking Metadata */}
                    <div className="row g-3 mb-4">
                      <div className="col-md-6">
                        <div className="p-3 bg-light rounded-3 border h-100">
                          <div className="small text-muted fw-bold text-uppercase mb-2">Patient Information</div>
                          <div className="fw-bold fs-6 text-dark">{selectedReceiptOrder.patient?.fullName || `Patient #${selectedReceiptOrder.patientId}`}</div>
                          {selectedReceiptOrder.patient?.mobileNo && (
                            <div className="text-muted small mt-1">
                              <i className="fa-light fa-phone me-1"></i> {selectedReceiptOrder.patient.mobileNo}
                            </div>
                          )}
                          {selectedReceiptOrder.patient?.email && (
                            <div className="text-muted small">
                              <i className="fa-light fa-envelope me-1"></i> {selectedReceiptOrder.patient.email}
                            </div>
                          )}
                          <div className="small text-muted mt-2">
                            Patient ID: <strong>#PID-{selectedReceiptOrder.patientId}</strong>
                          </div>
                        </div>
                      </div>

                      <div className="col-md-6">
                        <div className="p-3 bg-light rounded-3 border h-100">
                          <div className="small text-muted fw-bold text-uppercase mb-2">Booking & Payment Details</div>
                          <div className="small">
                            Date: <strong>{new Date(selectedReceiptOrder.purchaseDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}</strong> at{" "}
                            <strong>{new Date(selectedReceiptOrder.purchaseDate).toLocaleTimeString("en-IN", { timeStyle: "short" })}</strong>
                          </div>
                          <div className="small mt-1">
                            Payment Method: <span className="badge bg-secondary text-uppercase">{selectedReceiptOrder.paymentMethod || "online"}</span>
                          </div>
                          <div className="small mt-1">
                            Status:{" "}
                            <span
                              className={`badge ${selectedReceiptOrder.paymentStatus === "completed" ? "bg-success" : "bg-warning text-dark"}`}
                            >
                              ● {selectedReceiptOrder.paymentStatus}
                            </span>
                          </div>
                          <div className="small mt-1 text-truncate">
                            Txn Ref: <code>{selectedReceiptOrder.transactionId || "N/A"}</code>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Package Overview */}
                    <div className="p-3 bg-white border rounded-3 mb-4 shadow-sm">
                      <div className="d-flex align-items-center gap-3">
                        {selectedReceiptOrder.package && renderPackageThumbnail(selectedReceiptOrder.package, 48)}
                        <div className="flex-grow-1">
                          <div className="d-flex align-items-center gap-2">
                            <h6 className="fw-bold mb-0 text-dark">
                              {selectedReceiptOrder.package?.packageName || `Package #${selectedReceiptOrder.packageId}`}
                            </h6>
                            {selectedReceiptOrder.package && getPackageTypeBadge(selectedReceiptOrder.package)}
                          </div>
                          {selectedReceiptOrder.package?.packageDescription && (
                            <p className="text-muted small mb-0 mt-1">
                              {selectedReceiptOrder.package.packageDescription}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Tests Included */}
                    <div className="mb-4">
                      <h6 className="fw-bold mb-2 text-dark">
                        <i className="fas fa-vial-virus text-primary me-2"></i>
                        Tests & Diagnostic Parameters Included ({(selectedReceiptOrder.package?.services || []).length}):
                      </h6>
                      <div
                        className="p-3 bg-light rounded-3 border"
                        style={{ maxHeight: "180px", overflowY: "auto" }}
                      >
                        {(selectedReceiptOrder.package?.services || []).length === 0 ? (
                          <div className="text-muted small fst-italic">Standard diagnostic health checkup tests included</div>
                        ) : (
                          <div className="row g-2">
                            {selectedReceiptOrder.package.services.map((s, idx) => (
                              <div className="col-md-6" key={idx}>
                                <div className="p-2 bg-white rounded border small d-flex justify-content-between">
                                  <span className="fw-semibold text-dark">{idx + 1}. {s.serviceName}</span>
                                  {s.serviceDescription && (
                                    <span className="text-muted small">{s.serviceDescription}</span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Total Amount Paid */}
                    <div className="p-3 rounded-3 bg-success-subtle border border-success d-flex justify-content-between align-items-center">
                      <div>
                        <div className="text-success small fw-bold">TOTAL AMOUNT PAID</div>
                        <div className="text-muted small">Inclusive of all medical diagnostic charges</div>
                      </div>
                      <h3 className="fw-bold text-success mb-0">
                        {formatCurrency(selectedReceiptOrder.purchaseAmount)}
                      </h3>
                    </div>
                  </div>

                  <div className="modal-footer border-0 p-3 bg-light" style={{ borderBottomLeftRadius: "16px", borderBottomRightRadius: "16px" }}>
                    <button
                      type="button"
                      className="btn btn-secondary rounded-pill px-3"
                      onClick={() => setSelectedReceiptOrder(null)}
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary rounded-pill px-4 shadow-sm"
                      onClick={() => handlePrintSingleReceipt(selectedReceiptOrder)}
                    >
                      <i className="fas fa-print me-1"></i> Print Receipt
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* IMAGE PREVIEW POPUP */}
        {previewImage && (
          <>
            <div
              className="pm-img-backdrop"
              onClick={() => setPreviewImage(null)}
            ></div>
            <div className="pm-img-popup" role="dialog" aria-modal="true">
              <button
                type="button"
                className="pm-img-popup-close"
                onClick={() => setPreviewImage(null)}
                aria-label="Close image preview"
              >
                <i className="fa-light fa-xmark"></i>
              </button>
              <div className="pm-img-popup-media">
                <img src={previewImage.src} alt={previewImage.name} />
              </div>
              <div className="pm-img-popup-caption">
                <div>
                  <strong>{previewImage.name}</strong>
                  <span>{previewImage.type}</span>
                </div>
                {previewImage.price !== undefined && previewImage.price !== null && (
                  <span className="pm-img-popup-price">
                    {formatCurrency(previewImage.price)}
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
};

