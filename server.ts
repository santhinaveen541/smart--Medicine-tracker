import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { desc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  expiryAlerts,
  medicineCategories,
  medicines,
  notifications,
  stockTransactions,
  suppliers,
  users,
} from './src/db/schema.ts';
import {
  enrichMedicineRows,
  ensureStarterData,
  getDashboardSummary,
  getStockTransactions,
  logActivity,
  recordStockTransaction,
  syncInventoryAlerts,
} from './src/db/services.ts';
import {
  publicUserColumns,
  requireAuth,
  requireRole,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  createSessionToken,
  hashPassword,
  verifyPassword,
} from './src/utils/authCrypto.ts';
import { buildCsvDocument, parseIsoDateUtc } from './src/utils/inventoryLogic.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-friendly for AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Validation Schemas
const isoDateSchema = z.string().refine(
  (val) => {
    try {
      parseIsoDateUtc(val);
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Please provide a valid date in YYYY-MM-DD format.' },
);

const medicineCreateSchema = z.object({
  medicineCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(160),
  categoryId: z.coerce.number().int().positive(),
  manufacturer: z.string().trim().min(2).max(120),
  batchNumber: z.string().trim().min(2).max(60),
  purchaseDate: isoDateSchema,
  expiryDate: isoDateSchema,
  quantity: z.coerce.number().int().min(0).max(1_000_000),
  minStockThreshold: z.coerce.number().int().min(0).max(1_000_000).default(20),
  unitPrice: z.coerce.number().positive().max(1_000_000),
  supplierId: z.coerce.number().int().positive().nullable().optional(),
  notes: z.string().trim().max(500).optional().default(''),
});

const medicineUpdateSchema = medicineCreateSchema.partial();

const stockTxSchema = z.object({
  medicineId: z.coerce.number().int().positive(),
  transactionType: z.enum(['IN', 'OUT', 'ADJUST']),
  quantity: z.coerce.number().int().min(0).max(1_000_000),
  referenceNote: z.string().trim().max(300).optional().default(''),
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(250).optional().default(''),
});

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactPerson: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email('Enter a valid email address.').or(z.literal('')).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
  licenseNumber: z.string().trim().max(80).optional().default(''),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(40).optional().default(''),
});

const adminUserUpdateSchema = z.object({
  role: z.enum(['admin', 'pharmacist', 'staff']),
  department: z.string().trim().min(2).max(100).optional(),
  isActive: z.boolean().optional(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(32, 'Username must be 32 characters or fewer.')
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Username may only contain letters, numbers, dots, underscores, or hyphens.',
    ),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  department: z.string().trim().min(2).max(100).optional().default('Main Pharmacy'),
  phone: z.string().trim().max(40).optional().default(''),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be 128 characters or fewer.'),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your username or email address.').max(160),
  password: z.string().min(1, 'Enter your password.').max(128),
});

function parseIdParam(raw: string): number | null {
  const num = Number.parseInt(raw, 10);
  if (!Number.isFinite(num) || num <= 0 || String(num) !== raw) return null;
  return num;
}

function handleRouteError(res: Response, error: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  const pgCode = (error as { code?: string; cause?: { code?: string } })?.code
    ?? (error as { cause?: { code?: string } })?.cause?.code;
  if (pgCode === '23505') {
    res.status(409).json({ error: 'A record with this unique name or code already exists.' });
    return;
  }
  if (pgCode === '23503') {
    res.status(400).json({ error: 'Cannot complete operation because related records depend on this item.' });
    return;
  }
  const status = (error as { statusCode?: number })?.statusCode ?? 500;
  const message =
    status < 500 && error instanceof Error ? error.message : fallbackMessage;
  res.status(status).json({ error: message });
}

