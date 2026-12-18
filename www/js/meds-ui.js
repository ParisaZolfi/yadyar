// رابط و زمان‌بندی تب «دارو»
import { faNum as fa, toISO } from './gifts.js';
import { MAX_TIMES, MAX_MEDS, NAG_MS, MED_NAGS, TOL, DOW_NAMES, dayNumber, isoAddDays, dateLabelISO, normTime, normSleep, normalizeStore, normalizeMed, normalizePlan, planTimes,
  describePlan, medActiveOn, slotCounts, dueOn, takenAt, doseState, nextSlotFor, glassState, weekGlasses, streakOf, weekDots, compliance, buildReport, reportText, reportDays, buildProgram, programText, importMeds, encodeCode, decodeCode,
  medMainId, medOnceId, medNagId, medAllIds, freeN, dayState, takeCheck, parseMedPhrase, buildLogText } from './meds.js';

const SAD = '<svg class="sad" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-label="از دست رفته"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="15" cy="10" r="1" fill="currentColor"/><path d="M8.5 16c1-1.3 2.2-1.9 3.5-1.9s2.5.6 3.5 1.9"/></svg>';
const DOW_ORDER = [6, 0, 1, 2, 3, 4, 5];                     // شنبه … جمعه
const DOW_SHORT = { 6: 'ش', 0: 'ی', 1: 'د', 2: 'س', 3: 'چ', 4: 'پ', 5: 'ج' };
const fh = x => fa(String(Math.round(x * 2) / 2).replace('.', '٫'));      // ساعت با نیم‌واحد

