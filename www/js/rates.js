// دریافت و اعتبارسنجی تاریخچهٔ نرخ دلار (فایل data/usd-history.json در GitHub)
import { mergePoints } from './gifts.js';

// خروجی: {points, updated} یا null اگر داده قابل‌اعتماد نباشد
export function validateRemote(j){
  if (!j || typeof j !== 'object' || !Array.isArray(j.points)) return null;
  const good = j.points.filter(p => Array.isArray(p) && Number(p[1]) >= 100 && Number(p[1]) <= 1e8);
  const points = mergePoints(good);
  if (!points.length) return null;
  const updated = typeof j.updated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j.updated) ? j.updated : points[points.length - 1][0];
  return { points, updated };
}

export async function fetchRemoteRates(url, fetchFn = globalThis.fetch, timeoutMs = 8000){
  if (!url || typeof fetchFn !== 'function') return null;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => ctl && ctl.abort(), timeoutMs);
  try {
    const r = await fetchFn(url, { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
    if (!r || !r.ok) return null;
    return validateRemote(await r.json());
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