// Public health endpoint (no sensitive info)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Auth & Bootstrap
app.post('/api/auth/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
    return;
  }

  const normalizedUsername = parsed.data.username.toLowerCase();
  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const existing = await db
      .select({ id: users.id, email: users.email, username: users.username })
      .from(users)
      .where(or(eq(users.email, normalizedEmail), eq(users.username, normalizedUsername)))
      .limit(1);

    if (existing[0]) {
      const conflictField =
        existing[0].username === normalizedUsername ? 'username' : 'email address';
      res.status(409).json({
        error: `An account with that ${conflictField} already exists.`,
      });
      return;
    }

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);

    const passwordHash = await hashPassword(parsed.data.password);
    const localUid = `local_${crypto.randomUUID()}`;
    const role = count === 0 ? 'admin' : 'pharmacist';
    const department =
      parsed.data.department?.trim() ||
      (role === 'admin' ? 'Pharmacy Administration' : 'Main Pharmacy');

    const [created] = await db
      .insert(users)
      .values({
        uid: localUid,
        username: normalizedUsername,
        email: normalizedEmail,
        passwordHash,
        fullName: parsed.data.fullName,
        role,
        department,
        phone: parsed.data.phone,
        isActive: true,
      })
      .returning(publicUserColumns);

    await ensureStarterData(created.id, created.email);
    await syncInventoryAlerts(false);

    await logActivity({
      userId: created.id,
      userEmail: created.email,
      action: 'USER_REGISTER',
      entityType: 'user',
      entityId: String(created.id),
      details: `Registered manual account @${normalizedUsername} (${created.role}).`,
    });

    const token = createSessionToken({
      sub: created.id,
      uid: created.uid,
      role: created.role,
    });

    res.status(201).json({ token, user: created });
  } catch (error) {
    handleRouteError(res, error, 'Unable to create account right now.');
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sign-in details.' });
    return;
  }

  const identifier = parsed.data.identifier.toLowerCase();

  try {
    const [account] = await db
      .select({
        ...publicUserColumns,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(or(eq(users.email, identifier), eq(users.username, identifier)))
      .limit(1);

    if (!account || !account.passwordHash) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    const valid = await verifyPassword(parsed.data.password, account.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    if (!account.isActive) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    await ensureStarterData(account.id, account.email);
    await syncInventoryAlerts(false);

    await logActivity({
      userId: account.id,
      userEmail: account.email,
      action: 'USER_LOGIN',
      entityType: 'user',
      entityId: String(account.id),
      details: `Signed in via username/password.`,
    });

    const { passwordHash: _omit, ...safeUser } = account;
    void _omit;

    const token = createSessionToken({
      sub: safeUser.id,
      uid: safeUser.uid,
      role: safeUser.role,
    });

    res.json({ token, user: safeUser });
  } catch (error) {
    handleRouteError(res, error, 'Unable to sign in right now.');
  }
});

app.post('/api/auth/sync', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.dbUser!;
    await ensureStarterData(user.id, user.email);
    await syncInventoryAlerts(false);
    res.json({ user });
  } catch (error) {
    handleRouteError(res, error, 'Unable to initialize session.');
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.dbUser });
});

app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile details.' });
    return;
  }
  try {
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        department: parsed.data.department,
        phone: parsed.data.phone,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning(publicUserColumns);

    await logActivity({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'PROFILE_UPDATE',
      entityType: 'user',
      entityId: String(req.dbUser!.id),
      details: `Updated profile details for ${parsed.data.fullName}.`,
    });

    res.json({ user: updated });
  } catch (error) {
    handleRouteError(res, error, 'Unable to update profile.');
  }
});

// Dashboard summary
app.get('/api/dashboard/summary', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureStarterData(req.dbUser!.id, req.dbUser!.email);
    const summary = await getDashboardSummary();
    res.json(summary);
  } catch (error) {
    handleRouteError(res, error, 'Unable to load dashboard summary.');
  }
});

