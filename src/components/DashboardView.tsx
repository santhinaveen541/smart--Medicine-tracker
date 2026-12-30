import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import {
  AlertOctagon,
  ArrowRight,
  BellRing,
  Boxes,
  Clock,
  PackageX,
  Pill,
} from 'lucide-react';
import type { AppRoute, DashboardSummary } from '../types/meditrack';
import { formatCurrency, formatDisplayDate } from '../utils/inventoryLogic';
import { ExpiryBadge, StockStatusText } from './StatusIndicators';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface DashboardViewProps {
  summary: DashboardSummary | null;
  loading: boolean;
  onNavigate: (route: AppRoute) => void;
  onSelectStockMedicine: (medicineId: number) => void;
}

export function DashboardView({
  summary,
  loading,
  onNavigate,
  onSelectStockMedicine,
}: DashboardViewProps) {
  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-8" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="glass-surface rounded-xl p-10 text-center">
        <p className="font-display text-lg font-semibold text-slate-900">
          Dashboard data is unavailable
        </p>
        <p className="mt-1 text-sm text-slate-600">
          Refresh the page or verify your connection to load inventory metrics.
        </p>
      </div>
    );
  }

  const { stats, expiryBreakdown, monthlyMovements, recentAdditions, lowStockItems, upcomingExpiryAlerts, recentActivities } =
    summary;

  const statCards = [
    {
      label: 'Total Medicines',
      value: stats.totalMedicines.toLocaleString(),
      sub: `Value ${formatCurrency(stats.totalInventoryValue)}`,
      color: 'text-slate-900',
      iconBg: 'bg-blue-50 text-[#2563EB]',
      Icon: Pill,
      target: 'medicines' as AppRoute,
    },
    {
      label: 'Total Stock Units',
      value: stats.totalStockUnits.toLocaleString(),
      sub: 'Across all batches',
      color: 'text-[#2563EB]',
      iconBg: 'bg-cyan-50 text-[#06B6D4]',
      Icon: Boxes,
      target: 'stock' as AppRoute,
    },
    {
      label: 'Expiring Soon',
      value: stats.expiringSoonCount.toLocaleString(),
      sub: 'Within 90 days',
      color: 'text-amber-700',
      iconBg: 'bg-amber-50 text-[#F59E0B]',
      Icon: Clock,
      target: 'expiry-monitor' as AppRoute,
    },
    {
      label: 'Expired Medicines',
      value: stats.expiredCount.toLocaleString(),
      sub: 'Blocked from dispensing',
      color: 'text-red-700',
      iconBg: 'bg-red-50 text-[#DC2626]',
      Icon: AlertOctagon,
      target: 'expiry-monitor' as AppRoute,
    },
    {
      label: 'Low Stock Items',
      value: stats.lowStockCount.toLocaleString(),
      sub: `${stats.outOfStockCount} out of stock`,
      color: 'text-rose-700',
      iconBg: 'bg-rose-50 text-rose-600',
      Icon: PackageX,
      target: 'stock' as AppRoute,
    },
  ];

  const movementChartData = {
    labels: monthlyMovements.map((m) => m.month),
    datasets: [
      {
        label: 'Stock In',
        data: monthlyMovements.map((m) => m.stockIn),
        backgroundColor: '#2563EB',
        borderRadius: 6,
        maxBarThickness: 28,
      },
      {
        label: 'Stock Out',
        data: monthlyMovements.map((m) => m.stockOut),
        backgroundColor: '#06B6D4',
        borderRadius: 6,
        maxBarThickness: 28,
      },
    ],
  };

  const expiryChartData = {
    labels: ['Expired', '≤ 30 days', '≤ 60 days', '≤ 90 days', 'Safe'],
    datasets: [
      {
        data: [
          expiryBreakdown.EXPIRED,
          expiryBreakdown.EXPIRING_30,
          expiryBreakdown.EXPIRING_60,
          expiryBreakdown.EXPIRING_90,
          expiryBreakdown.SAFE,
        ],
        backgroundColor: ['#DC2626', '#F43F5E', '#F59E0B', '#06B6D4', '#16A34A'],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {statCards.map(({ label, value, sub, color, iconBg, Icon, target }) => (
          <button
            key={label}
            type="button"
            onClick={() => onNavigate(target)}
            className="glass-surface group flex flex-col justify-between rounded-xl p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-slate-600">{label}</span>
              <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className={`mt-3 font-mono text-2xl font-semibold tabular-nums ${color}`}>
              {value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{sub}</p>
          </button>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-surface rounded-xl p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Stock Movement Trend
              </h2>
              <p className="text-xs text-slate-500">Monthly units received versus dispensed (last 6 months)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
            >
              View full reports
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="h-64">
            <Bar
              data={movementChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'top', align: 'end', labels: { boxWidth: 12, font: { size: 12 } } },
                },
                scales: {
                  x: { grid: { display: false } },
                  y: { beginAtZero: true, grid: { color: 'rgba(148, 163, 184, 0.16)' } },
                },
              }}
            />
          </div>
        </div>

        <div className="glass-surface rounded-xl p-6 lg:col-span-4">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Medicine Expiry Overview
            </h2>
            <p className="text-xs text-slate-500">Distribution across safety windows</p>
          </div>
          <div className="h-56 flex items-center justify-center">
            <Doughnut
              data={expiryChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '64%',
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 10, padding: 12, font: { size: 11 } } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Upcoming Expiry Alerts + Low Stock Items */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-surface rounded-xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Upcoming Expiry Alerts
              </h2>
              <p className="text-xs text-slate-500">Batches requiring review or quarantine</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expiry-monitor')}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Open Expiry Monitor
            </button>
          </div>

          {upcomingExpiryAlerts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              All medicines are currently within a safe expiry period.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {upcomingExpiryAlerts.map((alert) => (
                <div key={alert.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {alert.medicineName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{alert.batchNumber}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>Exp {formatDisplayDate(alert.expiryDate)}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{alert.quantity} units</span>
                    </p>
                  </div>
                  <ExpiryBadge
                    status={alert.alertLevel}
                    label={
                      alert.daysRemaining < 0
                        ? `Expired ${Math.abs(alert.daysRemaining)}d ago`
                        : `${alert.daysRemaining}d left`
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-surface rounded-xl p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Low-Stock Medicines
              </h2>
              <p className="text-xs text-slate-500">Items at or below configured reorder threshold</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('stock')}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Manage Stock
            </button>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
              No low-stock or out-of-stock medicines right now.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 text-xs font-medium text-slate-500">
                    <th className="pb-2.5 pr-3">Medicine</th>
                    <th className="pb-2.5 px-2 text-right">Qty / Min</th>
                    <th className="pb-2.5 px-2">Status</th>
                    <th className="pb-2.5 pl-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockItems.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        <p className="font-mono text-xs text-slate-500">{item.medicineCode}</p>
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {item.quantity} / {item.minStockThreshold}
                      </td>
                      <td className="py-3 px-2">
                        <StockStatusText status={item.stockHealth} />
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectStockMedicine(item.id)}
                          className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 whitespace-nowrap"
                        >
                          Restock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Medicine Additions + Recent Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-surface rounded-xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Medicine Additions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('add-medicine')}
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Add Medicine
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 text-xs font-medium text-slate-500">
                  <th className="pb-2.5 pr-3">Medicine</th>
                  <th className="pb-2.5 px-2">Category</th>
                  <th className="pb-2.5 px-2 text-right">Units</th>
                  <th className="pb-2.5 pl-2">Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAdditions.map((med) => (
                  <tr key={med.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3">
                      <p className="font-medium text-slate-900">{med.name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{med.batchNumber}</span> · {med.manufacturer}
                      </p>
                    </td>
                    <td className="py-3 px-2 text-xs text-slate-600">{med.categoryName}</td>
                    <td className="py-3 px-2 text-right font-mono text-xs font-medium tabular-nums text-slate-900">
                      {med.quantity}
                    </td>
                    <td className="py-3 pl-2">
                      <ExpiryBadge status={med.expiryStatus} label={med.expiryShortLabel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-surface rounded-xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Recent Activities
            </h2>
            <BellRing className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          {recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No recent activity logged.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentActivities.slice(0, 6).map((act) => (
                <div key={act.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      {act.action.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatDisplayDate(act.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{act.details}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{act.userEmail}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
