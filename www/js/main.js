import { g_to_j, j_to_g } from './jalali.js';
import { normDigits, normText, parseWhen, parseTimeOnly } from './parse-time.js';
import { BASE_YEAR, MONTHS, DEFAULT_USD_POINTS, faNum as fa, money, both, parseAmount, parseNumber, mergePoints, usdOn, toISO, valueToday, netOf, brief } from './gifts.js';
import { fetchRemoteRates } from './rates.js';
import { RATES_URL, ratesUrlConfigured } from './config.js';
import { openCalendar } from './calendar.js';
import { initMeds } from './meds-ui.js';
import { SOUNDS, normalizeSettings, resolveTheme, channelIdFor } from './settings.js';

const $ = s => document.querySelector(s);
const dbg = m => { const h = document.querySelector('#hint'); if (h) h.textContent = 'خطا: ' + m; try { toast('خطا: ' + m); } catch (e) {} };
window.addEventListener('error', e => dbg(e.message));
window.addEventListener('unhandledrejection', e => dbg((e.reason && e.reason.message) || e.reason));
const CAP = window.Capacitor, NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform()), P = NATIVE ? CAP.Plugins : {};
let BM = null;
let LN = null;
try { if (NATIVE) LN = (P && P['Local'+'Notifications']) || CAP.registerPlugin('LocalNotifications'); } catch(e){ LN = null; }
const muteOn = () => false;
const beepMute = on => { try {
  if (!NATIVE || !muteOn()) return;
  if (!BM) BM = CAP.registerPlugin('BeepMute');
  BM[on ? 'mute' : 'unmute']().catch(() => {});
} catch(e){} };
const nid = id => Math.floor(Number(id) % 2147483647);
const NAG_MS = 300000, NAG_COUNT = 24; // هر ۵ دقیقه، تا ۲ ساعت
const nagId = (id, k) => (nid(id) + k) % 2147483647;
const KEY = 'nudgemate.v1';
let items = [];
try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { items = []; }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} };

/* ---------- تنظیمات ظاهر و صدای اعلان ---------- */
const SET_KEY = 'yadyar.settings.v1';
let settings = (() => { try { return normalizeSettings(JSON.parse(localStorage.getItem(SET_KEY))); } catch (e) { return normalizeSettings(null); } })();
const darkMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) {} };
function applySettings(){
  const root = document.documentElement, theme = resolveTheme(settings.theme, !!(darkMQ && darkMQ.matches));
  root.dataset.theme = theme;
  root.dataset.font = settings.font;
  root.dataset.elder = settings.elder ? '1' : '0';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#1B2238' : '#FFF6F1');
}
if (darkMQ) darkMQ.addEventListener('change', () => { if (settings.theme === 'system') applySettings(); });
applySettings();

// کانال اعلان برای صدای انتخابی؛ اگر «پیش‌فرض گوشی» باشد یا ساخت کانال شکست بخورد، رفتار قبلی (بدون کانال) حفظ می‌شود
const NOTIF_ICON = { smallIcon: 'ic_stat_yadyar', largeIcon: 'ic_large_yadyar', iconColor: '#E9573F' };
const addressName = () => settings.name ? settings.name + '، ' : '';
const notifTitle = () => '⏳ ' + addressName() + 'یادآور یادیار';
const channelsMade = new Set();
let lastSoundError = '';
const rawName = f => f.replace(/\.[A-Za-z0-9]+$/, '');          // اندروید نام فایل را بدون پسوند می‌خواهد
async function soundChannel(){
  const id = channelIdFor(settings.sound);
  if (!id || !NATIVE || !LN) return null;
  const file = SOUNDS[settings.sound].file, res = file ? rawName(file) : null;
  try {
    if (!channelsMade.has(id)) {
      const opts = { id, name: 'یادآورها — ' + SOUNDS[settings.sound].label, description: 'صدای ' + SOUNDS[settings.sound].label, importance: 5, visibility: 1, vibration: true, lights: true };
      if (res) opts.sound = res;                         // «پیش‌فرض گوشی» = بدون صدای سفارشی
      await LN.createChannel(opts);
      channelsMade.add(id);
    }
    lastSoundError = '';
    return { ...NOTIF_ICON, channelId: id, ...(res ? { sound: res } : {}) };
  } catch (e) { lastSoundError = (e && e.message) || String(e); return null; }
}

