import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck, Users, ClipboardList, Wallet, Plus, Search, UserPlus, ArrowRight, CheckCircle2 } from 'lucide-react';
import { formatInr, formatInrCompact } from '@sharma/shared';
import { api, formatDateIst } from '../lib/api';
import { useToast } from '../components/Toast';
import { KpiCard, StatusBadge, Modal, ErrorBanner } from '../components/ui';

export function PurchasesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<'orders' | 'suppliers' | 'payments'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [newSupplierOpen, setNewSupplierOpen] = useState(false);
  const [newPoOpen, setNewPoOpen] = useState(false);
  const [receivePoId, setReceivePoId] = useState<string | null>(null);
  const [payPo, setPayPo] = useState<any | null>(null);

  const { data: summary } = useQuery({ queryKey: ['purchases-summary'], queryFn: () => api('/purchases/summary') });
  const { data: poData } = useQuery({
    queryKey: ['purchase-orders', search, statusFilter],
    queryFn: () => api(`/purchase-orders?search=${encodeURIComponent(search)}&status=${statusFilter}`),
  });
  const { data: supData } = useQuery({ queryKey: ['suppliers'], queryFn: () => api('/suppliers') });
  const { data: payData } = useQuery({ queryKey: ['supplier-payments'], queryFn: () => api('/supplier-payments') });

  const incoming = (poData?.purchaseOrders ?? []).filter((p: any) => ['ordered', 'in_transit', 'partial'].includes(p.status));

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><Truck size={28} /></div>
          <div>
            <h1 className="page-title">Purchase & Suppliers</h1>
            <p className="page-subtitle">Manage purchase orders, suppliers, payables and incoming stock.</p>
          </div>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn" onClick={() => setNewSupplierOpen(true)}>
            <UserPlus size={16} /> Add Supplier
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setNewPoOpen(true)}>
            <Plus size={16} /> New Purchase
          </button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="green" icon={<Truck size={21} />} label="Monthly Purchases" value={formatInrCompact(summary?.monthlyPurchasesPaise ?? 0)} />
        <KpiCard tint="blue" icon={<Users size={21} />} label="Active Suppliers" value={summary?.activeSuppliers ?? 0} />
        <KpiCard tint="amber" icon={<ClipboardList size={21} />} label="Pending Orders" value={summary?.pendingOrders ?? 0} />
        <KpiCard tint="purple" icon={<Wallet size={21} />} label="Outstanding Payables" value={formatInr(summary?.outstandingPayablesPaise ?? 0, false)} />
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>Purchase Orders</button>
          <button type="button" className={`tab-btn ${tab === 'suppliers' ? 'active' : ''}`} onClick={() => setTab('suppliers')}>Suppliers</button>
          <button type="button" className={`tab-btn ${tab === 'payments' ? 'active' : ''}`} onClick={() => setTab('payments')}>Payments</button>
        </div>

        {tab === 'orders' && (
          <>
            <div className="toolbar">
              <div className="search-input-wrap">
                <Search size={16} />
                <input className="input" placeholder="Search PO number or supplier..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All Status</option>
                <option value="ordered">Ordered</option>
                <option value="in_transit">In Transit</option>
                <option value="partial">Partial</option>
                <option value="received">Received</option>
              </select>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>PO Number</th>
                    <th>Supplier</th>
                    <th>Order Date</th>
                    <th className="num">Items</th>
                    <th className="num">Total Amount</th>
                    <th>Payment</th>
                    <th>Delivery Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(poData?.purchaseOrders ?? []).map((po: any) => (
                    <tr key={po.id}>
                      <td style={{ fontWeight: 700, color: 'var(--primary)' }}>{po.po_number}</td>
                      <td style={{ fontWeight: 600 }}>{po.supplier_name}</td>
                      <td className="tabular">{po.order_date}</td>
                      <td className="num">{po.total_items}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatInr(po.total_paise)}</td>
                      <td><StatusBadge status={po.payment_status} /></td>
                      <td><StatusBadge status={po.status} /></td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        {po.status !== 'received' && po.status !== 'cancelled' && (
                          <button type="button" className="btn btn-sm btn-outline-green" onClick={() => setReceivePoId(po.id)}>Receive</button>
                        )}
                        {po.payment_status !== 'paid' && (
                          <button type="button" className="btn btn-sm" onClick={() => setPayPo(po)}>Pay</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'suppliers' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Supplier</th><th>Contact</th><th>Phone</th><th>GSTIN</th><th className="num">Terms</th><th className="num">Outstanding</th></tr></thead>
              <tbody>
                {(supData?.suppliers ?? []).map((s: any) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 700 }}>{s.name}</td>
                    <td>{s.contact_person || '—'}</td>
                    <td className="tabular">{s.phone || '—'}</td>
                    <td className="tabular">{s.gstin || '—'}</td>
                    <td className="num">{s.payment_terms_days} days</td>
                    <td className="num" style={{ fontWeight: 700, color: s.outstanding_paise > 0 ? 'var(--red)' : 'var(--primary)' }}>{formatInr(s.outstanding_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'payments' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Supplier</th><th>PO</th><th>Mode</th><th>Reference</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {(payData?.payments ?? []).map((p: any) => (
                  <tr key={p.id}>
                    <td className="tabular">{formatDateIst(p.paid_at)}</td>
                    <td style={{ fontWeight: 600 }}>{p.supplier_name}</td>
                    <td>{p.po_number || '—'}</td>
                    <td style={{ textTransform: 'uppercase' }}>{p.payment_mode.replace('_', ' ')}</td>
                    <td className="tabular">{p.reference_no || '—'}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatInr(p.amount_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }} className="two-col-split">
        <div className="card">
          <div className="card-header"><h2 className="card-title"><Users size={17} color="var(--primary)" /> Supplier Overview</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Supplier</th><th>Recent Order</th><th className="num">Outstanding Balance</th></tr></thead>
              <tbody>
                {(supData?.suppliers ?? []).slice(0, 4).map((s: any) => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td className="tabular">{s.recent_po_number ? `${s.recent_order_date} (${s.recent_po_number})` : '—'}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatInr(s.outstanding_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title"><Truck size={17} color="var(--primary)" /> Incoming Deliveries</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Expected Date</th><th>PO Reference</th><th>Supplier</th><th className="num">Qty</th><th>Action</th></tr></thead>
              <tbody>
                {incoming.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)' }}>All orders received.</td></tr>
                ) : incoming.slice(0, 4).map((po: any) => (
                  <tr key={po.id}>
                    <td className="tabular">{po.expected_date}</td>
                    <td style={{ fontWeight: 700 }}>{po.po_number}</td>
                    <td>{po.supplier_name}</td>
                    <td className="num">{po.total_items - po.received_items}</td>
                    <td>
                      <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={() => setReceivePoId(po.id)}>
                        Receive Stock <ArrowRight size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {newSupplierOpen && (
        <NewSupplierModal
          onClose={() => setNewSupplierOpen(false)}
          onSaved={() => {
            setNewSupplierOpen(false);
            queryClient.invalidateQueries({ queryKey: ['suppliers'] });
            queryClient.invalidateQueries({ queryKey: ['purchases-summary'] });
            toast.push('Supplier added.', 'success');
          }}
        />
      )}
      {newPoOpen && (
        <NewPoModal
          suppliers={supData?.suppliers ?? []}
          onClose={() => setNewPoOpen(false)}
          onSaved={() => {
            setNewPoOpen(false);
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            queryClient.invalidateQueries({ queryKey: ['purchases-summary'] });
            toast.push('Purchase Order created.', 'success');
          }}
        />
      )}
      {receivePoId && (
        <ReceivePoModal
          poId={receivePoId}
          onClose={() => setReceivePoId(null)}
          onReceived={() => {
            setReceivePoId(null);
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            queryClient.invalidateQueries({ queryKey: ['purchases-summary'] });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.push('Goods received and added to batch ledger.', 'success');
          }}
        />
      )}
      {payPo && (
        <SupplierPayModal
          po={payPo}
          onClose={() => setPayPo(null)}
          onPaid={() => {
            setPayPo(null);
            queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
            queryClient.invalidateQueries({ queryKey: ['supplier-payments'] });
            queryClient.invalidateQueries({ queryKey: ['purchases-summary'] });
            toast.push('Supplier payment recorded.', 'success');
          }}
        />
      )}
    </>
  );
}

function NewSupplierModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [terms, setTerms] = useState('30');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/suppliers', { method: 'POST', body: JSON.stringify({ name, contactPerson: contact, phone, gstin, paymentTermsDays: Number(terms) }) });
      onSaved();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title="Add New Supplier" onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="sup-form" className="btn btn-primary">Save Supplier</button></>}>
      <form id="sup-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div className="form-grid">
          <div className="field"><label>Supplier Name *</label><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label>Contact Person</label><input className="input" value={contact} onChange={(e) => setContact(e.target.value)} /></div>
          <div className="field"><label>Phone</label><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="field"><label>GSTIN</label><input className="input" value={gstin} onChange={(e) => setGstin(e.target.value)} /></div>
          <div className="field"><label>Payment Terms (days)</label><input type="number" className="input" value={terms} onChange={(e) => setTerms(e.target.value)} /></div>
        </div>
      </form>
    </Modal>
  );
}

function NewPoModal({ suppliers, onClose, onSaved }: { suppliers: any[]; onClose: () => void; onSaved: () => void }) {
  const { data: prodData } = useQuery({ queryKey: ['products-po'], queryFn: () => api('/products?pageSize=100') });
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [productId, setProductId] = useState('');
  const [qty, setQty] = useState('50');
  const [costRs, setCostRs] = useState('30');
  const [expectedDate, setExpectedDate] = useState(new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10));
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = productId || prodData?.items?.[0]?.id;
    try {
      await api('/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: supplierId || suppliers[0]?.id,
          expectedDate,
          status: 'ordered',
          lines: [{ productId: pid, orderedQty: Number(qty), unitCostPaise: Math.round(Number(costRs) * 100), gstRateBps: 1200 }],
        }),
      });
      onSaved();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title="Create Purchase Order" onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="po-form" className="btn btn-primary">Create PO</button></>}>
      <form id="po-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div className="form-grid">
          <div className="field">
            <label>Supplier *</label>
            <select className="select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field"><label>Expected Date *</label><input type="date" className="input" required value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} /></div>
          <div className="field">
            <label>Medicine *</label>
            <select className="select" value={productId} onChange={(e) => setProductId(e.target.value)}>
              {(prodData?.items ?? []).map((p: any) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </div>
          <div className="field"><label>Order Quantity *</label><input type="number" className="input" min={1} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div className="field"><label>Unit Cost (₹) *</label><input type="number" step="0.01" className="input" min={0} value={costRs} onChange={(e) => setCostRs(e.target.value)} /></div>
        </div>
      </form>
    </Modal>
  );
}

function ReceivePoModal({ poId, onClose, onReceived }: { poId: string; onClose: () => void; onReceived: () => void }) {
  const { data } = useQuery({ queryKey: ['po-detail', poId], queryFn: () => api(`/purchase-orders/${poId}`) });
  const [invRef, setInvRef] = useState(`SINV-${Date.now().toString().slice(-5)}`);
  const [batchCode, setBatchCode] = useState(`RCV-${Date.now().toString().slice(-4)}`);
  const [expDate, setExpDate] = useState('2027-12-31');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const lines = (data?.lines ?? [])
        .filter((l: any) => l.ordered_qty > l.received_qty)
        .map((l: any) => ({
          poLineId: l.id,
          productId: l.product_id,
          batchCode,
          expiryDate: expDate,
          receivedQty: l.ordered_qty - l.received_qty,
          rejectedQty: 0,
          unitCostPaise: l.unit_cost_paise,
          mrpPaise: Math.max(l.unit_cost_paise + 500, Math.round(l.unit_cost_paise * 1.4)),
        }));
      await api(`/purchase-orders/${poId}/receive`, {
        method: 'POST',
        body: JSON.stringify({ supplierInvoiceRef: invRef, lines }),
      });
      onReceived();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title={data?.po ? `Receive Stock — ${data.po.po_number}` : 'Receive Stock'} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="rcv-form" className="btn btn-primary"><CheckCircle2 size={15} /> Post Goods Receipt</button></>}>
      <form id="rcv-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div className="form-grid">
          <div className="field"><label>Supplier Invoice Ref. *</label><input className="input" required value={invRef} onChange={(e) => setInvRef(e.target.value)} /></div>
          <div className="field"><label>Batch Code *</label><input className="input" required value={batchCode} onChange={(e) => setBatchCode(e.target.value)} /></div>
          <div className="field"><label>Expiry Date *</label><input type="date" className="input" required value={expDate} onChange={(e) => setExpDate(e.target.value)} /></div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Medicine</th><th className="num">Ordered</th><th className="num">Already Recv</th><th className="num">Receiving Now</th></tr></thead>
            <tbody>
              {(data?.lines ?? []).map((l: any) => (
                <tr key={l.id}><td>{l.product_name_snapshot}</td><td className="num">{l.ordered_qty}</td><td className="num">{l.received_qty}</td><td className="num" style={{ fontWeight: 700, color: 'var(--primary)' }}>{Math.max(0, l.ordered_qty - l.received_qty)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>
    </Modal>
  );
}

function SupplierPayModal({ po, onClose, onPaid }: { po: any; onClose: () => void; onPaid: () => void }) {
  const remaining = po.total_paise - po.paid_paise;
  const [amountRs, setAmountRs] = useState((remaining / 100).toFixed(2));
  const [mode, setMode] = useState('bank_transfer');
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/supplier-payments', {
        method: 'POST',
        body: JSON.stringify({ supplierId: po.supplier_id, poId: po.id, amountPaise: Math.round(Number(amountRs) * 100), paymentMode: mode, referenceNo: ref }),
      });
      onPaid();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title={`Record Payment — ${po.po_number}`} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="spay-form" className="btn btn-primary">Record Payment</button></>}>
      <form id="spay-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div style={{ fontSize: 13 }}>Remaining balance: <strong>{formatInr(remaining)}</strong></div>
        <div className="form-grid">
          <div className="field"><label>Amount (₹) *</label><input type="number" step="0.01" className="input" required value={amountRs} onChange={(e) => setAmountRs(e.target.value)} /></div>
          <div className="field">
            <label>Payment Mode</label>
            <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="bank_transfer">Bank Transfer</option><option value="upi">UPI</option><option value="cash">Cash</option>
            </select>
          </div>
          <div className="field"><label>Reference / UTR</label><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
        </div>
      </form>
    </Modal>
  );
}
