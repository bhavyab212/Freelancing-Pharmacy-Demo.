import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, CalendarClock, XCircle, PackageX, IndianRupee, Search, Plus, Download, ShieldAlert, BarChart2 } from 'lucide-react';
import { formatInr, formatExpiryShort } from '@sharma/shared';
import { api } from '../lib/api';
import { useToast } from '../components/Toast';
import { KpiCard, StatusBadge, Modal, ErrorBanner } from '../components/ui';

export function ExpiryReturnsPage() {
  const [params] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [tab, setTab] = useState<'expiry' | 'supplier' | 'customer'>(
    params.get('tab') === 'customer' ? 'customer' : params.get('tab') === 'supplier' ? 'supplier' : 'expiry'
  );
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [windowFilter, setWindowFilter] = useState(params.get('window') ?? 'all');
  const [returnBatch, setReturnBatch] = useState<any | null>(null);

  const { data: expData } = useQuery({
    queryKey: ['expiry', search, windowFilter],
    queryFn: () => api(`/expiry?search=${encodeURIComponent(search)}&window=${windowFilter}`),
  });
  const { data: supRetData } = useQuery({ queryKey: ['returns-supplier'], queryFn: () => api('/returns/supplier') });
  const { data: custRetData } = useQuery({ queryKey: ['returns-customer'], queryFn: () => api('/returns/customer') });

  const quarantine = async (batchId: string) => {
    try {
      await api(`/batches/${batchId}/quarantine`, { method: 'POST', body: JSON.stringify({ reason: 'Expired/unsafe lot quarantined' }) });
      queryClient.invalidateQueries({ queryKey: ['expiry'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.push('Batch quarantined and blocked from sale.', 'success');
    } catch (err: any) { toast.push(err.message, 'error'); }
  };

  const actSupplierReturn = async (id: string, action: string) => {
    try {
      await api(`/returns/supplier/${id}/actions`, { method: 'POST', body: JSON.stringify({ action }) });
      queryClient.invalidateQueries({ queryKey: ['returns-supplier'] });
      queryClient.invalidateQueries({ queryKey: ['expiry'] });
      toast.push(`Supplier return updated (${action}).`, 'success');
    } catch (err: any) { toast.push(err.message, 'error'); }
  };

  const actCustomerReturn = async (id: string, action: 'restock' | 'discard') => {
    try {
      await api(`/returns/customer/${id}/actions`, { method: 'POST', body: JSON.stringify({ action }) });
      queryClient.invalidateQueries({ queryKey: ['returns-customer'] });
      queryClient.invalidateQueries({ queryKey: ['expiry'] });
      toast.push(`Customer return ${action === 'restock' ? 'verified & restocked' : 'discarded'}.`, 'success');
    } catch (err: any) { toast.push(err.message, 'error'); }
  };

  const kpis = expData?.kpis ?? { expiring30Batches: 0, expiredBatches: 0, pendingReturns: 0, recoverableValuePaise: 0 };

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><RotateCcw size={28} /></div>
          <div>
            <h1 className="page-title">Expiry & Returns</h1>
            <p className="page-subtitle">Monitor expiring batches and manage medicine return lifecycles.</p>
          </div>
        </div>
        <div className="page-header-actions">
          <a className="btn" href="/api/v1/reports/expiry_returns/export?format=xlsx">
            <Download size={16} /> Export List
          </a>
          <button type="button" className="btn btn-primary" onClick={() => setTab('supplier')}>
            <Plus size={16} /> Supplier Returns
          </button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="amber" icon={<CalendarClock size={21} />} label="Expiring in 30 Days" value={`${kpis.expiring30Batches} batches`} />
        <KpiCard tint="red" icon={<XCircle size={21} />} label="Expired / Quarantined" value={`${kpis.expiredBatches} batches`} />
        <KpiCard tint="purple" icon={<PackageX size={21} />} label="Pending Returns" value={kpis.pendingReturns} />
        <KpiCard tint="green" icon={<IndianRupee size={21} />} label="Est. Recoverable Value" value={formatInr(kpis.recoverableValuePaise, false)} />
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'expiry' ? 'active' : ''}`} onClick={() => setTab('expiry')}>Expiry Tracking</button>
          <button type="button" className={`tab-btn ${tab === 'supplier' ? 'active' : ''}`} onClick={() => setTab('supplier')}>Supplier Returns</button>
          <button type="button" className={`tab-btn ${tab === 'customer' ? 'active' : ''}`} onClick={() => setTab('customer')}>Customer Returns</button>
        </div>

        {tab === 'expiry' && (
          <>
            <div className="toolbar">
              <div className="search-input-wrap">
                <Search size={16} />
                <input className="input" placeholder="Search medicine or batch..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <select className="select" value={windowFilter} onChange={(e) => setWindowFilter(e.target.value)}>
                <option value="all">All Batches</option>
                <option value="0">Expired Only</option>
                <option value="30">0 – 30 Days</option>
                <option value="60">Within 60 Days</option>
                <option value="90">Within 90 Days</option>
              </select>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Medicine</th><th>Batch No.</th><th>Expiry Date</th><th>Days Left</th><th className="num">Stock Qty</th><th className="num">Stock Value</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {(expData?.items ?? []).slice(0, 12).map((b: any) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 700 }}>{b.product_name}</td>
                      <td className="tabular">{b.batch_code}</td>
                      <td className="tabular">{formatExpiryShort(b.expiry_date)}</td>
                      <td>
                        <span className={`badge ${b.daysLeft <= 0 ? 'red' : b.daysLeft <= 30 ? 'amber' : 'green'}`}>
                          {b.daysLeft <= 0 ? `${Math.abs(b.daysLeft)} days overdue` : `${b.daysLeft} days`}
                        </span>
                      </td>
                      <td className="num">{b.stockQty} {b.sale_unit}</td>
                      <td className="num">{formatInr(b.stockValuePaise)}</td>
                      <td><StatusBadge status={b.expiryStatus} /></td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        {b.expiryStatus === 'expired' && (
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => quarantine(b.id)}>
                            <ShieldAlert size={13} /> Quarantine
                          </button>
                        )}
                        <button type="button" className="btn btn-sm btn-outline-green" onClick={() => setReturnBatch(b)}>
                          Create Return
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'supplier' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Return No.</th><th>Supplier</th><th>Medicine / Batch</th><th className="num">Qty</th><th className="num">Est. Value</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {(supRetData?.returns ?? []).map((r: any) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>{r.return_number}</td>
                    <td>{r.supplier_name}</td>
                    <td>{r.product_name} ({r.batch_code})</td>
                    <td className="num">{r.quantity}</td>
                    <td className="num">{formatInr(r.estimated_value_paise)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.reason}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td style={{ display: 'flex', gap: 5 }}>
                      {r.status === 'pending' && <button type="button" className="btn btn-sm btn-outline-green" onClick={() => actSupplierReturn(r.id, 'approve')}>Approve</button>}
                      {r.status === 'approved' && <button type="button" className="btn btn-sm btn-primary" onClick={() => actSupplierReturn(r.id, 'send')}>Mark Sent</button>}
                      {r.status === 'sent' && <button type="button" className="btn btn-sm" onClick={() => actSupplierReturn(r.id, 'acknowledge')}>Acknowledge</button>}
                      {r.status === 'acknowledged' && <button type="button" className="btn btn-sm btn-primary" onClick={() => actSupplierReturn(r.id, 'record_credit')}>Record Credit</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'customer' && (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Return No.</th><th>Invoice</th><th>Customer</th><th>Medicine</th><th className="num">Qty</th><th className="num">Refund</th><th>Disposition</th><th>Action</th></tr></thead>
              <tbody>
                {(custRetData?.returns ?? []).map((r: any) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>{r.return_number}</td>
                    <td>{r.invoice_number}</td>
                    <td>{r.customer_name}</td>
                    <td>{r.product_name} ({r.batch_code})</td>
                    <td className="num">{r.quantity}</td>
                    <td className="num">{formatInr(r.refund_paise)}</td>
                    <td><StatusBadge status={r.disposition} /></td>
                    <td style={{ display: 'flex', gap: 5 }}>
                      {r.status === 'pending' && (
                        <>
                          <button type="button" className="btn btn-sm btn-outline-green" onClick={() => actCustomerReturn(r.id, 'restock')}>Verify & Restock</button>
                          <button type="button" className="btn btn-sm btn-danger" onClick={() => actCustomerReturn(r.id, 'discard')}>Discard</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }} className="two-col-split">
        <div className="card">
          <div className="card-header"><h2 className="card-title"><PackageX size={17} color="var(--primary)" /> Pending Supplier Returns</h2></div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Return No.</th><th>Supplier</th><th className="num">Amount</th><th>Status</th></tr></thead>
              <tbody>
                {(supRetData?.returns ?? []).slice(0, 4).map((r: any) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>{r.return_number}</td>
                    <td>{r.supplier_name}</td>
                    <td className="num">{formatInr(r.estimated_value_paise)}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title"><BarChart2 size={17} color="var(--primary)" /> Expiry Timeline</h2></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {(expData?.timeline ?? []).map((row: any) => (
              <div key={row.label} style={{ display: 'grid', gridTemplateColumns: '95px 78px 1fr 42px', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <strong>{row.label}</strong>
                <span style={{ color: 'var(--muted)' }}>{row.batches} batches</span>
                <div style={{ height: 10, borderRadius: 99, background: 'var(--surface-muted)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(4, row.pct)}%`, height: '100%', background: row.color, borderRadius: 99 }} />
                </div>
                <span className="tabular" style={{ textAlign: 'right', fontWeight: 600 }}>{row.pct}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {returnBatch && (
        <CreateSupplierReturnModal
          batch={returnBatch}
          onClose={() => setReturnBatch(null)}
          onCreated={() => {
            setReturnBatch(null);
            queryClient.invalidateQueries({ queryKey: ['returns-supplier'] });
            queryClient.invalidateQueries({ queryKey: ['expiry'] });
            toast.push('Supplier return created.', 'success');
          }}
        />
      )}
    </>
  );
}

