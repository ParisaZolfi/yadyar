// به‌روزرسانی خودکار تاریخچهٔ نرخ دلار در data/usd-history.json (هر روز توسط GitHub Actions)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { pickDollarFromTgju, parseTgjuHistory, plausible, todayISO, upsertPoint } from './rates-lib.mjs';

const FILE = 'data/usd-history.json';
const UA = { 'user-agent': 'Mozilla/5.0' };

async function getJson(url){
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function main(){
  const data = JSON.parse(readFileSync(FILE, 'utf8'));
  let points = data.points;

  // تلاش برای پر کردن تاریخچهٔ گذشته (فقط وقتی دستی درخواست شود)؛ ممکن است منبع پاسخ ندهد
  if (process.env.BACKFILL === 'true') {
    try {
      const rows = parseTgjuHistory(await getJson('https://api.tgju.org/v1/market/indicator/summary-table-data/price_dollar_rl'));
      if (rows.length) {
        for (const [d, v] of rows) points = upsertPoint(points, d, v);
        console.log(`تاریخچه: ${rows.length} روز اضافه/به‌روز شد.`);
      } else console.log('::warning::تاریخچه از منبع خوانده نشد.');
    } catch (e) { console.log('::warning::تاریخچه: ' + e.message); }
  }

  // نرخ امروز
  const manual = Number(process.env.USD_OVERRIDE);
  const last = points[points.length - 1][1];
  let value = null, source = null;
  if (manual > 0) { value = manual; source = 'manual'; }
  else {
    try { value = pickDollarFromTgju(await getJson('https://call4.tgju.org/ajax.json')); source = 'tgju'; }
    catch (e) { console.log('::warning::نرخ امروز: ' + e.message); }
  }
  if (value && source !== 'manual' && !plausible(last, value)) {
    console.log(`::warning::نرخ ${value} با نرخ قبلی (${last}) هم‌خوان نیست؛ رد شد.`); value = null;
  }
  if (value) { points = upsertPoint(points, todayISO(), value); data.source = source; console.log(`نرخ دلار امروز: ${value} (${source})`); }
  else console.log('::warning::نرخ امروز ثبت نشد.');

  if (points !== data.points) {
    data.points = points; data.updated = todayISO();
    writeFileSync(FILE, JSON.stringify(data, null, 1).replace(/\[\n\s+("[^"]+"),\n\s+(\d+)\n\s+\]/g, '[$1, $2]') + '\n');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
