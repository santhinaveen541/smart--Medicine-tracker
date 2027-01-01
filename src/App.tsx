/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { auth, authFetch, getSessionToken, logOut, setSessionToken } from './lib/firebase';
import {
  AuthModal,
  type ManualLoginPayload,
  type ManualRegisterPayload,
} from './components/AuthModal';
import type {
  ActivityLogRecord,
  AppRoute,
  DashboardSummary,
  ExpiryAlertRecord,
  MedicineCategory,
  MedicineRecord,
  NotificationRecord,
  StockTransactionRecord,
  Supplier,
  UserProfile,
} from './types/meditrack';
import { LandingPage } from './components/LandingPage';
import { AppShell } from './components/AppShell';
import { DashboardView } from './components/DashboardView';
import { MedicinesView } from './components/MedicinesView';
import { MedicineFormView, type MedicineFormPayload } from './components/MedicineFormView';
import { ExpiryMonitorView } from './components/ExpiryMonitorView';
import { StockManagementView } from './components/StockManagementView';
import { AlertsView } from './components/AlertsView';
import { SuppliersView, type SupplierPayload } from './components/SuppliersView';
import { ReportsView } from './components/ReportsView';
import { AdminPanelView, SettingsView } from './components/AdminSettingsView';

interface ToastMessage {
  id: number;
  tone: 'success' | 'error';
  text: string;
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [sessionToken, setSessionTokenState] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'register' | 'login'>('register');

  const [dbUser, setDbUser] = useState<UserProfile | null>(null);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [editingMedicine, setEditingMedicine] = useState<MedicineRecord | null>(null);
  const [preselectedStockMedId, setPreselectedStockMedId] = useState<number | null>(null);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [categories, setCategories] = useState<MedicineCategory[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [transactions, setTransactions] = useState<StockTransactionRecord[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlertRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((tone: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, tone, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const readJson = async <T,>(url: string, init?: RequestInit): Promise<T> => {
    const res = await authFetch(url, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error ?? 'Request failed. Please try again.');
    }
    return data as T;
  };

  const loadWorkspaceData = useCallback(async (userProfile?: UserProfile) => {
    setDataLoading(true);
    try {
      const [sumRes, medRes, catRes, supRes, txRes, expRes, notifRes] = await Promise.all([
        readJson<DashboardSummary>('/api/dashboard/summary'),
        readJson<{ medicines: MedicineRecord[] }>('/api/medicines?pageSize=200'),
        readJson<{ categories: MedicineCategory[] }>('/api/categories'),
        readJson<{ suppliers: Supplier[] }>('/api/suppliers'),
        readJson<{ transactions: StockTransactionRecord[] }>('/api/stock/transactions'),
        readJson<{ alerts: ExpiryAlertRecord[] }>('/api/expiry/alerts'),
        readJson<{ notifications: NotificationRecord[] }>('/api/notifications'),
      ]);

      setSummary(sumRes);
      setMedicines(medRes.medicines);
      setCategories(catRes.categories);
      setSuppliers(supRes.suppliers);
      setTransactions(txRes.transactions);
      setExpiryAlerts(expRes.alerts);
      setNotifications(notifRes.notifications);

      const role = userProfile?.role ?? dbUser?.role;
      if (role === 'admin' || role === 'pharmacist') {
        const logRes = await readJson<{ logs: ActivityLogRecord[] }>('/api/admin/activity-logs');
        setActivityLogs(logRes.logs);
      }
      if (role === 'admin') {
        const userRes = await readJson<{ users: UserProfile[] }>('/api/admin/users');
        setAdminUsers(userRes.users);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to load workspace data.');
    } finally {
      setDataLoading(false);
    }
  }, [dbUser?.role, showToast]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        if (!getSessionToken()) {
          setDbUser(null);
          setSummary(null);
        }
        return;
      }
      if (getSessionToken()) {
        return;
      }
      try {
        const synced = await readJson<{ user: UserProfile }>('/api/auth/sync', { method: 'POST' });
        setDbUser(synced.user);
        await loadWorkspaceData(synced.user);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize your MediTrack account.');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAuthModal = (mode: 'register' | 'login') => {
    setAuthError(null);
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleManualRegister = async (payload: ManualRegisterPayload) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error ?? 'Unable to create account.');
      }
      const { token, user } = data as { token: string; user: UserProfile };
      setSessionToken(token);
      setSessionTokenState(token);
      setDbUser(user);
      setAuthModalOpen(false);
      showToast('success', `Welcome to MediTrack, ${user.fullName}!`);
      await loadWorkspaceData(user);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleManualLogin = async (payload: ManualLoginPayload) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error ?? 'Invalid username/email or password.');
      }
      const { token, user } = data as { token: string; user: UserProfile };
      setSessionToken(token);
      setSessionTokenState(token);
      setDbUser(user);
      setAuthModalOpen(false);
      showToast('success', `Signed in as ${user.fullName}.`);
      await loadWorkspaceData(user);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setSessionToken(null);
    setSessionTokenState(null);
    setDbUser(null);
    setSummary(null);
    setMedicines([]);
    setCategories([]);
    setSuppliers([]);
    setTransactions([]);
    setExpiryAlerts([]);
    setNotifications([]);
    setAdminUsers([]);
    setActivityLogs([]);
    setRoute('dashboard');
    setEditingMedicine(null);
    if (firebaseUser) {
      await logOut().catch(() => undefined);
    }
  };

