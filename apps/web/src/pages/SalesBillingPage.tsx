import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingCart, History, Plus, Search, Trash2, Printer, Save, IndianRupee,
  FileText, Package, AlertCircle, CheckCircle2, CreditCard, Smartphone, Wallet,
} from 'lucide-react';
import { calculateInvoiceLine, calculateInvoiceTotals, formatInr } from '@sharma/shared';
import { api, formatTimeIst } from '../lib/api';
import { useToast } from '../components/Toast';
import { KpiCard, StatusBadge, ErrorBanner, Modal } from '../components/ui';
import { InvoiceModal } from '../components/InvoiceModal';

interface CartLine {
  productId: string;
  name: string;
  batchId: string;
  batchCode: string;
  availableQty: number;
  expiryDate: string;
  saleUnit: string;
  qty: number;
  unitPricePaise: number;
  discountPaise: number;
  gstRateBps: number;
  rxRequired: boolean;
}

export function SalesBillingPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [scanQuery, setScanQuery] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [prescriptionRef, setPrescriptionRef] = useState('');
  const [rxChecked, setRxChecked] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'card' | 'credit'>('cash');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const { data: summary } = useQuery({ queryKey: ['sales-summary'], queryFn: () => api('/sales/summary') });
  const { data: invoicesData } = useQuery({ queryKey: ['invoices-recent'], queryFn: () => api('/invoices?limit=10') });
  const { data: customersData } = useQuery({ queryKey: ['customers-pos'], queryFn: () => api('/customers') });
  const { data: searchBatches } = useQuery({
    queryKey: ['pos-batches', scanQuery],
    queryFn: () => api(`/batches?eligibleOnly=true&search=${encodeURIComponent(scanQuery)}`),
    enabled: scanQuery.trim().length >= 1,
  });

  const taxMode: 'exclusive' | 'inclusive' = summary?.defaultTaxMode === 'inclusive' ? 'inclusive' : 'exclusive';

  const lineResults = useMemo(() => {
    return cart.map((l) =>
      calculateInvoiceLine({
        quantity: Math.max(1, l.qty),
        unitPricePaise: l.unitPricePaise,
        discountPaise: Math.min(l.discountPaise, l.qty * l.unitPricePaise),
        gstRateBps: l.gstRateBps,
        taxMode,
      })
    );
  }, [cart, taxMode]);

  const totals = useMemo(() => calculateInvoiceTotals(lineResults, 0, Boolean(summary?.roundToRupee ?? true)), [lineResults, summary]);

  const addBatchToCart = (b: any) => {
    setError('');
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.batchId === b.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(b.available_qty, next[idx].qty + 1) };
        return next;
      }
      return [
        ...prev,
        {
          productId: b.product_id,
          name: b.product_name,
          batchId: b.id,
          batchCode: b.batch_code,
          availableQty: b.available_qty,
          expiryDate: b.expiry_date,
          saleUnit: b.sale_unit || 'unit',
          qty: 1,
          unitPricePaise: b.mrp_paise,
          discountPaise: 0,
          gstRateBps: b.gst_rate_bps,
          rxRequired: Boolean(b.rx_required),
        },
      ];
    });
    setScanQuery('');
  };

  const updateQty = (batchId: string, nextQty: number) => {
    setCart((prev) =>
      prev.map((l) => (l.batchId === batchId ? { ...l, qty: Math.max(1, Math.min(l.availableQty, nextQty)) } : l))
    );
  };

  const removeLine = (batchId: string) => {
    setCart((prev) => prev.filter((l) => l.batchId !== batchId));
  };

  const completeSale = async () => {
    if (cart.length === 0) {
      setError('Add at least one medicine batch to create an invoice.');
      return;
    }
    if (paymentMode === 'credit' && !customerId) {
      setError('Please select a registered customer to record a credit sale.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await api('/sales/finalize', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: `pos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          customerId: customerId || null,
          prescriptionRef,
          taxMode,
          paymentMode,
          rxApprovedByPharmacist: rxChecked,
          lines: cart.map((l) => ({
            productId: l.productId,
            batchId: l.batchId,
            quantity: l.qty,
            unitPricePaise: l.unitPricePaise,
            discountPaise: l.discountPaise,
          })),
        }),
      });
      toast.push(`Invoice ${res.invoiceNumber} finalized (${formatInr(res.netTotalPaise)}).`, 'success');
      setCart([]);
      setPrescriptionRef('');
      setRxChecked(false);
      setOpenInvoiceId(res.invoiceId);
      queryClient.invalidateQueries({ queryKey: ['sales-summary'] });
      queryClient.invalidateQueries({ queryKey: ['invoices-recent'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const saveDraft = async () => {
    if (cart.length === 0) return;
    try {
      await api('/sales/drafts', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customerId || null,
          prescriptionRef,
          taxMode,
          paymentMode,
          lines: cart.map((l) => ({ productId: l.productId, batchId: l.batchId, quantity: l.qty, unitPricePaise: l.unitPricePaise, discountPaise: l.discountPaise })),
        }),
      });
      toast.push('Draft saved to database.', 'info');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const selectedCustomerName = customerId
    ? customersData?.customers?.find((c: any) => c.id === customerId)?.name ?? 'Customer'
    : 'Walk-in';

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><ShoppingCart size={28} /></div>
          <div>
            <h1 className="page-title">Sales & Billing</h1>
            <p className="page-subtitle">Create FEFO-verified invoices and manage daily sales.</p>
          </div>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn" onClick={() => setHistoryOpen(true)}>
            <History size={16} /> Invoice History
          </button>
          <button type="button" className="btn btn-primary" onClick={() => { setCart([]); setCustomerId(''); setPrescriptionRef(''); setError(''); }}>
            <Plus size={16} /> New Sale
          </button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="green" icon={<IndianRupee size={21} />} label="Today's Sales" value={formatInr(summary?.todaySalesPaise ?? 0, false)} />
        <KpiCard tint="blue" icon={<FileText size={21} />} label="Bills Generated" value={summary?.billsGenerated ?? 0} />
        <KpiCard tint="green" icon={<Package size={21} />} label="Items Sold" value={summary?.itemsSold ?? 0} />
        <KpiCard tint="amber" icon={<AlertCircle size={21} />} label="Pending Payments" value={formatInr(summary?.pendingPaymentsPaise ?? 0, false)} />
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Main Split: New Invoice + Payment Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(300px, 0.9fr)', gap: 14 }} className="two-col-split">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="card-title"><FileText size={17} color="var(--primary)" /> New Invoice</h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 10 }} className="two-col-split">
            <div style={{ position: 'relative' }}>
              <div className="search-input-wrap">
                <Search size={16} />
                <input
                  className="input"
                  placeholder="Search or scan barcode (medicine, SKU, batch)..."
                  value={scanQuery}
                  onChange={(e) => setScanQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchBatches?.batches?.[0]) {
                      e.preventDefault();
                      addBatchToCart(searchBatches.batches[0]);
                    }
                  }}
                />
              </div>
              {scanQuery.trim() && (searchBatches?.batches ?? []).length > 0 && (
                <div className="card" style={{ position: 'absolute', left: 0, right: 0, top: 42, zIndex: 40, padding: 6, boxShadow: 'var(--shadow-modal)', maxHeight: 240, overflowY: 'auto' }}>
                  {searchBatches.batches.slice(0, 8).map((b: any) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => addBatchToCart(b)}
                      style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%',
                        padding: '8px 10px', border: 'none', borderRadius: 7, background: 'transparent', cursor: 'pointer', textAlign: 'left',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{b.product_name} {b.rx_required ? <span className="badge amber" style={{ fontSize: 10 }}>Rx</span> : null}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Batch {b.batch_code} · Exp {b.expiry_date} · Avail {b.available_qty}</div>
                      </div>
                      <strong className="tabular">{formatInr(b.mrp_paise)}</strong>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" style={{ flex: 1 }} placeholder="Prescription Ref. (Optional)" value={prescriptionRef} onChange={(e) => setPrescriptionRef(e.target.value)} />
              <button
                type="button"
                className={`btn btn-sm ${rxChecked ? 'btn-primary' : 'btn-outline-green'}`}
                style={{ height: 36 }}
                onClick={() => setRxChecked((v) => !v)}
              >
                <CheckCircle2 size={14} /> Rx check
              </button>
            </div>
          </div>

          <div style={{ maxWidth: 360 }}>
            <select className="select" style={{ width: '100%' }} aria-label="Select customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in Customer</option>
              {(customersData?.customers ?? []).map((c: any) => (
                <option key={c.id} value={c.id}>{c.name} ({c.customer_code})</option>
              ))}
            </select>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Batch No.</th>
                  <th>Qty</th>
                  <th className="num">Rate (₹)</th>
                  <th className="num">Tax</th>
                  <th className="num">Amount (₹)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)', padding: '26px 12px' }}>
                      Search or scan an eligible non-expired medicine batch above to add invoice lines.
                    </td>
                  </tr>
                ) : (
                  cart.map((l, idx) => (
                    <tr key={l.batchId}>
                      <td style={{ fontWeight: 700 }}>{l.name}</td>
                      <td className="tabular">{l.batchCode}</td>
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <button type="button" className="btn btn-sm" onClick={() => updateQty(l.batchId, l.qty - 1)}>−</button>
                          <span className="tabular" style={{ minWidth: 22, textAlign: 'center', fontWeight: 700 }}>{l.qty}</span>
                          <button type="button" className="btn btn-sm" onClick={() => updateQty(l.batchId, l.qty + 1)}>+</button>
                        </div>
                      </td>
                      <td className="num">{formatInr(l.unitPricePaise)}</td>
                      <td className="num">GST {(l.gstRateBps / 100).toFixed(0)}%</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatInr(lineResults[idx]?.totalPaise ?? 0)}</td>
                      <td>
                        <button type="button" className="icon-btn" style={{ width: 28, height: 28, color: 'var(--red)', border: 'none' }} onClick={() => removeLine(l.batchId)} aria-label="Remove item">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginLeft: 'auto', width: 260, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>Subtotal ({taxMode})</span>
              <span className="tabular">{formatInr(totals.taxablePaise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>GST (CGST+SGST)</span>
              <span className="tabular">{formatInr(totals.taxPaise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 10px', borderRadius: 8, background: 'var(--primary-pale)', fontWeight: 800, fontSize: 15 }}>
              <span>Total</span>
              <span className="tabular">{formatInr(totals.netTotalPaise)}</span>
            </div>
          </div>
        </div>

        {/* Right: Payment Summary */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="card-title"><CreditCard size={17} color="var(--primary)" /> Payment Summary</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>Invoice No.</span>
              <strong className="tabular">{summary?.nextInvoiceNumber ?? 'INV-NEW'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>Customer</span>
              <strong>{selectedCustomerName}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>Taxable + GST</span>
              <span className="tabular">{formatInr(totals.taxablePaise + totals.taxPaise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>Round Off</span>
              <span className="tabular">{formatInr(totals.roundOffPaise)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 14px', borderRadius: 10, background: 'var(--primary-pale)' }}>
            <span style={{ fontWeight: 700, fontSize: 14.5 }}>Total Payable</span>
            <strong className="tabular" style={{ fontSize: 23, color: 'var(--ink)' }}>{formatInr(totals.netTotalPaise, false)}</strong>
          </div>

          <div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--secondary)', marginBottom: 7 }}>Payment Method</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {[
                { id: 'cash', label: 'Cash', icon: Wallet },
                { id: 'upi', label: 'UPI', icon: Smartphone },
                { id: 'card', label: 'Card', icon: CreditCard },
                { id: 'credit', label: 'Credit', icon: FileText },
              ].map((m) => {
                const Icon = m.icon;
                const active = paymentMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`btn ${active ? 'btn-outline-green' : ''}`}
                    style={{ background: active ? 'var(--primary-pale)' : '#fff', fontWeight: active ? 700 : 500 }}
                    onClick={() => setPaymentMode(m.id as any)}
                  >
                    <Icon size={15} /> {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="button" className="btn btn-primary btn-block" style={{ height: 42, marginTop: 4 }} disabled={submitting || cart.length === 0} onClick={completeSale}>
            <Printer size={16} /> {submitting ? 'Finalizing...' : 'Complete Sale & Print'}
          </button>
          <button type="button" className="btn btn-block" disabled={cart.length === 0} onClick={saveDraft}>
            <Save size={15} /> Save Draft
          </button>
        </div>
      </div>

      {/* Bottom: Recent Invoices */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><FileText size={17} color="var(--primary)" /> Recent Invoices</h2>
          <button type="button" className="btn btn-sm" onClick={() => setHistoryOpen(true)}>View All Invoices</button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Customer</th>
                <th>Time</th>
                <th className="num">Items</th>
                <th className="num">Amount (₹)</th>
                <th>Payment Mode</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(invoicesData?.invoices ?? []).slice(0, 6).map((inv: any) => (
                <tr key={inv.id} style={{ cursor: 'pointer' }} onClick={() => setOpenInvoiceId(inv.id)}>
                  <td style={{ fontWeight: 700, color: 'var(--primary)' }}>{inv.invoice_number}</td>
                  <td>{inv.customer_name_snapshot}</td>
                  <td className="tabular">{formatTimeIst(inv.issued_at)}</td>
                  <td className="num">{inv.item_count}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatInr(inv.net_total_paise)}</td>
                  <td style={{ textTransform: 'uppercase', fontSize: 12, fontWeight: 600 }}>{inv.payment_mode}</td>
                  <td><StatusBadge status={inv.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {openInvoiceId && <InvoiceModal invoiceId={openInvoiceId} onClose={() => setOpenInvoiceId(null)} />}
      {historyOpen && <InvoiceHistoryModal onClose={() => setHistoryOpen(false)} onOpenInvoice={(id) => { setHistoryOpen(false); setOpenInvoiceId(id); }} />}
    </>
  );
}

function InvoiceHistoryModal({ onClose, onOpenInvoice }: { onClose: () => void; onOpenInvoice: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const { data } = useQuery({
    queryKey: ['invoices-history', search],
    queryFn: () => api(`/invoices?limit=50&search=${encodeURIComponent(search)}`),
  });
  return (
    <Modal title="Invoice History" onClose={onClose} wide>
      <div className="search-input-wrap">
        <Search size={16} />
        <input className="input" placeholder="Search invoice number or customer..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="table-wrap" style={{ maxHeight: 380 }}>
        <table className="data-table">
          <thead><tr><th>Invoice</th><th>Customer</th><th>Mode</th><th className="num">Total</th><th className="num">Due</th><th>Status</th></tr></thead>
          <tbody>
            {(data?.invoices ?? []).map((inv: any) => (
              <tr key={inv.id} style={{ cursor: 'pointer' }} onClick={() => onOpenInvoice(inv.id)}>
                <td style={{ fontWeight: 700, color: 'var(--primary)' }}>{inv.invoice_number}</td>
                <td>{inv.customer_name_snapshot}</td>
                <td style={{ textTransform: 'uppercase' }}>{inv.payment_mode}</td>
                <td className="num">{formatInr(inv.net_total_paise)}</td>
                <td className="num">{formatInr(inv.due_paise)}</td>
                <td><StatusBadge status={inv.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
