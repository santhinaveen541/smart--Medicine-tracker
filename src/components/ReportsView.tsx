import { useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Line, Pie } from 'react-chartjs-2';
import { Download } from 'lucide-react';
import type { DashboardSummary, MedicineRecord, StockTransactionRecord } from '../types/meditrack';
import { formatCurrency, formatDisplayDate } from '../utils/inventoryLogic';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
);

interface ReportsViewProps {
  summary: DashboardSummary | null;
  medicines: MedicineRecord[];
  transactions: StockTransactionRecord[];
  onDownloadCsv: (type: 'medicines' | 'expiry' | 'stock-movements' | 'low-stock', startDate?: string, endDate?: string) => Promise<void>;
  onFilterDateRange: (startDate: string, endDate: string) => Promise<void>;
}

export function ReportsView({
  summary,
  medicines,
  transactions,
  onDownloadCsv,
  onFilterDateRange,
}: ReportsViewProps) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [downloading, setDownloading] = useState<string | null>(null);

  const handleExport = async (type: 'medicines' | 'expiry' | 'stock-movements' | 'low-stock') => {
    setDownloading(type);
    try {
      await onDownloadCsv(type, startDate || undefined, endDate || undefined);
    } finally {
      setDownloading(null);
    }
  };

  if (!summary) {
    return (
      <div className="glass-surface rounded-xl p-12 text-center text-sm text-slate-500">
        Loading inventory analytics...
      </div>
    );
  }

  const categoryChartData = {
    labels: summary.categoryBreakdown.map((c) => c.name),
    datasets: [
      {
        label: 'Units in Stock',
        data: summary.categoryBreakdown.map((c) => c.totalUnits),
        backgroundColor: ['#2563EB', '#06B6D4', '#16A34A', '#F59E0B', '#6366F1', '#DC2626'],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const expiryChartData = {
    labels: ['Expired', '≤ 30 Days', '≤ 60 Days', '≤ 90 Days', 'Safe'],
    datasets: [
      {
        data: [
          summary.expiryBreakdown.EXPIRED,
          summary.expiryBreakdown.EXPIRING_30,
          summary.expiryBreakdown.EXPIRING_60,
          summary.expiryBreakdown.EXPIRING_90,
          summary.expiryBreakdown.SAFE,
        ],
        backgroundColor: ['#DC2626', '#F43F5E', '#F59E0B', '#06B6D4', '#16A34A'],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const movementData = {
    labels: summary.monthlyMovements.map((m) => m.month),
    datasets: [
      {
        label: 'Stock In',
        data: summary.monthlyMovements.map((m) => m.stockIn),
        borderColor: '#16A34A',
        backgroundColor: 'rgba(22, 163, 74, 0.15)',
        tension: 0.35,
      },
      {
        label: 'Stock Out',
        data: summary.monthlyMovements.map((m) => m.stockOut),
        borderColor: '#2563EB',
        backgroundColor: 'rgba(37, 99, 235, 0.15)',
        tension: 0.35,
      },
    ],
  };

  const valueByCatMap = new Map<string, number>();
  for (const m of medicines) {
    valueByCatMap.set(m.categoryName, (valueByCatMap.get(m.categoryName) ?? 0) + m.inventoryValue);
  }
  const valueByCatEntries = Array.from(valueByCatMap.entries()).sort((a, b) => b[1] - a[1]);

  const valuationData = {
    labels: valueByCatEntries.map(([name]) => name),
    datasets: [
      {
        label: 'Inventory Value (USD)',
        data: valueByCatEntries.map(([, val]) => Number(val.toFixed(2))),
        backgroundColor: '#2563EB',
        borderRadius: 6,
        maxBarThickness: 36,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Filters & CSV Downloads */}
      <div className="glass-surface flex flex-col gap-4 rounded-xl p-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="report-start" className="block text-xs font-semibold text-slate-600 mb-1">
              From Date
            </label>
            <input
              id="report-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label htmlFor="report-end" className="block text-xs font-semibold text-slate-600 mb-1">
              To Date
            </label>
            <input
              id="report-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void onFilterDateRange(startDate, endDate)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Apply Filter
          </button>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
                void onFilterDateRange('', '');
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'medicines' as const, label: 'Medicines CSV' },
            { id: 'expiry' as const, label: 'Expiry CSV' },
            { id: 'low-stock' as const, label: 'Low-Stock CSV' },
            { id: 'stock-movements' as const, label: 'Movements CSV' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={downloading === btn.id}
              onClick={() => void handleExport(btn.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#2563EB] hover:text-[#2563EB] disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{downloading === btn.id ? 'Exporting...' : btn.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: 'Total Medicines', val: summary.stats.totalMedicines },
          { label: 'Total Stock Units', val: summary.stats.totalStockUnits.toLocaleString() },
          { label: 'Expired Lots', val: summary.stats.expiredCount },
          { label: 'Expiring ≤ 90d', val: summary.stats.expiringSoonCount },
          { label: 'Inventory Value', val: formatCurrency(summary.stats.totalInventoryValue) },
        ].map((item) => (
          <div key={item.label} className="glass-surface rounded-xl p-4">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {item.val}
            </p>
          </div>
        ))}
      </div>

      {/* 4 Chart.js Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-surface rounded-xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            Medicine Category Distribution
          </h3>
          <p className="text-xs text-slate-500 mb-4">Stock units grouped by therapeutic category</p>
          <div className="h-64">
            <Pie
              data={categoryChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right', labels: { boxWidth: 11, font: { size: 11 } } } },
              }}
            />
          </div>
        </div>

        <div className="glass-surface rounded-xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            Expiry Status Distribution
          </h3>
          <p className="text-xs text-slate-500 mb-4">Count of medicine lots across safety tiers</p>
          <div className="h-64">
            <Doughnut
              data={expiryChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: { legend: { position: 'right', labels: { boxWidth: 11, font: { size: 11 } } } },
              }}
            />
          </div>
        </div>

        <div className="glass-surface rounded-xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            Monthly Stock Movements
          </h3>
          <p className="text-xs text-slate-500 mb-4">Stock-In versus Stock-Out trends over 6 months</p>
          <div className="h-64">
            <Line
              data={movementData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: { beginAtZero: true, grid: { color: 'rgba(148, 163, 184, 0.16)' } },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>

        <div className="glass-surface rounded-xl p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            Inventory Valuation Overview
          </h3>
          <p className="text-xs text-slate-500 mb-4">Total USD stock value by medicine category</p>
          <div className="h-64">
            <Bar
              data={valuationData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: { beginAtZero: true, grid: { color: 'rgba(148, 163, 184, 0.16)' } },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Filtered Transactions Preview */}
      <div className="glass-surface overflow-hidden rounded-xl">
        <div className="border-b border-slate-200/80 px-5 py-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Filtered Stock Movement Ledger ({transactions.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Medicine</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-5 py-3">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white/75">
              {transactions.slice(0, 15).map((tx) => (
                <tr key={tx.id}>
                  <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                    {formatDisplayDate(tx.transactionDate)}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-900">{tx.medicineName}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-700">{tx.transactionType}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{tx.quantity}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">{tx.referenceNote || '—'}</td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                    No movements recorded in the selected date range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