// Categories
app.get('/api/categories', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: medicineCategories.id,
        name: medicineCategories.name,
        description: medicineCategories.description,
        createdAt: medicineCategories.createdAt,
        updatedAt: medicineCategories.updatedAt,
        medicineCount: sql<number>`count(${medicines.id})::int`,
      })
      .from(medicineCategories)
      .leftJoin(medicines, eq(medicines.categoryId, medicineCategories.id))
      .groupBy(medicineCategories.id)
      .orderBy(medicineCategories.name);
    res.json({ categories: rows });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load medicine categories.');
  }
});

app.post(
  '/api/categories',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid category data.' });
      return;
    }
    try {
      const [created] = await db
        .insert(medicineCategories)
        .values({
          name: parsed.data.name,
          description: parsed.data.description,
        })
        .returning();

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'CATEGORY_CREATE',
        entityType: 'category',
        entityId: String(created.id),
        details: `Created category "${created.name}".`,
      });
      res.status(201).json({ category: created });
    } catch (error) {
      handleRouteError(res, error, 'Unable to create category.');
    }
  },
);

app.put(
  '/api/categories/:id',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const id = parseIdParam(String(req.params['id']));
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    const parsed = categorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid category data.' });
      return;
    }
    try {
      const [updated] = await db
        .update(medicineCategories)
        .set({
          name: parsed.data.name,
          description: parsed.data.description,
          updatedAt: new Date(),
        })
        .where(eq(medicineCategories.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'CATEGORY_UPDATE',
        entityType: 'category',
        entityId: String(id),
        details: `Updated category "${updated.name}".`,
      });
      res.json({ category: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update category.');
    }
  },
);

app.delete(
  '/api/categories/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res: Response) => {
    const id = parseIdParam(String(req.params['id']));
    if (!id) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    try {
      const [deleted] = await db
        .delete(medicineCategories)
        .where(eq(medicineCategories.id, id))
        .returning();
      if (!deleted) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'CATEGORY_DELETE',
        entityType: 'category',
        entityId: String(id),
        details: `Deleted category "${deleted.name}".`,
      });
      res.json({ deletedId: id });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete category.');
    }
  },
);

// Suppliers
app.get('/api/suppliers', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: suppliers.id,
        name: suppliers.name,
        contactPerson: suppliers.contactPerson,
        email: suppliers.email,
        phone: suppliers.phone,
        address: suppliers.address,
        licenseNumber: suppliers.licenseNumber,
        status: suppliers.status,
        createdAt: suppliers.createdAt,
        updatedAt: suppliers.updatedAt,
        medicineCount: sql<number>`count(${medicines.id})::int`,
      })
      .from(suppliers)
      .leftJoin(medicines, eq(medicines.supplierId, suppliers.id))
      .groupBy(suppliers.id)
      .orderBy(suppliers.name);
    res.json({ suppliers: rows });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load suppliers.');
  }
});

app.post(
  '/api/suppliers',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const parsed = supplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid supplier data.' });
      return;
    }
    try {
      const [created] = await db.insert(suppliers).values(parsed.data).returning();
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'SUPPLIER_CREATE',
        entityType: 'supplier',
        entityId: String(created.id),
        details: `Added supplier "${created.name}".`,
      });
      res.status(201).json({ supplier: created });
    } catch (error) {
      handleRouteError(res, error, 'Unable to add supplier.');
    }
  },
);

app.put(
  '/api/suppliers/:id',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const id = parseIdParam(String(req.params['id']));
    if (!id) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    const parsed = supplierSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid supplier data.' });
      return;
    }
    try {
      const [updated] = await db
        .update(suppliers)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(suppliers.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'SUPPLIER_UPDATE',
        entityType: 'supplier',
        entityId: String(id),
        details: `Updated supplier "${updated.name}".`,
      });
      res.json({ supplier: updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update supplier.');
    }
  },
);

