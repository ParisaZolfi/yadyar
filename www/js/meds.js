// یادآور دارو: برنامه، ثبت خوردن، استریک، گزارش و کد اشتراک (منطق خالص، بدون DOM)
import { g_to_j } from './jalali.js';
import { MONTHS, faNum } from './gifts.js';
import { normDigits } from './parse-time.js';

export const MAX_TIMES = 12, MAX_MEDS = 99, NAG_MS = 300000, MED_NAGS = 6, LOG_DAYS = 120;
export const DEFAULT_SLEEP = { wake: '07:00', sleep: '23:00' };
export const TOL = 0.8;   // فاصلهٔ نوبت‌ها هرگز کمتر از ۸۰٪ فاصلهٔ خواسته‌شده نمی‌شود
const ISO = /^\d{4}-\d{2}-\d{2}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const clip = (s, n = 60) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);

/* ---------- تاریخ ---------- */
export const dayNumber = iso => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5);
export const isoAddDays = (iso, n) => new Date((dayNumber(iso) + n) * 864e5).toISOString().slice(0, 10);
export function dateLabelISO(iso){
  if (!ISO.test(iso || '')) return '';
  const [jy, jm, jd] = g_to_j(+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10));
  return faNum(jd) + ' ' + MONTHS[jm - 1];
}
export function normTime(s){
  const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '').trim());
  if (!m) return null;
  const t = String(m[1]).padStart(2, '0') + ':' + m[2];
  return HM.test(t) ? t : null;
}

/* ---------- شناسه‌های اعلان (بیرون از بازهٔ یادآورهای معمولی؛ همه زیر ۲^۳۱) ---------- */
// تکرار ۵دقیقه‌ای: ۲٫۰۰۰٫۰۰۰٬۰۰۰ + n·۱٬۰۰۰٬۰۰۰ + slot·۱۰٬۰۰۰ + (روز٪۸)·۱۰۰ + k
export const medNagId = (n, slot, dnum, k) => 2000000000 + n * 1000000 + slot * 10000 + (dnum % 8) * 100 + k;
// اعلان اصلی تکرارشونده: wd = ۰ (هر روز) یا ۱..۷ (روز هفته، یکشنبه = ۱)
export const medMainId = (n, slot, wd = 0) => 2100000000 + n * 1000 + slot * 10 + wd;
// اعلان اصلی تک‌باره برای روزهای مشخص/دورهٔ محدود
export const medOnceId = (n, slot, dnum) => 2110000000 + n * 10000 + slot * 100 + (dnum % 32);
export function medAllIds(n){          // برای لغو کامل یک دارو
  const ids = [];
  for (let s = 0; s < MAX_TIMES; s++) {
    for (let wd = 0; wd <= 7; wd++) ids.push(medMainId(n, s, wd));
    for (let d = 0; d < 32; d++) ids.push(medOnceId(n, s, d));
    for (let d = 0; d < 8; d++) for (let k = 1; k <= MED_NAGS; k++) ids.push(medNagId(n, s, d, k));
  }
  return ids;
}
export const freeN = meds => { const used = new Set(meds.map(m => m.n)); for (let n = 1; n <= MAX_MEDS; n++) if (!used.has(n)) return n; return null; };

