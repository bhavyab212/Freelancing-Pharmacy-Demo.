import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell,
} from 'recharts';
import { FileBarChart2, BarChart3, ShoppingCart, Coins, FileText, Download, Eye, Search, Play } from 'lucide-react';
import { formatInr, formatInrCompact } from '@sharma/shared';
import { api, formatDateIst } from '../lib/api';
import { KpiCard, Modal, ErrorBanner } from '../components/ui';

export function ReportsPage() {
  const [days, setDays] = useState(28);
  const [catFilter, setCatFilter] = useState('All Reports');
  const [search, setSearch] = useState('');
  const [previewType, setPreviewType] = useState<string | null>(null);

  const toIso = new Date().toISOString().slice(0, 10);
  const fromIso = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['reports', fromIso, toIso],
    queryFn: () => api(`/reports?from=${fromIso}&to=${toIso}`),
  });

  if (error) return <ErrorBanner message={(error as Error).message} />;
  if (isLoading || !data) return <div className="card">Loading reports...</div>;

  const { kpis, weeklyComparison, paymentBreakdown, library } = data;
  const chartWeeks = weeklyComparison.map((w: any) => ({
    label: w.label,
    Sales: Math.round(w.salesPaise / 100),
    Purchases: Math.round(w.purchasesPaise / 100),
  }));

  const filteredLib = (library ?? []).filter((r: any) => {
    const matchCat = catFilter === 'All Reports' || r.category === catFilter;
    const matchSearch = !search.trim() || r.name.toLowerCase().includes(search.toLowerCase()) || r.category.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><FileBarChart2 size={28} /></div>
          <div>
            <h1 className="page-title">Reports</h1>
            <p className="page-subtitle">Generate and review business performance reports (internal demo basis).</p>
          </div>
        </div>
        <div className="page-header-actions">
          <select className="select" aria-label="Report period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={28}>Last 28 Days</option>
          </select>
          <button type="button" className="btn btn-primary" onClick={() => refetch()}>
            <Play size={15} /> Generate Report
          </button>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="green" icon={<BarChart3 size={21} />} label="Net Sales" value={formatInr(kpis.netSalesPaise, false)} />
        <KpiCard tint="blue" icon={<ShoppingCart size={21} />} label="Purchases (POs)" value={formatInr(kpis.purchasesPaise, false)} />
        <KpiCard tint="amber" icon={<Coins size={21} />} label="Gross Profit (ex-Tax − COGS)" value={formatInr(kpis.grossProfitPaise, false)} />
        <KpiCard tint="purple" icon={<FileText size={21} />} label="Invoices" value={kpis.invoices} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: 14 }} className="two-col-split">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Sales & Purchase Overview</h2>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, fontWeight: 600 }}>
              <span style={{ color: '#07843D' }}>■ Sales</span>
              <span style={{ color: '#4B83C3' }}>■ Purchases</span>
            </div>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartWeeks} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#344054' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11.5, fill: '#667085' }} axisLine={false} tickLine={false} tickFormatter={(v) => formatInrCompact(v * 100)} />
                <Tooltip formatter={(v: any) => formatInr(Number(v) * 100, false)} />
                <Bar dataKey="Sales" fill="#07843D" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Purchases" fill="#4B83C3" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h2 className="card-title">Payment Breakdown</h2></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ width: 168, height: 168, position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={paymentBreakdown} dataKey="amountPaise" nameKey="label" innerRadius={50} outerRadius={76} paddingAngle={2}>
                    {paymentBreakdown.map((p: any) => <Cell key={p.mode} fill={p.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => formatInr(Number(v), false)} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>{formatInrCompact(kpis.netSalesPaise)}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Total Sales</div>
                </div>
              </div>
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 9, minWidth: 160 }}>
              {paymentBreakdown.map((p: any) => (
                <div key={p.mode} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: p.color }} />
                    <span style={{ fontWeight: 600 }}>{p.label}</span>
                  </div>
                  <span className="tabular">{formatInr(p.amountPaise, false)} ({p.pct}%)</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div className="tabs">
            {['All Reports', 'Sales', 'Inventory', 'Purchases', 'Tax & Returns'].map((c) => (
              <button key={c} type="button" className={`tab-btn ${catFilter === c ? 'active' : ''}`} onClick={() => setCatFilter(c)}>{c}</button>
            ))}
          </div>
          <div className="search-input-wrap" style={{ maxWidth: 280 }}>
            <Search size={15} />
            <input className="input" placeholder="Search reports..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Report Name</th><th>Category</th><th>Last Generated</th><th>Formats</th><th>Actions</th></tr></thead>
            <tbody>
              {filteredLib.map((r: any) => (
                <tr key={r.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{r.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{r.description}</div>
                  </td>
                  <td><span className="badge blue">{r.category}</span></td>
                  <td className="tabular">{r.lastGeneratedAt ? formatDateIst(r.lastGeneratedAt) : 'Not exported yet'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <a className="btn btn-sm" href={`/api/v1/reports/${r.id}/export?format=csv&from=${fromIso}&to=${toIso}`}>CSV</a>
                      <a className="btn btn-sm" href={`/api/v1/reports/${r.id}/export?format=xlsx&from=${fromIso}&to=${toIso}`}>Excel (.xlsx)</a>
                    </div>
                  </td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-sm" onClick={() => setPreviewType(r.id)}><Eye size={13} /> View</button>
                    <a className="btn btn-sm btn-outline-green" href={`/api/v1/reports/${r.id}/export?format=xlsx&from=${fromIso}&to=${toIso}`}><Download size={13} /> Download</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {previewType && <ReportPreviewModal type={previewType} fromIso={fromIso} toIso={toIso} onClose={() => setPreviewType(null)} />}
    </>
  );
}

function ReportPreviewModal({ type, fromIso, toIso, onClose }: { type: string; fromIso: string; toIso: string; onClose: () => void }) {
  const { data } = useQuery({
    queryKey: ['report-preview', type, fromIso, toIso],
    queryFn: () => api(`/reports/${type}/preview?from=${fromIso}&to=${toIso}`),
  });
  return (
    <Modal title={data?.title ?? 'Report Preview'} onClose={onClose} wide footer={<><button type="button" className="btn" onClick={onClose}>Close</button><a className="btn btn-primary" href={`/api/v1/reports/${type}/export?format=xlsx&from=${fromIso}&to=${toIso}`}><Download size={14} /> Download XLSX</a></>}>
      {!data ? <div style={{ color: 'var(--muted)' }}>Generating preview...</div> : (
        <div className="table-wrap" style={{ maxHeight: 400 }}>
          <table className="data-table">
            <thead><tr>{data.headers.map((h: string) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {data.rows.slice(0, 50).map((row: any[], ri: number) => (
                <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="tabular">{String(cell)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
