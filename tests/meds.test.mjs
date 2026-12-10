import test from 'node:test';
import assert from 'node:assert/strict';
import { normTime, normalizeMed, normalizeStore, dueOn, dayStatus, streakOf, weekDots, compliance, buildReport, reportDays, reportText,
  buildProgram, programText, importMeds, encodeCode, decodeCode, sanitizeReport, medAllIds, medMainId, medNagId, isoAddDays, freeN, doseKey } from '../www/js/meds.js';

const mk = (n, times, created = '2026-12-01', name = 'متفورمین') => ({ id: 100 + n, n, name, dose: '۱ قرص', times, created });
const take = (log, iso, med, time) => { (log[iso] = log[iso] || {})[doseKey(med.id, time)] = new Date(iso + 'T08:00:00').getTime(); };
const T = '2026-12-08';

test('ساعت نامعتبر رد می‌شود', () => { assert.equal(normTime('8:05'), '08:05'); assert.equal(normTime('25:00'), null); assert.equal(normTime(''), null); });
test('دارو بدون نام یا ساعت معتبر نیست؛ ساعت‌ها مرتب و یکتا می‌شوند', () => {
  assert.equal(normalizeMed({ name: '', times: ['08:00'] }, 1), null);
  assert.equal(normalizeMed({ name: 'x', times: ['99:99'] }, 1), null);
  assert.deepEqual(normalizeMed({ name: 'x', times: ['20:00', '08:00', '08:00'] }, 1).times, ['08:00', '20:00']);
});
test('داده خراب به حالت خالی برمی‌گردد', () => { assert.deepEqual(normalizeStore('خراب', T), { meds: [], log: {}, who: '' }); });

test('نوبت‌های روز فقط از تاریخ شروع دارو', () => {
  const m = mk(1, ['08:00', '20:00'], '2026-12-05');
  assert.equal(dueOn([m], '2026-12-04').length, 0); assert.equal(dueOn([m], '2026-12-05').length, 2);
});

test('استریک: روزهای کامل پیاپی', () => {
  const m = mk(1, ['08:00'], '2026-12-04'), log = {};
  for (const d of ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']) take(log, d, m, '08:00');
  assert.deepEqual(streakOf([m], log, T), { current: 4, best: 4 });    // امروز هنوز ناتمام است ولی نمی‌شکند
  take(log, T, m, '08:00');
  assert.deepEqual(streakOf([m], log, T), { current: 5, best: 5 });
});
test('استریک: یک روز جاافتاده آن را صفر می‌کند ولی بهترین می‌ماند', () => {
  const m = mk(1, ['08:00'], '2026-12-01'), log = {};
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) take(log, d, m, '08:00');   // ۴ و ۵ جا افتاد
  for (const d of ['2026-12-06', '2026-12-07']) take(log, d, m, '08:00');
  assert.deepEqual(streakOf([m], log, T), { current: 2, best: 3 });
});
test('استریک: نصفه‌خورده (یکی از دو نوبت) روز کامل حساب نمی‌شود', () => {
  const m = mk(1, ['08:00', '20:00'], '2026-12-06'), log = {};
  take(log, '2026-12-06', m, '08:00'); take(log, '2026-12-06', m, '20:00'); take(log, '2026-12-07', m, '08:00');
  assert.equal(streakOf([m], log, T).current, 0);
});
test('استریک بدون دارو صفر است', () => assert.deepEqual(streakOf([], {}, T), { current: 0, best: 0 }));

test('نقطه‌های هفته و درصد پایبندی', () => {
  const m = mk(1, ['08:00'], '2026-12-01'), log = {};
  for (const d of ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) take(log, d, m, '08:00');
  const dots = weekDots([m], log, T);
  assert.equal(dots.length, 7); assert.equal(dots[6].state, 'today'); assert.equal(dots[5].state, 'miss');
  assert.equal(compliance([m], log, T, 7), Math.round(4 * 100 / 7));
  assert.equal(compliance([], {}, T, 7), null);
});

test('گزارش ← کد ← گزارش، بدون از دست رفتن اطلاعات (با حروف فارسی)', () => {
  const m = mk(1, ['08:00', '20:00'], '2026-12-05', 'قرص فشار'), log = {};
  take(log, '2026-12-05', m, '08:00'); take(log, '2026-12-06', m, '08:00'); take(log, '2026-12-06', m, '20:00');
  const rep = buildReport('مادربزرگ', [m], log, T);
  const back = decodeCode('سلام\n' + reportText(rep) + '\n\n' + encodeCode('R', rep));
  assert.equal(back.kind, 'R'); assert.equal(back.data.w, 'مادربزرگ'); assert.equal(back.data.m[0], 'قرص فشار — ۱ قرص');
  const days = reportDays(back.data); assert.equal(days[0].iso, T); assert.equal(days.find(x => x.iso === '2026-12-06').taken, 2);
  assert.match(reportText(rep), /مادربزرگ/);
});
test('کد خراب یا دست‌کاری‌شده رد می‌شود و HTML نمی‌ماند', () => {
  assert.equal(decodeCode('YYR1.@@@'), null); assert.equal(decodeCode('hello'), null); assert.equal(decodeCode(''), null);
  const evil = sanitizeReport({ v: 1, w: '<img onerror=x>', a: T, c: 1, b: 1, m: ['<b>x</b>'], d: [[T, [[0, '08:00', 0], [9, '08:00', 0], [0, 'bad', 0]]]] });
  assert.ok(!/[<>]/.test(evil.w + evil.m[0])); assert.equal(evil.d[0][1].length, 1);
});
test('برنامهٔ دارو ← کد ← افزودن؛ تکراری اضافه نمی‌شود', () => {
  const sender = [mk(1, ['08:00']), mk(2, ['21:00'], '2026-12-01', 'استامینوفن')];
  const got = decodeCode(encodeCode('P', buildProgram('دخترم', sender)));
  assert.equal(got.kind, 'P');
  const r1 = importMeds([], got.data, T); assert.equal(r1.added, 2); assert.equal(r1.meds[0].created, T);
  assert.notEqual(r1.meds[0].n, r1.meds[1].n);
  assert.equal(importMeds(r1.meds, got.data, T).added, 0);
});

test('شناسه‌های اعلان یکتا و بیرون از بازهٔ ۳۲بیتی نیستند', () => {
  const all = [...medAllIds(1), ...medAllIds(2), ...medAllIds(99)];
  assert.equal(new Set(all).size, all.length); assert.ok(Math.max(...all) < 2147483647);
  assert.equal(medNagId(3, 2, 20000, 4), medAllIds(3).find(x => x === medNagId(3, 2, 20000, 4)));
  assert.equal(freeN([mk(1, ['08:00']), mk(2, ['08:00'])]), 3);
});

test('متن برنامهٔ دارو هم برای برنامهٔ ساخته‌شده و هم برای برنامهٔ دریافتی کار می‌کند', () => {
  const prog = buildProgram('دخترم', [mk(1, ['08:00', '20:00'])]);
  assert.match(programText(prog), /متفورمین.*۰۸:۰۰/);
  assert.match(programText(decodeCode(encodeCode('P', prog)).data), /متفورمین.*۰۸:۰۰/);
});
