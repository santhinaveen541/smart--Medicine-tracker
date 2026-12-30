import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Clock,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  PlusCircle,
  Search,
  Settings,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import type { AppRoute, NotificationRecord, UserProfile } from '../types/meditrack';

interface AppShellProps {
  route: AppRoute;
  user: UserProfile;
  unreadNotifications: number;
  recentNotifications: NotificationRecord[];
  globalSearch: string;
  onSearchChange: (val: string) => void;
  onNavigate: (route: AppRoute) => void;
  onMarkNotificationRead: (id: number) => Promise<void>;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}

const ROUTE_TITLES: Record<AppRoute, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Inventory health, expiry risks, and recent activity',
  },
  medicines: {
    title: 'Medicines',
    subtitle: 'Search, filter, inspect, and maintain all medicine batches',
  },
  'add-medicine': {
    title: 'Add Medicine',
    subtitle: 'Register a medicine lot with automatic expiry classification',
  },
  'expiry-monitor': {
    title: 'Expiry Monitor',
    subtitle: 'Track expired and upcoming 30 / 60 / 90-day batches',
  },
  stock: {
    title: 'Stock Management',
    subtitle: 'Record Stock-In, Stock-Out, and threshold adjustments',
  },
  alerts: {
    title: 'Alerts & Notifications',
    subtitle: 'Expired, nearing-expiry, low-stock, and stockout notices',
  },
  suppliers: {
    title: 'Suppliers',
    subtitle: 'Manage authorized pharmaceutical suppliers and contacts',
  },
  reports: {
    title: 'Reports & Analytics',
    subtitle: 'Interactive Chart.js insights and CSV audit exports',
  },
  admin: {
    title: 'Admin Dashboard',
    subtitle: 'User roles, categories, and system activity audit trail',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Manage your profile and account preferences',
  },
};

export function AppShell({
  route,
  user,
  unreadNotifications,
  recentNotifications,
  globalSearch,
  onSearchChange,
  onNavigate,
  onMarkNotificationRead,
  onSignOut,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const allNavItems: Array<{
    id: AppRoute;
    label: string;
    Icon: typeof LayoutDashboard;
    badge?: number;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'medicines', label: 'Medicines', Icon: Pill },
    { id: 'add-medicine', label: 'Add Medicine', Icon: PlusCircle },
    { id: 'expiry-monitor', label: 'Expiry Monitor', Icon: Clock },
    { id: 'stock', label: 'Stock Management', Icon: Boxes },
    {
      id: 'alerts',
      label: 'Alerts',
      Icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
    { id: 'suppliers', label: 'Suppliers', Icon: Truck },
    { id: 'reports', label: 'Reports', Icon: BarChart3 },
    { id: 'admin', label: 'Admin', Icon: ShieldCheck, adminOnly: true },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const navItems = allNavItems.filter((item) => {
    if (item.adminOnly && user.role === 'staff') return false;
    if (item.id === 'add-medicine' && user.role === 'staff') return false;
    return true;
  });

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const currentMeta = ROUTE_TITLES[route];

  const handleNavClick = (target: AppRoute) => {
    onNavigate(target);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F5F8FC] text-[#1E293B]">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200/80 bg-white/95 backdrop-blur-md transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-[76px]' : 'w-64'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200/70 px-4">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="font-display text-xl font-bold tracking-tight text-[#2563EB] whitespace-nowrap overflow-hidden"
          >
            {collapsed ? 'MT' : 'MediTrack'}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                title={collapsed ? label : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="flex-1 text-left truncate">{label}</span>}
                {!collapsed && badge !== undefined && (
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums rounded-md px-1.5 py-0.5 ${
                      active ? 'bg-white/20 text-white' : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/70 p-3">
          <button
            type="button"
            onClick={() => void onSignOut()}
            title={collapsed ? 'Sign Out' : undefined}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-nav sticky top-0 z-30 flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-200/60 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-slate-900">
                Welcome back, {user.fullName.split(' ')[0]}
              </p>
              <p className="text-xs text-slate-500 whitespace-nowrap">{formattedDate}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative hidden md:block w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (route !== 'medicines' && e.target.value.trim().length > 0) {
                    onNavigate('medicines');
                  }
                }}
                placeholder="Search medicines..."
                aria-label="Global medicine search"
                className="w-full rounded-lg border border-slate-200 bg-white/90 py-1.5 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Notification Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={`Notifications (${unreadNotifications} unread)`}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="font-display text-sm font-semibold text-slate-900">
                      Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('alerts');
                      }}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {recentNotifications.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-slate-500">
                        You are all caught up.
                      </p>
                    ) : (
                      recentNotifications.slice(0, 5).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) void onMarkNotificationRead(n.id);
                            setNotifOpen(false);
                            onNavigate('alerts');
                          }}
                          className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${
                            n.isRead ? 'opacity-65' : 'bg-blue-50/30'
                          }`}
                        >
                          <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="flex items-center gap-2 rounded-lg p-1 hover:bg-white/80"
              aria-label="Open profile settings"
            >
              <div className="h-8 w-8 overflow-hidden rounded-full border border-slate-200 bg-slate-100 shrink-0">
                {avatarFailed ? (
                  <div className="flex h-full w-full items-center justify-center bg-blue-50 text-xs font-bold text-[#2563EB]">
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </div>
                ) : (
                  <img
                    src={user.avatarUrl || '/src/assets/images/avatar_pharmacist_admin_1798618779419.jpg'}
                    alt={user.fullName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <span className="hidden xl:block text-left leading-tight">
                <span className="block max-w-[120px] truncate text-xs font-semibold text-slate-900">
                  {user.fullName}
                </span>
                <span className="block text-[11px] capitalize text-slate-500">{user.role}</span>
              </span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              {currentMeta.title}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">{currentMeta.subtitle}</p>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
