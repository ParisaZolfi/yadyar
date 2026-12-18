import test from 'node:test';
import assert from 'node:assert/strict';
import { normTime, normalizeMed, normalizeStore, dueOn, dayStatus, streakOf, weekDots, compliance, buildReport, reportDays, reportText,
  buildProgram, programText, importMeds, encodeCode, decodeCode, sanitizeReport, medAllIds, medMainId, medNagId, medOnceId, isoAddDays, freeN, doseKey, buildLogText, dateLabelFull, slotCounts, doseState, nextSlotFor, glassState, weekGlasses, MISSED_MIN, planEvery, planPerDay, planTimes, parseMedPhrase, medActiveOn, normSleep, takeCheck, describePlan, normalizePlan, minGapOf } from '../www/js/meds.js';

const mk = (n, times, created = '2026-12-01', name = 'متفورمین') => ({ id: 100 + n, n, name, dose: '۱ قرص', times, created });
const take = (log, iso, med, time) => { (log[iso] = log[iso] || {})[doseKey(med.id, time)] = new Date(iso + 'T08:00:00').getTime(); };
const T = '2026-12-08';

test('ساعت نامعتبر رد می‌شود', () => { assert.equal(normTime('8:05'), '08:05'); assert.equal(normTime('25:00'), null); assert.equal(normTime(''), null); });
test('دارو بدون نام یا ساعت معتبر نیست؛ ساعت‌ها مرتب و یکتا می‌شوند', () => {
  assert.equal(normalizeMed({ name: '', times: ['08:00'] }, 1), null);
  assert.equal(normalizeMed({ name: 'x', times: ['99:99'] }, 1), null);
  assert.deepEqual(normalizeMed({ name: 'x', times: ['20:00', '08:00', '08:00'] }, 1).times, ['08:00', '20:00']);
});
test('داده خراب به حالت خالی برمی‌گردد', () => { assert.deepEqual(normalizeStore('خراب', T), { meds: [], log: {}, who: '', sleep: { wake: '07:00', sleep: '23:00' } }); });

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

/* ---------- برنامه‌ریز خودکار ---------- */
test('هر ۸ ساعت: ۰۷، ۱۵، ۲۳ و همه در ساعت بیداری', () => {
  const r = planEvery(8); assert.deepEqual(r.times, ['07:00', '15:00', '23:00']); assert.equal(r.night.length, 0); assert.equal(r.minGap, 8);
});
test('هر ۶ ساعت: چهار نوبت، همه در بیداری، فاصله حداقل ۸۰٪', () => {
  const r = planEvery(6); assert.equal(r.times.length, 4); assert.equal(r.night.length, 0); assert.ok(r.minGap >= 4.8 - 1e-9);
});
test('هر ۱۲ ساعت: ۰۸ و ۲۰', () => assert.deepEqual(planEvery(12).times, ['08:00', '20:00']));
test('هر ۲۴ ساعت یا بیشتر از ۱۲: یک نوبت صبح', () => { assert.deepEqual(planEvery(16).times, ['08:00']); });
test('هر ۴ ساعت: چون در ۱۶ ساعت بیداری جا نمی‌شود، فقط یک نوبت شبانه اضافه می‌شود (ناچاری)', () => {
  const r = planEvery(4); assert.equal(r.times.length, 6); assert.equal(r.night.length, 1); assert.ok(r.minGap >= 3.2 - 1e-9);
});
test('فاصله‌ها هرگز کمتر از ۸۰٪ فاصلهٔ خواسته‌شده نیست', () => {
  for (const h of [2, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 12]) { const r = planEvery(h); assert.ok(r.minGap >= 0.8 * h - 1e-9, 'H=' + h); assert.ok(r.times.length <= 12); }
});
test('ساعت خواب و بیداری شخصی رعایت می‌شود', () => {
  assert.deepEqual(planEvery(8, { wake: '06:00', sleep: '22:00' }).times, ['06:00', '14:00', '22:00']);
  const r = planEvery(8, { wake: '09:00', sleep: '01:00' }); assert.equal(r.night.length, 0);          // خواب بعد از نیمه‌شب
});
test('ورودی نامعتبر ← null', () => { assert.equal(planEvery(1), null); assert.equal(planEvery(0), null); assert.equal(planEvery('x'), null); assert.equal(planPerDay(0), null); assert.equal(planPerDay(13), null); });
test('پنجرهٔ بیداری نامعقول به پیش‌فرض برمی‌گردد', () => assert.deepEqual(normSleep({ wake: '10:00', sleep: '12:00' }), { wake: '07:00', sleep: '23:00' }));
test('روزی N بار: فقط ساعت بیداری و مرتب', () => {
  assert.deepEqual(planPerDay(1).times, ['08:00']); assert.deepEqual(planPerDay(3).times, ['08:00', '14:30', '21:00']);
  for (let n = 1; n <= 12; n++) assert.equal(planPerDay(n).night.length, 0);
});
test('ساعت دلخواه: مرتب و بدون تکرار', () => assert.deepEqual(planTimes({ mode: 'manual' }, null, ['20:00', '08:00', '08:00']).times, ['08:00', '20:00']));