function CreateSupplierReturnModal({ batch, onClose, onCreated }: { batch: any; onClose: () => void; onCreated: () => void }) {
  const { data: supData } = useQuery({ queryKey: ['suppliers'], queryFn: () => api('/suppliers') });
  const [supplierId, setSupplierId] = useState(batch.supplier_id || '');
  const [qty, setQty] = useState(String(Math.min(10, batch.stockQty)));
  const [reason, setReason] = useState(batch.daysLeft <= 0 ? 'expired' : 'overstock');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/returns/supplier', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: supplierId || supData?.suppliers?.[0]?.id,
          batchId: batch.id,
          quantity: Number(qty),
          reason,
        }),
      });
      onCreated();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title={`Create Supplier Return — ${batch.product_name}`} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="sret-form" className="btn btn-primary">Create Return</button></>}>
      <form id="sret-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div style={{ fontSize: 12.5, color: 'var(--secondary)' }}>Batch: <strong>{batch.batch_code}</strong> · Held Qty: <strong>{batch.stockQty}</strong></div>
        <div className="form-grid">
          <div className="field">
            <label>Supplier</label>
            <select className="select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {(supData?.suppliers ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field"><label>Return Quantity *</label><input type="number" className="input" min={1} max={batch.stockQty} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div className="field">
            <label>Reason</label>
            <select className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="expired">Expired</option><option value="damaged">Damaged</option><option value="overstock">Overstock</option><option value="recall">Recall</option>
            </select>
          </div>
        </div>
      </form>
    </Modal>
  );
}
