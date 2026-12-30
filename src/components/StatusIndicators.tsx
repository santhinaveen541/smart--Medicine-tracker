import type { ExpiryStatus, StockHealthStatus } from '../utils/inventoryLogic';
import { AlertOctagon, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

export function ExpiryBadge({
  status,
  label,
}: {
  status: ExpiryStatus;
  label: string;
}) {
  const styles: Record<ExpiryStatus, { className: string; Icon: typeof AlertOctagon }> = {
    EXPIRED: {
      className: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
      Icon: AlertOctagon,
    },
    EXPIRING_30: {
      className: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
      Icon: Clock,
    },
    EXPIRING_60: {
      className: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
      Icon: AlertTriangle,
    },
    EXPIRING_90: {
      className: 'bg-cyan-50 text-cyan-800 ring-1 ring-inset ring-cyan-200',
      Icon: Clock,
    },
    SAFE: {
      className: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
      Icon: CheckCircle2,
    },
  };

  const { className, Icon } = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function StockStatusText({ status }: { status: StockHealthStatus }) {
  if (status === 'OUT_OF_STOCK') {
    return <span className="text-xs font-semibold text-red-700 whitespace-nowrap">Out of stock</span>;
  }
  if (status === 'LOW_STOCK') {
    return <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">Low stock</span>;
  }
  return <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">In stock</span>;
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="flex items-center gap-4 px-5 py-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <div
                key={cIdx}
                className={`h-4 animate-pulse rounded bg-slate-100 ${cIdx === 0 ? 'w-36' : 'flex-1'}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
