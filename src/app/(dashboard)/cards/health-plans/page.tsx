/* eslint-disable react-hooks/immutability, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @typescript-eslint/ban-ts-comment */
// @ts-nocheck
'use client'

/**
 * Health Card Plans & Packages — 1:1 port of the production React screen
 * (`FRONTEND/src/pages/cards/HealthCardPlans.jsx`).
 *
 * The markup, copy, state and action flow are kept identical so the migrated
 * Next.js screen behaves exactly like the live React application. Only the
 * transport layer is adapted: the legacy `axiosInstance` calls are routed to
 * the `/api/v1/health-cards/*` route handlers.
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

const HealthCardPlans = () => {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [alertMsg, setAlertMsg] = useState({ type: '', text: '' });

  const initialForm = {
    plan_code: '',
    plan_name: '',
    card_price: '',
    renewal_price: '',
    validity_months: 12,
    max_members_allowed: 4,
    annual_coverage_limit: 0,
    opd_discount_percent: 20,
    ipd_bed_discount_percent: 15,
    ipd_service_discount_percent: 10,
    diagnostic_discount_percent: 25,
    pharmacy_discount_percent: 10,
    free_doctor_visits: 2,
    free_tests_included: '',
    description: '',
    terms_and_conditions: ''
  };

  const [formData, setFormData] = useState(initialForm);

  useEffect(() => {
    fetchPlans();
  }, []);

  const showAlert = (type, text) => {
    setAlertMsg({ type, text });
    setTimeout(() => setAlertMsg({ type: '', text: '' }), 5000);
  };

  const fetchPlans = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get('/health-cards/plans?includeInactive=true');
      if (res.data.success) {
        setPlans(res.data.plans || []);
      }
    } catch (err) {
      console.error('Failed to fetch plans:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingPlan(null);
    setFormData(initialForm);
    setShowModal(true);
  };

  const handleOpenEdit = (plan) => {
    setEditingPlan(plan);
    setFormData({
      ...plan,
      free_tests_included: Array.isArray(plan.free_tests_included) ? plan.free_tests_included.join(', ') : ''
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        plan_code: String(formData.plan_code || '').trim(),
        plan_name: String(formData.plan_name || '').trim(),
        card_price: parseFloat(formData.card_price) || 0,
        renewal_price: parseFloat(formData.renewal_price) || 0,
        validity_months: parseInt(formData.validity_months) || 12,
        max_members_allowed: parseInt(formData.max_members_allowed) || 4,
        annual_coverage_limit: parseFloat(formData.annual_coverage_limit) || 0,
        opd_discount_percent: parseFloat(formData.opd_discount_percent) || 0,
        ipd_bed_discount_percent: parseFloat(formData.ipd_bed_discount_percent) || 0,
        ipd_service_discount_percent: parseFloat(formData.ipd_service_discount_percent) || 0,
        diagnostic_discount_percent: parseFloat(formData.diagnostic_discount_percent) || 0,
        pharmacy_discount_percent: parseFloat(formData.pharmacy_discount_percent) || 0,
        free_doctor_visits: parseInt(formData.free_doctor_visits) || 0,
        free_tests_included: formData.free_tests_included
          ? (Array.isArray(formData.free_tests_included)
              ? formData.free_tests_included
              : formData.free_tests_included.split(',').map(s => s.trim()).filter(Boolean))
          : [],
        description: String(formData.description || '').trim(),
        terms_and_conditions: String(formData.terms_and_conditions || '').trim()
      };

      if (editingPlan) {
        await axiosInstance.put(`/health-cards/plans/${editingPlan.id}`, payload);
        showAlert('success', 'Plan updated successfully!');
      } else {
        await axiosInstance.post('/health-cards/plans', payload);
        showAlert('success', 'New plan created successfully!');
      }

      setShowModal(false);
      fetchPlans();
    } catch (err) {
      const errMsg = err.response?.data?.message || (err.response?.status === 404 ? 'Health Card service endpoint not reachable. Please check backend.' : err.message) || 'Operation failed';
      showAlert('danger', errMsg);
    }
  };

  const handleToggleStatus = async (plan) => {
    try {
      await axiosInstance.put(`/health-cards/plans/${plan.id}`, {
        is_active: plan.is_active ? 0 : 1
      });
      showAlert('success', `Plan ${plan.is_active ? 'deactivated' : 'activated'} successfully`);
      fetchPlans();
    } catch (err) {
      showAlert('danger', 'Failed to change plan status');
    }
  };

  return (
    <>
      <link rel="stylesheet" href="/assets/css/pm-bootstrap.css" precedence="health-plans" />
      <link rel="stylesheet" href="/assets/css/pm-fontawesome.css" precedence="health-plans" />
      <link rel="stylesheet" href="/assets/css/pm-extra.css?v=3" precedence="health-plans" />
    <div className="main-content legacy-pm">
      <div className="dashboard-breadcrumb mb-25 d-flex justify-content-between align-items-center">
        <div>
          <h2>Health Card Plans & Packages</h2>
          <p className="text-muted mb-0">Define corporate and family healthcare privilege card packages with dynamic discount matrices.</p>
        </div>
        <button className="btn btn-primary" onClick={handleOpenCreate}>
          <i className="fa-light fa-plus me-1"></i> Create New Plan
        </button>
      </div>

      {alertMsg.text && (
        <div className={`alert alert-${alertMsg.type} alert-dismissible fade show`} role="alert">
          {alertMsg.text}
          <button type="button" className="btn-close" onClick={() => setAlertMsg({ type: '', text: '' })}></button>
        </div>
      )}

      {/* Plans Grid */}
      <div className="row g-4">
        {loading ? (
          <div className="col-12 text-center py-5">Loading plans...</div>
        ) : plans.length === 0 ? (
          <div className="col-12 text-center py-5 text-muted">No health card plans configured yet.</div>
        ) : (
          plans.map(plan => (
            <div key={plan.id} className="col-lg-4 col-md-6">
              <div className={`card border h-100 shadow-sm ${!plan.is_active ? 'opacity-75 bg-light' : ''}`}>
                <div className="card-header bg-white d-flex justify-content-between align-items-center py-3">
                  <div>
                    <span className="badge bg-light text-primary border font-monospace me-2">{plan.plan_code}</span>
                    {!plan.is_active && <span className="badge bg-danger">Inactive</span>}
                  </div>
                  <div className="dropdown">
                    <button className="btn btn-sm btn-outline-secondary py-0 px-2" onClick={() => handleOpenEdit(plan)}>
                      Edit
                    </button>
                  </div>
                </div>

                <div className="card-body">
                  <h4 className="card-title text-primary mb-2">{plan.plan_name}</h4>
                  <p className="text-muted small mb-3">{plan.description || 'Comprehensive healthcare coverage plan.'}</p>

                  <div className="d-flex align-items-baseline mb-3">
                    <h2 className="text-dark mb-0 font-monospace">₹{parseFloat(plan.card_price).toLocaleString()}</h2>
                    <span className="text-muted ms-2">/ {plan.validity_months} months</span>
                  </div>

                  <div className="alert alert-light border py-2 mb-3 small d-flex justify-content-between">
                    <span>Renewal Fee: <strong>₹{parseFloat(plan.renewal_price).toLocaleString()}</strong></span>
                    <span>Max Members: <strong>{plan.max_members_allowed}</strong></span>
                  </div>

                  <h6 className="small fw-bold text-uppercase text-muted border-bottom pb-1 mb-2">Discount Benefits</h6>
                  <div className="row g-2 small mb-3">
                    <div className="col-6">
                      <div className="p-2 border rounded bg-light">
                        <span className="text-muted d-block">OPD Doctor:</span>
                        <strong className="text-success">{parseFloat(plan.opd_discount_percent)}% OFF</strong>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-2 border rounded bg-light">
                        <span className="text-muted d-block">Diagnostic Tests:</span>
                        <strong className="text-success">{parseFloat(plan.diagnostic_discount_percent)}% OFF</strong>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-2 border rounded bg-light">
                        <span className="text-muted d-block">IPD Bed:</span>
                        <strong className="text-primary">{parseFloat(plan.ipd_bed_discount_percent)}% OFF</strong>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-2 border rounded bg-light">
                        <span className="text-muted d-block">Pharmacy:</span>
                        <strong className="text-info">{parseFloat(plan.pharmacy_discount_percent)}% OFF</strong>
                      </div>
                    </div>
                  </div>

                  {plan.free_doctor_visits > 0 && (
                    <div className="badge bg-success-subtle text-success border border-success mb-2 d-block text-start p-2">
                      <i className="fa-light fa-check-circle me-1"></i> {plan.free_doctor_visits} Free Doctor Consultations/Year
                    </div>
                  )}

                  {Array.isArray(plan.free_tests_included) && plan.free_tests_included.length > 0 && (
                    <div className="small text-muted mb-2">
                      <strong>Included Screenings:</strong> {plan.free_tests_included.join(', ')}
                    </div>
                  )}
                </div>

                <div className="card-footer bg-white border-top d-flex justify-content-between align-items-center">
                  <small className="text-muted">
                    Coverage Cap: {parseFloat(plan.annual_coverage_limit) > 0 ? `₹${parseFloat(plan.annual_coverage_limit).toLocaleString()}` : 'Unlimited'}
                  </small>
                  <button
                    className={`btn btn-sm ${plan.is_active ? 'btn-outline-danger' : 'btn-outline-success'}`}
                    onClick={() => handleToggleStatus(plan)}
                  >
                    {plan.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      {showModal && (
        <div 
          className="modal fade show d-block" 
          tabIndex="-1" 
          style={{ 
            backgroundColor: 'rgba(15, 23, 42, 0.65)', 
            zIndex: 1060, 
            backdropFilter: 'blur(4px)',
            overflowY: 'auto'
          }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable my-4">
            <div className="modal-content shadow-lg border-0 rounded-3 overflow-hidden">
              <div className="modal-header bg-primary text-white py-3 px-4">
                <h5 className="modal-title fw-bold text-white mb-0">
                  <i className="fa-light fa-id-card me-2"></i>
                  {editingPlan ? 'Edit Health Card Plan' : 'Create New Health Card Plan'}
                </h5>
                <button type="button" className="btn-close btn-close-white" onClick={() => setShowModal(false)}></button>
              </div>
              <form onSubmit={handleSubmit}>
                <div className="modal-body p-4">
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-dark">Plan Code *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. PLAN-FAMILY-GOLD"
                        value={formData.plan_code}
                        onChange={(e) => setFormData({ ...formData, plan_code: e.target.value })}
                        disabled={!!editingPlan}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-bold text-dark">Plan Name *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Gold Family Health Card"
                        value={formData.plan_name}
                        onChange={(e) => setFormData({ ...formData, plan_name: e.target.value })}
                        required
                      />
                    </div>

                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">Price (₹) *</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control"
                        placeholder="e.g. 5000"
                        value={formData.card_price}
                        onChange={(e) => setFormData({ ...formData, card_price: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">Annual Renewal (₹) *</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control"
                        placeholder="e.g. 500"
                        value={formData.renewal_price}
                        onChange={(e) => setFormData({ ...formData, renewal_price: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">Validity (Months)</label>
                      <input
                        type="number"
                        className="form-control"
                        placeholder="12"
                        value={formData.validity_months}
                        onChange={(e) => setFormData({ ...formData, validity_months: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">Max Members</label>
                      <input
                        type="number"
                        className="form-control"
                        placeholder="4"
                        value={formData.max_members_allowed}
                        onChange={(e) => setFormData({ ...formData, max_members_allowed: e.target.value })}
                        required
                      />
                    </div>

                    <div className="col-12"><hr className="my-2" /><h6 className="text-primary fw-bold mb-1">Department Discounts (%)</h6></div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">OPD Doctor (%)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control"
                        placeholder="20"
                        value={formData.opd_discount_percent}
                        onChange={(e) => setFormData({ ...formData, opd_discount_percent: e.target.value })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">Diagnostic Tests (%)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control"
                        placeholder="25"
                        value={formData.diagnostic_discount_percent}
                        onChange={(e) => setFormData({ ...formData, diagnostic_discount_percent: e.target.value })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">IPD Bed Charge (%)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control"
                        placeholder="15"
                        value={formData.ipd_bed_discount_percent}
                        onChange={(e) => setFormData({ ...formData, ipd_bed_discount_percent: e.target.value })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-bold text-dark">Pharmacy (%)</label>
                      <input
                        type="number"
                        step="any"
                        className="form-control"
                        placeholder="10"
                        value={formData.pharmacy_discount_percent}
                        onChange={(e) => setFormData({ ...formData, pharmacy_discount_percent: e.target.value })}
                      />
                    </div>

                    <div className="col-12"><hr className="my-2" /><h6 className="text-primary fw-bold mb-1">Complimentary Inclusions</h6></div>
                    <div className="col-md-4">
                      <label className="form-label small fw-bold text-dark">Free Doctor Visits/Year</label>
                      <input
                        type="number"
                        className="form-control"
                        placeholder="2"
                        value={formData.free_doctor_visits}
                        onChange={(e) => setFormData({ ...formData, free_doctor_visits: e.target.value })}
                      />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-bold text-dark">Complimentary Lab Tests (comma separated)</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. CBC, Lipid Profile, ECG"
                        value={formData.free_tests_included}
                        onChange={(e) => setFormData({ ...formData, free_tests_included: e.target.value })}
                      />
                    </div>

                    <div className="col-12">
                      <label className="form-label small fw-bold text-dark">Plan Description</label>
                      <textarea
                        className="form-control"
                        rows="2"
                        placeholder="Short summary of benefits and features"
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      ></textarea>
                    </div>
                  </div>
                </div>
                <div className="modal-footer bg-light py-2 px-4 border-top">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary px-4 fw-semibold">
                    <i className="fa-light fa-check me-1"></i> {editingPlan ? 'Save Changes' : 'Create Plan'}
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

export default HealthCardPlans;
