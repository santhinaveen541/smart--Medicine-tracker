import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { ExpiryAlertRecord, MedicineRecord } from '../types/meditrack';
import { formatDisplayDate } from '../utils/inventoryLogic';
import { ExpiryBadge } from './StatusIndicators';

interface ExpiryMonitorViewProps {
  medicines: MedicineRecord[];
  alertHistory: ExpiryAlertRecord[];
  onRefresh: () => Promise<void>;
}

type FilterTab = 'FLAGGED' | 'EXPIRED' | 'EXPIRING_30' | 'EXPIRING_60' | 'EXPIRING_90' | 'SAFE';

export function ExpiryMonitorView({
  medicines,
  alertHistory,
  onRefresh,
}: ExpiryMonitorViewProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('FLAGGED');
  const [refreshing, setRefreshing] = useState(false);

  const counts = {
    EXPIRED: medicines.filter((m) => m.expiryStatus === 'EXPIRED').length,
    EXPIRING_30: medicines.filter((m) => m.expiryStatus === 'EXPIRING_30').length,
    EXPIRING_60: medicines.filter((m) => m.expiryStatus === 'EXPIRING_60').length,
    EXPIRING_90: medicines.filter((m) => m.expiryStatus === 'EXPIRING_90').length,
    SAFE: medicines.filter((m) => m.expiryStatus === 'SAFE').length,
  };

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    {
      id: 'FLAGGED',
      label: 'All Flagged',
      count: counts.EXPIRED + counts.EXPIRING_30 + counts.EXPIRING_60 + counts.EXPIRING_90,
    },
    { id: 'EXPIRED', label: 'Expired', count: counts.EXPIRED },
    { id: 'EXPIRING_30', label: '≤ 30 Days', count: counts.EXPIRING_30 },
    { id: 'EXPIRING_60', label: '≤ 60 Days', count: counts.EXPIRING_60 },
    { id: 'EXPIRING_90', label: '≤ 90 Days', count: counts.EXPIRING_90 },
    { id: 'SAFE', label: 'Safe Period', count: counts.SAFE },
  ];

  const list = medicines
    .filter((m) => {
      if (activeTab === 'FLAGGED') return m.expiryStatus !== 'SAFE';
      return m.expiryStatus === activeTab;
    })
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dispensing Safety Notice */}
      {counts.EXPIRED > 0 && (
        <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-red-900">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">
                {counts.EXPIRED} expired batch(es) are automatically locked from dispensing
              </p>
              <p className="mt-0.5 text-xs text-red-800">
                Expired medicines cannot be issued via Stock-Out transactions and should be quarantined for disposal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded-lg border border-red-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
          >
            {refreshing ? 'Scanning...' : 'Recalculate Expiry'}
          </button>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-white/80 p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  activeTab === tab.id ? 'text-blue-100' : 'text-slate-400'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {counts.EXPIRED === 0 && (
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {refreshing ? 'Scanning...' : 'Recalculate Expiry'}
          </button>
        )}
      </div>

      {/* Filtered Medicines Table */}
      <div className="glass-surface overflow-hidden rounded-xl">
        {list.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No medicines fall into this expiry category right now.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3.5">Medicine</th>
                  <th className="px-4 py-3.5">Batch</th>
                  <th className="px-4 py-3.5">Expiry Date</th>
                  <th className="px-4 py-3.5 text-right">Days</th>
                  <th className="px-4 py-3.5 text-right">Units</th>
                  <th className="px-4 py-3.5">Expiry Status</th>
                  <th className="px-5 py-3.5">Dispensing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/75">
                {list.map((med) => (
                  <tr key={med.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{med.name}</p>
                      <p className="text-xs text-slate-500">{med.categoryName} · {med.supplierName}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {med.batchNumber}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-800 whitespace-nowrap">
                      {formatDisplayDate(med.expiryDate)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      <span className={med.daysRemaining < 0 ? 'text-red-700' : med.daysRemaining <= 30 ? 'text-rose-700' : 'text-slate-800'}>
                        {med.daysRemaining < 0 ? `${med.daysRemaining}d` : `+${med.daysRemaining}d`}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-900">
                      {med.quantity}
                    </td>
                    <td className="px-4 py-3.5">
                      <ExpiryBadge status={med.expiryStatus} label={med.expiryLabel} />
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold whitespace-nowrap">
                      {med.isDispenseBlocked ? (
                        <span className="text-red-700">Blocked</span>
                      ) : (
                        <span className="text-emerald-700">Available</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Expiry Alert History */}
      <div className="glass-surface overflow-hidden rounded-xl">
        <div className="border-b border-slate-200/80 px-5 py-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Expiry Alert Log
          </h3>
          <p className="text-xs text-slate-500">
            Recorded active and resolved expiry notices tracked in the database
          </p>
        </div>
        {alertHistory.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No expiry alerts have been recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/60 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3">Medicine</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Alert State</th>
                  <th className="px-5 py-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/70">
                {alertHistory.map((alert) => (
                  <tr key={alert.id}>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900">{alert.medicineName}</p>
                      <p className="font-mono text-[11px] text-slate-500">{alert.batchNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{alert.message}</td>
                    <td className="px-4 py-3 text-xs font-semibold capitalize whitespace-nowrap">
                      <span className={alert.status === 'active' ? 'text-amber-700' : 'text-emerald-700'}>
                        {alert.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatDisplayDate(alert.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