function initShamsiPicker() {
  const now = new Date();
  const [jy, jm, jd] = g_to_j(now.getFullYear(), now.getMonth() + 1, now.getDate());

  const yEl = $('#sYear'), mEl = $('#sMonth'), dEl = $('#sDay'), hEl = $('#sHour'), minEl = $('#sMinute');
  
  yEl.innerHTML = '';
  for(let y = jy; y <= jy + 5; y++) {
    yEl.innerHTML += `<option value="${y}">${y}</option>`;
  }
  yEl.value = jy;
  mEl.value = jm;

  updateDaysCount(jy, jm, jd);

  hEl.innerHTML = '';
  for(let h = 0; h < 24; h++) {
    const sh = String(h).padStart(2, '0');
    hEl.innerHTML += `<option value="${h}">${sh}</option>`;
  }
  hEl.value = now.getHours();

  minEl.innerHTML = '';
  for(let m = 0; m < 60; m++) {
    const sm = String(m).padStart(2, '0');
    minEl.innerHTML += `<option value="${m}">${sm}</option>`;
  }
  minEl.value = now.getMinutes();

  syncPickerToHidden();
}

function updateDaysCount(jy, jm, targetDay) {
  const dEl = $('#sDay');
  let maxDays = 31;
  if (jm > 6 && jm < 12) maxDays = 30;
  else if (jm === 12) {
    maxDays = ((jy % 33 === 1 || jy % 33 === 5 || jy % 33 === 9 || jy % 33 === 13 || jy % 33 === 17 || jy % 33 === 22 || jy % 33 === 26 || jy % 33 === 30)) ? 30 : 29;
  }
  dEl.innerHTML = '';
  for(let d = 1; d <= maxDays; d++) {
    dEl.innerHTML += `<option value="${d}">${d}</option>`;
  }
  dEl.value = Math.min(targetDay, maxDays);
}

