import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Boxes,
  BarChart3,
  ShoppingCart,
  Truck,
  RotateCcw,
  FileBarChart2,
  Users,
  Settings,
  Search,
  Bell,
  ChevronDown,
  ChevronRight,
  MapPin,
  Phone,
  LogOut,
  Menu,
  Sun,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { GlobalSearchModal } from './GlobalSearchModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Stock Management', icon: Boxes, chevron: 'down' as const },
  { to: '/inventory/analysis', label: 'Stock Analysis', icon: BarChart3 },
  { to: '/sales', label: 'Sales & Billing', icon: ShoppingCart },
  { to: '/purchases', label: 'Purchase & Suppliers', icon: Truck },
  { to: '/expiry-returns', label: 'Expiry & Returns', icon: RotateCcw },
  { to: '/reports', label: 'Reports', icon: FileBarChart2, chevron: 'right' as const },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, store, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api('/notifications'),
    refetchInterval: 30000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const markAllRead = async () => {
    await api('/notifications/read-all', { method: 'POST' });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const unreadCount = notifData?.unreadCount ?? 0;
  const ownerDisplay = store?.owner_name ? `Mr. ${store.owner_name}` : user?.name ?? 'Owner';
  const initials = (user?.name ?? 'RS').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.3)', zIndex: 25 }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-cross">
            {store?.logo_url ? (
              <img src={store.logo_url} alt={store.name} className="brand-cross-img" />
            ) : (
              <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <rect x="12" y="2" width="12" height="32" rx="3" fill="#07843D" />
                <rect x="2" y="12" width="32" height="12" rx="3" fill="#07843D" />
              </svg>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-title">{store?.name ?? 'Sharma Medical Store'}</div>
            <div className="brand-sub">{store?.subtitle ?? 'Pharmacy & Healthcare'}</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/inventory' || item.to === '/dashboard'}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} strokeWidth={2} />
                <span className="nav-item-label">{item.label}</span>
                {item.chevron === 'down' && <ChevronDown size={15} opacity={0.7} />}
                {item.chevron === 'right' && <ChevronRight size={15} opacity={0.7} />}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="store-card">
            <img
              src={store?.store_photo_url || '/assets/store-photo.jpg'}
              alt={`${store?.name ?? 'Pharmacy'} storefront`}
              className="store-card-photo"
            />
            <div className="store-card-meta">
              <div className="store-card-line">
                <MapPin size={13} color="var(--primary)" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{store?.address ?? 'Shop No. 12, Bakshi Ka Talab, Lucknow, Uttar Pradesh'} – {store?.pin_code ?? '226201'}</span>
              </div>
              <div className="store-card-line">
                <Phone size={13} color="var(--primary)" style={{ flexShrink: 0, marginTop: 1 }} />
                <span className="tabular">{store?.phone ?? '+91 90800 83202'}</span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-greeting">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <Sun size={22} color="#EAB308" fill="#FEF08A" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div className="greeting-title">
                Good Morning, <span className="greeting-name">{ownerDisplay}</span>
              </div>
              <div className="greeting-sub">Here’s the latest update from {store?.name ?? 'Sharma Medical Store'}.</div>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="global-search-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search"
            >
              <Search size={16} />
              <span>Search medicine, batch, supplier, or invoice...</span>
              <span className="kbd-hint">Ctrl + K</span>
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => { setNotifOpen((v) => !v); setMenuOpen(false); }}
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 && <span className="notif-dot" />}
              </button>
              {notifOpen && (
                <div
                  className="card"
                  style={{ position: 'absolute', right: 0, top: 46, width: 320, padding: 12, zIndex: 50, boxShadow: 'var(--shadow-modal)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 13 }}>Notifications ({unreadCount})</strong>
                    <button type="button" className="link-green" style={{ border: 'none', background: 'none' }} onClick={markAllRead}>
                      Mark all read
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
                    {(notifData?.notifications ?? []).slice(0, 6).map((n: any) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(n.link || '/dashboard');
                        }}
                        style={{
                          textAlign: 'left',
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border-light)',
                          background: n.is_read ? '#fff' : 'var(--primary-pale)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>{n.title}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{n.message}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="avatar-btn"
                onClick={() => { setMenuOpen((v) => !v); setNotifOpen(false); }}
                aria-label="Account menu"
              >
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.name} className="avatar-img" />
                ) : (
                  <div className="avatar-fallback">{initials}</div>
                )}
                <ChevronDown size={15} color="var(--muted)" />
              </button>
              {menuOpen && (
                <div
                  className="card"
                  style={{ position: 'absolute', right: 0, top: 46, width: 220, padding: 8, zIndex: 50, boxShadow: 'var(--shadow-modal)' }}
                >
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border-light)', marginBottom: 6 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{user?.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', textTransform: 'capitalize' }}>
                      {user?.role.replace(/_/g, ' ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="nav-item"
                    style={{ width: '100%', padding: '8px 10px', border: 'none', background: 'transparent', cursor: 'pointer' }}
                    onClick={() => { setMenuOpen(false); navigate('/settings'); }}
                  >
                    <Settings size={15} /> Store Settings
                  </button>
                  <button
                    type="button"
                    className="nav-item"
                    style={{ width: '100%', padding: '8px 10px', border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--red)' }}
                    onClick={async () => { await logout(); navigate('/login'); }}
                  >
                    <LogOut size={15} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="main-content">
          <Outlet />
        </main>
      </div>

      {searchOpen && <GlobalSearchModal onClose={() => setSearchOpen(false)} />}
    </div>
  );
}
