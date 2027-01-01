import type { ExpiryStatus, StockHealthStatus } from '../utils/inventoryLogic.ts';

export interface UserProfile {
  id: number;
  uid: string;
  username?: string | null;
  email: string;
  fullName: string;
  role: 'admin' | 'pharmacist' | 'staff';
  department: string;
  phone: string;
  avatarUrl: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MedicineCategory {
  id: number;
  name: string;
  description: string;
  medicineCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: number;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  licenseNumber: string;
  status: 'active' | 'inactive';
  medicineCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MedicineRecord {
  id: number;
  medicineCode: string;
  name: string;
  categoryId: number;
  categoryName: string;
  manufacturer: string;
  batchNumber: string;
  purchaseDate: string;
  expiryDate: string;
  quantity: number;
  minStockThreshold: number;
  unitPrice: string;
  supplierId: number | null;
  supplierName: string;
  notes: string;
  expiryStatus: ExpiryStatus;
  expiryLabel: string;
  expiryShortLabel: string;
  daysRemaining: number;
  isDispenseBlocked: boolean;
  stockHealth: StockHealthStatus;
  inventoryValue: number;
  createdAt: string;
  updatedAt: string;
}

export interface StockTransactionRecord {
  id: number;
  medicineId: number;
  medicineName: string;
  medicineCode: string;
  transactionType: 'IN' | 'OUT' | 'ADJUST';
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  referenceNote: string;
  performedByName: string;
  transactionDate: string;
}

export interface ExpiryAlertRecord {
  id: number;
  medicineId: number;
  medicineName: string;
  medicineCode: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  alertLevel: 'EXPIRED' | 'EXPIRING_30' | 'EXPIRING_60' | 'EXPIRING_90';
  daysRemaining: number;
  message: string;
  status: 'active' | 'resolved';
  updatedAt: string;
}

export interface NotificationRecord {
  id: number;
  userId: number | null;
  type: 'EXPIRY' | 'EXPIRED' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'STOCK_UPDATE' | 'SYSTEM';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  relatedMedicineId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface ActivityLogRecord {
  id: number;
  userEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface DashboardSummary {
  stats: {
    totalMedicines: number;
    totalStockUnits: number;
    expiringSoonCount: number;
    expiredCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalInventoryValue: number;
    unreadNotifications: number;
  };
  expiryBreakdown: {
    EXPIRED: number;
    EXPIRING_30: number;
    EXPIRING_60: number;
    EXPIRING_90: number;
    SAFE: number;
  };
  categoryBreakdown: Array<{ name: string; count: number; totalUnits: number }>;
  monthlyMovements: Array<{ month: string; stockIn: number; stockOut: number }>;
  recentAdditions: MedicineRecord[];
  lowStockItems: MedicineRecord[];
  upcomingExpiryAlerts: ExpiryAlertRecord[];
  recentActivities: ActivityLogRecord[];
}

export type AppRoute =
  | 'dashboard'
  | 'medicines'
  | 'add-medicine'
  | 'expiry-monitor'
  | 'stock'
  | 'alerts'
  | 'suppliers'
  | 'reports'
  | 'admin'
  | 'settings';