/* ---------- اعتبارسنجی داده‌ها ---------- */
const MODES = ['manual', 'every', 'perday'];
export function normalizePlan(p){
  const r = p && typeof p === 'object' ? p : {};
  const mode = MODES.includes(r.mode) ? r.mode : 'manual';
  const days = Array.isArray(r.days) ? [...new Set(r.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  const hours = Math.round(Number(r.hours) * 2) / 2, count = parseInt(r.count), step = parseInt(r.step), course = parseInt(r.course);
  return { mode,
    hours: hours >= 2 && hours < 24 ? hours : null,
    count: count >= 1 && count <= MAX_TIMES ? count : null,
    days: days.length && days.length < 7 ? days : null,
    step: step >= 2 && step <= 60 ? step : 1,
    course: course >= 1 && course <= 365 ? course : null };
}
export function normalizeMed(raw, fallbackN){
  if (!raw || typeof raw !== 'object') return null;
  const name = clip(raw.name), times = [...new Set((Array.isArray(raw.times) ? raw.times : []).map(normTime).filter(Boolean))].sort().slice(0, MAX_TIMES);
  const n = Number.isInteger(raw.n) && raw.n >= 1 && raw.n <= MAX_MEDS ? raw.n : fallbackN;
  if (!name || !times.length || !n) return null;
  return { id: Number(raw.id) || Date.now(), n, name, dose: clip(raw.dose, 40), times, created: ISO.test(raw.created || '') ? raw.created : '1970-01-01',
    plan: normalizePlan(raw.plan), end: ISO.test(raw.end || '') ? raw.end : null,
    since: Number(raw.since) > 0 ? Number(raw.since) : (Number(raw.id) > 1e12 ? Number(raw.id) : 0) };
}
export function normalizeStore(raw, todayISO){
  const r = raw && typeof raw === 'object' ? raw : {};
  const meds = []; const seen = new Set();
  for (const m of (Array.isArray(r.meds) ? r.meds : [])) { const x = normalizeMed(m, null); if (x && !seen.has(x.n)) { seen.add(x.n); meds.push(x); } }
  const log = {}, keep = todayISO ? isoAddDays(todayISO, -LOG_DAYS) : '0000-00-00';
  if (r.log && typeof r.log === 'object') for (const d of Object.keys(r.log)) {
    if (!ISO.test(d) || d < keep || !r.log[d] || typeof r.log[d] !== 'object') continue;
    for (const k of Object.keys(r.log[d])) if (Number(r.log[d][k]) > 0) (log[d] = log[d] || {})[k] = Number(r.log[d][k]);
  }
  const sl = r.sleep && typeof r.sleep === 'object' ? r.sleep : {};
  return { meds, log, who: clip(r.who, 30), sleep: normSleep(sl) };
}

/* ---------- نوبت‌ها، استریک، پایبندی ---------- */
export const doseKey = (medId, time) => medId + '|' + time;
export const weekdayOf = iso => new Date(dayNumber(iso) * 864e5).getUTCDay();   // ۰ = یکشنبه
export function medActiveOn(m, iso){
  if (iso < m.created || (m.end && iso > m.end)) return false;
  const pl = m.plan || {};
  if (pl.days && pl.days.length && !pl.days.includes(weekdayOf(iso))) return false;
  if (pl.step > 1 && (dayNumber(iso) - dayNumber(m.created)) % pl.step !== 0) return false;
  return true;
}
// نوبتی که ساعتش قبل از لحظهٔ ثبت/تغییر برنامهٔ دارو بوده (همان روز) سررسید حساب نمی‌شود
export const slotCounts = (m, iso, tm) => medActiveOn(m, iso) && !(m.since && atMs(iso, tm) < Math.floor(m.since / 60000) * 60000);
export function dueOn(meds, iso){
  const out = [];
  for (const m of meds) if (medActiveOn(m, iso)) for (const t of m.times) if (slotCounts(m, iso, t)) out.push({ medId: m.id, n: m.n, name: m.name, dose: m.dose, time: t, key: doseKey(m.id, t) });
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));
}
export const takenAt = (log, iso, key) => (log && log[iso] && log[iso][key]) || 0;
export function dayStatus(meds, log, iso){
  const due = dueOn(meds, iso);
  return { due: due.length, taken: due.filter(d => takenAt(log, iso, d.key)).length };
}
export const dayState = (due, taken, isToday) => due === 0 ? 'none' : taken === due ? 'ok' : isToday ? 'today' : 'miss';

