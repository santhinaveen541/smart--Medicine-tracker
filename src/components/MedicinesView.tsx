import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { MedicineCategory, MedicineRecord } from '../types/meditrack';
import { formatCurrency, formatDisplayDate } from '../utils/inventoryLogic';
import { ExpiryBadge, StockStatusText, TableSkeleton } from './StatusIndicators';

interface MedicinesViewProps {
  medicines: MedicineRecord[];
  categories: MedicineCategory[];
  loading: boolean;
  canEdit: boolean;
  globalSearch: string;
  onAddMedicine: () => void;
  onEditMedicine: (med: MedicineRecord) => void;
  onDeleteMedicine: (id: number) => Promise<void>;
  onOpenStock: (medicineId: number) => void;
}

const PAGE_SIZE = 8;

export function MedicinesView({
  medicines,
  categories,
  loading,
  canEdit,
  globalSearch,
  onAddMedicine,
  onEditMedicine,
  onDeleteMedicine,
  onOpenStock,
}: MedicinesViewProps) {
  const [search, setSearch] = useState(globalSearch);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedMed, setSelectedMed] = useState<MedicineRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MedicineRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const filtered = medicines.filter((m) => {
    if (effectiveSearch) {
      const hay = `${m.name} ${m.medicineCode} ${m.batchNumber} ${m.manufacturer} ${m.supplierName}`.toLowerCase();
      if (!hay.includes(effectiveSearch)) return false;
    }
    if (categoryFilter !== 'all' && String(m.categoryId) !== categoryFilter) {
      return false;
    }
    if (expiryFilter !== 'all') {
      if (expiryFilter === 'EXPIRING_SOON') {
        if (!['EXPIRING_30', 'EXPIRING_60', 'EXPIRING_90'].includes(m.expiryStatus)) return false;
      } else if (m.expiryStatus !== expiryFilter) {
        return false;
      }
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteMedicine(pendingDelete.id);
      setPendingDelete(null);
      if (selectedMed?.id === pendingDelete.id) setSelectedMed(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="glass-surface flex flex-col gap-4 rounded-xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, code, batch, supplier..."
              aria-label="Search medicines"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={String(cat.id)}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={expiryFilter}
            onChange={(e) => {
              setExpiryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by expiry status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="all">All Expiry Statuses</option>
            <option value="EXPIRED">Expired</option>
            <option value="EXPIRING_SOON">Expiring Within 90 Days</option>
            <option value="EXPIRING_30">≤ 30 Days</option>
            <option value="EXPIRING_60">≤ 60 Days</option>
            <option value="EXPIRING_90">≤ 90 Days</option>
            <option value="SAFE">Safe Period</option>
          </select>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={onAddMedicine}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Medicine</span>
          </button>
        )}
      </div>

      {/* Table */}
      {loading && medicines.length === 0 ? (
        <TableSkeleton rows={6} cols={7} />
      ) : filtered.length === 0 ? (
        <div className="glass-surface rounded-xl px-6 py-16 text-center">
          <p className="font-display text-lg font-semibold text-slate-900">
            No medicines match your filters
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Adjust your search or category filter, or add a new medicine batch to the catalog.
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={onAddMedicine}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add First Medicine</span>
            </button>
          )}
        </div>
      ) : (
        <div className="glass-surface overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3.5">Medicine / ID</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Batch</th>
                  <th className="px-4 py-3.5">Expiry Date</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Stock</th>
                  <th className="px-4 py-3.5 text-right">Unit Price</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/70">
                {pageItems.map((med) => (
                  <tr key={med.id} className="transition-colors hover:bg-blue-50/35">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{med.name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{med.medicineCode}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{med.manufacturer}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {med.categoryName}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {med.batchNumber}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-mono text-xs text-slate-800">{formatDisplayDate(med.expiryDate)}</p>
                      <p className="text-[11px] text-slate-500">
                        {med.daysRemaining < 0
                          ? `${Math.abs(med.daysRemaining)}d overdue`
                          : `${med.daysRemaining}d remaining`}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <ExpiryBadge status={med.expiryStatus} label={med.expiryShortLabel} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {med.quantity}
                      </p>
                      <StockStatusText status={med.stockHealth} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrency(med.unitPrice)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedMed(med)}
                          aria-label={`View details for ${med.name}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditMedicine(med)}
                              aria-label={`Edit ${med.name}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(med)}
                              aria-label={`Delete ${med.name}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-white/80 px-5 py-3 text-xs text-slate-600">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length} medicine(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Prev
              </button>
              <span className="font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedMed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="med-detail-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-slate-500">{selectedMed.medicineCode}</p>
                <h3 id="med-detail-title" className="mt-1 font-display text-xl font-bold text-slate-900">
                  {selectedMed.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMed(null)}
                aria-label="Close medicine details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <ExpiryBadge status={selectedMed.expiryStatus} label={selectedMed.expiryLabel} />
              <StockStatusText status={selectedMed.stockHealth} />
            </div>

            {selectedMed.isDispenseBlocked && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                Dispensing lock active: This batch is expired and cannot be issued through Stock-Out transactions.
              </div>
            )}

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Category</dt>
                <dd className="font-medium text-slate-900">{selectedMed.categoryName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Manufacturer</dt>
                <dd className="font-medium text-slate-900">{selectedMed.manufacturer}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Batch Number</dt>
                <dd className="font-mono text-slate-900">{selectedMed.batchNumber}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Supplier</dt>
                <dd className="font-medium text-slate-900">{selectedMed.supplierName}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Purchase Date</dt>
                <dd className="font-mono text-xs text-slate-800">{formatDisplayDate(selectedMed.purchaseDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Expiry Date</dt>
                <dd className="font-mono text-xs text-slate-800">{formatDisplayDate(selectedMed.expiryDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Available / Threshold</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {selectedMed.quantity} / {selectedMed.minStockThreshold} units
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Unit Price / Total Value</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {formatCurrency(selectedMed.unitPrice)} ({formatCurrency(selectedMed.inventoryValue)})
                </dd>
              </div>
            </dl>

            {selectedMed.notes && (
              <div className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-700 mb-1">Storage &amp; Notes</p>
                <p>{selectedMed.notes}</p>
              </div>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {canEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedMed.id;
                      setSelectedMed(null);
                      onOpenStock(id);
                    }}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Record Stock Movement
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const m = selectedMed;
                      setSelectedMed(null);
                      onEditMedicine(m);
                    }}
                    className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Edit Medicine
                  </button>
                </>
              )}
              {!canEdit && (
                <button
                  type="button"
                  onClick={() => setSelectedMed(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-med-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="delete-med-title" className="font-display text-lg font-bold text-slate-900">
              Delete medicine record?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This will permanently remove <strong>{pendingDelete.name}</strong> (
              <span className="font-mono text-xs">{pendingDelete.batchNumber}</span>) and its
              linked stock movement and alert history.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Record'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
