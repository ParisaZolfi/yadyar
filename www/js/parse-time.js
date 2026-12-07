// تشخیص زمان از متن فارسی (منطق خالص، بدون DOM)
const faDigits = '۰۱۲۳۴۵۶۷۸۹', arDigits = '٠١٢٣٤٥٦٧٨٩';
export const normDigits = s => s.replace(/[۰-۹]/g, d => faDigits.indexOf(d)).replace(/[٠-٩]/g, d => arDigits.indexOf(d));

/* ---------- تبدیل جامع کلمات عددی فارسی به عدد رقمی (پوشش کامل تمام اعداد صوتی) ---------- */
export const WORD_NUMS = {
  'یک': 1, 'یه': 1, 'دو': 2, 'سه': 3, 'چهار': 4, 'پنج': 5, 
  'شش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9, 'ده': 10, 
  'یازده': 11, 'دوازده': 12, 'سیزده': 13, 'چهارده': 14, 'پانزده': 15,
  'شانزده': 16, 'هفده': 17, 'هجده': 18, 'نوزده': 19,
  'بیست': 20, 'سی': 30, 'چهل': 40, 'پنجاه': 50, 'شصت': 60
};

// ساعت‌های ۱ تا ۱۲ به‌صورت گفتاری (برای «ساعت شش و نیم»)
const HOUR_WORDS = { 'دوازده': 12, 'یازده': 11, 'یک': 1, 'یه': 1, 'دو': 2, 'سه': 3, 'چهار': 4, 'پنج': 5, 'شش': 6, 'هفت': 7, 'هشت': 8, 'نه': 9, 'ده': 10 };

export function normText(raw){
  let t = normDigits(raw).replace(/\u200c/g, ' ');
  const UNITS = '(دقیقه|دیقه|ساعت|روز|هفته|ماه|سال)';
  const words = Object.keys(WORD_NUMS).sort((a, b) => b.length - a.length);
  // اعداد مرکب مثل «بیست و پنج»
  t = t.replace(/(بیست|سی|چهل|پنجاه|شصت)\s*و\s*(یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه)(?![\u0600-\u06FF])/g,
    (_, a, b) => String(WORD_NUMS[a] + WORD_NUMS[b]));
  // «بیست و 5 دقیقه» (ده‌گان به حروف، یکان به رقم)
  t = t.replace(/(?<![\u0600-\u06FF])(بیست|سی|چهل|پنجاه|شصت)\s*و\s*([1-9])(?!\d)/g, (_, a, b) => String(WORD_NUMS[a] + +b));
  for (const word of words) {
    const regex = new RegExp('(?<![\\u0600-\\u06FF])' + word + '\\s*' + UNITS, 'g');
    t = t.replace(regex, WORD_NUMS[word] + ' $1');
  }
  // «بیست و 5 دقیقه» ← 25؛ ولی «ساعت 6 و 30 دقیقه» دست‌نخورده می‌ماند
  t = t.replace(/(?<!ساعت\s*)(?<!\d)([2-5]0)\s*و\s*([1-9])\s*(?=دقیقه|دیقه)/g, (_, a, b) => String(+a + +b));
  // ساعت‌های گفتاری: «ساعت شش و نیم» ← «ساعت 6 و نیم»
  t = t.replace(new RegExp('ساعت\\s*(' + Object.keys(HOUR_WORDS).join('|') + ')(?![\\u0600-\\u06FF])', 'g'), (_, w) => 'ساعت ' + HOUR_WORDS[w]);
  // «شش و نیم عصر» (بدون کلمهٔ ساعت) ← «ساعت 6 و نیم عصر»
  t = t.replace(new RegExp('(?<![\\u0600-\\u06FF\\d])(' + Object.keys(HOUR_WORDS).join('|') + ')\\s*و\\s*(نیم|ربع)(?![\\u0600-\\u06FF])(?=\\s*(?:صبح|ظهر|عصر|شب|بعد\\s*از\\s*ظهر|بعدازظهر|امروز|فردا))', 'g'), (_, w, k) => 'ساعت ' + HOUR_WORDS[w] + ' و ' + k);
  return t.replace(/\s+/g, ' ');
}

/* ---------- تشخیص پیشرفته زمان و بازه‌های فارسی ---------- */
const DAYS_MAP = {'شنبه':6, 'یکشنبه':0, 'دوشنبه':1, 'سه‌شنبه':2, 'سه شنبه':2, 'چهارشنبه':3, 'پنجشنبه':4, 'جمعه':5};

