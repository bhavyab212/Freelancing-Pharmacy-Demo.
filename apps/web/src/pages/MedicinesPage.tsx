import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Home, ChevronRight, Search, Building2, Pill, Package, ArrowRight } from 'lucide-react';
import { formatInr } from '@sharma/shared';
import { PublicLayout, getMedicineImage } from '../components/PublicLayout';

const CATS = [
  { id: 'all', label: 'All' },
  { id: 'pain-relief', label: 'Pain Relief' },
  { id: 'fever-cold', label: 'Fever & Cold' },
  { id: 'antibiotics', label: 'Antibiotics' },
  { id: 'vitamins', label: 'Vitamins' },
  { id: 'digestive', label: 'Digestive Care' },
  { id: 'skin-care', label: 'Skin Care' },
  { id: 'heart-care', label: 'Heart Care' },
  { id: 'other', label: 'Other' },
];

export function MedicinesPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  const { data, isLoading } = useQuery({
    queryKey: ['public-all-meds', search, category],
    queryFn: async () => {
      const res = await fetch(`/api/v1/public/catalog?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&limit=60`);
      if (!res.ok) throw new Error('Failed to load catalogue');
      return res.json();
    },
  });

  const medicines = data?.medicines ?? [];

  return (
    <PublicLayout>
      <section className="kd-sub-hero">
        <img src="/assets/hero-pharmacy.jpg" alt="" className="kd-sub-hero-bg" aria-hidden="true" />
        <div className="kd-container kd-sub-hero-inner">
          <div>
            <div className="kd-breadcrumb">
              <Link to="/home"><Home size={13} style={{ verticalAlign: 'middle' }} /> Home</Link>
              <ChevronRight size={13} />
              <span>Medicines</span>
            </div>
            <div className="kd-sub-title-row">
              <div className="kd-accent-bar" />
              <h1 className="kd-sub-title">Medicine <span>Catalogue</span></h1>
            </div>
            <p className="kd-sub-lead">Browse all {data?.total ?? 56} listed medicines with manufacturer, strength, pack size, and demo MRP.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', background: '#FFFFFF', borderRadius: 999, padding: '5px 14px', gap: 8, width: 320, maxWidth: '100%' }}>
            <Search size={17} color="#0D7A4A" />
            <input
              className="kd-search-input"
              placeholder="Search medicine or generic..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="kd-section">
        <div className="kd-container" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="tabs">
            {CATS.map((c) => (
              <button key={c.id} type="button" className={`tab-btn ${category === c.id ? 'active' : ''}`} onClick={() => setCategory(c.id)}>
                {c.label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#5D726C' }}>Loading medicines...</div>
          ) : medicines.length === 0 ? (
            <div className="kd-panel" style={{ textAlign: 'center' }}>No medicines found matching “{search}”.</div>
          ) : (
            <div className="kd-med-grid">
              {medicines.map((med: any) => (
                <div key={med.id} className="kd-med-card">
                  <div className="kd-med-visual" style={{ padding: 0, overflow: 'hidden' }}>
                    <span className="kd-listed-badge" style={{ zIndex: 2 }}>• Listed</span>
                    <img src={getMedicineImage(med)} alt={med.name} className="kd-med-photo" />
                  </div>
                  <div>
                    <h3 className="kd-med-title">{med.name}</h3>
                    <div className="kd-med-generic">{med.genericName || med.category}</div>
                  </div>
                  <div className="kd-med-meta">
                    <div className="kd-med-meta-row"><Building2 size={13} color="#0D7A4A" /> Manufacturer: <strong>{med.manufacturer}</strong></div>
                    <div className="kd-med-meta-row"><Pill size={13} color="#0D7A4A" /> Strength: {med.strength || 'Standard'} | {med.dosageForm}</div>
                    <div className="kd-med-meta-row"><Package size={13} color="#0D7A4A" /> Pack Size: {med.packSize} {med.baseUnit}(s)</div>
                  </div>
                  <div className="kd-med-foot">
                    <span className="kd-med-price">{formatInr(med.mrpPaise)}</span>
                    <Link to={`/medicines/${med.id}`} className="kd-arrow-circle" aria-label={`View ${med.name}`}>
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
