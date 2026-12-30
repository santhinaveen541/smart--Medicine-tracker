import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  expiryAlerts,
  medicineCategories,
  medicines,
  notifications,
  stockTransactions,
  suppliers,
  users,
} from './schema.ts';
import {
  classifyExpiry,
  classifyStockHealth,
  getTodayIsoUtc,
  validateStockTransaction,
} from '../utils/inventoryLogic.ts';
import type {
  ActivityLogRecord,
  DashboardSummary,
  ExpiryAlertRecord,
  MedicineRecord,
  StockTransactionRecord,
} from '../types/meditrack.ts';

function addDaysIso(daysOffset: number, baseDate: Date = new Date()): string {
  const dt = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate()));
  dt.setUTCDate(dt.getUTCDate() + daysOffset);
  return getTodayIsoUtc(dt);
}

function monthsAgoDate(monthsAgo: number, dayOfMonth = 12): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, dayOfMonth, 10, 30, 0));
}

export async function logActivity(params: {
  userId?: number | null;
  userEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  details: string;
}) {
  try {
    await db.insert(activityLogs).values({
      userId: params.userId ?? null,
      userEmail: params.userEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? '',
      details: params.details,
    });
  } catch (error) {
    console.error('Failed to write activity log:', error);
  }
}

export async function enrichMedicineRows(): Promise<MedicineRecord[]> {
  try {
    const rows = await db
      .select({
        id: medicines.id,
        medicineCode: medicines.medicineCode,
        name: medicines.name,
        categoryId: medicines.categoryId,
        categoryName: medicineCategories.name,
        manufacturer: medicines.manufacturer,
        batchNumber: medicines.batchNumber,
        purchaseDate: medicines.purchaseDate,
        expiryDate: medicines.expiryDate,
        quantity: medicines.quantity,
        minStockThreshold: medicines.minStockThreshold,
        unitPrice: medicines.unitPrice,
        supplierId: medicines.supplierId,
        supplierName: suppliers.name,
        notes: medicines.notes,
        createdAt: medicines.createdAt,
        updatedAt: medicines.updatedAt,
      })
      .from(medicines)
      .leftJoin(medicineCategories, eq(medicines.categoryId, medicineCategories.id))
      .leftJoin(suppliers, eq(medicines.supplierId, suppliers.id))
      .orderBy(desc(medicines.updatedAt), desc(medicines.id));

    const today = getTodayIsoUtc();
    return rows.map((row) => {
      const expiry = classifyExpiry(row.expiryDate, today);
      const stockHealth = classifyStockHealth(row.quantity, row.minStockThreshold);
      const priceNum = Number.parseFloat(String(row.unitPrice ?? '0'));
      return {
        id: row.id,
        medicineCode: row.medicineCode,
        name: row.name,
        categoryId: row.categoryId,
        categoryName: row.categoryName ?? 'Uncategorized',
        manufacturer: row.manufacturer,
        batchNumber: row.batchNumber,
        purchaseDate: row.purchaseDate,
        expiryDate: row.expiryDate,
        quantity: row.quantity,
        minStockThreshold: row.minStockThreshold,
        unitPrice: priceNum.toFixed(2),
        supplierId: row.supplierId,
        supplierName: row.supplierName ?? 'Direct Procurement',
        notes: row.notes ?? '',
        expiryStatus: expiry.status,
        expiryLabel: expiry.label,
        expiryShortLabel: expiry.shortLabel,
        daysRemaining: expiry.daysRemaining,
        isDispenseBlocked: expiry.isDispenseBlocked,
        stockHealth,
        inventoryValue: Number((row.quantity * priceNum).toFixed(2)),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  } catch (error) {
    console.error('Failed to query medicines:', error);
    throw new Error('Unable to load medicine inventory right now.', { cause: error });
  }
}

/**
 * Reconciles `expiry_alerts` and generates unread `notifications` whenever
 * medicines become expired, enter the 30/60/90-day expiry window, or fall low/out of stock.
 */
export async function syncInventoryAlerts(emitNotifications = true): Promise<void> {
  try {
    const allMeds = await enrichMedicineRows();
    const existingAlerts = await db.select().from(expiryAlerts);
    const activeByMedId = new Map<number, typeof existingAlerts[number]>();
    for (const alert of existingAlerts) {
      if (alert.status === 'active') {
        activeByMedId.set(alert.medicineId, alert);
      }
    }

    const recentNotifs = emitNotifications
      ? await db
          .select({
            relatedMedicineId: notifications.relatedMedicineId,
            type: notifications.type,
            isRead: notifications.isRead,
          })
          .from(notifications)
          .where(eq(notifications.isRead, false))
      : [];

    const hasUnreadNotif = (medId: number, type: string) =>
      recentNotifs.some((n) => n.relatedMedicineId === medId && n.type === type);

    for (const med of allMeds) {
      const existing = activeByMedId.get(med.id);

      if (med.expiryStatus === 'SAFE') {
        if (existing) {
          await db
            .update(expiryAlerts)
            .set({ status: 'resolved', updatedAt: new Date() })
            .where(eq(expiryAlerts.id, existing.id));
        }
      } else {
        const message =
          med.expiryStatus === 'EXPIRED'
            ? `${med.name} (Batch ${med.batchNumber}) expired ${Math.abs(med.daysRemaining)} day(s) ago and is blocked from dispensing.`
            : `${med.name} (Batch ${med.batchNumber}) expires in ${med.daysRemaining} day(s) on ${med.expiryDate}.`;

        if (!existing) {
          await db.insert(expiryAlerts).values({
            medicineId: med.id,
            alertLevel: med.expiryStatus,
            daysRemaining: med.daysRemaining,
            message,
            status: 'active',
          });
        } else if (
          existing.alertLevel !== med.expiryStatus ||
          existing.daysRemaining !== med.daysRemaining ||
          existing.message !== message
        ) {
          await db
            .update(expiryAlerts)
            .set({
              alertLevel: med.expiryStatus,
              daysRemaining: med.daysRemaining,
              message,
              updatedAt: new Date(),
            })
            .where(eq(expiryAlerts.id, existing.id));
        }

        if (emitNotifications) {
          const notifType = med.expiryStatus === 'EXPIRED' ? 'EXPIRED' : 'EXPIRY';
          if (
            (med.expiryStatus === 'EXPIRED' ||
              med.expiryStatus === 'EXPIRING_30' ||
              med.expiryStatus === 'EXPIRING_60') &&
            !hasUnreadNotif(med.id, notifType)
          ) {
            await db.insert(notifications).values({
              userId: null,
              type: notifType,
              title:
                med.expiryStatus === 'EXPIRED'
                  ? `Expired: ${med.name}`
                  : `Expiring Soon: ${med.name}`,
              message,
              severity:
                med.expiryStatus === 'EXPIRED' || med.expiryStatus === 'EXPIRING_30'
                  ? 'danger'
                  : 'warning',
              relatedMedicineId: med.id,
              isRead: false,
            });
          }
        }
      }

      if (emitNotifications) {
        if (med.quantity === 0 && !hasUnreadNotif(med.id, 'OUT_OF_STOCK')) {
          await db.insert(notifications).values({
            userId: null,
            type: 'OUT_OF_STOCK',
            title: `Out of Stock: ${med.name}`,
            message: `${med.name} (${med.medicineCode}) has 0 units left. Immediate restocking recommended.`,
            severity: 'danger',
            relatedMedicineId: med.id,
            isRead: false,
          });
        } else if (
          med.quantity > 0 &&
          med.quantity <= med.minStockThreshold &&
          !hasUnreadNotif(med.id, 'LOW_STOCK')
        ) {
          await db.insert(notifications).values({
            userId: null,
            type: 'LOW_STOCK',
            title: `Low Stock: ${med.name}`,
            message: `${med.name} is at ${med.quantity} unit(s), at or below minimum threshold (${med.minStockThreshold}).`,
            severity: 'warning',
            relatedMedicineId: med.id,
            isRead: false,
          });
        }
      }
    }
  } catch (error) {
    console.error('Alert sync error:', error);
  }
}

let seedPromise: Promise<void> | null = null;

/**
 * Idempotently populates starter hospital pharmacy data on first run so the
 * dashboard, expiry monitor, stock transactions, and reports use real DB records.
 */
export async function ensureStarterData(actorId: number, actorEmail: string): Promise<void> {
  if (seedPromise) {
    await seedPromise;
    return;
  }

  seedPromise = (async () => {
    try {
      const [{ count }] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(medicineCategories);
      if (count > 0) return;

      const insertedCategories = await db
        .insert(medicineCategories)
        .values([
          { name: 'Antibiotics', description: 'Prescription antibacterial and antimicrobial formulations' },
          { name: 'Analgesics', description: 'Pain relief, antipyretic, and anti-inflammatory medicines' },
          { name: 'Cardiovascular', description: 'Antihypertensive, lipid-lowering, and cardiac care drugs' },
          { name: 'Endocrinology', description: 'Insulin, glycemic control, and hormone replacement therapies' },
          { name: 'Respiratory', description: 'Bronchodilators, inhalers, and asthma management medications' },
          { name: 'Vaccines & Biologics', description: 'Cold-chain immunizations and biologic therapeutics' },
        ])
        .returning();

      const catId = (name: string) =>
        insertedCategories.find((c) => c.name === name)?.id ?? insertedCategories[0].id;

      const insertedSuppliers = await db
        .insert(suppliers)
        .values([
          {
            name: 'Medline Pharma Distribution',
            contactPerson: 'Priya Nair',
            email: 'orders@medline-dist.example',
            phone: '+1 (555) 204-8821',
            address: '410 Healthcare Way, Suite 220, Boston, MA',
            licenseNumber: 'PHD-2024-88412',
            status: 'active',
          },
          {
            name: 'Apex Clinical Logistics',
            contactPerson: 'David Morales',
            email: 'supply@apexclinical.example',
            phone: '+1 (555) 391-4470',
            address: '890 Harbor Blvd, Newark, NJ',
            licenseNumber: 'PHD-2023-51904',
            status: 'active',
          },
          {
            name: 'Northstar Biologics Co.',
            contactPerson: 'Hannah Lindqvist',
            email: 'coldchain@northstarbio.example',
            phone: '+1 (555) 742-1190',
            address: '1250 Innovation Park, Chicago, IL',
            licenseNumber: 'BIO-2025-33021',
            status: 'active',
          },
          {
            name: 'Crestview Medical Supply',
            contactPerson: 'Rohan Kulkarni',
            email: 'desk@crestviewmed.example',
            phone: '+1 (555) 618-9025',
            address: '72 Mercer Ave, Atlanta, GA',
            licenseNumber: 'PHD-2024-70219',
            status: 'active',
          },
        ])
        .returning();

      const supId = (name: string) =>
        insertedSuppliers.find((s) => s.name === name)?.id ?? insertedSuppliers[0].id;

      const starterMeds = [
        {
          medicineCode: 'MED-1001',
          name: 'Amoxicillin 500mg Capsules',
          categoryId: catId('Antibiotics'),
          manufacturer: 'Sandoz Pharmaceuticals',
          batchNumber: 'AMX-2604A',
          purchaseDate: addDaysIso(-240),
          expiryDate: addDaysIso(210),
          quantity: 420,
          minStockThreshold: 80,
          unitPrice: '0.85',
          supplierId: supId('Medline Pharma Distribution'),
          notes: 'Store below 25°C in dry storage bay A2.',
        },
        {
          medicineCode: 'MED-1002',
          name: 'Azithromycin 250mg Tablets',
          categoryId: catId('Antibiotics'),
          manufacturer: 'Pfizer Clinical',
          batchNumber: 'AZT-2519K',
          purchaseDate: addDaysIso(-310),
          expiryDate: addDaysIso(18),
          quantity: 38,
          minStockThreshold: 40,
          unitPrice: '2.40',
          supplierId: supId('Apex Clinical Logistics'),
          notes: 'Priority dispense FIFO — nearing 30-day expiry threshold.',
        },
        {
          medicineCode: 'MED-1003',
          name: 'Ceftriaxone 1g IV Vial',
          categoryId: catId('Antibiotics'),
          manufacturer: 'Roche Diagnostics',
          batchNumber: 'CFT-2488M',
          purchaseDate: addDaysIso(-420),
          expiryDate: addDaysIso(-12),
          quantity: 14,
          minStockThreshold: 25,
          unitPrice: '6.75',
          supplierId: supId('Medline Pharma Distribution'),
          notes: 'Quarantined pending disposal authorization.',
        },
        {
          medicineCode: 'MED-1004',
          name: 'Paracetamol 650mg Tablets',
          categoryId: catId('Analgesics'),
          manufacturer: 'GSK Healthcare',
          batchNumber: 'PCM-2620D',
          purchaseDate: addDaysIso(-90),
          expiryDate: addDaysIso(340),
          quantity: 960,
          minStockThreshold: 150,
          unitPrice: '0.22',
          supplierId: supId('Crestview Medical Supply'),
          notes: 'High-velocity ward staple.',
        },
        {
          medicineCode: 'MED-1005',
          name: 'Ibuprofen 400mg Film-Coated',
          categoryId: catId('Analgesics'),
          manufacturer: 'Abbott Laboratories',
          batchNumber: 'IBU-2571B',
          purchaseDate: addDaysIso(-195),
          expiryDate: addDaysIso(46),
          quantity: 65,
          minStockThreshold: 70,
          unitPrice: '0.35',
          supplierId: supId('Crestview Medical Supply'),
          notes: 'Expiring within 60 days; review outpatient transfer.',
        },
        {
          medicineCode: 'MED-1006',
          name: 'Atorvastatin 20mg Tablets',
          categoryId: catId('Cardiovascular'),
          manufacturer: 'Viatris Inc.',
          batchNumber: 'ATR-2611P',
          purchaseDate: addDaysIso(-120),
          expiryDate: addDaysIso(285),
          quantity: 310,
          minStockThreshold: 60,
          unitPrice: '1.15',
          supplierId: supId('Apex Clinical Logistics'),
          notes: 'Standard shelf bay C1.',
        },
        {
          medicineCode: 'MED-1007',
          name: 'Amlodipine 5mg Tablets',
          categoryId: catId('Cardiovascular'),
          manufacturer: 'Novartis Pharma',
          batchNumber: 'AML-2544R',
          purchaseDate: addDaysIso(-260),
          expiryDate: addDaysIso(74),
          quantity: 145,
          minStockThreshold: 50,
          unitPrice: '0.68',
          supplierId: supId('Apex Clinical Logistics'),
          notes: 'Expiring within 90 days; schedule replenishment.',
        },
        {
          medicineCode: 'MED-1008',
          name: 'Insulin Glargine 100 U/mL Pen',
          categoryId: catId('Endocrinology'),
          manufacturer: 'Sanofi Aventis',
          batchNumber: 'INS-2601C',
          purchaseDate: addDaysIso(-85),
          expiryDate: addDaysIso(24),
          quantity: 18,
          minStockThreshold: 30,
          unitPrice: '28.50',
          supplierId: supId('Northstar Biologics Co.'),
          notes: 'Cold chain 2°C–8°C refrigerator unit 2.',
        },
        {
          medicineCode: 'MED-1009',
          name: 'Metformin 500mg ER Tablets',
          categoryId: catId('Endocrinology'),
          manufacturer: 'Merck Healthcare',
          batchNumber: 'MTF-2633S',
          purchaseDate: addDaysIso(-60),
          expiryDate: addDaysIso(410),
          quantity: 540,
          minStockThreshold: 100,
          unitPrice: '0.42',
          supplierId: supId('Medline Pharma Distribution'),
          notes: 'Moisture-sensitive sealed canister.',
        },
        {
          medicineCode: 'MED-1010',
          name: 'Salbutamol 100mcg Inhaler',
          categoryId: catId('Respiratory'),
          manufacturer: 'AstraZeneca',
          batchNumber: 'SLB-2589W',
          purchaseDate: addDaysIso(-150),
          expiryDate: addDaysIso(160),
          quantity: 0,
          minStockThreshold: 25,
          unitPrice: '9.80',
          supplierId: supId('Apex Clinical Logistics'),
          notes: 'Out of stock — purchase order submitted.',
        },
        {
          medicineCode: 'MED-1011',
          name: 'Influenza Quadrivalent Vaccine',
          categoryId: catId('Vaccines & Biologics'),
          manufacturer: 'CSL Seqirus',
          batchNumber: 'INF-2492V',
          purchaseDate: addDaysIso(-380),
          expiryDate: addDaysIso(-6),
          quantity: 9,
          minStockThreshold: 20,
          unitPrice: '18.25',
          supplierId: supId('Northstar Biologics Co.'),
          notes: 'Expired seasonal lot — locked from dispensing.',
        },
        {
          medicineCode: 'MED-1012',
          name: 'Hepatitis B Recombinant 20mcg',
          categoryId: catId('Vaccines & Biologics'),
          manufacturer: 'GSK Biologics',
          batchNumber: 'HPB-2614N',
          purchaseDate: addDaysIso(-70),
          expiryDate: addDaysIso(295),
          quantity: 92,
          minStockThreshold: 25,
          unitPrice: '24.00',
          supplierId: supId('Northstar Biologics Co.'),
          notes: 'Cold chain 2°C–8°C refrigerator unit 1.',
        },
      ];

      const insertedMeds = await db
        .insert(medicines)
        .values(
          starterMeds.map((m) => ({
            ...m,
            createdBy: actorId,
          })),
        )
        .returning();

      const medByCode = (code: string) => insertedMeds.find((m) => m.medicineCode === code)!;

      // Seed realistic historical stock movements across the past 6 months
      await db.insert(stockTransactions).values([
        {
          medicineId: medByCode('MED-1004').id,
          transactionType: 'IN',
          quantity: 600,
          previousQuantity: 480,
          newQuantity: 1080,
          referenceNote: 'PO-2026-412 Quarterly Restock',
          performedBy: actorId,
          transactionDate: monthsAgoDate(5, 8),
        },
        {
          medicineId: medByCode('MED-1001').id,
          transactionType: 'OUT',
          quantity: 140,
          previousQuantity: 560,
          newQuantity: 420,
          referenceNote: 'Ward 3B Inpatient Dispensing',
          performedBy: actorId,
          transactionDate: monthsAgoDate(5, 19),
        },
        {
          medicineId: medByCode('MED-1009').id,
          transactionType: 'IN',
          quantity: 400,
          previousQuantity: 220,
          newQuantity: 620,
          referenceNote: 'PO-2026-451 Endocrinology Supply',
          performedBy: actorId,
          transactionDate: monthsAgoDate(4, 11),
        },
        {
          medicineId: medByCode('MED-1004').id,
          transactionType: 'OUT',
          quantity: 220,
          previousQuantity: 1080,
          newQuantity: 860,
          referenceNote: 'Outpatient Clinic Requisition',
          performedBy: actorId,
          transactionDate: monthsAgoDate(4, 22),
        },
        {
          medicineId: medByCode('MED-1006').id,
          transactionType: 'IN',
          quantity: 250,
          previousQuantity: 140,
          newQuantity: 390,
          referenceNote: 'PO-2026-508 Cardiac Unit Delivery',
          performedBy: actorId,
          transactionDate: monthsAgoDate(3, 7),
        },
        {
          medicineId: medByCode('MED-1005').id,
          transactionType: 'OUT',
          quantity: 110,
          previousQuantity: 175,
          newQuantity: 65,
          referenceNote: 'Emergency Dept Transfer',
          performedBy: actorId,
          transactionDate: monthsAgoDate(3, 21),
        },
        {
          medicineId: medByCode('MED-1012').id,
          transactionType: 'IN',
          quantity: 100,
          previousQuantity: 18,
          newQuantity: 118,
          referenceNote: 'Cold-Chain Lot #HPB-2614N Intake',
          performedBy: actorId,
          transactionDate: monthsAgoDate(2, 10),
        },
        {
          medicineId: medByCode('MED-1007').id,
          transactionType: 'OUT',
          quantity: 95,
          previousQuantity: 240,
          newQuantity: 145,
          referenceNote: 'Cardiology Clinic Allocation',
          performedBy: actorId,
          transactionDate: monthsAgoDate(2, 24),
        },
        {
          medicineId: medByCode('MED-1001').id,
          transactionType: 'IN',
          quantity: 280,
          previousQuantity: 140,
          newQuantity: 420,
          referenceNote: 'PO-2026-619 Antibiotics Restock',
          performedBy: actorId,
          transactionDate: monthsAgoDate(1, 5),
        },
        {
          medicineId: medByCode('MED-1010').id,
          transactionType: 'OUT',
          quantity: 32,
          previousQuantity: 32,
          newQuantity: 0,
          referenceNote: 'Pulmonology Ward Urgent Issue',
          performedBy: actorId,
          transactionDate: monthsAgoDate(1, 18),
        },
        {
          medicineId: medByCode('MED-1004').id,
          transactionType: 'IN',
          quantity: 300,
          previousQuantity: 660,
          newQuantity: 960,
          referenceNote: 'PO-2026-688 Monthly Buffer',
          performedBy: actorId,
          transactionDate: monthsAgoDate(0, 4),
        },
        {
          medicineId: medByCode('MED-1008').id,
          transactionType: 'OUT',
          quantity: 24,
          previousQuantity: 42,
          newQuantity: 18,
          referenceNote: 'Diabetes Care Clinic Dispensing',
          performedBy: actorId,
          transactionDate: monthsAgoDate(0, 14),
        },
      ]);

      await syncInventoryAlerts(true);

      await logActivity({
        userId: actorId,
        userEmail: actorEmail,
        action: 'SYSTEM_INIT',
        entityType: 'inventory',
        details: 'Initialized pharmacy catalog with 12 medicines, 6 categories, and 4 suppliers.',
      });
    } catch (error) {
      console.error('Starter data bootstrap failed:', error);
    } finally {
      seedPromise = null;
    }
  })();

  await seedPromise;
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  try {
    const meds = await enrichMedicineRows();

    const expiryBreakdown = {
      EXPIRED: 0,
      EXPIRING_30: 0,
      EXPIRING_60: 0,
      EXPIRING_90: 0,
      SAFE: 0,
    };

    const catMap = new Map<string, { name: string; count: number; totalUnits: number }>();
    let totalStockUnits = 0;
    let totalInventoryValue = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const m of meds) {
      expiryBreakdown[m.expiryStatus] += 1;
      totalStockUnits += m.quantity;
      totalInventoryValue += m.inventoryValue;
      if (m.stockHealth === 'OUT_OF_STOCK') outOfStockCount += 1;
      if (m.stockHealth === 'LOW_STOCK' || m.stockHealth === 'OUT_OF_STOCK') lowStockCount += 1;

      const existing = catMap.get(m.categoryName) ?? {
        name: m.categoryName,
        count: 0,
        totalUnits: 0,
      };
      existing.count += 1;
      existing.totalUnits += m.quantity;
      catMap.set(m.categoryName, existing);
    }

    const sixMonthsStart = monthsAgoDate(5, 1);
    const txRows = await db
      .select({
        transactionType: stockTransactions.transactionType,
        quantity: stockTransactions.quantity,
        transactionDate: stockTransactions.transactionDate,
      })
      .from(stockTransactions)
      .where(gte(stockTransactions.transactionDate, sixMonthsStart));

    const monthBuckets = new Map<string, { month: string; stockIn: number; stockOut: number }>();
    for (let i = 5; i >= 0; i -= 1) {
      const dt = monthsAgoDate(i, 1);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(dt);
      monthBuckets.set(key, { month: label, stockIn: 0, stockOut: 0 });
    }

    for (const tx of txRows) {
      const dt = tx.transactionDate;
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBuckets.get(key);
      if (!bucket) continue;
      if (tx.transactionType === 'IN') bucket.stockIn += tx.quantity;
      if (tx.transactionType === 'OUT') bucket.stockOut += tx.quantity;
    }

    const alertRows = await db
      .select({
        id: expiryAlerts.id,
        medicineId: expiryAlerts.medicineId,
        medicineName: medicines.name,
        medicineCode: medicines.medicineCode,
        batchNumber: medicines.batchNumber,
        expiryDate: medicines.expiryDate,
        quantity: medicines.quantity,
        alertLevel: expiryAlerts.alertLevel,
        daysRemaining: expiryAlerts.daysRemaining,
        message: expiryAlerts.message,
        status: expiryAlerts.status,
        updatedAt: expiryAlerts.updatedAt,
      })
      .from(expiryAlerts)
      .innerJoin(medicines, eq(expiryAlerts.medicineId, medicines.id))
      .where(eq(expiryAlerts.status, 'active'))
      .orderBy(expiryAlerts.daysRemaining)
      .limit(6);

    const [{ unreadCount }] = await db
      .select({ unreadCount: sql<number>`count(*)::int` })
      .from(notifications)
      .where(eq(notifications.isRead, false));

    const recentLogs = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(8);

    const recentAdditions = [...meds]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);

    const lowStockItems = meds
      .filter((m) => m.stockHealth === 'LOW_STOCK' || m.stockHealth === 'OUT_OF_STOCK')
      .sort((a, b) => a.quantity - b.quantity)
      .slice(0, 6);

    return {
      stats: {
        totalMedicines: meds.length,
        totalStockUnits,
        expiringSoonCount:
          expiryBreakdown.EXPIRING_30 + expiryBreakdown.EXPIRING_60 + expiryBreakdown.EXPIRING_90,
        expiredCount: expiryBreakdown.EXPIRED,
        lowStockCount,
        outOfStockCount,
        totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
        unreadNotifications: unreadCount,
      },
      expiryBreakdown,
      categoryBreakdown: Array.from(catMap.values()).sort((a, b) => b.totalUnits - a.totalUnits),
      monthlyMovements: Array.from(monthBuckets.values()),
      recentAdditions,
      lowStockItems,
      upcomingExpiryAlerts: alertRows.map((a) => ({
        ...a,
        alertLevel: a.alertLevel as ExpiryAlertRecord['alertLevel'],
        status: a.status as ExpiryAlertRecord['status'],
        updatedAt: a.updatedAt.toISOString(),
      })),
      recentActivities: recentLogs.map((l) => ({
        id: l.id,
        userEmail: l.userEmail,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId ?? '',
        details: l.details ?? '',
        createdAt: l.createdAt.toISOString(),
      })) as ActivityLogRecord[],
    };
  } catch (error) {
    console.error('Dashboard summary failed:', error);
    throw new Error('Unable to load dashboard analytics.', { cause: error });
  }
}

export async function getStockTransactions(params?: {
  startDate?: string;
  endDate?: string;
  medicineId?: number;
  limit?: number;
}): Promise<StockTransactionRecord[]> {
  try {
    const conditions = [];
    if (params?.medicineId) {
      conditions.push(eq(stockTransactions.medicineId, params.medicineId));
    }
    if (params?.startDate) {
      conditions.push(gte(stockTransactions.transactionDate, new Date(`${params.startDate}T00:00:00.000Z`)));
    }
    if (params?.endDate) {
      conditions.push(lte(stockTransactions.transactionDate, new Date(`${params.endDate}T23:59:59.999Z`)));
    }

    const baseQuery = db
      .select({
        id: stockTransactions.id,
        medicineId: stockTransactions.medicineId,
        medicineName: medicines.name,
        medicineCode: medicines.medicineCode,
        transactionType: stockTransactions.transactionType,
        quantity: stockTransactions.quantity,
        previousQuantity: stockTransactions.previousQuantity,
        newQuantity: stockTransactions.newQuantity,
        referenceNote: stockTransactions.referenceNote,
        performedByName: users.fullName,
        transactionDate: stockTransactions.transactionDate,
      })
      .from(stockTransactions)
      .innerJoin(medicines, eq(stockTransactions.medicineId, medicines.id))
      .leftJoin(users, eq(stockTransactions.performedBy, users.id));

    const filtered = conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;
    const rows = await filtered
      .orderBy(desc(stockTransactions.transactionDate), desc(stockTransactions.id))
      .limit(params?.limit ?? 150);

    return rows.map((r) => ({
      id: r.id,
      medicineId: r.medicineId,
      medicineName: r.medicineName,
      medicineCode: r.medicineCode,
      transactionType: r.transactionType as StockTransactionRecord['transactionType'],
      quantity: r.quantity,
      previousQuantity: r.previousQuantity,
      newQuantity: r.newQuantity,
      referenceNote: r.referenceNote ?? '',
      performedByName: r.performedByName ?? 'System',
      transactionDate: r.transactionDate.toISOString(),
    }));
  } catch (error) {
    console.error('Failed to query stock transactions:', error);
    throw new Error('Unable to load stock movement history.', { cause: error });
  }
}

export async function recordStockTransaction(params: {
  medicineId: number;
  transactionType: 'IN' | 'OUT' | 'ADJUST';
  quantity: number;
  referenceNote: string;
  actorId: number;
  actorEmail: string;
}) {
  const result = await db.transaction(async (tx) => {
    // Lock the medicine row so concurrent stock updates cannot cause negative stock
    const [med] = await tx
      .select()
      .from(medicines)
      .where(eq(medicines.id, params.medicineId))
      .for('update');

    if (!med) {
      const notFoundErr = new Error('Medicine record not found.');
      (notFoundErr as Error & { statusCode?: number }).statusCode = 404;
      throw notFoundErr;
    }

    const validation = validateStockTransaction({
      currentQuantity: med.quantity,
      transactionType: params.transactionType,
      quantity: params.quantity,
      expiryDate: med.expiryDate,
    });

    if (!validation.allowed) {
      const badReqErr = new Error(validation.error ?? 'Invalid stock transaction.');
      (badReqErr as Error & { statusCode?: number }).statusCode = 400;
      throw badReqErr;
    }

    await tx
      .update(medicines)
      .set({
        quantity: validation.newQuantity,
        updatedAt: new Date(),
      })
      .where(eq(medicines.id, med.id));

    const [createdTx] = await tx
      .insert(stockTransactions)
      .values({
        medicineId: med.id,
        transactionType: params.transactionType,
        quantity: params.quantity,
        previousQuantity: med.quantity,
        newQuantity: validation.newQuantity,
        referenceNote: params.referenceNote,
        performedBy: params.actorId,
        transactionDate: new Date(),
      })
      .returning();

    const actionVerb =
      params.transactionType === 'IN'
        ? 'added'
        : params.transactionType === 'OUT'
          ? 'dispensed'
          : 'adjusted to';

    await tx.insert(notifications).values({
      userId: null,
      type: 'STOCK_UPDATE',
      title: `Stock Updated: ${med.name}`,
      message: `${params.quantity} unit(s) ${actionVerb} (${med.quantity} → ${validation.newQuantity}).`,
      severity: params.transactionType === 'IN' ? 'success' : 'info',
      relatedMedicineId: med.id,
      isRead: false,
    });

    return {
      transaction: createdTx,
      medicineName: med.name,
      medicineCode: med.medicineCode,
      previousQuantity: med.quantity,
      newQuantity: validation.newQuantity,
    };
  });

  await syncInventoryAlerts(true);
  await logActivity({
    userId: params.actorId,
    userEmail: params.actorEmail,
    action: `STOCK_${params.transactionType}`,
    entityType: 'medicine',
    entityId: result.medicineCode,
    details: `${result.medicineName}: ${result.previousQuantity} → ${result.newQuantity} (${params.referenceNote || 'Manual entry'})`,
  });

  return result;
}
