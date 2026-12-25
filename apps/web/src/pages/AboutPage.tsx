import React from 'react';
import { Link } from 'react-router-dom';
import {
  Home, ChevronRight, Store, User, FileText, ShieldCheck, Pill, Building2,
  MapPin, Phone, Mail, Calendar, ArrowRight, BookOpen,
} from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';

const PROFILE_ROWS = [
  { icon: Store, label: 'Pharmacy name', value: 'KalDrishti Pharmacy' },
  { icon: User, label: 'Owner / Proprietor', value: 'Mr. Rakesh Sharma (Demo profile)' },
  { icon: FileText, label: 'Registration number', value: 'DEMO-REG-001 (Sample details)' },
  { icon: ShieldCheck, label: 'Licence ID', value: 'DEMO-LIC-001 (Sample details)' },
  { icon: Pill, label: 'Drug licence number', value: 'DEMO-DL-001 (Sample details)' },
  { icon: Building2, label: 'Licensing authority', value: 'Drug Control Department, Uttar Pradesh (Sample details)' },
  { icon: MapPin, label: 'Licensing office address', value: 'Drug Control Office, Hazratganj, Lucknow – 226001 (Sample)' },
  { icon: MapPin, label: 'Shop address', value: 'Shop No. 12, Bakshi Ka Talab, Lucknow, Uttar Pradesh – 226201' },
  { icon: Phone, label: 'Contact number', value: '+91 90800 83202 (Sample details)' },
  { icon: Mail, label: 'Official email', value: 'info@kaldrishti.demo' },
];

export function AboutPage() {
  return (
    <PublicLayout>
      <section className="kd-sub-hero">
        <img src="/assets/hero-pharmacy.jpg" alt="" className="kd-sub-hero-bg" aria-hidden="true" />
        <div className="kd-container kd-sub-hero-inner">
          <div>
            <div className="kd-breadcrumb">
              <Link to="/home"><Home size={13} style={{ verticalAlign: 'middle' }} /> Home</Link>
              <ChevronRight size={13} />
              <span>About</span>
            </div>
            <div className="kd-sub-title-row">
              <div className="kd-accent-bar" />
              <h1 className="kd-sub-title">About KalDrishti <span>Pharmacy</span></h1>
            </div>
            <p className="kd-sub-lead">
              An independent pharmacy information service helping visitors explore medicines listed in our store catalogue.
            </p>
          </div>
          <div className="kd-hero-script" style={{ fontSize: 24 }}>Healthy Today...<br />Happier Tomorrow</div>
        </div>
      </section>

      <section className="kd-section">
        <div className="kd-container" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="kd-panel" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(260px, 0.85fr)', gap: 28, alignItems: 'center' }}>
            <div>
              {PROFILE_ROWS.map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="kd-kv-row">
                    <div className="kd-kv-icon"><Icon size={16} /></div>
                    <strong style={{ color: '#0E231E' }}>{row.label}</strong>
                    <span style={{ color: '#334E47' }}>{row.value}</span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center', borderLeft: '1px solid #E8F1ED', paddingLeft: 20 }}>
              <img
                src="/assets/owner-avatar.jpg"
                alt="Mr. Rakesh Sharma, Proprietor"
                style={{ width: 210, height: 210, borderRadius: '50%', objectFit: 'cover', border: '5px solid #D7EFE3', boxShadow: '0 10px 26px rgba(10,42,34,0.12)' }}
              />
              <div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#0E231E' }}>Mr. Rakesh Sharma</div>
                <div style={{ display: 'inline-block', marginTop: 4, padding: '4px 12px', borderRadius: 999, background: '#E2F5EB', color: '#0B6B40', fontSize: 12.5, fontWeight: 700 }}>
                  Proprietor • Illustrative portrait
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                <Link to="/store-info" className="kd-pill-outline-btn" style={{ textDecoration: 'none' }}>View Store Info →</Link>
                <Link to="/medicines" className="kd-pill-outline-btn" style={{ textDecoration: 'none' }}>Browse Medicines →</Link>
                <Link to="/contact" className="kd-pill-outline-btn" style={{ textDecoration: 'none' }}>Contact Us →</Link>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)', gap: 18 }} className="two-col-split">
            <div className="kd-panel" style={{ background: '#EAF7F1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <MapPin size={30} color="#0D7A4A" />
                <div>
                  <strong style={{ display: 'block', fontSize: 16 }}>Store location:</strong>
                  <span style={{ color: '#2B4C43' }}>Bakshi Ka Talab, Lucknow, UP – 226201</span>
                </div>
              </div>
              <a href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201" target="_blank" rel="noreferrer" className="kd-pill-outline-btn" style={{ textDecoration: 'none' }}>
                View on Google Maps <ArrowRight size={14} />
              </a>
            </div>

            <div className="kd-panel" style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <BookOpen size={26} color="#0D7A4A" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <h2 style={{ margin: '0 0 6px', fontSize: 17 }}>About our pharmacy</h2>
                <p style={{ margin: 0, fontSize: 13.5, color: '#36504A', lineHeight: 1.55 }}>
                  KalDrishti Pharmacy provides public catalogue information about commonly available medicines, including names, categories, manufacturers, and listed MRP. We do not sell medicines online. All licensing identifiers on this page are fictional demo values.
                </p>
              </div>
            </div>
          </div>

          <div className="kd-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 19 }}>Registration &amp; licence details</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#5D726C' }}>Sample / illustrative demonstration records — not a regulatory approval.</p>
              </div>
              <span className="kd-demo-chip">DEMO CREDENTIALS</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
              {[
                { label: 'Registration number', val: 'DEMO-REG-001', icon: FileText },
                { label: 'Drug licence ID', val: 'DEMO-DL-001', icon: ShieldCheck },
                { label: 'Issuing authority', val: 'Drug Control Dept. (Demo)', icon: Building2 },
                { label: 'Licence validity', val: '31 Dec 2028 (Demo)', icon: Calendar },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 12, background: '#F4F9F7', border: '1px solid #E1EFE9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Icon size={18} color="#0D7A4A" />
                      <div>
                        <div style={{ fontSize: 11.5, color: '#5D726C' }}>{item.label}</div>
                        <strong style={{ fontSize: 13.5 }}>{item.val}</strong>
                      </div>
                    </div>
                    <span className="kd-demo-chip">DEMO</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
