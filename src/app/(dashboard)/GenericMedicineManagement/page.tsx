/* eslint-disable react/no-unescaped-entities, react-hooks/exhaustive-deps, @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck
'use client'
/**
 * Full port of the legacy Generic Medicine Management page.
 * Legacy Bootstrap + Font Awesome markup is preserved under the scoped
 * `legacy-pm` stylesheet bundle; API calls are adapted to Next routes.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import Swal from 'sweetalert2'
import {
  Pill, Search, Plus, RefreshCw, Edit3, Trash2, Eye, CheckCircle2, XCircle,
  Download, Printer, Layers, Activity, Sparkles, ArrowUpDown, SlidersHorizontal,
  FileText, Check, X, Grid, List, Scale, Percent, FlaskConical, Building2, Tag,
} from 'lucide-react'
import GenericMedicineMasterTab from '@/components/generic-medicine/generic-medicine-master-tab'

function OverlayScrollbarsComponent({ children, style }) {
  return <div style={{ ...style, overflowY: 'auto' }}>{children}</div>
}

function QRCode({ value, size = 84 }) {
  return (
    <div
      className="d-flex align-items-center justify-content-center bg-light border rounded"
      style={{ width: size, height: size, fontSize: 9, wordBreak: 'break-all', padding: 6 }}
      title={String(value || '')}
    >
      <span className="text-muted text-center">{String(value || '').slice(0, 18)}</span>
    </div>
  )
}

function BookingPagination({
  currentPage, totalPages, totalItems, pageSize, onPageChange,
  onPageSizeChange, pageSizeOptions = [10, 25, 50, 100],
}) {
  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const end = Math.min(currentPage * pageSize, totalItems)
  const pages = []
  const from = Math.max(1, currentPage - 2)
  const to = Math.min(totalPages, currentPage + 2)
  for (let p = from; p <= to; p++) pages.push(p)
  return (
    <div className="d-flex flex-wrap align-items-center justify-content-between p-3 border-top bg-light gap-2">
      <div className="d-flex align-items-center gap-2 text-muted small">
        <span>Rows per page:</span>
        <select
          className="form-select form-select-sm"
          style={{ width: 75 }}
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
        >
          {pageSizeOptions.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <span className="ms-2">
          Showing <strong className="text-dark">{start}</strong> -{' '}
          <strong className="text-dark">{end}</strong> of{' '}
          <strong className="text-dark">{totalItems}</strong> entries
        </span>
      </div>
      <nav>
        <ul className="pagination pagination-sm mb-0 gap-1 align-items-center">
          <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
            <button className="page-link rounded-2 px-2 py-1" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1}>
              <i className="fa-solid fa-chevron-left text-xs"></i>
            </button>
          </li>
          {pages.map((p) => (
            <li key={p} className={`page-item ${p === currentPage ? 'active' : ''}`}>
              <button className="page-link rounded-2 px-2.5 py-1 fw-semibold" onClick={() => onPageChange(p)}>{p}</button>
            </li>
          ))}
          <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
            <button className="page-link rounded-2 px-2 py-1" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages}>
              <i className="fa-solid fa-chevron-right text-xs"></i>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  )
}

const axiosInstance = {
  async request(method, url, body, config) {
    let target = '/api' + String(url).replace(/^\/+/, '/')
    const params = config?.params
    if (params) {
      const qs = new URLSearchParams()
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') qs.set(key, String(value))
      }
      const q = qs.toString()
      if (q) target += (target.includes('?') ? '&' : '?') + q
    }
    const init = { method, cache: 'no-store' }
    if (body !== undefined) {
      init.body = JSON.stringify(body)
      init.headers = { 'Content-Type': 'application/json' }
    }
    const res = await fetch(target, init)
    let data
    try {
      data = await res.json()
    } catch {
      data = { success: false, message: 'Request failed (' + res.status + ')' }
    }
    if (!res.ok || data?.success === false) {
      const err = new Error(data?.message || 'Request failed (' + res.status + ')')
      err.response = { data, status: res.status }
      throw err
    }
    return { data }
  },
  get(url, config) { return this.request('GET', url, undefined, config) },
  post(url, body, config) { return this.request('POST', url, body, config) },
  put(url, body, config) { return this.request('PUT', url, body, config) },
  patch(url, body, config) { return this.request('PATCH', url, body, config) },
  delete(url, config) { return this.request('DELETE', url, undefined, config) },
}

// Form icon and color helper
const getFormBadgeStyle = (form = "") => {
  const f = (form || "").toLowerCase();
  if (f.includes("tablet")) {
    return { bg: "bg-primary-subtle", text: "text-primary", border: "border-primary", icon: "fa-solid fa-tablets" };
  }
  if (f.includes("capsule")) {
    return { bg: "bg-purple-subtle", text: "text-purple", border: "border-purple", icon: "fa-solid fa-capsules" };
  }
  if (f.includes("syrup") || f.includes("liquid") || f.includes("suspension")) {
    return { bg: "bg-warning-subtle", text: "text-warning", border: "border-warning", icon: "fa-solid fa-flask-round-potion" };
  }
  if (f.includes("injection") || f.includes("iv")) {
    return { bg: "bg-danger-subtle", text: "text-danger", border: "border-danger", icon: "fa-solid fa-syringe" };
  }
  if (f.includes("cream") || f.includes("ointment")) {
    return { bg: "bg-info-subtle", text: "text-info", border: "border-info", icon: "fa-solid fa-pump-medical" };
  }
  if (f.includes("drop")) {
    return { bg: "bg-teal-subtle", text: "text-teal", border: "border-teal", icon: "fa-solid fa-droplet" };
  }
  if (f.includes("powder") || f.includes("salt")) {
    return { bg: "bg-secondary-subtle", text: "text-secondary", border: "border-secondary", icon: "fa-solid fa-mortar-pestle" };
  }
  return { bg: "bg-light", text: "text-dark", border: "border-secondary", icon: "fa-solid fa-prescription-bottle" };
};

const COMMON_DOSAGE_FORMS = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Injection",
  "Cream",
  "Ointment",
  "Drops",
  "Powder",
  "Suspension",
  "Inhaler"
];

const COMMON_STRENGTH_SUGGESTIONS = [
  "500mg",
  "650mg",
  "250mg",
  "100mg",
  "50mg",
  "40mg",
  "20mg",
  "10mg",
  "5mg",
  "5ml",
  "10ml",
  "60000IU",
  "100IU/ml"
];

export default function GenericMedicineManagementPage() {
  // Data states
  const [medicines, setMedicines] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // UI state
  const [viewMode, setViewMode] = useState("table"); // 'table' | 'grid'
  const [activeTab, setActiveTab] = useState<"formulary" | "master">("formulary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals
  const [monographModalOpen, setMonographModalOpen] = useState(false);
  const [activeMedicine, setActiveMedicine] = useState(null);

  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareReference, setCompareReference] = useState(null);
  const [equivalentMedicines, setEquivalentMedicines] = useState([]);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDosageForm, setSelectedDosageForm] = useState("all");
  const [selectedManufacturer, setSelectedManufacturer] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [sortBy, setSortBy] = useState("id");
  const [sortOrder, setSortOrder] = useState("DESC");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Form state
  const [formData, setFormData] = useState({
    name: "",
    genericName: "",
    manufacturer: "",
    strength: "",
    dosageForm: "Tablet",
    price: "",
    description: "",
    is_active: true
  });
  const [formSubmitting, setFormSubmitting] = useState(false);

  const drawerRef = useRef(null);
  const searchDebounceRef = useRef(null);

  // Initial load
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    fetchStats();
  }, []);

  // Fetch medicines when filters or pagination changes
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability
    fetchMedicines();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, pageSize, selectedDosageForm, selectedManufacturer, selectedStatus, sortBy, sortOrder]);

  // Debounced search
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setCurrentPage(1);
      fetchMedicines(val);
    }, 350);
  };

  // Keyboard shortcut for escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        setMonographModalOpen(false);
        setCompareModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Fetch Master Statistics
  const fetchStats = async () => {
    try {
      const res = await axiosInstance.get("/generic-medicines/stats");
      if (res.data?.success) {
        setStats(res.data.data);
      }
    } catch (err) {
      console.warn("Could not fetch medicine stats:", err?.message);
    }
  };

  // Fetch Medicines with query params
  const fetchMedicines = async (overrideSearch) => {
    setLoading(true);
    try {
      const q = overrideSearch !== undefined ? overrideSearch : searchQuery;
      const params = {
        page: currentPage,
        limit: pageSize,
        ...(q ? { search: q } : {}),
        ...(selectedDosageForm !== "all" ? { dosageForm: selectedDosageForm } : {}),
        ...(selectedManufacturer !== "all" ? { manufacturer: selectedManufacturer } : {}),
        ...(selectedStatus !== "all" ? { status: selectedStatus } : {}),
        sortBy,
        sortOrder
      };

      const response = await axiosInstance.get("/generic-medicines", { params });

      if (response.data && response.data.success) {
        setMedicines(response.data.data || []);
        setTotalPages(response.data.pagination?.totalPages || 1);
        setTotalItems(response.data.pagination?.totalItems ?? (response.data.data || []).length);
      } else {
        setMedicines([]);
        setTotalPages(1);
        setTotalItems(0);
      }
    } catch (err) {
      console.error("Error fetching medicines:", err);
      toast.error(err.response?.data?.message || "Failed to fetch medicines catalog", { autoClose: 2000 });
      setMedicines([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchStats();
    fetchMedicines();
  };

  // Toggle Medicine Status (Active / Inactive)
  const handleToggleStatus = async (medicine, e) => {
    e?.stopPropagation?.();
    const newStatus = !medicine.is_active;

    // Optimistic UI update
    setMedicines((prev) =>
      prev.map((m) => (m.id === medicine.id ? { ...m, is_active: newStatus ? 1 : 0 } : m))
    );

    try {
      const res = await axiosInstance.patch(`/generic-medicines/${medicine.id}/status`, {
        is_active: newStatus
      });
      if (res.data?.success) {
        toast.success(
          `${medicine.name} marked as ${newStatus ? "Active" : "Inactive"}`,
          { autoClose: 1500, position: "top-right" }
        );
        fetchStats();
      } else {
        throw new Error(res.data?.message || "Failed to update status");
      }
    } catch (err) {
      console.error("Status toggle error:", err);
      // Revert optimistic update
      setMedicines((prev) =>
        prev.map((m) => (m.id === medicine.id ? { ...m, is_active: medicine.is_active } : m))
      );
      toast.error(err.response?.data?.message || "Failed to change medicine status");
    }
  };

  // Open Drawer for Add
  const openAddDrawer = () => {
    resetForm();
    setEditingMedicine(null);
    setDrawerOpen(true);
  };

  // Open Drawer for Edit
  const handleEdit = (medicine, e) => {
    e?.stopPropagation?.();
    setEditingMedicine(medicine);
    setFormData({
      name: medicine.name || "",
      genericName: medicine.generic_name || "",
      manufacturer: medicine.manufacturer || "",
      strength: medicine.strength || "",
      dosageForm: medicine.dosage_form || "Tablet",
      price: medicine.price !== undefined && medicine.price !== null ? medicine.price.toString() : "",
      description: medicine.description || "",
      is_active: !!medicine.is_active
    });
    setDrawerOpen(true);
  };

  // Reset Drawer Form
  const resetForm = () => {
    setFormData({
      name: "",
      genericName: "",
      manufacturer: "",
      strength: "",
      dosageForm: "Tablet",
      price: "",
      description: "",
      is_active: true
    });
    setEditingMedicine(null);
  };

  // Save / Update Medicine
  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (!formData.name.trim() || !formData.genericName.trim()) {
      toast.warning("Medicine Name and Generic Molecule Name are mandatory!");
      return;
    }

    setFormSubmitting(true);
    try {
      const url = editingMedicine ? `/generic-medicines/${editingMedicine.id}` : "/generic-medicines";
      const method = editingMedicine ? "put" : "post";

      const payload = {
        name: formData.name.trim(),
        genericName: formData.genericName.trim(),
        manufacturer: formData.manufacturer.trim(),
        strength: formData.strength.trim(),
        dosageForm: formData.dosageForm.trim(),
        price: parseFloat(formData.price) || 0,
        description: formData.description.trim(),
        is_active: formData.is_active
      };

      const response = await axiosInstance[method](url, payload);

      if (response.data && response.data.success) {
        toast.success(
          editingMedicine
            ? `✨ ${formData.name} updated successfully!`
            : `🎉 ${formData.name} added to generic formulary!`,
          { position: "top-right", autoClose: 2500 }
        );
        await fetchMedicines();
        fetchStats();
        setDrawerOpen(false);
        resetForm();
      } else {
        toast.error(response.data?.message || "Failed to save medicine formulation");
      }
    } catch (err) {
      console.error("Error saving medicine:", err);
      toast.error(err.response?.data?.message || "Failed to save medicine formulation");
    } finally {
      setFormSubmitting(false);
    }
  };

  // Delete Medicine with SweetAlert2
  const handleDelete = async (medicine, e) => {
    e?.stopPropagation?.();
    const result = await Swal.fire({
      title: "Remove from Formulary?",
      html: `Are you sure you want to delete <strong>${medicine.name}</strong> (${medicine.generic_name})?<br/><small class="text-muted">This action will remove the drug record permanently.</small>`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: "Yes, Delete Medicine",
      cancelButtonText: "Cancel",
      reverseButtons: true,
      customClass: {
        popup: "rounded-4 shadow-lg border-0",
        confirmButton: "btn btn-danger rounded-pill px-4",
        cancelButton: "btn btn-light rounded-pill px-4"
      }
    });

    if (!result.isConfirmed) return;

    try {
      const res = await axiosInstance.delete(`/generic-medicines/${medicine.id}`);
      if (res.data && res.data.success) {
        toast.success(`${medicine.name} deleted from catalog`, { autoClose: 2000 });
        await fetchMedicines();
        fetchStats();
      } else {
        toast.error(res.data?.message || "Failed to delete medicine");
      }
    } catch (err) {
      console.error("Error deleting medicine:", err);
      toast.error(err.response?.data?.message || "Failed to delete medicine");
    }
  };

  // Batch Delete Selected
  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    const result = await Swal.fire({
      title: `Delete ${selectedIds.length} Medicines?`,
      text: "This batch removal cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      confirmButtonText: `Delete Selected (${selectedIds.length})`,
      cancelButtonText: "Cancel",
      customClass: {
        popup: "rounded-4 shadow-lg",
        confirmButton: "btn btn-danger rounded-pill px-4",
        cancelButton: "btn btn-light rounded-pill px-4"
      }
    });

    if (!result.isConfirmed) return;

    try {
      const res = await axiosInstance.post("/generic-medicines/bulk-delete", { ids: selectedIds });
      if (res.data?.success) {
        toast.success(res.data.message || `Successfully removed ${selectedIds.length} items`);
        setSelectedIds([]);
        await fetchMedicines();
        fetchStats();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Bulk delete failed");
    }
  };

  // Selection handlers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(medicines.map((m) => m.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelectRow = (id, e) => {
    e?.stopPropagation?.();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Open Drug Monograph Modal
  const openMonographModal = (medicine, e) => {
    e?.stopPropagation?.();
    setActiveMedicine(medicine);
    setMonographModalOpen(true);
  };

  // Open Equivalent & Price Comparison Modal (The Standout Feature!)
  const openCompareModal = async (medicine, e) => {
    e?.stopPropagation?.();
    setCompareReference(medicine);
    setCompareModalOpen(true);
    setCompareLoading(true);
    try {
      const res = await axiosInstance.get("/generic-medicines/equivalents", {
        params: { genericName: medicine.generic_name }
      });
      if (res.data?.success) {
        setEquivalentMedicines(res.data.data || []);
      } else {
        setEquivalentMedicines([]);
      }
    } catch (err) {
      console.error("Error fetching equivalents:", err);
      toast.error("Could not fetch brand alternatives");
      setEquivalentMedicines([]);
    } finally {
      setCompareLoading(false);
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (medicines.length === 0) {
      toast.info("No medicine records to export");
      return;
    }

    const headers = [
      "ID",
      "Medicine Name",
      "Generic Molecule Name",
      "Manufacturer",
      "Strength",
      "Dosage Form",
      "Price (INR)",
      "Status",
      "Description"
    ];

    const rows = medicines.map((m) => [
      m.id,
      `"${(m.name || "").replace(/"/g, '""')}"`,
      `"${(m.generic_name || "").replace(/"/g, '""')}"`,
      `"${(m.manufacturer || "").replace(/"/g, '""')}"`,
      `"${(m.strength || "").replace(/"/g, '""')}"`,
      `"${(m.dosage_form || "").replace(/"/g, '""')}"`,
      Number(m.price || 0).toFixed(2),
      m.is_active ? "Active" : "Inactive",
      `"${(m.description || "").replace(/"/g, '""')}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Lords_Generic_Medicines_Catalog_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success("CSV Formulary catalog exported successfully!");
  };

  // Print Master Catalog
  const handlePrintCatalog = () => {
    window.print();
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount || 0);

  // Best value calculation in comparison modal
  const cheapestEquivalent = useMemo(() => {
    if (!equivalentMedicines || equivalentMedicines.length === 0) return null;
    return [...equivalentMedicines].sort((a, b) => parseFloat(a.price || 0) - parseFloat(b.price || 0))[0];
  }, [equivalentMedicines]);

  return (
    <>
      <link rel="stylesheet" href="/assets/css/pm-bootstrap.css" precedence="generic-medicines" />
      <link rel="stylesheet" href="/assets/css/pm-fontawesome.css" precedence="generic-medicines" />
      <link rel="stylesheet" href="/assets/css/pm-extra.css?v=3" precedence="generic-medicines" />
      <div className="main-content legacy-pm">
      <div className="d-flex flex-wrap gap-2 mb-3 p-1.5 rounded-pill bg-white border shadow-sm" style={{ width: "fit-content" }}>
        <button
          type="button"
          className={`btn btn-sm rounded-pill px-3.5 py-2 fw-bold d-inline-flex align-items-center gap-1.5 ${activeTab === "formulary" ? "btn-primary shadow-sm" : "btn-light text-muted"}`}
          onClick={() => setActiveTab("formulary")}
        >
          <Pill size={15} /> Formulary
        </button>
        <button
          type="button"
          className={`btn btn-sm rounded-pill px-3.5 py-2 fw-bold d-inline-flex align-items-center gap-1.5 ${activeTab === "master" ? "btn-primary shadow-sm" : "btn-light text-muted"}`}
          onClick={() => setActiveTab("master")}
        >
          <Building2 size={15} /> Generic Medicine Master
          <span className={`badge rounded-pill ms-1 ${activeTab === "master" ? "bg-white text-primary" : "bg-secondary bg-opacity-10 text-secondary"}`} style={{ fontSize: 9 }}>20,000</span>
        </button>
      </div>

      {activeTab === "master" ? <GenericMedicineMasterTab /> : (
      <>
      {/* ===================== TOP COCKPIT HEADER ===================== */}
      <div className="card border-0 shadow-sm rounded-4 p-4 mb-4 bg-white position-relative overflow-hidden">
        {/* Ambient Top Glow Bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "4px",
            background: "linear-gradient(90deg, #3b82f6 0%, #8b5cf6 50%, #10b981 100%)"
          }}
        />

        {/* Status Pill & Live Pulse */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
          <div className="d-inline-flex align-items-center gap-2 px-3 py-1.5 rounded-pill bg-primary-subtle text-primary border border-primary-subtle small fw-bold">
            <span
              className="rounded-circle bg-success"
              style={{
                width: "8px",
                height: "8px",
                display: "inline-block",
                boxShadow: "0 0 8px #10b981"
              }}
            />
            <span className="tracking-wide text-uppercase" style={{ fontSize: "11px" }}>
              GENERIC PHARMACY FORMULARY • CLOUD V2.0
            </span>
          </div>

          <div className="d-none d-lg-flex align-items-center gap-3 text-muted small">
            <span className="d-flex align-items-center gap-1.5">
              <FlaskConical size={14} className="text-primary" />
              <span>{stats?.uniqueGenericsCount || 47} Active Salts</span>
            </span>
            <span>•</span>
            <span className="d-flex align-items-center gap-1.5">
              <Building2 size={14} className="text-purple" />
              <span>{stats?.uniqueManufacturersCount || 24} Verified Labs</span>
            </span>
            <span>•</span>
            <span className="badge bg-success bg-opacity-10 text-success rounded-pill px-2.5 py-1">
              Live Database Connected
            </span>
          </div>
        </div>

        {/* Title & Cockpit Action Row */}
        <div className="row align-items-center g-3">
          <div className="col-xl-6 col-lg-7">
            <div className="d-flex align-items-start gap-3">
              <div
                className="d-flex align-items-center justify-content-center rounded-4 shadow-sm text-white flex-shrink-0"
                style={{
                  width: "52px",
                  height: "52px",
                  background: "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)"
                }}
              >
                <Pill size={26} strokeWidth={2.2} />
              </div>
              <div>
                <h3 className="fw-black text-slate-900 mb-1 tracking-tight d-flex align-items-center gap-2">
                  Generic Medicine Management
                </h3>
                <p className="text-slate-600 small mb-0">
                  Formulary master catalog, generic substitute price comparisons, automated patient savings audit & clinical drug monographs.
                </p>
              </div>
            </div>
          </div>

          <div className="col-xl-6 col-lg-5 text-lg-end">
            <div className="d-flex flex-wrap justify-content-lg-end align-items-center gap-2">
              {/* View Switcher Button */}
              <div className="btn-group bg-light p-1 rounded-pill border">
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 ${
                    viewMode === "table" ? "btn-white shadow-sm text-primary fw-bold" : "text-muted border-0 bg-transparent"
                  }`}
                  onClick={() => setViewMode("table")}
                  title="Table View"
                >
                  <List size={15} /> Table
                </button>
                <button
                  type="button"
                  className={`btn btn-sm rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5 ${
                    viewMode === "grid" ? "btn-white shadow-sm text-primary fw-bold" : "text-muted border-0 bg-transparent"
                  }`}
                  onClick={() => setViewMode("grid")}
                  title="Card Grid View"
                >
                  <Grid size={15} /> Grid
                </button>
              </div>

              {/* Refresh button */}
              <button
                className="btn btn-outline-secondary rounded-pill px-3 py-2 fw-semibold d-inline-flex align-items-center gap-1.5 bg-white shadow-sm"
                onClick={handleRefresh}
                disabled={refreshing}
                title="Refresh formulary"
              >
                <RefreshCw size={15} className={refreshing ? "fa-spin text-primary" : ""} />
                <span className="d-none d-sm-inline">Refresh</span>
              </button>

              {/* Export CSV button */}
              <button
                className="btn btn-outline-primary rounded-pill px-3 py-2 fw-semibold d-inline-flex align-items-center gap-1.5 bg-white shadow-sm"
                onClick={handleExportCSV}
                title="Export Formulary to CSV"
              >
                <Download size={15} />
                <span className="d-none d-md-inline">Export CSV</span>
              </button>

              {/* Add New Medicine button */}
              <button
                className="btn btn-primary rounded-pill px-3.5 py-2 fw-bold d-inline-flex align-items-center gap-2 shadow"
                onClick={openAddDrawer}
                style={{
                  background: "linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)",
                  border: "none"
                }}
              >
                <Plus size={16} strokeWidth={2.6} />
                <span>Add Medicine</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ===================== TOP 4 KPI STATS CARDS ===================== */}
      <div className="row g-3 mb-4">
        {/* Card 1: Total Formulations */}
        <div className="col-6 col-lg-3">
          <div
            className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100 transition-all hover:shadow-md cursor-pointer"
            onClick={() => {
              setSelectedStatus("all");
              setSelectedDosageForm("all");
            }}
          >
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-bold text-uppercase" style={{ fontSize: "11px" }}>
                Total Formulations
              </span>
              <div
                className="rounded-3 p-2 text-white"
                style={{ background: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)" }}
              >
                <Pill size={18} />
              </div>
            </div>
            <h3 className="fw-black mb-1 text-slate-900">{stats?.totalMedicines ?? totalItems}</h3>
            <div className="d-flex align-items-center gap-1 text-muted small">
              <span className="text-success fw-bold d-flex align-items-center">
                <CheckCircle2 size={13} className="me-1" /> Ready
              </span>
              <span>• Complete formulary master</span>
            </div>
          </div>
        </div>

        {/* Card 2: Active vs Inactive */}
        <div className="col-6 col-lg-3">
          <div
            className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100 transition-all hover:shadow-md cursor-pointer"
            onClick={() => setSelectedStatus(selectedStatus === "active" ? "all" : "active")}
          >
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-bold text-uppercase" style={{ fontSize: "11px" }}>
                In Stock & Active
              </span>
              <div
                className="rounded-3 p-2 text-white"
                style={{ background: "linear-gradient(135deg, #10b981 0%, #047857 100%)" }}
              >
                <Activity size={18} />
              </div>
            </div>
            <h3 className="fw-black mb-1 text-emerald-600">{stats?.activeCount ?? totalItems}</h3>
            <div className="d-flex align-items-center gap-2 text-muted small">
              <span className="badge bg-success bg-opacity-10 text-success rounded-pill px-2 py-0.5">
                {stats?.activeCount || 0} Active
              </span>
              <span className="badge bg-secondary bg-opacity-10 text-secondary rounded-pill px-2 py-0.5">
                {stats?.inactiveCount || 0} Inactive
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Generic Salt Entities */}
        <div className="col-6 col-lg-3">
          <div className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100 transition-all hover:shadow-md">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-bold text-uppercase" style={{ fontSize: "11px" }}>
                Active Molecules
              </span>
              <div
                className="rounded-3 p-2 text-white"
                style={{ background: "linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)" }}
              >
                <FlaskConical size={18} />
              </div>
            </div>
            <h3 className="fw-black mb-1 text-purple">{stats?.uniqueGenericsCount || 47}</h3>
            <div className="text-muted small text-truncate">
              <span>Top: Paracetamol, Aspirin, Pantoprazole</span>
            </div>
          </div>
        </div>

        {/* Card 4: Avg Retail Formulation Price */}
        <div className="col-6 col-lg-3">
          <div className="card border-0 shadow-sm rounded-4 p-3 bg-white h-100 transition-all hover:shadow-md">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-bold text-uppercase" style={{ fontSize: "11px" }}>
                Avg Formulation Price
              </span>
              <div
                className="rounded-3 p-2 text-white"
                style={{ background: "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)" }}
              >
                <Tag size={18} />
              </div>
            </div>
            <h3 className="fw-black mb-1 text-amber-600">
              {stats?.averagePrice ? formatCurrency(stats.averagePrice) : "₹53.39"}
            </h3>
            <div className="d-flex align-items-center justify-content-between text-muted small">
              <span>Range: {formatCurrency(stats?.minPrice || 8)}</span>
              <span>-</span>
              <span>{formatCurrency(stats?.maxPrice || 450)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ===================== DOSAGE FORM PILL FILTER CAROUSEL ===================== */}
      <div className="card border-0 shadow-sm rounded-4 p-3 mb-4 bg-white">
        <div className="d-flex align-items-center justify-content-between mb-2.5">
          <span className="small fw-bold text-slate-700 d-flex align-items-center gap-1.5">
            <Layers size={14} className="text-primary" /> Filter by Dosage Form & Route:
          </span>
          {selectedDosageForm !== "all" && (
            <button
              className="btn btn-link text-primary btn-sm p-0 small fw-semibold text-decoration-none"
              onClick={() => setSelectedDosageForm("all")}
            >
              Reset to All
            </button>
          )}
        </div>

        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn btn-sm rounded-pill px-3 py-1.5 fw-semibold transition-all d-inline-flex align-items-center gap-1.5 ${
              selectedDosageForm === "all"
                ? "btn-dark text-white shadow-sm"
                : "btn-light text-slate-700 hover:bg-slate-200 border"
            }`}
            onClick={() => {
              setSelectedDosageForm("all");
              setCurrentPage(1);
            }}
          >
            <span>All Dosage Forms</span>
            <span className="badge rounded-pill bg-white text-dark ms-1">
              {stats?.totalMedicines || totalItems}
            </span>
          </button>

          {(stats?.dosageForms || [
            { dosage_form: "Tablet", count: 43 },
            { dosage_form: "Capsule", count: 4 },
            { dosage_form: "Syrup", count: 1 },
            { dosage_form: "Injection", count: 1 },
            { dosage_form: "Powder", count: 1 }
          ]).map((item) => {
            const formStyle = getFormBadgeStyle(item.dosage_form);
            const isSelected = selectedDosageForm === item.dosage_form;
            return (
              <button
                key={item.dosage_form}
                type="button"
                className={`btn btn-sm rounded-pill px-3 py-1.5 fw-semibold transition-all d-inline-flex align-items-center gap-1.5 ${
                  isSelected
                    ? "btn-primary text-white shadow"
                    : "btn-light text-slate-700 hover:bg-slate-200 border"
                }`}
                onClick={() => {
                  setSelectedDosageForm(isSelected ? "all" : item.dosage_form);
                  setCurrentPage(1);
                }}
              >
                <i className={`${formStyle.icon} me-1 text-xs`}></i>
                <span>{item.dosage_form}</span>
                <span
                  className={`badge rounded-pill ms-1 ${
                    isSelected ? "bg-white text-primary" : "bg-secondary bg-opacity-25 text-dark"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================== SEARCH & FILTER COMMAND BAR ===================== */}
      <div className="card border-0 shadow-sm rounded-4 p-3 mb-4 bg-white">
        <div className="row g-2 align-items-center">
          {/* Search Box */}
          <div className="col-12 col-md-5 col-lg-4">
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-light border-end-0 text-muted ps-3">
                <Search size={15} />
              </span>
              <input
                type="text"
                className="form-control form-control-sm bg-light border-start-0 py-2"
                placeholder="Search brand, molecule, salt or lab..."
                value={searchQuery}
                onChange={handleSearchChange}
              />
              {searchQuery && (
                <button
                  className="btn btn-light border border-start-0 text-muted pe-3"
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    fetchMedicines("");
                  }}
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Manufacturer Filter */}
          <div className="col-6 col-md-3 col-lg-2">
            <select
              className="form-select form-select-sm py-2 rounded-3 bg-light border"
              value={selectedManufacturer}
              onChange={(e) => {
                setSelectedManufacturer(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="all">🏢 All Labs / Pharma</option>
              {(stats?.manufacturers || []).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div className="col-6 col-md-2 col-lg-2">
            <select
              className="form-select form-select-sm py-2 rounded-3 bg-light border"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="all">🔘 All Status</option>
              <option value="active">🟢 Active Only</option>
              <option value="inactive">⚪ Inactive Only</option>
            </select>
          </div>

          {/* Sort By Filter */}
          <div className="col-6 col-md-2 col-lg-2">
            <select
              className="form-select form-select-sm py-2 rounded-3 bg-light border"
              value={`${sortBy}_${sortOrder}`}
              onChange={(e) => {
                const [sb, so] = e.target.value.split("_");
                setSortBy(sb);
                setSortOrder(so);
                setCurrentPage(1);
              }}
            >
              <option value="id_DESC">⚡ Recently Added</option>
              <option value="name_ASC">🔤 Brand Name (A-Z)</option>
              <option value="generic_name_ASC">🧪 Salt Molecule (A-Z)</option>
              <option value="price_ASC">💰 Price (Low → High)</option>
              <option value="price_DESC">💎 Price (High → Low)</option>
            </select>
          </div>

          {/* Items Per Page */}
          <div className="col-6 col-md-2 col-lg-2 text-end">
            <div className="d-flex align-items-center justify-content-end gap-2 text-muted small">
              <span>Show:</span>
              <select
                className="form-select form-select-sm py-1.5 rounded-3 bg-light border"
                style={{ width: "75px" }}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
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

        {/* Batch selection action bar */}
        {selectedIds.length > 0 && (
          <div className="mt-3 p-2.5 rounded-3 bg-primary-subtle border border-primary-subtle d-flex flex-wrap align-items-center justify-content-between gap-2 animate__animated animate__fadeIn">
            <div className="d-flex align-items-center gap-2">
              <span className="badge bg-primary text-white rounded-pill px-2.5 py-1">
                {selectedIds.length} Selected
              </span>
              <span className="small text-slate-800 fw-semibold">
                Multi-row formulation batch actions:
              </span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <button
                className="btn btn-sm btn-outline-danger rounded-pill px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1.5 bg-white"
                onClick={handleBatchDelete}
              >
                <Trash2 size={13} /> Delete Selected
              </button>
              <button
                className="btn btn-sm btn-light rounded-pill px-3 py-1 text-muted"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================== MAIN CONTENT: TABLE OR GRID VIEW ===================== */}
      <div className="card border-0 shadow-sm rounded-4 bg-white overflow-hidden mb-4">
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary" role="status" style={{ width: "3rem", height: "3rem" }}></div>
            <h6 className="mt-3 fw-bold text-slate-800">Loading Generic Formulary...</h6>
            <p className="text-muted small">Fetching latest formulations and pricing from database</p>
          </div>
        ) : medicines.length === 0 ? (
          <div className="text-center py-5 px-3">
            <div
              className="d-inline-flex p-4 rounded-circle bg-light text-muted mb-3"
              style={{ width: "80px", height: "80px", alignItems: "center", justifyContent: "center" }}
            >
              <Pill size={36} className="text-slate-400" />
            </div>
            <h5 className="fw-bold text-slate-900 mb-1">No Formulations Found</h5>
            <p className="text-muted small mb-3" style={{ maxWidth: "420px", margin: "0 auto" }}>
              {searchQuery || selectedDosageForm !== "all" || selectedManufacturer !== "all"
                ? "No medicines matched your current filter criteria. Try resetting the filters or modifying your search query."
                : "Your generic medicine catalog is currently empty. Add your first formulation to get started."}
            </p>
            <div className="d-flex justify-content-center gap-2">
              {(searchQuery || selectedDosageForm !== "all" || selectedManufacturer !== "all") && (
                <button
                  className="btn btn-sm btn-outline-secondary rounded-pill px-3.5 py-2 fw-semibold"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedDosageForm("all");
                    setSelectedManufacturer("all");
                    setSelectedStatus("all");
                    fetchMedicines("");
                  }}
                >
                  Clear All Filters
                </button>
              )}
              <button
                className="btn btn-sm btn-primary rounded-pill px-3.5 py-2 fw-bold"
                onClick={openAddDrawer}
              >
                <Plus size={14} className="me-1" /> Add Formulation
              </button>
            </div>
          </div>
        ) : viewMode === "table" ? (
          /* ===================== VIEW MODE A: HIGH-DENSITY TABLE ===================== */
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 digi-dataTable">
              <thead className="bg-light border-bottom text-slate-700">
                <tr className="small text-uppercase" style={{ fontSize: "11.5px", letterSpacing: "0.5px" }}>
                  <th style={{ width: "40px" }} className="ps-3 py-3">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={selectedIds.length > 0 && selectedIds.length === medicines.length}
                      onChange={handleSelectAll}
                    />
                  </th>
                  <th className="py-3">Brand & Strength</th>
                  <th className="py-3">Generic Salt Molecule</th>
                  <th className="py-3">Manufacturer / Lab</th>
                  <th className="py-3">Form & Route</th>
                  <th className="py-3">Retail Price</th>
                  <th className="py-3 text-center">Status</th>
                  <th className="py-3 text-end pe-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {medicines.map((m) => {
                  const formStyle = getFormBadgeStyle(m.dosage_form);
                  const isChecked = selectedIds.includes(m.id);

                  return (
                    <tr
                      key={m.id}
                      className={`transition-all ${isChecked ? "bg-primary-subtle bg-opacity-25" : ""}`}
                      style={{ cursor: "pointer" }}
                      onClick={(e) => {
                        // Prevent click if clicking buttons or checkboxes
                        if (e.target.tagName === "INPUT" || e.target.closest("button")) return;
                        openMonographModal(m, e);
                      }}
                    >
                      {/* Checkbox */}
                      <td className="ps-3 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={isChecked}
                          onChange={(e) => handleToggleSelectRow(m.id, e)}
                        />
                      </td>

                      {/* Brand Name & Strength */}
                      <td className="py-3">
                        <div className="d-flex align-items-center gap-2.5">
                          <div
                            className={`rounded-3 p-2 d-flex align-items-center justify-content-center flex-shrink-0 ${formStyle.bg} ${formStyle.text}`}
                            style={{ width: "38px", height: "38px" }}
                          >
                            <i className={`${formStyle.icon} fs-6`}></i>
                          </div>
                          <div>
                            <div className="fw-black text-slate-900 d-flex align-items-center gap-1.5">
                              <span>{m.name}</span>
                              {m.strength && (
                                <span className="badge bg-slate-100 text-slate-700 font-monospace border small px-2 py-0.5">
                                  {m.strength}
                                </span>
                              )}
                            </div>
                            <small className="text-muted" style={{ fontSize: "11px" }}>
                              SKU #{m.id.toString().padStart(4, "0")}
                            </small>
                          </div>
                        </div>
                      </td>

                      {/* Generic Name */}
                      <td className="py-3">
                        <div className="d-flex flex-column gap-1">
                          <span
                            className="badge bg-purple-subtle text-purple border border-purple-subtle px-2.5 py-1 text-wrap text-start fw-bold"
                            style={{ maxWidth: "230px" }}
                          >
                            <FlaskConical size={11} className="me-1 d-inline" />
                            {m.generic_name}
                          </span>
                          <button
                            type="button"
                            className="btn btn-link p-0 text-decoration-none text-start text-primary fw-semibold"
                            style={{ fontSize: "11px" }}
                            onClick={(e) => openCompareModal(m, e)}
                            title="Find other brands with this salt and compare prices"
                          >
                            <Scale size={11} className="me-1 d-inline" />
                            Compare Substitutes
                          </button>
                        </div>
                      </td>

                      {/* Manufacturer */}
                      <td className="py-3">
                        <div className="d-flex align-items-center gap-1.5 text-slate-800 fw-semibold small">
                          <Building2 size={13} className="text-muted flex-shrink-0" />
                          <span className="text-truncate" style={{ maxWidth: "160px" }}>
                            {m.manufacturer || "N/A"}
                          </span>
                        </div>
                      </td>

                      {/* Dosage Form */}
                      <td className="py-3">
                        <span
                          className={`badge rounded-pill px-2.5 py-1 fw-bold ${formStyle.bg} ${formStyle.text} border ${formStyle.border}`}
                        >
                          <i className={`${formStyle.icon} me-1 text-xs`}></i>
                          {m.dosage_form || "N/A"}
                        </span>
                      </td>

                      {/* Price */}
                      <td className="py-3">
                        <span className="fw-black text-slate-900 fs-6">
                          {formatCurrency(m.price)}
                        </span>
                      </td>

                      {/* Status Toggle Switch */}
                      <td className="py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="form-check form-switch d-inline-block">
                          <input
                            className="form-check-input cursor-pointer"
                            type="checkbox"
                            role="switch"
                            checked={!!m.is_active}
                            onChange={(e) => handleToggleStatus(m, e)}
                            title={m.is_active ? "Click to deactivate" : "Click to activate"}
                          />
                        </div>
                        <div style={{ fontSize: "10.5px" }}>
                          <span className={m.is_active ? "text-success fw-bold" : "text-muted"}>
                            {m.is_active ? "Active" : "Inactive"}
                          </span>
                        </div>
                      </td>

                      {/* Action Buttons */}
                      <td className="py-3 text-end pe-3" onClick={(e) => e.stopPropagation()}>
                        <div className="d-flex align-items-center justify-content-end gap-1.5">
                          {/* Monograph Details */}
                          <button
                            className="btn btn-sm btn-outline-secondary rounded-circle p-2 text-muted hover:text-dark hover:bg-slate-100"
                            onClick={(e) => openMonographModal(m, e)}
                            title="Drug Monograph / Details"
                            style={{ width: "32px", height: "32px", padding: 0 }}
                          >
                            <Eye size={14} />
                          </button>

                          {/* Compare Substitutes */}
                          <button
                            className="btn btn-sm btn-outline-info rounded-circle p-2 text-info hover:bg-info-subtle"
                            onClick={(e) => openCompareModal(m, e)}
                            title="Compare Generic Alternatives"
                            style={{ width: "32px", height: "32px", padding: 0 }}
                          >
                            <Scale size={14} />
                          </button>

                          {/* Edit */}
                          <button
                            className="btn btn-sm btn-outline-primary rounded-circle p-2 text-primary hover:bg-primary-subtle"
                            onClick={(e) => handleEdit(m, e)}
                            title="Edit Formulation"
                            style={{ width: "32px", height: "32px", padding: 0 }}
                          >
                            <Edit3 size={14} />
                          </button>

                          {/* Delete */}
                          <button
                            className="btn btn-sm btn-outline-danger rounded-circle p-2 text-danger hover:bg-danger-subtle"
                            onClick={(e) => handleDelete(m, e)}
                            title="Delete"
                            style={{ width: "32px", height: "32px", padding: 0 }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* ===================== VIEW MODE B: INTERACTIVE CARD GRID ===================== */
          <div className="p-3">
            <div className="row g-3">
              {medicines.map((m) => {
                const formStyle = getFormBadgeStyle(m.dosage_form);
                const isChecked = selectedIds.includes(m.id);

                return (
                  <div key={m.id} className="col-12 col-md-6 col-xl-4">
                    <div
                      className={`card h-100 rounded-4 border transition-all p-3.5 position-relative hover:shadow-lg ${
                        isChecked ? "border-primary bg-primary-subtle bg-opacity-10" : "border-slate-200 bg-white"
                      }`}
                      style={{ cursor: "pointer" }}
                      onClick={() => openMonographModal(m)}
                    >
                      {/* Top Row: Form Icon + Status */}
                      <div className="d-flex align-items-center justify-content-between mb-2.5">
                        <div className="d-flex align-items-center gap-2">
                          <div
                            className={`rounded-3 p-2 d-flex align-items-center justify-content-center ${formStyle.bg} ${formStyle.text}`}
                            style={{ width: "36px", height: "36px" }}
                          >
                            <i className={`${formStyle.icon} fs-6`}></i>
                          </div>
                          <span
                            className={`badge rounded-pill px-2.5 py-1 small fw-bold ${formStyle.bg} ${formStyle.text} border ${formStyle.border}`}
                          >
                            {m.dosage_form}
                          </span>
                        </div>

                        <div className="d-flex align-items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <div className="form-check form-switch m-0">
                            <input
                              className="form-check-input cursor-pointer"
                              type="checkbox"
                              checked={!!m.is_active}
                              onChange={(e) => handleToggleStatus(m, e)}
                              title={m.is_active ? "Active" : "Inactive"}
                            />
                          </div>
                          <span
                            className="badge rounded-pill"
                            style={{
                              backgroundColor: m.is_active ? "rgba(16, 185, 129, 0.15)" : "rgba(100, 116, 139, 0.15)",
                              color: m.is_active ? "#059669" : "#64748b",
                              fontSize: "10.5px"
                            }}
                          >
                            {m.is_active ? "Active" : "Inactive"}
                          </span>
                        </div>
                      </div>

                      {/* Brand Title & Strength */}
                      <div className="mb-2">
                        <div className="d-flex align-items-baseline justify-content-between">
                          <h5 className="fw-black text-slate-900 mb-0 tracking-tight">{m.name}</h5>
                          <span className="fw-black text-primary fs-5">{formatCurrency(m.price)}</span>
                        </div>
                        {m.strength && (
                          <span className="badge bg-slate-100 text-slate-700 font-monospace border small mt-1">
                            {m.strength}
                          </span>
                        )}
                      </div>

                      {/* Generic Active Molecule Badge */}
                      <div className="mb-2">
                        <span
                          className="badge bg-purple-subtle text-purple border border-purple-subtle px-2.5 py-1 text-wrap text-start fw-bold w-100"
                        >
                          <FlaskConical size={12} className="me-1 d-inline" />
                          {m.generic_name}
                        </span>
                      </div>

                      {/* Manufacturer */}
                      <div className="d-flex align-items-center gap-1.5 text-muted small mb-3">
                        <Building2 size={13} />
                        <span className="text-truncate fw-semibold text-slate-700">
                          {m.manufacturer || "Unspecified Pharma"}
                        </span>
                      </div>

                      {/* Description / Indications */}
                      <p className="text-muted small mb-3 line-clamp-2" style={{ minHeight: "36px" }}>
                        {m.description || "Formulary active drug composition."}
                      </p>

                      {/* Bottom Action Footer */}
                      <div
                        className="d-flex align-items-center justify-content-between pt-2.5 border-top border-slate-100 mt-auto"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          className="btn btn-sm btn-outline-info rounded-pill px-2.5 py-1 fw-semibold d-inline-flex align-items-center gap-1 small"
                          onClick={(e) => openCompareModal(m, e)}
                        >
                          <Scale size={12} /> Alternatives
                        </button>

                        <div className="d-flex align-items-center gap-1">
                          <button
                            className="btn btn-sm btn-light rounded-circle text-muted"
                            onClick={(e) => openMonographModal(m, e)}
                            title="View Drug Passport"
                            style={{ width: "30px", height: "30px", padding: 0 }}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            className="btn btn-sm btn-light rounded-circle text-primary"
                            onClick={(e) => handleEdit(m, e)}
                            title="Edit"
                            style={{ width: "30px", height: "30px", padding: 0 }}
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            className="btn btn-sm btn-light rounded-circle text-danger"
                            onClick={(e) => handleDelete(m, e)}
                            title="Delete"
                            style={{ width: "30px", height: "30px", padding: 0 }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ===================== PAGINATION BAR ===================== */}
        {totalItems > 0 && (
          <BookingPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={(page) => setCurrentPage(page)}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
          />
        )}
      </div>

      {/* ===================== MODAL 1: GENERIC SUBSTITUTE & SAVINGS COMPARATOR ===================== */}
      {compareModalOpen && compareReference && (
        <>
          <div
            className="modal-backdrop fade show"
            onClick={() => setCompareModalOpen(false)}
            style={{ zIndex: 9998 }}
          />
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            style={{ zIndex: 9999 }}
            onClick={(e) => {
              if (e.target.classList.contains("modal")) setCompareModalOpen(false);
            }}
          >
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div className="modal-content rounded-4 border-0 shadow-2xl overflow-hidden">
                {/* Modal Header */}
                <div
                  className="p-4 text-white position-relative"
                  style={{
                    background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%)"
                  }}
                >
                  <button
                    type="button"
                    className="btn-close btn-close-white position-absolute top-0 end-0 m-3"
                    onClick={() => setCompareModalOpen(false)}
                  />
                  <div className="d-inline-flex align-items-center gap-1.5 px-3 py-1 rounded-pill bg-white bg-opacity-10 text-white small fw-bold mb-2">
                    <Scale size={13} /> GENERIC EQUIVALENCE & SAVINGS ENGINE
                  </div>
                  <h4 className="fw-black mb-1">
                    Alternatives for "{compareReference.generic_name}"
                  </h4>
                  <p className="text-slate-300 small mb-0">
                    Comparing all registered formulations containing the same active chemical molecule.
                  </p>
                </div>

                {/* Modal Body */}
                <div className="p-4 bg-light">
                  {/* Reference Medicine Card */}
                  <div className="card rounded-4 border p-3 mb-3 bg-white shadow-sm">
                    <span className="small text-muted fw-bold text-uppercase mb-1" style={{ fontSize: "10.5px" }}>
                      CURRENT REFERENCE SELECTION
                    </span>
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <div>
                        <h5 className="fw-black text-slate-900 mb-0">
                          {compareReference.name}{" "}
                          <span className="badge bg-light text-dark border ms-1">
                            {compareReference.strength}
                          </span>
                        </h5>
                        <small className="text-muted">
                          By {compareReference.manufacturer || "N/A"} • Form: {compareReference.dosage_form}
                        </small>
                      </div>
                      <div className="text-end">
                        <span className="fs-5 fw-black text-primary">
                          {formatCurrency(compareReference.price)}
                        </span>
                        <div className="small text-muted">Per Unit Retail</div>
                      </div>
                    </div>
                  </div>

                  {/* Savings Callout Banner (if cheaper substitute exists) */}
                  {cheapestEquivalent &&
                    parseFloat(cheapestEquivalent.price || 0) < parseFloat(compareReference.price || 0) && (
                      <div className="p-3 rounded-4 mb-3 bg-emerald-50 border border-emerald-200 text-emerald-900 d-flex align-items-center gap-3">
                        <div
                          className="rounded-circle bg-emerald-600 text-white p-2.5 d-flex align-items-center justify-content-center flex-shrink-0"
                          style={{ width: "42px", height: "42px" }}
                        >
                          <Percent size={20} />
                        </div>
                        <div>
                          <div className="fw-black text-emerald-900">
                            Potential Savings:{" "}
                            {formatCurrency(
                              parseFloat(compareReference.price) - parseFloat(cheapestEquivalent.price)
                            )}{" "}
                            (
                            {(
                              ((parseFloat(compareReference.price) - parseFloat(cheapestEquivalent.price)) /
                                parseFloat(compareReference.price)) *
                              100
                            ).toFixed(1)}
                            % Off!)
                          </div>
                          <small className="text-emerald-700">
                            Switching to <strong>{cheapestEquivalent.name}</strong> by{" "}
                            {cheapestEquivalent.manufacturer} saves money with identical pharmacological efficacy!
                          </small>
                        </div>
                      </div>
                    )}

                  {/* Equivalent List Table */}
                  <div className="card rounded-4 border-0 shadow-sm overflow-hidden bg-white">
                    <div className="p-3 border-bottom bg-slate-50 d-flex align-items-center justify-content-between">
                      <span className="fw-bold small text-slate-800">
                        Available Market Alternatives ({equivalentMedicines.length})
                      </span>
                      <span className="badge bg-secondary bg-opacity-10 text-secondary rounded-pill small">
                        Sorted by lowest price
                      </span>
                    </div>

                    {compareLoading ? (
                      <div className="text-center py-4">
                        <div className="spinner-border spinner-border-sm text-primary" role="status"></div>
                        <p className="mt-2 text-muted small mb-0">Analyzing generic equivalents...</p>
                      </div>
                    ) : equivalentMedicines.length === 0 ? (
                      <div className="text-center py-4 text-muted small">
                        No other brands found with this exact generic molecule.
                      </div>
                    ) : (
                      <div className="table-responsive">
                        <table className="table table-hover align-middle mb-0">
                          <thead className="bg-light small text-uppercase text-muted" style={{ fontSize: "11px" }}>
                            <tr>
                              <th className="py-2.5 ps-3">Brand Name</th>
                              <th className="py-2.5">Manufacturer</th>
                              <th className="py-2.5">Strength / Form</th>
                              <th className="py-2.5 text-end pe-3">Price & Savings</th>
                            </tr>
                          </thead>
                          <tbody>
                            {equivalentMedicines.map((eq, idx) => {
                              const isRef = eq.id === compareReference.id;
                              const isCheapest = idx === 0;
                              const priceDiff =
                                parseFloat(compareReference.price || 0) - parseFloat(eq.price || 0);

                              return (
                                <tr key={eq.id} className={isRef ? "table-active fw-bold" : ""}>
                                  <td className="ps-3 py-3">
                                    <div className="d-flex align-items-center gap-2">
                                      <span className="fw-bold text-slate-900">{eq.name}</span>
                                      {isRef && (
                                        <span className="badge bg-primary text-white rounded-pill px-2 py-0.5" style={{ fontSize: "10px" }}>
                                          Selected
                                        </span>
                                      )}
                                      {isCheapest && !isRef && (
                                        <span className="badge bg-success text-white rounded-pill px-2 py-0.5" style={{ fontSize: "10px" }}>
                                          Lowest Price
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-3 text-muted small">{eq.manufacturer || "N/A"}</td>
                                  <td className="py-3 small">
                                    <span className="badge bg-light text-dark border me-1">{eq.strength}</span>
                                    <span>{eq.dosage_form}</span>
                                  </td>
                                  <td className="py-3 text-end pe-3">
                                    <div className="fw-black text-slate-900">{formatCurrency(eq.price)}</div>
                                    {!isRef && (
                                      <small
                                        className={priceDiff > 0 ? "text-success fw-bold" : "text-danger"}
                                        style={{ fontSize: "11px" }}
                                      >
                                        {priceDiff > 0
                                          ? `- ${formatCurrency(priceDiff)} cheaper`
                                          : `+ ${formatCurrency(Math.abs(priceDiff))} higher`}
                                      </small>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="p-3 bg-white border-top d-flex justify-content-end gap-2">
                  <button
                    className="btn btn-secondary rounded-pill px-4"
                    onClick={() => setCompareModalOpen(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===================== MODAL 2: DRUG MONOGRAPH / PASSPORT ===================== */}
      {monographModalOpen && activeMedicine && (
        <>
          <div
            className="modal-backdrop fade show"
            onClick={() => setMonographModalOpen(false)}
            style={{ zIndex: 9998 }}
          />
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            style={{ zIndex: 9999 }}
            onClick={(e) => {
              if (e.target.classList.contains("modal")) setMonographModalOpen(false);
            }}
          >
            <div className="modal-dialog modal-dialog-centered modal-md">
              <div className="modal-content rounded-4 border-0 shadow-2xl overflow-hidden">
                {/* Header */}
                <div
                  className="p-4 text-white position-relative"
                  style={{
                    background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)"
                  }}
                >
                  <button
                    type="button"
                    className="btn-close btn-close-white position-absolute top-0 end-0 m-3"
                    onClick={() => setMonographModalOpen(false)}
                  />
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <span className="badge bg-primary text-white rounded-pill px-2.5 py-1 small fw-bold">
                      FORMULARY MONOGRAPH
                    </span>
                    <span className="badge bg-light text-dark rounded-pill px-2 py-1 small">
                      SKU #{activeMedicine.id.toString().padStart(4, "0")}
                    </span>
                  </div>
                  <h3 className="fw-black mb-1">{activeMedicine.name}</h3>
                  <div className="text-slate-300 small d-flex align-items-center gap-1.5">
                    <FlaskConical size={13} />
                    <span>{activeMedicine.generic_name}</span>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4 bg-white">
                  {/* QR Code and Quick Specs */}
                  <div className="row g-3 align-items-center mb-3 pb-3 border-bottom">
                    <div className="col-4 text-center">
                      <div className="p-2 border rounded-3 d-inline-block bg-white shadow-sm">
                        <QRCode
                          value={`LORDS-DRUG-${activeMedicine.id}-${activeMedicine.name}-${activeMedicine.generic_name}`}
                          size={84}
                        />
                      </div>
                      <div className="small text-muted mt-1" style={{ fontSize: "10px" }}>
                        Digital Drug ID
                      </div>
                    </div>

                    <div className="col-8">
                      <div className="mb-2">
                        <small className="text-muted d-block" style={{ fontSize: "11px" }}>
                          MANUFACTURER
                        </small>
                        <strong className="text-slate-900 fs-6">
                          {activeMedicine.manufacturer || "Unspecified"}
                        </strong>
                      </div>
                      <div className="d-flex gap-3">
                        <div>
                          <small className="text-muted d-block" style={{ fontSize: "11px" }}>
                            STRENGTH
                          </small>
                          <strong className="text-slate-900">{activeMedicine.strength || "N/A"}</strong>
                        </div>
                        <div>
                          <small className="text-muted d-block" style={{ fontSize: "11px" }}>
                            FORM
                          </small>
                          <strong className="text-slate-900">{activeMedicine.dosage_form || "N/A"}</strong>
                        </div>
                        <div>
                          <small className="text-muted d-block" style={{ fontSize: "11px" }}>
                            PRICE
                          </small>
                          <strong className="text-primary fs-6">
                            {formatCurrency(activeMedicine.price)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Status & Indications */}
                  <div className="mb-3">
                    <label className="text-muted small fw-bold text-uppercase mb-1" style={{ fontSize: "11px" }}>
                      STATUS IN HOSPITALS & CLINICS
                    </label>
                    <div>
                      <span
                        className={`badge rounded-pill px-3 py-1.5 fw-bold ${
                          activeMedicine.is_active
                            ? "bg-success bg-opacity-10 text-success border border-success"
                            : "bg-secondary bg-opacity-10 text-secondary border border-secondary"
                        }`}
                      >
                        {activeMedicine.is_active
                          ? "● In Stock / Prescribable Formulary"
                          : "○ Inactive / Restricted"}
                      </span>
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="text-muted small fw-bold text-uppercase mb-1" style={{ fontSize: "11px" }}>
                      CLINICAL DESCRIPTION / USAGE
                    </label>
                    <div className="p-3 rounded-3 bg-light text-slate-800 small border">
                      {activeMedicine.description ||
                        "Standard generic formulation indicated for clinical therapy and prescription under certified medical supervision."}
                    </div>
                  </div>

                  {/* Timestamps */}
                  <div className="d-flex justify-content-between text-muted small border-top pt-2" style={{ fontSize: "11px" }}>
                    <span>Registered: {activeMedicine.created_at || "N/A"}</span>
                    <span>Last Updated: {activeMedicine.updated_at || "N/A"}</span>
                  </div>
                </div>

                {/* Footer */}
                <div className="p-3 bg-light border-top d-flex justify-content-between align-items-center">
                  <button
                    className="btn btn-sm btn-outline-info rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5"
                    onClick={(e) => {
                      setMonographModalOpen(false);
                      openCompareModal(activeMedicine, e);
                    }}
                  >
                    <Scale size={14} /> Compare Alternatives
                  </button>

                  <div className="d-flex gap-2">
                    <button
                      className="btn btn-sm btn-outline-primary rounded-pill px-3 py-1.5 fw-semibold d-inline-flex align-items-center gap-1.5"
                      onClick={(e) => {
                        setMonographModalOpen(false);
                        handleEdit(activeMedicine, e);
                      }}
                    >
                      <Edit3 size={14} /> Edit
                    </button>
                    <button
                      className="btn btn-sm btn-secondary rounded-pill px-3 py-1.5"
                      onClick={() => setMonographModalOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===================== ADD / EDIT SLIDE-OUT DRAWER ===================== */}
      {drawerOpen && (
        <>
          <div
            className="modal-backdrop fade show"
            onClick={() => setDrawerOpen(false)}
            style={{ zIndex: 9998 }}
          />

          <div
            className="profile-right-sidebar active shadow-2xl"
            style={{
              zIndex: 9999,
              width: "100%",
              maxWidth: "580px",
              right: 0,
              top: "70px",
              height: "calc(100vh - 70px)",
              background: "#ffffff"
            }}
          >
            {/* Drawer Close Button */}
            <button
              className="right-bar-close shadow-sm"
              onClick={() => setDrawerOpen(false)}
              title="Close panel"
            >
              <i className="fa-light fa-angle-right"></i>
            </button>

            <div className="top-panel d-flex flex-column" ref={drawerRef} style={{ height: "100%" }}>
              {/* Header */}
              <div
                className="p-3.5 border-bottom d-flex align-items-center justify-content-between"
                style={{
                  background: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                  color: "#ffffff"
                }}
              >
                <div className="d-flex align-items-center gap-2">
                  <div
                    className="rounded-3 p-1.5 text-white d-flex align-items-center justify-content-center"
                    style={{ background: "rgba(255, 255, 255, 0.15)" }}
                  >
                    <Pill size={18} />
                  </div>
                  <div>
                    <h5 className="fw-black mb-0 text-white">
                      {editingMedicine ? "Edit Medicine Formulation" : "Add New Generic Medicine"}
                    </h5>
                    <small className="text-slate-300" style={{ fontSize: "11px" }}>
                      {editingMedicine ? `Formulary ID #${editingMedicine.id}` : "Register in Cloud Master Formulary"}
                    </small>
                  </div>
                </div>
              </div>

              {/* Scrollable Form Body */}
              <OverlayScrollbarsComponent style={{ flex: 1 }}>
                <div className="p-4">
                  {/* Live Interactive Preview Card */}
                  <div className="card rounded-4 border border-primary-subtle p-3 mb-4 bg-primary-subtle bg-opacity-20 shadow-sm">
                    <span className="small text-primary fw-bold text-uppercase d-flex align-items-center gap-1 mb-2" style={{ fontSize: "10px" }}>
                      <Sparkles size={12} /> LIVE FORMULARY PREVIEW
                    </span>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <h5 className="fw-black text-slate-900 mb-0">
                        {formData.name || "Medicine Name"}
                      </h5>
                      <span className="fw-black text-primary fs-6">
                        {formatCurrency(formData.price || 0)}
                      </span>
                    </div>
                    <div className="small text-purple fw-bold mb-1">
                      <FlaskConical size={11} className="me-1 d-inline" />
                      {formData.genericName || "Generic Salt Molecule"}
                    </div>
                    <div className="d-flex align-items-center gap-2 text-muted small">
                      <span>{formData.manufacturer || "Manufacturer"}</span>
                      <span>•</span>
                      <span className="badge bg-white text-dark border">
                        {formData.strength || "Strength"}
                      </span>
                      <span>•</span>
                      <span className="badge bg-primary text-white">
                        {formData.dosageForm || "Form"}
                      </span>
                    </div>
                  </div>

                  {/* Input Form */}
                  <form onSubmit={handleSubmit}>
                    <div className="row g-3">
                      {/* Medicine Name */}
                      <div className="col-12 col-md-6">
                        <label className="form-label small fw-bold text-slate-700">
                          Medicine Brand Name <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control rounded-3"
                          placeholder="e.g., Crocin, Dolo 650, Napa"
                          value={formData.name}
                          onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                          required
                        />
                      </div>

                      {/* Generic Molecule Name */}
                      <div className="col-12 col-md-6">
                        <label className="form-label small fw-bold text-slate-700">
                          Generic Active Salt <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control rounded-3"
                          placeholder="e.g., Paracetamol, Pantoprazole"
                          value={formData.genericName}
                          onChange={(e) => setFormData((p) => ({ ...p, genericName: e.target.value }))}
                          required
                        />
                      </div>

                      {/* Manufacturer */}
                      <div className="col-12 col-md-6">
                        <label className="form-label small fw-bold text-slate-700">
                          Manufacturer / Pharma Lab
                        </label>
                        <input
                          type="text"
                          className="form-control rounded-3"
                          placeholder="e.g., Cipla, GSK, Pfizer, Sun Pharma"
                          value={formData.manufacturer}
                          onChange={(e) => setFormData((p) => ({ ...p, manufacturer: e.target.value }))}
                        />
                      </div>

                      {/* Retail Price */}
                      <div className="col-12 col-md-6">
                        <label className="form-label small fw-bold text-slate-700">
                          Retail Price (₹ INR) <span className="text-danger">*</span>
                        </label>
                        <div className="input-group">
                          <span className="input-group-text bg-light fw-bold">₹</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="form-control rounded-end-3"
                            placeholder="0.00"
                            value={formData.price}
                            onChange={(e) => setFormData((p) => ({ ...p, price: e.target.value }))}
                            required
                          />
                        </div>
                      </div>

                      {/* Strength */}
                      <div className="col-12 col-md-6">
                        <label className="form-label small fw-bold text-slate-700">
                          Strength (Dosage Unit)
                        </label>
                        <input
                          type="text"
                          className="form-control rounded-3 mb-1.5"
                          placeholder="e.g., 500mg, 650mg, 10ml"
                          value={formData.strength}
                          onChange={(e) => setFormData((p) => ({ ...p, strength: e.target.value }))}
                        />
                        {/* Quick strength chips */}
                        <div className="d-flex flex-wrap gap-1">
                          {["500mg", "650mg", "250mg", "40mg", "20mg", "10mg"].map((st) => (
                            <button
                              key={st}
                              type="button"
                              className="btn btn-outline-secondary btn-sm py-0 px-2 rounded-pill"
                              style={{ fontSize: "10.5px" }}
                              onClick={() => setFormData((p) => ({ ...p, strength: st }))}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Dosage Form */}
                      <div className="col-12 col-md-6">
                        <label className="form-label small fw-bold text-slate-700">
                          Dosage Form
                        </label>
                        <select
                          className="form-select rounded-3 mb-1.5"
                          value={formData.dosageForm}
                          onChange={(e) => setFormData((p) => ({ ...p, dosageForm: e.target.value }))}
                        >
                          {COMMON_DOSAGE_FORMS.map((form) => (
                            <option key={form} value={form}>
                              {form}
                            </option>
                          ))}
                        </select>
                        {/* Quick form chips */}
                        <div className="d-flex flex-wrap gap-1">
                          {["Tablet", "Capsule", "Syrup", "Injection"].map((f) => (
                            <button
                              key={f}
                              type="button"
                              className={`btn btn-sm py-0 px-2 rounded-pill ${
                                formData.dosageForm === f ? "btn-primary text-white" : "btn-outline-secondary"
                              }`}
                              style={{ fontSize: "10.5px" }}
                              onClick={() => setFormData((p) => ({ ...p, dosageForm: f }))}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Active Status Switch */}
                      <div className="col-12">
                        <div className="card rounded-3 p-3 bg-light border d-flex flex-row align-items-center justify-content-between">
                          <div>
                            <span className="fw-bold small text-slate-800 d-block">
                              Formulary In-Stock Status
                            </span>
                            <small className="text-muted" style={{ fontSize: "11px" }}>
                              When active, this drug is visible for clinical prescription and booking orders.
                            </small>
                          </div>
                          <div className="form-check form-switch m-0">
                            <input
                              className="form-check-input cursor-pointer"
                              type="checkbox"
                              checked={!!formData.is_active}
                              onChange={(e) => setFormData((p) => ({ ...p, is_active: e.target.checked }))}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Description / Indications */}
                      <div className="col-12">
                        <label className="form-label small fw-bold text-slate-700">
                          Clinical Description & Therapeutic Usage
                        </label>
                        <textarea
                          className="form-control rounded-3"
                          rows="3"
                          placeholder="e.g., Indicated for fever reduction, mild to moderate analgesia, acute pain management..."
                          value={formData.description}
                          onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                        ></textarea>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="d-flex gap-2 mt-4 pt-3 border-top">
                      <button
                        type="button"
                        className="btn btn-light rounded-pill px-4 w-50 fw-semibold"
                        onClick={() => setDrawerOpen(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="btn btn-primary rounded-pill px-4 w-50 fw-bold shadow"
                        disabled={formSubmitting}
                        style={{
                          background: "linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)",
                          border: "none"
                        }}
                      >
                        {formSubmitting ? (
                          <>
                            <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                            Saving...
                          </>
                        ) : editingMedicine ? (
                          "Update Formulation"
                        ) : (
                          "Save Formulation"
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              </OverlayScrollbarsComponent>
            </div>
          </div>
        </>
      )}
      </>
      )}
      </div>
    </>
  );
}
