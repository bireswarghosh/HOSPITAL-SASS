export const mockCategories = [
  { id: 1, name: 'Medicine', code: 'MED', description: 'Pharmaceutical drugs', parent_id: null },
  { id: 2, name: 'Consumables', code: 'CON', description: 'Hospital consumables', parent_id: null },
  { id: 3, name: 'Equipment', code: 'EQP', description: 'Medical equipment', parent_id: null },
  { id: 4, name: 'Surgical', code: 'SRG', description: 'Surgical items', parent_id: 2 },
  { id: 5, name: 'Laboratory', code: 'LAB', description: 'Lab reagents', parent_id: null }
];

export const mockBrands = [
  { id: 1, name: 'Pfizer', code: 'PFZ' },
  { id: 2, name: 'Johnson & Johnson', code: 'JNJ' },
  { id: 3, name: '3M', code: '3M' },
  { id: 4, name: 'BD', code: 'BD' }
];

export const mockManufacturers = [
  { id: 1, name: 'Pfizer India Ltd', code: 'PFZ-IN' },
  { id: 2, name: 'Baxter', code: 'BXT' },
  { id: 3, name: 'B Braun', code: 'BBR' }
];

export const mockUoms = [
  { id: 1, name: 'Each', code: 'EA' }, { id: 2, name: 'Box', code: 'BX' },
  { id: 3, name: 'Strip', code: 'ST' }, { id: 4, name: 'Bottle', code: 'BT' },
  { id: 5, name: 'Vial', code: 'VL' }, { id: 6, name: 'Tablet', code: 'TB' }
];

export const mockVendors = [
  { id: 1, code: 'VEN-001', name: 'MediSupply Co', contact_person: 'Rahul Sharma', phone: '9876543210', email: 'rahul@medisupply.com', gst: '27AABCU1234D1ZV', pan: 'AABCU1234D', credit_limit: 500000, payment_terms: 'Net 30', lead_time: 5, rating: 4.5, performance_score: 92.5, status: 1 },
  { id: 2, code: 'VEN-002', name: 'PharmaDistributors Ltd', contact_person: 'Priya Patel', phone: '9876543211', email: 'priya@pharmadist.com', gst: '27AABCU5678E1ZP', pan: 'AABCU5678E', credit_limit: 1000000, payment_terms: 'Net 45', lead_time: 7, rating: 4.2, performance_score: 88.0, status: 1 }
];

export const mockProducts = [
  { id: 1, product_code: 'MED-001', sku: 'PARA-500-S', barcode: '8901234567890', product_name: 'Paracetamol 500mg Tablet', brand_id: 1, category_id: 1, uom_id: 6, min_level: 100, max_level: 1000, reorder_level: 200, cost_price: 0.50, mrp: 1.50, selling_price: 1.20, requires_batch: 1, requires_expiry: 1, status: 1 },
  { id: 2, product_code: 'CON-001', sku: 'SYR-5ML', barcode: '8901234567891', product_name: 'Syringe 5ml Disposable', brand_id: 4, category_id: 2, uom_id: 1, min_level: 500, max_level: 5000, reorder_level: 1000, cost_price: 3.00, mrp: 8.00, selling_price: 6.00, requires_batch: 0, requires_expiry: 0, status: 1 },
  { id: 3, product_code: 'EQP-001', sku: 'BP-MONITOR-DIG', barcode: '8901234567892', product_name: 'Digital BP Monitor', brand_id: 3, category_id: 3, uom_id: 1, min_level: 5, max_level: 50, reorder_level: 10, cost_price: 1500, mrp: 3500, selling_price: 3000, requires_batch: 0, requires_expiry: 0, requires_serial: 1, warranty_period: 24, status: 1 }
];

export const mockBatches = [
  { id: 1, product_id: 1, batch_number: 'BATCH-001', lot_number: 'LOT-001', manufacture_date: '2026-01-15', expiry_date: '2026-12-31', quantity: 500, available_qty: 350, cost_price: 0.50, status: 'active' },
  { id: 2, product_id: 2, batch_number: 'BATCH-002', lot_number: 'LOT-002', manufacture_date: '2026-03-01', expiry_date: '2028-03-01', quantity: 2000, available_qty: 1500, cost_price: 3.00, status: 'active' }
];

export const mockPurchaseOrders = [
  { id: 1, po_number: 'PO-2026-001', po_date: '2026-07-20', vendor_id: 1, status: 'sent', total: 25000 },
  { id: 2, po_number: 'PO-2026-002', po_date: '2026-07-22', vendor_id: 2, status: 'received', total: 45000 }
];

export const mockGRNs = [
  { id: 1, grn_number: 'GRN-2026-001', grn_date: '2026-07-24', po_id: 2, vendor_id: 2, status: 'approved' }
];

export const mockPurchaseRequests = [
  { id: 1, pr_number: 'PR-2026-001', pr_date: '2026-07-18', department: 'ICU', priority: 'high', status: 'approved' },
  { id: 2, pr_number: 'PR-2026-002', pr_date: '2026-07-21', department: 'Ward A', priority: 'medium', status: 'pending_approval' }
];

export const mockDeptRequisitions = [
  { id: 1, requisition_number: 'REQ-2026-001', department: 'ICU', priority: 'critical', status: 'pending_approval' },
  { id: 2, requisition_number: 'REQ-2026-002', department: 'OT', priority: 'high', status: 'issued' }
];

export const mockIssues = [
  { id: 1, issue_number: 'ISS-2026-001', issue_date: '2026-07-24', issue_to: 'department', department: 'ICU', status: 'issued' },
  { id: 2, issue_number: 'ISS-2026-002', issue_date: '2026-07-23', issue_to: 'employee', employee_id: 101, status: 'returned' }
];

export const mockTransfers = [
  { id: 1, transfer_number: 'TRF-2026-001', transfer_date: '2026-07-24', from_store_id: 1, to_store_id: 2, status: 'approved' }
];

export const mockStockAdjustments = [
  { id: 1, adjustment_number: 'ADJ-2026-001', adjustment_date: '2026-07-24', adjustment_type: 'add', status: 'approved' }
];

