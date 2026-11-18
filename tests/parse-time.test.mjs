import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { normDigits, normText, parseWhen } from '../www/js/parse-time.js';

// ساعت ثابت: ۱۰ نوامبر ۲۰۲۶، ۱۰:۰۰:۰۰ (به وقت محلی)
const NOW = new Date(2026, 10, 10, 10, 0, 0);
const minutesAfter = r => Math.round((r.date - NOW) / 60000);

test.beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW.getTime() }));
test.afterEach(() => mock.timers.reset());

test('ارقام فارسی و عربی به لاتین', () => {
  assert.equal(normDigits('۱۲۳٤٥'), '12345');
});

test('اعداد ۱۱ تا ۱۹ درست تبدیل می‌شوند (باگ «پانزده → ۱۰»)', () => {
  assert.match(normText('پانزده دقیقه دیگه'), /15 دقیقه/);
  assert.match(normText('یازده دقیقه'), /11 دقیقه/);
});

test('اعداد مرکب: بیست و پنج', () => {
  assert.match(normText('بیست و پنج دقیقه'), /25 دقیقه/);
});

for (const [text, min] of [
  ['سه دقیقه دیگه قرص بخورم', 3],
  ['3 دقیقه بعد', 3],
  ['۶ دقیقه بعد', 6],
  ['۷ دقیقه دیگه', 7],
  ['پانزده دقیقه دیگه', 15],
  ['یازده دقیقه دیگه', 11],
  ['بیست و پنج دقیقه دیگه', 25],
  ['دو ساعت دیگه', 120],
]) {
  test(`«${text}» → ${min} دقیقه بعد (دقیقاً)`, () => {
    const r = parseWhen(text);
    assert.equal(r.ok, true);
    assert.equal(minutesAfter(r), min);
  });
}

test('متن بدون زمان: ok نیست', () => {
  const r = parseWhen('فقط یک جمله بدون زمان');
  assert.notEqual(r && r.ok, true);
});
