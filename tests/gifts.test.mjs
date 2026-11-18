import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, parseNumber, money, short, mergePoints, usdOn, valueToday, jalaliToISO, toISO, DEFAULT_USD_POINTS } from '../www/js/gifts.js';

test('parseAmount: میلیون، هزار، ارقام فارسی و جداکننده', () => {
  assert.equal(parseAmount('۳ میلیون'), 3_000_000);
  assert.equal(parseAmount('2.5 میلیون'), 2_500_000);
  assert.equal(parseAmount('۲٫۵ میلیون'), 2_500_000);
  assert.equal(parseAmount('۳٬۰۰۰٬۰۰۰'), 3_000_000);
  assert.equal(parseAmount('500 هزار تومان'), 500_000);
  assert.equal(parseAmount('1.2 میلیارد'), 1_200_000_000);
});

test('parseAmount: ورودی نامعتبر → NaN', () => {
  assert.ok(Number.isNaN(parseAmount('abc')));
  assert.ok(Number.isNaN(parseAmount('')));
});

test('parseNumber، money و short', () => {
  assert.equal(parseNumber('۲۷۲٬۰۰۰'), 272000);
  assert.ok(Number.isNaN(parseNumber('x')));
  assert.equal(money(3000000), '۳٬۰۰۰٬۰۰۰');
  assert.equal(short(5_800_000), '۵٫۸ میلیون');
  assert.equal(short(900_000), '');
});

test('تبدیل تاریخ شمسی به ISO', () => {
  assert.equal(jalaliToISO(1405, 8, 19), '2026-11-10');
  assert.equal(toISO(2026, 3, 5), '2026-03-05');
});

test('mergePoints: مرتب می‌کند، تکراری را با فهرست بعدی عوض می‌کند و ناموجه را حذف می‌کند', () => {
  const m = mergePoints([['2025-01-02', 100], ['2025-01-01', 90]], [['2025-01-02', 110], ['bad', 5], ['2025-01-03', -1]]);
  assert.deepEqual(m, [['2025-01-01', 90], ['2025-01-02', 110]]);
});

const pts = [['2025-01-01', 100], ['2025-01-11', 400]];

test('usdOn: نقطهٔ دقیق، پیش از شروع و پس از پایان', () => {
  assert.equal(usdOn(pts, '2025-01-01'), 100);
  assert.equal(usdOn(pts, '2024-06-01'), 100);
  assert.equal(usdOn(pts, '2026-01-01'), 400);
});

test('usdOn: درون‌یابی هندسی؛ وسط ۱۰۰ و ۴۰۰ برابر ۲۰۰ است', () => {
  assert.ok(Math.abs(usdOn(pts, '2025-01-06') - 200) < 1e-6);
});

test('valueToday: ۳ میلیون وقتی دلار ۴ برابر شده، ۱۲ میلیون می‌شود', () => {
  // کادو در ۱۱ دی ۱۳۹۳ نیست؛ تاریخ ISO را مستقیم از نقاط می‌سازیم
  const gift = { amount: 3_000_000, jy: 1403, jm: 10, jd: 12 }; // ۲۰۲۵-۰۱-۰۱
  assert.equal(jalaliToISO(1403, 10, 12), '2025-01-01');
  const v = valueToday(gift, pts, '2025-01-11');
  assert.equal(v.kUsd, 4);
  assert.equal(v.usd, 12_000_000);
  assert.equal(v.usdThen, 100);
  assert.equal(v.usdNow, 400);
});

test('valueToday: نرخ دستی امروز بر نرخ جدول غالب است', () => {
  const v = valueToday({ amount: 1_000_000, jy: 1403, jm: 10, jd: 12 }, pts, '2025-01-11', 800);
  assert.equal(v.kUsd, 8);
});

test('نقاط پیش‌فرض: مرتب، مثبت و صعودی (دلار در این بازه کم نشده)', () => {
  const m = mergePoints(DEFAULT_USD_POINTS);
  assert.equal(m.length, DEFAULT_USD_POINTS.length);
  for (let i = 1; i < m.length; i++) assert.ok(m[i][1] >= m[i - 1][1], m[i][0]);
});
