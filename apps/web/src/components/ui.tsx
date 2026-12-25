import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-header">
          <h3 className="modal-title">{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal" style={{ width: 32, height: 32 }}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const s = status.toLowerCase();
  let tone: 'green' | 'amber' | 'red' | 'blue' | 'purple' | 'gray' = 'gray';
  let text = label ?? status.replace(/_/g, ' ');

  if (['in_stock', 'paid', 'received', 'approved', 'completed', 'within_limit', 'restocked', 'credit_recorded'].includes(s)) {
    tone = 'green';
  } else if (['low_stock', 'reorder_soon', 'partial', 'in_transit', 'pending', 'expiring_soon', 'acknowledged'].includes(s)) {
    tone = 'amber';
  } else if (['out_of_stock', 'expired', 'due', 'cancelled', 'quarantined', 'discarded', 'credit_due'].includes(s)) {
    tone = 'red';
  } else if (['ordered', 'sent', 'draft'].includes(s)) {
    tone = 'blue';
  } else if (['recalled', 'partially_refunded'].includes(s)) {
    tone = 'purple';
  }

  return (
    <span className={`badge ${tone}`}>
      <span className="badge-dot" />
      <span style={{ textTransform: 'capitalize' }}>{text}</span>
    </span>
  );
}

export function EmptyState({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--muted)' }}>
      <div style={{ fontWeight: 700, color: 'var(--secondary)', fontSize: 14.5 }}>{title}</div>
      {subtitle && <div style={{ fontSize: 12.5, marginTop: 4 }}>{subtitle}</div>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return <div className="form-error" role="alert">{message}</div>;
}

export function KpiCard({
  icon,
  label,
  value,
  meta,
  metaTone,
  tint = 'green',
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  meta?: React.ReactNode;
  metaTone?: 'up' | 'down';
  tint?: 'green' | 'blue' | 'amber' | 'purple' | 'red';
}) {
  return (
    <div className={`kpi-card tint-${tint}`}>
      <div className={`kpi-icon ${tint}`}>{icon}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">{value}</div>
        {meta && <div className={`kpi-meta ${metaTone ?? ''}`}>{meta}</div>}
      </div>
    </div>
  );
}
