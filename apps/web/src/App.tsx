import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './lib/auth';
import { ToastProvider } from './components/Toast';
import { AppShell } from './components/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AboutPage } from './pages/AboutPage';
import { MedicinesPage } from './pages/MedicinesPage';
import { MedicineDetailPage } from './pages/MedicineDetailPage';
import { StoreInfoPage } from './pages/StoreInfoPage';
import { ContactPage } from './pages/ContactPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { InventoryPage } from './pages/InventoryPage';
import { StockAnalysisPage } from './pages/StockAnalysisPage';
import { SalesBillingPage } from './pages/SalesBillingPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { ExpiryReturnsPage } from './pages/ExpiryReturnsPage';
import { ReportsPage } from './pages/ReportsPage';
import { CustomersPage } from './pages/CustomersPage';
import { SettingsPage } from './pages/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1,
    },
  },
});

function AdminEntry() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        Loading Admin Portal...
      </div>
    );
  }
  return user ? <Navigate to="/dashboard" replace /> : <LoginPage />;
}

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        Loading Sharma Medical Store...
      </div>
    );
  }
  if (!user) return <Navigate to="/admin" replace />;
  return <AppShell />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Navigate to="/home" replace />} />
              <Route path="/home" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/medicines" element={<MedicinesPage />} />
              <Route path="/medicines/:id" element={<MedicineDetailPage />} />
              <Route path="/store-info" element={<StoreInfoPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/admin" element={<AdminEntry />} />
              <Route path="/login" element={<Navigate to="/admin" replace />} />
              <Route element={<ProtectedRoutes />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/inventory/analysis" element={<StockAnalysisPage />} />
                <Route path="/sales" element={<SalesBillingPage />} />
                <Route path="/purchases" element={<PurchasesPage />} />
                <Route path="/expiry-returns" element={<ExpiryReturnsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/home" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
