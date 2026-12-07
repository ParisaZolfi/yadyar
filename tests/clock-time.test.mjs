// باگ: «ساعت ۶:۳۰ عصر امروز» ساعت ۹ صبح (گذشته) ثبت می‌شد
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWhen, normText } from '../www/js/parse-time.js';

const hm = r => [r.date.getHours(), r.date.getMinutes()];
const sameDay = (r, offset = 0) => {
  const t = new Date(); t.setDate(t.getDate() + offset);
  return r.date.toDateString() === t.toDateString();
};

test('ساعت ۶:۳۰ عصر امروز', () => { const r = parseWhen('ساعت ۶:۳۰ عصر امروز'); assert.deepEqual(hm(r), [18, 30]); assert.ok(sameDay(r)); });
test('ساعت شش و نیم عصر امروز (ساعت به حروف)', () => { const r = parseWhen('ساعت شش و نیم عصر امروز'); assert.deepEqual(hm(r), [18, 30]); assert.ok(sameDay(r)); });
test('۶:۳۰ عصر امروز (بدون کلمهٔ ساعت)', () => { assert.deepEqual(hm(parseWhen('۶:۳۰ عصر امروز')), [18, 30]); });
test('شش و نیم عصر امروز (بدون کلمهٔ ساعت)', () => { assert.deepEqual(hm(parseWhen('شش و نیم عصر امروز')), [18, 30]); });
test('ساعت ۶ و ۳۰ دقیقه عصر امروز ← ۱۸:۳۰ و نه «۳۶ دقیقه دیگر»', () => { assert.deepEqual(hm(parseWhen('ساعت ۶ و ۳۰ دقیقه عصر امروز')), [18, 30]); });
test('ساعت هفت و ربع عصر امروز ← ۱۹:۱۵ و نه «۱۵ دقیقه دیگر»', () => { assert.deepEqual(hm(parseWhen('ساعت هفت و ربع عصر امروز')), [19, 15]); });
test('ساعت شش و ده دقیقه عصر امروز', () => { assert.deepEqual(hm(parseWhen('ساعت شش و ده دقیقه عصر امروز')), [18, 10]); });
test('ساعت ۶ و ربع عصر فردا', () => { const r = parseWhen('ساعت ۶ و ربع عصر فردا'); assert.deepEqual(hm(r), [18, 15]); assert.ok(sameDay(r, 1)); });
test('ساعت ۱۸:۳۰ امروز', () => { assert.deepEqual(hm(parseWhen('ساعت ۱۸:۳۰ امروز')), [18, 30]); });
test('فردا ساعت ۵ عصر (قبلاً هم درست بود)', () => { assert.deepEqual(hm(parseWhen('فردا ساعت ۵ عصر')), [17, 0]); });
test('فردا بدون ساعت هنوز ۹ صبح است', () => { assert.deepEqual(hm(parseWhen('فردا')), [9, 0]); });

test('«بیست و ۵ دقیقه» ۲۵ می‌شود و «ساعت ۶ و ۳۰ دقیقه» دست‌نخورده می‌ماند', () => {
  assert.match(normText('بیست و ۵ دقیقه دیگه'), /25 دقیقه/);
  assert.match(normText('ساعت ۶ و ۳۰ دقیقه عصر'), /ساعت 6 و 30 دقیقه/);
});

test('یادآورهای نسبی مثل قبل کار می‌کنند', () => {
  const near = (txt, min) => { const r = parseWhen(txt); assert.ok(Math.abs((r.date - Date.now()) / 60000 - min) < 1.5, txt); };
  near('سه دقیقه دیگه', 3); near('پانزده دقیقه', 15); near('دو ساعت دیگه', 120);
  near('یک ساعت و نیم دیگه', 90); near('نیم ساعت دیگه', 30); near('ربع ساعت دیگه', 15);
  near('۲ ساعت و ۱۰ دقیقه دیگه', 130); near('بیست و پنج دقیقه دیگه', 25); near('بیست و ۵ دقیقه دیگه', 25);
});
