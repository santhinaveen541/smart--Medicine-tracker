import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Sliders } from 'lucide-react';
import type { MedicineRecord, StockTransactionRecord } from '../types/meditrack';
import { formatDisplayDate, validateStockTransaction } from '../utils/inventoryLogic';
import { ExpiryBadge, StockStatusText } from './StatusIndicators';

interface StockManagementViewProps {
  medicines: MedicineRecord[];
  transactions: StockTransactionRecord[];
  preselectedMedicineId: number | null;
  canEdit: boolean;
  onClearPreselect: () => void;
  onRecordTransaction: (payload: {
    medicineId: number;
    transactionType: 'IN' | 'OUT' | 'ADJUST';
    quantity: number;
    referenceNote: string;
  }) => Promise<void>;
  onUpdateThreshold: (medicineId: number, threshold: number) => Promise<void>;
}

export function StockManagementView({
  medicines,
  transactions,
  preselectedMedicineId,
  canEdit,
  onClearPreselect,
  onRecordTransaction,
  onUpdateThreshold,
}: StockManagementViewProps) {
  const [medicineId, setMedicineId] = useState<string>(
    preselectedMedicineId ? String(preselectedMedicineId) : String(medicines[0]?.id ?? ''),
  );
  const [transactionType, setTransactionType] = useState<'IN' | 'OUT' | 'ADJUST'>('IN');
  const [quantity, setQuantity] = useState('25');
  const [referenceNote, setReferenceNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [thresholdDrafts, setThresholdDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    if (preselectedMedicineId) {
      setMedicineId(String(preselectedMedicineId));
      setTransactionType('IN');
      onClearPreselect();
    } else if (!medicineId && medicines[0]) {
      setMedicineId(String(medicines[0].id));
    }
  }, [preselectedMedicineId, medicines, medicineId, onClearPreselect]);

  const selectedMed = medicines.find((m) => String(m.id) === medicineId) ?? null;
  const lowOrOut = medicines
    .filter((m) => m.stockHealth === 'LOW_STOCK' || m.stockHealth === 'OUT_OF_STOCK')
    .sort((a, b) => a.quantity - b.quantity);

  const previewValidation =
    selectedMed && /^\d+$/.test(quantity)
      ? validateStockTransaction({
          currentQuantity: selectedMed.quantity,
          transactionType,
          quantity: Number.parseInt(quantity, 10),
          expiryDate: selectedMed.expiryDate,
        })
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!selectedMed) {
      setFormError('Please select a medicine.');
      return;
    }
    const qtyNum = Number.parseInt(quantity, 10);
    const check = validateStockTransaction({
      currentQuantity: selectedMed.quantity,
      transactionType,
      quantity: qtyNum,
      expiryDate: selectedMed.expiryDate,
    });
    if (!check.allowed) {
      setFormError(check.error ?? 'Invalid stock transaction.');
      return;
    }

    setSubmitting(true);
    try {
      await onRecordTransaction({
        medicineId: selectedMed.id,
        transactionType,
        quantity: qtyNum,
        referenceNote: referenceNote.trim(),
      });
      setReferenceNote('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to record stock movement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Transaction Form */}
        <div className="glass-surface rounded-xl p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Record Stock Movement
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Every quantity change runs inside a database transaction. Expired lots cannot be dispensed.
          </p>

          {!canEdit ? (
            <p className="mt-6 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              Your account role has read-only stock visibility. Contact an administrator to record stock changes.
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {formError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="stock-med" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Medicine
                </label>
                <select
                  id="stock-med"
                  value={medicineId}
                  onChange={(e) => {
                    setMedicineId(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
                >
                  {medicines.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name} ({m.quantity} units{m.isDispenseBlocked ? ' · EXPIRED' : ''})
                    </option>
                  ))}
                </select>
              </div>

              {selectedMed && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="font-mono text-slate-700 tabular-nums">
                    Current: <strong>{selectedMed.quantity}</strong> · Min: {selectedMed.minStockThreshold}
                  </span>
                  <ExpiryBadge status={selectedMed.expiryStatus} label={selectedMed.expiryShortLabel} />
                </div>
              )}

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Transaction Type
                </span>
                <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
                  {(['IN', 'OUT', 'ADJUST'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setTransactionType(type);
                        setFormError(null);
                      }}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                        transactionType === type
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {type === 'IN' ? 'Stock In' : type === 'OUT' ? 'Stock Out' : 'Set Count'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="stock-qty" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {transactionType === 'ADJUST' ? 'New Audited Quantity' : 'Quantity (Units)'}
                </label>
                <input
                  id="stock-qty"
                  type="number"
                  min={transactionType === 'ADJUST' ? '0' : '1'}
                  step="1"
                  required
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                {previewValidation && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      previewValidation.allowed ? 'text-slate-600' : 'text-red-700'
                    }`}
                  >
                    {previewValidation.allowed
                      ? `Resulting balance: ${previewValidation.newQuantity} unit(s)`
                      : previewValidation.error}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="stock-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Reference / Reason
                </label>
                <input
                  id="stock-note"
                  type="text"
                  value={referenceNote}
                  onChange={(e) => setReferenceNote(e.target.value)}
                  placeholder="e.g., PO-2026-702 or Ward 2B dispensing"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || (previewValidation !== null && !previewValidation.allowed)}
                className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Updating Stock...' : 'Submit Transaction'}
              </button>
            </form>
          )}
        </div>

        {/* Low Stock & Threshold Controls */}
        <div className="glass-surface overflow-hidden rounded-xl lg:col-span-7">
          <div className="border-b border-slate-200/80 px-5 py-4">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Low-Stock &amp; Threshold Queue
            </h2>
            <p className="text-xs text-slate-500">
              Adjust minimum reorder thresholds to tune automatic low-stock notifications
            </p>
          </div>
          {lowOrOut.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              Every medicine is currently above its minimum stock threshold.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3">Medicine</th>
                    <th className="px-3 py-3 text-right">Qty</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Min Threshold</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white/75">
                  {lowOrOut.map((med) => {
                    const draftVal = thresholdDrafts[med.id] ?? String(med.minStockThreshold);
                    return (
                      <tr key={med.id}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">{med.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{med.medicineCode}</p>
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">
                          {med.quantity}
                        </td>
                        <td className="px-3 py-3">
                          <StockStatusText status={med.stockHealth} />
                        </td>
                        <td className="px-3 py-3">
                          {canEdit ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                step="1"
                                aria-label={`Minimum threshold for ${med.name}`}
                                value={draftVal}
                                onChange={(e) =>
                                  setThresholdDrafts((prev) => ({
                                    ...prev,
                                    [med.id]: e.target.value,
                                  }))
                                }
                                className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = Number.parseInt(draftVal, 10);
                                  if (Number.isFinite(next) && next >= 0) {
                                    void onUpdateThreshold(med.id, next);
                                  }
                                }}
                                className="rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Set
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-xs tabular-nums">{med.minStockThreshold}</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setMedicineId(String(med.id));
                                setTransactionType('IN');
                              }}
                              className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 whitespace-nowrap"
                            >
                              Restock
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Stock Movement History */}
      <div className="glass-surface overflow-hidden rounded-xl">
        <div className="border-b border-slate-200/80 px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Stock Movement History
          </h2>
          <p className="text-xs text-slate-500">Audit ledger of all Stock-In, Stock-Out, and manual adjustments</p>
        </div>
        {transactions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No stock transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-5 py-3">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white/70">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {formatDisplayDate(tx.transactionDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{tx.medicineName}</p>
                      <p className="font-mono text-[11px] text-slate-500">{tx.medicineCode}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {tx.transactionType === 'IN' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Stock In
                        </span>
                      ) : tx.transactionType === 'OUT' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB]">
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          Stock Out
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                          Adjusted
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {tx.transactionType === 'IN'
                        ? `+${tx.quantity}`
                        : tx.transactionType === 'OUT'
                          ? `-${tx.quantity}`
                          : `=${tx.quantity}`}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {tx.previousQuantity} → {tx.newQuantity}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{tx.referenceNote || '—'}</td>
                    <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">{tx.performedByName}</td>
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
