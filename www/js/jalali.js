// تبدیل تاریخ میلادی ⇄ شمسی (منطق خالص، بدون DOM)
/* ---------- تبدیل تاریخ میلادی و شمسی ---------- */
export function g_to_j(gy, gm, gd) {
  let g_days_in_month = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let j_days_in_month = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];
  let gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + (365 * gy) + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd;
  for (let i = 0; i < gm - 1; ++i) days += g_days_in_month[i];
  let jy = -1595 + (33 * Math.floor(days / 12053));
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm = 0;
  for (let i = 0; i < 11 && days >= j_days_in_month[i]; ++i) {
    days -= j_days_in_month[i];
    jm = i + 1;
  }
  let jd = days + 1;
  return [jy, jm + 1, jd];
}

export function j_to_g(jy, jm, jd) {
  // وارونِ g_to_j (که درست است): تخمین اولیه و سپس اصلاح روزبه‌روز
  const key = (y, m, d) => y * 400 + m * 32 + d;
  const target = key(jy, jm, jd);
  const doy = jm <= 6 ? (jm - 1) * 31 + jd : 186 + (jm - 7) * 30 + jd;
  const d = new Date(jy + 621, 2, 21, 12, 0, 0);
  d.setDate(d.getDate() + doy - 1);
  for (let i = 0; i < 10; i++) {
    const [y, m, dd] = g_to_j(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const cur = key(y, m, dd);
    if (cur === target) break;
    d.setDate(d.getDate() + (cur < target ? 1 : -1));
  }
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()];
}

// تعداد روزهای یک ماه شمسی (با استفاده از تبدیل تأییدشده)
export function jalaliMonthLength(jy, jm){
  const [ny, nm] = jm === 12 ? [jy + 1, 1] : [jy, jm + 1];
  const a = j_to_g(jy, jm, 1), b = j_to_g(ny, nm, 1);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5);
}

// روز هفتهٔ اول ماه: ۰ = شنبه … ۶ = جمعه
export function jalaliFirstWeekday(jy, jm){
  const [gy, gm, gd] = j_to_g(jy, jm, 1);
  return (new Date(gy, gm - 1, gd, 12).getDay() + 1) % 7;
}