export function parseWhen(raw){
  const text = normText(raw), now = new Date(), d = new Date(now);
  const AFTER = '(?:دیگه|دیگر|بعد)?';
  let m;
  const hasClock = /(?<!\d\s*)ساعت\s*\d/.test(text) || /(?<![\d:])\d{1,2}\s*[:٫]\s*\d{2}(?!\d)/.test(text);

  if (!hasClock) {
  if (new RegExp('ربع\\s*(?:ساعت\\s*)?' + AFTER).test(text)){ d.setMinutes(d.getMinutes()+15); return {date:d, ok:true}; }
  if (new RegExp('نیم\\s*ساعت\\s*' + AFTER).test(text)){ d.setMinutes(d.getMinutes()+30); return {date:d, ok:true}; }
  
  m = text.match(new RegExp('(\\d+)\\s*ساعت\\s*و\\s*نیم\\s*' + AFTER));
  if (m){ d.setMinutes(d.getMinutes() + (+m[1])*60 + 30); return {date:d, ok:true}; }
  
  m = text.match(new RegExp('(\\d+)\\s*ساعت\\s*و\\s*(\\d+)\\s*(?:دقیقه|دیقه)\\s*' + AFTER));
  if (m){ d.setMinutes(d.getMinutes() + (+m[1])*60 + (+m[2])); return {date:d, ok:true}; }

  // جستجوی امن برای هر عدد (رقمی یا تبدیل شده) به همراه واحد دقیقه، ساعت و غیره
  m = text.match(new RegExp('(\\d+)\\s*(دقیقه|دیقه|ساعت|روز|هفته|ماه|سال)\\s*' + AFTER));
  if (m){
    const n = +m[1];
    const u = m[2];
    if (u === 'دیقه' || u === 'دقیقه') d.setMinutes(d.getMinutes() + n);
    else if (u === 'ساعت') d.setHours(d.getHours() + n);
    else if (u === 'روز') d.setDate(d.getDate() + n);
    else if (u === 'هفته') d.setDate(d.getDate() + (n * 7));
    else if (u === 'ماه') d.setMonth(d.getMonth() + n);
    else if (u === 'سال') d.setFullYear(d.getFullYear() + n);
    return {date:d, ok:true};
  }
  }

  if (/هفته\s*(?:بعد|آینده)/.test(text) && !Object.keys(DAYS_MAP).some(k => text.includes(k))){ d.setDate(d.getDate()+7); return parseTimeOnly(text, d); }
  if (/ماه\s*(?:بعد|آینده)/.test(text)){ d.setMonth(d.getMonth()+1); return parseTimeOnly(text, d); }
  if (/سال\s*(?:بعد|آینده)/.test(text)){ d.setFullYear(d.getFullYear()+1); return parseTimeOnly(text, d); }

  let weeksAhead = 0;
  if (/دو\s*هفته/.test(text)) weeksAhead = 2;
  else if (/سه\s*هفته/.test(text)) weeksAhead = 3;
  else if (/هفته\s*(?:بعد|آینده)/.test(text)) weeksAhead = 1;

  let targetDayOfWeek = null;
  for (let key in DAYS_MAP) {
    if (text.includes(key)) {
      targetDayOfWeek = DAYS_MAP[key];
      break;
    }
  }

  let dayShift = null;
  if (/پس\s*فردا/.test(text)) dayShift = 2;
  else if (/فردا/.test(text)) dayShift = 1;
  else if (/امروز/.test(text)) dayShift = 0;
  else if (targetDayOfWeek !== null) {
    const currentDay = now.getDay();
    let diff = (targetDayOfWeek - currentDay + 7) % 7;
    if (diff === 0) diff = 7; 
    
    if (weeksAhead > 0) {
      diff += (weeksAhead - 1) * 7;
    }
    dayShift = diff;
  }

  if (dayShift !== null){
    d.setDate(d.getDate() + dayShift);
    return parseTimeOnly(text, d, true);
  }

  const x = new Date(now.getTime() + 3600e3); 
  x.setSeconds(0,0); 
  return {date:x, ok:false};
}

export function parseTimeOnly(text, d, foundDate = false){
  text = normText(text);
  const SUF = '(?:\\s*و\\s*(\\d{1,2})\\s*(?:دقیقه|دیقه)|\\s*و\\s*(نیم)|\\s*و\\s*(ربع))?';
  let h = null, min = 0, m;
  if ((m = text.match(new RegExp('ساعت\\s*(\\d{1,2})(?:\\s*[:٫]\\s*(\\d{2}))?' + SUF)))) {
    h = +m[1]; min = m[2] ? +m[2] : m[3] ? +m[3] : m[4] ? 30 : m[5] ? 15 : 0;
  } else if ((m = text.match(/(?<![\d:])(\d{1,2})\s*[:٫]\s*(\d{2})(?!\d)/))) {          // «6:30 عصر» بدون کلمهٔ ساعت
    h = +m[1]; min = +m[2];
  } else if ((m = text.match(/(?<![\d:])(\d{1,2})\s*و\s*(نیم|ربع)(?![\u0600-\u06FF])(?!\s*(?:ساعت|دقیقه|دیقه|روز|هفته|ماه|سال))/))) {
    h = +m[1]; min = m[2] === 'نیم' ? 30 : 15;                                      // «6 و نیم عصر»
  }
  if (h !== null && h <= 23 && min <= 59){
    const pm = /(عصر|شب|بعد\s*از\s*ظهر|بعدازظهر)/.test(text), noon = /ظهر/.test(text) && !pm, am = /صبح/.test(text);
    if (pm && h<12) h+=12; else if (noon && h<7) h+=12; else if (am && h===12) h=0;
    d.setHours(h, min, 0, 0);
  } else if (foundDate) {
    d.setHours(9,0,0,0);
  }
  return {date:d, ok:true};
}
