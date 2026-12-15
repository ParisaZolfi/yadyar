// محاسبهٔ ارزش امروز کادوها بر پایهٔ نرخ دلار (منطق خالص، بدون DOM)
import { j_to_g } from './jalali.js';
import { normDigits } from './parse-time.js';

export const BASE_YEAR = 1395;
export const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];

// نقاط پیش‌فرض نرخ دلار آزاد (تومان). مقادیر قدیمی تقریبی‌اند و با داده‌های data/usd-history.json جایگزین می‌شوند.
export const DEFAULT_USD_POINTS = [
  ['2016-09-22', 3500], ['2017-09-23', 3900], ['2018-09-23', 9000], ['2019-09-23', 12500],
  ['2020-09-22', 24000], ['2021-09-23', 25500], ['2022-09-23', 37000], ['2023-09-23', 50000],
  ['2024-09-22', 62000], ['2025-03-21', 100000], ['2025-11-05', 108000], ['2026-11-12', 272000],
];

const FA = '۰۱۲۳۴۵۶۷۸۹';
export const faNum = s => String(s).replace(/\d/g, d => FA[d]);
export const money = n => faNum(Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '٬'));
export function short(n){
  const f = (v, u) => faNum((Math.round(v * 10) / 10).toString().replace(/\.0$/, '').replace('.', '٫')) + ' ' + u;
  if (n >= 1e9) return f(n / 1e9, 'میلیارد');
  if (n >= 1e6) return f(n / 1e6, 'میلیون');
  return '';
}
export const both = n => money(n) + ' تومان' + (short(n) ? ' (≈ ' + short(n) + ')' : '');

// «۳ میلیون»، «2.5 میلیون»، «۳٬۰۰۰٬۰۰۰» → عدد (تومان)؛ ورودی نامعتبر → NaN
export function parseAmount(str){
  const t = normDigits(String(str || '')).replace(/[٬,،\s]/g, '').replace(/٫/g, '.').replace(/تومان|تومن/g, '');
  const m = t.match(/^(\d+(?:\.\d+)?)(میلیارد|میلیون|هزار)?$/);
  if (!m) return NaN;
  const mul = { 'میلیارد': 1e9, 'میلیون': 1e6, 'هزار': 1e3 }[m[2]] || 1;
  return Math.round(parseFloat(m[1]) * mul);
}
export function parseNumber(str){
  const n = parseFloat(normDigits(String(str || '')).replace(/[٬,،\s]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

export const toISO = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const jalaliToISO = (jy, jm, jd) => { const [gy, gm, gd] = j_to_g(jy, jm, jd); return toISO(gy, gm, gd); };
const dayNum = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;

// چند فهرست نقطه را ادغام می‌کند؛ در تاریخ تکراری، فهرست بعدی غالب است. خروجی مرتب‌شده بر اساس تاریخ.
export function mergePoints(...lists){
  const m = new Map();
  for (const L of lists) for (const p of (L || [])) {
    const v = Number(p && p[1]);
    if (p && /^\d{4}-\d{2}-\d{2}$/.test(p[0]) && Number.isFinite(v) && v > 0) m.set(p[0], v);
  }
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

// نرخ دلار در یک تاریخ: مقدار دقیق یا درون‌یابی هندسی بین دو نقطهٔ نزدیک؛ بیرون از بازه، نزدیک‌ترین سر
export function usdOn(points, iso){
  if (!points.length) return NaN;
  const t = dayNum(iso), first = points[0], last = points[points.length - 1];
  if (t <= dayNum(first[0])) return first[1];
  if (t >= dayNum(last[0])) return last[1];
  for (let i = 1; i < points.length; i++) {
    const t1 = dayNum(points[i][0]);
    if (t <= t1) {
      const t0 = dayNum(points[i - 1][0]), v0 = points[i - 1][1], v1 = points[i][1];
      const f = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return Math.exp(Math.log(v0) + f * (Math.log(v1) - Math.log(v0)));
    }
  }
  return last[1];
}

// gift: {amount, jy, jm, jd}   todayISO: 'YYYY-MM-DD'   nowOverride: نرخ دستیِ امروز (اختیاری)
export function valueToday(gift, points, todayISO, nowOverride){
  const usdThen = usdOn(points, jalaliToISO(gift.jy, gift.jm, gift.jd));
  const usdNow = nowOverride > 0 ? nowOverride : usdOn(points, todayISO);
  const kUsd = usdNow / usdThen;
  return { kUsd, usd: gift.amount * kUsd, usdThen, usdNow };
}

// جمع خالص کادوها: گرفته − داده. dir: 'in' = بیشتر گرفته‌اید، 'out' = بیشتر داده‌اید، 'even' = برابر
export function netOf(inValue, outValue){
  const diff = (Number(inValue) || 0) - (Number(outValue) || 0);
  return { value: Math.abs(diff), dir: diff > 0 ? 'in' : diff < 0 ? 'out' : 'even' };
}

// مبلغ خلاصه برای کارت جمع: «۱۲٫۵ میلیون تومان» یا «۸۵٬۰۰۰ تومان»
export const brief = n => (n >= 1e6 ? short(n) : money(n)) + ' تومان';
