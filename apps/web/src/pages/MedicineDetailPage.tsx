import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Home, ChevronRight, ArrowLeft, CheckCircle2, Tag, Info, ClipboardList,
} from 'lucide-react';
import { formatInr } from '@sharma/shared';
import { PublicLayout, getMedicineImage } from '../components/PublicLayout';
import { formatDateIst } from '../lib/api';

export function MedicineDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-med-detail', id],
    queryFn: async () => {
      const res = await fetch(`/api/v1/public/catalog/${encodeURIComponent(id ?? '')}`);
      if (!res.ok) throw new Error('Medicine not found');
      return res.json();
    },
    enabled: Boolean(id),
  });

  const med = data?.medicine;

  return (
    <PublicLayout>
      <section className="kd-sub-hero">
        <img src="/assets/hero-pharmacy.jpg" alt="" className="kd-sub-hero-bg" aria-hidden="true" />
        <div className="kd-container kd-sub-hero-inner">
          <div>
            <div className="kd-breadcrumb">
              <Link to="/home"><Home size={13} style={{ verticalAlign: 'middle' }} /> Home</Link>
              <ChevronRight size={13} />
              <Link to="/medicines">Medicines</Link>
              <ChevronRight size={13} />
              <span>{med?.name ?? 'Details'}</span>
            </div>
            <div className="kd-sub-title-row">
              <div className="kd-accent-bar" />
              <h1 className="kd-sub-title">KalDrishti <span>Pharmacy</span></h1>
            </div>
            <p className="kd-sub-lead">Search. Discover. Learn about medicines from our verified catalogue.</p>
          </div>
          <div className="kd-hero-script" style={{ fontSize: 24 }}>Healthy Today...<br />Happier Tomorrow</div>
        </div>
      </section>

      <section className="kd-section">
        <div className="kd-container">
          {isLoading && <div className="kd-panel">Loading medicine details...</div>}
          {error && (
            <div className="kd-panel">
              <strong>Medicine not found.</strong>
              <div style={{ marginTop: 10 }}>
                <Link to="/medicines" className="kd-pill-outline-btn" style={{ textDecoration: 'none' }}>
                  <ArrowLeft size={14} /> Back to medicines
                </Link>
              </div>
            </div>
          )}

          {med && (
            <div className="kd-panel" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1.05fr) minmax(220px, 0.9fr) minmax(280px, 1.25fr)', gap: 24, alignItems: 'start' }} className="two-col-split">
                <div>
                  <img
                    src={getMedicineImage(med)}
                    alt={med.name}
                    style={{ width: '100%', height: 260, objectFit: 'cover', borderRadius: 16, border: '1px solid #DFECE6', boxShadow: '0 8px 22px rgba(10,42,34,0.08)' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 30, fontWeight: 900, color: '#0E231E' }}>{med.name}</h2>
                    <div style={{ fontSize: 18, color: '#36504A', marginTop: 2 }}>{med.genericName}</div>
                    <div style={{ fontSize: 13.5, color: '#5D726C', marginTop: 6 }}>Manufacturer: <strong>{med.manufacturer}</strong></div>
                  </div>

                  <div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 999, background: '#0D7A4A', color: '#FFFFFF', fontWeight: 700, fontSize: 13.5 }}>
                      <CheckCircle2 size={16} /> Listed in catalogue
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 14, background: '#EAF7F1', border: '1px solid #CBEAD9' }}>
                    <Tag size={24} color="#0D7A4A" />
                    <div>
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#0E231E' }}>MRP (demo): {formatInr(med.mrpPaise)}</div>
                      <div style={{ fontSize: 12.5, color: '#4B635D' }}>per pack of {med.packSize} {med.baseUnit}(s)</div>
                    </div>
                  </div>
                </div>

                <div style={{ border: '1px solid #CFE3DA', borderRadius: 14, overflow: 'hidden' }}>
                  <div style={{ background: '#E9F6F0', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, color: '#0E231E' }}>
                    <ClipboardList size={18} color="#0D7A4A" /> Product Information (Catalogue Record – DEMO)
                  </div>
                  <table className="kd-spec-table">
                    <tbody>
                      <tr><td><strong>Brand name</strong></td><td>{med.name}</td></tr>
                      <tr><td><strong>Generic name</strong></td><td>{med.genericName}</td></tr>
                      <tr><td><strong>Manufacturer</strong></td><td>{med.manufacturer}</td></tr>
                      <tr><td><strong>Composition</strong></td><td>{med.genericName}</td></tr>
                      <tr><td><strong>Strength</strong></td><td>{med.strength}</td></tr>
                      <tr><td><strong>Dosage form</strong></td><td>{med.dosageForm}</td></tr>
                      <tr><td><strong>Pack size</strong></td><td>{med.packSize} {med.baseUnit}(s)</td></tr>
                      <tr><td><strong>MRP (demo)</strong></td><td>{formatInr(med.mrpPaise)} per {med.saleUnit}</td></tr>
                      <tr><td><strong>Batch no. (sample)</strong></td><td>{med.batchRef}</td></tr>
                      <tr><td><strong>Storage notes</strong></td><td>{med.storageNotes}</td></tr>
                      <tr><td><strong>Source</strong></td><td>Store catalogue database</td></tr>
                      <tr><td><strong>Last updated</strong></td><td>{formatDateIst(med.updatedAt)}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 12, borderTop: '1px solid #E8F1ED' }}>
                <Link to="/medicines" className="kd-pill-outline-btn" style={{ textDecoration: 'none' }}>
                  <ArrowLeft size={14} /> Back to medicines
                </Link>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 999, background: '#EAF7F1', color: '#2B4C43', fontSize: 12.5 }}>
                  <Info size={15} color="#0D7A4A" /> Listed in catalogue does not mean currently in stock. Not medical advice.
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
