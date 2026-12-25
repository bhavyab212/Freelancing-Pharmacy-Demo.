import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar, Cell,
} from 'recharts';
import { BarChart3, Package, RefreshCw, ShoppingCart, AlertTriangle, Download, TrendingUp, Gauge, CalendarClock } from 'lucide-react';
import { formatInr, formatInrCompact } from '@sharma/shared';
import { api } from '../lib/api';
import { KpiCard, ErrorBanner } from '../components/ui';

export function StockAnalysisPage() {
  const navigate = useNavigate();
  const [days, setDays] = useState(7);
  const today = new Date().toISOString().slice(0, 10);
  const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);

  const { data, isLoading, error } = useQuery({
    queryKey: ['stock-analysis', from, today],
    queryFn: () => api(`/analytics/stock?from=${from}&to=${today}`),
  });

  if (error) return <ErrorBanner message={(error as Error).message} />;
  if (isLoading || !data) return <div className="card">Loading stock analysis...</div>;

  const { kpis, movement, byCategory, highDemand, slowMoving, expiryRisk } = data;
  const barColors = ['#07843D', '#10A352', '#22C55E', '#6EE7B7'];

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><BarChart3 size={28} /></div>
          <div>
            <h1 className="page-title">Stock Analysis</h1>
            <p className="page-subtitle">Track inventory health, demand and stock movement (valued at cost layers).</p>
          </div>
        </div>
        <div className="page-header-actions">
          <select className="select" aria-label="Date range" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 Days</option>
            <option value={14}>Last 14 Days</option>
            <option value={28}>Last 28 Days</option>
          </select>
          <a className="btn btn-outline-green" href={`/api/v1/reports/stock_valuation/export?format=xlsx&from=${from}&to=${today}`}>
            <Download size={16} /> Export Report
          </a>
        </div>
      </div>

      <div className="kpi-grid-4">
        <KpiCard tint="green" icon={<Package size={22} />} label="Inventory Value (at Cost)" value={formatInrCompact(kpis.inventoryValuePaise)} meta="Remaining eligible cost layers" />
        <KpiCard tint="blue" icon={<RefreshCw size={22} />} label="Stock Turnover" value={kpis.turnoverRatio !== null ? `${kpis.turnoverRatio}×` : 'N/A'} meta="Annualized COGS / stock value" />
        <KpiCard tint="green" icon={<ShoppingCart size={22} />} label="Sell-through Rate" value={kpis.sellThroughPct !== null ? `${kpis.sellThroughPct}%` : 'N/A'} meta="Net sold / (available + sold)" />
        <KpiCard tint="red" icon={<AlertTriangle size={22} />} label="Near-expiry Value (30d)" value={formatInr(kpis.nearExpiryValuePaise, false)} meta="Remaining cost at risk" metaTone="down" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: 14 }} className="two-col-split">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><TrendingUp size={17} color="var(--primary)" /> Stock Movement</h2>
            <div style={{ display: 'flex', gap: 12, fontSize: 12 }}>
              <span style={{ color: '#07843D', fontWeight: 600 }}>● Stock In (Units)</span>
              <span style={{ color: '#1769D2', fontWeight: 600 }}>● Stock Out (Units)</span>
            </div>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={movement} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: '#667085' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11.5, fill: '#667085' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Line type="monotone" dataKey="stockIn" name="Stock In" stroke="#07843D" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="stockOut" name="Stock Out" stroke="#1769D2" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Inventory by Category (Units)</h2>
          </div>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} layout="vertical" margin={{ top: 4, right: 24, left: 12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11.5, fill: '#667085' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="category" type="category" tick={{ fontSize: 12.5, fill: '#344054', fontWeight: 600 }} axisLine={false} tickLine={false} width={72} />
                <Tooltip formatter={(v: any) => [`${v} units`, 'Sellable Stock']} />
                <Bar dataKey="units" radius={[0, 6, 6, 0]} barSize={22}>
                  {byCategory.map((_: any, i: number) => <Cell key={i} fill={barColors[i % barColors.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }} className="two-col-split">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><TrendingUp size={17} color="var(--primary)" /> High Demand Medicines</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>#</th><th>Medicine</th><th className="num">Units Sold</th></tr></thead>
              <tbody>
                {highDemand.map((h: any, idx: number) => (
                  <tr key={h.id}>
                    <td>{idx + 1}</td>
                    <td style={{ fontWeight: 600 }}>{h.name}</td>
                    <td className="num" style={{ fontWeight: 700, color: 'var(--primary)' }}>{h.units_sold}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Gauge size={17} color="var(--red)" /> Slow-moving Stock</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>#</th><th>Medicine</th><th className="num">Stock Qty</th><th className="num">Days Since Last Sale</th></tr></thead>
              <tbody>
                {slowMoving.map((s: any, idx: number) => (
                  <tr key={s.id}>
                    <td>{idx + 1}</td>
                    <td style={{ fontWeight: 600 }}>{s.name}</td>
                    <td className="num">{s.stock_qty}</td>
                    <td className="num" style={{ color: 'var(--amber)', fontWeight: 600 }}>{s.daysSinceLastSale !== null ? `${s.daysSinceLastSale} days` : 'No sales yet'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title"><CalendarClock size={17} color="var(--primary)" /> Expiry Risk Bands</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }} className="two-col-split">
          {expiryRisk.map((band: any) => {
            const bg = band.tone === 'danger' ? 'var(--red-pale)' : band.tone === 'warning' ? 'var(--amber-pale)' : 'var(--primary-pale)';
            const badgeTone = band.tone === 'danger' ? 'red' : band.tone === 'warning' ? 'amber' : 'green';
            return (
              <button
                key={band.window}
                type="button"
                onClick={() => navigate(`/expiry-returns?window=${band.window}`)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '14px 16px', borderRadius: 12, background: bg,
                  border: '1px solid var(--border-light)', cursor: 'pointer', textAlign: 'left',
                }}
              >
                <span className={`badge ${badgeTone}`} style={{ fontSize: 12.5, padding: '5px 11px' }}>{band.band}</span>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Stocked Units</div>
                  <strong className="tabular" style={{ fontSize: 18 }}>{band.units}</strong>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>Inventory Value</div>
                  <strong className="tabular" style={{ fontSize: 18 }}>{formatInr(band.valuePaise, false)}</strong>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
