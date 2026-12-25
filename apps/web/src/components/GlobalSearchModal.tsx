import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Pill, FileText, Truck, Layers } from 'lucide-react';
import { formatInr } from '@sharma/shared';
import { api } from '../lib/api';
import { Modal } from './ui';

export function GlobalSearchModal({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{
    products: any[];
    batches: any[];
    suppliers: any[];
    invoices: any[];
  }>({ products: [], batches: [], suppliers: [], invoices: [] });
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!query.trim()) {
      setResults({ products: [], batches: [], suppliers: [], invoices: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api(`/search?q=${encodeURIComponent(query.trim())}`);
        setResults(res);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const hasAny =
    results.products.length > 0 ||
    results.batches.length > 0 ||
    results.suppliers.length > 0 ||
    results.invoices.length > 0;

  return (
    <Modal title="Global Search (Ctrl + K)" onClose={onClose}>
      <div className="search-input-wrap">
        <Search size={16} />
        <input
          autoFocus
          className="input"
          placeholder="Search medicine, SKU, batch code, supplier, or invoice..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {loading && <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>Searching...</div>}
      {!loading && query.trim() && !hasAny && (
        <div style={{ color: 'var(--muted)', fontSize: 13, padding: '14px 0', textAlign: 'center' }}>
          No matching records found for “{query}”.
        </div>
      )}

      {results.products.length > 0 && (
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 6 }}>Medicines</div>
          {results.products.map((p) => (
            <button key={p.id} type="button" onClick={() => go(`/inventory?search=${encodeURIComponent(p.name)}`)} className="quick-action-btn" style={{ width: '100%', marginBottom: 5, padding: '8px 10px' }}>
              <Pill size={15} color="var(--primary)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{p.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.sku} · {p.category}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {results.batches.length > 0 && (
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 6 }}>Batches</div>
          {results.batches.map((b) => (
            <button key={b.id} type="button" onClick={() => go(`/expiry-returns?search=${encodeURIComponent(b.batch_code)}`)} className="quick-action-btn" style={{ width: '100%', marginBottom: 5, padding: '8px 10px' }}>
              <Layers size={15} color="var(--purple)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{b.batch_code} — {b.product_name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Exp: {b.expiry_date} · Qty: {b.available_qty}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {results.invoices.length > 0 && (
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 6 }}>Invoices</div>
          {results.invoices.map((i) => (
            <button key={i.id} type="button" onClick={() => go(`/sales?invoice=${encodeURIComponent(i.invoice_number)}`)} className="quick-action-btn" style={{ width: '100%', marginBottom: 5, padding: '8px 10px' }}>
              <FileText size={15} color="var(--blue)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{i.invoice_number} — {i.customer_name_snapshot}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{formatInr(i.net_total_paise)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {results.suppliers.length > 0 && (
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', marginBottom: 6 }}>Suppliers</div>
          {results.suppliers.map((s) => (
            <button key={s.id} type="button" onClick={() => go('/purchases?tab=suppliers')} className="quick-action-btn" style={{ width: '100%', marginBottom: 5, padding: '8px 10px' }}>
              <Truck size={15} color="var(--amber)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{s.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.contact_person}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