export function initMeds(D){
  const { $, toast, esc, openSheet, closeSheet, LN, NATIVE, soundChannel, P, SR, getName = () => '', setName = () => {}, getWater = () => true } = D;
  const MK = 'yadyar.meds.v1', RK = 'yadyar.reports.v1';
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('ذخیره نشد؛ حافظهٔ برنامه پر است.'); } };
  const today = () => { const d = new Date(); return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  let S = normalizeStore(load(MK), today());
  let reports = (() => { const r = load(RK); return Array.isArray(r) ? r.slice(0, 10) : []; })();
  if (!getName() && S.who) setName(S.who);          // انتقال نام قدیمی به نام عمومی برنامه
  const addr = () => getName() ? getName() + '، ' : '';
  let editing = null, rvCurrent = null, pendingMed = null, pendingTake = null, progTo = '';
  const form = { mode: 'every', dm: 'all', dow: new Set() };
  const save = () => put(MK, S);
  const atTime = (iso, hm) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5)).getTime();
  const medLabel = (name, dose) => name + (dose ? ' — ' + dose : '');
  const icons = cls => `<img class="mi mi-l ${cls}" src="icons/med-light.png" alt=""><img class="mi mi-d ${cls}" src="icons/med-dark.png" alt="">`;

  /* ---------- اعلان‌ها ---------- */
  async function cancelIds(ids){ if (NATIVE && LN && ids.length) try { await LN.cancel({ notifications: ids.map(id => ({ id })) }); } catch (e) {} }
  async function schedule(){
    if (!NATIVE || !LN) return;
    try {
      let p = await LN.checkPermissions(); if (p.display !== 'granted' && S.meds.length) p = await LN.requestPermissions();
      if (p.display !== 'granted' || !S.meds.length) return;
      const ch = (await soundChannel()) || {}, now = Date.now(), t0 = today(), fixed = [], timed = [];
      for (const med of S.meds) {
        const pl = med.plan || {}, body = medLabel(med.name, med.dose) + (getWater() ? ' 💧' : ''), simple = !med.end && !(pl.step > 1);
        med.times.forEach((tm, slot) => {
          const hour = +tm.slice(0, 2), minute = +tm.slice(3, 5);
          if (simple && !pl.days) fixed.push({ id: medMainId(med.n, slot, 0), title: '💊 ' + addr() + 'وقت دارو است', body, schedule: { on: { hour, minute }, allowWhileIdle: true }, ...ch });
          else if (simple) for (const d of pl.days) fixed.push({ id: medMainId(med.n, slot, d + 1), title: '💊 ' + addr() + 'وقت دارو است', body, schedule: { on: { weekday: d + 1, hour, minute }, allowWhileIdle: true }, ...ch });
          else for (let dd = 0; dd < 21; dd++) {
            const iso = isoAddDays(t0, dd), at = atTime(iso, tm);
            if (slotCounts(med, iso, tm) && at > now && !takenAt(S.log, iso, med.id + '|' + tm)) timed.push({ at, item: { id: medOnceId(med.n, slot, dayNumber(iso)), title: '💊 ' + addr() + 'وقت دارو است', body, schedule: { at: new Date(at), allowWhileIdle: true }, ...ch } });
          }
          for (let dd = 0; dd <= 2; dd++) {
            const iso = isoAddDays(t0, dd);
            if (!slotCounts(med, iso, tm) || takenAt(S.log, iso, med.id + '|' + tm)) continue;
            const base = atTime(iso, tm);
            for (let k = 1; k <= MED_NAGS; k++) if (base + k * NAG_MS > now)
              timed.push({ at: base + k * NAG_MS, item: { id: medNagId(med.n, slot, dayNumber(iso), k), title: '⏳ ' + addr() + 'دارویت را خوردی؟', body, schedule: { at: new Date(base + k * NAG_MS), allowWhileIdle: true }, ...ch } });
          }
        });
      }
      timed.sort((a, b) => a.at - b.at);                       // سقف اندروید حدود ۵۰۰ هشدار است؛ نزدیک‌ترها اولویت دارند
      await LN.schedule({ notifications: [...fixed, ...timed.slice(0, Math.max(0, 450 - fixed.length)).map(x => x.item)] });
    } catch (e) { /* اعلان‌ها اختلالی در رابط ایجاد نکنند */ }
  }

  /* ---------- نمایش ---------- */
  const glassImg = st => 'icons/glass-' + (st === 'full' ? 2 : st === 'half' ? 1 : 0) + '.png';
  const glassHTML = () => {
    const t = today(), due = dueOn(S.meds, t), taken = due.filter(d => takenAt(S.log, t, d.key)).length, c = compliance(S.meds, S.log, t, 7), wk = weekGlasses(S.meds, S.log, t, 7);
    return `<div class="glassbox"><img src="${glassImg(glassState(due.length, taken))}" alt=""><div class="gtxt"><div class="gbig">${due.length ? 'امروز ' + fa(taken) + ' از ' + fa(due.length) + ' نوبت' : 'امروز نوبتی نیست'}</div>${c == null ? '' : `<small>پایبندی ۷ روز اخیر: ${fa(c)}٪</small>`}</div></div>
      <div class="wk" aria-label="هفتهٔ اخیر">${wk.map(d => `<img class="${d.state === 'none' ? 'none' : ''}" src="${glassImg(d.state)}" alt="" title="${esc(dateLabelISO(d.iso))}">`).join('')}</div>`;
  };
  const nextOf = (medId, now) => { const m = S.meds.find(x => x.id === medId); return m ? nextSlotFor(m, now) : null; };
  function render(){
    try {
      const t = today(), now = Date.now(), due = dueOn(S.meds, t);
      renderElder();
      $('#mStreak').innerHTML = S.meds.length ? glassHTML() : `<div class="s-top">${icons('mi-lg')}<div>داروهایت را اضافه کن تا استریک پایبندی شروع شود.</div></div>`;
      const items = due.map(d => ({ ...d, ts: takenAt(S.log, t, d.key), st: doseState(S.log, t, d.key, d.time, now) }));
      const missedN = items.filter(x => x.st === 'missed').length;
      $('#mToday').innerHTML = items.length ? (missedN ? `<li class="mbanner">${fa(missedN)} نوبت بیش از یک ساعت گذشته. برای تصمیم دربارهٔ خوردن، به اطلاعات دارو مراجعه کنید.</li>` : '') + items.map(d => {
        if (d.st === 'missed') { const nx = nextOf(d.medId, now); return `<li class="item dose missed">${SAD}<div class="dtime">${fa(d.time)}</div><div class="t"><b>${esc(d.name)}</b><small>${esc(d.dose)}${d.dose ? ' · ' : ''}از دست رفت${nx ? ' · نوبت بعدی ' + fa(nx.time) : ''}</small></div><button type="button" class="take" data-take="${esc(d.key)}">الان خوردم</button></li>`; }
        const hhmm = d.ts ? new Date(d.ts).toTimeString().slice(0, 5) : '';
        return `<li class="item dose ${d.ts ? 'done' : ''} ${d.st === 'due' ? 'late' : ''}"><div class="dtime">${fa(d.time)}</div><div class="t"><b>${esc(d.name)}</b><small>${esc(d.dose)}${d.st === 'due' ? ' · وقتش رسیده' : ''}${d.ts ? ' · خورده شد ' + fa(hhmm) : ''}</small></div><button type="button" class="take ${d.ts ? 'on' : ''}" data-take="${esc(d.key)}">${d.ts ? '✓ خورده شد' : 'خوردم'}</button></li>`;
      }).join('') : `<li class="empty">${S.meds.length ? 'امروز نوبتی نیست.' : 'هنوز دارویی تعریف نشده. دکمهٔ + را بزنید.'}</li>`;
      $('#mList').innerHTML = S.meds.map(m => `<li class="item" data-med="${m.id}"><div class="t"><b>${esc(m.name)}</b><small>${esc(m.dose)}${m.dose ? ' · ' : ''}${esc(describePlan(m))}${describePlan(m) ? ' · ' : ''}ساعت ${m.times.map(fa).join('، ')}${m.end && m.end < t ? ' · پایان یافته' : ''}</small></div><button type="button" class="x" data-medit="${m.id}" aria-label="ویرایش ${esc(m.name)}">ویرایش</button></li>`).join('');
      $('#mRepHead').classList.toggle('hidden', !reports.length);
      $('#mReports').innerHTML = reports.map((r, i) => `<li class="item" data-rep="${i}"><div class="t"><b>${esc(r.w)}</b><small>تا ${esc(dateLabelISO(r.a))} · 🔥 ${fa(r.c)} روز پیاپی</small></div><button type="button" class="x" data-repopen="${i}">نمایش</button></li>`).join('');
    } catch (e) { /* رندر دارو نباید بقیهٔ اپ را خراب کند */ }
  }

  function renderElder(){
    try {
      const t = today(), now = Date.now();
      const items = dueOn(S.meds, t).map(d => ({ ...d, ts: takenAt(S.log, t, d.key), st: doseState(S.log, t, d.key, d.time, now) }));
      const live = items.filter(x => x.st === 'pending' || x.st === 'due'), missed = items.filter(x => x.st === 'missed'), done = items.filter(x => x.st === 'taken');
      $('#eldHello').textContent = 'سلام' + (getName() ? ' ' + getName() : '') + ' 👋';
      const card = x => {
        if (x.st === 'taken') return `<li class="eld-dose done"><div class="eld-time">${fa(x.time)}</div><div class="eld-name">${esc(x.name)}</div><div class="eld-ok">✓ خورده شد ${fa(new Date(x.ts).toTimeString().slice(0, 5))}</div></li>`;
        if (x.st === 'missed') return `<li class="eld-dose missed">${SAD}<div class="eld-time">${fa(x.time)}</div><div class="eld-name">${esc(x.name)}</div><div class="eld-sub">از دست رفت</div><button type="button" class="eld-take alt" data-take="${esc(x.key)}">الان خوردم</button></li>`;
        return `<li class="eld-dose ${x.st === 'due' ? 'late' : ''}"><div class="eld-time">${fa(x.time)}</div><div class="eld-name">${esc(x.name)}</div><div class="eld-sub">${esc(x.dose)}${x.st === 'due' ? ' · وقتش رسیده' : ''}${getWater() ? ' · 💧 با آب' : ''}</div><button type="button" class="eld-take" data-take="${esc(x.key)}">خوردم</button></li>`;
      };
      $('#eldList').innerHTML = items.length ? live.map(card).join('') + (missed.length ? '<li class="mbanner big">نوبت گذشته؛ از پزشک یا داروساز بپرسید یا منتظر نوبت بعد باشید.</li>' + missed.map(card).join('') : '') + done.map(card).join('')
        : `<li class="empty">${S.meds.length ? 'امروز دارویی ندارید.' : 'دارویی ثبت نشده. «دریافت برنامه» را بزنید.'}</li>`;
    } catch (e) {}
  }
  $('#eldReport').addEventListener('click', () => $('#mSendReport').click());
  $('#eldRecv').addEventListener('click', () => $('#mRecv').click());
  document.addEventListener('elder-changed', renderElder);

  /* ---------- ثبت خوردن دارو (با تأیید دوباره) ---------- */
  function doTake(key){
    const t = today(), [mid, tm] = key.split('|'), med = S.meds.find(m => String(m.id) === mid); if (!med) return;
    (S.log[t] = S.log[t] || {})[key] = Date.now(); save(); render();
    const slot = med.times.indexOf(tm), dn = dayNumber(t), ids = [];
    for (let k = 1; k <= MED_NAGS; k++) ids.push(medNagId(med.n, slot, dn, k));
    cancelIds(ids);
    const done = dueOn(S.meds, t).every(d => takenAt(S.log, t, d.key));
    toast(done ? 'آفرین! امروز همهٔ داروها را خوردی 💧' : 'ثبت شد');
  }
  function requestTake(key, elder){
    const t = today(), [mid, tm] = key.split('|'), med = S.meds.find(m => String(m.id) === mid);
    if (!med) return;
    if (takenAt(S.log, t, key)) {
      if (elder) return;                                   // در حالت سالمند ثبت‌شده را نمی‌شود لغو کرد
      if (!confirm('ثبت «خورده شد» لغو شود؟')) return;
      delete S.log[t][key]; save(); render(); schedule(); return;
    }
    const c = takeCheck(med, S.log, t, Date.now());
    if (elder && !c.tooSoon) { doTake(key); return; }       // سالمند: یک لمس کافی است؛ فقط اگر زود بود هشدار
    pendingTake = key;
    const now = Date.now(), nx = nextSlotFor(med, now), st = doseState(S.log, t, key, tm, now), ago = (now - (() => { const [h, mi] = tm.split(':'); const d = new Date(); d.setHours(+h, +mi, 0, 0); return d.getTime(); })()) / 36e5;
    $('#tkBody').innerHTML = `<p><b>${esc(medLabel(med.name, med.dose))}</b><br>نوبت ساعت ${fa(tm)}${st === 'missed' ? ` (${fh(ago)} ساعت پیش)` : ''}</p>
      ${nx ? `<p class="muted">نوبت بعدی: ساعت ${fa(nx.time)} (${fh(nx.hours)} ساعت دیگر)</p>` : ''}
      ${c.last ? `<p class="muted">آخرین خوردن ثبت‌شده: ${fa(new Date(c.last).toTimeString().slice(0, 5))} (${fh(c.since)} ساعت پیش)</p>` : ''}
      ${c.tooSoon ? `<p class="warn">⚠ فقط ${fh(c.since)} ساعت از نوبت قبلی گذشته؛ حداقل فاصله برای این برنامه حدود ${fh(c.minHours)} ساعت است.</p>` : ''}
      ${getWater() ? '<p class="muted">💧 با یک لیوان آب</p>' : ''}
      <p><b>همین الان خوردی؟</b></p>`;
    openSheet('shTake');
  }
  $('#mToday').addEventListener('click', e => { const b = e.target.closest('[data-take]'); if (b) requestTake(b.dataset.take, false); });
  $('#eldList').addEventListener('click', e => { const b = e.target.closest('[data-take]'); if (b) requestTake(b.dataset.take, true); });
  $('#tkYes').addEventListener('click', () => { const k = pendingTake; pendingTake = null; closeSheet('shTake'); if (k) doTake(k); });

  /* ---------- فرم دارو: حالت‌ها، پیش‌نمایش برنامه ---------- */
  function timeRow(v){ return `<div class="trow"><input type="time" value="${v || ''}" aria-label="ساعت"><button type="button" class="x" data-trm aria-label="حذف ساعت">×</button></div>`; }
  const manualTimes = () => [...$('#medTimes').querySelectorAll('input')].map(i => normTime(i.value)).filter(Boolean);
  function readPlan(){
    const plan = { mode: form.mode, days: form.dm === 'dow' ? [...form.dow] : null, step: form.dm === 'step' ? parseInt($('#medStep').value) : 1, course: parseInt($('#medCourse').value) || null };
    if (form.mode === 'every') { const h = Number($('#medHours').value); if (!(h >= 2 && h < 24)) return { error: 'فاصله باید بین ۲ تا ۲۳ ساعت باشد. برای روزی یک بار «چند بار در روز» را بزنید.' }; plan.hours = h; }
    if (form.mode === 'perday') { const c = parseInt($('#medCount').value); if (!(c >= 1 && c <= MAX_TIMES)) return { error: 'تعداد بار در روز باید بین ۱ تا ' + fa(MAX_TIMES) + ' باشد.' }; plan.count = c; }
    if (form.dm === 'dow' && !form.dow.size) return { error: 'حداقل یک روز هفته را انتخاب کنید.' };
    if (form.dm === 'step' && !(plan.step >= 2 && plan.step <= 60)) return { error: 'فاصلهٔ روزها باید بین ۲ تا ۶۰ باشد.' };
    const pl = normalizePlan(plan), planned = planTimes(pl, S.sleep, manualTimes());
    if (!planned) return { error: form.mode === 'manual' ? 'حداقل یک ساعت وارد کنید.' : 'برنامه‌ریزی ممکن نشد.' };
    return { plan: pl, planned };
  }
  function renderPreview(){
    const r = readPlan(), box = $('#medPreview');
    if (r.error) { box.innerHTML = `<span class="warn">${esc(r.error)}</span>`; return; }
    const { plan, planned } = r;
    let html = `<div class="chips-t">${planned.times.map(t => `<span class="${planned.night.includes(t) ? 'night' : ''}">${fa(t)}</span>`).join('')}</div>`;
    if (planned.night.length) html += `<div class="warn">⚠ نوبت ${planned.night.map(fa).join(' و ')} به‌ناچار در ساعت خواب است؛ در غیر این‌صورت فاصلهٔ نوبت‌ها از حد مجاز کمتر می‌شد.</div>`;
    else if (plan.mode === 'every') html += `<div class="muted">همه در ساعت بیداری · کمترین فاصله ${fh(planned.minGap)} ساعت</div>`;
    box.innerHTML = html;
  }
  function syncForm(){
    document.querySelectorAll('#medMode [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === form.mode));
    document.querySelectorAll('#medDaysMode [data-dm]').forEach(b => b.classList.toggle('on', b.dataset.dm === form.dm));
    $('#medModeEvery').classList.toggle('hidden', form.mode !== 'every'); $('#medModePerday').classList.toggle('hidden', form.mode !== 'perday'); $('#medModeManual').classList.toggle('hidden', form.mode !== 'manual');
    $('#medDow').classList.toggle('hidden', form.dm !== 'dow'); $('#medStepRow').classList.toggle('hidden', form.dm !== 'step');
    document.querySelectorAll('#medDow [data-dow]').forEach(b => b.classList.toggle('on', form.dow.has(Number(b.dataset.dow))));
    renderPreview();
  }
  $('#medDow').innerHTML = DOW_ORDER.map(d => `<button type="button" data-dow="${d}" aria-label="${DOW_NAMES[d]}">${DOW_SHORT[d]}</button>`).join('');
  $('#medMode').addEventListener('click', e => {
    const b = e.target.closest('[data-mode]'); if (!b || b.dataset.mode === form.mode) return;
    if (b.dataset.mode === 'manual') { const r = readPlan(); if (r.planned) $('#medTimes').innerHTML = r.planned.times.map(timeRow).join(''); }
    form.mode = b.dataset.mode; syncForm();
  });
  $('#medDaysMode').addEventListener('click', e => { const b = e.target.closest('[data-dm]'); if (b) { form.dm = b.dataset.dm; syncForm(); } });
  $('#medDow').addEventListener('click', e => { const b = e.target.closest('[data-dow]'); if (!b) return; const d = Number(b.dataset.dow); form.dow.has(d) ? form.dow.delete(d) : form.dow.add(d); syncForm(); });
  ['#medHours', '#medCount', '#medStep', '#medCourse'].forEach(s => $(s).addEventListener('input', renderPreview));
  $('#medAddTime').addEventListener('click', () => { if ($('#medTimes').children.length >= MAX_TIMES) return toast('حداکثر ' + fa(MAX_TIMES) + ' ساعت در روز.'); $('#medTimes').insertAdjacentHTML('beforeend', timeRow('')); renderPreview(); });
  $('#medTimes').addEventListener('click', e => { if (e.target.closest('[data-trm]')) { const r = e.target.closest('.trow'); if ($('#medTimes').children.length > 1) { r.remove(); renderPreview(); } } });
  $('#medTimes').addEventListener('input', renderPreview);

  function openMed(id){
    editing = id ? S.meds.find(m => m.id === id) : null;
    if (!editing && S.meds.length >= MAX_MEDS) return toast('به سقف تعداد دارو رسیده‌اید.');
    const pl = editing ? editing.plan : normalizePlan({ mode: 'every', hours: 8 });
    form.mode = editing ? pl.mode : 'every'; form.dm = pl.days ? 'dow' : pl.step > 1 ? 'step' : 'all'; form.dow = new Set(pl.days || []);
    $('#medTitle').textContent = editing ? 'ویرایش دارو' : 'داروی جدید';
    $('#medName').value = editing ? editing.name : ''; $('#medDose').value = editing ? editing.dose : '';
    $('#medHours').value = pl.hours || 8; $('#medCount').value = pl.count || (editing ? editing.times.length : 2); $('#medStep').value = pl.step > 1 ? pl.step : 2; $('#medCourse').value = pl.course || '';
    $('#medTimes').innerHTML = (editing ? editing.times : ['08:00']).map(timeRow).join('');
    $('#medHint').textContent = 'دکمه میکروفون را نگه دارید و صحبت کنید'; $('#medDel').classList.toggle('hidden', !editing);
    syncForm(); openSheet('shMed');
  }
  document.addEventListener('open-med', () => openMed(null));
  $('#mList').addEventListener('click', e => { const b = e.target.closest('[data-medit]'); if (b) openMed(Number(b.dataset.medit)); });

  /* ---------- ذخیره با بررسی نهایی (double check) ---------- */
  $('#medSave').addEventListener('click', () => {
    const name = $('#medName').value.trim(); if (!name) return toast('نام دارو را بنویسید.');
    const r = readPlan(); if (r.error) return toast(r.error);
    pendingMed = { name, dose: $('#medDose').value.trim(), plan: r.plan, planned: r.planned };
    const { planned, plan } = pendingMed, t = planned.times, gaps = planned.gaps;
    $('#mcBody').innerHTML = `<p><b>${esc(medLabel(name, pendingMed.dose))}</b></p>
      <ul class="chk">${t.map((x, i) => `<li class="${planned.night.includes(x) ? 'night' : ''}"><b>${fa(x)}</b>${t.length > 1 ? ` <small>تا نوبت بعد ${fh(gaps[i])} ساعت</small>` : ''}${planned.night.includes(x) ? ' ⚠ ساعت خواب' : ''}</li>`).join('')}</ul>
      <p class="muted">${esc(describePlan({ times: t, plan, end: plan.course ? isoAddDays(editing ? editing.created : today(), plan.course - 1) : null }) || 'هر روز')}</p>
      ${planned.night.length ? '<p class="warn">⚠ نوبت شبانه فقط برای حفظ فاصلهٔ لازم است. اگر پزشک اجازه می‌دهد، «ساعت دلخواه» بزنید.</p>' : ''}
      <p><b>برنامه درست است؟</b></p>`;
    openSheet('shMedCheck');
  });
  $('#mcOk').addEventListener('click', async () => {
    const p = pendingMed; if (!p) return;
    const created = editing ? editing.created : today();
    const sig = x => JSON.stringify([x.times, x.plan && [x.plan.mode, x.plan.hours, x.plan.count, x.plan.days, x.plan.step]]);
    const changed = !editing || sig(editing) !== sig({ times: p.planned.times, plan: p.plan });
    const raw = { id: editing ? editing.id : Date.now(), n: editing ? editing.n : freeN(S.meds), name: p.name, dose: p.dose, times: p.planned.times, created, plan: p.plan, end: p.plan.course ? isoAddDays(created, p.plan.course - 1) : null,
      since: changed ? Date.now() : editing.since };      // نوبت‌های قبل از لحظهٔ ثبت/تغییر برنامه سررسید حساب نمی‌شوند
    const med = normalizeMed(raw, raw.n); if (!med) return toast('ذخیره نشد؛ اطلاعات نامعتبر است.');
    if (editing) { await cancelIds(medAllIds(editing.n)); S.meds = S.meds.map(m => m.id === editing.id ? med : m); } else S.meds.push(med);
    pendingMed = null; save(); closeSheet('shMedCheck'); closeSheet('shMed'); render(); toast('ذخیره شد'); schedule();
  });
  $('#medDel').addEventListener('click', async () => {
    if (!editing || !confirm('«' + editing.name + '» حذف شود؟ سابقهٔ خوردن‌های قبلی در استریک می‌ماند.')) return;
    await cancelIds(medAllIds(editing.n)); S.meds = S.meds.filter(m => m.id !== editing.id); save(); closeSheet('shMed'); render(); toast('حذف شد');
  });

  /* ---------- ساعت خواب و بیداری ← برنامه‌ریزی مجدد ---------- */
  function syncSleep(){ $('#sleepWake').value = S.sleep.wake; $('#sleepSleep').value = S.sleep.sleep; }
  async function onSleepChange(){
    S.sleep = normSleep({ wake: $('#sleepWake').value, sleep: $('#sleepSleep').value }); syncSleep();
    let changed = 0;
    for (const m of S.meds) {
      if (m.plan.mode === 'manual') continue;
      const r = planTimes(m.plan, S.sleep, m.times); if (!r || r.times.join() === m.times.join()) continue;
      await cancelIds(medAllIds(m.n)); m.times = r.times; m.since = Date.now(); changed++;
    }
    save(); render(); schedule();
    toast(changed ? 'ساعت ' + fa(changed) + ' دارو با خواب و بیداری جدید تنظیم شد' : 'ذخیره شد');
  }
  $('#sleepWake').addEventListener('change', onSleepChange); $('#sleepSleep').addEventListener('change', onSleepChange);
  syncSleep();

  /* ---------- ورودی صوتی دارو (نگه دارید و بگویید) ---------- */
  function fillFromPhrase(text){
    const r = parseMedPhrase(text);
    $('#medName').value = r.name; if (r.dose) $('#medDose').value = r.dose;
    if (r.plan) {
      const pl = r.plan; form.mode = pl.mode;
      if (pl.mode === 'every') $('#medHours').value = pl.hours;
      if (pl.mode === 'perday') $('#medCount').value = pl.count;
      if (pl.mode === 'manual') $('#medTimes').innerHTML = pl.times.map(timeRow).join('');
      form.dow = new Set(pl.days || []); form.dm = form.dow.size ? 'dow' : pl.step > 1 ? 'step' : 'all'; if (pl.step > 1) $('#medStep').value = pl.step;
      $('#medCourse').value = pl.course || '';
      $('#medHint').textContent = 'برنامه تشخیص داده شد؛ ساعت‌ها را بررسی کنید.';
    } else $('#medHint').textContent = 'برنامه را متوجه نشدم؛ از گزینه‌های پایین انتخاب کنید.';
    syncForm();
  }
  (function voice(){
    const btn = $('#medMic'); let want = false, acc = '', cur = '', rec = null, pressing = false;
    const show = () => { $('#medHint').textContent = '«' + (acc + ' ' + cur).trim() + '»'; };
    const finish = () => { want = false; btn.classList.remove('on'); const t = (acc + ' ' + cur).trim(); acc = cur = ''; if (t) fillFromPhrase(t); };
    async function start(){
      if (want) return; want = true; acc = cur = '';
      if (NATIVE) {
        const S_ = P.SpeechRecognition;
        try {
          const perm = await S_.requestPermissions();
          if (perm.speechRecognition !== 'granted') { want = false; $('#medHint').textContent = 'دسترسی میکروفون داده نشده.'; return; }
          await S_.removeAllListeners();
          S_.addListener('partialResults', d => { cur = (d.matches || [])[0] || cur; show(); });
          S_.addListener('listeningState', d => { if (d.status === 'stopped' && want) finish(); });
          btn.classList.add('on'); $('#medHint').textContent = 'در حال گوش دادن…';
          await S_.start({ language: 'fa-IR', partialResults: true, popup: false, maxResults: 1 });
        } catch (e) { want = false; btn.classList.remove('on'); $('#medHint').textContent = 'ضبط انجام نشد.'; }
      } else if (SR) {
        rec = new SR(); rec.lang = 'fa-IR'; rec.interimResults = true; rec.continuous = true;
        rec.onstart = () => { btn.classList.add('on'); $('#medHint').textContent = 'در حال گوش دادن…'; };
        rec.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript + ' '; cur = t.trim(); show(); };
        rec.onerror = () => { want = false; btn.classList.remove('on'); };
        rec.onend = () => { if (want) finish(); };
        rec.start();
      } else { want = false; $('#medHint').textContent = 'مرورگر شما تبدیل صدا به متن را پشتیبانی نمی‌کند.'; }
    }
    function stop(){
      if (!want) return;
      try { NATIVE ? P.SpeechRecognition.stop() : rec && rec.stop(); } catch (e) {}
      finish();
    }
    btn.addEventListener('pointerdown', e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch (x) {} if (!pressing) { pressing = true; start(); } });
    const up = () => { if (pressing) { pressing = false; stop(); } };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('contextmenu', e => e.preventDefault());
  })();

  /* ---------- اشتراک‌گذاری ---------- */
  const who = () => getName();
  let logDays = 14, textKind = '';
  const logText = () => buildLogText({ who: getName(), meds: S.meds, log: S.log, todayISO: today(), nowTs: Date.now(), days: logDays });
  function syncRange(){ document.querySelectorAll('#txRange [data-days]').forEach(b => b.classList.toggle('on', Number(b.dataset.days) === logDays)); }
  $('#txRange').addEventListener('click', e => { const b = e.target.closest('[data-days]'); if (!b) return; logDays = Number(b.dataset.days); syncRange(); $('#txArea').value = logText(); });
  function programMessage(){
    const prog = buildProgram(who(), S.meds, progTo);
    return programText(prog) + '\n\nبرای ثبت در یادیار: تب «دارو» ← «ثبت برنامهٔ دارویی دریافتی» ← کل این پیام را بچسبانید:\n' + encodeCode('P', prog);
  }
  $('#txTo').addEventListener('input', () => { progTo = $('#txTo').value.trim().slice(0, 30); $('#txArea').value = programMessage(); });
  function openText(title, text, report, program){
    textKind = report ? 'report' : 'program'; $('#txRange').classList.toggle('hidden', !report); if (report) syncRange();
    $('#txToRow').classList.toggle('hidden', !program); if (program) $('#txTo').value = progTo;
    $('#txTitle').textContent = title; $('#txArea').value = text; $('#txShare').classList.toggle('hidden', !navigator.share); openSheet('shText');
    setTimeout(() => { try { $('#txArea').focus(); $('#txArea').select(); } catch (e) {} }, 250);
  }
  $('#mSendReport').addEventListener('click', () => {
    if (!S.meds.length) return toast('اول دارو اضافه کنید.');
    who(); openText('گزارش مصرف دارو', logText(), true);
  });
  $('#mSendProg').addEventListener('click', () => {
    if (!S.meds.length) return toast('اول دارو اضافه کنید.');
    openText('برنامهٔ دارو برای دیگری', programMessage(), false, true);
  });
  $('#txCopy').addEventListener('click', async () => {
    const ta = $('#txArea');
    try { await navigator.clipboard.writeText(ta.value); toast('کپی شد؛ در پیام‌رسان بچسبانید.'); }
    catch (e) { ta.focus(); ta.select(); try { document.execCommand('copy'); toast('کپی شد؛ در پیام‌رسان بچسبانید.'); } catch (e2) { toast('متن را انتخاب و کپی کنید.'); } }
  });
  $('#txShare').addEventListener('click', async () => { try { await navigator.share({ text: $('#txArea').value }); } catch (e) {} });

  /* ---------- دریافت کد ---------- */
  function showReport(rep){
    rvCurrent = null;
    const days = reportDays(rep), t = rep.a;
    const dots = []; for (let i = 6; i >= 0; i--) { const iso = isoAddDays(t, -i), x = days.find(y => y.iso === iso); dots.push({ iso, state: x ? dayState(x.due, x.taken, i === 0) : 'none' }); }
    $('#rvOut').innerHTML = `<div class="rep"><h3>${esc(rep.w)}</h3><div class="muted">آخرین گزارش: ${esc(dateLabelISO(t))}</div>
      <div class="streak"><div class="s-top"><span class="flame">🔥</span><div><span class="num">${fa(rep.c)}</span> روز پیاپی<br><small>بهترین: ${fa(rep.b)} روز</small></div></div>
      <div class="dots">${dots.map(d => `<span class="dot ${d.state}">${{ ok: '✓', miss: '✗', today: '•', none: '' }[d.state]}</span>`).join('')}</div></div>
      ${days.map(d => `<div class="rday"><b>${esc(dateLabelISO(d.iso))}</b> <small>${fa(d.taken)} از ${fa(d.due)}</small><ul>${d.doses.map(x => `<li class="${x.took ? 'yes' : 'no'}">${x.took ? '✓' : '✗'} ${esc(x.name)} — ${fa(x.time)}${x.took ? ' (خورده شد ' + fa(x.took) + ')' : ''}</li>`).join('')}</ul></div>`).join('')}</div>`;
  }
  function showProgram(p){
    rvCurrent = p;
    $('#rvOut').innerHTML = `<div class="rep"><h3>برنامهٔ دارو${p.r ? ' برای ' + esc(p.r) : ''} از طرف ${esc(p.w)}</h3><ul>${p.m.map(x => `<li>💊 ${esc(x.name)}${x.dose ? ' (' + esc(x.dose) + ')' : ''} — ساعت ${x.times.map(fa).join('، ')}</li>`).join('')}</ul>
      <button type="button" class="btn" id="rvImport">افزودن به داروهای من</button></div>`;
  }
  $('#mRecv').addEventListener('click', () => { $('#rvIn').value = ''; $('#rvOut').innerHTML = ''; rvCurrent = null; openSheet('shRecv'); });
  $('#rvGo').addEventListener('click', () => {
    const r = decodeCode($('#rvIn').value);
    if (!r) return toast('برنامهٔ معتبری در پیام پیدا نشد. کل پیام را بچسبانید.');
    if (r.kind === 'R') { reports = [r.data, ...reports.filter(x => x.w !== r.data.w)].slice(0, 10); put(RK, reports); showReport(r.data); render(); }
    else showProgram(r.data);
  });
  $('#rvOut').addEventListener('click', e => {
    if (!e.target.closest('#rvImport') || !rvCurrent) return;
    const res = importMeds(S.meds, rvCurrent, today());
    if (rvCurrent.r && !getName()) setName(rvCurrent.r);        // سالمند بدون تایپ، با نام خودش خطاب می‌شود
    S.meds = res.meds; save(); render(); closeSheet('shRecv');
    toast(res.added ? fa(res.added) + ' دارو اضافه شد' : 'این داروها از قبل ثبت شده‌اند.'); schedule();
  });
  $('#mReports').addEventListener('click', e => {
    const b = e.target.closest('[data-repopen]'); if (!b) return;
    $('#rvIn').value = ''; showReport(reports[Number(b.dataset.repopen)]); openSheet('shRecv');
  });

  /* ---------- راه‌اندازی ---------- */
  render(); schedule();
  setInterval(render, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); schedule(); } });
}