/* ---------- روزهای مصرف ---------- */
test('روزهای مشخص هفته و یک روز در میان و پایان دوره', () => {
  const mon = mk(1, ['08:00'], '2026-12-01'); mon.plan = normalizePlan({ mode: 'perday', count: 1, days: [1, 4] });    // دوشنبه و پنجشنبه
  assert.equal(medActiveOn(mon, '2026-12-07'), true);   // دوشنبه
  assert.equal(medActiveOn(mon, '2026-12-08'), false);  // سه‌شنبه
  const alt = mk(2, ['08:00'], '2026-12-01'); alt.plan = normalizePlan({ step: 2 });
  assert.deepEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'].map(d => medActiveOn(alt, d)), [true, false, true, true]);
  const course = mk(3, ['08:00'], '2026-12-01'); course.end = '2026-12-07';
  assert.equal(medActiveOn(course, '2026-12-07'), true); assert.equal(medActiveOn(course, '2026-12-08'), false);
});
test('روز بدون دارو استریک را نمی‌شکند', () => {
  const m = mk(1, ['08:00'], '2026-12-01'); m.plan = normalizePlan({ days: [1] });       // فقط دوشنبه‌ها: ۱۲/۰۱ سه‌شنبه
  const log = {}; take(log, '2026-12-07', m, '08:00');                                    // دوشنبه ۷ام
  assert.equal(streakOf([m], log, '2026-12-08').current, 1);
});
test('پایان دوره: استریک و نوبت‌ها بعد از آخرین روز صفر می‌شوند', () => {
  const m = mk(1, ['08:00'], '2026-12-01'); m.end = '2026-12-03'; assert.equal(dueOn([m], '2026-12-04').length, 0);
});

/* ---------- ورودی صوتی ---------- */
test('«استامینوفن هر هشت ساعت یک بار»', () => {
  const r = parseMedPhrase('استامینوفن هر هشت ساعت یک بار'); assert.equal(r.name, 'استامینوفن'); assert.deepEqual([r.plan.mode, r.plan.hours], ['every', 8]);
});
test('عدد رقمی و فارسی، مقدار دارو و مدت مصرف', () => {
  const r = parseMedPhrase('آموکسی‌سیلین ۵۰۰ میلی‌گرم هر ۸ ساعت به مدت ۷ روز');
  assert.equal(r.name, 'آموکسی‌سیلین'); assert.equal(r.dose, '500 میلی‌گرم'); assert.equal(r.plan.hours, 8); assert.equal(r.plan.course, 7);
});
test('روزی سه بار، یک روز در میان، هفته‌ای یک بار، روزهای مشخص، صبح و شب', () => {
  assert.deepEqual([parseMedPhrase('قرص فشار روزی سه بار').plan.mode, parseMedPhrase('قرص فشار روزی سه بار').plan.count], ['perday', 3]);
  assert.equal(parseMedPhrase('متفورمین هر دو روز یک بار').plan.step, 2);
  assert.equal(parseMedPhrase('متفورمین یک روز در میان').plan.step, 2);
  assert.equal(parseMedPhrase('ویتامین دی هفته‌ای یک بار').plan.step, 7);
  assert.deepEqual(parseMedPhrase('متوترکسات شنبه‌ها و سه‌شنبه‌ها یک قرص').plan.days, [2, 6]);
  const p = parseMedPhrase('قرص آهن صبح و شب').plan; assert.deepEqual([p.mode, p.times], ['manual', ['08:00', '21:00']]);
});
test('جملهٔ بی‌برنامه فقط نام را برمی‌گرداند', () => { const r = parseMedPhrase('ویتامین سی'); assert.equal(r.plan, null); assert.equal(r.name, 'ویتامین سی'); });

