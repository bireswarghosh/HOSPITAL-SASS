/* eslint-disable react/no-unescaped-entities, react-hooks/exhaustive-deps, react-hooks/immutability, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck
'use client'

/**
 * Loyalty Card & Points Rewards — 1:1 port of the production React screen
 * (`FRONTEND/src/pages/cards/LoyaltyDashboard.jsx`).
 *
 * The markup, copy, state and action flow are kept identical so the migrated
 * Next.js screen behaves exactly like the live React application. Only the
 * transport layer is adapted: the legacy `axiosInstance` calls are routed to
 * the `/api/v1/loyalty/*` route handlers.
 */
import React, { useState, useEffect } from 'react';

type ApiError = Error & { response?: { data?: any; status?: number } }

const LEGACY_ACCOUNT_PATH = '/loyalty/account/'

const axiosInstance = {
  async request(method: string, url: string, body?: any) {
    let target = url

    if (url === '/loyalty/settings') {
      target = '/api/v1/loyalty/settings'
    } else if (url === '/loyalty/analytics') {
      target = '/api/v1/loyalty/analytics'
    } else if (url.startsWith('/loyalty/accounts')) {
      target =
        '/api/v1/loyalty/accounts' +
        url
          .slice('/loyalty/accounts'.length)
          .replace(/([?&])query=/, '$1search=')
    } else if (url.startsWith(LEGACY_ACCOUNT_PATH)) {
      target =
        '/api/v1/loyalty/account/' +
        encodeURIComponent(decodeURIComponent(url.slice(LEGACY_ACCOUNT_PATH.length)))
    } else if (url === '/loyalty/register') {
      target = '/api/v1/loyalty/accounts'
    } else if (url === '/loyalty/earn') {
      target = '/api/v1/loyalty/ledger/earn'
    } else if (url === '/loyalty/redeem') {
      target = '/api/v1/loyalty/ledger/redeem'
    }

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

    // Legacy earnings act on `success: false` without raising (e.g. a bill that
    // is below the minimum), so only real HTTP failures become exceptions.
    if (!res.ok) {
      const error = new Error(data?.message || `Request failed (${res.status})`) as ApiError
      error.response = { data, status: res.status }
      throw error
    }

    if (url === '/loyalty/settings') {
      data = { ...data, settings: data.settings ?? data.data ?? null }
    }

    if (url.startsWith('/loyalty/accounts')) {
      data = {
        ...data,
        accounts: data.accounts ?? data.data ?? [],
        total:
          data.total ??
          data.count ??
          (Array.isArray(data.data) ? data.data.length : 0),
      }
    }

    if (url === '/loyalty/register') {
      data = { ...data, card_number: data.card_number ?? data.data?.card_number }
    }

    if (url.startsWith(LEGACY_ACCOUNT_PATH)) {
      data = {
        ...data,
        account: data.account ?? data.data ?? null,
        ledger: data.ledger ?? [],
      }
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

const LoyaltyDashboard = () => {
  const [loading, setLoading] = useState(false);
  const [settings, setSettings] = useState({
    is_enabled: 1,
    earn_min_bill_amount: 100,
    earn_spend_amount: 100,
    earn_points: 1,
    redeem_point_value_inr: 0.25,
    redeem_min_threshold: 50,
    redeem_max_discount_pct: 50,
    points_validity_days: 365,
    silver_tier_min_points: 0,
    silver_tier_max_points: 2000,
    silver_discount_pct: 5.00,
    silver_benefits: '5% off on Lab, Pharmacy. Free BP/Weight/BMI on every visit.',
    gold_tier_min_points: 2001,
    gold_tier_max_points: 7000,
    gold_discount_pct: 10.00,
    gold_benefits: '10% off on Lab/Pharmacy, 1 Free Specialist Tele-consult / year, Priority billing queue.',
    platinum_tier_min_points: 7001,
    platinum_family_min_points: 15000,
    platinum_discount_pct: 15.00,
    platinum_benefits: 'Free annual basic screening worth Rs.1500, 15% off on all diagnostics, Free Diet / Physio assessment, Room upgrade (if available) on IPD.',
    tier_downgrade_months: 12,
    diagnostics_max_point_discount_pct: 15.00,
    followup_bonus_points: 100,
    followup_days_threshold: 10,
    followup_message: 'Please come for follow-up within 10 days to earn 100 points and maintain Gold status.',
    birthday_bonus_points: 100,
    expiry_reminder_days: 30,
    campaign_dept: 'Cardiology',
    campaign_multiplier: 2.00,
    campaign_is_active: 1,
    campaign_text: 'Earn 2X points for Cardiology screening this week.',
    bill_footer_message: 'Points printed on bill + WhatsApp auto-sent.',
    senior_corporate_annual_fee: 199.00,
    senior_corporate_welcome_points: 100,
    family_floater_max_members: 5
  });

  const [activeTab, setActiveTab] = useState('accounts'); // 'accounts', 'analytics', 'settings'
  const [accounts, setAccounts] = useState([]);
  const [totalAccounts, setTotalAccounts] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [alertMsg, setAlertMsg] = useState({ type: '', text: '' });
  const [actionLoading, setActionLoading] = useState(false);

  // Analytics State (Item 10)
  const [analytics, setAnalytics] = useState({
    total_members: 0,
    silver_count: 0,
    gold_count: 0,
    platinum_count: 0,
    total_active_points: 0,
    total_points_earned: 0,
    total_points_redeemed: 0,
    redemption_pct: 0,
    repeat_opd_pct: 0,
    family_cross_dept_pct: 0,
    referral_new_patient_pct: 18.5,
    inactive_patient_pct: 0
  });

  // Modals state
  const [showEarnModal, setShowEarnModal] = useState(false);
  const [showRedeemModal, setShowRedeemModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  // Form states
  const [earnForm, setEarnForm] = useState({ bill_amount: '', bill_source: 'OPD', bill_no: '', remarks: '' });
  const [redeemForm, setRedeemForm] = useState({ points_to_redeem: '', bill_amount: '', bill_source: 'OPD', bill_no: '', remarks: '' });
  const [registerForm, setRegisterForm] = useState({ 
    patient_name: '', 
    phone_no: '', 
    patient_registration_id: '', 
    initial_points: 0
  });

  useEffect(() => {
    fetchSettings();
    fetchAccounts();
    fetchAnalytics();
  }, []);

  const showAlert = (type, text) => {
    setAlertMsg({ type, text });
    setTimeout(() => setAlertMsg({ type: '', text: '' }), 6000);
  };

  const fetchSettings = async () => {
    try {
      const res = await axiosInstance.get('/loyalty/settings');
      if (res.data.success && res.data.settings) {
        setSettings(prev => ({ ...prev, ...res.data.settings }));
      }
    } catch (err) {
      console.error('Failed to load loyalty settings:', err);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await axiosInstance.get('/loyalty/analytics');
      if (res.data.success && res.data.metrics) {
        setAnalytics(res.data.metrics);
        if (res.data.settings) {
          setSettings(prev => ({ ...prev, ...res.data.settings }));
        }
      }
    } catch (err) {
      console.error('Failed to load loyalty analytics:', err);
    }
  };

  const fetchAccounts = async (query = searchQuery) => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/loyalty/accounts?query=${encodeURIComponent(query)}&limit=30`);
      if (res.data.success) {
        setAccounts(res.data.accounts || []);
        setTotalAccounts(res.data.total || 0);
      }
    } catch (err) {
      console.error('Failed to load accounts:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    fetchAccounts(searchQuery);
  };

  const handleSelectAccount = async (account) => {
    try {
      const res = await axiosInstance.get(`/loyalty/account/${account.card_number}`);
      if (res.data.success) {
        setSelectedAccount(res.data.account);
        setLedger(res.data.ledger || []);
      }
    } catch (err) {
      showAlert('danger', 'Failed to fetch account ledger');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await axiosInstance.put('/loyalty/settings', settings);
      if (res.data.success) {
        showAlert('success', 'Lords Loyalty Rewards settings updated successfully! All billing counters are now synchronized.');
        fetchSettings();
        fetchAnalytics();
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const name = (registerForm.patient_name || '').trim();
    if (!name) {
      showAlert('danger', 'Please enter Member / Patient Name');
      return;
    }
    const cleanPhone = (registerForm.phone_no || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      showAlert('danger', 'Please enter a valid 10-digit Mobile Number');
      return;
    }

    try {
      const welcomePts = parseFloat(registerForm.initial_points) || 0;

      const res = await axiosInstance.post('/loyalty/register', {
        patient_name: name,
        phone_no: cleanPhone.slice(-10),
        patient_registration_id: (registerForm.patient_registration_id || '').trim() || null,
        initial_points: welcomePts
      });

      if (res.data.success) {
        showAlert('success', `Lords Loyalty Card Created! Card No: ${res.data.card_number}`);
        setShowRegisterModal(false);
        setRegisterForm({ 
          patient_name: '', 
          phone_no: '', 
          patient_registration_id: '', 
          initial_points: 0
        });
        fetchAccounts();
        fetchAnalytics();
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.message || 'Registration failed';
      showAlert('danger', errMsg);
    }
  };

  const handleEarnSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAccount) return;
    try {
      const res = await axiosInstance.post('/loyalty/earn', {
        card_number: selectedAccount.card_number,
        ...earnForm
      });
      if (res.data.success) {
        showAlert('success', res.data.message);
        setShowEarnModal(false);
        setEarnForm({ bill_amount: '', bill_source: 'OPD', bill_no: '', remarks: '' });
        handleSelectAccount(selectedAccount);
        fetchAccounts();
        fetchAnalytics();
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Failed to award points');
    }
  };

  const handleRedeemSubmit = async (e) => {
    e.preventDefault();
    if (!selectedAccount) return;
    try {
      const res = await axiosInstance.post('/loyalty/redeem', {
        card_number: selectedAccount.card_number,
        ...redeemForm
      });
      if (res.data.success) {
        showAlert('success', res.data.message);
        setShowRedeemModal(false);
        setRedeemForm({ points_to_redeem: '', bill_amount: '', bill_source: 'OPD', bill_no: '', remarks: '' });
        handleSelectAccount(selectedAccount);
        fetchAccounts();
        fetchAnalytics();
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Failed to redeem points');
    }
  };

  // 1-Click Follow-up Bonus (Item 8: Follow-up within 10 days = 100 pts)
  const handleAwardFollowup = async () => {
    if (!selectedAccount) return;
    setActionLoading(true);
    try {
      const res = await axiosInstance.post('/loyalty/award-followup', {
        card_number: selectedAccount.card_number,
        phone_no: selectedAccount.phone_no
      });
      if (res.data.success) {
        showAlert('success', res.data.message);
        handleSelectAccount(selectedAccount);
        fetchAccounts();
        fetchAnalytics();
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Failed to award follow-up bonus');
    } finally {
      setActionLoading(false);
    }
  };

  // 1-Click Birthday Bonus (Item 9: Birthday bonus 100 pts)
  const handleAwardBirthday = async () => {
    if (!selectedAccount) return;
    setActionLoading(true);
    try {
      const res = await axiosInstance.post('/loyalty/award-birthday', {
        card_number: selectedAccount.card_number,
        phone_no: selectedAccount.phone_no
      });
      if (res.data.success) {
        showAlert('success', res.data.message);
        handleSelectAccount(selectedAccount);
        fetchAccounts();
        fetchAnalytics();
      }
    } catch (err) {
      showAlert('danger', err.response?.data?.message || 'Failed to award birthday bonus');
    } finally {
      setActionLoading(false);
    }
  };

  const pointRate = parseFloat(settings.redeem_point_value_inr) || 0.25;

  return (
    <>
      <link rel="stylesheet" href="/assets/css/pm-bootstrap.css" precedence="loyalty" />
      <link rel="stylesheet" href="/assets/css/pm-fontawesome.css" precedence="loyalty" />
      <link rel="stylesheet" href="/assets/css/pm-extra.css?v=3" precedence="loyalty" />
    <div className="main-content legacy-pm loyalty-page">
      {/* Top Header */}
      <div className="dashboard-breadcrumb mb-25 d-flex justify-content-between align-items-center flex-wrap gap-2">
        <div>
          <div className="d-flex align-items-center gap-2">
            <h2 className="mb-0">LOYALTY CARD & POINTS REWARDS</h2>
            <span className="badge bg-success-subtle text-success border border-success px-2 py-1">
              Active Rewards Program
            </span>
          </div>
          <p className="text-muted mb-0 small">
            Patient Loyalty Program & Points Redemption · Standard Value: 1 Point = ₹{pointRate.toFixed(2)} · Multi-tier Benefits & Campaigns
          </p>
        </div>
        <div className="d-flex gap-2">
          <button className="btn btn-primary" onClick={() => setShowRegisterModal(true)}>
            <i className="fa-light fa-plus-circle me-1"></i> Enroll Loyalty Member
          </button>
        </div>
      </div>

      {alertMsg.text && (
        <div className={`alert alert-${alertMsg.type} alert-dismissible fade show shadow-sm`} role="alert">
          {alertMsg.text}
          <button type="button" className="btn-close" onClick={() => setAlertMsg({ type: '', text: '' })}></button>
        </div>
      )}

      {/* Promotional Campaign Banner if Active (Item 9) */}
      {settings.campaign_is_active === 1 && settings.campaign_text && (
        <div className="alert alert-warning border border-warning-subtle d-flex align-items-center justify-content-between p-3 mb-25 shadow-sm rounded-3">
          <div className="d-flex align-items-center gap-3">
            <span className="fs-3">🎯</span>
            <div>
              <strong className="text-dark d-block">Department Privilege Promotion:</strong>
              <span className="text-dark">{settings.campaign_text}</span>
            </div>
          </div>
          <span className="badge bg-danger fs-6 px-3 py-2">
            {settings.campaign_multiplier}X Points Active
          </span>
        </div>
      )}

      {/* Top Stat Badges (Dynamic from Admin Settings) */}
      <div className="row g-3 mb-25">
        <div className="col-lg-2 col-md-4 col-6">
          <div className="card text-center p-3 border-0 shadow-sm h-100">
            <h6 className="text-muted small mb-1">Total Members</h6>
            <h3 className="text-primary mb-0 fw-bold">{totalAccounts}</h3>
            <small className="text-muted" style={{ fontSize: '11px' }}>Enrolled Wallets</small>
          </div>
        </div>
        <div className="col-lg-2 col-md-4 col-6">
          <div className="card text-center p-3 border-0 shadow-sm h-100">
            <h6 className="text-muted small mb-1">Standard Value</h6>
            <h4 className="text-success mb-0 fw-bold">1 Pt = ₹{pointRate.toFixed(2)}</h4>
            <small className="text-muted" style={{ fontSize: '11px' }}>1000 pts = ₹{(1000 * pointRate).toFixed(0)}</small>
          </div>
        </div>
        <div className="col-lg-2 col-md-4 col-6">
          <div className="card text-center p-3 border-0 shadow-sm h-100">
            <h6 className="text-muted small mb-1">Earning Rule</h6>
            <h5 className="text-primary mb-0 fw-bold">₹{settings.earn_spend_amount} = {settings.earn_points} Pt</h5>
            <small className="text-muted" style={{ fontSize: '11px' }}>Min bill: ₹{settings.earn_min_bill_amount}</small>
          </div>
        </div>
        <div className="col-lg-2 col-md-4 col-6">
          <div className="card text-center p-3 border-0 shadow-sm h-100">
            <h6 className="text-muted small mb-1">Repeat OPD %</h6>
            <h4 className="text-info mb-0 fw-bold">{analytics.repeat_opd_pct}%</h4>
            <small className="text-muted" style={{ fontSize: '11px' }}>Patient Retention</small>
          </div>
        </div>
        <div className="col-lg-2 col-md-4 col-6">
          <div className="card text-center p-3 border-0 shadow-sm h-100">
            <h6 className="text-muted small mb-1">Family Cross-Dept</h6>
            <h4 className="text-warning mb-0 fw-bold">{analytics.family_cross_dept_pct}%</h4>
            <small className="text-muted" style={{ fontSize: '11px' }}>Multi-dept Movement</small>
          </div>
        </div>
        <div className="col-lg-2 col-md-4 col-6">
          <div className="card text-center p-3 border-0 shadow-sm h-100">
            <h6 className="text-muted small mb-1">Redemption Rate</h6>
            <h4 className="text-danger mb-0 fw-bold">{analytics.redemption_pct}%</h4>
            <small className="text-muted" style={{ fontSize: '11px' }}>Points Burned</small>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <ul className="nav nav-pills mb-4 gap-2 bg-white p-2 rounded shadow-sm border">
        <li className="nav-item">
          <button 
            className={`nav-link px-4 ${activeTab === 'accounts' ? 'active' : ''}`}
            onClick={() => setActiveTab('accounts')}
          >
            <i className="fa-light fa-users me-2"></i> Loyalty Members Directory & Actions
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link px-4 ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => { setActiveTab('analytics'); fetchAnalytics(); }}
          >
            <i className="fa-light fa-chart-line me-2"></i> Patient Growth & Retention Analytics
          </button>
        </li>
        <li className="nav-item">
          <button 
            className={`nav-link px-4 ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <i className="fa-light fa-sliders me-2"></i> Admin Settings & Conversion Rules
          </button>
        </li>
      </ul>

      {/* ========================================================================= */}
      {/* TAB 1: ACCOUNTS DIRECTORY & QUICK BILLING ACTIONS */}
      {/* ========================================================================= */}
      {activeTab === 'accounts' && (
        <div className="row g-4">
          <div className="col-lg-7">
            <div className="card border-0 shadow-sm mb-4">
              <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                <div>
                  <h5 className="mb-0 fw-bold">Loyalty Members Directory</h5>
                  <small className="text-muted">Total: {totalAccounts} enrolled patient wallets</small>
                </div>
                <form onSubmit={handleSearch} className="d-flex gap-2" style={{ maxWidth: '320px' }}>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search phone, card no, name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-outline-primary">
                    <i className="fa-light fa-search"></i>
                  </button>
                </form>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Card Number</th>
                        <th>Member / UHID</th>
                        <th>Phone</th>
                        <th>Tier</th>
                        <th className="text-end">Wallet Balance</th>
                        <th className="text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr><td colSpan="6" className="text-center py-4">Loading accounts...</td></tr>
                      ) : accounts.length === 0 ? (
                        <tr><td colSpan="6" className="text-center py-4 text-muted">No Loyalty accounts found</td></tr>
                      ) : (
                        accounts.map(acc => (
                          <tr 
                            key={acc.id} 
                            className={selectedAccount?.id === acc.id ? 'table-primary' : ''}
                            style={{ cursor: 'pointer' }}
                            onClick={() => handleSelectAccount(acc)}
                          >
                            <td>
                              <span className="badge bg-light text-primary border font-monospace">
                                {acc.card_number}
                              </span>
                            </td>
                            <td>
                              <div className="fw-semibold">{acc.patient_name}</div>
                              {acc.patient_registration_id && (
                                <small className="text-muted font-monospace">{acc.patient_registration_id}</small>
                              )}
                            </td>
                            <td>{acc.phone_no}</td>
                            <td>
                              <span className={`badge ${
                                acc.current_tier === 'PLATINUM' ? 'bg-dark text-white' :
                                acc.current_tier === 'GOLD' ? 'bg-warning text-dark' : 'bg-secondary'
                              }`}>
                                {acc.current_tier}
                              </span>
                            </td>
                            <td className="text-end">
                              <span className="fw-bold text-success d-block">
                                {parseFloat(acc.current_points_balance).toFixed(0)} pts
                              </span>
                              <small className="text-muted">
                                ₹{(parseFloat(acc.current_points_balance) * pointRate).toFixed(2)}
                              </small>
                            </td>
                            <td className="text-center">
                              <button 
                                className="btn btn-sm btn-outline-primary py-0 px-2"
                                onClick={(e) => { e.stopPropagation(); handleSelectAccount(acc); }}
                              >
                                View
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

          {/* Account Detail & Quick Actions */}
          <div className="col-lg-5">
            {selectedAccount ? (
              <div className="card border-0 shadow-sm mb-4">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-start mb-3">
                    <div>
                      <h4 className="mb-0 fw-bold">{selectedAccount.patient_name}</h4>
                      <span className="text-muted small">
                        <i className="fa-light fa-phone me-1"></i>{selectedAccount.phone_no}
                        {selectedAccount.patient_registration_id && ` · UHID: ${selectedAccount.patient_registration_id}`}
                      </span>
                    </div>
                    <span className={`badge fs-6 px-3 py-2 ${
                      selectedAccount.current_tier === 'PLATINUM' ? 'bg-dark text-white' :
                      selectedAccount.current_tier === 'GOLD' ? 'bg-warning text-dark' : 'bg-secondary'
                    }`}>
                      <i className="fa-light fa-crown me-1"></i>{selectedAccount.current_tier}
                    </span>
                  </div>

                  <div className="bg-light p-3 rounded-3 mb-3 text-center border">
                    <span className="text-muted d-block small fw-bold">LOYALTY POINTS BALANCE</span>
                    <h1 className="text-success my-1 font-monospace fw-bold">
                      {parseFloat(selectedAccount.current_points_balance).toFixed(0)} <small className="fs-6 text-muted">pts</small>
                    </h1>
                    <div className="text-muted small">
                      Cash Value: <strong>₹{(parseFloat(selectedAccount.current_points_balance) * pointRate).toFixed(2)}</strong> (1 Pt = ₹{pointRate.toFixed(2)})
                    </div>
                  </div>

                  <div className="row text-center g-2 mb-2">
                    <div className="col-4">
                      <div className="border rounded p-2 bg-white">
                        <small className="text-muted d-block" style={{ fontSize: '10px' }}>Lifetime Earned</small>
                        <span className="fw-bold text-primary">{parseFloat(selectedAccount.lifetime_points_earned).toFixed(0)} pts</span>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="border rounded p-2 bg-white">
                        <small className="text-muted d-block" style={{ fontSize: '10px' }}>Lifetime Redeemed</small>
                        <span className="fw-bold text-danger">{parseFloat(selectedAccount.lifetime_points_redeemed).toFixed(0)} pts</span>
                      </div>
                    </div>
                    <div className="col-4">
                      <div className="border rounded p-2 bg-white">
                        <small className="text-muted d-block" style={{ fontSize: '10px' }}>Unrewarded Spend</small>
                        <span className="fw-bold text-warning">₹{parseFloat(selectedAccount.unrewarded_spend || 0).toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Spend towards next point progress */}
                  <div className="p-2 mb-3 bg-light rounded border">
                    <div className="d-flex justify-content-between small text-muted mb-1" style={{ fontSize: '11px' }}>
                      <span>Spend Accumulation Toward Next Point:</span>
                      <strong className="text-dark">₹{parseFloat(selectedAccount.unrewarded_spend || 0).toFixed(2)} / ₹{parseFloat(settings.earn_spend_amount || 100).toFixed(2)}</strong>
                    </div>
                    <div className="progress" style={{ height: '6px' }}>
                      <div 
                        className="progress-bar bg-success" 
                        role="progressbar" 
                        style={{ width: `${Math.min(100, ((parseFloat(selectedAccount.unrewarded_spend || 0) / parseFloat(settings.earn_spend_amount || 100)) * 100))}%` }}
                      ></div>
                    </div>
                    <small className="text-muted d-block mt-1" style={{ fontSize: '10px' }}>
                      Spend ₹{Math.max(0, (parseFloat(settings.earn_spend_amount || 100) - parseFloat(selectedAccount.unrewarded_spend || 0))).toFixed(2)} more on any department invoice to earn the next point.
                    </small>
                  </div>

                  {/* Quick Action Buttons for Billing Counter */}
                  <div className="mb-3">
                    <label className="small fw-bold text-muted mb-2 d-block">BILLING & POINT ACTIONS</label>
                    <div className="row g-2 mb-2">
                      <div className="col-6">
                        <button className="btn btn-success w-100" onClick={() => setShowEarnModal(true)}>
                          <i className="fa-light fa-plus-circle me-1"></i> Award Points
                        </button>
                      </div>
                      <div className="col-6">
                        <button 
                          className="btn btn-warning w-100 text-dark fw-semibold" 
                          onClick={() => setShowRedeemModal(true)}
                          disabled={parseFloat(selectedAccount.current_points_balance) < parseFloat(settings.redeem_min_threshold)}
                        >
                          <i className="fa-light fa-tag me-1"></i> Redeem Points
                        </button>
                      </div>
                    </div>

                    {/* Instant Bonus Buttons for Item 8 & 9 */}
                    <div className="row g-2">
                      <div className="col-6">
                        <button 
                          className="btn btn-outline-info w-100 btn-sm text-truncate"
                          onClick={handleAwardFollowup}
                          disabled={actionLoading}
                          title="Item 8: Follow-up within 10 days bonus (+100 pts)"
                        >
                          <i className="fa-light fa-calendar-check me-1"></i> +{settings.followup_bonus_points} Follow-up
                        </button>
                      </div>
                      <div className="col-6">
                        <button 
                          className="btn btn-outline-primary w-100 btn-sm text-truncate"
                          onClick={handleAwardBirthday}
                          disabled={actionLoading}
                          title="Item 9: Birthday bonus (+100 pts)"
                        >
                          <i className="fa-light fa-cake-candles me-1"></i> +{settings.birthday_bonus_points} Birthday
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Ledger / Full Detailed History */}
                  <div className="d-flex justify-content-between align-items-center border-bottom pb-2 mb-2">
                    <h6 className="mb-0 fw-bold">Wallet Ledger & Transaction Audit</h6>
                    <span className="badge bg-primary font-monospace">{ledger.length} Records</span>
                  </div>
                  <div className="table-responsive border rounded" style={{ maxHeight: '320px', overflowY: 'auto' }}>
                    {ledger.length === 0 ? (
                      <p className="text-muted small text-center my-3">No transactions recorded yet.</p>
                    ) : (
                      <table className="table table-sm table-hover align-middle mb-0" style={{ fontSize: '11px' }}>
                        <thead className="table-light sticky-top">
                          <tr>
                            <th>Date</th>
                            <th>Bill/MR #</th>
                            <th>Dept</th>
                            <th className="text-end">Paid (₹)</th>
                            <th className="text-center">Action</th>
                            <th className="text-end">Pts</th>
                            <th className="text-end">Bal</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ledger.map(item => (
                            <tr key={item.id} title={item.remarks || ''}>
                              <td className="text-nowrap font-monospace text-muted" style={{ fontSize: '10px' }}>
                                {item.created_at?.slice(0, 10)}
                              </td>
                              <td className="fw-bold font-monospace text-primary">
                                {item.bill_no || 'N/A'}
                              </td>
                              <td>
                                <span className="badge bg-light text-dark border py-0 px-1" style={{ fontSize: '9px' }}>
                                  {item.bill_source || 'OPD'}
                                </span>
                              </td>
                              <td className="text-end font-monospace">
                                {parseFloat(item.bill_amount || 0) > 0 ? `₹${parseFloat(item.bill_amount).toFixed(2)}` : '-'}
                              </td>
                              <td className="text-center">
                                <span className={`badge py-0 px-1 ${
                                  item.transaction_type === 'EARN' ? 'bg-success' :
                                  item.transaction_type === 'REDEEM' ? 'bg-danger' :
                                  item.transaction_type === 'SPEND_ACCUMULATE' ? 'bg-info text-dark' : 'bg-secondary'
                                }`} style={{ fontSize: '9px' }}>
                                  {item.transaction_type === 'SPEND_ACCUMULATE' ? 'ACCUMULATE' : item.transaction_type}
                                </span>
                              </td>
                              <td className={`text-end fw-bold font-monospace ${item.points > 0 ? 'text-success' : item.points < 0 ? 'text-danger' : 'text-muted'}`}>
                                {item.points > 0 ? `+${item.points}` : item.points}
                              </td>
                              <td className="text-end font-monospace fw-bold">
                                {item.balance_after}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="card border-0 shadow-sm p-4 text-center text-muted">
                <i className="fa-light fa-id-card display-4 mb-3 text-secondary"></i>
                <h5 className="fw-bold">No Loyalty Member Selected</h5>
                <p className="small mb-0">Select any member from the table to view points, inspect ledger, or execute earn/redeem actions.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: TRACKING & PERFORMANCE KPIS (Item 10) */}
      {/* ========================================================================= */}
      {activeTab === 'analytics' && (
        <div>
          <div className="row g-4 mb-4">
            {/* KPI 1: Repeat OPD % */}
            <div className="col-lg-3 col-md-6">
              <div className="card border-0 shadow-sm p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="badge bg-primary-subtle text-primary">Patient Retention</span>
                  <i className="fa-light fa-rotate fs-4 text-primary"></i>
                </div>
                <h6 className="text-muted mb-1">Repeat OPD %</h6>
                <h2 className="text-primary mb-1 fw-bold">{analytics.repeat_opd_pct}%</h2>
                <small className="text-muted">Patients returning for multiple OPD visits through Loyalty points.</small>
              </div>
            </div>

            {/* KPI 2: Family cross-dept visit % */}
            <div className="col-lg-3 col-md-6">
              <div className="card border-0 shadow-sm p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="badge bg-warning-subtle text-warning">Cross-Dept</span>
                  <i className="fa-light fa-network-wired fs-4 text-warning"></i>
                </div>
                <h6 className="text-muted mb-1">Family Cross-Dept Visit %</h6>
                <h2 className="text-warning mb-1 fw-bold">{analytics.family_cross_dept_pct}%</h2>
                <small className="text-muted">Floater wallet movement across OPD, Diagnostics, Lab & Pharmacy.</small>
              </div>
            </div>

            {/* KPI 3: Redemption % */}
            <div className="col-lg-3 col-md-6">
              <div className="card border-0 shadow-sm p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="badge bg-success-subtle text-success">Utilization</span>
                  <i className="fa-light fa-coins fs-4 text-success"></i>
                </div>
                <h6 className="text-muted mb-1">Points Redemption Rate %</h6>
                <h2 className="text-success mb-1 fw-bold">{analytics.redemption_pct}%</h2>
                <small className="text-muted">Total Points Burned: {analytics.total_points_redeemed} of {analytics.total_points_earned} earned.</small>
              </div>
            </div>

            {/* KPI 4: Referral to New Patient % */}
            <div className="col-lg-3 col-md-6">
              <div className="card border-0 shadow-sm p-3 h-100">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="badge bg-info-subtle text-info">Referrals</span>
                  <i className="fa-light fa-user-plus fs-4 text-info"></i>
                </div>
                <h6 className="text-muted mb-1">Referral to New Patient %</h6>
                <h2 className="text-info mb-1 fw-bold">{analytics.referral_new_patient_pct}%</h2>
                <small className="text-muted">New patients acquired via Loyalty card referrals.</small>
              </div>
            </div>
          </div>

          {/* Tier Distribution Breakdown */}
          <div className="row g-4">
            <div className="col-lg-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-white py-3">
                  <h5 className="mb-0 fw-bold">Lords Loyalty Tier Distribution</h5>
                  <small className="text-muted">Auto-upgraded member status based on lifetime points</small>
                </div>
                <div className="card-body">
                  <div className="d-flex align-items-center justify-content-between mb-3 p-3 rounded bg-light border">
                    <div>
                      <h6 className="mb-0 fw-bold text-secondary">Silver Tier (Base: 0 - 2000 pts)</h6>
                      <small className="text-muted">5% off Lab/Pharmacy, Free BP/Weight/BMI</small>
                    </div>
                    <span className="badge bg-secondary fs-6 px-3 py-2">{analytics.silver_count} Members</span>
                  </div>

                  <div className="d-flex align-items-center justify-content-between mb-3 p-3 rounded bg-warning-subtle border border-warning">
                    <div>
                      <h6 className="mb-0 fw-bold text-dark">Gold Tier (2001 - 7000 pts)</h6>
                      <small className="text-dark">10% off Lab/Pharmacy, 1 Free Tele-consult/yr, Priority billing</small>
                    </div>
                    <span className="badge bg-warning text-dark fs-6 px-3 py-2">{analytics.gold_count} Members</span>
                  </div>

                  <div className="d-flex align-items-center justify-content-between p-3 rounded bg-dark text-white border">
                    <div>
                      <h6 className="mb-0 fw-bold text-white">Platinum Tier (7000+ pts / Family &gt; 15,000)</h6>
                      <small className="text-white-50">Free screening (₹1500), 15% diagnostics, Diet/Physio, IPD upgrade</small>
                    </div>
                    <span className="badge bg-light text-dark fs-6 px-3 py-2">{analytics.platinum_count} Members</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-white py-3">
                  <h5 className="mb-0 fw-bold">Inactive Patient Status & Retention Protocol</h5>
                  <small className="text-muted">Inactivity monitoring & auto-downgrade safeguard</small>
                </div>
                <div className="card-body">
                  <div className="p-3 bg-light rounded mb-3 border">
                    <h6 className="fw-bold mb-1">Inactivity Downgrade Rule:</h6>
                    <p className="text-muted small mb-0">
                      Tiers auto-upgrade upon point accrual. Downgrades occur <strong>only if inactive for {settings.tier_downgrade_months || 12} consecutive months</strong>.
                    </p>
                  </div>
                  <div className="p-3 bg-light rounded mb-3 border">
                    <h6 className="fw-bold mb-1">Inactive Members Detected (12 Months):</h6>
                    <h4 className="text-danger fw-bold mb-1">{analytics.inactive_patient_pct}%</h4>
                    <small className="text-muted">Targeted for WhatsApp re-engagement campaigns and camp invitations.</small>
                  </div>
                  <div className="p-3 bg-light rounded border">
                    <h6 className="fw-bold mb-1">WhatsApp Follow-up Trigger:</h6>
                    <p className="text-muted small mb-0 font-italic">
                      "{settings.followup_message}"
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: COMPLETE ADMIN SETTINGS (DYNAMIC CONFIGURATION) */}
      {/* ========================================================================= */}
      {activeTab === 'settings' && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
            <div>
              <h5 className="mb-0 fw-bold text-primary">Lords Loyalty Rewards - Dynamic Admin Settings</h5>
              <small className="text-muted">
                Admin controls for all point values, tier criteria, discounts, WhatsApp messaging, and promotional campaigns without code deployment.
              </small>
            </div>
            <button 
              type="button" 
              className="btn btn-primary"
              onClick={handleSaveSettings}
              disabled={savingSettings}
            >
              <i className="fa-light fa-save me-1"></i> {savingSettings ? 'Saving...' : 'Save All Settings'}
            </button>
          </div>
          <div className="card-body p-4">
            <form onSubmit={handleSaveSettings}>
              {/* MASTER SWITCH */}
              <div className="p-3 bg-light rounded mb-4 border d-flex align-items-center justify-content-between">
                <div>
                  <h6 className="fw-bold mb-0">Lords Loyalty Rewards Program Status</h6>
                  <small className="text-muted">Enable or temporarily suspend points earning and redemption hospital-wide.</small>
                </div>
                <div className="form-check form-switch fs-4">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="enableSwitch"
                    checked={!!settings.is_enabled}
                    onChange={(e) => setSettings({ ...settings, is_enabled: e.target.checked ? 1 : 0 })}
                  />
                </div>
              </div>

              {/* SECTION 1: POINT VALUE & EARNING MATRIX */}
              <div className="card border mb-4">
                <div className="card-header bg-light py-2">
                  <h6 className="mb-0 fw-bold text-dark">
                    <i className="fa-light fa-coins text-warning me-2"></i> 1. Standard Value & Earning Matrix
                  </h6>
                </div>
                <div className="card-body">
                  <div className="row g-3">
                    <div className="col-md-3">
                      <label className="form-label small fw-bold">1 Point Value in INR (₹) *</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control fw-bold text-success"
                        value={settings.redeem_point_value_inr}
                        onChange={(e) => setSettings({ ...settings, redeem_point_value_inr: e.target.value })}
                        required
                      />
                      <small className="text-muted">Standard: 0.25 (1000 pts = ₹250 off)</small>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Spend Amount for 1 Pt (₹)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.earn_spend_amount}
                        onChange={(e) => setSettings({ ...settings, earn_spend_amount: e.target.value })}
                        required
                      />
                      <small className="text-muted">Default: ₹100 spent</small>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Points Awarded per Spend</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.earn_points}
                        onChange={(e) => setSettings({ ...settings, earn_points: e.target.value })}
                        required
                      />
                      <small className="text-muted">Default: 1.00 pt</small>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Min Bill Amount to Earn (₹)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.earn_min_bill_amount}
                        onChange={(e) => setSettings({ ...settings, earn_min_bill_amount: e.target.value })}
                        required
                      />
                      <small className="text-muted">Minimum invoice to qualify</small>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Diagnostics Max Point Discount (%)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.diagnostics_max_point_discount_pct}
                        onChange={(e) => setSettings({ ...settings, diagnostics_max_point_discount_pct: e.target.value })}
                        required
                      />
                      <small className="text-muted">Up to 15% discount via points</small>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Max Bill Discount Allowed (%)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.redeem_max_discount_pct}
                        onChange={(e) => setSettings({ ...settings, redeem_max_discount_pct: e.target.value })}
                        required
                      />
                      <small className="text-muted">Hospital-wide cap on bills</small>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Min Balance to Redeem (pts)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.redeem_min_threshold}
                        onChange={(e) => setSettings({ ...settings, redeem_min_threshold: e.target.value })}
                        required
                      />
                      <small className="text-muted">Threshold to begin burning points</small>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: TIER STRUCTURE & AUTO-UPGRADES */}
              <div className="card border mb-4">
                <div className="card-header bg-light py-2">
                  <h6 className="mb-0 fw-bold text-dark">
                    <i className="fa-light fa-layer-group text-primary me-2"></i> 2. Lords Loyalty Tier Structure & Privileges
                  </h6>
                </div>
                <div className="card-body">
                  <div className="row g-3">
                    {/* Inactivity rule */}
                    <div className="col-12">
                      <div className="p-2 bg-light rounded border d-flex align-items-center justify-content-between">
                        <span className="small fw-semibold text-dark">
                          Tiers auto-upgrade. Downgrade only if inactive for (months):
                        </span>
                        <input
                          type="number"
                          style={{ maxWidth: '120px' }}
                          className="form-control form-control-sm text-center fw-bold"
                          value={settings.tier_downgrade_months}
                          onChange={(e) => setSettings({ ...settings, tier_downgrade_months: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Silver Tier */}
                    <div className="col-md-4">
                      <div className="p-3 border rounded h-100 bg-light">
                        <h6 className="fw-bold text-secondary mb-2">🥈 Silver Tier (Base)</h6>
                        <label className="form-label small">Max Points Threshold</label>
                        <input
                          type="number"
                          className="form-control form-control-sm mb-2"
                          value={settings.silver_tier_max_points}
                          onChange={(e) => setSettings({ ...settings, silver_tier_max_points: e.target.value })}
                        />
                        <label className="form-label small">Discount on Lab/Pharmacy (%)</label>
                        <input
                          type="number"
                          className="form-control form-control-sm mb-2"
                          value={settings.silver_discount_pct}
                          onChange={(e) => setSettings({ ...settings, silver_discount_pct: e.target.value })}
                        />
                        <label className="form-label small">Privileges & Benefits</label>
                        <textarea
                          rows="2"
                          className="form-control form-control-sm"
                          value={settings.silver_benefits}
                          onChange={(e) => setSettings({ ...settings, silver_benefits: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Gold Tier */}
                    <div className="col-md-4">
                      <div className="p-3 border border-warning rounded h-100 bg-warning-subtle">
                        <h6 className="fw-bold text-dark mb-2">🥇 Gold Tier (2001 - 7000 pts)</h6>
                        <div className="row g-2 mb-2">
                          <div className="col-6">
                            <label className="form-label small">Min Points</label>
                            <input
                              type="number"
                              className="form-control form-control-sm"
                              value={settings.gold_tier_min_points}
                              onChange={(e) => setSettings({ ...settings, gold_tier_min_points: e.target.value })}
                            />
                          </div>
                          <div className="col-6">
                            <label className="form-label small">Max Points</label>
                            <input
                              type="number"
                              className="form-control form-control-sm"
                              value={settings.gold_tier_max_points}
                              onChange={(e) => setSettings({ ...settings, gold_tier_max_points: e.target.value })}
                            />
                          </div>
                        </div>
                        <label className="form-label small">Discount on Lab/Pharmacy (%)</label>
                        <input
                          type="number"
                          className="form-control form-control-sm mb-2"
                          value={settings.gold_discount_pct}
                          onChange={(e) => setSettings({ ...settings, gold_discount_pct: e.target.value })}
                        />
                        <label className="form-label small">Privileges & Benefits</label>
                        <textarea
                          rows="2"
                          className="form-control form-control-sm"
                          value={settings.gold_benefits}
                          onChange={(e) => setSettings({ ...settings, gold_benefits: e.target.value })}
                        />
                      </div>
                    </div>

                    {/* Platinum Tier */}
                    <div className="col-md-4">
                      <div className="p-3 border border-dark rounded h-100 bg-dark-subtle">
                        <h6 className="fw-bold text-dark mb-2">💎 Platinum Tier (7000+ / Family &gt; 15,000)</h6>
                        <div className="row g-2 mb-2">
                          <div className="col-6">
                            <label className="form-label small">Individual Min</label>
                            <input
                              type="number"
                              className="form-control form-control-sm"
                              value={settings.platinum_tier_min_points}
                              onChange={(e) => setSettings({ ...settings, platinum_tier_min_points: e.target.value })}
                            />
                          </div>
                          <div className="col-6">
                            <label className="form-label small">Family Pooled Min</label>
                            <input
                              type="number"
                              className="form-control form-control-sm"
                              value={settings.platinum_family_min_points}
                              onChange={(e) => setSettings({ ...settings, platinum_family_min_points: e.target.value })}
                            />
                          </div>
                        </div>
                        <label className="form-label small">Discount on Diagnostics (%)</label>
                        <input
                          type="number"
                          className="form-control form-control-sm mb-2"
                          value={settings.platinum_discount_pct}
                          onChange={(e) => setSettings({ ...settings, platinum_discount_pct: e.target.value })}
                        />
                        <label className="form-label small">Privileges & Benefits</label>
                        <textarea
                          rows="2"
                          className="form-control form-control-sm"
                          value={settings.platinum_benefits}
                          onChange={(e) => setSettings({ ...settings, platinum_benefits: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 3: PROMOTIONS, FOLLOW-UP & WHATSAPP */}
              <div className="card border mb-4">
                <div className="card-header bg-light py-2">
                  <h6 className="mb-0 fw-bold text-dark">
                    <i className="fa-brands fa-whatsapp text-success me-2"></i> 3. WhatsApp Messaging, Follow-up Incentives & Camp Multipliers
                  </h6>
                </div>
                <div className="card-body">
                  <div className="row g-3">
                    {/* Follow-up Bonus */}
                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Follow-up Bonus Points</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.followup_bonus_points}
                        onChange={(e) => setSettings({ ...settings, followup_bonus_points: e.target.value })}
                      />
                      <small className="text-muted">Default: 100 points</small>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Follow-up Days Threshold</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.followup_days_threshold}
                        onChange={(e) => setSettings({ ...settings, followup_days_threshold: e.target.value })}
                      />
                      <small className="text-muted">Within this many days (e.g. 10)</small>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Birthday Bonus Points</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.birthday_bonus_points}
                        onChange={(e) => setSettings({ ...settings, birthday_bonus_points: e.target.value })}
                      />
                      <small className="text-muted">Default: 100 points</small>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Expiry Reminder Days</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.expiry_reminder_days}
                        onChange={(e) => setSettings({ ...settings, expiry_reminder_days: e.target.value })}
                      />
                      <small className="text-muted">Advance notice via WhatsApp</small>
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-bold">Follow-up Message on Bill / WhatsApp</label>
                      <input
                        type="text"
                        className="form-control"
                        value={settings.followup_message}
                        onChange={(e) => setSettings({ ...settings, followup_message: e.target.value })}
                      />
                    </div>

                    <div className="col-md-6">
                      <label className="form-label small fw-bold">Bill Footer Note</label>
                      <input
                        type="text"
                        className="form-control"
                        value={settings.bill_footer_message}
                        onChange={(e) => setSettings({ ...settings, bill_footer_message: e.target.value })}
                      />
                    </div>

                    {/* Department Camp Promotion Multiplier */}
                    <div className="col-12"><hr className="my-2" /></div>
                    <div className="col-md-3">
                      <div className="form-check form-switch pt-2">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="campSwitch"
                          checked={!!settings.campaign_is_active}
                          onChange={(e) => setSettings({ ...settings, campaign_is_active: e.target.checked ? 1 : 0 })}
                        />
                        <label className="form-check-label fw-bold ms-2" htmlFor="campSwitch">
                          Active Camp Campaign
                        </label>
                      </div>
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold">Camp Department</label>
                      <input
                        type="text"
                        className="form-control"
                        value={settings.campaign_dept}
                        onChange={(e) => setSettings({ ...settings, campaign_dept: e.target.value })}
                        placeholder="e.g. Cardiology"
                      />
                    </div>

                    <div className="col-md-2">
                      <label className="form-label small fw-bold">Multiplier</label>
                      <input
                        type="number"
                        step="0.5"
                        className="form-control"
                        value={settings.campaign_multiplier}
                        onChange={(e) => setSettings({ ...settings, campaign_multiplier: e.target.value })}
                      />
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Announcement Text</label>
                      <input
                        type="text"
                        className="form-control"
                        value={settings.campaign_text}
                        onChange={(e) => setSettings({ ...settings, campaign_text: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 4: MEMBERSHIP PACKAGES & DEFAULTS */}
              <div className="card border mb-4">
                <div className="card-header bg-light py-2">
                  <h6 className="mb-0 fw-bold text-dark">
                    <i className="fa-light fa-id-card text-success me-2"></i> 4. Membership Model Defaults
                  </h6>
                </div>
                <div className="card-body">
                  <div className="row g-3">
                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Senior / Corporate Annual Fee (₹)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.senior_corporate_annual_fee}
                        onChange={(e) => setSettings({ ...settings, senior_corporate_annual_fee: e.target.value })}
                      />
                      <small className="text-muted">Annual membership fee (e.g. Rs. 199)</small>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Senior / Corporate Welcome Points</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.senior_corporate_welcome_points}
                        onChange={(e) => setSettings({ ...settings, senior_corporate_welcome_points: e.target.value })}
                      />
                      <small className="text-muted">Welcome bonus credited upon joining</small>
                    </div>

                    <div className="col-md-4">
                      <label className="form-label small fw-bold">Family Floater Max Members</label>
                      <input
                        type="number"
                        className="form-control"
                        value={settings.family_floater_max_members}
                        onChange={(e) => setSettings({ ...settings, family_floater_max_members: e.target.value })}
                      />
                      <small className="text-muted">Max members sharing wallet (1 Primary + 4 Family)</small>
                    </div>
                  </div>
                </div>
              </div>

              {/* SAVE BUTTON */}
              <div className="d-flex justify-content-end">
                <button type="submit" className="btn btn-primary px-4 py-2 fw-semibold" disabled={savingSettings}>
                  <i className="fa-light fa-save me-1"></i> {savingSettings ? 'Saving Settings...' : 'Save All Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ISSUE NEW LOYALTY CARD */}
      {/* ========================================================================= */}
      {showRegisterModal && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-dialog-centered my-4" style={{ maxWidth: '520px' }}>
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-primary text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-award me-2"></i> Issue New Loyalty Card
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowRegisterModal(false)}></button>
              </div>
              <form onSubmit={handleRegister}>
                <div className="modal-body p-4">
                  {/* Member Name */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Member / Patient Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Enter patient or member full name"
                      value={registerForm.patient_name}
                      onChange={(e) => setRegisterForm({ ...registerForm, patient_name: e.target.value })}
                      required
                      autoFocus
                    />
                  </div>

                  {/* Phone Number */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Mobile Number (10 Digits) *</label>
                    <div className="input-group">
                      <span className="input-group-text bg-light text-muted small">+91</span>
                      <input
                        type="tel"
                        maxLength={10}
                        className="form-control font-monospace"
                        placeholder="e.g. 9876543210"
                        value={registerForm.phone_no}
                        onChange={(e) => setRegisterForm({ ...registerForm, phone_no: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                        required
                      />
                    </div>
                    <small className="text-muted">Unique identifier for loyalty rewards & points accrual.</small>
                  </div>

                  {/* Patient UHID / Reg ID */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Patient UHID / Reg No (Optional)</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. UHID-00921"
                      value={registerForm.patient_registration_id}
                      onChange={(e) => setRegisterForm({ ...registerForm, patient_registration_id: e.target.value })}
                    />
                    <small className="text-muted">Leave blank if new patient or unregistered member.</small>
                  </div>

                  {/* Welcome Bonus Points */}
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Welcome Bonus Points</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      placeholder="0"
                      value={registerForm.initial_points}
                      onChange={(e) => setRegisterForm({ ...registerForm, initial_points: e.target.value })}
                    />
                    <small className="text-muted">Initial points credited immediately upon issuing this loyalty card.</small>
                  </div>
                </div>
                <div className="modal-footer bg-light py-2 px-4 border-top">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowRegisterModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary px-4 fw-semibold">
                    <i className="fa-light fa-check me-1"></i> Issue Loyalty Card
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: AWARD POINTS */}
      {/* ========================================================================= */}
      {showEarnModal && selectedAccount && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-dialog-centered my-4" style={{ maxWidth: '520px' }}>
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-success text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-gift me-2"></i> Award Points to {selectedAccount.patient_name}
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowEarnModal(false)}></button>
              </div>
              <form onSubmit={handleEarnSubmit}>
                <div className="modal-body p-4">
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Bill Amount (₹) *</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control form-control-lg"
                      placeholder="e.g. 5000"
                      value={earnForm.bill_amount}
                      onChange={(e) => setEarnForm({ ...earnForm, bill_amount: e.target.value })}
                      required
                    />
                    {earnForm.bill_amount && (
                      <small className="text-success fw-bold mt-1 d-block">
                        ≈ Points to be awarded: {Math.floor(parseFloat(earnForm.bill_amount) / parseFloat(settings.earn_spend_amount)) * parseFloat(settings.earn_points)} pts
                      </small>
                    )}
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label fw-semibold text-dark small">Source Department</label>
                      <select 
                        className="form-select"
                        value={earnForm.bill_source}
                        onChange={(e) => setEarnForm({ ...earnForm, bill_source: e.target.value })}
                      >
                        <option value="OPD">OPD</option>
                        <option value="IPD">IPD</option>
                        <option value="DIAGNOSTIC">Diagnostic</option>
                        <option value="PHARMACY">Pharmacy</option>
                        <option value="MANUAL">Manual Bonus</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label fw-semibold text-dark small">Bill / Invoice No</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. F-000580/26-27"
                        value={earnForm.bill_no}
                        onChange={(e) => setEarnForm({ ...earnForm, bill_no: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Remarks / Notes</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Cardiology OPD Visit"
                      value={earnForm.remarks}
                      onChange={(e) => setEarnForm({ ...earnForm, remarks: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer bg-light py-2 px-4 border-top">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowEarnModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-success px-4 fw-semibold">
                    <i className="fa-light fa-plus-circle me-1"></i> Confirm & Award Points
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: REDEEM POINTS */}
      {/* ========================================================================= */}
      {showRedeemModal && selectedAccount && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1060, backdropFilter: 'blur(4px)', overflowY: 'auto' }}
        >
          <div className="modal-dialog modal-dialog-centered my-4" style={{ maxWidth: '520px' }}>
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-warning text-dark py-3 px-4">
                <h5 className="modal-title fw-bold mb-0">
                  <i className="fa-light fa-tag me-2"></i> Redeem Points for {selectedAccount.patient_name}
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowRedeemModal(false)}></button>
              </div>
              <form onSubmit={handleRedeemSubmit}>
                <div className="modal-body p-4">
                  <div className="alert alert-info py-2 small">
                    Available Balance: <strong>{parseFloat(selectedAccount.current_points_balance).toFixed(0)} pts</strong> (Max cash discount: ₹{(parseFloat(selectedAccount.current_points_balance) * pointRate).toFixed(2)})
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Points to Redeem *</label>
                    <input
                      type="number"
                      step="any"
                      max={selectedAccount.current_points_balance}
                      className="form-control form-control-lg"
                      placeholder="e.g. 1000"
                      value={redeemForm.points_to_redeem}
                      onChange={(e) => setRedeemForm({ ...redeemForm, points_to_redeem: e.target.value })}
                      required
                    />
                    {redeemForm.points_to_redeem && (
                      <small className="text-primary fw-bold mt-1 d-block">
                        ≈ Cash Discount: ₹{(parseFloat(redeemForm.points_to_redeem) * pointRate).toFixed(2)} (Standard: 1 Pt = ₹{pointRate.toFixed(2)})
                      </small>
                    )}
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold text-dark small">Current Bill Amount (₹)</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control"
                      placeholder="e.g. 2000"
                      value={redeemForm.bill_amount}
                      onChange={(e) => setRedeemForm({ ...redeemForm, bill_amount: e.target.value })}
                    />
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label fw-semibold text-dark small">Department</label>
                      <select 
                        className="form-select"
                        value={redeemForm.bill_source}
                        onChange={(e) => setRedeemForm({ ...redeemForm, bill_source: e.target.value })}
                      >
                        <option value="OPD">OPD</option>
                        <option value="IPD">IPD</option>
                        <option value="DIAGNOSTIC">Diagnostic (Up to 15%)</option>
                        <option value="PHARMACY">Pharmacy</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label fw-semibold text-dark small">Bill / Invoice No</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. F-000580/26-27"
                        value={redeemForm.bill_no}
                        onChange={(e) => setRedeemForm({ ...redeemForm, bill_no: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer bg-light py-2 px-4 border-top">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowRedeemModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-warning text-dark px-4 fw-semibold">
                    <i className="fa-light fa-check-circle me-1"></i> Confirm Redemption
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default LoyaltyDashboard;