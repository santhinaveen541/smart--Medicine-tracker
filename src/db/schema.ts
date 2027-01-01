import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    username: text('username'),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('pharmacist'), // 'admin' | 'pharmacist' | 'staff'
    department: text('department').notNull().default('Main Pharmacy'),
    phone: text('phone').default(''),
    avatarUrl: text('avatar_url').default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_username_unique_idx').on(table.username)],
);

export const medicineCategories = pgTable('medicine_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  contactPerson: text('contact_person').default(''),
  email: text('email').default(''),
  phone: text('phone').default(''),
  address: text('address').default(''),
  licenseNumber: text('license_number').default(''),
  status: text('status').notNull().default('active'), // 'active' | 'inactive'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const medicines = pgTable(
  'medicines',
  {
    id: serial('id').primaryKey(),
    medicineCode: text('medicine_code').notNull().unique(),
    name: text('name').notNull(),
    categoryId: integer('category_id')
      .references(() => medicineCategories.id, { onDelete: 'restrict' })
      .notNull(),
    manufacturer: text('manufacturer').notNull(),
    batchNumber: text('batch_number').notNull(),
    purchaseDate: text('purchase_date').notNull(), // YYYY-MM-DD
    expiryDate: text('expiry_date').notNull(), // YYYY-MM-DD
    quantity: integer('quantity').notNull().default(0),
    minStockThreshold: integer('min_stock_threshold').notNull().default(20),
    unitPrice: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
    supplierId: integer('supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    notes: text('notes').default(''),
    createdBy: integer('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    check('medicines_quantity_non_negative', sql`${table.quantity} >= 0`),
    check('medicines_min_threshold_non_negative', sql`${table.minStockThreshold} >= 0`),
  ],
);

export const stockTransactions = pgTable('stock_transactions', {
  id: serial('id').primaryKey(),
  medicineId: integer('medicine_id')
    .references(() => medicines.id, { onDelete: 'cascade' })
    .notNull(),
  transactionType: text('transaction_type').notNull(), // 'IN' | 'OUT' | 'ADJUST'
  quantity: integer('quantity').notNull(),
  previousQuantity: integer('previous_quantity').notNull(),
  newQuantity: integer('new_quantity').notNull(),
  referenceNote: text('reference_note').default(''),
  performedBy: integer('performed_by').references(() => users.id, {
    onDelete: 'set null',
  }),
  transactionDate: timestamp('transaction_date').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const expiryAlerts = pgTable('expiry_alerts', {
  id: serial('id').primaryKey(),
  medicineId: integer('medicine_id')
    .references(() => medicines.id, { onDelete: 'cascade' })
    .notNull(),
  alertLevel: text('alert_level').notNull(), // 'EXPIRED' | 'EXPIRING_30' | 'EXPIRING_60' | 'EXPIRING_90'
  daysRemaining: integer('days_remaining').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('active'), // 'active' | 'resolved'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(), // 'EXPIRY' | 'EXPIRED' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'STOCK_UPDATE' | 'SYSTEM'
  title: text('title').notNull(),
  message: text('message').notNull(),
  severity: text('severity').notNull().default('info'), // 'info' | 'warning' | 'danger' | 'success'
  relatedMedicineId: integer('related_medicine_id').references(() => medicines.id, {
    onDelete: 'set null',
  }),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  userEmail: text('user_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').default(''),
  details: text('details').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  medicines: many(medicines),
  transactions: many(stockTransactions),
  notifications: many(notifications),
  activityLogs: many(activityLogs),
}));

export const categoriesRelations = relations(medicineCategories, ({ many }) => ({
  medicines: many(medicines),
}));

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  medicines: many(medicines),
}));

export const medicinesRelations = relations(medicines, ({ one, many }) => ({
  category: one(medicineCategories, {
    fields: [medicines.categoryId],
    references: [medicineCategories.id],
  }),
  supplier: one(suppliers, {
    fields: [medicines.supplierId],
    references: [suppliers.id],
  }),
  creator: one(users, {
    fields: [medicines.createdBy],
    references: [users.id],
  }),
  transactions: many(stockTransactions),
  expiryAlerts: many(expiryAlerts),
}));

export const stockTransactionsRelations = relations(stockTransactions, ({ one }) => ({
  medicine: one(medicines, {
    fields: [stockTransactions.medicineId],
    references: [medicines.id],
  }),
  actor: one(users, {
    fields: [stockTransactions.performedBy],
    references: [users.id],
  }),
}));

export const expiryAlertsRelations = relations(expiryAlerts, ({ one }) => ({
  medicine: one(medicines, {
    fields: [expiryAlerts.medicineId],
    references: [medicines.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
  medicine: one(medicines, {
    fields: [notifications.relatedMedicineId],
    references: [medicines.id],
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  user: one(users, {
    fields: [activityLogs.userId],
    references: [users.id],
  }),
}));