function syncPickerToHidden() {
  const jy = parseInt($('#sYear').value);
  const jm = parseInt($('#sMonth').value);
  const jd = parseInt($('#sDay').value);
  const h = parseInt($('#sHour').value);
  const min = parseInt($('#sMinute').value);

  const [gy, gm, gd] = j_to_g(jy, jm, jd);
  const dateObj = new Date(gy, gm - 1, gd, h, min, 0);
  
  const p = n => String(n).padStart(2,'0');
  $('#when').value = `${dateObj.getFullYear()}-${p(dateObj.getMonth()+1)}-${p(dateObj.getDate())}T${p(dateObj.getHours())}:${p(dateObj.getMinutes())}`;
  
  const weekDays = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const wDayName = weekDays[dateObj.getDay()];
  const monthNames = ['', 'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  
  $('#shamsiSummary').textContent = `${wDayName}، ${jd} ${monthNames[jm]} ${jy} - ساعت ${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
  $('#dateBtn').textContent = `${wDayName}، ${jd} ${monthNames[jm]} ${jy}`;
  $('#tPick').value = `${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`;
}

$('#sYear').onchange = () => { updateDaysCount(parseInt($('#sYear').value), parseInt($('#sMonth').value), parseInt($('#sDay').value)); syncPickerToHidden(); };
$('#sMonth').onchange = () => { updateDaysCount(parseInt($('#sYear').value), parseInt($('#sMonth').value), parseInt($('#sDay').value)); syncPickerToHidden(); };
$('#sDay').onchange = syncPickerToHidden;
$('#sHour').onchange = syncPickerToHidden;
$('#sMinute').onchange = syncPickerToHidden;
$('#tPick').addEventListener('change', e => {
  const m = /^(\d{1,2}):(\d{2})/.exec(e.target.value || '');
  if (!m) return;
  $('#sHour').value = String(+m[1]); $('#sMinute').value = String(+m[2]);
  syncPickerToHidden();
});
$('#dateBtn').addEventListener('click', () => {
  const n = new Date(), t = g_to_j(n.getFullYear(), n.getMonth() + 1, n.getDate());
  openCalendar({
    jy: +$('#sYear').value, jm: +$('#sMonth').value, jd: +$('#sDay').value,
    min: t, max: [t[0] + 5, 12, 30],
    onPick: (y, m, d) => { $('#sYear').value = y; $('#sMonth').value = m; updateDaysCount(y, m, d); $('#sDay').value = d; syncPickerToHidden(); }
  });
});

function setPickerFromDate(d) {
  d = new Date(Math.round(d.getTime() / 60000) * 60000); // گرد کردن به نزدیک‌ترین دقیقه
  const [jy, jm, jd] = g_to_j(d.getFullYear(), d.getMonth() + 1, d.getDate());
  $('#sYear').value = jy;
  $('#sMonth').value = jm;
  updateDaysCount(jy, jm, jd);
  $('#sDay').value = jd;
  $('#sHour').value = d.getHours();
  $('#sMinute').value = d.getMinutes();
  syncPickerToHidden();
}

/* ---------- ابزارهای نمایشی شمسی ---------- */
const fmt = ts => {
  const d = new Date(ts);
  const [jy, jm, jd] = g_to_j(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const monthNames = ['', 'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const weekDays = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
  const p = n => String(n).padStart(2,'0');
  return `${weekDays[d.getDay()]}، ${jd} ${monthNames[jm]} ${jy} - ساعت ${p(d.getHours())}:${p(d.getMinutes())}`;
};
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.style.display='block'; clearTimeout(toast.h); toast.h=setTimeout(()=>t.style.display='none',6000); }

/* ---------- بخش ضبط صدا (دست‌نخورده و کاملاً سالم) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false, wantOn = false, acc = '', cur = '';
const micEl = $('#mic');
const showText = () => { $('#hint').textContent = '«' + (acc + ' ' + cur).trim() + '»'; };
function uiOn(){ listening = true; micEl.classList.add('on'); micEl.setAttribute('aria-label','در حال گوش دادن… رها کنید'); if (!acc && !cur) $('#hint').textContent = 'در حال گوش دادن… صحبت کنید و دکمه را رها کنید'; }
function uiOff(){ listening = false; micEl.classList.remove('on'); micEl.setAttribute('aria-label','ضبط صدا با نگه داشتن دکمه'); }
function finish(){ beepMute(false); wantOn = false; uiOff(); const t = (acc + ' ' + cur).trim(); acc = ''; cur = ''; if (t) fillFrom(t); }

function micStart(){
  if (wantOn) return;
  acc = ''; cur = ''; wantOn = true;
  if (NATIVE){ beepMute(true); return nativeStart(); }
  if (!SR){ wantOn = false; $('#hint').textContent = 'مرورگر شما تبدیل صدا به متن را پشتیبانی نمی‌کند.'; $('#title').focus(); return; }
  webStart();
}
function micStop(){
  if (!wantOn) return;
  wantOn = false;
  try { NATIVE ? P.SpeechRecognition.stop() : rec && rec.stop(); } catch(e){}
  finish();
}

async function nativeStart(){
  const S = P.SpeechRecognition, opts = {language:'fa-IR', partialResults:true, popup:false, maxResults:1};
  try {
    const perm = await S.requestPermissions();
    if (perm.speechRecognition !== 'granted'){ beepMute(false); wantOn = false; $('#hint').textContent = 'دسترسی میکروفون داده نشده.'; return; }
    await S.removeAllListeners();
    S.addListener('partialResults', d => { cur = (d.matches || [])[0] || cur; showText(); });
    S.addListener('listeningState', d => { if (d.status === 'started'){ uiOn(); if (acc) showText(); } if (d.status === 'stopped'){ if (!wantOn) finish(); } });
    uiOn();
    await S.start(opts);
  } catch(e){ beepMute(false); wantOn = false; uiOff(); $('#hint').textContent = 'ضبط انجام نشد.'; }
}

function webStart(){
  rec = new SR(); rec.lang = 'fa-IR'; rec.interimResults = true; rec.continuous = true;
  rec.onstart = () => { uiOn(); if (acc) showText(); };
  rec.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript + ' '; cur = t.trim(); showText(); };
  rec.onerror = e => { if (e.error === 'no-speech' || e.error === 'aborted') return; wantOn = false; $('#hint').textContent = 'ضبط انجام نشد. دوباره امتحان کنید.'; };
  rec.onend = () => { finish(); };
  rec.start();
}

let isPressing = false;
micEl.addEventListener('pointerdown', e => {
  e.preventDefault();
  try { micEl.setPointerCapture(e.pointerId); } catch(x){}
  if (!isPressing) { isPressing = true; micStart(); }
});
const release = e => {
  if (isPressing) { isPressing = false; micStop(); }
};
micEl.addEventListener('pointerup', release);
micEl.addEventListener('pointercancel', release);
micEl.addEventListener('contextmenu', e => e.preventDefault());
micEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); } });

function fillFrom(text){
  const r = parseWhen(text);
  let title = normText(text)
    .replace(/(?:\d+\s*(?:ساعت|روز|هفته|ماه|سال)\s*(?:و\s*(?:نیم|\d+\s*(?:دقیقه|دیقه))\s*)?|\d+\s*(?:دقیقه|دیقه|روز)\s*|(?:یک\s+)?(?:نیم|ربع)\s*(?:ساعت\s*)?)(?:دیگه|دیگر|بعد)?/g, ' ')
    .replace(/(دو\s*هفته\s*بعد|سه\s*هفته\s*بعد|هفته\s*بعد|شنبه|یکشنبه|دوشنبه|سه‌شنبه|سه شنبه|چهارشنبه|پنجشنبه|جمعه|پس\s*فردا|فردا|امروز|ماه\s*بعد|سال\s*بعد)/g, ' ')
    .replace(/ساعت\s*\d{1,2}(?:\s*[:٫]\s*\d{2})?(?:\s*و\s*(?:نیم|ربع|\d{1,2}\s*(?:دقیقه|دیقه)))?/g, ' ')
    .replace(/(صبح|ظهر|عصر|شب|بعد\s*از\s*ظهر)/g, ' ')
    .replace(/(?:^|\s)(?:یادم\s*بنداز(?:\s*که)?|یادم\s*باشه(?:\s*که)?|یادآوری\s*کن|یادآور)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!title) title = text.trim();
  $('#title').value = title;
  setPickerFromDate(r.date);
  $('#hint').textContent = r.ok ? 'زمان تشخیص داده شد. اگر درست است ذخیره کنید.' : 'زمان را متوجه نشدم. لطفاً زمان را خودتان انتخاب کنید.';
}

/* ---------- ذخیره و مدیریت پیشرفته اعلان‌ها ---------- */
$('#save').onclick = async () => {
  const title = $('#title').value.trim(), when = $('#when').value;
  if (!title) return toast('متن یادآور را بنویسید یا بگویید.');
  if (!when) return toast('زمان یادآوری را انتخاب کنید.');
  if (new Date(when).getTime() < Date.now() - 30000) return toast('این زمان گذشته است. یک زمان آینده انتخاب کنید.');
  
  const it = {
    id: Date.now(), 
    title, 
    ts: new Date(when).getTime(), 
    rep: $('#rep').value, 
    done: false, 
    fired: false,
    lastNag: 0
  };
  items.push(it); 
  persist(); 
  resetForm(); 
  render(); 
  closeSheet('shRem');
  toast('در حال ثبت یادآور...');
  const res = await nativeSchedule(it);
  toast(res || 'یادآور با موفقیت ذخیره شد.');
};

$('#clear').onclick = resetForm;
function resetForm(){ 
  $('#title').value=''; 
  initShamsiPicker(); // بازنشانی زنده زمان فرم به ساعت و تاریخ جاری
  $('#rep').value=''; 
  $('#hint').textContent='دکمه میکروفون را نگه دارید و صحبت کنید'; 
}

function render(){
  const up = items.filter(i=>!i.done).sort((a,b)=>a.ts-b.ts);
  const row = i => `<li class="item ${i.done?'done':''} ${!i.done&&i.ts<Date.now()?'late':''}">
    <input type="checkbox" style="width:22px" aria-label="انجام شد" ${i.done?'checked':''} data-done="${i.id}">
    <div class="t"><b>${esc(i.title)}</b><small>${fmt(i.ts)}${i.rep?' · تکرار':''}${!i.done&&i.ts<Date.now()?' · گذشته':''}</small></div>
    <button class="x" aria-label="حذف" data-del="${i.id}">×</button></li>`;
  $('#upcoming').innerHTML = up.map(row).join('') || '<li class="empty">هنوز یادآوری ثبت نشده.<br>برای شروع، دکمهٔ + پایین صفحه را بزنید.</li>';
  $('#cntUp').textContent = fa(up.length);
  $('#cntDone').textContent = fa(items.filter(i=>i.done).length);
  $('#past').innerHTML = items.filter(i=>i.done).sort((a,b)=>b.ts-a.ts).slice(0,15).map(row).join('') || '<li class="empty">هنوز چیزی انجام نشده.</li>';
}
const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

document.addEventListener('click', e => {
  const del = e.target.dataset.del, done = e.target.dataset.done;
  if (del){ nativeCancel(del); items = items.filter(i=>i.id!=del); persist(); render(); }
  if (done){ 
    const it = items.find(i=>i.id==done); 
    if(it){ 
      it.done = e.target.checked; 
      if (it.done) nativeCancel(it.id); 
      persist(); 
      render(); 
    } 
  }
});

/* ---------- اعلان و Nagging (تکرار هر ۵ دقیقه تا زمان تیک خوردن) ---------- */
// اجازهٔ اعلان به‌صورت خودکار درخواست می‌شود (بدون دکمه)
(async () => {
  try {
    if (NATIVE && LN) {
      const p = await LN.checkPermissions();
      if (p.display !== 'granted') await LN.requestPermissions();
    } else if ('Notification' in window && Notification.permission === 'default') {
      document.addEventListener('click', () => { try { Notification.requestPermission(); } catch(e){} }, { once: true });
    }
  } catch(e){}
})();

function beep(){ 
  try { 
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const o = c.createOscillator();
    const g = c.createGain(); 
    o.connect(g); 
    g.connect(c.destination); 
    o.frequency.value = 880; 
    g.gain.value = 0.3; 
    o.start(); 
    setTimeout(()=>{ o.stop(); c.close(); }, 600);
  } catch(e){} 
}

async function fire(it){
  beep(); 
  toast('⏰ ' + it.title);
  
  if (!NATIVE && 'Notification' in window && Notification.permission === 'granted'){
    try { 
      const reg = await navigator.serviceWorker.getRegistration(); 
      if(reg) {
        reg.showNotification('یادآور یاد‌یار', {
          body: it.title, 
          icon: 'icons/icon-192.png', 
          tag: String(it.id),
          requireInteraction: true
        });
      } else {
        new Notification('یادآور یاد‌یار', { body: it.title, requireInteraction: true });
      } 
    } catch(e){}
  } else if (NATIVE && it.fired && Date.now() > it.ts + (NAG_COUNT + 1) * NAG_MS) { // تکرار یادآوری؛ اولین اعلان را خود زمان‌بندی بومی می‌دهد
    try {
      const ch = await soundChannel();
      await LN.schedule({
        notifications: [{
          id: nid(it.id) + Math.floor(Math.random()*1000), 
          title: notifTitle(), 
          body: it.title,
          schedule: { at: new Date(Date.now() + 1000) },
          ...(ch || {})
        }]
      });
    } catch(e){ toast('خطای اعلان: ' + (e.message || e)); }
  }
}

setInterval(() => {
  const now = Date.now();
  let updated = false;

  items.forEach(i => {
    if (!i.done && i.ts <= now) {
      if (!i.fired || (now - (i.lastNag || i.ts) >= 300000)) {
        fire(i);
        i.fired = true;
        i.lastNag = now;
        updated = true;
      }
    }
  });

  if (updated) {
    persist();
    render();
  }
}, 10000);

async function nativeSchedule(it, noNag){
  if (!NATIVE) return '';
  if (!LN) return 'پلاگین اعلان در برنامه پیدا نشد.';
  try {
    let perm = await LN.checkPermissions();
    if (perm.display !== 'granted') perm = await LN.requestPermissions();
    if (perm.display !== 'granted') return 'اجازه اعلان داده نشده است. از تنظیمات گوشی فعالش کنید.';
    let exactNote = '';
    try {
      const ex = await LN.checkExactNotificationSetting();
      if (ex.exact_alarm !== 'granted') {
        exactNote = ' (آلارم دقیق مجاز نیست؛ ممکن است با تأخیر بیاید)';
        try { await LN.changeExactNotificationSetting(); } catch(e){}
      }
    } catch(e){}

    const schedule = { at: new Date(it.ts), allowWhileIdle: true };
    if (it.rep) schedule.every = it.rep;
    const ch = (await soundChannel()) || {};

    const list = [{
      id: nid(it.id), 
      title: notifTitle(), 
      body: it.title, 
      schedule,
      ...ch
    }];
    if (!noNag) {
      for (let k = 1; k <= NAG_COUNT; k++) {
        list.push({
          id: nagId(it.id, k),
          title: notifTitle(),
          body: it.title,
          schedule: { at: new Date(it.ts + k * NAG_MS), allowWhileIdle: true },
          ...ch
        });
      }
    }
    await LN.schedule({ notifications: list });
    const p2 = n => String(n).padStart(2, '0');
    const d = new Date(it.ts);
    return 'اعلان برای ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' ثبت شد' + (noNag ? '' : ' (تکرار هر ۵ دقیقه تا تیک خوردن)') + exactNote;
  } catch(e){ return 'خطا در زمان‌بندی اعلان: ' + (e.message || e); }
}

async function nativeCancel(id){ 
  if (NATIVE) {
    try { 
      const ids = [{ id: nid(id) }];
      for (let k = 1; k <= NAG_COUNT; k++) ids.push({ id: nagId(id, k) });
      await LN.cancel({ notifications: ids }); 
    } catch(e){} 
  }
}


initShamsiPicker();
beepMute(false);
render();

/* ---------- ناوبری، برگه‌ها و دکمهٔ شناور (فقط ظاهر) ---------- */
/* ---------- دکمهٔ برگشت گوشی ----------
   MainActivity (ساخته‌شده در build-apk.yml) هنگام برگشت window.__yyBack() را صدا می‌زند:
   اگر true برگرداند (برگه/تقویم بسته شد یا به صفحهٔ اصلی رفتیم) برنامه نمی‌بندد؛ در غیر این‌صورت خروج عادی. */
const nav = (() => {
  const stack = [];
  const api = {
    push(e){ stack.push(e); },
    release(key){ const i = stack.findIndex(e => e.key === key); if (i >= 0) stack.splice(i, 1); },
    back(){ const e = stack.pop(); if (!e) return false; try { e.undo(); } catch (x) {} return true; },
  };
  window.__yyBack = () => api.back();
  window.__yyNav = api;
  return api;
})();
function hideSheet(id){
  $('#' + id).classList.add('hidden');
  if (!document.querySelector('.sheet:not(.hidden)')) document.body.classList.remove('noscroll');
}
function openSheet(id){
  const wasOpen = !$('#' + id).classList.contains('hidden');
  $('#' + id).classList.remove('hidden'); document.body.classList.add('noscroll');
  if (!wasOpen) nav.push({ key: 'sheet:' + id, undo: () => hideSheet(id) });
}
function closeSheet(id){
  if ($('#' + id).classList.contains('hidden')) return;
  hideSheet(id); nav.release('sheet:' + id);
}
(function(){
  const ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  let tab = 'rem';
  function showTab(t, fromBack){
    if (!fromBack && t !== tab) {                       // تب‌های غیر از «یادآورها» یک مورد در تاریخچه می‌گیرند
      if (t === 'rem') nav.release('tab');
      else if (tab === 'rem') nav.push({ key: 'tab', undo: () => showTab('rem', true) });
    }
    tab = t;
    for (const k of ['rem', 'med', 'gift', 'set']) $('#pg-' + k).classList.toggle('active', k === t);
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    const fab = $('#fab');
    fab.classList.toggle('hidden', t === 'set');
    fab.innerHTML = ICON_PLUS;
    fab.setAttribute('aria-label', t === 'gift' ? 'ثبت کادوی جدید' : t === 'med' ? 'داروی جدید' : 'یادآور جدید');
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('#fab').addEventListener('click', () => {
    if (tab === 'gift') document.dispatchEvent(new Event('open-gift'));
    else if (tab === 'med') document.dispatchEvent(new Event('open-med'));
    else { resetForm(); openSheet('shRem'); }
  });
  document.querySelectorAll('.acc-h').forEach(b => b.addEventListener('click', () => {
    const open = $(b.dataset.target).classList.toggle('hidden') === false;
    b.setAttribute('aria-expanded', String(open));
  }));
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c) closeSheet(c.closest('.sheet').id);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.sheet:not(.hidden)').forEach(s => closeSheet(s.id));
  });
  showTab('rem');
})();

/* ---------- دفتر کادوها: ارزش امروز بر پایهٔ نرخ دلار همان تاریخ ---------- */
(function(){ try {
  const GK = 'yadyar.gifts.v1', UK = 'yadyar.usdnow.v1', RK = 'yadyar.usd.remote.v1';
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch(e){ return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };

  let gifts = load(GK, []); if (!Array.isArray(gifts)) gifts = [];
  let userNow = Number(load(UK, 0)); if (!(userNow > 0)) userNow = 0;
  let remote = load(RK, null); if (!remote || !Array.isArray(remote.points)) remote = null;
  const points = () => mergePoints(DEFAULT_USD_POINTS, remote && remote.points);
  const todayJ = () => { const d = new Date(); return g_to_j(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const todayISO = () => { const d = new Date(); return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const dateLabel = (y, m, d) => fa(d) + ' ' + MONTHS[m - 1] + ' ' + fa(y);

  let gDate = todayJ(), gKind = 'in';
  const syncDateBtn = () => { $('#gDateBtn').textContent = dateLabel(...gDate); };
  $('#gDateBtn').addEventListener('click', () => {
    openCalendar({ jy: gDate[0], jm: gDate[1], jd: gDate[2], min: [BASE_YEAR, 1, 1], max: todayJ(),
      onPick: (y, m, d) => { gDate = [y, m, d]; syncDateBtn(); } });
  });
  $('#gKind').addEventListener('click', e => {
    const b = e.target.closest('[data-kind]'); if (!b) return;
    gKind = b.dataset.kind;
    [...$('#gKind').children].forEach(x => x.classList.toggle('on', x === b));
  });
  document.addEventListener('open-gift', () => {
    $('#gWho').value = ''; $('#gOcc').value = ''; $('#gAmt').value = '';
    gDate = todayJ(); syncDateBtn(); openSheet('shGift');
  });

  function renderGifts(){
    const P = points(), tISO = todayISO(), q = ($('#gFind').value || '').trim();
    const list = gifts.filter(g => !q || String(g.who).includes(q))
      .sort((a, b) => (b.jy - a.jy) || (b.jm - a.jm) || (b.jd - a.jd) || (b.id - a.id));
    const tot = { in: { n: 0, a: 0, u: 0 }, out: { n: 0, a: 0, u: 0 } };
    $('#gList').innerHTML = list.map(g => {
      const c = valueToday(g, P, tISO, userNow), t = tot[g.kind === 'out' ? 'out' : 'in'];
      t.n++; t.a += g.amount; t.u += c.usd;
      return `<li class="item gift"><div class="t">
        <b>${esc(String(g.who))}${g.occ ? ' — ' + esc(String(g.occ)) : ''}<span class="gbadge">${g.kind === 'out' ? 'دادم' : 'گرفتم'}</span></b>
        <small>${dateLabel(g.jy, g.jm, g.jd)} · ثبت‌شده: ${both(g.amount)}</small>
        <small>ارزش امروز: ≈ <b>${both(c.usd)}</b> (×${fa(c.kUsd.toFixed(2))})</small>
        <small>دلار آن روز ≈ ${money(c.usdThen)} · امروز ≈ ${money(c.usdNow)} تومان</small>
      </div><button class="x" aria-label="حذف" data-gdel="${g.id}">×</button></li>`;
    }).join('') || '<li class="empty">هنوز کادویی ثبت نشده.<br>برای شروع دکمهٔ + را بزنید.</li>';
    const box = $('#gTotals');
    if (!list.length) { box.classList.add('hidden'); return; }
    const dirText = { in: 'بیشتر گرفته‌اید', out: 'بیشتر داده‌اید', even: 'برابر' };
    const row = (label, t) => t.n ? `<div class="sumrow"><span>${label} (${fa(t.n)})</span><b>${brief(t.u)}</b></div>` : '';
    let net = '';
    if (tot.in.n && tot.out.n) {
      const u = netOf(tot.in.u, tot.out.u);
      net = `<div class="sumrow net"><span>خالص · ${dirText[u.dir]}</span><b>${u.dir === 'in' ? '+' : u.dir === 'out' ? '−' : ''}${brief(u.value)}</b></div>`;
    }
    box.innerHTML = row('گرفته‌ام', tot.in) + row('داده‌ام', tot.out) + net + '<span class="cap">به ارزش امروز</span>';
    box.classList.remove('hidden');
  }

  $('#gSave').onclick = () => {
    const who = $('#gWho').value.trim(), amount = parseAmount($('#gAmt').value);
    if (!who) return toast('نام شخص را بنویسید.');
    if (!(amount > 0)) return toast('مبلغ را درست وارد کنید (مثلاً ۳ میلیون یا ۳۰۰۰۰۰۰).');
    gifts.push({ id: Date.now(), who, occ: $('#gOcc').value.trim(), kind: gKind,
      jy: gDate[0], jm: gDate[1], jd: gDate[2], amount });
    save(GK, gifts);
    closeSheet('shGift');
    renderGifts();
    toast('کادو ثبت شد.');
  };
  $('#gList').addEventListener('click', e => {
    const b = e.target.closest('[data-gdel]'); if (!b) return;
    if (!confirm('این مورد حذف شود؟')) return;
    gifts = gifts.filter(g => String(g.id) !== b.dataset.gdel);
    save(GK, gifts); renderGifts();
  });
  $('#gFind').addEventListener('input', renderGifts);

  // تنظیمات نرخ دلار
  function renderSettings(){
    const now = userNow > 0 ? userNow : usdOn(points(), todayISO());
    $('#usdNow').textContent = money(now) + ' تومان';
    let src = 'منبع: مقادیر داخلی برنامه (تقریبی).';
    if (remote && remote.updated) {
      const [y, m, d] = remote.updated.split('-').map(Number), j = g_to_j(y, m, d);
      src = 'آخرین به‌روزرسانی خودکار: ' + dateLabel(j[0], j[1], j[2]) + '.';
    }
    $('#usdSrc').textContent = userNow > 0 ? 'نرخ دستی شما استفاده می‌شود. ' + src : src;
    $('#usdOverride').value = userNow > 0 ? userNow : '';
  }
  $('#usdOverride').addEventListener('change', e => {
    const v = parseNumber(e.target.value);
    userNow = v > 0 ? v : 0;
    save(UK, userNow); renderSettings(); renderGifts();
  });

  syncDateBtn(); renderSettings(); renderGifts();

  // دریافت تاریخچهٔ به‌روز از اینترنت (اگر نشد، همان مقادیر ذخیره‌شده/داخلی)
  if (ratesUrlConfigured(RATES_URL)) {
    fetchRemoteRates(RATES_URL).then(r => {
      if (!r) return;
      remote = r; save(RK, r); renderSettings(); renderGifts();
    });
  }
} catch(err){ try { dbg('دفتر کادوها: ' + err.message); } catch(e){} } })();

/* ---------- رابط تنظیمات: حالت نمایش، فونت، صدای اعلان ---------- */
(function(){ try {
  const sel = $('#soundSel');
  sel.innerHTML = Object.keys(SOUNDS).map(k => `<option value="${k}">${SOUNDS[k].label}</option>`).join('');
  function sync(){
    document.querySelectorAll('[data-theme-set]').forEach(b => b.classList.toggle('on', b.dataset.themeSet === settings.theme));
    document.querySelectorAll('[data-font-set]').forEach(b => b.classList.toggle('on', b.dataset.fontSet === settings.font));
    sel.value = settings.sound;
    $('#elderToggle').checked = settings.elder;
    $('#waterToggle').checked = settings.water;
    if (document.activeElement !== $('#profName')) $('#profName').value = settings.name;
    if (document.activeElement !== $('#mWho')) $('#mWho').value = settings.name;
    $('#soundPlay').disabled = !SOUNDS[settings.sound].file;
  }
  $('#themeSel').addEventListener('click', e => { const b = e.target.closest('[data-theme-set]'); if (!b) return; settings = normalizeSettings({ ...settings, theme: b.dataset.themeSet }); saveSettings(); applySettings(); sync(); });
  $('#fontSel').addEventListener('click', e => { const b = e.target.closest('[data-font-set]'); if (!b) return; settings = normalizeSettings({ ...settings, font: b.dataset.fontSet }); saveSettings(); applySettings(); sync(); });
  sel.addEventListener('change', () => { settings = normalizeSettings({ ...settings, sound: sel.value }); saveSettings(); sync(); });
  $('#soundPlay').addEventListener('click', () => {
    const f = SOUNDS[settings.sound].file; if (!f) return;
    try { new Audio('sounds/' + f).play().catch(() => toast('پخش نمونه ممکن نشد.')); } catch (e) { toast('پخش نمونه ممکن نشد.'); }
  });
  window.__yySetName = v => { settings = normalizeSettings({ ...settings, name: v }); saveSettings(); sync(); document.dispatchEvent(new Event('elder-changed')); };
  const fromInput = e => { window.__yySetName(e.target.value); };
  $('#profName').addEventListener('input', fromInput); $('#mWho').addEventListener('input', fromInput);
  $('#elderToggle').addEventListener('change', e => {
    if (e.target.checked && !confirm('برنامه به حالت ساده برای سالمند تبدیل می‌شود. برای برگشت، پایین صفحه «خروج از حالت سالمند» را بزنید.')) { e.target.checked = false; return; }
    settings = normalizeSettings({ ...settings, elder: e.target.checked }); saveSettings(); applySettings(); sync(); document.dispatchEvent(new Event('elder-changed'));
  });
  $('#waterToggle').addEventListener('change', e => { settings = normalizeSettings({ ...settings, water: e.target.checked }); saveSettings(); sync(); document.dispatchEvent(new Event('elder-changed')); });
  $('#eldExit').addEventListener('click', () => {
    if (!confirm('از حالت سالمند خارج می‌شوید؟')) return;
    settings = normalizeSettings({ ...settings, elder: false }); saveSettings(); applySettings(); sync(); document.dispatchEvent(new Event('elder-changed'));
  });
  $('#soundTest').addEventListener('click', async () => {
    const info = $('#soundInfo');
    if (!NATIVE || !LN) { info.textContent = 'اعلان آزمایشی فقط داخل برنامهٔ نصب‌شده کار می‌کند.'; return; }
    try {
      let p = await LN.checkPermissions(); if (p.display !== 'granted') p = await LN.requestPermissions();
      if (p.display !== 'granted') { info.textContent = 'اجازهٔ اعلان داده نشده است.'; return; }
      const ch = await soundChannel();
      if (settings.sound !== 'system' && !ch) { info.textContent = 'ساخت کانال صدا شکست خورد: ' + (lastSoundError || 'نامشخص'); return; }
      await LN.schedule({ notifications: [{ id: 2147000001, title: 'اعلان آزمایشی یادیار', body: 'صدا: ' + SOUNDS[settings.sound].label, schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true }, ...(ch || {}) }] });
      let extra = '';
      try { const l = await LN.listChannels(); const c = (l.channels || []).find(x => x.id === (ch && ch.channelId)); if (c) extra = ' · کانال گوشی: صدا=' + (c.sound || 'پیش‌فرض') + '، اهمیت=' + c.importance; } catch (e) {}
      info.textContent = 'اعلان تا ۳ ثانیه دیگر می‌آید' + (ch ? ' (کانال اختصاصی)' : ' (صدای پیش‌فرض گوشی)') + extra;
    } catch (e) { info.textContent = 'خطا: ' + ((e && e.message) || e); }
  });
  sync();
} catch(err){ try { dbg('تنظیمات: ' + err.message); } catch(e){} } })();

/* ---------- تب دارو ---------- */
try { initMeds({ $, toast, esc, openSheet, closeSheet, LN, NATIVE, soundChannel, P, SR, getName: () => settings.name, getWater: () => settings.water, setName: v => window.__yySetName && window.__yySetName(v) }); } catch (err) { try { dbg('دارو: ' + err.message); } catch (e) {} }