app.delete(
  '/api/suppliers/:id',
  requireAuth,
  requireRole(['admin']),
  async (req: AuthRequest, res: Response) => {
    const id = parseIdParam(String(req.params['id']));
    if (!id) {
      res.status(400).json({ error: 'Invalid supplier ID.' });
      return;
    }
    try {
      const [deleted] = await db.delete(suppliers).where(eq(suppliers.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'SUPPLIER_DELETE',
        entityType: 'supplier',
        entityId: String(id),
        details: `Deleted supplier "${deleted.name}".`,
      });
      res.json({ deletedId: id });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete supplier.');
    }
  },
);

// Medicines CRUD + search + filter + pagination
app.get('/api/medicines', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureStarterData(req.dbUser!.id, req.dbUser!.email);
    const search = String(req.query['search'] ?? '').trim().toLowerCase();
    const categoryIdParam = String(req.query['categoryId'] ?? '').trim();
    const expiryFilter = String(req.query['expiryStatus'] ?? '').trim();
    const stockFilter = String(req.query['stockStatus'] ?? '').trim();
    const page = Math.max(1, Number.parseInt(String(req.query['page'] ?? '1'), 10) || 1);
    const pageSize = Math.min(
      200,
      Math.max(1, Number.parseInt(String(req.query['pageSize'] ?? '25'), 10) || 25),
    );

    let list = await enrichMedicineRows();

    if (search) {
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(search) ||
          m.medicineCode.toLowerCase().includes(search) ||
          m.batchNumber.toLowerCase().includes(search) ||
          m.manufacturer.toLowerCase().includes(search) ||
          m.supplierName.toLowerCase().includes(search),
      );
    }

    if (categoryIdParam && categoryIdParam !== 'all') {
      const catId = Number.parseInt(categoryIdParam, 10);
      if (Number.isFinite(catId)) {
        list = list.filter((m) => m.categoryId === catId);
      }
    }

    if (expiryFilter && expiryFilter !== 'all') {
      if (expiryFilter === 'EXPIRING_SOON') {
        list = list.filter(
          (m) =>
            m.expiryStatus === 'EXPIRING_30' ||
            m.expiryStatus === 'EXPIRING_60' ||
            m.expiryStatus === 'EXPIRING_90',
        );
      } else {
        list = list.filter((m) => m.expiryStatus === expiryFilter);
      }
    }

    if (stockFilter && stockFilter !== 'all') {
      if (stockFilter === 'LOW_OR_OUT') {
        list = list.filter(
          (m) => m.stockHealth === 'LOW_STOCK' || m.stockHealth === 'OUT_OF_STOCK',
        );
      } else {
        list = list.filter((m) => m.stockHealth === stockFilter);
      }
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const items = list.slice((safePage - 1) * pageSize, safePage * pageSize);

    res.json({
      medicines: items,
      pagination: { page: safePage, pageSize, total, totalPages },
    });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load medicines.');
  }
});

app.post(
  '/api/medicines',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const parsed = medicineCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid medicine details.' });
      return;
    }
    const data = parsed.data;
    if (parseIsoDateUtc(data.expiryDate) < parseIsoDateUtc(data.purchaseDate)) {
      res.status(400).json({ error: 'Expiry date must be on or after the purchase date.' });
      return;
    }

    try {
      const [created] = await db
        .insert(medicines)
        .values({
          medicineCode: data.medicineCode.toUpperCase(),
          name: data.name,
          categoryId: data.categoryId,
          manufacturer: data.manufacturer,
          batchNumber: data.batchNumber.toUpperCase(),
          purchaseDate: data.purchaseDate,
          expiryDate: data.expiryDate,
          quantity: data.quantity,
          minStockThreshold: data.minStockThreshold,
          unitPrice: data.unitPrice.toFixed(2),
          supplierId: data.supplierId ?? null,
          notes: data.notes,
          createdBy: req.dbUser!.id,
        })
        .returning();

      if (data.quantity > 0) {
        await db.insert(stockTransactions).values({
          medicineId: created.id,
          transactionType: 'IN',
          quantity: data.quantity,
          previousQuantity: 0,
          newQuantity: data.quantity,
          referenceNote: `Initial inventory intake (${created.batchNumber})`,
          performedBy: req.dbUser!.id,
          transactionDate: new Date(),
        });
      }

      await syncInventoryAlerts(true);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'MEDICINE_CREATE',
        entityType: 'medicine',
        entityId: created.medicineCode,
        details: `Added ${created.name} (Batch ${created.batchNumber}, Qty ${created.quantity}).`,
      });

      const all = await enrichMedicineRows();
      res.status(201).json({ medicine: all.find((m) => m.id === created.id) ?? created });
    } catch (error) {
      handleRouteError(res, error, 'Unable to add medicine.');
    }
  },
);