  const handleNavigate = (nextRoute: AppRoute) => {
    if (nextRoute !== 'add-medicine') {
      setEditingMedicine(null);
    }
    setRoute(nextRoute);
  };

  const handleSaveMedicine = async (payload: MedicineFormPayload, existingId?: number) => {
    if (existingId) {
      await readJson(`/api/medicines/${existingId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('success', `Updated "${payload.name}" successfully.`);
    } else {
      await readJson('/api/medicines', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('success', `Added "${payload.name}" to inventory.`);
    }
    setEditingMedicine(null);
    await loadWorkspaceData();
    setRoute('medicines');
  };

  const handleDeleteMedicine = async (id: number) => {
    await readJson(`/api/medicines/${id}`, { method: 'DELETE' });
    showToast('success', 'Medicine record deleted.');
    await loadWorkspaceData();
  };

  const handleRecordStock = async (payload: {
    medicineId: number;
    transactionType: 'IN' | 'OUT' | 'ADJUST';
    quantity: number;
    referenceNote: string;
  }) => {
    await readJson('/api/stock/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    showToast('success', 'Stock quantity updated and transaction logged.');
    await loadWorkspaceData();
  };

  const handleUpdateThreshold = async (medicineId: number, threshold: number) => {
    await readJson(`/api/medicines/${medicineId}`, {
      method: 'PUT',
      body: JSON.stringify({ minStockThreshold: threshold }),
    });
    showToast('success', 'Minimum stock threshold updated.');
    await loadWorkspaceData();
  };

  const handleMarkRead = async (id: number) => {
    await readJson(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await loadWorkspaceData();
  };

  const handleMarkAllRead = async () => {
    await readJson('/api/notifications/read-all', { method: 'PATCH' });
    showToast('success', 'All notifications marked as read.');
    await loadWorkspaceData();
  };

  const handleSyncAlerts = async () => {
    await readJson('/api/notifications/sync', { method: 'POST' });
    showToast('success', 'Expiry and low-stock alert scan completed.');
    await loadWorkspaceData();
  };

  const handleSaveSupplier = async (payload: SupplierPayload, id?: number) => {
    if (id) {
      await readJson(`/api/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('success', `Updated supplier "${payload.name}".`);
    } else {
      await readJson('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) });
      showToast('success', `Added supplier "${payload.name}".`);
    }
    await loadWorkspaceData();
  };

  const handleDeleteSupplier = async (id: number) => {
    await readJson(`/api/suppliers/${id}`, { method: 'DELETE' });
    showToast('success', 'Supplier removed.');
    await loadWorkspaceData();
  };

  const handleDownloadCsv = async (
    type: 'medicines' | 'expiry' | 'stock-movements' | 'low-stock',
    startDate?: string,
    endDate?: string,
  ) => {
    const params = new URLSearchParams({ type });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const res = await authFetch(`/api/reports/export?${params.toString()}`);
    if (!res.ok) {
      showToast('error', 'Failed to export CSV report.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meditrack-${type}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('success', `Downloaded meditrack-${type}.csv.`);
  };

  const handleFilterReportsDate = async (startDate: string, endDate: string) => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const txRes = await readJson<{ transactions: StockTransactionRecord[] }>(
      `/api/stock/transactions?${params.toString()}`,
    );
    setTransactions(txRes.transactions);
  };

  const handleUpdateUser = async (
    id: number,
    payload: { role: 'admin' | 'pharmacist' | 'staff'; isActive: boolean },
  ) => {
    await readJson(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    showToast('success', 'User permissions updated.');
    await loadWorkspaceData();
  };

  const handleCreateCategory = async (name: string, description: string) => {
    await readJson('/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    });
    showToast('success', `Category "${name}" added.`);
    await loadWorkspaceData();
  };

  const handleDeleteCategory = async (id: number) => {
    await readJson(`/api/categories/${id}`, { method: 'DELETE' });
    showToast('success', 'Category deleted.');
    await loadWorkspaceData();
  };

  const handleSaveProfile = async (payload: { fullName: string; department: string; phone: string }) => {
    const res = await readJson<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    setDbUser(res.user);
    showToast('success', 'Profile saved.');
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F8FC]">
        <div className="text-center">
          <p className="font-display text-xl font-bold text-[#2563EB]">MediTrack</p>
          <p className="mt-2 text-sm text-slate-500">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if ((!firebaseUser && !sessionToken) || !dbUser) {
    return (
      <>
        <LandingPage
          onGetStarted={() => openAuthModal('register')}
          onSignIn={() => openAuthModal('login')}
          authLoading={authLoading || (Boolean(firebaseUser) && !dbUser)}
          authError={authError}
        />
        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          onClose={() => setAuthModalOpen(false)}
          onRegister={handleManualRegister}
          onLogin={handleManualLogin}
        />
      </>
    );
  }

  const canEdit = dbUser.role === 'admin' || dbUser.role === 'pharmacist';
  const unreadNotifications = notifications.filter((n) => !n.isRead).length;

  return (
    <>
      <AppShell
        route={route}
        user={dbUser}
        unreadNotifications={unreadNotifications}
        recentNotifications={notifications}
        globalSearch={globalSearch}
        onSearchChange={setGlobalSearch}
        onNavigate={handleNavigate}
        onMarkNotificationRead={handleMarkRead}
        onSignOut={handleSignOut}
      >
        {route === 'dashboard' && (
          <DashboardView
            summary={summary}
            loading={dataLoading}
            onNavigate={handleNavigate}
            onSelectStockMedicine={(medId) => {
              setPreselectedStockMedId(medId);
              setRoute('stock');
            }}
          />
        )}

        {route === 'medicines' && (
          <MedicinesView
            medicines={medicines}
            categories={categories}
            loading={dataLoading}
            canEdit={canEdit}
            globalSearch={globalSearch}
            onAddMedicine={() => {
              setEditingMedicine(null);
              setRoute('add-medicine');
            }}
            onEditMedicine={(med) => {
              setEditingMedicine(med);
              setRoute('add-medicine');
            }}
            onDeleteMedicine={handleDeleteMedicine}
            onOpenStock={(medId) => {
              setPreselectedStockMedId(medId);
              setRoute('stock');
            }}
          />
        )}

        {route === 'add-medicine' && (
          <MedicineFormView
            initialMedicine={editingMedicine}
            categories={categories}
            suppliers={suppliers}
            onSubmit={handleSaveMedicine}
            onCancel={() => {
              setEditingMedicine(null);
              setRoute('medicines');
            }}
          />
        )}

        {route === 'expiry-monitor' && (
          <ExpiryMonitorView
            medicines={medicines}
            alertHistory={expiryAlerts}
            onRefresh={handleSyncAlerts}
          />
        )}

        {route === 'stock' && (
          <StockManagementView
            medicines={medicines}
            transactions={transactions}
            preselectedMedicineId={preselectedStockMedId}
            canEdit={canEdit}
            onClearPreselect={() => setPreselectedStockMedId(null)}
            onRecordTransaction={handleRecordStock}
            onUpdateThreshold={handleUpdateThreshold}
          />
        )}

        {route === 'alerts' && (
          <AlertsView
            notifications={notifications}
            onMarkRead={handleMarkRead}
            onMarkAllRead={handleMarkAllRead}
            onSyncAlerts={handleSyncAlerts}
          />
        )}

        {route === 'suppliers' && (
          <SuppliersView
            suppliers={suppliers}
            canEdit={canEdit}
            isAdmin={dbUser.role === 'admin'}
            onSaveSupplier={handleSaveSupplier}
            onDeleteSupplier={handleDeleteSupplier}
          />
        )}

        {route === 'reports' && (
          <ReportsView
            summary={summary}
            medicines={medicines}
            transactions={transactions}
            onDownloadCsv={handleDownloadCsv}
            onFilterDateRange={handleFilterReportsDate}
          />
        )}

        {route === 'admin' && (
          <AdminPanelView
            currentUser={dbUser}
            users={adminUsers}
            categories={categories}
            activityLogs={activityLogs}
            onUpdateUser={handleUpdateUser}
            onCreateCategory={handleCreateCategory}
            onDeleteCategory={handleDeleteCategory}
          />
        )}

        {route === 'settings' && (
          <SettingsView user={dbUser} onSaveProfile={handleSaveProfile} />
        )}
      </AppShell>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : 'border-red-200 bg-white text-red-700'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-1 text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