export const mockDamages = [
  { id: 1, damage_number: 'DMG-2026-001', damage_date: '2026-07-23', damage_type: 'broken', status: 'approved' }
];

export const mockReturns = [
  { id: 1, return_number: 'RET-2026-001', return_date: '2026-07-24', return_type: 'department', status: 'completed' }
];

export const mockVerifications = [
  { id: 1, verification_number: 'VER-2026-001', verification_date: '2026-07-24', verification_type: 'cycle_count', status: 'completed' }
];

export const mockStockReturns = [
  { id: 1, return_number: 'SRT-2026-001', return_date: '2026-07-24', return_type: 'department', department: 'ICU', status: 'received' },
  { id: 2, return_number: 'SRT-2026-002', return_date: '2026-07-23', return_type: 'employee', employee_id: 102, status: 'pending_inspection' }
];

export const mockEquipment = [
  { id: 1, product_id: 3, serial_number: 'SRL-001', location: 'ICU-1', department: 'ICU', status: 'in_use', warranty_end: '2028-07-24' }
];

export const mockNotifications = [
  { id: 1, notification_type: 'low_stock', title: 'Low Stock Alert', message: 'Paracetamol 500mg is below reorder level', severity: 'warning', is_read: 0 },
  { id: 2, notification_type: 'near_expiry', title: 'Near Expiry', message: 'BATCH-001 expires in 30 days', severity: 'critical', is_read: 0 },
  { id: 3, notification_type: 'pending_approval', title: 'Pending Approval', message: 'Purchase Request PR-2026-002 needs approval', severity: 'info', is_read: 0 }
];

export const mockPurchaseReturns = [
  { id: 1, return_number: 'PRT-2026-001', return_date: '2026-07-24', vendor_id: 1, grn_id: 1, reason: 'Damaged goods', status: 'approved' },
  { id: 2, return_number: 'PRT-2026-002', return_date: '2026-07-23', vendor_id: 2, grn_id: 2, reason: 'Wrong item', status: 'pending' }
];

export const mockEmployeeIssues = [
  { id: 1, issue_number: 'EI-2026-001', issue_date: '2026-07-24', employee_id: 101, employee_name: 'Dr. Sharma', department: 'ICU', product_name: 'Syringe 5ml', quantity: 20, returnable: 0, status: 'issued' },
  { id: 2, issue_number: 'EI-2026-002', issue_date: '2026-07-23', employee_id: 102, employee_name: 'Nurse Priya', department: 'Ward A', product_name: 'Gloves Box', quantity: 5, returnable: 1, status: 'returned' }
];

export const mockPatientConsumptions = [
  { id: 1, consumption_number: 'PC-2026-001', consumption_date: '2026-07-24', patient_id: 501, patient_name: 'Ram Kumar', department: 'ICU', product_name: 'IV Set', quantity: 2, cost: 120 },
  { id: 2, consumption_number: 'PC-2026-002', consumption_date: '2026-07-24', patient_id: 502, patient_name: 'Sunita Devi', department: 'OT', product_name: 'Surgical Gloves', quantity: 10, cost: 80 }
];

export const mockAuditTrails = [
  { id: 1, user_id: 1, action: 'CREATE', entity_type: 'inv_purchase_order', entity_id: 1, created_at: '2026-07-20 10:30:00' },
  { id: 2, user_id: 1, action: 'APPROVE', entity_type: 'inv_purchase_request', entity_id: 1, created_at: '2026-07-19 14:00:00' }
];

export const mockWarehouses = [
  { id: 1, code: 'WH-001', name: 'Central Warehouse', location: 'Building A', manager: 'Raj Kumar', phone: '9876543220', status: 'active' },
  { id: 2, code: 'WH-002', name: 'Pharmacy Store', location: 'Building B', manager: 'Sita Devi', phone: '9876543221', status: 'active' }
];

export const mockStores = [
  { id: 1, code: 'ST-001', name: 'ICU Store', warehouse_id: 1, in_charge: 'Nurse Priya', phone: '9876543230', status: 'active' },
  { id: 2, code: 'ST-002', name: 'OT Store', warehouse_id: 1, in_charge: 'Nurse Amit', phone: '9876543231', status: 'active' },
  { id: 3, code: 'ST-003', name: 'Pharmacy Counter', warehouse_id: 2, in_charge: 'Pharma Raj', phone: '9876543232', status: 'active' }
];

export const mockUsers = [
  { id: 1, name: 'Raj Kumar', role: 'Store Manager', department: 'Central Store' },
  { id: 2, name: 'Sita Devi', role: 'Pharmacist', department: 'Pharmacy' },
  { id: 3, name: 'Amit Singh', role: 'Store Keeper', department: 'ICU Store' },
  { id: 4, name: 'Priya Sharma', role: 'Purchase Officer', department: 'Purchase' },
  { id: 5, name: 'Vikram Patel', role: 'Inventory Analyst', department: 'Central Store' },
];

export const mockDepartments = [
  'ICU', 'Ward A', 'Ward B', 'Ward C', 'OT', 'Emergency', 'Laboratory', 'Radiology', 'Pharmacy', 'Central Store'
];

