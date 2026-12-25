import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, ChevronRight, Phone, Mail, MapPin, Clock, Send, Info, Navigation, CheckCircle2 } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';

export function ContactPage() {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;
    setSent(true);
    setName('');
    setContact('');
    setMessage('');
  };

  return (
    <PublicLayout>
      <section className="kd-sub-hero">
        <img src="/assets/hero-pharmacy.jpg" alt="" className="kd-sub-hero-bg" aria-hidden="true" />
        <div className="kd-container kd-sub-hero-inner">
          <div>
            <div className="kd-breadcrumb">
              <Link to="/home"><Home size={13} style={{ verticalAlign: 'middle' }} /> Home</Link>
              <ChevronRight size={13} />
              <span>Contact</span>
            </div>
            <div className="kd-sub-title-row">
              <div className="kd-accent-bar" />
              <h1 className="kd-sub-title">Contact KalDrishti <span>Pharmacy</span></h1>
            </div>
            <p className="kd-sub-lead">We’re here to help with catalogue enquiries and medicine availability details from our store.</p>
          </div>
          <img src="/assets/store-photo.jpg" alt="Pharmacy counter" style={{ width: 280, height: 112, objectFit: 'cover', borderRadius: 14, border: '2px solid rgba(255,255,255,0.22)' }} />
        </div>
      </section>

      <section className="kd-section">
        <div className="kd-container" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 18 }} className="two-col-split">
            <div className="kd-panel">
              <div className="kd-sub-title-row" style={{ marginBottom: 12 }}>
                <div className="kd-accent-bar" style={{ height: 24 }} />
                <h2 style={{ margin: 0, fontSize: 20 }}>Contact details</h2>
              </div>
              <div className="kd-kv-row">
                <div className="kd-kv-icon"><Phone size={16} /></div>
                <strong>Phone</strong>
                <span>+91 90800 83202 (Demo)</span>
              </div>
              <div className="kd-kv-row">
                <div className="kd-kv-icon"><Mail size={16} /></div>
                <strong>Email</strong>
                <span>info@kaldrishti.demo</span>
              </div>
              <div className="kd-kv-row">
                <div className="kd-kv-icon"><MapPin size={16} /></div>
                <strong>Address</strong>
                <span>
                  <strong>KalDrishti Pharmacy</strong> <span className="kd-demo-chip" style={{ background: '#E2F5EB', color: '#0B6B40', marginLeft: 4 }}>DEMO STORE</span>
                  <div style={{ marginTop: 2 }}>Shop No. 12, Bakshi Ka Talab, Lucknow, Uttar Pradesh – 226201</div>
                </span>
              </div>
              <div className="kd-kv-row">
                <div className="kd-kv-icon"><Clock size={16} /></div>
                <strong>Opening hours</strong>
                <span>Mon–Sat: 9:00 AM – 9:00 PM · Sun: 10:00 AM – 8:00 PM</span>
              </div>
            </div>

            <div className="kd-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="kd-map-mock" style={{ flex: 1, minHeight: 225 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 18px', borderRadius: 14, background: '#FFFFFF', boxShadow: '0 6px 18px rgba(0,0,0,0.1)' }}>
                  <MapPin size={22} color="#0D7A4A" />
                  <div style={{ textAlign: 'left' }}>
                    <strong style={{ display: 'block', fontSize: 13.5 }}>KalDrishti Pharmacy</strong>
                    <span style={{ fontSize: 11.5, color: '#0D7A4A', fontWeight: 700 }}>(DEMO LOCATION — Bakshi Ka Talab, Lucknow)</span>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: '#4B635D', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Info size={15} color="#0D7A4A" /> Demo location — verify before publishing.
                </span>
                <a href="https://maps.google.com/?q=Bakshi+Ka+Talab+Lucknow+Uttar+Pradesh+226201" target="_blank" rel="noreferrer" className="kd-admin-btn" style={{ height: 36 }}>
                  <Navigation size={14} /> Get directions →
                </a>
              </div>
            </div>
          </div>

          <div className="kd-panel" style={{ background: '#EFF9F4' }}>
            <form onSubmit={submit} style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 0.9fr) minmax(140px, 0.65fr) minmax(140px, 0.65fr) minmax(200px, 1.1fr) auto', gap: 14, alignItems: 'center' }} className="two-col-split">
              <div>
                <div className="kd-sub-title-row">
                  <div className="kd-accent-bar" style={{ height: 24 }} />
                  <h2 style={{ margin: 0, fontSize: 19 }}>Catalogue enquiries</h2>
                </div>
                <p style={{ margin: '6px 0 8px', fontSize: 12.5, color: '#36504A' }}>
                  Report any inaccuracies in our catalogue or ask about medicine availability.
                </p>
                <span className="kd-demo-chip" style={{ background: '#FFFFFF', color: '#0E3B2E', border: '1px solid #CFE3DA' }}>
                  <Info size={12} style={{ marginRight: 5 }} /> No online sale or reservation.
                </span>
              </div>

              <div className="field">
                <label>Name</label>
                <input className="input" placeholder="Enter your name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="field">
                <label>Contact</label>
                <input className="input" placeholder="Phone or email" value={contact} onChange={(e) => setContact(e.target.value)} />
              </div>
              <div className="field">
                <label>Message</label>
                <input className="input" placeholder="Write your enquiry..." value={message} onChange={(e) => setMessage(e.target.value)} required />
              </div>
              <button type="submit" className="kd-admin-btn" style={{ height: 42, marginTop: 18 }}>
                <Send size={15} /> Send enquiry
              </button>
            </form>
            {sent && (
              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, color: '#0B6B40', fontWeight: 700, fontSize: 13 }}>
                <CheckCircle2 size={16} /> Demo enquiry noted locally (no external message or email was sent).
              </div>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
