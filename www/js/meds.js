// یادآور دارو: برنامه، ثبت خوردن، استریک، گزارش و کد اشتراک (منطق خالص، بدون DOM)
import { g_to_j } from './jalali.js';
import { MONTHS, faNum } from './gifts.js';

export const MAX_TIMES = 6, MAX_MEDS = 99, NAG_MS = 300000, MED_NAGS = 6, LOG_DAYS = 120;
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

/* ---------- شناسه‌های اعلان (بیرون از بازهٔ یادآورهای معمولی) ---------- */
export const medMainId = (n, slot) => 2100000000 + n * 100 + slot;
export const medNagId = (n, slot, dnum, k) => 2000000000 + n * 100000 + slot * 10000 + (dnum % 8) * 100 + k;
export function medAllIds(n){          // برای لغو کامل یک دارو
  const ids = [];
  for (let s = 0; s < MAX_TIMES; s++) {
    ids.push(medMainId(n, s));
    for (let d = 0; d < 8; d++) for (let k = 1; k <= MED_NAGS; k++) ids.push(medNagId(n, s, d, k));
  }
  return ids;
}
export const freeN = meds => { const used = new Set(meds.map(m => m.n)); for (let n = 1; n <= MAX_MEDS; n++) if (!used.has(n)) return n; return null; };

/* ---------- اعتبارسنجی داده‌ها ---------- */
export function normalizeMed(raw, fallbackN){
  if (!raw || typeof raw !== 'object') return null;
  const name = clip(raw.name), times = [...new Set((Array.isArray(raw.times) ? raw.times : []).map(normTime).filter(Boolean))].sort().slice(0, MAX_TIMES);
  const n = Number.isInteger(raw.n) && raw.n >= 1 && raw.n <= MAX_MEDS ? raw.n : fallbackN;
  if (!name || !times.length || !n) return null;
  return { id: Number(raw.id) || Date.now(), n, name, dose: clip(raw.dose, 40), times, created: ISO.test(raw.created || '') ? raw.created : '1970-01-01' };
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
  return { meds, log, who: clip(r.who, 30) };
}

/* ---------- نوبت‌ها، استریک، پایبندی ---------- */
export const doseKey = (medId, time) => medId + '|' + time;
export function dueOn(meds, iso){
  const out = [];
  for (const m of meds) if (m.created <= iso) for (const t of m.times) out.push({ medId: m.id, n: m.n, name: m.name, dose: m.dose, time: t, key: doseKey(m.id, t) });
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
export const buildProgram = (who, meds) => ({ v: 1, w: clip(who, 30) || 'یک کاربر یادیار', m: meds.map(m => ({ n: m.name, d: m.dose, t: m.times })) });
export function sanitizeProgram(p){
  if (!p || typeof p !== 'object' || p.v !== 1 || !Array.isArray(p.m)) return null;
  const m = [];
  for (const x of p.m.slice(0, 30)) { const c = x && normalizeMed({ name: x.n, dose: x.d, times: x.t }, 1); if (c) m.push({ name: c.name, dose: c.dose, times: c.times }); }
  return m.length ? { v: 1, w: clip(p.w, 30) || 'بدون نام', m } : null;
}
export function programText(p){
  // هم شکل فشردهٔ buildProgram ({n,d,t}) و هم شکل اعتبارسنجی‌شده ({name,dose,times}) را می‌پذیرد
  return ['برنامهٔ دارویی از طرف ' + p.w + ':', ...p.m.map(x => { const name = x.name || x.n, dose = x.dose != null ? x.dose : x.d, times = x.times || x.t || [];
    return '• ' + name + (dose ? ' (' + dose + ')' : '') + ' — ساعت ' + times.map(faNum).join('، '); })].join('\n');
}
export function importMeds(meds, prog, todayISO){
  const out = meds.slice(); let added = 0, i = 0;
  for (const x of prog.m) {
    if (out.some(m => m.name === x.name && m.dose === x.dose && m.times.join() === x.times.join())) continue;   // تکراری
    const n = freeN(out); if (!n) break;
    out.push({ id: Date.now() + i++, n, name: x.name, dose: x.dose, times: x.times, created: todayISO }); added++;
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
