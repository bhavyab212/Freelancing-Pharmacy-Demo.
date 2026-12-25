import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, UserPlus, Repeat, Coins, Download, Search, Eye, FileText, Edit3 } from 'lucide-react';
import { formatInr } from '@sharma/shared';
import { api, formatDateIst } from '../lib/api';
import { useToast } from '../components/Toast';
import { KpiCard, Modal, ErrorBanner } from '../components/ui';
import { InvoiceModal } from '../components/InvoiceModal';

export function CustomersPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'repeat' | 'credit_due'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['customers', search, filter],
    queryFn: () => api(`/customers?search=${encodeURIComponent(search)}&filter=${filter}`),
  });

  const customers = data?.customers ?? [];
  const activeId = selectedId || customers[0]?.id || null;

  const { data: detail } = useQuery({
    queryKey: ['customer-detail', activeId],
    queryFn: () => api(`/customers/${activeId}`),
    enabled: Boolean(activeId),
  });

  const kpis = data?.kpis ?? { registeredCustomers: 0, newThisMonth: 0, repeatCustomers: 0, outstandingCreditPaise: 0 };
  const c = detail?.customer;

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><Users size={28} /></div>
          <div>
            <h1 className="page-title">Customers</h1>
            <p className="page-subtitle">Manage customer records, purchase history and outstanding balances.</p>
          </div>
        </div>
        <div className="page-header-actions">
          <a className="btn" href="/api/v1/customers/export">
            <Download size={16} /> Export Customers
          </a>
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <UserPlus size={16} /> Add Customer
          </button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="green" icon={<Users size={21} />} label="Registered Customers" value={kpis.registeredCustomers} />
        <KpiCard tint="green" icon={<UserPlus size={21} />} label="New This Month" value={kpis.newThisMonth} />
        <KpiCard tint="blue" icon={<Repeat size={21} />} label="Repeat Customers" value={kpis.repeatCustomers} />
        <KpiCard tint="amber" icon={<Coins size={21} />} label="Outstanding Credit" value={formatInr(kpis.outstandingCreditPaise, false)} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.75fr) minmax(300px, 0.9fr)', gap: 14 }} className="two-col-split">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="card-title"><FileText size={17} color="var(--primary)" /> Customer Directory</h2>
          <div className="toolbar">
            <div className="search-input-wrap">
              <Search size={16} />
              <input className="input" placeholder="Search customer by name or code..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="tabs">
            <button type="button" className={`tab-btn ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All Customers</button>
            <button type="button" className={`tab-btn ${filter === 'repeat' ? 'active' : ''}`} onClick={() => setFilter('repeat')}>Repeat Customers</button>
            <button type="button" className={`tab-btn ${filter === 'credit_due' ? 'active' : ''}`} onClick={() => setFilter('credit_due')}>Credit Due</button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Customer</th><th>Contact</th><th>Last Purchase</th><th className="num">Total Purchases</th><th className="num">Balance Due</th><th>Action</th></tr></thead>
              <tbody>
                {customers.slice(0, 14).map((row: any) => (
                  <tr key={row.id} className={row.id === activeId ? 'selected' : ''} style={{ cursor: 'pointer' }} onClick={() => setSelectedId(row.id)}>
                    <td style={{ fontWeight: 700 }}>{row.name}</td>
                    <td className="tabular">{row.phone}</td>
                    <td className="tabular">{row.last_purchase_at ? formatDateIst(row.last_purchase_at) : '—'}</td>
                    <td className="num">{formatInr(row.total_spent_paise, false)}</td>
                    <td className="num" style={{ fontWeight: 700, color: row.balance_due_paise > 0 ? 'var(--amber)' : 'var(--primary)' }}>
                      {formatInr(row.balance_due_paise, false)}
                    </td>
                    <td><button type="button" className="btn btn-sm" onClick={(e) => { e.stopPropagation(); setSelectedId(row.id); }}><Eye size={13} /> View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title"><Users size={17} color="var(--primary)" /> Customer Details</h2>
          {!c ? <div style={{ color: 'var(--muted)' }}>Select a customer to view details.</div> : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 52, height: 52, borderRadius: 12, background: 'var(--primary-pale)', color: 'var(--primary)', fontWeight: 800, fontSize: 18, display: 'grid', placeItems: 'center' }}>
                  {c.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: 17, fontWeight: 800 }}>{c.name}</div>
                  <div className="tabular" style={{ fontSize: 12.5, color: 'var(--muted)' }}>{c.phone} · {c.customer_code}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Joined: {formatDateIst(c.created_at)}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center', padding: '10px 0', borderTop: '1px solid var(--border-light)', borderBottom: '1px solid var(--border-light)' }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Total Spent</div>
                  <strong className="tabular" style={{ fontSize: 15 }}>{formatInr(c.totalSpentPaise, false)}</strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Visits</div>
                  <strong className="tabular" style={{ fontSize: 15 }}>{c.visits}</strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Outstanding</div>
                  <strong className="tabular" style={{ fontSize: 15, color: c.outstandingPaise > 0 ? 'var(--amber)' : 'var(--primary)' }}>{formatInr(c.outstandingPaise, false)}</strong>
                </div>
              </div>

              <div>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Recent Invoice History</div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Invoice</th><th>Date</th><th className="num">Amount</th></tr></thead>
                    <tbody>
                      {(detail?.invoices ?? []).slice(0, 5).map((inv: any) => (
                        <tr key={inv.id} style={{ cursor: 'pointer' }} onClick={() => setOpenInvoiceId(inv.id)}>
                          <td style={{ fontWeight: 700, color: 'var(--primary)' }}>{inv.invoice_number}</td>
                          <td className="tabular">{formatDateIst(inv.issued_at)}</td>
                          <td className="num">{formatInr(inv.net_total_paise, false)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                {c.outstandingPaise > 0 && (
                  <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => setSettleOpen(true)}>
                    Settle Credit
                  </button>
                )}
                <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setAddOpen(true)}>
                  <Edit3 size={14} /> New Customer
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {addOpen && (
        <AddCustomerModal
          onClose={() => setAddOpen(false)}
          onSaved={() => {
            setAddOpen(false);
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            toast.push('Customer profile created.', 'success');
          }}
        />
      )}
      {settleOpen && c && (
        <SettleCreditModal
          customer={c}
          onClose={() => setSettleOpen(false)}
          onSettled={() => {
            setSettleOpen(false);
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            queryClient.invalidateQueries({ queryKey: ['customer-detail', c.id] });
            toast.push('Credit settlement recorded.', 'success');
          }}
        />
      )}
      {openInvoiceId && <InvoiceModal invoiceId={openInvoiceId} onClose={() => setOpenInvoiceId(null)} />}
    </>
  );
}

function AddCustomerModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [limitRs, setLimitRs] = useState('5000');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/customers', {
        method: 'POST',
        body: JSON.stringify({ name, phone, address, creditLimitPaise: Math.round(Number(limitRs) * 100) }),
      });
      onSaved();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title="Add New Customer" onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="cust-form" className="btn btn-primary">Save Customer</button></>}>
      <form id="cust-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div className="form-grid">
          <div className="field"><label>Full Name *</label><input className="input" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label>Phone (Optional)</label><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div className="field"><label>Address</label><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="field"><label>Credit Limit (₹)</label><input type="number" className="input" value={limitRs} onChange={(e) => setLimitRs(e.target.value)} /></div>
        </div>
      </form>
    </Modal>
  );
}

function SettleCreditModal({ customer, onClose, onSettled }: { customer: any; onClose: () => void; onSettled: () => void }) {
  const [amountRs, setAmountRs] = useState((customer.outstandingPaise / 100).toFixed(2));
  const [mode, setMode] = useState<'cash' | 'upi' | 'card'>('cash');
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api(`/customers/${customer.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amountPaise: Math.round(Number(amountRs) * 100), paymentMode: mode }),
      });
      onSettled();
    } catch (err: any) { setError(err.message); }
  };

  return (
    <Modal title={`Settle Credit — ${customer.name}`} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" form="settle-form" className="btn btn-primary">Record Settlement</button></>}>
      <form id="settle-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {error && <ErrorBanner message={error} />}
        <div style={{ fontSize: 13 }}>Total Outstanding: <strong>{formatInr(customer.outstandingPaise)}</strong></div>
        <div className="form-grid">
          <div className="field"><label>Amount Received (₹) *</label><input type="number" step="0.01" className="input" value={amountRs} onChange={(e) => setAmountRs(e.target.value)} /></div>
          <div className="field">
            <label>Payment Mode</label>
            <select className="select" value={mode} onChange={(e) => setMode(e.target.value as any)}>
              <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
            </select>
          </div>
        </div>
      </form>
    </Modal>
  );
}