/* ---------- تأیید دوباره ---------- */
test('خوردن زودتر از فاصلهٔ مجاز هشدار می‌دهد', () => {
  const m = mk(1, ['07:00', '15:00', '23:00']); m.plan = normalizePlan({ mode: 'every', hours: 8 });
  const log = {}; const now = new Date('2026-12-08T10:00:00').getTime(); (log[T] = {})[doseKey(m.id, '07:00')] = new Date('2026-12-08T07:00:00').getTime();
  const c = takeCheck(m, log, T, now); assert.equal(c.tooSoon, true); assert.ok(Math.abs(c.since - 3) < 0.01); assert.ok(Math.abs(c.minHours - 6.4) < 1e-9);
  assert.equal(takeCheck(m, log, T, new Date('2026-12-08T15:00:00').getTime()).tooSoon, false);
  assert.equal(takeCheck(m, {}, T, now).tooSoon, false);
});
test('شناسه‌های اعلان با ۱۲ نوبت و ۹۹ دارو یکتا و زیر ۲^۳۱ هستند', () => {
  const all = []; for (const n of [1, 2, 50, 99]) all.push(...medAllIds(n));
  assert.equal(new Set(all).size, all.length); assert.ok(Math.max(...all) < 2147483647);
  assert.ok(medOnceId(99, 11, 31) < 2147483647 && medMainId(99, 11, 7) < medOnceId(1, 0, 0));
});
test('توضیح برنامه', () => { const m = mk(1, ['07:00', '15:00', '23:00']); m.plan = normalizePlan({ mode: 'every', hours: 8, days: [6] }); assert.match(describePlan(m), /هر ۸ ساعت.*شنبه/); });

/* ---------- گزارش متنی خوانا ---------- */
test('گزارش متنی: امروز، نخورده‌ها، منتظرها و جمع‌ها', () => {
  const m = mk(1, ['07:00', '15:00', '23:00'], '2026-12-06', 'استامینوفن'); m.plan = normalizePlan({ mode: 'every', hours: 8 });
  const log = {};
  for (const d of ['2026-12-06', '2026-12-07']) for (const tm of ['07:00', '15:00', '23:00']) take(log, d, m, tm);
  delete log['2026-12-07'][doseKey(m.id, '15:00')];                                   // ۷ام یک نوبت جا افتاده
  (log[T] = {})[doseKey(m.id, '07:00')] = new Date('2026-12-08T07:20:00').getTime();   // امروز فقط صبح خورده
  const txt = buildLogText({ who: 'مادربزرگ', meds: [m], log, todayISO: T, nowTs: new Date('2026-12-08T10:00:00').getTime(), days: 7 });
  assert.match(txt, /گزارش مصرف دارو — مادربزرگ/);
  assert.match(txt, /هر ۸ ساعت/);
  assert.match(txt, /⏳ .*\(امروز\) — ۱ از ۳/);              // امروز: صبح خورده، دو نوبت هنوز نرسیده
  assert.match(txt, /✓۰۷:۲۰  ⏳۱۵:۰۰  ⏳۲۳:۰۰/);
  assert.match(txt, /✗ .*— ۲ از ۳/);                           // ۷ام ناقص
  assert.match(txt, /✗۱۵:۰۰/);
  assert.match(txt, /✓ .*— ۳ از ۳/);                           // ۶ام کامل
  assert.match(txt, /جمع ۷ روز اخیر: ۶ از ۷ نوبت/);            // خورده: ۳+۲+۱ از سررسیدشده: ۳+۳+۱ (نوبت‌های هنوز نرسیدهٔ امروز حساب نمی‌شوند)
});
test('گزارش بدون دارو یا بدون نوبت خطا نمی‌دهد', () => {
  assert.match(buildLogText({ who: '', meds: [], log: {}, todayISO: T, nowTs: Date.now(), days: 7 }), /بدون نام/);
  assert.match(dateLabelFull('2026-12-08'), /سه‌شنبه ۱۷ آذر ۱۴۰۵/);
});

/* ---------- نوبت‌های قبل از لحظهٔ ثبت دارو ---------- */
test('دارویی که ساعت ۲۳ ثبت شود، نوبت‌های ۰۷ و ۱۵ همان روز را سررسیدشده نشان نمی‌دهد', () => {
  const m = mk(1, ['07:00', '15:00', '23:00'], '2026-12-08'); m.since = new Date('2026-12-08T23:00:30').getTime();
  assert.deepEqual(dueOn([m], '2026-12-08').map(d => d.time), ['23:00']);          // نوبت همان دقیقه هنوز معتبر است
  assert.equal(dueOn([m], '2026-12-09').length, 3);                                   // از فردا همه
  const late = mk(2, ['07:00', '15:00', '23:00'], '2026-12-08'); late.since = new Date('2026-12-08T23:05:00').getTime();
  assert.equal(dueOn([late], '2026-12-08').length, 0);
  assert.equal(slotCounts(late, '2026-12-08', '23:00'), false);
});
test('استریک: روز ثبت دارو با نوبت‌های قبل از ثبت خراب نمی‌شود', () => {
  const m = mk(1, ['07:00', '23:00'], '2026-12-08'); m.since = new Date('2026-12-08T22:00:00').getTime();
  const log = {}; take(log, '2026-12-08', m, '23:00');
  assert.deepEqual(dayStatus([m], log, '2026-12-08'), { due: 1, taken: 1 });
  assert.equal(streakOf([m], log, '2026-12-08').current, 1);
});
test('داروی قدیمی بدون since: لحظهٔ ساخت از id خوانده می‌شود', () => {
  const ts = new Date('2026-12-08T23:00:00').getTime();
  const m = normalizeMed({ id: ts, n: 1, name: 'x', times: ['07:00', '23:00'], created: '2026-12-08' }, 1);
  assert.equal(m.since, ts); assert.deepEqual(dueOn([m], '2026-12-08').map(d => d.time), ['23:00']);
  assert.equal(normalizeMed({ id: 5, n: 1, name: 'x', times: ['07:00'] }, 1).since, 0);       // idِ آزمایشی؛ بدون محدودیت
});