// استریک: روزهای پیاپی که همهٔ نوبت‌ها خورده شده. امروزِ ناتمام استریک را نمی‌شکند؛ روزِ بدون دارو بی‌اثر است.
export function streakOf(meds, log, todayISO){
  if (!meds.length) return { current: 0, best: 0 };
  let start = meds.map(m => m.created).sort()[0];
  const floor = isoAddDays(todayISO, -400); if (start < floor) start = floor;
  let run = 0, best = 0;
  for (let d = start; d <= todayISO; d = isoAddDays(d, 1)) {
    const s = dayStatus(meds, log, d);
    if (!s.due) continue;
    if (s.taken === s.due) { run++; if (run > best) best = run; }
    else if (d !== todayISO) run = 0;
  }
  return { current: run, best };
}
export function weekDots(meds, log, todayISO, n = 7){
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const iso = isoAddDays(todayISO, -i), s = dayStatus(meds, log, iso); out.push({ iso, state: dayState(s.due, s.taken, i === 0) }); }
  return out;
}
// درصد پایبندی در n روزِ کامل‌شده (بدون امروز)؛ اگر نوبتی نبوده null
export function compliance(meds, log, todayISO, n = 7){
  let due = 0, taken = 0;
  for (let i = 1; i <= n; i++) { const s = dayStatus(meds, log, isoAddDays(todayISO, -i)); due += s.due; taken += s.taken; }
  return due ? Math.round(taken * 100 / due) : null;
}

/* ---------- گزارش برای پشتیبان و برنامهٔ دارو برای دیگری ---------- */
const hm = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export function buildReport(who, meds, log, todayISO, days = 10){
  const names = [], idx = m => { const l = m.name + (m.dose ? ' — ' + m.dose : ''); let i = names.indexOf(l); if (i < 0) { names.push(l); i = names.length - 1; } return i; };
  const d = [];
  for (let i = days - 1; i >= 0; i--) {
    const iso = isoAddDays(todayISO, -i), due = dueOn(meds, iso);
    if (!due.length) continue;
    d.push([iso, due.map(x => { const t = takenAt(log, iso, x.key); return [idx(meds.find(m => m.id === x.medId)), x.time, t ? hm(t) : 0]; })]);
  }
  const s = streakOf(meds, log, todayISO);
  return { v: 1, w: clip(who, 30) || 'یک کاربر یادیار', a: todayISO, c: s.current, b: s.best, m: names, d };
}
export function sanitizeReport(r){
  if (!r || typeof r !== 'object' || r.v !== 1 || !ISO.test(r.a || '') || !Array.isArray(r.m) || !Array.isArray(r.d)) return null;
  const m = r.m.slice(0, 60).map(x => clip(x, 80));
  const d = [];
  for (const row of r.d.slice(0, 31)) {
    if (!Array.isArray(row) || !ISO.test(row[0] || '') || !Array.isArray(row[1])) continue;
    const x = [];
    for (const e of row[1].slice(0, 60)) if (Array.isArray(e) && Number.isInteger(e[0]) && e[0] >= 0 && e[0] < m.length && HM.test(e[1] || '')) x.push([e[0], e[1], HM.test(e[2] || '') ? e[2] : 0]);
    d.push([row[0], x]);
  }
  return { v: 1, w: clip(r.w, 30) || 'بدون نام', a: r.a, c: Math.max(0, Math.min(999, parseInt(r.c) || 0)), b: Math.max(0, Math.min(999, parseInt(r.b) || 0)), m, d };
}
export function reportDays(rep){       // جدیدترین روز اول
  return rep.d.map(([iso, x]) => ({ iso, due: x.length, taken: x.filter(e => e[2]).length,
    doses: x.map(e => ({ name: rep.m[e[0]], time: e[1], took: e[2] || '' })) })).sort((a, b) => b.iso.localeCompare(a.iso));
}
const DOT = { ok: '✅', miss: '❌', today: '⏳', none: '▫️' };
export function reportText(rep){
  const days = reportDays(rep), today = days.find(x => x.iso === rep.a);
  const dots = [];
  for (let i = 6; i >= 0; i--) { const iso = isoAddDays(rep.a, -i), x = days.find(y => y.iso === iso); dots.push(DOT[x ? dayState(x.due, x.taken, i === 0) : 'none']); }
  return ['گزارش دارو — ' + rep.w, 'تاریخ: ' + dateLabelISO(rep.a),
    '🔥 پایبندی پیاپی: ' + faNum(rep.c) + ' روز (بهترین: ' + faNum(rep.b) + ')',
    '۷ روز اخیر: ' + dots.join(' '),
    today ? 'امروز: ' + faNum(today.taken) + ' از ' + faNum(today.due) + ' نوبت خورده شده' : ''].filter(Boolean).join('\n');
}
export const buildProgram = (who, meds, to) => ({ v: 1, w: clip(who, 30) || 'یک کاربر یادیار', r: clip(to, 30), m: meds.map(m => ({ n: m.name, d: m.dose, t: m.times, w: (m.plan && m.plan.days) || [], s: (m.plan && m.plan.step) || 1, e: m.end || '' })) });
export function sanitizeProgram(p){
  if (!p || typeof p !== 'object' || p.v !== 1 || !Array.isArray(p.m)) return null;
  const m = [];
  for (const x of p.m.slice(0, 30)) { const c = x && normalizeMed({ name: x.n, dose: x.d, times: x.t, plan: { mode: 'manual', days: x.w, step: x.s }, end: x.e }, 1); if (c) m.push({ name: c.name, dose: c.dose, times: c.times, days: c.plan.days, step: c.plan.step, end: c.end }); }
  return m.length ? { v: 1, w: clip(p.w, 30) || 'بدون نام', r: clip(p.r, 30), m } : null;
}
export function programText(p){
  // هم شکل فشردهٔ buildProgram ({n,d,t}) و هم شکل اعتبارسنجی‌شده ({name,dose,times}) را می‌پذیرد
  return ['برنامهٔ دارویی' + (p.r ? ' برای ' + p.r : '') + ' از طرف ' + p.w + ':', ...p.m.map(x => { const name = x.name || x.n, dose = x.dose != null ? x.dose : x.d, times = x.times || x.t || [];
    return '• ' + name + (dose ? ' (' + dose + ')' : '') + ' — ساعت ' + times.map(faNum).join('، '); })].join('\n');
}
export function importMeds(meds, prog, todayISO){
  const out = meds.slice(); let added = 0, i = 0;
  for (const x of prog.m) {
    if (out.some(m => m.name === x.name && m.dose === x.dose && m.times.join() === x.times.join())) continue;   // تکراری
    const n = freeN(out); if (!n) break;
    out.push({ id: Date.now() + i++, since: Date.now(), n, name: x.name, dose: x.dose, times: x.times, created: todayISO, plan: normalizePlan({ mode: 'manual', days: x.days, step: x.step }), end: x.end && x.end >= todayISO ? x.end : null }); added++;
  }
  return { meds: out, added };
}

