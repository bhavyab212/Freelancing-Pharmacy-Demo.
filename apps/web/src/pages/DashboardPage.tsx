import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell,
} from 'recharts';
import {
  Package, ShoppingCart, Layers, IndianRupee, TrendingUp, CalendarDays,
  BellRing, AlertTriangle, CalendarClock, Zap, Plus, ScanLine, FileBarChart2,
  ArrowRight, ChevronRight,
} from 'lucide-react';
import { formatInr, formatInrCompact } from '@sharma/shared';
import { api, formatTimeIst } from '../lib/api';
import { KpiCard, ErrorBanner } from '../components/ui';
import { InvoiceModal } from '../components/InvoiceModal';

export function DashboardPage() {
  const navigate = useNavigate();
  const [trendMode, setTrendMode] = useState<'sales' | 'items'>('sales');
  const [selectedInvoice, setSelectedInvoice] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api('/dashboard'),
  });

  if (error) return <ErrorBanner message={(error as Error).message} />;
  if (isLoading || !data) return <div className="card">Loading dashboard metrics...</div>;

  const { kpis, today, weeklyTrend, lowStockCount, lowStockItems, highDemand, recentSales, stockDonut, notifications, unreadCount } = data;
  const chartData = weeklyTrend.map((d: any) => ({
    ...d,
    value: trendMode === 'sales' ? Math.round(d.salesPaise / 100) : d.itemsSold,
  }));

  return (
    <>
      {/* Row 1: 4 KPI Cards */}
      <div className="kpi-grid-4">
        <KpiCard
          tint="green"
          icon={<Package size={22} />}
          label="Total Stock (Units)"
          value={kpis.totalPhysicalUnits.toLocaleString('en-IN')}
          meta={`${kpis.totalActiveSkus} active SKUs tracked`}
          metaTone="up"
        />
        <KpiCard
          tint="blue"
          icon={<ShoppingCart size={22} />}
          label="Total Sold (7 Days)"
          value={kpis.weekItemsSold.toLocaleString('en-IN')}
          meta="Net units excluding returns"
          metaTone="up"
        />
        <KpiCard
          tint="amber"
          icon={<Layers size={22} />}
          label="Stock Left (Sellable)"
          value={kpis.totalSellableUnits.toLocaleString('en-IN')}
          meta={
            <div style={{ width: '100%' }}>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{kpis.stockLeftPct}% of physical stock</div>
              <div style={{ height: 5, background: '#E2E8F0', borderRadius: 99, marginTop: 4, overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, kpis.stockLeftPct)}%`, height: '100%', background: 'var(--primary)' }} />
              </div>
            </div>
          }
        />
        <KpiCard
          tint="purple"
          icon={<IndianRupee size={22} />}
          label="Total Sales (This Week)"
          value={formatInr(kpis.weekSalesPaise, false)}
          meta={kpis.salesGrowthPct !== null ? `${kpis.salesGrowthPct >= 0 ? '+' : ''}${kpis.salesGrowthPct}% vs previous week` : 'Baseline week'}
          metaTone={kpis.salesGrowthPct !== null && kpis.salesGrowthPct < 0 ? 'down' : 'up'}
        />
      </div>

      {/* Row 2: Weekly Sales Trend + Today at a Glance + Alerts */}
      <div className="dash-row-mid">
        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="kpi-icon green" style={{ width: 34, height: 34 }}><TrendingUp size={18} /></div>
              <div>
                <h2 className="card-title">Weekly Sales Trend</h2>
                <div className="card-sub">Last 7 days · Total Sales: {formatInr(kpis.weekSalesPaise, false)}</div>
              </div>
            </div>
            <div className="tabs">
              <button type="button" className={`tab-btn ${trendMode === 'sales' ? 'active' : ''}`} style={{ height: 30, padding: '0 12px', fontSize: 12 }} onClick={() => setTrendMode('sales')}>
                Sales
              </button>
              <button type="button" className={`tab-btn ${trendMode === 'items' ? 'active' : ''}`} style={{ height: 30, padding: '0 12px', fontSize: 12 }} onClick={() => setTrendMode('items')}>
                Items Sold
              </button>
            </div>
          </div>
          <div style={{ height: 195 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#07843D" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#07843D" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#667085' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11.5, fill: '#667085' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (trendMode === 'sales' ? (v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`) : String(v))}
                />
                <Tooltip
                  formatter={(v: any) => (trendMode === 'sales' ? [formatInr(Number(v) * 100, false), 'Sales'] : [v, 'Items Sold'])}
                />
                <Area type="monotone" dataKey="value" stroke="#07843D" strokeWidth={2.5} fill="url(#salesGrad)" dot={{ r: 3.5, fill: '#07843D' }} activeDot={{ r: 5.5 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CalendarDays size={18} color="var(--primary)" />
              <div>
                <h2 className="card-title">Today at a Glance</h2>
                <div className="card-sub">{today.date}</div>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--primary-pale)' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--secondary)' }}>Sales</span>
              <strong className="tabular" style={{ fontSize: 17 }}>{formatInr(today.salesPaise, false)}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-muted)' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--secondary)' }}>Items Sold</span>
              <strong className="tabular" style={{ fontSize: 17 }}>{today.itemsSold}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-muted)' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--secondary)' }}>Bills Generated</span>
              <strong className="tabular" style={{ fontSize: 17 }}>{today.billsGenerated}</strong>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <BellRing size={17} color="var(--red)" />
              Alerts & Notifications
              {unreadCount > 0 && <span className="badge red" style={{ padding: '2px 7px' }}>{unreadCount}</span>}
            </h2>
            <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={() => navigate('/expiry-returns')}>
              View All <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {notifications.slice(0, 3).map((n: any) => {
              const bg = n.severity === 'danger' ? 'var(--red-pale)' : n.severity === 'warning' ? 'var(--amber-pale)' : 'var(--primary-pale)';
              const iconColor = n.severity === 'danger' ? 'var(--red)' : n.severity === 'warning' ? 'var(--amber)' : 'var(--primary)';
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => navigate(n.link || '/inventory')}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, padding: '10px 11px',
                    borderRadius: 10, background: bg, border: '1px solid transparent',
                    textAlign: 'left', cursor: 'pointer', width: '100%',
                  }}
                >
                  {n.severity === 'danger' ? <AlertTriangle size={18} color={iconColor} /> : n.severity === 'warning' ? <CalendarClock size={18} color={iconColor} /> : <TrendingUp size={18} color={iconColor} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--ink)' }}>{n.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--secondary)' }}>{n.message}</div>
                  </div>
                  <ChevronRight size={15} color="var(--muted)" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Low Stock + High Demand + Quick Actions */}
      <div className="dash-row-low">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><AlertTriangle size={17} color="var(--red)" /> Low Stock Items</h2>
            <span className="badge red">{lowStockCount} Items</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="num">Current Stock</th>
                  <th className="num">Min. Level</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItems.slice(0, 4).map((item: any) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td className="num" style={{ color: 'var(--red)', fontWeight: 700 }}>{item.currentStock} {item.unit}</td>
                    <td className="num">{item.reorderLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ textAlign: 'center', marginTop: 10 }}>
            <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={() => navigate('/inventory?status=low_stock')}>
              View All Low Stock <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><TrendingUp size={17} color="var(--primary)" /> High Demand Medicines</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="num">Sold (7d)</th>
                  <th className="num">Change</th>
                </tr>
              </thead>
              <tbody>
                {highDemand.slice(0, 4).map((item: any) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td className="num">{item.sold}</td>
                    <td className="num" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                      {item.growthPct !== null ? `${item.growthPct >= 0 ? '+' : ''}${item.growthPct}%` : 'New'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ textAlign: 'center', marginTop: 10 }}>
            <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={() => navigate('/inventory/analysis')}>
              View Full Analysis <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><Zap size={17} color="var(--primary)" /> Quick Actions</h2>
          </div>
          <div className="quick-actions-grid">
            <button type="button" className="quick-action-btn primary" onClick={() => navigate('/inventory?action=add')}>
              <Plus size={20} />
              <div>
                <div className="quick-action-title">Add Stock</div>
                <div className="quick-action-sub">New medicine or batch</div>
              </div>
            </button>
            <button type="button" className="quick-action-btn" onClick={() => navigate('/sales?focus=scan')}>
              <ScanLine size={20} color="var(--primary)" />
              <div>
                <div className="quick-action-title">Scan & Sell</div>
                <div className="quick-action-sub">Barcode / SKU lookup</div>
              </div>
            </button>
            <button type="button" className="quick-action-btn" onClick={() => navigate('/sales')}>
              <ShoppingCart size={20} color="var(--primary)" />
              <div>
                <div className="quick-action-title">New Sale (Billing)</div>
                <div className="quick-action-sub">Create a sales invoice</div>
              </div>
            </button>
            <button type="button" className="quick-action-btn" onClick={() => navigate('/reports')}>
              <FileBarChart2 size={20} color="var(--primary)" />
              <div>
                <div className="quick-action-title">View Reports</div>
                <div className="quick-action-sub">Sales, stock, expiry & more</div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Row 4: Recent Sales + Stock Analysis Donut */}
      <div className="dash-row-bot">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title"><ShoppingCart size={17} color="var(--primary)" /> Recent Sales</h2>
            <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={() => navigate('/sales')}>
              View All Sales <ArrowRight size={13} />
            </button>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Time</th>
                  <th>Medicine(s)</th>
                  <th className="num">Items</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((inv: any) => (
                  <tr key={inv.id} style={{ cursor: 'pointer' }} onClick={() => setSelectedInvoice(inv.id)}>
                    <td className="nowrap" style={{ fontWeight: 700, color: 'var(--primary)' }}>{inv.invoice_number}</td>
                    <td className="tabular nowrap">{formatTimeIst(inv.issued_at)}</td>
                    <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.medicines || inv.customer_name_snapshot}</td>
                    <td className="num">{inv.item_count}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatInr(inv.net_total_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Stock Analysis (SKUs)</h2>
            <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={() => navigate('/inventory/analysis')}>
              Detailed Analysis <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
            <div style={{ width: 156, height: 156, position: 'relative' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stockDonut.segments} dataKey="count" nameKey="label" innerRadius={48} outerRadius={70} paddingAngle={2}>
                    {stockDonut.segments.map((s: any) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
                <div>
                  <div style={{ fontSize: 19, fontWeight: 800 }}>{stockDonut.totalSkus}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>Active SKUs</div>
                </div>
              </div>
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 160 }}>
              {stockDonut.segments.map((s: any) => {
                const pct = stockDonut.totalSkus > 0 ? Math.round((s.count * 100) / stockDonut.totalSkus) : 0;
                return (
                  <div key={s.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: s.color }} />
                      <span style={{ color: 'var(--secondary)', fontWeight: 500 }}>{s.label} ({pct}%)</span>
                    </div>
                    <strong className="tabular">{s.count}</strong>
                  </div>
                );
              })}
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                Mutually exclusive SKU status groups · Value at cost: {formatInrCompact(kpis.totalSellableUnits * 5000)} est.
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedInvoice && <InvoiceModal invoiceId={selectedInvoice} onClose={() => setSelectedInvoice(null)} />}
    </>
  );
}