app.put(
  '/api/medicines/:id',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const id = parseIdParam(String(req.params['id']));
    if (!id) {
      res.status(400).json({ error: 'Invalid medicine ID.' });
      return;
    }
    const parsed = medicineUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid medicine update.' });
      return;
    }
    try {
      const [existing] = await db.select().from(medicines).where(eq(medicines.id, id));
      if (!existing) {
        res.status(404).json({ error: 'Medicine record not found.' });
        return;
      }

      const d = parsed.data;
      const nextPurchase = d.purchaseDate ?? existing.purchaseDate;
      const nextExpiry = d.expiryDate ?? existing.expiryDate;
      if (parseIsoDateUtc(nextExpiry) < parseIsoDateUtc(nextPurchase)) {
        res.status(400).json({ error: 'Expiry date must be on or after the purchase date.' });
        return;
      }

      const [updated] = await db
        .update(medicines)
        .set({
          medicineCode: d.medicineCode ? d.medicineCode.toUpperCase() : existing.medicineCode,
          name: d.name ?? existing.name,
          categoryId: d.categoryId ?? existing.categoryId,
          manufacturer: d.manufacturer ?? existing.manufacturer,
          batchNumber: d.batchNumber ? d.batchNumber.toUpperCase() : existing.batchNumber,
          purchaseDate: nextPurchase,
          expiryDate: nextExpiry,
          quantity: d.quantity ?? existing.quantity,
          minStockThreshold: d.minStockThreshold ?? existing.minStockThreshold,
          unitPrice: d.unitPrice !== undefined ? d.unitPrice.toFixed(2) : existing.unitPrice,
          supplierId: d.supplierId !== undefined ? d.supplierId : existing.supplierId,
          notes: d.notes !== undefined ? d.notes : existing.notes,
          updatedAt: new Date(),
        })
        .where(eq(medicines.id, id))
        .returning();

      if (d.quantity !== undefined && d.quantity !== existing.quantity) {
        await db.insert(stockTransactions).values({
          medicineId: id,
          transactionType: 'ADJUST',
          quantity: d.quantity,
          previousQuantity: existing.quantity,
          newQuantity: d.quantity,
          referenceNote: 'Stock count adjusted via medicine edit',
          performedBy: req.dbUser!.id,
          transactionDate: new Date(),
        });
      }

      await syncInventoryAlerts(true);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'MEDICINE_UPDATE',
        entityType: 'medicine',
        entityId: updated.medicineCode,
        details: `Updated details for ${updated.name}.`,
      });

      const all = await enrichMedicineRows();
      res.json({ medicine: all.find((m) => m.id === id) ?? updated });
    } catch (error) {
      handleRouteError(res, error, 'Unable to update medicine.');
    }
  },
);

app.delete(
  '/api/medicines/:id',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const id = parseIdParam(String(req.params['id']));
    if (!id) {
      res.status(400).json({ error: 'Invalid medicine ID.' });
      return;
    }
    try {
      const [deleted] = await db.delete(medicines).where(eq(medicines.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Medicine record not found.' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'MEDICINE_DELETE',
        entityType: 'medicine',
        entityId: deleted.medicineCode,
        details: `Removed ${deleted.name} (Batch ${deleted.batchNumber}) from inventory.`,
      });
      res.json({ deletedId: id });
    } catch (error) {
      handleRouteError(res, error, 'Unable to delete medicine.');
    }
  },
);

