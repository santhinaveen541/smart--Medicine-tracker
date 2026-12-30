import { useState, type FormEvent } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import type { MedicineCategory, MedicineRecord, Supplier } from '../types/meditrack';
import { classifyExpiry, getTodayIsoUtc } from '../utils/inventoryLogic';
import { ExpiryBadge } from './StatusIndicators';

export interface MedicineFormPayload {
  medicineCode: string;
  name: string;
  categoryId: number;
  manufacturer: string;
  batchNumber: string;
  purchaseDate: string;
  expiryDate: string;
  quantity: number;
  minStockThreshold: number;
  unitPrice: number;
  supplierId: number | null;
  notes: string;
}

interface MedicineFormViewProps {
  initialMedicine: MedicineRecord | null;
  categories: MedicineCategory[];
  suppliers: Supplier[];
  onSubmit: (payload: MedicineFormPayload, existingId?: number) => Promise<void>;
  onCancel: () => void;
}

export function MedicineFormView({
  initialMedicine,
  categories,
  suppliers,
  onSubmit,
  onCancel,
}: MedicineFormViewProps) {
  const today = getTodayIsoUtc();
  const [medicineCode, setMedicineCode] = useState(
    initialMedicine?.medicineCode ?? `MED-${Math.floor(1020 + Math.random() * 8900)}`,
  );
  const [name, setName] = useState(initialMedicine?.name ?? '');
  const [categoryId, setCategoryId] = useState(
    String(initialMedicine?.categoryId ?? categories[0]?.id ?? ''),
  );
  const [manufacturer, setManufacturer] = useState(initialMedicine?.manufacturer ?? '');
  const [batchNumber, setBatchNumber] = useState(initialMedicine?.batchNumber ?? '');
  const [purchaseDate, setPurchaseDate] = useState(initialMedicine?.purchaseDate ?? today);
  const [expiryDate, setExpiryDate] = useState(initialMedicine?.expiryDate ?? '');
  const [quantity, setQuantity] = useState(String(initialMedicine?.quantity ?? '100'));
  const [minStockThreshold, setMinStockThreshold] = useState(
    String(initialMedicine?.minStockThreshold ?? '25'),
  );
  const [unitPrice, setUnitPrice] = useState(initialMedicine?.unitPrice ?? '');
  const [supplierId, setSupplierId] = useState(
    initialMedicine?.supplierId ? String(initialMedicine.supplierId) : '',
  );
  const [notes, setNotes] = useState(initialMedicine?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  let expiryPreview: ReturnType<typeof classifyExpiry> | null = null;
  if (expiryDate && /^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    try {
      expiryPreview = classifyExpiry(expiryDate);
    } catch {
      expiryPreview = null;
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (medicineCode.trim().length < 2) {
      setError('Please enter a valid Medicine ID / code.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Please enter the medicine name.');
      return;
    }
    if (!categoryId) {
      setError('Please select a medicine category.');
      return;
    }
    if (manufacturer.trim().length < 2) {
      setError('Please enter the manufacturer name.');
      return;
    }
    if (batchNumber.trim().length < 2) {
      setError('Please enter the batch number.');
      return;
    }
    if (!purchaseDate || !expiryDate) {
      setError('Both purchase date and expiry date are required.');
      return;
    }
    if (expiryDate < purchaseDate) {
      setError('Expiry date must be on or after the purchase date.');
      return;
    }

    const qtyNum = Number.parseInt(quantity, 10);
    const minNum = Number.parseInt(minStockThreshold, 10);
    const priceNum = Number.parseFloat(unitPrice);

    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      setError('Quantity must be a non-negative whole number.');
      return;
    }
    if (!Number.isFinite(minNum) || minNum < 0) {
      setError('Minimum stock threshold must be a non-negative whole number.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setError('Unit price must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(
        {
          medicineCode: medicineCode.trim(),
          name: name.trim(),
          categoryId: Number(categoryId),
          manufacturer: manufacturer.trim(),
          batchNumber: batchNumber.trim(),
          purchaseDate,
          expiryDate,
          quantity: qtyNum,
          minStockThreshold: minNum,
          unitPrice: priceNum,
          supplierId: supplierId ? Number(supplierId) : null,
          notes: notes.trim(),
        },
        initialMedicine?.id,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medicine record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Medicines
        </button>
        {expiryPreview && (
          <ExpiryBadge status={expiryPreview.status} label={expiryPreview.label} />
        )}
      </div>

      <form onSubmit={handleSubmit} className="glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {initialMedicine ? 'Edit Medicine Record' : 'Add New Medicine Batch'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            All expiry status classifications and stock alerts recalculate automatically upon saving.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="med-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Medicine Name *
            </label>
            <input
              id="med-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Amoxicillin 500mg Capsules"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-code" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Medicine ID / Code *
            </label>
            <input
              id="med-code"
              type="text"
              required
              value={medicineCode}
              onChange={(e) => setMedicineCode(e.target.value)}
              placeholder="MED-1025"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm uppercase focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Category *
            </label>
            <select
              id="med-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Select category...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="med-supplier" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Supplier Name
            </label>
            <select
              id="med-supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Direct Procurement / None</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={String(sup.id)}>
                  {sup.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="med-manufacturer" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Manufacturer *
            </label>
            <input
              id="med-manufacturer"
              type="text"
              required
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              placeholder="e.g., Sandoz Pharmaceuticals"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-batch" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Batch Number *
            </label>
            <input
              id="med-batch"
              type="text"
              required
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="e.g., AMX-2612B"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm uppercase focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-purchase" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Purchase Date *
            </label>
            <input
              id="med-purchase"
              type="date"
              required
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-expiry" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Expiry Date *
            </label>
            <input
              id="med-expiry"
              type="date"
              required
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-qty" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Quantity (Units) *
            </label>
            <input
              id="med-qty"
              type="number"
              min="0"
              step="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-threshold" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Min Stock Alert Threshold *
            </label>
            <input
              id="med-threshold"
              type="number"
              min="0"
              step="1"
              required
              value={minStockThreshold}
              onChange={(e) => setMinStockThreshold(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="med-price" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Unit Price (USD) *
            </label>
            <input
              id="med-price"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="med-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Storage &amp; Handling Notes
          </label>
          <textarea
            id="med-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Cold chain requirements, shelf location, or quarantine remarks..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/80 pt-5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Saving...' : initialMedicine ? 'Save Changes' : 'Add Medicine'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
