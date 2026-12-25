import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { formatInr } from '@sharma/shared';
import { api, formatDateIst, formatTimeIst } from '../lib/api';
import { Modal, StatusBadge } from './ui';

export function InvoiceModal({ invoiceId, onClose }: { invoiceId: string; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/invoices/${encodeURIComponent(invoiceId)}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [invoiceId]);

  const inv = data?.invoice;
  const store = data?.store;
  const lines = data?.lines ?? [];

  return (
    <Modal
      title={inv ? `Invoice ${inv.invoice_number}` : 'Invoice Details'}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn no-print" onClick={onClose}>Close</button>
          <button type="button" className="btn btn-primary no-print" onClick={() => window.print()}>
            <Printer size={15} /> Print Invoice
          </button>
        </>
      }
    >
      {error && <div className="form-error">{error}</div>}
      {!data && !error && <div style={{ color: 'var(--muted)' }}>Loading invoice...</div>}
      {inv && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--border-light)', paddingBottom: 12 }}>
            <div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary)' }}>{store?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--secondary)' }}>{store?.address} {store?.pin_code}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>Ph: {store?.phone} · DL: {store?.drug_licence_no || 'Demo'} · GSTIN: {store?.gstin || 'Demo'}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{inv.invoice_number}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{formatDateIst(inv.issued_at)}, {formatTimeIst(inv.issued_at)}</div>
              <div style={{ marginTop: 4 }}><StatusBadge status={inv.status} /></div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <div><strong>Customer:</strong> {inv.customer_name_snapshot}</div>
            <div><strong>Payment Mode:</strong> <span style={{ textTransform: 'uppercase' }}>{inv.payment_mode}</span></div>
            <div><strong>Tax Basis:</strong> <span style={{ textTransform: 'capitalize' }}>{inv.tax_mode}</span></div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Batch</th>
                  <th>Expiry</th>
                  <th className="num">Qty</th>
                  <th className="num">Rate</th>
                  <th className="num">Disc.</th>
                  <th className="num">GST %</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l: any) => (
                  <tr key={l.id}>
                    <td style={{ fontWeight: 600 }}>{l.product_name_snapshot}</td>
                    <td className="tabular">{l.batch_code_snapshot}</td>
                    <td className="tabular">{l.expiry_date_snapshot}</td>
                    <td className="num">{l.quantity} {l.sale_unit_snapshot}</td>
                    <td className="num">{formatInr(l.unit_price_paise)}</td>
                    <td className="num">{formatInr(l.discount_paise)}</td>
                    <td className="num">{(l.gst_rate_bps / 100).toFixed(0)}%</td>
                    <td className="num" style={{ fontWeight: 600 }}>{formatInr(l.total_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginLeft: 'auto', width: 290, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>Taxable Value</span>
              <span className="tabular">{formatInr(inv.taxable_paise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--muted)' }}>CGST + SGST</span>
              <span className="tabular">{formatInr(inv.tax_paise)}</span>
            </div>
            {inv.round_off_paise !== 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--muted)' }}>Round Off</span>
                <span className="tabular">{formatInr(inv.round_off_paise)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', background: 'var(--primary-pale)', borderRadius: 8, fontWeight: 800, fontSize: 15 }}>
              <span>Net Total</span>
              <span className="tabular">{formatInr(inv.net_total_paise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
              <span style={{ color: 'var(--muted)' }}>Paid</span>
              <span className="tabular" style={{ color: 'var(--primary)', fontWeight: 600 }}>{formatInr(inv.paid_paise)}</span>
            </div>
            {inv.due_paise > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span style={{ color: 'var(--red)' }}>Balance Due</span>
                <span className="tabular" style={{ color: 'var(--red)', fontWeight: 700 }}>{formatInr(inv.due_paise)}</span>
              </div>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center', borderTop: '1px dashed var(--border)', paddingTop: 8 }}>
            Internal demo invoice — not a statutory tax filing. Verify drug-licence & GST rules before production use.
          </div>
        </div>
      )}
    </Modal>
  );
}
