import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvDocument,
  classifyExpiry,
  classifyStockHealth,
  daysUntilExpiry,
  escapeCsvCell,
  validateStockTransaction,
} from './inventoryLogic';

const REF_DATE = '2026-12-30';

test('daysUntilExpiry calculates exact UTC day offsets', () => {
  assert.equal(daysUntilExpiry('2026-12-29', REF_DATE), -1);
  assert.equal(daysUntilExpiry('2026-12-30', REF_DATE), 0);
  assert.equal(daysUntilExpiry('2027-01-29', REF_DATE), 30);
  assert.equal(daysUntilExpiry('2027-03-30', REF_DATE), 90);
});

test('classifyExpiry categorizes all 5 expiry windows correctly', () => {
  const expired = classifyExpiry('2026-12-15', REF_DATE);
  assert.equal(expired.status, 'EXPIRED');
  assert.equal(expired.isDispenseBlocked, true);

  const d30 = classifyExpiry('2027-01-14', REF_DATE);
  assert.equal(d30.status, 'EXPIRING_30');
  assert.equal(d30.isDispenseBlocked, false);

  const d60 = classifyExpiry('2027-02-15', REF_DATE);
  assert.equal(d60.status, 'EXPIRING_60');

  const d90 = classifyExpiry('2027-03-20', REF_DATE);
  assert.equal(d90.status, 'EXPIRING_90');

  const safe = classifyExpiry('2027-09-01', REF_DATE);
  assert.equal(safe.status, 'SAFE');
});

test('classifyStockHealth identifies out-of-stock, low-stock, and healthy levels', () => {
  assert.equal(classifyStockHealth(0, 20), 'OUT_OF_STOCK');
  assert.equal(classifyStockHealth(20, 20), 'LOW_STOCK');
  assert.equal(classifyStockHealth(12, 20), 'LOW_STOCK');
  assert.equal(classifyStockHealth(21, 20), 'IN_STOCK');
});

test('validateStockTransaction blocks dispensing expired medicines', () => {
  const res = validateStockTransaction({
    currentQuantity: 50,
    transactionType: 'OUT',
    quantity: 5,
    expiryDate: '2026-11-01',
    referenceDate: REF_DATE,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.newQuantity, 50);
  assert.match(res.error ?? '', /Expired/);
});

test('validateStockTransaction prevents negative stock on stock-out and adjust', () => {
  const tooMuch = validateStockTransaction({
    currentQuantity: 10,
    transactionType: 'OUT',
    quantity: 12,
    expiryDate: '2027-08-01',
    referenceDate: REF_DATE,
  });
  assert.equal(tooMuch.allowed, false);
  assert.equal(tooMuch.newQuantity, 10);

  const negAdjust = validateStockTransaction({
    currentQuantity: 10,
    transactionType: 'ADJUST',
    quantity: -3,
    expiryDate: '2027-08-01',
    referenceDate: REF_DATE,
  });
  assert.equal(negAdjust.allowed, false);
});

test('validateStockTransaction computes valid IN, OUT, and ADJUST quantities', () => {
  const stockIn = validateStockTransaction({
    currentQuantity: 25,
    transactionType: 'IN',
    quantity: 15,
    expiryDate: '2027-08-01',
    referenceDate: REF_DATE,
  });
  assert.equal(stockIn.allowed, true);
  assert.equal(stockIn.newQuantity, 40);

  const stockOut = validateStockTransaction({
    currentQuantity: 25,
    transactionType: 'OUT',
    quantity: 10,
    expiryDate: '2027-08-01',
    referenceDate: REF_DATE,
  });
  assert.equal(stockOut.allowed, true);
  assert.equal(stockOut.newQuantity, 15);

  const adjust = validateStockTransaction({
    currentQuantity: 25,
    transactionType: 'ADJUST',
    quantity: 18,
    expiryDate: '2027-08-01',
    referenceDate: REF_DATE,
  });
  assert.equal(adjust.allowed, true);
  assert.equal(adjust.newQuantity, 18);
});

test('escapeCsvCell protects against formula injection and quotes commas', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Acetaminophen, 500mg'), '"Acetaminophen, 500mg"');
  const csv = buildCsvDocument(['Name', 'Qty'], [['Amoxicillin', 100]]);
  assert.equal(csv, 'Name,Qty\r\nAmoxicillin,100');
});
