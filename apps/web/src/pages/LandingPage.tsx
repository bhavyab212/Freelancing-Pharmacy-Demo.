import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Home, Info, Pill, Store, Mail, MapPin, ShieldCheck, Search, ArrowRight,
  Building2, FileCheck2, Compass, HeartPulse, Shield, Sparkles, Droplets,
  Thermometer, Flame, Package, HelpCircle, ChevronRight, Plus, Minus,
  Phone, LayoutDashboard, Youtube, Instagram, Send, Facebook,
} from 'lucide-react';
import { formatInr } from '@sharma/shared';
import { Modal } from '../components/ui';
import { CategoryArtwork } from '../components/CategoryArtwork';
import '../styles/landing.css';

const CATEGORIES = [
  { id: 'pain-relief', label: 'Pain Relief', bg: '#FBECEF', color: '#E13D52', icon: Flame },
  { id: 'fever-cold', label: 'Fever & Cold', bg: '#EBF4FE', color: '#2471C8', icon: Thermometer },
  { id: 'antibiotics', label: 'Antibiotics', bg: '#E5F7EF', color: '#0E8F56', icon: Shield },
  { id: 'vitamins', label: 'Vitamins & Supplements', bg: '#FDF4E3', color: '#C87E0E', icon: Sparkles },
  { id: 'digestive', label: 'Digestive Care', bg: '#FCEEEB', color: '#D45746', icon: Package },
  { id: 'skin-care', label: 'Skin Care', bg: '#EAF3FD', color: '#2A7CD2', icon: Droplets },
  { id: 'heart-care', label: 'Heart Care', bg: '#FCEAF0', color: '#D6385C', icon: HeartPulse },
  { id: 'other', label: 'Other Medicines', bg: '#EEF0FA', color: '#5D6BCE', icon: Pill },
];

const BOX_COLORS = ['#1D68B8', '#158268', '#7B3FA0', '#B83358'];

function getMedicineImage(med: { name: string; dosageForm?: string; publicCategory?: string }): string {
  const n = med.name.toLowerCase();
  if (n.includes('dolo') || n.includes('paracetamol') || n.includes('crocin') || n.includes('ibuprofen')) return '/assets/med-dolo.jpg';
  if (n.includes('amoxicillin') || n.includes('azithromycin') || n.includes('cefixime') || n.includes('cipro')) return '/assets/med-amox.jpg';
  if (n.includes('cetirizine') || n.includes('levocetirizine') || n.includes('allegra')) return '/assets/med-cetirizine.jpg';
  if (n.includes('pantoprazole') || n.includes('omeprazole') || n.includes('rabeprazole') || n.includes('atorvastatin')) return '/assets/med-panto.jpg';
  if ((med.dosageForm ?? '').toLowerCase().includes('syrup') || n.includes('syrup') || n.includes('drops')) return '/assets/edu-label.jpg';
  if (med.publicCategory === 'vitamins') return '/assets/about-pills.jpg';
  if (med.publicCategory === 'antibiotics') return '/assets/med-amox.jpg';
  if (med.publicCategory === 'heart-care') return '/assets/med-panto.jpg';
  if (med.publicCategory === 'digestive') return '/assets/med-panto.jpg';
  if (med.publicCategory === 'fever-cold') return '/assets/med-cetirizine.jpg';
  if (med.publicCategory === 'pain-relief') return '/assets/med-dolo.jpg';
  return '/assets/edu-generic.jpg';
}

const FAQS = [
  {
    q: 'What is the difference between generic and branded medicines?',
    a: 'Generic medicines contain the same active pharmaceutical ingredient, strength, and dosage form as branded medicines. Consult a qualified doctor or pharmacist before switching any prescribed medicine.',
  },
  {
    q: 'Is this website for purchasing medicines?',
    a: 'No. This public catalogue helps visitors explore listed medicines, strengths, manufacturers, and store information. For dispensing and guidance, please visit KalDrishti Pharmacy directly with a valid prescription where required.',
  },
  {
    q: 'How can I check the expiry date of a medicine?',
    a: 'Always check the printed EXP date on the outer carton and blister strip before use. Never consume medicines past their expiry date or with damaged packaging.',
  },
];