export const mockPurchaseReportData = [
  { id: 1, po_number: 'PO-2026-001', po_date: '2026-07-01', vendor_id: 1, vendor: 'MediSupply Co', department: 'ICU', priority: 'high', items: 12, total_qty: 500, total_value: 25000, status: 'received', approved_by: 'Raj Kumar', approved_date: '2026-07-02', expected_delivery: '2026-07-10', actual_delivery: '2026-07-09', payment_status: 'paid' },
  { id: 2, po_number: 'PO-2026-002', po_date: '2026-07-05', vendor_id: 2, vendor: 'PharmaDistributors Ltd', department: 'Pharmacy', priority: 'critical', items: 8, total_qty: 2000, total_value: 45000, status: 'received', approved_by: 'Raj Kumar', approved_date: '2026-07-05', expected_delivery: '2026-07-12', actual_delivery: '2026-07-11', payment_status: 'paid' },
  { id: 3, po_number: 'PO-2026-003', po_date: '2026-07-10', vendor_id: 1, vendor: 'MediSupply Co', department: 'Ward A', priority: 'medium', items: 5, total_qty: 300, total_value: 18000, status: 'sent', approved_by: 'Sita Devi', approved_date: '2026-07-11', expected_delivery: '2026-07-20', actual_delivery: null, payment_status: 'pending' },
  { id: 4, po_number: 'PO-2026-004', po_date: '2026-07-12', vendor_id: 2, vendor: 'PharmaDistributors Ltd', department: 'OT', priority: 'high', items: 15, total_qty: 800, total_value: 62000, status: 'approved', approved_by: 'Raj Kumar', approved_date: '2026-07-12', expected_delivery: '2026-07-22', actual_delivery: null, payment_status: 'pending' },
  { id: 5, po_number: 'PO-2026-005', po_date: '2026-07-15', vendor_id: 1, vendor: 'MediSupply Co', department: 'Emergency', priority: 'high', items: 20, total_qty: 1500, total_value: 78000, status: 'sent', approved_by: 'Raj Kumar', approved_date: '2026-07-15', expected_delivery: '2026-07-25', actual_delivery: null, payment_status: 'pending' },
  { id: 6, po_number: 'PO-2026-006', po_date: '2026-07-18', vendor_id: 2, vendor: 'PharmaDistributors Ltd', department: 'ICU', priority: 'critical', items: 10, total_qty: 600, total_value: 34000, status: 'draft', approved_by: null, approved_date: null, expected_delivery: '2026-07-28', actual_delivery: null, payment_status: 'pending' },
  { id: 7, po_number: 'PO-2026-007', po_date: '2026-07-20', vendor_id: 1, vendor: 'MediSupply Co', department: 'Ward B', priority: 'low', items: 3, total_qty: 200, total_value: 8500, status: 'cancelled', approved_by: null, approved_date: null, expected_delivery: null, actual_delivery: null, payment_status: 'cancelled' },
  { id: 8, po_number: 'PO-2026-008', po_date: '2026-07-22', vendor_id: 2, vendor: 'PharmaDistributors Ltd', department: 'Ward C', priority: 'medium', items: 7, total_qty: 450, total_value: 29000, status: 'received', approved_by: 'Sita Devi', approved_date: '2026-07-22', expected_delivery: '2026-07-28', actual_delivery: '2026-07-27', payment_status: 'partial' },
];

