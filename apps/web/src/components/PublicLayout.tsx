import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Home, Info, Pill, Store, Mail, MapPin, ShieldCheck, LayoutDashboard,
  Phone, Youtube, Instagram, Send, Facebook,
} from 'lucide-react';
import '../styles/landing.css';

export function KdLogo({ light = false }: { light?: boolean }) {
  return (
    <div className="kd-logo">
      <svg width="36" height="36" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <rect x="14" y="3" width="12" height="34" rx="3" fill={light ? '#18A866' : '#0D7A4A'} />
        <rect x="3" y="14" width="34" height="12" rx="3" fill={light ? '#18A866' : '#0D7A4A'} />
        <path d="M10 26C16 26 24 20 27 11C21 12 13 17 10 26Z" fill="#52E5A1" />
        <rect x="20" y="21" width="14" height="7" rx="3.5" transform="rotate(-38 20 21)" fill="#FFFFFF" stroke="#0B5F3B" strokeWidth="1" />
      </svg>
      <div className="kd-logo-text">
        <span className="kd-logo-top" style={light ? { color: '#FFFFFF' } : undefined}>KalDrishti</span>
        <span className="kd-logo-bot" style={light ? { color: '#4EE29B' } : undefined}>Pharmacy</span>
      </div>
    </div>
  );
}

export function getMedicineImage(med: { name: string; dosageForm?: string; publicCategory?: string; category?: string }): string {
  const n = med.name.toLowerCase();
  if (n.includes('dolo') || n.includes('paracetamol') || n.includes('crocin') || n.includes('ibuprofen')) return '/assets/med-dolo.jpg';
  if (n.includes('amoxicillin') || n.includes('azithromycin') || n.includes('cefixime') || n.includes('cipro')) return '/assets/med-amox.jpg';
  if (n.includes('cetirizine') || n.includes('levocetirizine') || n.includes('allegra')) return '/assets/med-cetirizine.jpg';
  if (n.includes('pantoprazole') || n.includes('omeprazole') || n.includes('rabeprazole') || n.includes('atorvastatin')) return '/assets/med-panto.jpg';
  if ((med.dosageForm ?? '').toLowerCase().includes('syrup') || n.includes('syrup') || n.includes('drops')) return '/assets/edu-label.jpg';
  if (med.publicCategory === 'vitamins') return '/assets/about-pills.jpg';
  if (med.publicCategory === 'antibiotics') return '/assets/med-amox.jpg';
  if (med.publicCategory === 'heart-care' || med.publicCategory === 'digestive') return '/assets/med-panto.jpg';
  if (med.publicCategory === 'fever-cold') return '/assets/med-cetirizine.jpg';
  if (med.publicCategory === 'pain-relief') return '/assets/med-dolo.jpg';
  return '/assets/edu-generic.jpg';
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="kd-page">
      <header className="kd-header">
        <div className="kd-container kd-header-inner">
          <Link to="/home" aria-label="KalDrishti Pharmacy Home">
            <KdLogo />
          </Link>

          <nav className="kd-nav" aria-label="Primary navigation">
            <NavLink to="/home" className={({ isActive }) => `kd-nav-link ${isActive ? 'active' : ''}`}>
              <Home size={14} /> Home
            </NavLink>
            <NavLink to="/about" className={({ isActive }) => `kd-nav-link ${isActive ? 'active' : ''}`}>
              <Info size={14} /> About
            </NavLink>
            <NavLink to="/medicines" className={({ isActive }) => `kd-nav-link ${isActive ? 'active' : ''}`}>
              <Pill size={14} /> Medicines
            </NavLink>
            <NavLink to="/store-info" className={({ isActive }) => `kd-nav-link ${isActive ? 'active' : ''}`}>
              <Store size={14} /> Store Info
            </NavLink>
            <NavLink to="/contact" className={({ isActive }) => `kd-nav-link ${isActive ? 'active' : ''}`}>
              <Mail size={14} /> Contact
            </NavLink>
          </nav>

          <div className="kd-header-right">
            <a href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201" target="_blank" rel="noreferrer" className="kd-info-pill" style={{ textDecoration: 'none' }}>
              <MapPin size={15} color="#0D7A4A" />
              <div>
                <strong>Bakshi Ka Talab, Lucknow</strong>
                <span>View on Google Maps →</span>
              </div>
            </a>
            <div className="kd-info-pill">
              <ShieldCheck size={16} color="#0D7A4A" />
              <div>
                <span style={{ color: '#5A716A', fontWeight: 500, fontSize: 10.5 }}>Reg. No.</span>
                <strong>DEMO-001</strong>
              </div>
            </div>
            <Link to="/admin" className="kd-admin-btn">
              <LayoutDashboard size={15} /> View Admin
            </Link>
          </div>
        </div>
      </header>

      <main style={{ flex: 1 }}>{children}</main>

      <footer className="kd-footer">
        <div className="kd-container">
          <div className="kd-footer-grid">
            <div>
              <KdLogo light />
              <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(227,242,236,0.82)', maxWidth: 250 }}>
                A trusted local pharmacy store providing public catalogue information and availability details (DEMO).
              </div>
            </div>
            <div>
              <h4>Contact Us</h4>
              <div className="kd-footer-link"><Phone size={14} color="#4EE29B" /> +91 90800 83202 (Demo)</div>
              <div className="kd-footer-link"><Mail size={14} color="#4EE29B" /> info@kaldrishti.demo</div>
              <div className="kd-footer-link"><MapPin size={14} color="#4EE29B" /> Bakshi Ka Talab, Lucknow, UP – 226201</div>
            </div>
            <div>
              <h4>Useful Links</h4>
              <Link to="/about" className="kd-footer-link">› About Us</Link>
              <Link to="/medicines" className="kd-footer-link">› Browse Medicines</Link>
              <Link to="/store-info" className="kd-footer-link">› Store Information</Link>
              <Link to="/contact" className="kd-footer-link">› Contact &amp; Enquiry</Link>
              <Link to="/admin" className="kd-footer-link">› Admin Portal</Link>
            </div>
            <div>
              <h4>Follow Us</h4>
              <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
                <Youtube size={18} color="#E3F2EC" />
                <Instagram size={18} color="#E3F2EC" />
                <Send size={18} color="#E3F2EC" />
                <Facebook size={18} color="#E3F2EC" />
              </div>
              <svg width="160" height="36" viewBox="0 0 160 36" fill="none" aria-hidden="true">
                <path d="M0 19H58L66 8L76 29L86 12L94 19H122" stroke="#46DF9B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.85" />
                <path d="M135 25C135 25 123 18 123 11.5C123 8.5 125.5 6 128.5 6C131 6 133.5 7.5 135 10C136.5 7.5 139 6 141.5 6C144.5 6 147 8.5 147 11.5C147 18 135 25 135 25Z" stroke="#46DF9B" strokeWidth="2" />
              </svg>
            </div>
          </div>
          <div className="kd-footer-bottom">
            <span>© 2026 KalDrishti Pharmacy. Public catalogue information only • Demo data.</span>
            <span>A Trusted Pharmacy for a Healthier Community</span>
            <span>Last Updated: 25 Dec 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