// Expiry Monitor & Alert History
app.get('/api/expiry/alerts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureStarterData(req.dbUser!.id, req.dbUser!.email);
    await syncInventoryAlerts(false);
    const meds = await enrichMedicineRows();
    const alertHistory = await db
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
      .orderBy(expiryAlerts.status, expiryAlerts.daysRemaining);

    res.json({
      medicines: meds,
      alerts: alertHistory,
    });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load expiry monitoring data.');
  }
});

// Stock Transactions
app.get('/api/stock/transactions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const startDate = req.query['startDate'] ? String(req.query['startDate']) : undefined;
    const endDate = req.query['endDate'] ? String(req.query['endDate']) : undefined;
    const medIdRaw = req.query['medicineId'] ? Number.parseInt(String(req.query['medicineId']), 10) : undefined;
    const transactions = await getStockTransactions({
      startDate,
      endDate,
      medicineId: medIdRaw && Number.isFinite(medIdRaw) ? medIdRaw : undefined,
    });
    res.json({ transactions });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load stock transactions.');
  }
});

app.post(
  '/api/stock/transactions',
  requireAuth,
  requireRole(['admin', 'pharmacist']),
  async (req: AuthRequest, res: Response) => {
    const parsed = stockTxSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid transaction details.' });
      return;
    }
    try {
      const outcome = await recordStockTransaction({
        ...parsed.data,
        actorId: req.dbUser!.id,
        actorEmail: req.dbUser!.email,
      });
      res.status(201).json(outcome);
    } catch (error) {
      handleRouteError(res, error, 'Unable to record stock transaction.');
    }
  },
);

// Notifications & Alerts
app.get('/api/notifications', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(notifications.isRead, desc(notifications.createdAt))
      .limit(100);
    res.json({ notifications: rows });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load notifications.');
  }
});

app.post('/api/notifications/sync', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await syncInventoryAlerts(true);
    await logActivity({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'ALERT_SYNC',
      entityType: 'notifications',
      details: 'Executed manual expiry and stock alert scan.',
    });
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(notifications.isRead, desc(notifications.createdAt))
      .limit(100);
    res.json({ notifications: rows });
  } catch (error) {
    handleRouteError(res, error, 'Unable to refresh alerts.');
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = parseIdParam(String(req.params['id']));
  if (!id) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  try {
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  } catch (error) {
    handleRouteError(res, error, 'Unable to mark notification as read.');
  }
});

app.patch('/api/notifications/read-all', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.isRead, false));
    res.json({ success: true });
  } catch (error) {
    handleRouteError(res, error, 'Unable to mark notifications as read.');
  }
});

// Reports & CSV Exports
app.get('/api/reports/overview', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const startDate = req.query['startDate'] ? String(req.query['startDate']) : undefined;
    const endDate = req.query['endDate'] ? String(req.query['endDate']) : undefined;
    const summary = await getDashboardSummary();
    const transactions = await getStockTransactions({ startDate, endDate, limit: 250 });
    const medicinesList = await enrichMedicineRows();
    res.json({ summary, transactions, medicines: medicinesList });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load reports data.');
  }
});

