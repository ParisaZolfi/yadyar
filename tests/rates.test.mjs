import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateRemote, fetchRemoteRates } from '../www/js/rates.js';
import { pickDollarFromTgju, parseTgjuHistory, plausible, upsertPoint } from '../scripts/rates-lib.mjs';
import { DEFAULT_USD_POINTS } from '../www/js/gifts.js';

const file = JSON.parse(readFileSync(new URL('../data/usd-history.json', import.meta.url), 'utf8'));

test('فایل data/usd-history.json معتبر است و با نقاط پیش‌فرض برنامه یکی است', () => {
  const v = validateRemote(file);
  assert.ok(v);
  assert.ok(v.points.length >= 5);
  assert.deepEqual(v.points.slice(0, DEFAULT_USD_POINTS.length), DEFAULT_USD_POINTS);
});

test('validateRemote: داده‌های بی‌معنی رد می‌شوند', () => {
  assert.equal(validateRemote(null), null);
  assert.equal(validateRemote({}), null);
  assert.equal(validateRemote({ points: [] }), null);
  assert.equal(validateRemote({ points: [['x', 5], ['2025-01-01', 3]] }), null);
});

test('validateRemote: نقطه‌های خراب حذف و سالم‌ها مرتب نگه داشته می‌شوند', () => {
  const v = validateRemote({ points: [['2025-02-01', 200], ['2025-01-01', 100], ['bad', 5], ['2025-03-01', -9]], updated: '2025-02-02' });
  assert.deepEqual(v.points, [['2025-01-01', 100], ['2025-02-01', 200]]);
  assert.equal(v.updated, '2025-02-02');
});

test('fetchRemoteRates: موفق', async () => {
  const fake = async () => ({ ok: true, json: async () => ({ points: [['2025-01-01', 100]] }) });
  const r = await fetchRemoteRates('https://x/y.json', fake);
  assert.deepEqual(r.points, [['2025-01-01', 100]]);
});

test('fetchRemoteRates: خطای شبکه، HTTP خراب یا داده نامعتبر → null', async () => {
  assert.equal(await fetchRemoteRates('https://x', async () => { throw new Error('offline'); }), null);
  assert.equal(await fetchRemoteRates('https://x', async () => ({ ok: false })), null);
  assert.equal(await fetchRemoteRates('https://x', async () => ({ ok: true, json: async () => ({}) })), null);
  assert.equal(await fetchRemoteRates('', async () => ({ ok: true })), null);
});

test('tgju: نرخ ریال به تومان تبدیل می‌شود', () => {
  assert.equal(pickDollarFromTgju({ current: { price_dollar_rl: { p: '2,720,000' } } }), 272000);
  assert.equal(pickDollarFromTgju({}), null);
});

test('تاریخچهٔ tgju: ردیف‌های نمونه خوانده می‌شوند و ردیف خراب رد می‌شود', () => {
  const rows = parseTgjuHistory({ data: [
    ['2,700,000', '2,690,000', '2,730,000', '2,720,000', '<span>+1</span>', '0.1', '2025/11/05', '1404/08/14'],
    ['bad'], ['1', '2', '3', 'x', '', '', '2025/11/04'],
  ] });
  assert.deepEqual(rows, [['2025-11-05', 272000]]);
});

test('plausible: جهش غیرمنطقی رد می‌شود', () => {
  assert.equal(plausible(272000, 275000), true);
  assert.equal(plausible(272000, 27200), false);
  assert.equal(plausible(272000, NaN), false);
});

test('upsertPoint: جایگزین همان تاریخ و مرتب', () => {
  assert.deepEqual(upsertPoint([['2025-01-02', 2], ['2025-01-01', 1]], '2025-01-02', 5), [['2025-01-01', 1], ['2025-01-02', 5]]);
});
