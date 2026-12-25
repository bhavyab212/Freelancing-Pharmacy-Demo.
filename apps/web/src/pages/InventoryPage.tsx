import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Boxes, Pill, PackageCheck, AlertTriangle, CalendarClock, Upload, Download, Plus,
  Search, Edit3, ArrowUpDown, History, FileSpreadsheet,
} from 'lucide-react';
import { formatInr, formatExpiryShort } from '@sharma/shared';
import { api, formatDateIst } from '../lib/api';
import { useToast } from '../components/Toast';
import { KpiCard, Modal, StatusBadge, ErrorBanner, EmptyState } from '../components/ui';
import { RangeControl } from '../components/RangeControl';

function addMonthsIso(months: number): string {
  const dt = new Date();
  dt.setMonth(dt.getMonth() + months);
  return dt.toISOString().slice(0, 10);
}

export function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [search, setSearch] = useState(params.get('search') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [status, setStatus] = useState(params.get('status') ?? 'all');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('name');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(params.get('action') === 'add');
  const [importOpen, setImportOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 200);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['products', debouncedSearch, status, category, sort, dir, page],
    queryFn: () =>
      api(`/products?search=${encodeURIComponent(debouncedSearch)}&status=${status}&category=${encodeURIComponent(category)}&sort=${sort}&dir=${dir}&page=${page}&pageSize=10`),
  });

  const toggleSort = (col: string) => {
    if (sort === col) setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSort(col); setDir('asc'); }
  };

  const quickAdjust = async (item: any, delta: number) => {
    if (!item.primary_batch_id) {
      toast.push('No active batch found. Open Manage to add a batch.', 'error');
      return;
    }
    setBusyRow(item.id);
    try {
      await api('/inventory/adjustments', {
        method: 'POST',
        body: JSON.stringify({
          batchId: item.primary_batch_id,
          deltaQty: delta,
          reason: delta > 0 ? 'Quick inline restock adjustment' : 'Quick inline stock count correction',
          movementType: 'adjustment',
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.push(`${item.name}: ${delta > 0 ? `+${delta}` : delta} ${item.sale_unit}`, 'success');
    } catch (err: any) {
      toast.push(err.message, 'error');
    } finally {
      setBusyRow(null);
    }
  };

  const counts = data?.counts ?? { all: 0, inStock: 0, lowStock: 0, outOfStock: 0, expiringSoon: 0 };

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><Boxes size={28} /></div>
          <div>
            <h1 className="page-title">Stock Management</h1>
            <p className="page-subtitle">Quick steppers, sliders, and Excel / Marg / Busy import &amp; export.</p>
          </div>
        </div>
        <div className="page-header-actions">
          <a className="btn" href="/api/v1/reports/stock_valuation/export?format=xlsx" title="Export current stock valuation as Excel">
            <Download size={16} /> Export Excel
          </a>
          <button type="button" className="btn" onClick={() => setImportOpen(true)}>
            <Upload size={16} /> Import (Excel / Marg / Busy)
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={16} /> Add Stock
          </button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="green" icon={<Pill size={21} />} label="Total Medicines (SKUs)" value={counts.all} />
        <KpiCard tint="blue" icon={<PackageCheck size={21} />} label="In Stock" value={counts.inStock} />
        <KpiCard tint="amber" icon={<AlertTriangle size={21} />} label="Low Stock" value={counts.lowStock} />
        <KpiCard tint="purple" icon={<CalendarClock size={21} />} label="Expiring Soon (90d)" value={counts.expiringSoon} />
      </div>

      {error && <ErrorBanner message={(error as Error).message} />}

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div className="tabs">
            {[
              { id: 'all', label: `All Medicines (${counts.all})` },
              { id: 'low_stock', label: `Low Stock (${counts.lowStock})` },
              { id: 'expiring_soon', label: `Expiring Soon (${counts.expiringSoon})` },
              { id: 'out_of_stock', label: `Out of Stock (${counts.outOfStock})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tab-btn ${status === t.id ? 'active' : ''}`}
                onClick={() => { setStatus(t.id); setPage(1); setParams(t.id === 'all' ? {} : { status: t.id }); }}
              >
                {t.label}
              </button>
            ))}
          </div>
          {counts.lowStock > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--red)', fontSize: 12.5, fontWeight: 600 }}>
              <AlertTriangle size={15} /> {counts.lowStock} medicines are below reorder level
            </div>
          )}
        </div>

        <div className="toolbar">
          <div className="search-input-wrap">
            <Search size={16} />
            <input
              className="input"
              placeholder="Search medicine (e.g., Paracetamol, Dolo), SKU, barcode or batch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select" aria-label="Category filter" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="all">All Categories</option>
            {(data?.categories ?? []).map((c: string) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="select" aria-label="Status filter" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="all">All Status</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="expiring_soon">Expiring Soon</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
          <a className="btn btn-sm" style={{ height: 36 }} href="/api/v1/reports/stock_valuation/export?format=csv">CSV</a>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th className="sortable" onClick={() => toggleSort('name')}>Medicine <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} /></th>
                <th>Batch No.</th>
                <th>Category</th>
                <th className="sortable" onClick={() => toggleSort('expiry')}>Expiry Date <ArrowUpDown size={12} style={{ verticalAlign: 'middle' }} /></th>
                <th className="num sortable" onClick={() => toggleSort('available')}>Quick Qty</th>
                <th className="num">Reorder</th>
                <th className="num sortable" onClick={() => toggleSort('mrp')}>MRP (₹)</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--muted)', padding: 24 }}>Loading inventory...</td></tr>}
              {!isLoading && (data?.items ?? []).length === 0 && (
                <tr><td colSpan={9}><EmptyState title="No medicines match your filters" subtitle="Try clearing search or changing category/status filters." /></td></tr>
              )}
              {(data?.items ?? []).map((item: any) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{item.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{item.sku}{item.rx_required ? ' · Rx' : ''}</div>
                  </td>
                  <td className="tabular">{item.primary_batch_code || '—'}</td>
                  <td>{item.category}</td>
                  <td className="tabular">{item.earliest_expiry ? formatExpiryShort(item.earliest_expiry) : '—'}</td>
                  <td className="num">
                    <div className="qty-inline-stepper">
                      <button
                        type="button"
                        className="stepper-mini"
                        style={{ width: 24, height: 24, fontSize: 13 }}
                        disabled={busyRow === item.id || item.sellable_qty <= 0 || !item.primary_batch_id}
                        onClick={() => quickAdjust(item, -1)}
                        title="Decrease stock by 1"
                      >
                        −
                      </button>
                      <span style={{ minWidth: 52, textAlign: 'center', fontWeight: 700, fontSize: 12.5, color: item.sellable_qty <= item.reorder_level ? 'var(--red)' : 'var(--ink)' }}>
                        {item.sellable_qty}
                      </span>
                      <button
                        type="button"
                        className="stepper-mini"
                        style={{ width: 24, height: 24, fontSize: 13 }}
                        disabled={busyRow === item.id || !item.primary_batch_id}
                        onClick={() => quickAdjust(item, 1)}
                        title="Increase stock by 1"
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className="num">{item.reorder_level}</td>
                  <td className="num">{formatInr(item.mrp_paise)}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td>
                    <button type="button" className="btn btn-sm" onClick={() => setDetailId(item.id)} title="Slide & adjust batches or view ledger">
                      <Edit3 size={13} /> Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data && (
          <div className="pagination">
            <span>Showing {data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1} – {Math.min(data.page * data.pageSize, data.total)} of {data.total} medicines</span>
            <div className="page-btns">
              <button type="button" className="page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
              <span className="page-btn active" style={{ display: 'grid', placeItems: 'center' }}>{data.page} / {data.totalPages}</span>
              <button type="button" className="page-btn" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>

      {addOpen && (
        <AddStockModal
          onClose={() => setAddOpen(false)}
          onSaved={() => {
            setAddOpen(false);
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            toast.push('Stock added to inventory ledger.', 'success');
          }}
        />
      )}
      {importOpen && (
        <SmartImportModal
          onClose={() => setImportOpen(false)}
          onImported={(count) => {
            setImportOpen(false);
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            toast.push(`Imported ${count} medicine batch row(s) successfully.`, 'success');
          }}
        />
      )}
      {detailId && (
        <ProductDetailModal
          productId={detailId}
          onClose={() => setDetailId(null)}
          onUpdated={() => {
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          }}
        />
      )}
    </>
  );
}

function AddStockModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState(`MED-${Math.floor(200 + Math.random() * 799)}`);
  const [category, setCategory] = useState('Tablets');
  const [saleUnit, setSaleUnit] = useState('strip');
  const [gstBps, setGstBps] = useState(1200);
  const [batchCode, setBatchCode] = useState(`BTH${new Date().getFullYear().toString().slice(-2)}A01`);
  const [expiryDate, setExpiryDate] = useState(addMonthsIso(18));
  const [qty, setQty] = useState(50);
  const [costRs, setCostRs] = useState('32.00');
  const [mrpRs, setMrpRs] = useState('48.00');
  const [reorder, setReorder] = useState(30);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const prod = await api<{ id: string }>('/products', {
        method: 'POST',
        body: JSON.stringify({
          name, sku, category, saleUnit, reorderLevel: reorder, gstRateBps: gstBps,
        }),
      });
      await api('/inventory/intake', {
        method: 'POST',
        body: JSON.stringify({
          productId: prod.id,
          batchCode,
          expiryDate,
          quantity: qty,
          costPaise: Math.round(Number(costRs) * 100),
          mrpPaise: Math.round(Number(mrpRs) * 100),
          reason: 'Manual stock intake via Stock Management',
        }),
      });
      onSaved();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Add New Medicine & Opening Batch"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" form="add-stock-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Medicine & Stock'}
          </button>
        </>
      }
    >
      <form id="add-stock-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <ErrorBanner message={error} />}
        <div className="form-grid">
          <div className="field">
            <label>Medicine Name *</label>
            <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Paracetamol 650 mg" />
          </div>
          <div className="field">
            <label>SKU *</label>
            <input className="input" required value={sku} onChange={(e) => setSku(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label>Category (quick pick)</label>
          <div className="preset-chips">
            {['Tablets', 'Capsules', 'Syrups', 'Other'].map((c) => (
              <button key={c} type="button" className={`preset-chip ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>
        </div>

        <div className="form-grid">
          <div className="field">
            <label>Sale Unit</label>
            <div className="preset-chips">
              {['strip', 'bottle', 'sachet', 'tube', 'box'].map((u) => (
                <button key={u} type="button" className={`preset-chip ${saleUnit === u ? 'active' : ''}`} onClick={() => setSaleUnit(u)}>{u}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>GST Slab</label>
            <div className="preset-chips">
              {[0, 500, 1200, 1800].map((g) => (
                <button key={g} type="button" className={`preset-chip ${gstBps === g ? 'active' : ''}`} onClick={() => setGstBps(g)}>{g / 100}%</button>
              ))}
            </div>
          </div>
        </div>

        <div className="form-grid">
          <RangeControl label="Opening Quantity" value={qty} min={1} max={300} step={1} unit={saleUnit} presets={[10, 25, 50, 100, 200]} onChange={setQty} />
          <RangeControl label="Reorder Level" value={reorder} min={5} max={150} step={5} unit={saleUnit} presets={[15, 30, 50, 75, 100]} onChange={setReorder} />
        </div>

        <div className="form-grid">
          <div className="field">
            <label>Batch No. *</label>
            <input className="input" required value={batchCode} onChange={(e) => setBatchCode(e.target.value)} />
          </div>
          <div className="field">
            <label>Expiry Date *</label>
            <input type="date" className="input" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            <div className="preset-chips" style={{ marginTop: 4 }}>
              {[{ l: '+6 mo', m: 6 }, { l: '+1 yr', m: 12 }, { l: '+18 mo', m: 18 }, { l: '+2 yr', m: 24 }].map((p) => (
                <button key={p.l} type="button" className="preset-chip" style={{ height: 24, fontSize: 11 }} onClick={() => setExpiryDate(addMonthsIso(p.m))}>{p.l}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Cost Price (₹) *</label>
            <input type="number" step="0.01" className="input" min={0} required value={costRs} onChange={(e) => setCostRs(e.target.value)} />
          </div>
          <div className="field">
            <label>MRP (₹) *</label>
            <input type="number" step="0.01" className="input" min={0.01} required value={mrpRs} onChange={(e) => setMrpRs(e.target.value)} />
          </div>
        </div>
      </form>
    </Modal>
  );
}

function SmartImportModal({ onClose, onImported }: { onClose: () => void; onImported: (count: number) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<'auto' | 'standard' | 'marg' | 'busy'>('auto');
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [drag, setDrag] = useState(false);
  const [csvText, setCsvText] = useState(
    'Item Code,Item Name,Group,B.No,Exp,Cl. Qty,P.Rate,MRP\nMED-901,Demo Vitamin B12,Tablets,VB12-27A,08/27,40,35.00,52.00'
  );
  const [preview, setPreview] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const uploadFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api(`/inventory/import/upload?profile=${profile}`, { method: 'POST', body: fd });
      setPreview(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runPastePreview = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await api('/inventory/import/preview', { method: 'POST', body: JSON.stringify({ csvText, profile }) });
      setPreview(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    setError('');
    setBusy(true);
    try {
      const validRows = (preview?.rows ?? []).filter((r: any) => r.valid).map((r: any) => r.data);
      const res = await api('/inventory/import/commit', { method: 'POST', body: JSON.stringify({ rows: validRows }) });
      onImported(res.imported);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Smart Stock Import — Excel, CSV, Marg ERP & Busy"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {mode === 'paste' && (
            <button type="button" className="btn" disabled={busy} onClick={runPastePreview}>Preview &amp; Validate</button>
          )}
          {preview && preview.validCount > 0 && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={commit}>
              Commit {preview.validCount} Valid Row(s)
            </button>
          )}
        </>
      }
    >
      {error && <ErrorBanner message={error} />}

      <div className="field">
        <label>1. Choose Source Software / Format</label>
        <div className="preset-chips">
          {[
            { id: 'auto', label: 'Auto-Detect' },
            { id: 'standard', label: 'Excel / CSV' },
            { id: 'marg', label: 'Marg ERP' },
            { id: 'busy', label: 'Busy Accounting' },
          ].map((p) => (
            <button key={p.id} type="button" className={`preset-chip ${profile === p.id ? 'active' : ''}`} onClick={() => setProfile(p.id as any)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div className="tabs">
          <button type="button" className={`tab-btn ${mode === 'file' ? 'active' : ''}`} style={{ height: 32 }} onClick={() => setMode('file')}>Upload File</button>
          <button type="button" className={`tab-btn ${mode === 'paste' ? 'active' : ''}`} style={{ height: 32 }} onClick={() => setMode('paste')}>Paste Rows</button>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <a className="btn btn-sm" href={`/api/v1/inventory/import/template?format=xlsx&profile=${profile === 'auto' ? 'standard' : profile}`}>
            <FileSpreadsheet size={13} /> Sample .xlsx
          </a>
          <a className="btn btn-sm" href={`/api/v1/inventory/import/template?format=csv&profile=${profile === 'auto' ? 'standard' : profile}`}>
            Sample .csv
          </a>
        </div>
      </div>

      {mode === 'file' ? (
        <div
          className={`dropzone ${drag ? 'drag' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            uploadFile(e.dataTransfer.files?.[0] ?? null);
          }}
          onClick={() => fileRef.current?.click()}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            hidden
            onChange={(e) => uploadFile(e.target.files?.[0] ?? null)}
          />
          <Upload size={26} color="var(--primary)" style={{ marginBottom: 6 }} />
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            {busy ? 'Reading file...' : 'Drop Excel (.xlsx), Marg, Busy, or CSV file here'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
            Auto-maps headers like <code>Item Name</code>, <code>B.No</code>, <code>Exp (MM/YY)</code>, <code>Cl. Qty</code>, <code>Closing Stock</code>, <code>P.Rate</code>, <code>Pur. Rate</code>, <code>MRP</code>.
          </div>
        </div>
      ) : (
        <div className="field">
          <label>Paste CSV or Tab-separated rows (Excel / Marg / Busy headers supported)</label>
          <textarea className="textarea" rows={5} value={csvText} onChange={(e) => setCsvText(e.target.value)} style={{ fontFamily: 'monospace', fontSize: 12 }} />
        </div>
      )}

      {preview && (
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <span>
              Detected: <strong style={{ textTransform: 'uppercase', color: 'var(--blue)' }}>{preview.detectedProfile}</strong>
              {preview.filename ? ` · ${preview.filename}` : ''}
            </span>
            <span>
              <span style={{ color: 'var(--primary)' }}>{preview.validCount} valid</span> · <span style={{ color: 'var(--red)' }}>{preview.errorCount} errors</span>
            </span>
          </div>
          <div className="table-wrap" style={{ maxHeight: 240 }}>
            <table className="data-table">
              <thead><tr><th>Line</th><th>SKU</th><th>Medicine</th><th>Batch</th><th>Expiry</th><th className="num">Qty</th><th className="num">MRP</th><th>Result</th></tr></thead>
              <tbody>
                {preview.rows.map((r: any) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{r.data.sku}</td>
                    <td style={{ fontWeight: 600 }}>{r.data.name}</td>
                    <td className="tabular">{r.data.batch_code}</td>
                    <td className="tabular">{r.data.expiry_date}</td>
                    <td className="num">{r.data.quantity}</td>
                    <td className="num">₹{r.data.mrp_rs}</td>
                    <td>{r.valid ? <StatusBadge status="approved" label="Valid" /> : <span style={{ color: 'var(--red)', fontSize: 11.5 }}>{r.errors.join('; ')}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ProductDetailModal({ productId, onClose, onUpdated }: { productId: string; onClose: () => void; onUpdated: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [adjustBatch, setAdjustBatch] = useState<string>('');
  const [deltaQty, setDeltaQty] = useState(0);
  const [reason, setReason] = useState('Physical cycle count correction');
  const [error, setError] = useState('');

  const load = () => api(`/products/${productId}`).then((d) => { setData(d); if (!adjustBatch && d.batches[0]) setAdjustBatch(d.batches[0].id); });
  useEffect(() => { load(); }, [productId]);

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deltaQty === 0) {
      setError('Move the slider or tap a preset chip to pick a quantity change.');
      return;
    }
    setError('');
    try {
      await api('/inventory/adjustments', {
        method: 'POST',
        body: JSON.stringify({ batchId: adjustBatch, deltaQty, reason, movementType: 'adjustment' }),
      });
      toast.push('Stock adjustment recorded in ledger.', 'success');
      setDeltaQty(0);
      load();
      onUpdated();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const selectedBatch = data?.batches?.find((b: any) => b.id === adjustBatch);
  const minDelta = selectedBatch ? -Math.min(50, selectedBatch.available_qty) : -50;

  return (
    <Modal title={data?.product ? `${data.product.name} — Batches & Quick Adjust` : 'Medicine Details'} onClose={onClose} wide>
      {error && <ErrorBanner message={error} />}
      {!data ? <div style={{ color: 'var(--muted)' }}>Loading...</div> : (
        <>
          <div style={{ fontSize: 12.5, color: 'var(--secondary)' }}>
            <strong>SKU:</strong> {data.product.sku} · <strong>Generic:</strong> {data.product.generic_name || '—'} · <strong>GST:</strong> {(data.product.gst_rate_bps / 100).toFixed(0)}%
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Batch</th><th>Expiry</th><th className="num">Available</th><th className="num">Quarantined</th><th className="num">Cost</th><th className="num">MRP</th><th>Status</th></tr></thead>
              <tbody>
                {data.batches.map((b: any) => (
                  <tr key={b.id} className={b.id === adjustBatch ? 'selected' : ''} style={{ cursor: 'pointer' }} onClick={() => setAdjustBatch(b.id)}>
                    <td className="tabular" style={{ fontWeight: 600 }}>{b.batch_code}</td>
                    <td className="tabular">{formatExpiryShort(b.expiry_date)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{b.available_qty}</td>
                    <td className="num">{b.quarantined_qty}</td>
                    <td className="num">{formatInr(b.cost_paise)}</td>
                    <td className="num">{formatInr(b.mrp_paise)}</td>
                    <td><StatusBadge status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form onSubmit={submitAdjust} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <RangeControl
              label={`Adjust Quantity (${selectedBatch?.batch_code ?? 'Batch'})`}
              hint={selectedBatch ? `Current: ${selectedBatch.available_qty} → New: ${Math.max(0, selectedBatch.available_qty + deltaQty)}` : undefined}
              value={deltaQty}
              min={minDelta}
              max={100}
              step={1}
              presets={[-10, -5, -1, 5, 10, 25, 50].filter((p) => p >= minDelta)}
              formatValue={(v) => (v > 0 ? `+${v}` : String(v))}
              onChange={setDeltaQty}
            />

            <div className="field">
              <label>Quick Reason</label>
              <div className="preset-chips">
                {['Physical cycle count correction', 'New shelf restock', 'Damaged / broken strip', 'Billing correction'].map((r) => (
                  <button key={r} type="button" className={`preset-chip ${reason === r ? 'active' : ''}`} onClick={() => setReason(r)}>{r}</button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" style={{ flex: 1 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Audit reason (required)" />
              <button type="submit" className="btn btn-primary" disabled={deltaQty === 0}>Post Adjustment</button>
            </div>
          </form>

          <div>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <History size={14} /> Recent Ledger Movements
            </div>
            <div className="table-wrap" style={{ maxHeight: 160 }}>
              <table className="data-table">
                <thead><tr><th>Date</th><th>Type</th><th>Batch</th><th className="num">Delta</th><th>Reason</th></tr></thead>
                <tbody>
                  {data.movements.slice(0, 8).map((m: any) => (
                    <tr key={m.id}>
                      <td className="tabular">{formatDateIst(m.created_at)}</td>
                      <td>{m.movement_type.replace(/_/g, ' ')}</td>
                      <td className="tabular">{m.batch_code}</td>
                      <td className="num" style={{ fontWeight: 700, color: m.qty_delta >= 0 ? 'var(--primary)' : 'var(--red)' }}>{m.qty_delta >= 0 ? `+${m.qty_delta}` : m.qty_delta}</td>
                      <td style={{ fontSize: 12, color: 'var(--muted)' }}>{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
