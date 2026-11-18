import test from 'node:test';
import assert from 'node:assert/strict';
import { g_to_j, j_to_g } from '../www/js/jalali.js';

const fmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });
const truth = d => { const p = fmt.formatToParts(d); const g = t => +p.find(x => x.type === t).value; return [g('year'), g('month'), g('day')]; };

test('نوروز ۱۴۰۵ = ۲۱ مارس ۲۰۲۶', () => {
  assert.deepEqual(g_to_j(2026, 3, 21), [1405, 1, 1]);
});

test('۱۰ نوامبر ۲۰۲۶ = ۱۹ آبان ۱۴۰۵', () => {
  assert.deepEqual(g_to_j(2026, 11, 10), [1405, 8, 19]);
});

test('g_to_j با تقویم رسمی (Intl) برای ۴ سال یکی است', () => {
  for (let t = new Date(2026, 0, 1, 12); t < new Date(2030, 0, 1); t = new Date(t.getTime() + 864e5)) {
    assert.deepEqual(g_to_j(t.getFullYear(), t.getMonth() + 1, t.getDate()), truth(t), t.toDateString());
  }
});

test('رفت‌وبرگشت شمسی⇄میلادی برای ۱۱ سال بدون خطا (باگ «دو روز جلوتر»)', () => {
  for (let t = new Date(2024, 0, 1, 12); t < new Date(2035, 0, 1); t = new Date(t.getTime() + 864e5)) {
    const g = [t.getFullYear(), t.getMonth() + 1, t.getDate()];
    assert.deepEqual(j_to_g(...g_to_j(...g)), g, t.toDateString());
  }
});

test('j_to_g: ۱۹ آبان ۱۴۰۵ = ۱۰ نوامبر ۲۰۲۶', () => {
  assert.deepEqual(j_to_g(1405, 8, 19), [2026, 11, 10]);
});

import { jalaliMonthLength, jalaliFirstWeekday } from '../www/js/jalali.js';

test('طول ماه‌ها: ۶ ماه اول ۳۱، ۵ ماه بعد ۳۰، اسفند ۲۹ یا ۳۰ (سال کبیسه)', () => {
  assert.equal(jalaliMonthLength(1405, 1), 31);
  assert.equal(jalaliMonthLength(1405, 6), 31);
  assert.equal(jalaliMonthLength(1405, 7), 30);
  assert.equal(jalaliMonthLength(1405, 11), 30);
  assert.equal(jalaliMonthLength(1404, 12), 29);
  assert.equal(jalaliMonthLength(1403, 12), 30);
});

test('مجموع روزهای سال: ۳۶۵ یا ۳۶۶', () => {
  for (const y of [1403, 1404, 1405, 1408]) {
    let sum = 0; for (let m = 1; m <= 12; m++) sum += jalaliMonthLength(y, m);
    assert.ok(sum === 365 || sum === 366, `${y}: ${sum}`);
  }
  let s1403 = 0; for (let m = 1; m <= 12; m++) s1403 += jalaliMonthLength(1403, m);
  assert.equal(s1403, 366);
});

test('روز هفتهٔ اول ماه: ۱ فروردین ۱۴۰۵ شنبه است (۰)', () => {
  assert.equal(jalaliFirstWeekday(1405, 1), 0);
});
