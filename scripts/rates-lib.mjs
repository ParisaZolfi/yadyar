// توابع کمکی به‌روزرسانی نرخ دلار (جدا از شبکه تا قابل‌تست باشد)

const toNum = v => Number(String(v ?? '').replace(/<[^>]*>/g, '').replace(/[,٬\s]/g, ''));

// پاسخ tgju (call4.tgju.org/ajax.json) نرخ را به ریال می‌دهد؛ خروجی: تومان یا null
export function pickDollarFromTgju(json){
  const n = toNum(json && json.current && json.current.price_dollar_rl && json.current.price_dollar_rl.p);
  return Number.isFinite(n) && n > 0 ? Math.round(n / 10) : null;
}

// ردیف‌های تاریخچه (تلاش با فرمت api.tgju.org؛ هر ردیف: [باز، کم، زیاد، پایانی، ... ، تاریخ میلادی، تاریخ شمسی])
// خروجی: [['YYYY-MM-DD', تومان], ...]
export function parseTgjuHistory(json){
  const out = [];
  for (const row of (json && json.data) || []) {
    if (!Array.isArray(row)) continue;
    const dateCell = row.map(c => String(c)).find(c => /^(19|20)\d{2}[\/-]\d{2}[\/-]\d{2}$/.test(c.trim()));
    const close = toNum(row[3]);
    if (!dateCell || !(close > 0)) continue;
    out.push([dateCell.trim().replace(/\//g, '-'), Math.round(close / 10)]);
  }
  return out;
}

// نرخ جدید فقط وقتی پذیرفته می‌شود که با نرخ قبلی هم‌خوان باشد (نصف تا دو برابر)
export function plausible(prev, next){
  return Number.isFinite(next) && next > 0 && next >= prev * 0.5 && next <= prev * 2;
}

export const todayISO = (d = new Date()) => d.toISOString().slice(0, 10);

// نقطهٔ جدید را در فهرست می‌گذارد (جایگزین همان تاریخ) و مرتب برمی‌گرداند
export function upsertPoint(points, iso, value){
  const m = new Map(points.map(p => [p[0], p[1]]));
  m.set(iso, value);
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
