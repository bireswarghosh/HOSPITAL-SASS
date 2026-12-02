/* eslint-disable react/no-unescaped-entities, react-hooks/exhaustive-deps, react-hooks/immutability, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck
'use client'

/**
 * Health Card & Family Membership Management — 1:1 port of the production
 * React screen (`FRONTEND/src/pages/cards/HealthCardManagement.jsx`).
 *
 * The markup, copy, state, receipt template and action flow are kept identical
 * so the migrated Next.js screen behaves exactly like the live React
 * application. Only the transport layer is adapted: the legacy
 * `axiosInstance` calls are routed to the `/api/v1/health-cards/*` handlers.
 */
import React, { useState, useEffect } from 'react';

type ApiError = Error & { response?: { data?: any; status?: number } }

const axiosInstance = {
  async request(method: string, url: string, body?: any) {
    const target = url.startsWith('/health-cards/')
      ? '/api/v1' + url
      : url

    const init: RequestInit = { method, cache: 'no-store' }
    if (body !== undefined) {
      init.body = JSON.stringify(body)
      init.headers = { 'Content-Type': 'application/json' }
    }

    const res = await fetch(target, init)
    let data: any
    try {
      data = await res.json()
    } catch {
      data = { success: false, message: `Request failed (${res.status})` }
    }

    if (!res.ok) {
      const error = new Error(data?.message || `Request failed (${res.status})`) as ApiError
      error.response = { data, status: res.status }
      throw error
    }

    return { data }
  },
  get(url: string) {
    return this.request('GET', url)
  },
  post(url: string, body?: any) {
    return this.request('POST', url, body)
  },
  put(url: string, body?: any) {
    return this.request('PUT', url, body)
  },
  delete(url: string) {
    return this.request('DELETE', url)
  },
}