const ARTICLES = [
  {
    title: "Generic vs Brand\nWhat's the Difference?",
    img: '/assets/edu-generic.jpg',
    body: 'Both generic and branded medicines contain the same active ingredient and undergo quality standards. Branded medicines are marketed under a trademark name, while generics are typically labeled by their chemical composition. Always consult a licensed pharmacist or doctor before making substitutions.',
  },
  {
    title: 'How to Read a\nMedicine Label?',
    img: '/assets/edu-label.jpg',
    body: 'Look for four key sections on every medicine strip: (1) Active ingredient & strength, (2) Batch number & manufacturing/expiry dates, (3) Storage instructions (e.g., store below 25°C), and (4) Prescription requirement symbol (Rx).',
  },
  {
    title: 'Medicine Safety\nTips for Everyone',
    img: '/assets/about-pills.jpg',
    body: 'Store medicines away from direct sunlight, heat, and moisture—never in damp bathroom cabinets. Keep all medications out of reach of children, avoid sharing prescriptions, and safely dispose of expired medicines.',
  },
];

function KdLogo({ light = false }: { light?: boolean }) {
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

export function LandingPage() {
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeCategory, setActiveCategory] = useState('all');
  const [showAllMeds, setShowAllMeds] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [selectedMed, setSelectedMed] = useState<any | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<typeof ARTICLES[0] | null>(null);

  const { data: liveSuggest } = useQuery({
    queryKey: ['public-suggest', searchInput.trim()],
    queryFn: async () => {
      const res = await fetch(`/api/v1/public/catalog?search=${encodeURIComponent(searchInput.trim())}&limit=6`);
      if (!res.ok) return { medicines: [] };
      return res.json();
    },
    enabled: searchInput.trim().length >= 1,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['public-catalog', searchQuery, activeCategory, showAllMeds],
    queryFn: async () => {
      const res = await fetch(
        `/api/v1/public/catalog?search=${encodeURIComponent(searchQuery)}&category=${encodeURIComponent(activeCategory)}&limit=${showAllMeds ? 60 : 8}`
      );
      if (!res.ok) throw new Error('Failed to load catalogue');
      return res.json();
    },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    document.getElementById('medicines')?.scrollIntoView({ behavior: 'smooth' });
  };

  const medicines = data?.medicines ?? [];

  return (
    <div className="kd-page" id="home">
      {/* Sticky Top Navbar */}
      <header className="kd-header">
        <div className="kd-container kd-header-inner">
          <a href="#home" aria-label="KalDrishti Pharmacy Home">
            <KdLogo />
          </a>

          <nav className="kd-nav" aria-label="Primary navigation">
            <Link to="/home" className="kd-nav-link active"><Home size={14} /> Home</Link>
            <Link to="/about" className="kd-nav-link"><Info size={14} /> About</Link>
            <Link to="/medicines" className="kd-nav-link"><Pill size={14} /> Medicines</Link>
            <Link to="/store-info" className="kd-nav-link"><Store size={14} /> Store Info</Link>
            <Link to="/contact" className="kd-nav-link"><Mail size={14} /> Contact</Link>
          </nav>

          <div className="kd-header-right">
            <div className="kd-info-pill">
              <MapPin size={15} color="#0D7A4A" />
              <div>
                <strong>Bakshi Ka Talab, Lucknow</strong>
                <span>View on Google Maps →</span>
              </div>
            </div>
            <div className="kd-info-pill">
              <ShieldCheck size={16} color="#0D7A4A" />
              <div>
                <span style={{ color: '#5A716A', fontWeight: 500, fontSize: 10.5 }}>FSDA Reg. No.</span>
                <strong>838</strong>
              </div>
            </div>
            <Link to="/admin" className="kd-admin-btn">
              <LayoutDashboard size={15} /> View Admin
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="kd-hero">
        <img src="/assets/hero-pharmacy.jpg" alt="" className="kd-hero-bg" aria-hidden="true" />
        <div className="kd-hero-overlay" />
        <div className="kd-container" style={{ position: 'relative' }}>
          <div className="kd-hero-inner">
            <div>
              <div className="kd-hero-eyebrow">Your Health, Our Priority</div>
              <h1 className="kd-hero-title">
                KalDrishti
                <span>Pharmacy</span>
              </h1>
              <p className="kd-hero-sub">
                Search. Discover. Learn about medicines from our verified catalogue.
              </p>
            </div>
            <div />
            <div className="kd-hero-script">
              Healthy Today...<br />Happier Tomorrow
            </div>
          </div>

          <div className="kd-hero-search-row">
            <img src="/assets/chars-left.png" alt="" className="kd-hero-char" aria-hidden="true" />

            <form onSubmit={handleSearch} className="kd-hero-pill-search" role="search">
              <Search size={20} color="#0D7A4A" style={{ flexShrink: 0 }} />
              <input
                className="kd-search-input"
                placeholder="Search for any medicine... (e.g. Paracetamol, Amoxicillin)"
                aria-label="Search Medicines"
                value={searchInput}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setSearchQuery(e.target.value.trim());
                }}
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => { setSearchInput(''); setSearchQuery(''); }}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B', fontSize: 17, padding: '0 4px' }}
                >
                  ×
                </button>
              )}
              <button type="submit" className="kd-search-btn" style={{ height: 42, padding: '0 22px', fontSize: 14.5 }}>
                Search <ArrowRight size={15} />
              </button>

              {searchFocused && searchInput.trim().length >= 1 && (
                <div className="kd-search-dropdown">
                  {(liveSuggest?.medicines ?? []).length === 0 ? (
                    <div style={{ padding: '10px 12px', fontSize: 13, color: '#64748B' }}>No medicines found for “{searchInput}”.</div>
                  ) : (liveSuggest?.medicines ?? []).map((m: any) => (
                    <button
                      key={m.id}
                      type="button"
                      className="kd-search-result"
                      onMouseDown={() => {
                        setSelectedMed(m);
                        setSearchFocused(false);
                      }}
                    >
                      <img src={getMedicineImage(m)} alt="" className="kd-search-thumb" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: '#0E231E' }}>{m.name}</div>
                        <div style={{ fontSize: 11.5, color: '#5F756F' }}>{m.genericName || m.category} · {m.manufacturer}</div>
                      </div>
                      <strong style={{ color: '#0D7A4A', fontSize: 13 }}>{formatInr(m.mrpPaise)}</strong>
                    </button>
                  ))}
                </div>
              )}
            </form>

            <img src="/assets/chars-right.png" alt="" className="kd-hero-char" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* Floating Store Info Bar */}
      <div className="kd-container kd-store-strip-wrap" id="pharmacy-info">
        <div className="kd-store-strip">
          <div className="kd-strip-item">
            <div className="kd-strip-icon-solid" style={{ background: '#E4F7EE' }}>
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M4 9.5L6.5 4.5H21.5L24 9.5C24 11.43 22.43 13 20.5 13C19.2 13 18.06 12.29 17.46 11.24C16.86 12.29 15.72 13 14.42 13C13.12 13 11.98 12.29 11.38 11.24C10.78 12.29 9.64 13 8.34 13C6.41 13 4 11.43 4 9.5Z" fill="#0D7A4A" />
                <path d="M6 14.5H22V23C22 23.55 21.55 24 21 24H16.5V18.5H11.5V24H7C6.45 24 6 23.55 6 23V14.5Z" fill="#0D7A4A" />
              </svg>
            </div>
            <div>
              <div className="kd-strip-label" style={{ color: '#0B6B40', fontWeight: 600 }}>Store Name</div>
              <div className="kd-strip-value">KalDrishti Pharmacy</div>
            </div>
          </div>
          <div className="kd-strip-item">
            <div className="kd-strip-icon-solid" style={{ background: '#E8F2FE' }}>
              <svg width="24" height="24" viewBox="0 0 26 26" fill="none" aria-hidden="true">
                <path d="M13 2C8.58 2 5 5.58 5 10C5 15.5 13 24 13 24C13 24 21 15.5 21 10C21 5.58 17.42 2 13 2ZM13 13C11.34 13 10 11.66 10 10C10 8.34 11.34 7 13 7C14.66 7 16 8.34 16 10C16 11.66 14.66 13 13 13Z" fill="#2563EB" />
              </svg>
            </div>
            <div>
              <div className="kd-strip-label" style={{ color: '#1D4ED8', fontWeight: 600 }}>Address</div>
              <div className="kd-strip-value">Bakshi Ka Talab, Lucknow, UP – 226201</div>
            </div>
          </div>
          <div className="kd-strip-item">
            <div className="kd-strip-icon-solid" style={{ background: '#FEF3DC' }}>
              <svg width="24" height="24" viewBox="0 0 26 26" fill="none" aria-hidden="true">
                <path d="M7 2H15.5L21 7.5V22C21 23.1 20.1 24 19 24H7C5.9 24 5 23.1 5 22V4C5 2.9 5.9 2 7 2Z" fill="#D97706" />
                <rect x="8.5" y="10" width="9" height="2" rx="1" fill="#FFFFFF" />
                <rect x="8.5" y="14" width="9" height="2" rx="1" fill="#FFFFFF" />
                <rect x="8.5" y="18" width="6" height="2" rx="1" fill="#FFFFFF" />
              </svg>
            </div>
            <div>
              <div className="kd-strip-label" style={{ color: '#B45309', fontWeight: 600 }}>Registration No.</div>
              <div className="kd-strip-value">838</div>
            </div>
          </div>
          <div className="kd-strip-item">
            <div className="kd-strip-icon-solid" style={{ background: '#F1ECFE' }}>
              <svg width="24" height="24" viewBox="0 0 26 26" fill="none" aria-hidden="true">
                <path d="M13 2L22 5.5V12.5C22 18.2 18.1 22.7 13 24.5C7.9 22.7 4 18.2 4 12.5V5.5L13 2Z" fill="#7C3AED" />
                <path d="M9.5 13L12 15.5L17 10.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div>
              <div className="kd-strip-label" style={{ color: '#6D28D9', fontWeight: 600 }}>License No.</div>
              <div className="kd-strip-value">DL-1234/2026</div>
            </div>
          </div>
          <div className="kd-strip-item">
            <a
              href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201"
              target="_blank"
              rel="noreferrer"
              style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}
            >
              <div className="kd-strip-icon-solid" style={{ background: '#FDECEC' }}>
                <svg width="24" height="24" viewBox="0 0 26 26" fill="none" aria-hidden="true">
                  <path d="M13 2C8.6 2 5 5.6 5 10C5 16 13 24 13 24C13 24 21 16 21 10C21 5.6 17.4 2 13 2Z" fill="#EA4335" />
                  <path d="M13 2C17.4 2 21 5.6 21 10C21 11.4 20.5 12.9 19.7 14.3L13 10V2Z" fill="#4285F4" />
                  <path d="M5 10C5 11.6 5.6 13.3 6.5 15L13 10H5Z" fill="#FBBC04" />
                  <path d="M6.5 15C8.5 18.5 13 24 13 24C13 24 17.8 18.1 19.7 14.3L13 10L6.5 15Z" fill="#34A853" />
                  <circle cx="13" cy="10" r="3.6" fill="#FFFFFF" />
                </svg>
              </div>
              <div>
                <div className="kd-strip-label" style={{ color: '#BE123C', fontWeight: 600 }}>Google Location</div>
                <div className="kd-strip-value" style={{ color: '#0D7A4A' }}>View on Maps →</div>
              </div>
            </a>
          </div>
        </div>
      </div>

      {/* Browse by Category */}
      <section className="kd-section">
        <div className="kd-container">
          <div className="kd-section-head">
            <div className="kd-section-title-wrap">
              <div className="kd-accent-bar" />
              <div>
                <h2 className="kd-section-title">Browse by Category</h2>
                <p className="kd-section-sub">Find medicines across different health categories</p>
              </div>
            </div>
            <button
              type="button"
              className="kd-pill-outline-btn"
              onClick={() => { setActiveCategory('all'); setSearchQuery(''); setSearchInput(''); setShowAllMeds(true); }}
            >
              View All Categories →
            </button>
          </div>

          <div className="kd-cat-grid">
            {CATEGORIES.map((c) => {
              const isActive = activeCategory === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`kd-cat-card ${isActive ? 'active' : ''}`}
                  style={{ background: c.bg }}
                  onClick={() => {
                    setActiveCategory(isActive ? 'all' : c.id);
                    document.getElementById('medicines')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <CategoryArtwork id={c.id} />
                  <span className="kd-cat-label">{c.label}</span>
                </button>
              );
            })}
          </div>

          <div className="kd-trust-bar">
            <div className="kd-trust-item">
              <ShieldCheck size={20} color="#46DF9B" />
              <span>As per FSDA Rules, <strong>838</strong> &nbsp;|&nbsp; Trusted &amp; Licensed Pharmacy</span>
            </div>
            <div className="kd-trust-divider" />
            <div className="kd-trust-item">
              <HeartPulse size={20} color="#46DF9B" />
              <span>Your Health is in Safe Hands</span>
            </div>
            <svg width="110" height="26" viewBox="0 0 110 26" fill="none" aria-hidden="true">
              <path d="M0 14H40L47 5L55 22L63 9L69 14H92" stroke="#46DF9B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="99" cy="14" r="5" stroke="#46DF9B" strokeWidth="2" />
            </svg>
          </div>
        </div>
      </section>

      {/* Available Medicines */}
      <section className="kd-section" id="medicines">
        <div className="kd-container">
          <div className="kd-section-head">
            <div className="kd-section-title-wrap">
              <div className="kd-accent-bar" />
              <div>
                <h2 className="kd-section-title">
                  Available Medicines
                  {activeCategory !== 'all' && (
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#0D7A4A', marginLeft: 10 }}>
                      · Filtered ({CATEGORIES.find((x) => x.id === activeCategory)?.label})
                    </span>
                  )}
                </h2>
                <p className="kd-section-sub">Explore our medicine catalogue with complete details</p>
              </div>
            </div>
            <button
              type="button"
              className="kd-pill-outline-btn"
              onClick={() => setShowAllMeds((v) => !v)}
            >
              {showAllMeds ? 'Show Featured (8)' : `View All Medicines (${data?.total ?? 56}) →`}
            </button>
          </div>

          {isLoading ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#5D726C' }}>Loading medicine catalogue...</div>
          ) : medicines.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', background: '#fff', borderRadius: 16, border: '1px solid #DFECE6' }}>
              <strong>No medicines matched your search.</strong>
              <div style={{ marginTop: 8 }}>
                <button type="button" className="kd-pill-outline-btn" onClick={() => { setSearchInput(''); setSearchQuery(''); setActiveCategory('all'); }}>
                  Reset Filters
                </button>
              </div>
            </div>
          ) : (
            <div className="kd-med-grid">
              {medicines.map((med: any) => {
                const productPhoto = getMedicineImage(med);
                return (
                <div key={med.id} className="kd-med-card">
                  <div className="kd-med-visual" style={{ padding: 0, overflow: 'hidden' }}>
                    <span className="kd-listed-badge" style={{ zIndex: 2 }}>• Listed</span>
                    <img src={productPhoto} alt={med.name} className="kd-med-photo" />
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
                    <Link to={`/medicines/${med.id}`} className="kd-arrow-circle" aria-label={`View details for ${med.name}`}>
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* About & Quick Information */}
      <section className="kd-section" id="about">
        <div className="kd-container kd-about-split">
          <div className="kd-about-card">
            <div>
              <h2>About KalDrishti Pharmacy</h2>
              <p>
                KalDrishti Pharmacy is a trusted and licensed medical store committed to providing accurate and verified medicine information to help you make informed decisions about your health.
              </p>
              <Link to="/about" className="kd-admin-btn" style={{ height: 36, fontSize: 12.5 }}>
                Learn More <ArrowRight size={14} />
              </Link>
            </div>
            <img src="/assets/about-pills.jpg" alt="Assorted capsules and medicine bottle" className="kd-about-img" />
          </div>

          <div className="kd-quick-card">
            <h2>Quick Information</h2>
            <div className="kd-quick-grid">
              <Link to="/store-info" className="kd-quick-tile" style={{ textDecoration: 'none' }}>
                <Store size={26} color="#0D7A4A" />
                Pharmacy Details
              </Link>
              <a href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201" target="_blank" rel="noreferrer" className="kd-quick-tile" style={{ textDecoration: 'none' }}>
                <MapPin size={26} color="#0D7A4A" />
                Google Maps
              </a>
              <Link to="/store-info" className="kd-quick-tile" style={{ textDecoration: 'none' }}>
                <FileCheck2 size={26} color="#0D7A4A" />
                Licence Info
              </Link>
              <a href="#faqs" className="kd-quick-tile">
                <HelpCircle size={26} color="#0D7A4A" />
                FAQs
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Understand Medicines & FAQs */}
      <section className="kd-section" id="faqs">
        <div className="kd-container kd-edu-split">
          <div>
            <div className="kd-section-head">
              <div className="kd-section-title-wrap">
                <div className="kd-accent-bar" />
                <div>
                  <h2 className="kd-section-title">Understand Medicines</h2>
                  <p className="kd-section-sub">Get informed. Stay healthy.</p>
                </div>
              </div>
              <button type="button" className="kd-pill-outline-btn" onClick={() => setSelectedArticle(ARTICLES[0])}>
                View More →
              </button>
            </div>

            <div className="kd-article-grid">
              {ARTICLES.map((art) => (
                <button key={art.title} type="button" className="kd-article-card" onClick={() => setSelectedArticle(art)}>
                  <img src={art.img} alt={art.title.replace('\n', ' ')} className="kd-article-img" />
                  <div className="kd-article-body" style={{ whiteSpace: 'pre-line' }}>{art.title}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="kd-section-head">
              <div className="kd-section-title-wrap">
                <div className="kd-accent-bar" />
                <div>
                  <h2 className="kd-section-title">Frequently Asked Questions</h2>
                  <p className="kd-section-sub">Find answers to common queries</p>
                </div>
              </div>
              <button type="button" className="kd-pill-outline-btn" onClick={() => setOpenFaq(openFaq === 0 ? null : 0)}>
                View All FAQs →
              </button>
            </div>

            <div className="kd-faq-list">
              {FAQS.map((f, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={f.q} className="kd-faq-item">
                    <button type="button" className="kd-faq-btn" onClick={() => setOpenFaq(isOpen ? null : i)}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ChevronRight size={15} color="#0D7A4A" style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
                        {f.q}
                      </span>
                      {isOpen ? <Minus size={16} color="#0D7A4A" /> : <Plus size={16} color="#0D7A4A" />}
                    </button>
                    {isOpen && <div className="kd-faq-ans">{f.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="kd-footer" id="contact">
        <div className="kd-container">
          <div className="kd-footer-grid">
            <div>
              <KdLogo light />
              <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(227,242,236,0.82)' }}>
                Your Health, Our Priority
              </div>
            </div>

            <div>
              <h4>Contact Us</h4>
              <div className="kd-footer-link"><Phone size={14} color="#4EE29B" /> +91 98765 43210</div>
              <div className="kd-footer-link"><Mail size={14} color="#4EE29B" /> info@kaldrishtipharmacy.in</div>
              <div className="kd-footer-link"><MapPin size={14} color="#4EE29B" /> Bakshi Ka Talab, Lucknow, UP – 226201</div>
            </div>

            <div>
              <h4>Useful Links</h4>
              <a href="#about" className="kd-footer-link">› About Us</a>
              <a href="#pharmacy-info" className="kd-footer-link">› Pharmacy Information</a>
              <Link to="/admin" className="kd-footer-link">› Admin Portal</Link>
              <a href="#faqs" className="kd-footer-link">› FAQs</a>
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
            <span>© 2026 KalDrishti Pharmacy. All rights reserved.</span>
            <span>A Trusted Pharmacy for a Healthier Community</span>
            <span>Last Updated: 25 Dec 2026</span>
          </div>
        </div>
      </footer>

      {selectedMed && (
        <Modal
          title={selectedMed.name}
          onClose={() => setSelectedMed(null)}
          footer={<button type="button" className="btn btn-primary" onClick={() => setSelectedMed(null)}>Close</button>}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
            <div><strong>Generic Composition:</strong> {selectedMed.genericName || '—'}</div>
            <div><strong>Manufacturer:</strong> {selectedMed.manufacturer}</div>
            <div><strong>Strength / Form:</strong> {selectedMed.strength || 'Standard'} | {selectedMed.dosageForm}</div>
            <div><strong>Pack Size:</strong> {selectedMed.packSize} {selectedMed.baseUnit}(s)</div>
            <div><strong>Listed MRP:</strong> <strong style={{ color: '#0D7A4A' }}>{formatInr(selectedMed.mrpPaise)}</strong></div>
            <div><strong>Status:</strong> {selectedMed.inStock ? 'Available in store catalogue' : 'Currently out of stock'}</div>
            {selectedMed.rxRequired && (
              <div style={{ padding: '8px 10px', borderRadius: 8, background: '#FEF4E2', color: '#9A5B00', fontSize: 12.5 }}>
                Prescription required for dispensing. Please consult a qualified doctor or pharmacist.
              </div>
            )}
            <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4 }}>
              Informational catalogue listing only. Not a medical recommendation or online ordering portal.
            </div>
          </div>
        </Modal>
      )}

      {selectedArticle && (
        <Modal
          title={selectedArticle.title.replace('\n', ' ')}
          onClose={() => setSelectedArticle(null)}
          footer={<button type="button" className="btn btn-primary" onClick={() => setSelectedArticle(null)}>Close</button>}
        >
          <img src={selectedArticle.img} alt="" style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 10 }} />
          <p style={{ fontSize: 14, lineHeight: 1.6, color: '#27443E', margin: '8px 0 0' }}>{selectedArticle.body}</p>
        </Modal>
      )}
    </div>
  );
}
