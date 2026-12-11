// تقویم شمسی برای انتخاب تاریخ (پنجرهٔ شناور)
import { g_to_j, jalaliMonthLength, jalaliFirstWeekday } from './jalali.js';
import { MONTHS, faNum } from './gifts.js';

const WD = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const cmp = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);

// min / max: [سال، ماه، روز] یا null.  onPick(سال، ماه، روز)
export function openCalendar({ jy, jm, jd, min = null, max = null, onPick }){
  const now = new Date();
  const today = g_to_j(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const minY = min ? min[0] : today[0] - 5, maxY = max ? max[0] : today[0] + 5;
  let y = Math.min(Math.max(jy, minY), maxY), m = jm;

  const overlay = document.createElement('div');
  overlay.className = 'cal-overlay';
  overlay.innerHTML = `<div class="cal" role="dialog" aria-label="انتخاب تاریخ">
    <div class="cal-head">
      <button type="button" class="cal-nav" data-nav="-1" aria-label="ماه قبل">›</button>
      <select class="cal-m" aria-label="ماه">${MONTHS.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('')}</select>
      <select class="cal-y" aria-label="سال"></select>
      <button type="button" class="cal-nav" data-nav="1" aria-label="ماه بعد">‹</button>
    </div>
    <div class="cal-week">${WD.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="cal-grid"></div>
    <div class="cal-foot"><button type="button" class="cal-today">امروز</button><button type="button" class="cal-close">بستن</button></div>
  </div>`;
  document.body.appendChild(overlay);

  const mSel = overlay.querySelector('.cal-m'), ySel = overlay.querySelector('.cal-y'), grid = overlay.querySelector('.cal-grid');
  for (let i = minY; i <= maxY; i++) ySel.insertAdjacentHTML('beforeend', `<option value="${i}">${faNum(i)}</option>`);

  const nav = window.__yyNav;
  const close = () => { overlay.remove(); if (nav) nav.release(close); };
  const inRange = (yy, mm, dd) => (!min || cmp([yy, mm, dd], min) >= 0) && (!max || cmp([yy, mm, dd], max) <= 0);

  function draw(){
    // ماه را داخل بازهٔ مجاز نگه می‌داریم
    if (min && cmp([y, m, jalaliMonthLength(y, m)], min) < 0) { y = min[0]; m = min[1]; }
    if (max && cmp([y, m, 1], max) > 0) { y = max[0]; m = max[1]; }
    mSel.value = String(m); ySel.value = String(y);
    const len = jalaliMonthLength(y, m), first = jalaliFirstWeekday(y, m);
    let h = '';
    for (let i = 0; i < first; i++) h += '<span></span>';
    for (let d = 1; d <= len; d++) {
      const cls = ['cal-day'];
      if (y === jy && m === jm && d === jd) cls.push('sel');
      if (y === today[0] && m === today[1] && d === today[2]) cls.push('today');
      h += `<button type="button" class="${cls.join(' ')}" data-d="${d}" ${inRange(y, m, d) ? '' : 'disabled'}>${faNum(d)}</button>`;
    }
    grid.innerHTML = h;
  }

  overlay.addEventListener('click', e => {
    if (e.target === overlay || e.target.closest('.cal-close')) return close();
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      m += Number(nav.dataset.nav);
      if (m > 12) { m = 1; y++; } else if (m < 1) { m = 12; y--; }
      y = Math.min(Math.max(y, minY), maxY);
      return draw();
    }
    if (e.target.closest('.cal-today')) {
      if (inRange(...today)) { onPick(...today); close(); }
      return;
    }
    const day = e.target.closest('.cal-day');
    if (day && !day.disabled) { onPick(y, m, Number(day.dataset.d)); close(); }
  });
  mSel.addEventListener('change', () => { m = Number(mSel.value); draw(); });
  ySel.addEventListener('change', () => { y = Number(ySel.value); draw(); });
  draw();
  if (nav) nav.push({ undo: () => overlay.remove(), key: close });
  return close;
}
