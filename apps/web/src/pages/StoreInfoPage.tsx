import React from 'react';
import { Link } from 'react-router-dom';
import {
  Home, ChevronRight, Store, MapPin, Phone, Mail, Clock, ShieldCheck,
  FileText, ArrowRight, Building2, Calendar,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';

export function StoreInfoPage() {
  return (
    <PublicLayout>
      <section className="kd-sub-hero">
        <img src="/assets/hero-pharmacy.jpg" alt="" className="kd-sub-hero-bg" aria-hidden="true" />
        <div className="kd-container kd-sub-hero-inner">
          <div>
            <div className="kd-breadcrumb">
              <Link to="/home"><Home size={13} style={{ verticalAlign: 'middle' }} /> Home</Link>
              <ChevronRight size={13} />
              <span>Store Info</span>
            </div>
            <div className="kd-sub-title-row">
              <div className="kd-accent-bar" />
              <h1 className="kd-sub-title">Store <span>Information</span></h1>
            </div>
            <p className="kd-sub-lead">Operational details, opening hours, location, and demo credentials of KalDrishti Pharmacy.</p>
          </div>
          <div className="kd-hero-script" style={{ fontSize: 24 }}>Healthy Today...<br />Happier Tomorrow</div>
        </div>
      </section>

      <section className="kd-section">
        <div className="kd-container" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 1.35fr)', gap: 18 }} className="two-col-split">
            <div className="kd-panel" style={{ padding: 0, overflow: 'hidden' }}>
              <img src="/assets/store-photo.jpg" alt="Pharmacy storefront" style={{ width: '100%', height: '100%', minHeight: 260, objectFit: 'cover', display: 'block' }} />
            </div>

            <div className="kd-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Store size={28} color="#0D7A4A" />
                  <div>
                    <h2 style={{ margin: 0, fontSize: 21 }}>KalDrishti Pharmacy</h2>
                    <span className="kd-demo-chip" style={{ background: '#E2F5EB', color: '#0B6B40' }}>DEMO STORE (ILLUSTRATIVE)</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, fontSize: 13.5 }}><MapPin size={17} color="#0D7A4A" style={{ flexShrink: 0 }} /> <span><strong>Store Address:</strong> Shop No. 12, Bakshi Ka Talab, Lucknow, Uttar Pradesh – 226201</span></div>
                <div style={{ display: 'flex', gap: 8, fontSize: 13.5 }}><Phone size={17} color="#0D7A4A" /> <span><strong>Contact:</strong> +91 90800 83202</span></div>
                <div style={{ display: 'flex', gap: 8, fontSize: 13.5 }}><Mail size={17} color="#0D7A4A" /> <span><strong>Official Email:</strong> info@kaldrishti.demo</span></div>
                <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
                  <a href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201" target="_blank" rel="noreferrer" className="kd-admin-btn" style={{ height: 36 }}>
                    <MapPin size={14} /> Get Directions →
                  </a>
                  <Link to="/contact" className="kd-pill-outline-btn" style={{ textDecoration: 'none', height: 36 }}>
                    <Mail size={14} /> Contact →
                  </Link>
                </div>
              </div>

              <div style={{ borderLeft: '1px solid #E8F1ED', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontSize: 17 }}>
                  <Clock size={18} color="#0D7A4A" /> Opening Hours
                </h3>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: '#F4F9F7', fontSize: 13 }}>
                  <strong>Monday – Saturday</strong>
                  <span>9:00 AM – 9:00 PM</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: '#F4F9F7', fontSize: 13 }}>
                  <strong>Sunday</strong>
                  <span>10:00 AM – 8:00 PM</span>
                </div>
                <div style={{ fontSize: 12, color: '#4B635D', background: '#EAF7F1', padding: '9px 11px', borderRadius: 9 }}>
                  Store timings are for operational reference only (demo data).
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(260px, 0.9fr)', gap: 18 }} className="two-col-split">
            <div className="kd-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={19} color="#0D7A4A" /> Registration and licence record • Demo data
                </h2>
                <span className="kd-demo-chip" style={{ background: '#E2F5EB', color: '#0B6B40' }}>DEMO CREDENTIALS – NOT A REGULATORY APPROVAL</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
                {[
                  { icon: Store, k: 'Shop name', v: 'KalDrishti Pharmacy' },
                  { icon: Building2, k: 'Proprietor', v: 'Rakesh Sharma (Demo)' },
                  { icon: FileText, k: 'Registration no.', v: 'DEMO-REG-001' },
                  { icon: ShieldCheck, k: 'Drug licence ID', v: 'DEMO-DL-001' },
                  { icon: Building2, k: 'Issuing authority', v: 'Drug Control Dept. (Demo)' },
                  { icon: Calendar, k: 'Validity', v: '31 Dec 2028 (Demo)' },
                ].map((r) => {
                  const Icon = r.icon;
                  return (
                    <div key={r.k} style={{ display: 'flex', gap: 10, padding: '10px 12px', borderRadius: 10, background: '#F6FBF9', border: '1px solid #E2EFE9' }}>
                      <Icon size={17} color="#0D7A4A" style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <div style={{ fontSize: 11.5, color: '#5D726C' }}>{r.k}</div>
                        <strong style={{ fontSize: 13 }}>{r.v}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="kd-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 7 }}>
                <MapPin size={17} color="#0D7A4A" /> Example location, not verified
              </strong>
              <div className="kd-map-mock">
                <MapPin size={30} color="#0D7A4A" />
                <div style={{ padding: '6px 14px', borderRadius: 999, background: '#FFFFFF', fontWeight: 700, fontSize: 13, boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
                  Example Map Preview (Illustrative Only)
                </div>
                <a href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201" target="_blank" rel="noreferrer" className="kd-admin-btn" style={{ height: 34, fontSize: 12.5 }}>
                  View Map Directions <ArrowRight size={14} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