const HealthCardManagement = () => {
  const [cards, setCards] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [total, setTotal] = useState(0);
  const [alertMsg, setAlertMsg] = useState({ type: '', text: '' });

  // Modals
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showBenefitModal, setShowBenefitModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  // View mode tab: Directory vs Daily Sales Audit Report
  const [activeTab, setActiveTab] = useState('directory'); // 'directory' | 'sales_report'
  const [reportFromDate, setReportFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1); // 1st day of current month
    return d.toISOString().slice(0, 10);
  });
  const [reportToDate, setReportToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [salesReportData, setSalesReportData] = useState([]);
  const [salesSummary, setSalesSummary] = useState({ totalRevenue: 0, totalCards: 0, totalMembers: 0 });
  const [salesLoading, setSalesLoading] = useState(false);

  // Selected Card for preview/renewal
  const [activeCardDetails, setActiveCardDetails] = useState(null);
  const [activeReceiptDetails, setActiveReceiptDetails] = useState(null);

  // Issue Card Form
  const initialIssueForm = {
    plan_id: '',
    primary_holder_name: '',
    primary_phone_no: '',
    primary_registration_id: '',
    primary_email: '',
    primary_address: '',
    purchase_amount_paid: '',
    payment_mode: 'CASH',
    payment_reference: '',
    members: [] // { member_name, relationship, age, gender, phone_no, gov_id_type, gov_id_number }
  };
  const [issueForm, setIssueForm] = useState(initialIssueForm);

  // Renewal Form
  const [renewForm, setRenewForm] = useState({ renewal_amount_paid: '', payment_mode: 'CASH', payment_reference: '', receipt_no: '' });

  // Benefit Checker Form
  const [benefitForm, setBenefitForm] = useState({ department: 'DIAGNOSTIC', bill_amount: '3000', member_id: '' });
  const [benefitResult, setBenefitResult] = useState(null);

  useEffect(() => {
    fetchPlans();
    fetchCards();
  }, []);

  const showAlert = (type, text) => {
    setAlertMsg({ type, text });
    setTimeout(() => setAlertMsg({ type: '', text: '' }), 5000);
  };

  const fetchPlans = async () => {
    try {
      const res = await axiosInstance.get('/health-cards/plans');
      if (res.data.success) {
        setPlans(res.data.plans || []);
      }
    } catch (err) {
      console.error('Failed to fetch plans:', err);
    }
  };

  const fetchCards = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/health-cards/list?query=${encodeURIComponent(searchQuery)}&status=${statusFilter}&limit=25`);
      if (res.data.success) {
        setCards(res.data.cards || []);
        setTotal(res.data.total || 0);
      }
    } catch (err) {
      console.error('Failed to fetch cards:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    fetchCards();
  };

  const fetchSalesReport = async () => {
    setSalesLoading(true);
    try {
      const res = await axiosInstance.get(`/health-cards/list?fromDate=${reportFromDate}&toDate=${reportToDate}&limit=200`);
      if (res.data?.success) {
        setSalesReportData(res.data.cards || []);
        setSalesSummary({
          totalRevenue: res.data.totalRevenue || 0,
          totalCards: res.data.total || 0,
          totalMembers: res.data.totalEnrolledMembers || 0
        });
      }
    } catch (err) {
      console.error('Failed to load health card sales report:', err);
    } finally {
      setSalesLoading(false);
    }
  };

  const exportSalesReportCSV = () => {
    if (!salesReportData || salesReportData.length === 0) {
      showAlert('warning', 'No sales records to export for selected dates');
      return;
    }
    const headers = ['Receipt No', 'Date', 'Card Number', 'Plan Name', 'Primary Holder', 'Phone', 'Members Covered', 'Amount Paid (INR)', 'Payment Mode', 'Issued By', 'Status'];
    const rows = salesReportData.map(c => [
      `HC-PAY-${c.id.toString().padStart(5, '0')}`,
      c.purchase_date?.slice(0, 10) || '',
      c.card_number,
      `"${c.plan_name}"`,
      `"${c.primary_holder_name}"`,
      c.primary_phone_no,
      c.enrolled_members_count || 1,
      c.purchase_amount_paid,
      c.payment_mode || 'CASH',
      `"${c.issued_by || 'Hospital Staff'}"`,
      c.status
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Health_Card_Sales_${reportFromDate}_to_${reportToDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const printSlipWindow = (details) => {
    if (!details || !details.card) return;
    const printWin = window.open('', '_blank', 'width=850,height=950');
    if (!printWin) {
      alert('Please allow popups to print the Money Receipt');
      return;
    }

    const { card, members = [], amountPaid, paymentMode, receiptNo, isRenewal } = details;
    const feePaid = parseFloat(amountPaid || card.purchase_amount_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
    const formattedDate = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Money Receipt - ${card.card_number}</title>
        <style>
          @page { size: A4 portrait; margin: 12mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 20px; font-size: 13px; line-height: 1.4; }
          .receipt-box { border: 2px solid #0284c7; border-radius: 8px; padding: 24px; position: relative; max-width: 800px; margin: 0 auto; background: #fff; }
          .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px; }
          .hospital-name { font-size: 22px; font-weight: 800; color: #0369a1; letter-spacing: 0.5px; margin: 0 0 4px 0; }
          .unit-tag { font-size: 11px; color: #64748b; font-weight: 600; text-transform: uppercase; margin-bottom: 6px; }
          .sub-text { font-size: 11px; color: #475569; margin: 2px 0; }
          .receipt-badge { display: inline-block; background: #f0f9ff; border: 1px solid #bae6fd; color: #0369a1; font-size: 12px; font-weight: 700; padding: 4px 16px; border-radius: 20px; text-transform: uppercase; margin-top: 8px; }
          .meta-grid { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 12px; background: #f8fafc; padding: 10px 14px; border-radius: 6px; border: 1px solid #e2e8f0; }
          .meta-col { display: flex; flex-direction: column; gap: 4px; }
          .holder-box { background: #f1f5f9; padding: 12px 14px; border-radius: 6px; margin-bottom: 16px; border-left: 4px solid #0284c7; }
          .table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
          .table th { background: #f8fafc; border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-weight: 600; }
          .table td { border: 1px solid #e2e8f0; padding: 6px 8px; }
          .benefits-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 10px 14px; margin-bottom: 16px; }
          .benefits-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; font-size: 11px; margin-top: 6px; }
          .benefit-item { background: #fff; padding: 6px; border-radius: 4px; border: 1px solid #dcfce7; text-align: center; }
          .benefit-val { font-size: 13px; font-weight: 700; color: #15803d; }
          .amount-box { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 2px solid #0284c7; border-radius: 6px; padding: 12px 16px; margin-bottom: 24px; }
          .amount-val { font-size: 20px; font-weight: 800; color: #16a34a; }
          .sign-row { display: flex; justify-content: space-between; margin-top: 40px; padding-top: 12px; }
          .sign-col { width: 220px; text-align: center; border-top: 1px solid #64748b; font-size: 11px; padding-top: 6px; color: #475569; }
          .footer-note { font-size: 10px; color: #94a3b8; text-align: center; margin-top: 20px; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
        </style>
      </head>
      <body>
        <div class="receipt-box">
          <div class="header">
            <h1 class="hospital-name">LORDS HEALTHCARE</h1>
            <div class="unit-tag">Unit of MJJ Enterprises Pvt. Ltd.</div>
            <div class="sub-text">13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah - 711102</div>
            <div class="sub-text">Helpline: <strong>8272904444</strong> | Toll Free: <strong>1800-309-0895</strong> | Email: contact@lordshealthcare.com</div>
            <div class="receipt-badge">${isRenewal ? 'Health Card Renewal Money Receipt' : 'Health Card Enrollment Money Receipt'}</div>
          </div>

          <div class="meta-grid">
            <div class="meta-col">
              <div>Receipt No: <strong style="font-family: monospace; color: #0284c7;">${receiptNo}</strong></div>
              <div>Issue Date: <strong>${card.purchase_date?.slice(0, 10) || formattedDate}</strong></div>
              <div>Payment Mode: <strong style="text-transform: uppercase;">${paymentMode}</strong></div>
            </div>
            <div class="meta-col" style="text-align: right;">
              <div>Card Number: <strong style="font-family: monospace; color: #16a34a; font-size: 14px;">${card.card_number}</strong></div>
              <div>Plan Name: <strong>${card.plan_name} (${card.plan_code})</strong></div>
              <div>Valid Thru: <strong style="color: #dc2626;">${card.expiry_date?.slice(0, 10)}</strong></div>
            </div>
          </div>

          <div class="holder-box">
            <div style="font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600;">Primary Card Holder</div>
            <div style="font-size: 15px; font-weight: 700; color: #0f172a; margin: 2px 0;">${card.primary_holder_name}</div>
            <div style="font-size: 12px; color: #334155;">
              <span>📱 Mobile: <strong>${card.primary_phone_no}</strong></span>
              ${card.primary_registration_id ? `<span style="margin-left: 16px;">UHID: <strong>${card.primary_registration_id}</strong></span>` : ''}
              ${card.primary_address ? `<span style="margin-left: 16px;">📍 ${card.primary_address}</span>` : ''}
            </div>
          </div>

          ${members && members.length > 0 ? `
            <div>
              <div style="font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 6px;">
                Covered Family Beneficiaries (${members.length} Members Enrolled):
              </div>
              <table class="table">
                <thead>
                  <tr>
                    <th style="width: 30px;">#</th>
                    <th>Member Full Name</th>
                    <th>Relationship</th>
                    <th>Age / Gender</th>
                    <th>Contact Phone</th>
                  </tr>
                </thead>
                <tbody>
                  ${members.map((m, idx) => `
                    <tr>
                      <td style="text-align: center;">${idx + 1}</td>
                      <td><strong>${m.member_name}</strong></td>
                      <td><span style="background: #f1f5f9; padding: 2px 8px; border-radius: 4px; font-weight: 600;">${m.relationship}</span></td>
                      <td>${m.age ? m.age + ' Y' : '—'} / ${m.gender || '—'}</td>
                      <td>${m.phone_no || '—'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : ''}

          <div class="benefits-box">
            <div style="font-size: 11px; font-weight: 700; color: #15803d; text-transform: uppercase;">
              Active Card Entitlements & Privileges (1-Year Coverage):
            </div>
            <div class="benefits-grid">
              <div class="benefit-item">
                <div style="color: #64748b;">OPD Consultations</div>
                <div class="benefit-val">${card.opd_discount_percent}% OFF</div>
              </div>
              <div class="benefit-item">
                <div style="color: #64748b;">Diagnostics & Lab</div>
                <div class="benefit-val">${card.diagnostic_discount_percent}% OFF</div>
              </div>
              <div class="benefit-item">
                <div style="color: #64748b;">IPD Bed Charges</div>
                <div class="benefit-val">${card.ipd_bed_discount_percent}% OFF</div>
              </div>
              <div class="benefit-item">
                <div style="color: #64748b;">Free Doctor Visits</div>
                <div class="benefit-val">${card.free_doctor_visits_remaining || card.plan_free_visits || 0} Visits</div>
              </div>
            </div>
          </div>

          <div class="amount-box">
            <div>
              <div style="font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600;">Total Fee Collected</div>
              <div style="font-size: 12px; color: #15803d; font-weight: 600;">STATUS: FULLY PAID & ACTIVE</div>
            </div>
            <div class="amount-val">₹${feePaid}</div>
          </div>

          <div class="sign-row">
            <div class="sign-col">Card Holder / Patient Signature</div>
            <div class="sign-col">Authorized Billing Desk Stamp & Sign</div>
          </div>

          <div class="footer-note">
            This is a computer-generated official payment receipt for Lords Healthcare Health Card & Membership Program.<br/>
            Please present this receipt or digital card at the hospital billing desk to avail benefits across OPD, IPD, and Diagnostics.
          </div>
        </div>
        <script>
          window.onload = function() {
            window.focus();
            window.print();
          };
        </script>
      </body>
      </html>
    `;

    printWin.document.open();
    printWin.document.write(htmlContent);
    printWin.document.close();
  };

  const handleOpenIssue = () => {
    setIssueForm({
      ...initialIssueForm,
      plan_id: plans[0]?.id || ''
    });
    setShowIssueModal(true);
  };

  const handleAddMember = () => {
    const selectedPlan = plans.find(p => String(p.id) === String(issueForm.plan_id));
    const maxAllowed = selectedPlan ? selectedPlan.max_members_allowed : 4;
    if (1 + issueForm.members.length >= maxAllowed) {
      showAlert('warning', `Selected plan allows maximum ${maxAllowed} members in total.`);
      return;
    }

    setIssueForm({
      ...issueForm,
      members: [
        ...issueForm.members,
        { member_name: '', relationship: 'SPOUSE', age: '', gender: 'F', phone_no: '', gov_id_type: 'Aadhaar', gov_id_number: '' }
      ]
    });
  };

  const handleRemoveMember = (index) => {
    const updated = [...issueForm.members];
    updated.splice(index, 1);
    setIssueForm({ ...issueForm, members: updated });
  };

  const handleMemberChange = (index, field, value) => {
    const updated = [...issueForm.members];
    updated[index][field] = value;
    setIssueForm({ ...issueForm, members: updated });
  };

  const handlePlanSelect = (planId) => {
    const plan = plans.find(p => String(p.id) === String(planId));
    setIssueForm({
      ...issueForm,
      plan_id: planId,
      purchase_amount_paid: plan ? plan.card_price : ''
    });
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await axiosInstance.post('/health-cards/issue', issueForm);
      if (res.data.success) {
        showAlert('success', `Health Card Issued! Card No: ${res.data.card_number}`);
        setShowIssueModal(false);
        fetchCards();
        // Load details for instant Payment Slip & Receipt
        try {
          const cardRes = await axiosInstance.get(`/health-cards/card/${res.data.card_number}`);
          if (cardRes.data?.success) {
            setActiveReceiptDetails({
              ...cardRes.data,
              isRenewal: false,
              amountPaid: issueForm.purchase_amount_paid,
              paymentMode: issueForm.payment_mode || 'CASH',
              paymentReference: issueForm.payment_reference || '',
              receiptNo: `HC-PAY-${cardRes.data.card.id.toString().padStart(5, '0')}`
            });
            setShowReceiptModal(true);
          }
        } catch (slipErr) {
          console.warn('Receipt display note:', slipErr);
        }
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || (err.response?.status === 404 ? 'Health Card service endpoint not reachable. Please check backend.' : err.message) || 'Failed to issue card';
      showAlert('danger', errMsg);
    }
  };

  const handleOpenReceipt = async (card) => {
    try {
      const res = await axiosInstance.get(`/health-cards/card/${card.card_number}`);
      if (res.data.success) {
        setActiveReceiptDetails({
          ...res.data,
          isRenewal: false,
          amountPaid: res.data.card.purchase_amount_paid,
          paymentMode: res.data.card.payment_mode || 'CASH',
          paymentReference: res.data.card.payment_reference || '',
          receiptNo: `HC-PAY-${res.data.card.id.toString().padStart(5, '0')}`
        });
        setShowReceiptModal(true);
      }
    } catch (err) {
      showAlert('danger', 'Failed to fetch card details for receipt');
    }
  };

  const handleViewCard = async (card) => {
    try {
      const res = await axiosInstance.get(`/health-cards/card/${card.card_number}`);
      if (res.data.success) {
        setActiveCardDetails(res.data);
        setShowPreviewModal(true);
      }
    } catch (err) {
      showAlert('danger', 'Failed to fetch card details');
    }
  };

  const handleOpenRenew = async (card) => {
    try {
      const res = await axiosInstance.get(`/health-cards/card/${card.card_number}`);
      if (res.data.success) {
        setActiveCardDetails(res.data);
        setRenewForm({
          renewal_amount_paid: res.data.card.renewal_price || 500,
          payment_mode: 'CASH',
          payment_reference: '',
          receipt_no: `RNW-${Date.now().toString().slice(-6)}`
        });
        setShowRenewModal(true);
      }
    } catch (err) {
      showAlert('danger', 'Failed to fetch card details for renewal');
    }
  };

  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (!activeCardDetails) return;
    try {
      const res = await axiosInstance.post('/health-cards/renew', {
        card_id: activeCardDetails.card.id,
        ...renewForm
      });
      if (res.data.success) {
        showAlert('success', res.data.message);
        setShowRenewModal(false);
        fetchCards();
        // Load details for instant Renewal Payment Slip & Receipt
        try {
          const cardRes = await axiosInstance.get(`/health-cards/card/${activeCardDetails.card.card_number}`);
          if (cardRes.data?.success) {
            setActiveReceiptDetails({
              ...cardRes.data,
              isRenewal: true,
              amountPaid: renewForm.renewal_amount_paid,
              paymentMode: renewForm.payment_mode || 'CASH',
              paymentReference: renewForm.payment_reference || '',
              receiptNo: renewForm.receipt_no || `RNW-${Date.now().toString().slice(-6)}`
            });
            setShowReceiptModal(true);
          }
        } catch (slipErr) {
          console.warn('Receipt display note:', slipErr);
        }
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Renewal failed');
    }
  };

  const handleOpenBenefitChecker = async (card) => {
    try {
      const res = await axiosInstance.get(`/health-cards/card/${card.card_number}`);
      if (res.data.success) {
        setActiveCardDetails(res.data);
        setBenefitResult(null);
        setShowBenefitModal(true);
      }
    } catch (err) {
      showAlert('danger', 'Failed to fetch card details');
    }
  };

  const handleCalculateBenefit = async (e) => {
    e.preventDefault();
    if (!activeCardDetails) return;
    try {
      const res = await axiosInstance.post('/health-cards/apply-benefit', {
        card_number: activeCardDetails.card.card_number,
        ...benefitForm
      });
      if (res.data.success) {
        setBenefitResult(res.data);
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Failed to calculate benefit');
    }
  };

  return (
    <>
      <link rel="stylesheet" href="/assets/css/pm-bootstrap.css" precedence="health-cards" />
      <link rel="stylesheet" href="/assets/css/pm-fontawesome.css" precedence="health-cards" />
      <link rel="stylesheet" href="/assets/css/pm-extra.css?v=3" precedence="health-cards" />
    <div className="main-content legacy-pm">
      <div className="dashboard-breadcrumb mb-25 d-flex justify-content-between align-items-center">
        <div>
          <h2>Health Card & Family Membership Management</h2>
          <p className="text-muted mb-0">Issue, renew, and manage patient health cards, family member entitlements, and digital pass printing.</p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenIssue}>
          <i className="fa-light fa-id-card me-1"></i> Issue New Health Card
        </button>
      </div>

      {alertMsg.text && (
        <div className={`alert alert-${alertMsg.type} alert-dismissible fade show`} role="alert">
          {alertMsg.text}
          <button type="button" className="btn-close" onClick={() => setAlertMsg({ type: '', text: '' })}></button>
        </div>
      )}

      {/* View Mode Navigation Tabs */}
      <ul className="nav nav-pills mb-4 gap-2 bg-white p-2 rounded shadow-sm border">
        <li className="nav-item">
          <button 
            className={`nav-link px-4 fw-semibold ${activeTab === 'directory' ? 'active' : ''}`}
            onClick={() => setActiveTab('directory')}
          >
            <i className="fa-light fa-id-card me-2"></i> Health Cards Directory
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link px-4 fw-semibold ${activeTab === 'sales_report' ? 'active' : ''}`}
            onClick={() => { setActiveTab('sales_report'); fetchSalesReport(); }}
          >
            <i className="fa-light fa-chart-line-up me-2"></i> Daily Card Sales & Revenue Audit Report
          </button>
        </li>
      </ul>

      {/* ========================================================================= */}
      {/* TAB 1: HEALTH CARDS DIRECTORY */}
      {/* ========================================================================= */}
      {activeTab === 'directory' && (
        <>
          {/* Filter & Search Bar */}
          <div className="card border-0 shadow-sm mb-4">
            <div className="card-body">
              <form onSubmit={handleSearch} className="row g-3">
                <div className="col-md-5">
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search Card No, Primary Holder Name, or Phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <div className="col-md-3">
                  <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="">All Statuses</option>
                    <option value="ACTIVE">Active Only</option>
                    <option value="EXPIRED">Expired</option>
                  </select>
                </div>
                <div className="col-md-2">
                  <button type="submit" className="btn btn-outline-primary w-100">
                    <i className="fa-light fa-filter me-1"></i> Filter
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Cards Table */}
          <div className="card border-0 shadow-sm">
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Card Number</th>
                      <th>Primary Holder</th>
                      <th>Plan</th>
                      <th>Phone</th>
                      <th>Expiry Date</th>
                      <th>Members</th>
                      <th>Status</th>
                      <th className="text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan="8" className="text-center py-4">Loading cards...</td></tr>
                    ) : cards.length === 0 ? (
                      <tr><td colSpan="8" className="text-center py-4 text-muted">No health cards found</td></tr>
                    ) : (
                      cards.map(c => {
                        const isExpired = new Date(c.expiry_date) < new Date();
                        return (
                          <tr key={c.id}>
                            <td>
                              <span className="badge bg-light text-primary border font-monospace fs-6">
                                {c.card_number}
                              </span>
                            </td>
                            <td className="fw-semibold">{c.primary_holder_name}</td>
                            <td><span className="badge bg-secondary">{c.plan_name}</span></td>
                            <td>{c.primary_phone_no}</td>
                            <td className={isExpired ? 'text-danger fw-bold' : ''}>
                              {c.expiry_date?.slice(0, 10)}
                            </td>
                            <td>
                              <span className="badge bg-info-subtle text-info border border-info">
                                <i className="fa-light fa-users me-1"></i>{c.enrolled_members_count} Enrolled
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${isExpired || c.status === 'EXPIRED' ? 'bg-danger' : 'bg-success'}`}>
                                {isExpired ? 'EXPIRED' : c.status}
                              </span>
                            </td>
                            <td className="text-center">
                              <div className="btn-group btn-group-sm">
                                <button className="btn btn-outline-primary" title="View / Print Digital Card" onClick={() => handleViewCard(c)}>
                                  <i className="fa-light fa-eye"></i> Digital Card
                                </button>
                                <button className="btn btn-outline-info" title="Payment Receipt / Slip" onClick={() => handleOpenReceipt(c)}>
                                  <i className="fa-light fa-receipt"></i> Slip
                                </button>
                                <button className="btn btn-outline-success" title="Calculate Benefits" onClick={() => handleOpenBenefitChecker(c)}>
                                  <i className="fa-light fa-calculator"></i> Benefits
                                </button>
                                <button className="btn btn-outline-warning text-dark" title="Renew Card" onClick={() => handleOpenRenew(c)}>
                                  <i className="fa-light fa-rotate-right"></i> Renew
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
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: DAILY CARD SALES & REVENUE AUDIT REPORT */}
      {/* ========================================================================= */}
      {activeTab === 'sales_report' && (
        <div>
          {/* Date Range Filter Bar */}
          <div className="card border-0 shadow-sm mb-4">
            <div className="card-body">
              <div className="row g-3 align-items-end">
                <div className="col-md-3">
                  <label className="form-label small fw-bold">From Date</label>
                  <input 
                    type="date" 
                    className="form-control"
                    value={reportFromDate}
                    onChange={(e) => setReportFromDate(e.target.value)}
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-bold">To Date</label>
                  <input 
                    type="date" 
                    className="form-control"
                    value={reportToDate}
                    onChange={(e) => setReportToDate(e.target.value)}
                  />
                </div>
                <div className="col-md-3 d-flex gap-2">
                  <button 
                    type="button" 
                    className="btn btn-primary w-100" 
                    onClick={fetchSalesReport}
                    disabled={salesLoading}
                  >
                    <i className="fa-light fa-rotate me-1"></i> {salesLoading ? 'Loading...' : 'Generate Report'}
                  </button>
                </div>
                <div className="col-md-3 text-end">
                  <button 
                    type="button" 
                    className="btn btn-outline-success w-100"
                    onClick={exportSalesReportCSV}
                    disabled={salesLoading || salesReportData.length === 0}
                  >
                    <i className="fa-light fa-file-excel me-1"></i> Export to CSV / Excel
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sales Summary KPI Cards */}
          <div className="row g-3 mb-4">
            <div className="col-md-4">
              <div className="card border-0 shadow-sm p-3 border-start border-4 border-primary">
                <span className="text-muted small fw-bold">CARDS SOLD / ISSUED</span>
                <h2 className="fw-bold text-primary my-1">{salesSummary.totalCards}</h2>
                <small className="text-muted">Cards enrolled between selected dates</small>
              </div>
            </div>
            <div className="col-md-4">
              <div className="card border-0 shadow-sm p-3 border-start border-4 border-success">
                <span className="text-muted small fw-bold">TOTAL REVENUE COLLECTED</span>
                <h2 className="fw-bold text-success my-1">₹{salesSummary.totalRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</h2>
                <small className="text-muted">Total card fees & renewal payments collected</small>
              </div>
            </div>
            <div className="col-md-4">
              <div className="card border-0 shadow-sm p-3 border-start border-4 border-info">
                <span className="text-muted small fw-bold">TOTAL MEMBERS COVERED</span>
                <h2 className="fw-bold text-info my-1">{salesSummary.totalMembers}</h2>
                <small className="text-muted">Total primary & family beneficiaries protected</small>
              </div>
            </div>
          </div>

          {/* Detailed Sales Report Table */}
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <h5 className="mb-0 fw-bold">Health Card Sales & Enrollment Audit Ledger</h5>
              <span className="badge bg-secondary">{salesReportData.length} records</span>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Receipt #</th>
                      <th>Date</th>
                      <th>Card Number</th>
                      <th>Plan Name</th>
                      <th>Primary Holder</th>
                      <th>Phone</th>
                      <th className="text-center">Members</th>
                      <th className="text-end">Amount Paid</th>
                      <th>Mode</th>
                      <th>Issued By</th>
                      <th className="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesLoading ? (
                      <tr><td colSpan="11" className="text-center py-4">Loading sales report data...</td></tr>
                    ) : salesReportData.length === 0 ? (
                      <tr><td colSpan="11" className="text-center py-4 text-muted">No card sales found in this date range</td></tr>
                    ) : (
                      salesReportData.map(c => (
                        <tr key={c.id}>
                          <td>
                            <strong className="font-monospace text-primary small">
                              HC-PAY-{c.id.toString().padStart(5, '0')}
                            </strong>
                          </td>
                          <td className="small">{c.purchase_date?.slice(0, 10)}</td>
                          <td>
                            <span className="badge bg-light text-dark border font-monospace">
                              {c.card_number}
                            </span>
                          </td>
                          <td className="fw-semibold small">{c.plan_name}</td>
                          <td className="fw-semibold">{c.primary_holder_name}</td>
                          <td className="small">{c.primary_phone_no}</td>
                          <td className="text-center">
                            <span className="badge bg-info-subtle text-info border border-info">
                              {c.enrolled_members_count} Covered
                            </span>
                          </td>
                          <td className="text-end fw-bold text-success">
                            ₹{parseFloat(c.purchase_amount_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td>
                            <span className="badge bg-light text-dark border text-uppercase small">
                              {c.payment_mode || 'CASH'}
                            </span>
                          </td>
                          <td className="small text-muted">{c.issued_by || 'Staff'}</td>
                          <td className="text-center">
                            <button 
                              type="button" 
                              className="btn btn-sm btn-outline-primary"
                              title="Print Official Money Receipt"
                              onClick={() => handleOpenReceipt(c)}
                            >
                              <i className="fa-light fa-receipt me-1"></i> Print Slip
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ISSUE NEW HEALTH CARD */}
      {showIssueModal && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable my-4">
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-primary text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-id-card me-2"></i> Issue New Health Card
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowIssueModal(false)}></button>
              </div>
              <form onSubmit={handleIssueSubmit}>
                <div className="modal-body">
                  {/* Step 1: Select Plan */}
                  <div className="row g-3 mb-4">
                    <div className="col-12"><h6 className="border-bottom pb-2">1. Select Plan</h6></div>
                    <div className="col-md-6">
                      <label className="form-label fw-bold">Select Healthcare Plan *</label>
                      <select
                        className="form-select"
                        value={issueForm.plan_id}
                        onChange={(e) => handlePlanSelect(e.target.value)}
                        required
                      >
                        <option value="">-- Choose Plan --</option>
                        {plans.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.plan_name} — ₹{parseFloat(p.card_price).toLocaleString()} (Max {p.max_members_allowed} Members)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fw-bold">Amount Paid (₹) *</label>
                      <input
                        type="number"
                        className="form-control"
                        value={issueForm.purchase_amount_paid}
                        onChange={(e) => setIssueForm({ ...issueForm, purchase_amount_paid: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label fw-bold">Payment Mode</label>
                      <select
                        className="form-select"
                        value={issueForm.payment_mode}
                        onChange={(e) => setIssueForm({ ...issueForm, payment_mode: e.target.value })}
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI / QR</option>
                        <option value="CARD">Debit/Credit Card</option>
                        <option value="NETBANKING">Net Banking</option>
                      </select>
                    </div>
                  </div>

                  {/* Step 2: Primary Holder Details - Direct Random Input, No Search API Restriction */}
                  <div className="row g-3 mb-4">
                    <div className="col-12"><h6 className="border-bottom pb-2">2. Primary Card Holder Information (SELF)</h6></div>
                    
                    <div className="col-md-6">
                      <label className="form-label small fw-bold">Primary Holder Full Name *</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="Enter primary member full name"
                        value={issueForm.primary_holder_name}
                        onChange={(e) => setIssueForm({ ...issueForm, primary_holder_name: e.target.value })}
                        required 
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-bold">Primary Mobile Number (10 digits) *</label>
                      <input 
                        type="tel" 
                        maxLength={10}
                        className="form-control font-monospace" 
                        placeholder="e.g. 8145424329"
                        value={issueForm.primary_phone_no}
                        onChange={(e) => setIssueForm({ ...issueForm, primary_phone_no: e.target.value.replace(/\D/g, '') })}
                        required 
                      />
                      <small className="text-muted">Enter any valid 10-digit mobile number</small>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Hospital Registration No (Optional)</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="e.g. A-000587/26-27"
                        value={issueForm.primary_registration_id}
                        onChange={(e) => setIssueForm({ ...issueForm, primary_registration_id: e.target.value })} 
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Email (Optional)</label>
                      <input 
                        type="email" 
                        className="form-control"
                        placeholder="patient@example.com"
                        value={issueForm.primary_email}
                        onChange={(e) => setIssueForm({ ...issueForm, primary_email: e.target.value })} 
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Residential Address</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="City, Pin Code"
                        value={issueForm.primary_address}
                        onChange={(e) => setIssueForm({ ...issueForm, primary_address: e.target.value })} 
                      />
                    </div>
                  </div>

                  {/* Step 3: Family Members */}
                  <div className="mb-4">
                    <div className="d-flex justify-content-between align-items-center border-bottom pb-2 mb-3">
                      <h6 className="mb-0">3. Family Members / Beneficiaries Covered</h6>
                      <button type="button" className="btn btn-sm btn-outline-success" onClick={handleAddMember}>
                        <i className="fa-light fa-user-plus me-1"></i> + Add Family Member
                      </button>
                    </div>

                    {issueForm.members.length === 0 ? (
                      <p className="text-muted small">Only the primary card holder is currently enrolled. Click "+ Add Family Member" to add spouse, parents, or children.</p>
                    ) : (
                      <div className="table-responsive">
                        <table className="table table-bordered align-middle">
                          <thead className="table-light">
                            <tr>
                              <th>#</th>
                              <th>Member Name *</th>
                              <th>Relationship *</th>
                              <th>Age</th>
                              <th>Gender</th>
                              <th>Phone</th>
                              <th>Govt ID (Aadhaar / Voter)</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {issueForm.members.map((m, idx) => (
                              <tr key={idx}>
                                <td>{idx + 1}</td>
                                <td>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    placeholder="Full Name"
                                    value={m.member_name}
                                    onChange={(e) => handleMemberChange(idx, 'member_name', e.target.value)}
                                    required
                                  />
                                </td>
                                <td>
                                  <select
                                    className="form-select form-select-sm"
                                    value={m.relationship}
                                    onChange={(e) => handleMemberChange(idx, 'relationship', e.target.value)}
                                  >
                                    <option value="SPOUSE">Spouse</option>
                                    <option value="FATHER">Father</option>
                                    <option value="MOTHER">Mother</option>
                                    <option value="SON">Son</option>
                                    <option value="DAUGHTER">Daughter</option>
                                    <option value="BROTHER">Brother</option>
                                    <option value="SISTER">Sister</option>
                                    <option value="OTHER">Other</option>
                                  </select>
                                </td>
                                <td style={{ width: '80px' }}>
                                  <input
                                    type="number"
                                    className="form-control form-control-sm"
                                    placeholder="Age"
                                    value={m.age}
                                    onChange={(e) => handleMemberChange(idx, 'age', e.target.value)}
                                  />
                                </td>
                                <td style={{ width: '90px' }}>
                                  <select
                                    className="form-select form-select-sm"
                                    value={m.gender}
                                    onChange={(e) => handleMemberChange(idx, 'gender', e.target.value)}
                                  >
                                    <option value="M">Male</option>
                                    <option value="F">Female</option>
                                    <option value="O">Other</option>
                                  </select>
                                </td>
                                <td>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    placeholder="Mobile"
                                    value={m.phone_no}
                                    onChange={(e) => handleMemberChange(idx, 'phone_no', e.target.value)}
                                  />
                                </td>
                                <td>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    placeholder="ID Number"
                                    value={m.gov_id_number}
                                    onChange={(e) => handleMemberChange(idx, 'gov_id_number', e.target.value)}
                                  />
                                </td>
                                <td className="text-center">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-danger"
                                    onClick={() => handleRemoveMember(idx)}
                                  >
                                    <i className="fa-light fa-trash"></i>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowIssueModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary px-4">Confirm & Issue Card</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: DIGITAL CARD PREVIEW & PRINT */}
      {showPreviewModal && activeCardDetails && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.7)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable my-4">
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-dark text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-id-card-clip me-2 text-warning"></i> Digital Healthcare Privilege Pass
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowPreviewModal(false)}></button>
              </div>
              <div className="modal-body p-4" id="printableCardArea">
                {/* Visual PVC Style Card Container */}
                <div 
                  className="rounded-4 p-4 text-white shadow-lg position-relative overflow-hidden mb-4"
                  style={{ 
                    background: 'linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)',
                    minHeight: '260px',
                    border: '2px solid rgba(255,255,255,0.1)'
                  }}
                >
                  <div className="d-flex justify-content-between align-items-start mb-4">
                    <div>
                      <h3 className="fw-bold tracking-wider text-uppercase mb-0 text-white">LORDS PARIBAR CARD</h3>
                      <span className="badge bg-warning text-dark mt-1 text-uppercase fw-bold">
                        {activeCardDetails.card.plan_name}
                      </span>
                    </div>
                    <div className="text-end">
                      <span className="small text-white-50 d-block">CARD NUMBER</span>
                      <h4 className="font-monospace text-warning mb-0">{activeCardDetails.card.card_number}</h4>
                    </div>
                  </div>

                  <div className="row align-items-end mt-4">
                    <div className="col-8">
                      <span className="small text-white-50 d-block">PRIMARY CARD HOLDER</span>
                      <h4 className="mb-2 text-white">{activeCardDetails.card.primary_holder_name}</h4>
                      <div className="small text-white-50">
                        <i className="fa-light fa-phone me-1"></i> {activeCardDetails.card.primary_phone_no}
                      </div>
                    </div>
                    <div className="col-4 text-end">
                      <span className="small text-white-50 d-block">VALID THRU</span>
                      <h5 className="font-monospace text-white mb-0">{activeCardDetails.card.expiry_date?.slice(0, 10)}</h5>
                      <span className="badge bg-success mt-1">{activeCardDetails.card.status}</span>
                    </div>
                  </div>
                </div>

                {/* Enrolled Family Members Table */}
                <h6 className="fw-bold mb-2">Covered Beneficiary Members</h6>
                <table className="table table-bordered align-middle small mb-3">
                  <thead className="table-light">
                    <tr>
                      <th>Name</th>
                      <th>Relationship</th>
                      <th>Age / Gender</th>
                      <th>Contact</th>
                      <th>ID Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeCardDetails.members?.map(m => (
                      <tr key={m.id}>
                        <td className="fw-bold">{m.member_name}</td>
                        <td><span className="badge bg-light text-dark border">{m.relationship}</span></td>
                        <td>{m.age ? `${m.age}Y` : '—'} / {m.gender || '—'}</td>
                        <td>{m.phone_no || '—'}</td>
                        <td>{m.gov_id_number || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Plan Benefits Summary */}
                <div className="alert alert-light border small py-2 d-flex justify-content-between">
                  <span>OPD Discount: <strong>{parseFloat(activeCardDetails.card.opd_discount_percent)}%</strong></span>
                  <span>Diagnostic Discount: <strong>{parseFloat(activeCardDetails.card.diagnostic_discount_percent)}%</strong></span>
                  <span>IPD Bed Discount: <strong>{parseFloat(activeCardDetails.card.ipd_bed_discount_percent)}%</strong></span>
                  <span>Free Visits Left: <strong>{activeCardDetails.card.free_doctor_visits_remaining || 0}</strong></span>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowPreviewModal(false)}>Close</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                  <i className="fa-light fa-print me-1"></i> Print Digital Card
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: CARD RENEWAL */}
      {showRenewModal && activeCardDetails && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-dialog-centered my-4" style={{ maxWidth: '520px' }}>
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-warning text-dark py-3 px-4">
                <h5 className="modal-title fw-bold mb-0">
                  <i className="fa-light fa-rotate-right me-2"></i> Renew Health Card
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowRenewModal(false)}></button>
              </div>
              <form onSubmit={handleRenewSubmit}>
                <div className="modal-body p-4">
                  <div className="alert alert-light border small mb-3">
                    <div>Card No: <strong className="text-primary">{activeCardDetails.card.card_number}</strong></div>
                    <div>Holder: <strong>{activeCardDetails.card.primary_holder_name}</strong></div>
                    <div>Current Expiry: <strong>{activeCardDetails.card.expiry_date?.slice(0, 10)}</strong></div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Renewal Fee (₹) *</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control form-control-lg"
                      value={renewForm.renewal_amount_paid}
                      onChange={(e) => setRenewForm({ ...renewForm, renewal_amount_paid: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Payment Mode</label>
                    <select
                      className="form-select"
                      value={renewForm.payment_mode}
                      onChange={(e) => setRenewForm({ ...renewForm, payment_mode: e.target.value })}
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI / QR</option>
                      <option value="CARD">Card</option>
                      <option value="NETBANKING">Net Banking</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Receipt / Transaction No</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. REC-12345"
                      value={renewForm.receipt_no}
                      onChange={(e) => setRenewForm({ ...renewForm, receipt_no: e.target.value })}
                    />
                  </div>
                </div>

                <div className="modal-footer bg-light py-2 px-4 border-top">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowRenewModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-warning text-dark px-4 fw-semibold">
                    <i className="fa-light fa-check me-1"></i> Confirm Renewal (+12 Months)
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: BENEFIT CHECKER */}
      {showBenefitModal && activeCardDetails && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-dialog-centered my-4" style={{ maxWidth: '520px' }}>
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-info text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-calculator me-2"></i> Health Card Benefit Calculator
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowBenefitModal(false)}></button>
              </div>
              <form onSubmit={handleCalculateBenefit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label fw-bold">Department</label>
                    <select
                      className="form-select"
                      value={benefitForm.department}
                      onChange={(e) => setBenefitForm({ ...benefitForm, department: e.target.value })}
                    >
                      <option value="DIAGNOSTIC">Diagnostic / Lab Tests</option>
                      <option value="OPD">OPD Consultation</option>
                      <option value="IPD">IPD Service & Bed</option>
                      <option value="PHARMACY">Pharmacy / Medicine</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-bold">Bill Amount (₹) *</label>
                    <input
                      type="number"
                      className="form-control form-control-lg"
                      value={benefitForm.bill_amount}
                      onChange={(e) => setBenefitForm({ ...benefitForm, bill_amount: e.target.value })}
                      required
                    />
                  </div>

                  <button type="submit" className="btn btn-info text-white w-100 mb-3">
                    Calculate Discount
                  </button>

                  {benefitResult && (
                    <div className="bg-light p-3 rounded border">
                      <div className="d-flex justify-content-between mb-1">
                        <span>Original Bill:</span>
                        <strong>₹{benefitResult.original_amount}</strong>
                      </div>
                      <div className="d-flex justify-content-between mb-1 text-success">
                        <span>Health Card Discount ({benefitResult.discount_percent}%):</span>
                        <strong>- ₹{benefitResult.discount_amount}</strong>
                      </div>
                      <hr className="my-2" />
                      <div className="d-flex justify-content-between fs-5 text-primary">
                        <span>Final Payable:</span>
                        <strong>₹{benefitResult.payable_amount}</strong>
                      </div>
                      <small className="text-muted d-block mt-2">{benefitResult.benefit_details}</small>
                    </div>
                  )}
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setShowBenefitModal(false)}>Close</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: HEALTH CARD PAYMENT SLIP & MONEY RECEIPT */}
      {showReceiptModal && activeReceiptDetails && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.75)', zIndex: 1065, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered my-4">
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-primary text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-receipt me-2"></i> Health Card Payment Slip / Money Receipt
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowReceiptModal(false)}></button>
              </div>

              <div className="modal-body p-4" id="printablePaymentSlipArea">
                <div className="border rounded-3 p-4 bg-white" style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}>
                  {/* Hospital Header */}
                  <div className="text-center pb-3 border-bottom mb-3">
                    <h3 className="fw-bold mb-1 text-primary" style={{ letterSpacing: '0.5px' }}>LORDS HEALTHCARE</h3>
                    <p className="text-muted small mb-1">13/3, Circular 2nd Bye Lane, Kona Expressway, Shibpur, Howrah - 711102</p>
                    <p className="small mb-1">Helpline: <strong>8272904444 | Toll Free: 1800-309-0895</strong></p>
                    <div className="badge bg-light text-dark border px-3 py-1 fs-6 mt-1 text-uppercase fw-bold">
                      {activeReceiptDetails.isRenewal ? 'Health Card Renewal Payment Slip' : 'Health Card Enrollment Money Receipt'}
                    </div>
                  </div>

                  {/* Receipt Meta */}
                  <div className="row g-2 mb-3 small">
                    <div className="col-6">
                      <div>Receipt No: <strong className="font-monospace text-primary">{activeReceiptDetails.receiptNo}</strong></div>
                      <div>Date & Time: <strong>{new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</strong></div>
                      <div>Payment Mode: <strong className="badge bg-secondary">{activeReceiptDetails.paymentMode}</strong></div>
                    </div>
                    <div className="col-6 text-end">
                      <div>Card Number: <strong className="font-monospace text-success fs-6">{activeReceiptDetails.card.card_number}</strong></div>
                      <div>Plan Code: <strong className="font-monospace">{activeReceiptDetails.card.plan_code}</strong></div>
                      <div>Valid Thru: <strong className="text-danger">{activeReceiptDetails.card.expiry_date?.slice(0, 10)}</strong></div>
                    </div>
                  </div>

                  {/* Primary Holder Info */}
                  <div className="bg-light p-3 rounded-2 mb-3 small">
                    <div className="row g-2">
                      <div className="col-md-6">
                        <span className="text-muted d-block">Primary Card Holder:</span>
                        <strong className="fs-6">{activeReceiptDetails.card.primary_holder_name}</strong>
                      </div>
                      <div className="col-md-3">
                        <span className="text-muted d-block">Mobile Number:</span>
                        <strong>{activeReceiptDetails.card.primary_phone_no}</strong>
                      </div>
                      <div className="col-md-3">
                        <span className="text-muted d-block">Hospital Reg ID:</span>
                        <strong>{activeReceiptDetails.card.primary_registration_id || 'N/A'}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Covered Members */}
                  {activeReceiptDetails.members && activeReceiptDetails.members.length > 0 && (
                    <div className="mb-3">
                      <h6 className="fw-bold mb-2 small text-uppercase text-muted">Covered Family Members ({activeReceiptDetails.members.length}):</h6>
                      <table className="table table-sm table-bordered small mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>#</th>
                            <th>Member Name</th>
                            <th>Relationship</th>
                            <th>Age / Gender</th>
                            <th>Contact</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeReceiptDetails.members.map((m, idx) => (
                            <tr key={m.id || idx}>
                              <td>{idx + 1}</td>
                              <td className="fw-semibold">{m.member_name}</td>
                              <td><span className="badge bg-light text-dark border">{m.relationship}</span></td>
                              <td>{m.age ? `${m.age} Y` : '—'} / {m.gender || '—'}</td>
                              <td>{m.phone_no || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Plan Entitlements Summary */}
                  <div className="alert alert-info py-2 px-3 small mb-3">
                    <div className="fw-bold mb-1 text-primary text-uppercase">Plan Privileges & Entitlements:</div>
                    <div className="row g-1">
                      <div className="col-3">OPD Discount: <strong>{activeReceiptDetails.card.opd_discount_percent}%</strong></div>
                      <div className="col-3">Diagnostic: <strong>{activeReceiptDetails.card.diagnostic_discount_percent}%</strong></div>
                      <div className="col-3">IPD Bed: <strong>{activeReceiptDetails.card.ipd_bed_discount_percent}%</strong></div>
                      <div className="col-3">Free Doctor Visits: <strong>{activeReceiptDetails.card.free_doctor_visits_remaining || 0}</strong></div>
                    </div>
                  </div>

                  {/* Amount Paid Box */}
                  <div className="d-flex justify-content-between align-items-center p-3 rounded-2 bg-light border border-2 border-primary mb-3">
                    <div>
                      <span className="text-muted small d-block">Total Fees Paid:</span>
                      <h4 className="fw-bold text-success mb-0">₹{parseFloat(activeReceiptDetails.amountPaid || activeReceiptDetails.card.purchase_amount_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</h4>
                    </div>
                    <div className="text-end text-muted small">
                      <div>Status: <span className="badge bg-success">ACTIVE & PAID</span></div>
                      <div>1-Year Privilege Protection</div>
                    </div>
                  </div>

                  {/* Signatures */}
                  <div className="row pt-4 mt-3 border-top small text-muted text-center">
                    <div className="col-6">
                      <div className="border-top border-secondary w-75 mx-auto pt-1">Patient / Card Holder Signature</div>
                    </div>
                    <div className="col-6">
                      <div className="border-top border-secondary w-75 mx-auto pt-1">Authorized Billing Desk Stamp & Sign</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowReceiptModal(false)}>Close</button>
                <button type="button" className="btn btn-primary px-4" onClick={() => printSlipWindow(activeReceiptDetails)}>
                  <i className="fa-light fa-print me-1"></i> Print Money Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default HealthCardManagement;