export const mockStockFlowData = [
  { id: 1, date: '2026-07-01', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Purchase Request', reference: 'PR-2026-001', department: 'ICU', quantity: 500, unit_cost: 0.50, total: 250, user: 'Priya Sharma', status: 'approved', stock_before: 350, stock_after: 850, notes: 'Urgent restocking for ICU' },
  { id: 2, date: '2026-07-03', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Purchase Order', reference: 'PO-2026-001', department: 'ICU', quantity: 500, unit_cost: 0.50, total: 250, user: 'Priya Sharma', status: 'sent', stock_before: 850, stock_after: 850, notes: 'PO sent to MediSupply Co' },
  { id: 3, date: '2026-07-09', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Goods Receipt', reference: 'GRN-2026-001', department: 'Central Store', quantity: 500, unit_cost: 0.50, total: 250, user: 'Raj Kumar', status: 'approved', stock_before: 850, stock_after: 1350, notes: 'Received 500 units, batch BATCH-001' },
  { id: 4, date: '2026-07-10', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Department Issue', reference: 'ISS-2026-001', department: 'ICU', quantity: 100, unit_cost: 0.50, total: 50, user: 'Amit Singh', status: 'issued', stock_before: 1350, stock_after: 1250, notes: 'Issued to ICU ward' },
  { id: 5, date: '2026-07-12', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Patient Consumption', reference: 'PC-2026-001', department: 'ICU', quantity: 6, unit_cost: 0.50, total: 3, user: 'Nurse Priya', status: 'consumed', stock_before: 1250, stock_after: 1244, notes: 'Patient Ram Kumar - 3 doses x 2 tablets' },
  { id: 6, date: '2026-07-14', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Stock Transfer', reference: 'TRF-2026-001', department: 'Ward A', quantity: 200, unit_cost: 0.50, total: 100, user: 'Amit Singh', status: 'transferred', stock_before: 1244, stock_after: 1044, notes: 'Transferred to Ward A store' },
  { id: 7, date: '2026-07-16', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Damage Reported', reference: 'DMG-2026-001', department: 'Central Store', quantity: 5, unit_cost: 0.50, total: 2.50, user: 'Raj Kumar', status: 'approved', stock_before: 1044, stock_after: 1039, notes: '5 tablets found broken during stock check' },
  { id: 8, date: '2026-07-18', product_id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', event: 'Physical Verification', reference: 'VER-2026-001', department: 'Central Store', quantity: 0, unit_cost: 0.50, total: 0, user: 'Vikram Patel', status: 'matched', stock_before: 1039, stock_after: 1039, notes: 'System: 1039, Physical: 1039 - Match' },
  { id: 9, date: '2026-07-02', product_id: 2, product: 'Syringe 5ml Disposable', category: 'Consumable', event: 'Goods Receipt', reference: 'GRN-2026-002', department: 'Central Store', quantity: 2000, unit_cost: 3.00, total: 6000, user: 'Raj Kumar', status: 'approved', stock_before: 1500, stock_after: 3500, notes: 'Bulk order received from PharmaDistributors' },
  { id: 10, date: '2026-07-03', product_id: 2, product: 'Syringe 5ml Disposable', category: 'Consumable', event: 'Department Issue', reference: 'ISS-2026-002', department: 'ICU', quantity: 200, unit_cost: 3.00, total: 600, user: 'Amit Singh', status: 'issued', stock_before: 3500, stock_after: 3300, notes: 'Weekly issue to ICU' },
  { id: 11, date: '2026-07-05', product_id: 2, product: 'Syringe 5ml Disposable', category: 'Consumable', event: 'Department Issue', reference: 'ISS-2026-003', department: 'OT', quantity: 150, unit_cost: 3.00, total: 450, user: 'Amit Singh', status: 'issued', stock_before: 3300, stock_after: 3150, notes: 'Surgery prep issue' },
  { id: 12, date: '2026-07-08', product_id: 2, product: 'Syringe 5ml Disposable', category: 'Consumable', event: 'Employee Issue', reference: 'EI-2026-001', department: 'Emergency', quantity: 20, unit_cost: 3.00, total: 60, user: 'Sita Devi', status: 'issued', stock_before: 3150, stock_after: 3130, notes: 'Dr. Sharma emergency kit' },
  { id: 13, date: '2026-07-10', product_id: 2, product: 'Syringe 5ml Disposable', category: 'Consumable', event: 'Stock Transfer', reference: 'TRF-2026-002', department: 'Ward A', quantity: 300, unit_cost: 3.00, total: 900, user: 'Amit Singh', status: 'transferred', stock_before: 3130, stock_after: 2830, notes: 'Monthly stock transfer to Ward A' },
  { id: 14, date: '2026-07-15', product_id: 2, product: 'Syringe 5ml Disposable', category: 'Consumable', event: 'Purchase Return', reference: 'PRT-2026-001', department: 'Central Store', quantity: 50, unit_cost: 3.00, total: 150, user: 'Raj Kumar', status: 'approved', stock_before: 2830, stock_after: 2780, notes: '50 units returned - packaging damage' },
  { id: 15, date: '2026-07-20', product_id: 3, product: 'Digital BP Monitor', category: 'Equipment', event: 'Goods Receipt', reference: 'GRN-2026-003', department: 'Central Store', quantity: 10, unit_cost: 1500, total: 15000, user: 'Raj Kumar', status: 'approved', stock_before: 0, stock_after: 10, notes: 'New equipment received' },
  { id: 16, date: '2026-07-21', product_id: 3, product: 'Digital BP Monitor', category: 'Equipment', event: 'Department Issue', reference: 'ISS-2026-004', department: 'ICU', quantity: 3, unit_cost: 1500, total: 4500, user: 'Amit Singh', status: 'issued', stock_before: 10, stock_after: 7, notes: 'Issued to ICU beds 1-3' },
  { id: 17, date: '2026-07-22', product_id: 3, product: 'Digital BP Monitor', category: 'Equipment', event: 'Department Issue', reference: 'ISS-2026-005', department: 'Ward A', quantity: 2, unit_cost: 1500, total: 3000, user: 'Amit Singh', status: 'issued', stock_before: 7, stock_after: 5, notes: 'Issued to Ward A station 1' },
  { id: 18, date: '2026-07-23', product_id: 3, product: 'Digital BP Monitor', category: 'Equipment', event: 'Stock Adjustment', reference: 'ADJ-2026-001', department: 'Central Store', quantity: 1, unit_cost: 1500, total: 1500, user: 'Raj Kumar', status: 'adjusted', stock_before: 5, stock_after: 4, notes: '1 unit found damaged beyond repair' },
];

export const mockDepartmentConsumption = [
  { id: 1, department: 'ICU', date: '2026-07-01', product: 'Paracetamol 500mg Tablet', category: 'Medicine', quantity: 50, unit_cost: 0.50, total: 25, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 2, department: 'ICU', date: '2026-07-02', product: 'Syringe 5ml Disposable', category: 'Consumable', quantity: 20, unit_cost: 3.00, total: 60, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 3, department: 'ICU', date: '2026-07-05', product: 'Amoxicillin 250mg', category: 'Medicine', quantity: 30, unit_cost: 2.00, total: 60, issued_by: 'Sita Devi', purpose: 'Patient Care' },
  { id: 4, department: 'ICU', date: '2026-07-08', product: 'IV Set', category: 'Consumable', quantity: 15, unit_cost: 60.00, total: 900, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 5, department: 'ICU', date: '2026-07-10', product: 'Digital BP Monitor', category: 'Equipment', quantity: 3, unit_cost: 1500, total: 4500, issued_by: 'Amit Singh', purpose: 'Equipment' },
  { id: 6, department: 'ICU', date: '2026-07-12', product: 'Omeprazole 20mg', category: 'Medicine', quantity: 40, unit_cost: 3.00, total: 120, issued_by: 'Sita Devi', purpose: 'Patient Care' },
  { id: 7, department: 'Ward A', date: '2026-07-01', product: 'Paracetamol 500mg Tablet', category: 'Medicine', quantity: 80, unit_cost: 0.50, total: 40, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 8, department: 'Ward A', date: '2026-07-03', product: 'Surgical Gloves', category: 'Consumable', quantity: 100, unit_cost: 8.00, total: 800, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 9, department: 'Ward A', date: '2026-07-06', product: 'Amlodipine 5mg', category: 'Medicine', quantity: 25, unit_cost: 4.00, total: 100, issued_by: 'Sita Devi', purpose: 'Patient Care' },
  { id: 10, department: 'Ward A', date: '2026-07-10', product: 'Digital BP Monitor', category: 'Equipment', quantity: 2, unit_cost: 1500, total: 3000, issued_by: 'Amit Singh', purpose: 'Equipment' },
  { id: 11, department: 'Ward A', date: '2026-07-14', product: 'Paracetamol 500mg Tablet', category: 'Medicine', quantity: 100, unit_cost: 0.50, total: 50, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 12, department: 'Ward B', date: '2026-07-02', product: 'Insulin Regular', category: 'Medicine', quantity: 10, unit_cost: 85.00, total: 850, issued_by: 'Sita Devi', purpose: 'Patient Care' },
  { id: 13, department: 'Ward B', date: '2026-07-05', product: 'IV Set', category: 'Consumable', quantity: 20, unit_cost: 60.00, total: 1200, issued_by: 'Amit Singh', purpose: 'Patient Care' },
  { id: 14, department: 'Ward B', date: '2026-07-08', product: 'Metformin 500mg', category: 'Medicine', quantity: 60, unit_cost: 2.50, total: 150, issued_by: 'Sita Devi', purpose: 'Patient Care' },
  { id: 15, department: 'OT', date: '2026-07-01', product: 'Syringe 5ml Disposable', category: 'Consumable', quantity: 150, unit_cost: 3.00, total: 450, issued_by: 'Amit Singh', purpose: 'Surgery' },
  { id: 16, department: 'OT', date: '2026-07-04', product: 'Surgical Gloves', category: 'Consumable', quantity: 200, unit_cost: 8.00, total: 1600, issued_by: 'Amit Singh', purpose: 'Surgery' },
  { id: 17, department: 'OT', date: '2026-07-07', product: 'Ceftriaxone 1g', category: 'Medicine', quantity: 25, unit_cost: 45.00, total: 1125, issued_by: 'Sita Devi', purpose: 'Surgery Prophylaxis' },
  { id: 18, department: 'Emergency', date: '2026-07-03', product: 'Morphine 10mg', category: 'Medicine', quantity: 5, unit_cost: 120.00, total: 600, issued_by: 'Sita Devi', purpose: 'Emergency' },
  { id: 19, department: 'Emergency', date: '2026-07-06', product: 'Syringe 5ml Disposable', category: 'Consumable', quantity: 30, unit_cost: 3.00, total: 90, issued_by: 'Amit Singh', purpose: 'Emergency' },
  { id: 20, department: 'Emergency', date: '2026-07-09', product: 'IV Set', category: 'Consumable', quantity: 25, unit_cost: 60.00, total: 1500, issued_by: 'Amit Singh', purpose: 'Emergency' },
  { id: 21, department: 'Laboratory', date: '2026-07-02', product: 'Reagent Kit', category: 'Laboratory', quantity: 5, unit_cost: 2500, total: 12500, issued_by: 'Raj Kumar', purpose: 'Lab Testing' },
  { id: 22, department: 'Laboratory', date: '2026-07-10', product: 'Syringe 5ml Disposable', category: 'Consumable', quantity: 50, unit_cost: 3.00, total: 150, issued_by: 'Amit Singh', purpose: 'Blood Collection' },
  { id: 23, department: 'Radiology', date: '2026-07-05', product: 'Contrast Dye', category: 'Consumable', quantity: 3, unit_cost: 5000, total: 15000, issued_by: 'Raj Kumar', purpose: 'CT Scan' },
  { id: 24, department: 'Ward C', date: '2026-07-04', product: 'Amlodipine 5mg', category: 'Medicine', quantity: 35, unit_cost: 4.00, total: 140, issued_by: 'Sita Devi', purpose: 'Patient Care' },
  { id: 25, department: 'Ward C', date: '2026-07-11', product: 'Omeprazole 20mg', category: 'Medicine', quantity: 45, unit_cost: 3.00, total: 135, issued_by: 'Sita Devi', purpose: 'Patient Care' },
];

export const mockVendorPerformanceData = [
  { id: 1, vendor: 'MediSupply Co', total_orders: 4, total_value: 126500, on_time_delivery: 3, late_delivery: 1, avg_lead_days: 5.5, return_rate: 2.1, quality_score: 92, payment_terms: 'Net 30', outstanding_amount: 18000, rating: 4.5 },
  { id: 2, vendor: 'PharmaDistributors Ltd', total_orders: 4, total_value: 181000, on_time_delivery: 3, late_delivery: 1, avg_lead_days: 6.8, return_rate: 1.5, quality_score: 88, payment_terms: 'Net 45', outstanding_amount: 29000, rating: 4.2 },
];

export const mockStockValuationData = [
  { id: 1, product: 'Paracetamol 500mg Tablet', category: 'Medicine', store: 'Central Store', batch: 'BATCH-001', quantity: 350, unit_cost: 0.50, cost_value: 175, mrp: 1.50, mrp_value: 525, expiry: '2026-12-31', days_to_expiry: 159, status: 'Active' },
  { id: 2, product: 'Paracetamol 500mg Tablet', category: 'Medicine', store: 'Ward A Store', batch: 'BATCH-001', quantity: 200, unit_cost: 0.50, cost_value: 100, mrp: 1.50, mrp_value: 300, expiry: '2026-12-31', days_to_expiry: 159, status: 'Active' },
  { id: 3, product: 'Syringe 5ml Disposable', category: 'Consumable', store: 'Central Store', batch: 'BATCH-002', quantity: 1500, unit_cost: 3.00, cost_value: 4500, mrp: 8.00, mrp_value: 12000, expiry: '2028-03-01', days_to_expiry: 584, status: 'Active' },
  { id: 4, product: 'Syringe 5ml Disposable', category: 'Consumable', store: 'Ward A Store', batch: 'BATCH-002', quantity: 300, unit_cost: 3.00, cost_value: 900, mrp: 8.00, mrp_value: 2400, expiry: '2028-03-01', days_to_expiry: 584, status: 'Active' },
  { id: 5, product: 'Digital BP Monitor', category: 'Equipment', store: 'Central Store', batch: '-', quantity: 4, unit_cost: 1500, cost_value: 6000, mrp: 3500, mrp_value: 14000, expiry: '-', days_to_expiry: 9999, status: 'Active' },
  { id: 6, product: 'Amoxicillin 250mg', category: 'Medicine', store: 'Central Store', batch: 'BATCH-003', quantity: 400, unit_cost: 2.00, cost_value: 800, mrp: 5.00, mrp_value: 2000, expiry: '2026-09-30', days_to_expiry: 67, status: 'Near Expiry' },
  { id: 7, product: 'Insulin Regular', category: 'Medicine', store: 'Pharmacy Counter', batch: 'BATCH-004', quantity: 25, unit_cost: 85.00, cost_value: 2125, mrp: 150.00, mrp_value: 3750, expiry: '2026-10-15', days_to_expiry: 82, status: 'Active' },
  { id: 8, product: 'Ceftriaxone 1g', category: 'Medicine', store: 'Central Store', batch: 'BATCH-005', quantity: 150, unit_cost: 45.00, cost_value: 6750, mrp: 80.00, mrp_value: 12000, expiry: '2027-01-15', days_to_expiry: 174, status: 'Active' },
  { id: 9, product: 'Omeprazole 20mg', category: 'Medicine', store: 'Pharmacy Counter', batch: 'BATCH-006', quantity: 300, unit_cost: 3.00, cost_value: 900, mrp: 7.00, mrp_value: 2100, expiry: '2026-08-20', days_to_expiry: 27, status: 'Near Expiry' },
  { id: 10, product: 'Metformin 500mg', category: 'Medicine', store: 'Pharmacy Counter', batch: 'BATCH-007', quantity: 500, unit_cost: 2.50, cost_value: 1250, mrp: 6.00, mrp_value: 3000, expiry: '2027-06-30', days_to_expiry: 340, status: 'Active' },
  { id: 11, product: 'Amlodipine 5mg', category: 'Medicine', store: 'Pharmacy Counter', batch: 'BATCH-008', quantity: 250, unit_cost: 4.00, cost_value: 1000, mrp: 8.00, mrp_value: 2000, expiry: '2027-03-15', days_to_expiry: 254, status: 'Active' },
  { id: 12, product: 'IV Set', category: 'Consumable', store: 'ICU Store', batch: 'BATCH-009', quantity: 80, unit_cost: 60.00, cost_value: 4800, mrp: 120.00, mrp_value: 9600, expiry: '2027-12-31', days_to_expiry: 524, status: 'Active' },
  { id: 13, product: 'Surgical Gloves', category: 'Consumable', store: 'OT Store', batch: 'BATCH-010', quantity: 500, unit_cost: 8.00, cost_value: 4000, mrp: 15.00, mrp_value: 7500, expiry: '2028-06-30', days_to_expiry: 706, status: 'Active' },
  { id: 14, product: 'Morphine 10mg', category: 'Medicine', store: 'Pharmacy Counter', batch: 'BATCH-011', quantity: 15, unit_cost: 120.00, cost_value: 1800, mrp: 200.00, mrp_value: 3000, expiry: '2026-11-30', days_to_expiry: 128, status: 'Active' },
  { id: 15, product: 'Reagent Kit', category: 'Laboratory', store: 'Central Store', batch: 'BATCH-012', quantity: 10, unit_cost: 2500, cost_value: 25000, mrp: 4000, mrp_value: 40000, expiry: '2027-05-15', days_to_expiry: 294, status: 'Active' },
  { id: 16, product: 'Contrast Dye', category: 'Consumable', store: 'Central Store', batch: 'BATCH-013', quantity: 7, unit_cost: 5000, cost_value: 35000, mrp: 8000, mrp_value: 56000, expiry: '2027-04-20', days_to_expiry: 269, status: 'Active' },
];

export const mockLowStockExpiry = [
  { id: 1, product: 'Omeprazole 20mg', category: 'Medicine', store: 'Pharmacy Counter', current_stock: 300, min_level: 200, reorder_level: 250, max_level: 1000, deficit: 0, batch: 'BATCH-006', expiry: '2026-08-20', days_to_expiry: 27, alert_type: 'Near Expiry', severity: 'Critical', status: 'Action Required' },
  { id: 2, product: 'Amoxicillin 250mg', category: 'Medicine', store: 'Central Store', current_stock: 400, min_level: 300, reorder_level: 400, max_level: 1500, deficit: 0, batch: 'BATCH-003', expiry: '2026-09-30', days_to_expiry: 67, alert_type: 'Near Expiry', severity: 'Warning', status: 'Monitor' },
  { id: 3, product: 'Morphine 10mg', category: 'Medicine', store: 'Pharmacy Counter', current_stock: 15, min_level: 20, reorder_level: 25, max_level: 100, deficit: 10, batch: 'BATCH-011', expiry: '2026-11-30', days_to_expiry: 128, alert_type: 'Low Stock', severity: 'Critical', status: 'Reorder Needed' },
  { id: 4, product: 'Insulin Regular', category: 'Medicine', store: 'Pharmacy Counter', current_stock: 25, min_level: 30, reorder_level: 50, max_level: 200, deficit: 25, batch: 'BATCH-004', expiry: '2026-10-15', days_to_expiry: 82, alert_type: 'Low Stock', severity: 'Critical', status: 'Reorder Needed' },
  { id: 5, product: 'Digital BP Monitor', category: 'Equipment', store: 'Central Store', current_stock: 4, min_level: 5, reorder_level: 10, max_level: 50, deficit: 6, batch: '-', expiry: '-', days_to_expiry: 9999, alert_type: 'Low Stock', severity: 'Warning', status: 'Reorder Needed' },
  { id: 6, product: 'IV Set', category: 'Consumable', store: 'ICU Store', current_stock: 80, min_level: 100, reorder_level: 150, max_level: 500, deficit: 70, batch: 'BATCH-009', expiry: '2027-12-31', days_to_expiry: 524, alert_type: 'Low Stock', severity: 'Warning', status: 'Reorder Needed' },
];

export const mockGRNReportData = [
  { id: 1, grn_number: 'GRN-2026-001', grn_date: '2026-07-09', po_number: 'PO-2026-001', vendor: 'MediSupply Co', received_by: 'Raj Kumar', total_items: 5, total_qty: 500, total_value: 25000, quality_check: 'Passed', status: 'approved', remarks: 'All items verified, batch numbers recorded', invoice_number: 'INV-MS-2026-001' },
  { id: 2, grn_number: 'GRN-2026-002', grn_date: '2026-07-11', po_number: 'PO-2026-002', vendor: 'PharmaDistributors Ltd', received_by: 'Raj Kumar', total_items: 8, total_qty: 2000, total_value: 45000, quality_check: 'Passed', status: 'approved', remarks: 'Complete delivery, no discrepancies', invoice_number: 'INV-PD-2026-002' },
  { id: 3, grn_number: 'GRN-2026-003', grn_date: '2026-07-27', po_number: 'PO-2026-008', vendor: 'PharmaDistributors Ltd', received_by: 'Sita Devi', total_items: 7, total_qty: 450, total_value: 29000, quality_check: 'Partial Pass', status: 'approved', remarks: '3 items with minor packaging damage, accepted', invoice_number: 'INV-PD-2026-008' },
  { id: 4, grn_number: 'GRN-2026-004', grn_date: '2026-07-24', po_number: 'PO-2026-005', vendor: 'MediSupply Co', received_by: 'Raj Kumar', total_items: 20, total_qty: 1500, total_value: 78000, quality_check: 'Pending', status: 'pending', remarks: 'Awaiting QC lab results', invoice_number: 'INV-MS-2026-005' },
];

export const mockIssueReportData = [
  { id: 1, issue_number: 'ISS-2026-001', issue_date: '2026-07-10', issued_to: 'Department', department: 'ICU', items: 3, total_qty: 120, total_value: 550, issued_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'issued', returnable: false },
  { id: 2, issue_number: 'ISS-2026-002', issue_date: '2026-07-03', issued_to: 'Department', department: 'ICU', items: 1, total_qty: 200, total_value: 600, issued_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'issued', returnable: false },
  { id: 3, issue_number: 'ISS-2026-003', issue_date: '2026-07-05', issued_to: 'Department', department: 'OT', items: 2, total_qty: 350, total_value: 2050, issued_by: 'Amit Singh', approved_by: 'Sita Devi', status: 'issued', returnable: false },
  { id: 4, issue_number: 'ISS-2026-004', issue_date: '2026-07-21', issued_to: 'Department', department: 'ICU', items: 1, total_qty: 3, total_value: 4500, issued_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'issued', returnable: true },
  { id: 5, issue_number: 'ISS-2026-005', issue_date: '2026-07-22', issued_to: 'Department', department: 'Ward A', items: 1, total_qty: 2, total_value: 3000, issued_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'issued', returnable: true },
  { id: 6, issue_number: 'ISS-2026-006', issue_date: '2026-07-15', issued_to: 'Employee', department: 'Ward A', employee: 'Dr. Sharma', items: 1, total_qty: 20, total_value: 60, issued_by: 'Sita Devi', approved_by: 'Raj Kumar', status: 'returned', returnable: true },
  { id: 7, issue_number: 'ISS-2026-007', issue_date: '2026-07-18', issued_to: 'Employee', department: 'Emergency', employee: 'Nurse Priya', items: 1, total_qty: 5, total_value: 40, issued_by: 'Sita Devi', approved_by: 'Sita Devi', status: 'issued', returnable: true },
];

export const mockTransferReportData = [
  { id: 1, transfer_number: 'TRF-2026-001', transfer_date: '2026-07-14', from_store: 'Central Store', to_store: 'Ward A Store', items: 1, total_qty: 200, total_value: 100, transferred_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'completed', reason: 'Monthly ward stock replenishment', transport_mode: 'Manual' },
  { id: 2, transfer_number: 'TRF-2026-002', transfer_date: '2026-07-10', from_store: 'Central Store', to_store: 'Ward A Store', items: 1, total_qty: 300, total_value: 900, transferred_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'completed', reason: 'Ward stock replenishment', transport_mode: 'Manual' },
  { id: 3, transfer_number: 'TRF-2026-003', transfer_date: '2026-07-16', from_store: 'Pharmacy Counter', to_store: 'ICU Store', items: 2, total_qty: 50, total_value: 525, transferred_by: 'Sita Devi', approved_by: 'Raj Kumar', status: 'completed', reason: 'Emergency ICU restocking', transport_mode: 'Manual' },
  { id: 4, transfer_number: 'TRF-2026-004', transfer_date: '2026-07-20', from_store: 'Central Store', to_store: 'OT Store', items: 3, total_qty: 150, total_value: 2200, transferred_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'in_transit', reason: 'Surgery prep stock', transport_mode: 'Cart' },
  { id: 5, transfer_number: 'TRF-2026-005', transfer_date: '2026-07-22', from_store: 'Ward A Store', to_store: 'Ward B Store', items: 1, total_qty: 40, total_value: 20, transferred_by: 'Amit Singh', approved_by: 'Sita Devi', status: 'pending_approval', reason: 'Cross-ward balance adjustment', transport_mode: 'Manual' },
];

export const mockDamageReturnReport = [
  { id: 1, type: 'Damage', number: 'DMG-2026-001', date: '2026-07-16', product: 'Paracetamol 500mg Tablet', category: 'Medicine', quantity: 5, unit_cost: 0.50, total: 2.50, reason: 'Broken tablets found during stock check', reported_by: 'Raj Kumar', approved_by: 'Sita Devi', status: 'approved', action: 'Written off', store: 'Central Store' },
  { id: 2, type: 'Purchase Return', number: 'PRT-2026-001', date: '2026-07-15', product: 'Syringe 5ml Disposable', category: 'Consumable', quantity: 50, unit_cost: 3.00, total: 150, reason: 'Packaging damage - outer box crushed', reported_by: 'Raj Kumar', approved_by: 'Raj Kumar', status: 'approved', action: 'Returned to Vendor', store: 'Central Store' },
  { id: 3, type: 'Stock Return', number: 'SRT-2026-001', date: '2026-07-18', product: 'IV Set', category: 'Consumable', quantity: 10, unit_cost: 60.00, total: 600, reason: 'Excess stock returned by ICU', reported_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'received', action: 'Returned to Store', store: 'ICU Store' },
  { id: 4, type: 'Damage', number: 'DMG-2026-002', date: '2026-07-20', product: 'Digital BP Monitor', category: 'Equipment', quantity: 1, unit_cost: 1500, total: 1500, reason: 'Display screen cracked during patient use', reported_by: 'Amit Singh', approved_by: 'Raj Kumar', status: 'approved', action: 'Sent for repair', store: 'ICU Store' },
  { id: 5, type: 'Purchase Return', number: 'PRT-2026-002', date: '2026-07-23', product: 'Amoxicillin 250mg', category: 'Medicine', quantity: 20, unit_cost: 2.00, total: 40, reason: 'Wrong batch delivered - near expiry', reported_by: 'Sita Devi', approved_by: 'Raj Kumar', status: 'pending', action: 'Pending vendor confirmation', store: 'Central Store' },
  { id: 6, type: 'Stock Return', number: 'SRT-2026-002', date: '2026-07-21', product: 'Surgical Gloves', category: 'Consumable', quantity: 30, unit_cost: 8.00, total: 240, reason: 'OT cancelled procedures - surplus', reported_by: 'Amit Singh', approved_by: 'Sita Devi', status: 'received', action: 'Returned to Store', store: 'OT Store' },
  { id: 7, type: 'Damage', number: 'DMG-2026-003', date: '2026-07-22', product: 'IV Set', category: 'Consumable', quantity: 3, unit_cost: 60.00, total: 180, reason: 'Contamination detected pre-use', reported_by: 'Nurse Priya', approved_by: 'Raj Kumar', status: 'approved', action: 'Destroyed', store: 'ICU Store' },
];

export const mockVerificationReport = [
  { id: 1, verification_number: 'VER-2026-001', verification_date: '2026-07-18', verification_type: 'Cycle Count', store: 'Central Store', verified_by: 'Vikram Patel', approved_by: 'Raj Kumar', total_items: 8, matched_items: 7, mismatched_items: 1, system_value: 47675, physical_value: 47652, variance: -23, status: 'completed', remarks: '1 item count mismatch (Paracetamol -23 tablets), adjusted' },
  { id: 2, verification_number: 'VER-2026-002', verification_date: '2026-07-20', verification_type: 'Spot Check', store: 'Pharmacy Counter', verified_by: 'Sita Devi', approved_by: 'Raj Kumar', total_items: 6, matched_items: 6, mismatched_items: 0, system_value: 8175, physical_value: 8175, variance: 0, status: 'completed', remarks: 'All items matched perfectly' },
  { id: 3, verification_number: 'VER-2026-003', verification_date: '2026-07-22', verification_type: 'Full Count', store: 'ICU Store', verified_by: 'Amit Singh', approved_by: 'Raj Kumar', total_items: 4, matched_items: 3, mismatched_items: 1, system_value: 9400, physical_value: 9350, variance: -50, status: 'completed', remarks: 'IV Set shortage of 10 units, investigation pending' },
  { id: 4, verification_number: 'VER-2026-004', verification_date: '2026-07-23', verification_type: 'Cycle Count', store: 'OT Store', verified_by: 'Amit Singh', approved_by: 'Sita Devi', total_items: 3, matched_items: 3, mismatched_items: 0, system_value: 12500, physical_value: 12500, variance: 0, status: 'completed', remarks: 'All surgical items matched' },
];

export const mockAuditTrailReport = [
  { id: 1, date: '2026-07-01', time: '09:15', user: 'Priya Sharma', role: 'Purchase Officer', action: 'Created Purchase Request', entity: 'PR-2026-001', department: 'ICU', details: 'Created PR for Paracetamol 500mg x500 units', ip: '192.168.1.10' },
  { id: 2, date: '2026-07-02', time: '10:00', user: 'Raj Kumar', role: 'Store Manager', action: 'Approved Purchase Request', entity: 'PR-2026-001', department: 'ICU', details: 'Approved PR-2026-001 for ICU restocking', ip: '192.168.1.05' },
  { id: 3, date: '2026-07-02', time: '14:30', user: 'Priya Sharma', role: 'Purchase Officer', action: 'Created Purchase Order', entity: 'PO-2026-001', department: 'ICU', details: 'PO created for MediSupply Co, value ₹25,000', ip: '192.168.1.10' },
  { id: 4, date: '2026-07-05', time: '09:45', user: 'Raj Kumar', role: 'Store Manager', action: 'Approved Purchase Order', entity: 'PO-2026-002', department: 'Pharmacy', details: 'Approved PO for PharmaDistributors, value ₹45,000', ip: '192.168.1.05' },
  { id: 5, date: '2026-07-09', time: '11:00', user: 'Raj Kumar', role: 'Store Manager', action: 'Received Goods', entity: 'GRN-2026-001', department: 'Central Store', details: 'Received 500 units Paracetamol, batch BATCH-001', ip: '192.168.1.05' },
  { id: 6, date: '2026-07-10', time: '09:30', user: 'Amit Singh', role: 'Store Keeper', action: 'Issued to Department', entity: 'ISS-2026-001', department: 'ICU', details: 'Issued 120 items to ICU', ip: '192.168.1.20' },
  { id: 7, date: '2026-07-11', time: '15:00', user: 'Raj Kumar', role: 'Store Manager', action: 'Received Goods', entity: 'GRN-2026-002', department: 'Central Store', details: 'Received 2000 Syringes from PharmaDistributors', ip: '192.168.1.05' },
  { id: 8, date: '2026-07-14', time: '10:15', user: 'Amit Singh', role: 'Store Keeper', action: 'Stock Transfer', entity: 'TRF-2026-001', department: 'Ward A', details: 'Transferred 200 units Paracetamol to Ward A', ip: '192.168.1.20' },
  { id: 9, date: '2026-07-15', time: '11:30', user: 'Raj Kumar', role: 'Store Manager', action: 'Approved Return', entity: 'PRT-2026-001', department: 'Central Store', details: 'Approved return of 50 damaged syringes to vendor', ip: '192.168.1.05' },
  { id: 10, date: '2026-07-16', time: '09:00', user: 'Raj Kumar', role: 'Store Manager', action: 'Reported Damage', entity: 'DMG-2026-001', department: 'Central Store', details: '5 broken Paracetamol tablets reported', ip: '192.168.1.05' },
  { id: 11, date: '2026-07-18', time: '14:00', user: 'Vikram Patel', role: 'Inventory Analyst', action: 'Physical Verification', entity: 'VER-2026-001', department: 'Central Store', details: 'Cycle count completed, 7/8 items matched', ip: '192.168.1.30' },
  { id: 12, date: '2026-07-20', time: '09:30', user: 'Amit Singh', role: 'Store Keeper', action: 'Stock Adjustment', entity: 'ADJ-2026-001', department: 'Central Store', details: 'Adjusted -1 BP Monitor (damaged beyond repair)', ip: '192.168.1.20' },
  { id: 13, date: '2026-07-22', time: '16:00', user: 'Raj Kumar', role: 'Store Manager', action: 'Approved Purchase Order', entity: 'PO-2026-008', department: 'Ward C', details: 'Approved PO for PharmaDistributors, value ₹29,000', ip: '192.168.1.05' },
  { id: 14, date: '2026-07-23', time: '10:45', user: 'Sita Devi', role: 'Pharmacist', action: 'Returned to Store', entity: 'SRT-2026-001', department: 'ICU Store', details: 'Returned 10 excess IV Sets to Central Store', ip: '192.168.1.15' },
  { id: 15, date: '2026-07-24', time: '08:00', user: 'Raj Kumar', role: 'Store Manager', action: 'System Login', entity: '-', department: 'Central Store', details: 'Daily login - shift start', ip: '192.168.1.05' },
];