test('برنامهٔ دارو: نام فرستنده و گیرنده در متن و کد می‌ماند', () => {
  const prog = buildProgram('دخترم', [mk(1, ['08:00'])], 'مادربزرگ');
  assert.match(programText(prog), /برای مادربزرگ از طرف دخترم/);
  const back = decodeCode(encodeCode('P', prog)).data; assert.equal(back.r, 'مادربزرگ'); assert.equal(back.w, 'دخترم');
  assert.doesNotMatch(programText(buildProgram('دخترم', [mk(1, ['08:00'])])), /برای .* از طرف/);
});

/* ---------- نوبت از دست رفته ---------- */
test('وضعیت نوبت: نرسیده، رسیده، از دست رفته، خورده‌شده', () => {
  const m = mk(1, ['07:00'], '2026-12-08'); const key = doseKey(m.id, '07:00'), at = h => new Date('2026-12-08T' + h).getTime();
  assert.equal(doseState({}, T, key, '07:00', at('06:59:00')), 'pending');
  assert.equal(doseState({}, T, key, '07:00', at('07:00:00')), 'due');
  assert.equal(doseState({}, T, key, '07:00', at('08:00:00')), 'due');             // دقیقاً یک ساعت هنوز مهلت دارد
  assert.equal(doseState({}, T, key, '07:00', at('08:00:01')), 'missed');
  const log = {}; take(log, T, m, '07:00'); assert.equal(doseState(log, T, key, '07:00', at('13:00:00')), 'taken');
  assert.equal(MISSED_MIN, 60);
});
test('نوبت بعدی دارو: امروز یا روزهای بعد، با درنظرگرفتن روزهای مصرف', () => {
  const m = mk(1, ['07:00', '15:00', '23:00'], '2026-12-01'); const now = new Date('2026-12-08T13:30:00').getTime();
  const n = nextSlotFor(m, now); assert.deepEqual([n.iso, n.time], [T, '15:00']); assert.ok(Math.abs(n.hours - 1.5) < 1e-9);
  const late = nextSlotFor(m, new Date('2026-12-08T23:30:00').getTime()); assert.deepEqual([late.iso, late.time], ['2026-12-09', '07:00']);
  const mon = mk(2, ['08:00'], '2026-12-01'); mon.plan = normalizePlan({ days: [1] });                      // فقط دوشنبه‌ها
  assert.equal(nextSlotFor(mon, now).iso, '2026-12-14');
  const done = mk(3, ['08:00'], '2026-12-01'); done.end = '2026-12-05'; assert.equal(nextSlotFor(done, now), null);
});
test('لیوان پایبندی', () => {
  assert.deepEqual(['none', 'empty', 'half', 'full'], [glassState(0, 0), glassState(3, 0), glassState(3, 2), glassState(3, 3)]);
  const m = mk(1, ['07:00', '15:00'], '2026-12-06'); const log = {}; take(log, '2026-12-07', m, '07:00'); take(log, '2026-12-07', m, '15:00'); take(log, T, m, '07:00');
  const w = weekGlasses([m], log, T, 4).map(x => x.state); assert.deepEqual(w, ['none', 'empty', 'full', 'half']);      // ۵ام بدون دارو، ۶ام نخورده، ۷ام کامل، امروز نیمه
});
test('گزارش متنی استریک ندارد و پایبندی دارد', () => {
  const m = mk(1, ['07:00'], '2026-12-01'); const log = {}; for (const d of ['2026-12-02', '2026-12-03', '2026-12-04']) take(log, d, m, '07:00');
  const txt = buildLogText({ who: 'x', meds: [m], log, todayISO: T, nowTs: new Date('2026-12-08T12:00:00').getTime(), days: 7 });
  assert.doesNotMatch(txt, /روز پیاپی|🔥/); assert.match(txt, /🥛 پایبندی ۷ روز اخیر/);
});
