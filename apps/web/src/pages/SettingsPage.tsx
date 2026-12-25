import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings, Store, Image as ImageIcon, SlidersHorizontal, Monitor, Database, Upload, Save, CheckCircle2, Shield } from 'lucide-react';
import { api, formatDateIst, formatTimeIst } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../components/Toast';
import { ErrorBanner, StatusBadge } from '../components/ui';
import { RangeControl } from '../components/RangeControl';

type SettingsTab = 'store' | 'billing' | 'inventory' | 'users' | 'notifications' | 'backup';

export function SettingsPage() {
  const { refresh: refreshAuth, can } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<SettingsTab>('store');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading } = useQuery({ queryKey: ['settings'], queryFn: () => api('/settings') });
  const { data: usersData } = useQuery({ queryKey: ['users'], queryFn: () => api('/users'), enabled: can('users:manage') });
  const { data: auditData } = useQuery({ queryKey: ['audit-logs'], queryFn: () => api('/audit-logs'), enabled: can('audit:read') });

  const [storeForm, setStoreForm] = useState<any>({});
  const [billingForm, setBillingForm] = useState<any>({});
  const [invForm, setInvForm] = useState<any>({});
  const [notifForm, setNotifForm] = useState<any>({});

  useEffect(() => {
    const s = data?.store;
    if (!s) return;
    setStoreForm({
      name: s.name, subtitle: s.subtitle, ownerName: s.owner_name, phone: s.phone,
      email: s.email, address: s.address, pinCode: s.pin_code, drugLicenceNo: s.drug_licence_no,
      gstin: s.gstin, currency: s.currency, timezone: s.timezone, language: s.language, dateFormat: s.date_format,
    });
    setBillingForm({
      invoicePrefix: s.invoice_prefix, defaultTaxMode: s.default_tax_mode,
      roundToRupee: Boolean(s.round_to_rupee), printFormat: s.print_format,
      maxCashierDiscountBps: s.max_cashier_discount_bps, requireRxApproval: Boolean(s.require_rx_approval),
    });
    setInvForm({
      defaultReorderLevel: s.default_reorder_level, expiryAlertDays: s.expiry_alert_days, nearExpiryDays: s.near_expiry_days,
    });
    setNotifForm({
      lowStockAlerts: Boolean(s.low_stock_alerts), expiryReminders: Boolean(s.expiry_reminders),
      dailySalesSummary: Boolean(s.daily_sales_summary), autoBackupEnabled: Boolean(s.auto_backup_enabled),
    });
  }, [data]);

  const saveAll = async () => {
    setError('');
    setSaving(true);
    try {
      if (tab === 'store') {
        await api('/settings/store', { method: 'PUT', body: JSON.stringify(storeForm) });
        await api('/settings/notifications', { method: 'PUT', body: JSON.stringify(notifForm) });
      } else if (tab === 'billing') {
        await api('/settings/billing', { method: 'PUT', body: JSON.stringify(billingForm) });
      } else if (tab === 'inventory') {
        await api('/settings/inventory', { method: 'PUT', body: JSON.stringify(invForm) });
      } else if (tab === 'notifications') {
        await api('/settings/notifications', { method: 'PUT', body: JSON.stringify(notifForm) });
      }
      await refreshAuth();
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.push('Settings saved successfully.', 'success');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (kind: 'logo' | 'photo', file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      await api(`/settings/upload?kind=${kind}`, { method: 'POST', body: fd });
      await refreshAuth();
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.push(`Store ${kind} updated.`, 'success');
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  const runBackup = async () => {
    try {
      const bkp = await api('/backups', { method: 'POST' });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.push(`Backup created: ${bkp.filename}`, 'success');
    } catch (err: any) {
      toast.push(err.message, 'error');
    }
  };

  if (isLoading || !data?.store) return <div className="card">Loading settings...</div>;
  const lastBackup = data.backups?.[0];

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-icon"><Settings size={28} /></div>
          <div>
            <h1 className="page-title">Settings</h1>
            <p className="page-subtitle">Manage your pharmacy profile and system preferences.</p>
          </div>
        </div>
        <div className="page-header-actions">
          <button type="button" className="btn" onClick={() => queryClient.invalidateQueries({ queryKey: ['settings'] })}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={saving || tab === 'users' || tab === 'backup'} onClick={saveAll}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="tabs">
        {[
          { id: 'store', label: 'Store Profile' },
          { id: 'billing', label: 'Billing & Tax' },
          { id: 'inventory', label: 'Inventory' },
          { id: 'users', label: 'Users & Roles' },
          { id: 'notifications', label: 'Notifications' },
          { id: 'backup', label: 'Backup & Security' },
        ].map((t) => (
          <button key={t.id} type="button" className={`tab-btn ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id as SettingsTab)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'store' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 14 }} className="two-col-split">
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="card-title"><Store size={17} color="var(--primary)" /> Store Information</h2>
              <div className="form-grid">
                <div className="field"><label>Shop Name *</label><input className="input" value={storeForm.name ?? ''} onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })} /></div>
                <div className="field"><label>Proprietor Name *</label><input className="input" value={storeForm.ownerName ?? ''} onChange={(e) => setStoreForm({ ...storeForm, ownerName: e.target.value })} /></div>
                <div className="field"><label>Phone Number *</label><input className="input" value={storeForm.phone ?? ''} onChange={(e) => setStoreForm({ ...storeForm, phone: e.target.value })} /></div>
                <div className="field"><label>Email Address *</label><input className="input" value={storeForm.email ?? ''} onChange={(e) => setStoreForm({ ...storeForm, email: e.target.value })} /></div>
              </div>
              <div className="field"><label>Address *</label><textarea className="textarea" rows={2} value={storeForm.address ?? ''} onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })} /></div>
              <div className="form-grid">
                <div className="field"><label>PIN Code *</label><input className="input" value={storeForm.pinCode ?? ''} onChange={(e) => setStoreForm({ ...storeForm, pinCode: e.target.value })} /></div>
                <div className="field"><label>Drug Licence No.</label><input className="input" value={storeForm.drugLicenceNo ?? ''} onChange={(e) => setStoreForm({ ...storeForm, drugLicenceNo: e.target.value })} /></div>
                <div className="field"><label>GSTIN (Descriptive)</label><input className="input" value={storeForm.gstin ?? ''} onChange={(e) => setStoreForm({ ...storeForm, gstin: e.target.value })} /></div>
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <h2 className="card-title"><ImageIcon size={17} color="var(--primary)" /> Store Branding</h2>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 62, height: 62, borderRadius: 10, border: '1px solid var(--border)', display: 'grid', placeItems: 'center', overflow: 'hidden', background: '#fff' }}>
                    {data.store.logo_url ? (
                      <img src={data.store.logo_url} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    ) : (
                      <svg width="36" height="36" viewBox="0 0 36 36" fill="none"><rect x="12" y="2" width="12" height="32" rx="3" fill="#07843D" /><rect x="2" y="12" width="32" height="12" rx="3" fill="#07843D" /></svg>
                    )}
                  </div>
                  <div>
                    <div style={{ fontWeight: 700 }}>{storeForm.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>Store Logo (PNG/JPG/WebP)</div>
                  </div>
                </div>
                <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => handleUpload('logo', e.target.files?.[0] ?? null)} />
                <button type="button" className="btn btn-outline-green" onClick={() => logoInputRef.current?.click()}><Upload size={14} /> Change Logo</button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img src={data.store.store_photo_url || '/assets/store-photo.jpg'} alt="Storefront" style={{ width: 140, height: 84, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)' }} />
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Sidebar Storefront Photo</div>
                </div>
                <input ref={photoInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => handleUpload('photo', e.target.files?.[0] ?? null)} />
                <button type="button" className="btn btn-outline-green" onClick={() => photoInputRef.current?.click()}><Upload size={14} /> Change Photo</button>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 14 }} className="two-col-split">
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="card-title"><SlidersHorizontal size={17} color="var(--primary)" /> Business Preferences</h2>
              <div className="form-grid">
                <div className="field"><label>Currency</label><select className="select" value={storeForm.currency ?? 'INR'} onChange={(e) => setStoreForm({ ...storeForm, currency: e.target.value })}><option value="INR">INR (₹)</option></select></div>
                <div className="field"><label>Time Zone</label><select className="select" value={storeForm.timezone ?? 'Asia/Kolkata'} onChange={(e) => setStoreForm({ ...storeForm, timezone: e.target.value })}><option value="Asia/Kolkata">Asia/Kolkata</option></select></div>
                <div className="field"><label>Language</label><select className="select" value={storeForm.language ?? 'English'} onChange={(e) => setStoreForm({ ...storeForm, language: e.target.value })}><option value="English">English</option></select></div>
                <div className="field"><label>Date Format</label><select className="select" value={storeForm.dateFormat ?? 'DD/MM/YYYY'} onChange={(e) => setStoreForm({ ...storeForm, dateFormat: e.target.value })}><option value="DD/MM/YYYY">DD/MM/YYYY</option><option value="YYYY-MM-DD">YYYY-MM-DD</option></select></div>
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 className="card-title"><Monitor size={17} color="var(--primary)" /> System Preferences</h2>
              {[
                { key: 'lowStockAlerts', label: 'Low stock alerts' },
                { key: 'expiryReminders', label: 'Expiry reminders' },
                { key: 'dailySalesSummary', label: 'Daily sales summary' },
                { key: 'autoBackupEnabled', label: 'Automatic backup flag' },
              ].map((t) => (
                <div key={t.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 500 }}>{t.label}</span>
                  <label className="switch">
                    <input type="checkbox" checked={Boolean(notifForm[t.key])} onChange={(e) => setNotifForm({ ...notifForm, [t.key]: e.target.checked })} />
                    <span className="slider" />
                  </label>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-light)' }}>
                <span style={{ fontSize: 12.5, color: 'var(--secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={15} color="var(--primary)" />
                  {lastBackup ? `Last backup: ${formatDateIst(lastBackup.created_at)}, ${formatTimeIst(lastBackup.created_at)}` : 'No backup yet'}
                </span>
                <button type="button" className="btn btn-outline-green btn-sm" onClick={runBackup}><Database size={13} /> Backup Now</button>
              </div>
            </div>
          </div>
        </>
      )}

      {tab === 'billing' && (
        <div className="card" style={{ maxWidth: 740, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 className="card-title">Billing & Tax Configuration</h2>

          <div className="field">
            <label>Invoice Prefix</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input className="input" style={{ width: 130, fontWeight: 700 }} value={billingForm.invoicePrefix ?? 'INV'} onChange={(e) => setBillingForm({ ...billingForm, invoicePrefix: e.target.value })} />
              <div className="preset-chips">
                {['INV', 'SMS', 'BILL', 'RX'].map((p) => (
                  <button key={p} type="button" className={`preset-chip ${billingForm.invoicePrefix === p ? 'active' : ''}`} onClick={() => setBillingForm({ ...billingForm, invoicePrefix: p })}>{p}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="field">
            <label>Default Tax Mode</label>
            <div className="seg-cards">
              <button
                type="button"
                className={`seg-card ${billingForm.defaultTaxMode === 'exclusive' ? 'active' : ''}`}
                onClick={() => setBillingForm({ ...billingForm, defaultTaxMode: 'exclusive' })}
              >
                <strong>Tax Exclusive</strong>
                <span>GST added on top of line subtotal</span>
              </button>
              <button
                type="button"
                className={`seg-card ${billingForm.defaultTaxMode === 'inclusive' ? 'active' : ''}`}
                onClick={() => setBillingForm({ ...billingForm, defaultTaxMode: 'inclusive' })}
              >
                <strong>Tax Inclusive</strong>
                <span>GST already included inside MRP</span>
              </button>
            </div>
          </div>

          <div className="field">
            <label>Default Print Format</label>
            <div className="seg-cards">
              <button
                type="button"
                className={`seg-card ${billingForm.printFormat === 'thermal' ? 'active' : ''}`}
                onClick={() => setBillingForm({ ...billingForm, printFormat: 'thermal' })}
              >
                <strong>Thermal Receipt</strong>
                <span>Fast compact 80 mm POS slip</span>
              </button>
              <button
                type="button"
                className={`seg-card ${billingForm.printFormat === 'a4' ? 'active' : ''}`}
                onClick={() => setBillingForm({ ...billingForm, printFormat: 'a4' })}
              >
                <strong>A4 Invoice</strong>
                <span>Full-page GST summary invoice</span>
              </button>
            </div>
          </div>

          <RangeControl
            label="Max Cashier Discount Limit"
            hint="Slide to adjust the highest discount cashiers can apply without owner approval"
            value={Math.round((billingForm.maxCashierDiscountBps ?? 1000) / 100)}
            min={0}
            max={25}
            step={1}
            presets={[0, 2, 5, 10, 15, 20]}
            formatValue={(v) => `${v}%`}
            onChange={(v) => setBillingForm({ ...billingForm, maxCashierDiscountBps: v * 100 })}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-subtle)' }}>
            <span>Round invoice net total to nearest rupee</span>
            <label className="switch"><input type="checkbox" checked={Boolean(billingForm.roundToRupee)} onChange={(e) => setBillingForm({ ...billingForm, roundToRupee: e.target.checked })} /><span className="slider" /></label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-subtle)' }}>
            <span>Require Rx reference or pharmacist approval for Rx-flagged items</span>
            <label className="switch"><input type="checkbox" checked={Boolean(billingForm.requireRxApproval)} onChange={(e) => setBillingForm({ ...billingForm, requireRxApproval: e.target.checked })} /><span className="slider" /></label>
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Changes apply only to new invoices; historical invoice snapshots remain immutable.</div>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="card" style={{ maxWidth: 740, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 className="card-title">Inventory Policy Defaults</h2>
            <p className="card-sub">Adjust thresholds effortlessly with sliders or one-tap preset values.</p>
          </div>

          <RangeControl
            label="Default Reorder Level"
            hint="Medicines below this sellable quantity trigger a Low Stock alert"
            value={invForm.defaultReorderLevel ?? 40}
            min={5}
            max={200}
            step={5}
            unit="units"
            presets={[15, 25, 40, 60, 100, 150]}
            onChange={(v) => setInvForm({ ...invForm, defaultReorderLevel: v })}
          />

          <RangeControl
            label="Expiry Alert Window"
            hint="Start highlighting batches approaching expiry inside this window"
            value={invForm.expiryAlertDays ?? 90}
            min={30}
            max={365}
            step={15}
            unit="days"
            presets={[60, 90, 120, 180, 270]}
            onChange={(v) => setInvForm({ ...invForm, expiryAlertDays: v })}
          />

          <RangeControl
            label="Near-expiry Urgent Window"
            hint="Urgent warning & supplier-return priority threshold"
            value={invForm.nearExpiryDays ?? 30}
            min={7}
            max={90}
            step={1}
            unit="days"
            presets={[15, 30, 45, 60]}
            onChange={(v) => setInvForm({ ...invForm, nearExpiryDays: v })}
          />

          <div style={{ fontSize: 12.5, color: 'var(--primary)', fontWeight: 600, padding: '10px 12px', borderRadius: 9, background: 'var(--primary-pale)' }}>
            ✓ FEFO (First-Expiry-First-Out) safety enforcement is always active and cannot be disabled.
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}><Shield size={17} color="var(--primary)" /> Local Demo Users & Roles</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last Login</th></tr></thead>
              <tbody>
                {(usersData?.users ?? []).map((u: any) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 700 }}>{u.name}</td>
                    <td>{u.email}</td>
                    <td style={{ textTransform: 'capitalize' }}>{u.role.replace(/_/g, ' ')}</td>
                    <td><StatusBadge status={u.is_active ? 'approved' : 'cancelled'} label={u.is_active ? 'Active' : 'Inactive'} /></td>
                    <td className="tabular">{u.last_login_at ? formatDateIst(u.last_login_at) : 'Never'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="card" style={{ maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="card-title">Alert & Reminder Controls</h2>
          {[
            { key: 'lowStockAlerts', label: 'Low stock alerts' },
            { key: 'expiryReminders', label: 'Expiry reminders' },
            { key: 'dailySalesSummary', label: 'Daily sales summary' },
          ].map((t) => (
            <div key={t.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{t.label}</span>
              <label className="switch"><input type="checkbox" checked={Boolean(notifForm[t.key])} onChange={(e) => setNotifForm({ ...notifForm, [t.key]: e.target.checked })} /><span className="slider" /></label>
            </div>
          ))}
        </div>
      )}

      {tab === 'backup' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title"><Database size={17} color="var(--primary)" /> Local Database Backups</h2>
              <button type="button" className="btn btn-primary" onClick={runBackup}><Database size={15} /> Create Backup Now</button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Filename</th><th className="num">Size</th><th>SHA-256</th><th>Status</th><th>Created At</th></tr></thead>
                <tbody>
                  {(data.backups ?? []).length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--muted)' }}>No backups created yet. Click “Create Backup Now”.</td></tr>
                  ) : (data.backups ?? []).map((b: any) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 600 }}>{b.filename}</td>
                      <td className="num">{(b.size_bytes / 1024).toFixed(1)} KB</td>
                      <td style={{ fontFamily: 'monospace', fontSize: 11 }}>{b.sha256.slice(0, 16)}…</td>
                      <td><StatusBadge status={b.status} /></td>
                      <td className="tabular">{formatDateIst(b.created_at)}, {formatTimeIst(b.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 10 }}>Recent Security & Audit Log</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Reason</th></tr></thead>
                <tbody>
                  {(auditData?.logs ?? []).slice(0, 12).map((l: any) => (
                    <tr key={l.id}>
                      <td className="tabular">{formatDateIst(l.created_at)} {formatTimeIst(l.created_at)}</td>
                      <td style={{ fontWeight: 600 }}>{l.actor_name}</td>
                      <td><span className="badge gray">{l.action}</span></td>
                      <td>{l.entity_type}</td>
                      <td style={{ fontSize: 12, color: 'var(--muted)' }}>{l.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