app.get('/api/reports/export', requireAuth, async (req: AuthRequest, res: Response) => {
  const reportType = String(req.query['type'] ?? 'medicines');
  const startDate = req.query['startDate'] ? String(req.query['startDate']) : undefined;
  const endDate = req.query['endDate'] ? String(req.query['endDate']) : undefined;

  try {
    let filename = `meditrack-${reportType}.csv`;
    let csv = '';

    if (reportType === 'expiry') {
      const meds = (await enrichMedicineRows()).filter((m) => m.expiryStatus !== 'SAFE');
      csv = buildCsvDocument(
        ['Code', 'Medicine Name', 'Category', 'Batch', 'Expiry Date', 'Days Remaining', 'Status', 'Qty', 'Dispense Status'],
        meds.map((m) => [
          m.medicineCode,
          m.name,
          m.categoryName,
          m.batchNumber,
          m.expiryDate,
          m.daysRemaining,
          m.expiryLabel,
          m.quantity,
          m.isDispenseBlocked ? 'Blocked' : 'Allowed',
        ]),
      );
    } else if (reportType === 'stock-movements') {
      const txs = await getStockTransactions({ startDate, endDate, limit: 1000 });
      csv = buildCsvDocument(
        ['Date', 'Code', 'Medicine Name', 'Type', 'Qty', 'Previous Qty', 'New Qty', 'Reference', 'Performed By'],
        txs.map((t) => [
          t.transactionDate.slice(0, 10),
          t.medicineCode,
          t.medicineName,
          t.transactionType,
          t.quantity,
          t.previousQuantity,
          t.newQuantity,
          t.referenceNote,
          t.performedByName,
        ]),
      );
    } else if (reportType === 'low-stock') {
      const meds = (await enrichMedicineRows()).filter(
        (m) => m.stockHealth === 'LOW_STOCK' || m.stockHealth === 'OUT_OF_STOCK',
      );
      csv = buildCsvDocument(
        ['Code', 'Medicine Name', 'Category', 'Current Qty', 'Min Threshold', 'Stock Status', 'Supplier'],
        meds.map((m) => [
          m.medicineCode,
          m.name,
          m.categoryName,
          m.quantity,
          m.minStockThreshold,
          m.stockHealth,
          m.supplierName,
        ]),
      );
    } else {
      filename = 'meditrack-inventory.csv';
      const meds = await enrichMedicineRows();
      csv = buildCsvDocument(
        ['Code', 'Medicine Name', 'Category', 'Manufacturer', 'Batch', 'Purchase Date', 'Expiry Date', 'Expiry Status', 'Qty', 'Min Threshold', 'Unit Price', 'Total Value', 'Supplier'],
        meds.map((m) => [
          m.medicineCode,
          m.name,
          m.categoryName,
          m.manufacturer,
          m.batchNumber,
          m.purchaseDate,
          m.expiryDate,
          m.expiryLabel,
          m.quantity,
          m.minStockThreshold,
          m.unitPrice,
          m.inventoryValue.toFixed(2),
          m.supplierName,
        ]),
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (error) {
    handleRouteError(res, error, 'Unable to export CSV report.');
  }
});

// Admin endpoints
app.get('/api/admin/users', requireAuth, requireRole(['admin']), async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select(publicUserColumns)
      .from(users)
      .orderBy(desc(users.createdAt));
    res.json({ users: rows });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load users.');
  }
});

app.patch('/api/admin/users/:id', requireAuth, requireRole(['admin']), async (req: AuthRequest, res: Response) => {
  const id = parseIdParam(String(req.params['id']));
  if (!id) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  const parsed = adminUserUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid user update.' });
    return;
  }
  if (id === req.dbUser!.id && parsed.data.isActive === false) {
    res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
    return;
  }
  try {
    const [existing] = await db.select(publicUserColumns).from(users).where(eq(users.id, id));
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({
        role: parsed.data.role,
        department: parsed.data.department ?? existing.department,
        isActive: parsed.data.isActive ?? existing.isActive,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning(publicUserColumns);

    await logActivity({
      userId: req.dbUser!.id,
      userEmail: req.dbUser!.email,
      action: 'USER_ROLE_UPDATE',
      entityType: 'user',
      entityId: String(id),
      details: `Updated ${updated.email} role to ${updated.role} (${updated.isActive ? 'active' : 'inactive'}).`,
    });
    res.json({ user: updated });
  } catch (error) {
    handleRouteError(res, error, 'Unable to update user.');
  }
});

app.get('/api/admin/activity-logs', requireAuth, requireRole(['admin', 'pharmacist']), async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(200);
    res.json({ logs: rows });
  } catch (error) {
    handleRouteError(res, error, 'Unable to load activity logs.');
  }
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediTrack server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
