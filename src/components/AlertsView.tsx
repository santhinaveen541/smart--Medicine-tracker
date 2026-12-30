import { useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import type { NotificationRecord } from '../types/meditrack';
import { formatDisplayDate } from '../utils/inventoryLogic';

interface AlertsViewProps {
  notifications: NotificationRecord[];
  onMarkRead: (id: number) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onSyncAlerts: () => Promise<void>;
}

export function AlertsView({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onSyncAlerts,
}: AlertsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread' | 'danger' | 'warning'>('all');
  const [syncing, setSyncing] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    if (filter === 'danger') return n.severity === 'danger';
    if (filter === 'warning') return n.severity === 'warning';
    return true;
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncAlerts();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-surface flex flex-wrap items-center justify-between gap-4 rounded-xl p-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'all' as const, label: `All (${notifications.length})` },
            { id: 'unread' as const, label: `Unread (${unreadCount})` },
            { id: 'danger' as const, label: 'Critical' },
            { id: 'warning' as const, label: 'Warnings' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Run Alert Scan</span>
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkAllRead()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
      </div>

      <div className="glass-surface overflow-hidden rounded-xl">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Bell className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
            <p className="mt-3 font-display text-base font-semibold text-slate-900">
              No notifications in this view
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Run an alert scan to check for expired lots, upcoming expiries, or low-stock medicines.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 bg-white/80">
            {filtered.map((notif) => (
              <div
                key={notif.id}
                className={`flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center ${
                  notif.isRead ? 'opacity-70' : 'bg-blue-50/25'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-wide ${
                        notif.severity === 'danger'
                          ? 'text-red-700'
                          : notif.severity === 'warning'
                            ? 'text-amber-700'
                            : notif.severity === 'success'
                              ? 'text-emerald-700'
                              : 'text-[#2563EB]'
                      }`}
                    >
                      {notif.type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {formatDisplayDate(notif.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{notif.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{notif.message}</p>
                </div>

                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => void onMarkRead(notif.id)}
                    className="self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:self-center whitespace-nowrap"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