/* ---------- کد اشتراک (متن ASCII قابل paste در هر پیام‌رسان) ---------- */
const b64 = s => { let bin = ''; new TextEncoder().encode(s).forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = t => { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; return new TextDecoder().decode(Uint8Array.from(atob(t), c => c.charCodeAt(0))); };
export const encodeCode = (kind, obj) => 'YY' + kind + '1.' + b64(JSON.stringify(obj));
export function decodeCode(text){
  const m = /YY([RP])1\.([A-Za-z0-9_-]+)/.exec(String(text || ''));
  if (!m) return null;
  try {
    const obj = JSON.parse(unb64(m[2]));
    const data = m[1] === 'R' ? sanitizeReport(obj) : sanitizeProgram(obj);
    return data ? { kind: m[1], data } : null;
  } catch (e) { return null; }
}

/* ======================= برنامه‌ریز خودکار ساعت دارو ======================= */
export function normSleep(sl){
  const wake = normTime(sl && sl.wake) || DEFAULT_SLEEP.wake, sleep = normTime(sl && sl.sleep) || DEFAULT_SLEEP.sleep;
  const w = toH(wake); let e = toH(sleep); if (e <= w) e += 24;
  return e - w >= 6 ? { wake, sleep } : { ...DEFAULT_SLEEP };      // پنجرهٔ بیداری کمتر از ۶ ساعت منطقی نیست
}
const toH = hm => +hm.slice(0, 2) + (+hm.slice(3, 5)) / 60;
const fromH = h => { const m = ((Math.round(h * 2) * 30) % 1440 + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const gapsOf = times => {                      // فاصله‌های دایره‌ای بین نوبت‌ها (ساعت)
  const t = times.map(toH).sort((a, b) => a - b);
  return t.map((x, i) => (i === t.length - 1 ? t[0] + 24 : t[i + 1]) - x);
};
export const minGapOf = times => times.length < 2 ? 24 : Math.min(...gapsOf(times));

// «هر H ساعت»: تعداد نوبت‌های روز حفظ می‌شود و تا جای ممکن همه در ساعت بیداری می‌افتند؛
// فقط اگر با فاصلهٔ حداقلی (۸۰٪ H) در ساعت بیداری جا نشد، کمترین تعداد نوبت شبانه اضافه می‌شود.
export function planEvery(hours, sleepCfg){
  const H = Math.round(Number(hours) * 2) / 2;
  if (!(H >= 2 && H < 24)) return null;
  const sl = normSleep(sleepCfg || DEFAULT_SLEEP), w = toH(sl.wake), e = w + ((toH(sl.sleep) - w + 24) % 24 || 24);
  const N = Math.max(1, Math.min(Math.round(24 / H), Math.floor(24 / (TOL * H)), MAX_TIMES)), ideal = 24 / N, minGap = TOL * H - 1e-9;
  const isNight = j => ((j * 0.5 - w) % 24 + 24) % 24 > e - w + 1e-9;
  let best = null;
  for (let f = 0; f < 48; f++) {
    const at = j => (f + j) % 48;               // j = فاصله از نوبت اول (به‌اندازهٔ ۳۰ دقیقه)
    const dp = Array.from({ length: N }, () => new Array(48).fill(Infinity)), from = Array.from({ length: N }, () => new Array(48).fill(-1));
    dp[0][0] = isNight(at(0)) ? 100 : 0;
    for (let k = 1; k < N; k++) for (let j = 1; j < 48; j++) {
      const night = isNight(at(j)) ? 100 : 0;
      for (let i = 0; i < j; i++) {
        const g = (j - i) * 0.5; if (g < minGap || dp[k - 1][i] === Infinity) continue;
        const c = dp[k - 1][i] + (g - ideal) ** 2 + night;
        if (c < dp[k][j]) { dp[k][j] = c; from[k][j] = i; }
      }
    }
    let bj = -1, bc = Infinity;
    for (let j = 0; j < 48; j++) { const wrap = 24 - j * 0.5; if (dp[N - 1][j] === Infinity || wrap < minGap) continue; const c = dp[N - 1][j] + (wrap - ideal) ** 2; if (c < bc) { bc = c; bj = j; } }
    if (bj < 0) continue;
    const js = []; for (let k = N - 1, j = bj; k >= 0; k--) { js.unshift(j); j = from[k][j]; }
    const hrs = js.map(j => at(j) * 0.5);
    const rel = hrs.map(h => ((h - w) % 24 + 24) % 24).sort((a, b) => a - b)[0];   // اولین نوبت بعد از بیدار شدن
    const total = bc + 0.001 * (rel - 1) ** 2;                                       // ترجیح: حدود یک ساعت بعد از بیداری
    if (!best || total < best.total - 1e-12) best = { total, hrs };
  }
  if (!best) return null;
  const times = [...new Set(best.hrs.map(fromH))].sort();
  const night = times.filter(t => { const r = ((toH(t) - w) % 24 + 24) % 24; return r > e - w + 1e-9; });
  return { times, night, gaps: gapsOf(times), minGap: minGapOf(times), perDay: N };
}
// «روزی N بار»: فقط ساعت بیداری، از یک ساعت بعد از بیداری تا دو ساعت قبل از خواب
export function planPerDay(count, sleepCfg){
  const N = parseInt(count); if (!(N >= 1 && N <= MAX_TIMES)) return null;
  const sl = normSleep(sleepCfg || DEFAULT_SLEEP), w = toH(sl.wake), e = w + ((toH(sl.sleep) - w + 24) % 24 || 24);
  const a = w + 1, b = Math.max(a, e - 2);
  const times = [...new Set(Array.from({ length: N }, (_, i) => fromH(N === 1 ? a : a + i * (b - a) / (N - 1))))].sort();
  return { times, night: [], gaps: gapsOf(times), minGap: minGapOf(times), perDay: N };
}
export function planTimes(plan, sleepCfg, manualTimes){
  if (plan.mode === 'every') return planEvery(plan.hours, sleepCfg);
  if (plan.mode === 'perday') return planPerDay(plan.count, sleepCfg);
  const times = [...new Set((manualTimes || []).map(normTime).filter(Boolean))].sort().slice(0, MAX_TIMES);
  return times.length ? { times, night: [], gaps: gapsOf(times), minGap: minGapOf(times), perDay: times.length } : null;
}

const DOW = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
export const DOW_NAMES = DOW;
export function describePlan(m){
  const pl = m.plan || {}, parts = [];
  if (pl.mode === 'every' && pl.hours) parts.push('هر ' + faNum(pl.hours) + ' ساعت');
  else if (m.times.length > 1) parts.push('روزی ' + faNum(m.times.length) + ' بار');
  if (pl.days && pl.days.length) parts.push(pl.days.map(d => DOW[d]).join('، '));
  else if (pl.step > 1) parts.push(pl.step === 2 ? 'یک روز در میان' : 'هر ' + faNum(pl.step) + ' روز');
  if (m.end) parts.push('تا ' + dateLabelISO(m.end));
  return parts.join(' · ');
}

/* ---------- تأیید دوباره هنگام «خوردم» ---------- */
export function lastTaken(med, log, todayISO){
  let last = 0;
  for (const iso of [isoAddDays(todayISO, -2), isoAddDays(todayISO, -1), todayISO]) {
    const day = log && log[iso]; if (!day) continue;
    for (const k of Object.keys(day)) if (k.startsWith(med.id + '|') && day[k] > last) last = day[k];
  }
  return last;
}
export function takeCheck(med, log, todayISO, nowTs){
  const last = lastTaken(med, log, todayISO), pl = med.plan || {};
  const gap = pl.mode === 'every' && pl.hours ? pl.hours : minGapOf(med.times) / TOL * (pl.step > 1 && med.times.length < 2 ? pl.step : 1);
  const minHours = TOL * gap, since = last ? (nowTs - last) / 36e5 : null;
  return { last, since, minHours, tooSoon: since != null && since < minHours - 1e-9 };
}

/* ======================= ورودی صوتی: «استامینوفن هر هشت ساعت» ======================= */
const NUMW = { 'یک': 1, 'یه': 1, 'دو': 2, 'سه': 3, 'چهار': 4, 'پنج': 5, 'شش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9, 'ده': 10, 'یازده': 11, 'دوازده': 12, 'بیست': 20, 'سی': 30 };
const NUM = '(\\d+(?:[.٫]\\d+)?|یک|یه|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده|یازده|دوازده|بیست|سی)';
const L = '(?<![\\u0600-\\u06FF])', R = '(?![\\u0600-\\u06FF])';
const toNum = s => NUMW[s] != null ? NUMW[s] : parseFloat(String(s).replace('٫', '.'));
const DAYWORDS = [['یک ?شنبه', 0], ['دو ?شنبه', 1], ['سه ?شنبه', 2], ['چهار ?شنبه', 3], ['پنج ?شنبه', 4], ['جمعه', 5], ['شنبه', 6]];
const PARTS = [['صبح', '08:00'], ['ظهر', '13:00'], ['عصر', '17:00'], ['شب', '21:00']];

export function parseMedPhrase(raw){
  let t = normDigits(String(raw || '')).replace(/[\u200c\u200f]/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
  const take = (re, fn) => { const m = re.exec(t); if (!m) return false; t = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).replace(/\s+/g, ' '); fn(m); return true; };
  const f = { hours: null, count: null, step: 1, days: [], course: null, times: [] };
  take(new RegExp(L + 'هر\\s*' + NUM + '\\s*ساعت(?:ی)?(?:\\s*(?:یک|یه)\\s*بار)?' + R), m => { f.hours = toNum(m[1]); });
  take(new RegExp(L + 'هر\\s*' + NUM + '\\s*روز(?:ی)?(?:\\s*(?:یک|یه)\\s*بار)?' + R), m => { f.step = toNum(m[1]); });
  take(new RegExp(L + '(?:یک\\s*)?روز\\s*در\\s*میان' + R), () => { f.step = 2; });
  take(new RegExp(L + 'هفته\\s*ای\\s*(?:یک|یه|1)\\s*بار' + R), () => { f.step = 7; });
  take(new RegExp(L + '(?:به\\s*مدت|برای|تا)\\s*' + NUM + '\\s*(روز|هفته)(?:ه)?' + R), m => { f.course = toNum(m[1]) * (m[2] === 'هفته' ? 7 : 1); });
  take(new RegExp(L + NUM + '\\s*روزه' + R), m => { f.course = toNum(m[1]); });
  take(new RegExp(L + '(?:روزی|روزانه)\\s*' + NUM + '\\s*(?:بار|مرتبه|نوبت)' + R), m => { f.count = toNum(m[1]); });
  take(new RegExp(L + NUM + '\\s*(?:بار|مرتبه|نوبت)\\s*(?:در\\s*)?(?:روز|شبانه\\s*روز)' + R), m => { f.count = toNum(m[1]); });
  for (const [re, d] of DAYWORDS) while (take(new RegExp(L + re + '(?:\\s*ها)?' + R), () => { if (!f.days.includes(d)) f.days.push(d); }));
  if (f.hours == null && f.count == null) for (const [w, tm] of PARTS) if (take(new RegExp(L + w + R), () => {})) f.times.push(tm);
  let dose = '';
  take(new RegExp(L + '(\\d+(?:[.٫]\\d+)?|نیم|نصف|یک|یه|دو|سه|چهار|پنج)\\s*(قرص|کپسول|عدد|قاشق(?:\\s*(?:چایخوری|غذاخوری|مرباخوری))?|میلی\\s*گرم|میلی\\s*لیتر|سی\\s*سی|واحد|پاف|قطره|آمپول|بسته)' + R), m => { dose = m[0].replace(/\s+/g, ' ').trim(); });
  let name = t.replace(new RegExp('(?:^|\\s)(?:یادم\\s*بنداز(?:\\s*که)?|یادم\\s*باشه|یادآوری\\s*کن|یاداوری\\s*کن|یادآور|یاداور|بخورم|بخور|مصرف\\s*کن|مصرف|ست\\s*کن|بهم|بده|دارو|برای|باید|و|را|رو|به|هر|بار|یک|یه|ساعت|روز|تا|مدت)(?=\\s|$)', 'g'), ' ').replace(/\s+/g, ' ').trim();
  if (!name) name = String(raw || '').trim();
  else { // نیم‌فاصلهٔ اصلی نام (مثل «آموکسی‌سیلین») را برمی‌گردانیم
    const m = new RegExp(name.split(' ').map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\u200c]+')).exec(String(raw || ''));
    if (m) name = m[0];
  }
  dose = dose.replace('میلی گرم', 'میلی‌گرم').replace('میلی لیتر', 'میلی‌لیتر').replace('سی سی', 'سی‌سی');
  let plan = null;
  const hasAny = f.hours != null || f.count != null || f.times.length || f.days.length || f.step > 1;
  if (f.hours != null) plan = f.hours >= 24 ? { mode: 'perday', count: 1, step: Math.max(1, Math.round(f.hours / 24)) } : { mode: 'every', hours: f.hours };
  else if (f.count != null) plan = { mode: 'perday', count: f.count };
  else if (f.times.length) plan = { mode: 'manual', times: f.times };
  else if (hasAny) plan = { mode: 'perday', count: 1 };
  if (plan) { plan.days = f.days; plan.step = plan.step || f.step; plan.course = f.course; }
  else if (f.course) plan = { mode: 'perday', count: 1, days: [], step: 1, course: f.course };
  return { name: clip(name), dose: clip(dose, 40), plan };
}

/* ======================= گزارش متنی خوانا (برای پیام‌رسان یا پزشک) ======================= */
export function dateLabelFull(iso, withYear = true){
  if (!ISO.test(iso || '')) return '';
  const [jy, jm, jd] = g_to_j(+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10));
  return DOW[weekdayOf(iso)] + ' ' + faNum(jd) + ' ' + MONTHS[jm - 1] + (withYear ? ' ' + faNum(jy) : '');
}
const atMs = (iso, t) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +t.slice(0, 2), +t.slice(3, 5)).getTime();
export function buildLogText({ who, meds, log, todayISO, nowTs, days = 14 }){
  const L = [];
  L.push('گزارش مصرف دارو — ' + (clip(who, 30) || 'بدون نام'));
  L.push('تاریخ گزارش: ' + dateLabelFull(todayISO) + ' ساعت ' + faNum(hm(nowTs)));
  L.push('', 'داروها:');
  for (const m of meds) L.push('• ' + m.name + (m.dose ? ' (' + m.dose + ')' : '') + ' — ' + (describePlan(m) || 'هر روز') + ' — ساعت ' + m.times.map(faNum).join('، '));
  const c = compliance(meds, log, todayISO, 7);
  if (c != null) L.push('', '🥛 پایبندی ۷ روز اخیر: ' + faNum(c) + '٪');
  const rows = []; let due = 0, taken = 0;
  for (let i = 0; i < days; i++) {
    const iso = isoAddDays(todayISO, -i), d = dueOn(meds, iso); if (!d.length) continue;
    const items = d.map(x => { const ts = takenAt(log, iso, x.key); return { ...x, ts, pending: !ts && atMs(iso, x.time) > nowTs }; });
    const t = items.filter(x => x.ts).length, p = items.filter(x => x.pending).length;
    due += items.length - p; taken += t;
    const sym = t === items.length ? '✓' : t + p === items.length ? '⏳' : '✗';
    const byMed = new Map();
    for (const x of items) { if (!byMed.has(x.medId)) byMed.set(x.medId, { name: x.name, tokens: [] }); byMed.get(x.medId).tokens.push(x.ts ? '✓' + faNum(hm(x.ts)) : (x.pending ? '⏳' : '✗') + faNum(x.time)); }
    rows.push(sym + ' ' + dateLabelFull(iso, false) + (i === 0 ? ' (امروز)' : '') + ' — ' + faNum(t) + ' از ' + faNum(items.length));
    for (const g of byMed.values()) rows.push('    ' + g.name + ': ' + g.tokens.join('  '));
  }
  L.push(due ? 'جمع ' + faNum(days) + ' روز اخیر: ' + faNum(taken) + ' از ' + faNum(due) + ' نوبت (' + faNum(Math.round(taken * 100 / due)) + '٪)' : 'در این بازه نوبتی ثبت نشده است.');
  if (rows.length) L.push('', ...rows, '', '✓ ساعت خوردن · ✗ نخورده (ساعت برنامه) · ⏳ هنوز وقتش نرسیده');
  return L.join('\n');
}


/* ======================= نوبت‌های از دست رفته و لیوان پایبندی ======================= */
export const MISSED_MIN = 60;       // بیش از یک ساعت بعد از ساعت نوبت = از دست رفته
// وضعیت یک نوبت: taken | pending (هنوز نرسیده) | due (تا یک ساعت بعد از ساعتش) | missed (بیشتر از یک ساعت گذشته)
export function doseState(log, iso, key, time, nowTs){
  if (takenAt(log, iso, key)) return 'taken';
  const at = atMs(iso, time);
  if (nowTs < at) return 'pending';
  return nowTs - at > MISSED_MIN * 60000 ? 'missed' : 'due';
}
// نزدیک‌ترین نوبت بعدیِ یک دارو بعد از لحظهٔ nowTs
export function nextSlotFor(med, nowTs, maxDays = 14){
  const d0 = new Date(nowTs), iso0 = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0');
  for (let i = 0; i < maxDays; i++) {
    const iso = isoAddDays(iso0, i);
    for (const t of med.times) if (slotCounts(med, iso, t) && atMs(iso, t) > nowTs) return { iso, time: t, at: atMs(iso, t), hours: (atMs(iso, t) - nowTs) / 36e5 };
  }
  return null;
}
// لیوان: خالی (هیچ‌کدام)، نیمه (بعضی)، پر (همه)
export const glassState = (due, taken) => due === 0 ? 'none' : taken === 0 ? 'empty' : taken < due ? 'half' : 'full';
export function weekGlasses(meds, log, todayISO, n = 7){
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const iso = isoAddDays(todayISO, -i), s = dayStatus(meds, log, iso); out.push({ iso, state: glassState(s.due, s.taken), due: s.due, taken: s.taken }); }
  return out;
}
