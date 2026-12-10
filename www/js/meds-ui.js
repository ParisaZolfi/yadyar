// رابط و زمان‌بندی تب «دارو»
import { faNum as fa, toISO } from './gifts.js';
import { MAX_TIMES, MAX_MEDS, NAG_MS, MED_NAGS, dayNumber, isoAddDays, dateLabelISO, normTime, normalizeStore, normalizeMed, dueOn, takenAt, streakOf, weekDots,
  compliance, buildReport, reportText, reportDays, buildProgram, programText, importMeds, encodeCode, decodeCode, medMainId, medNagId, medAllIds, freeN, dayState } from './meds.js';

export function initMeds(D){
  const { $, toast, esc, openSheet, closeSheet, LN, NATIVE, soundChannel } = D;
  const MK = 'yadyar.meds.v1', RK = 'yadyar.reports.v1';
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('ذخیره نشد؛ حافظهٔ برنامه پر است.'); } };
  const today = () => { const d = new Date(); return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  let S = normalizeStore(load(MK), today());
  let reports = (() => { const r = load(RK); return Array.isArray(r) ? r.slice(0, 10) : []; })();
  let editing = null, rvCurrent = null;
  const save = () => put(MK, S);
  const atTime = (iso, hm) => new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5)).getTime();
  const medLabel = (name, dose) => name + (dose ? ' — ' + dose : '');

  /* ---------- اعلان‌ها ---------- */
  async function cancelIds(ids){ if (NATIVE && LN && ids.length) try { await LN.cancel({ notifications: ids.map(id => ({ id })) }); } catch (e) {} }
  async function schedule(){
    if (!NATIVE || !LN) return;
    try {
      let p = await LN.checkPermissions(); if (p.display !== 'granted' && S.meds.length) p = await LN.requestPermissions();
      if (p.display !== 'granted' || !S.meds.length) return;
      const ch = (await soundChannel()) || {}, now = Date.now(), t0 = today(), list = [];
      for (const med of S.meds) med.times.forEach((tm, slot) => {
        const body = medLabel(med.name, med.dose);
        list.push({ id: medMainId(med.n, slot), title: 'وقت دارو', body, schedule: { on: { hour: +tm.slice(0, 2), minute: +tm.slice(3, 5) }, allowWhileIdle: true }, ...ch });
        for (let dd = 0; dd <= 2; dd++) {
          const iso = isoAddDays(t0, dd);
          if (iso < med.created || takenAt(S.log, iso, med.id + '|' + tm)) continue;
          const base = atTime(iso, tm);
          for (let k = 1; k <= MED_NAGS; k++) if (base + k * NAG_MS > now)
            list.push({ id: medNagId(med.n, slot, dayNumber(iso), k), title: 'دارویت را خوردی؟', body, schedule: { at: new Date(base + k * NAG_MS), allowWhileIdle: true }, ...ch });
        }
      });
      await LN.schedule({ notifications: list });
    } catch (e) { /* اعلان‌ها اختلالی در رابط ایجاد نکنند */ }
  }

  /* ---------- نمایش ---------- */
  const streakHTML = () => {
    const t = today(), s = streakOf(S.meds, S.log, t), c = compliance(S.meds, S.log, t, 7), dots = weekDots(S.meds, S.log, t);
    const sym = { ok: '✓', miss: '✗', today: '•', none: '' };
    return `<div class="s-top"><span class="flame">🔥</span><div><span class="num">${fa(s.current)}</span> روز پیاپی<br><small>بهترین: ${fa(s.best)} روز${c == null ? '' : ' · پایبندی ۷ روز اخیر: ' + fa(c) + '٪'}</small></div></div>
      <div class="dots" aria-label="هفتهٔ اخیر">${dots.map(d => `<span class="dot ${d.state}" title="${esc(dateLabelISO(d.iso))}">${sym[d.state]}</span>`).join('')}</div>`;
  };
  function render(){
    try {
      const t = today(), now = Date.now(), due = dueOn(S.meds, t);
      $('#mStreak').innerHTML = S.meds.length ? streakHTML() : '<div class="s-top"><span class="flame">💊</span><div>داروهایت را اضافه کن تا استریک پایبندی شروع شود.</div></div>';
      $('#mToday').innerHTML = due.length ? due.map(d => {
        const ts = takenAt(S.log, t, d.key), late = !ts && atTime(t, d.time) < now;
        const hhmm = ts ? new Date(ts).toTimeString().slice(0, 5) : '';
        return `<li class="item dose ${ts ? 'done' : ''} ${late ? 'late' : ''}"><div class="dtime">${fa(d.time)}</div><div class="t"><b>${esc(d.name)}</b><small>${esc(d.dose)}${late ? ' · وقتش گذشته' : ''}${ts ? ' · خورده شد ' + fa(hhmm) : ''}</small></div><button type="button" class="take ${ts ? 'on' : ''}" data-take="${esc(d.key)}">${ts ? '✓ خورده شد' : 'خوردم'}</button></li>`;
      }).join('') : `<li class="empty">${S.meds.length ? 'امروز نوبتی نیست.' : 'هنوز دارویی تعریف نشده. دکمهٔ + را بزنید.'}</li>`;
      $('#mList').innerHTML = S.meds.map(m => `<li class="item" data-med="${m.id}"><div class="t"><b>${esc(m.name)}</b><small>${esc(m.dose)}${m.dose ? ' · ' : ''}ساعت ${m.times.map(fa).join('، ')}</small></div><button type="button" class="x" data-medit="${m.id}" aria-label="ویرایش ${esc(m.name)}">ویرایش</button></li>`).join('');
      $('#mWho').value = $('#mWho').matches(':focus') ? $('#mWho').value : S.who;
      $('#mRepHead').classList.toggle('hidden', !reports.length);
      $('#mReports').innerHTML = reports.map((r, i) => `<li class="item" data-rep="${i}"><div class="t"><b>${esc(r.w)}</b><small>تا ${esc(dateLabelISO(r.a))} · 🔥 ${fa(r.c)} روز پیاپی</small></div><button type="button" class="x" data-repopen="${i}">نمایش</button></li>`).join('');
    } catch (e) { /* رندر دارو نباید بقیهٔ اپ را خراب کند */ }
  }

  /* ---------- ثبت خوردن دارو ---------- */
  $('#mToday').addEventListener('click', async e => {
    const b = e.target.closest('[data-take]'); if (!b) return;
    const key = b.dataset.take, t = today(), [mid, tm] = key.split('|'), med = S.meds.find(m => String(m.id) === mid);
    if (!med) return;
    if (takenAt(S.log, t, key)) {
      if (!confirm('ثبت «خورده شد» لغو شود؟')) return;
      delete S.log[t][key]; save(); render(); schedule();
    } else {
      (S.log[t] = S.log[t] || {})[key] = Date.now(); save(); render();
      const slot = med.times.indexOf(tm), dn = dayNumber(t), ids = [];
      for (let k = 1; k <= MED_NAGS; k++) ids.push(medNagId(med.n, slot, dn, k));
      cancelIds(ids);
      const s = streakOf(S.meds, S.log, t), done = dueOn(S.meds, t).every(d => takenAt(S.log, t, d.key));
      toast(done ? (s.current > 1 ? '🔥 آفرین! ' + fa(s.current) + ' روز پیاپی' : 'آفرین! امروز همهٔ داروها را خوردی') : 'ثبت شد');
    }
  });

  /* ---------- افزودن / ویرایش دارو ---------- */
  function timeRow(v){ return `<div class="trow"><input type="time" value="${v || ''}" aria-label="ساعت"><button type="button" class="x" data-trm aria-label="حذف ساعت">×</button></div>`; }
  function openMed(id){
    editing = id ? S.meds.find(m => m.id === id) : null;
    if (!editing && S.meds.length >= MAX_MEDS) return toast('به سقف تعداد دارو رسیده‌اید.');
    $('#medTitle').textContent = editing ? 'ویرایش دارو' : 'داروی جدید';
    $('#medName').value = editing ? editing.name : ''; $('#medDose').value = editing ? editing.dose : '';
    $('#medTimes').innerHTML = (editing ? editing.times : ['08:00']).map(timeRow).join('');
    $('#medDel').classList.toggle('hidden', !editing);
    openSheet('shMed');
  }
  document.addEventListener('open-med', () => openMed(null));
  $('#mList').addEventListener('click', e => { const b = e.target.closest('[data-medit]'); if (b) openMed(Number(b.dataset.medit)); });
  $('#medAddTime').addEventListener('click', () => { if ($('#medTimes').children.length >= MAX_TIMES) return toast('حداکثر ' + fa(MAX_TIMES) + ' ساعت در روز.'); $('#medTimes').insertAdjacentHTML('beforeend', timeRow('')); });
  $('#medTimes').addEventListener('click', e => { if (e.target.closest('[data-trm]')) { const r = e.target.closest('.trow'); if ($('#medTimes').children.length > 1) r.remove(); } });
  $('#medSave').addEventListener('click', async () => {
    const times = [...$('#medTimes').querySelectorAll('input')].map(i => normTime(i.value)).filter(Boolean);
    const raw = { id: editing ? editing.id : Date.now(), n: editing ? editing.n : freeN(S.meds), name: $('#medName').value, dose: $('#medDose').value, times, created: editing ? editing.created : today() };
    const med = normalizeMed(raw, raw.n);
    if (!med) return toast(!$('#medName').value.trim() ? 'نام دارو را بنویسید.' : 'حداقل یک ساعت معتبر وارد کنید.');
    if (editing) { await cancelIds(medAllIds(editing.n)); S.meds = S.meds.map(m => m.id === editing.id ? med : m); } else S.meds.push(med);
    save(); closeSheet('shMed'); render(); toast('ذخیره شد'); schedule();
  });
  $('#medDel').addEventListener('click', async () => {
    if (!editing || !confirm('«' + editing.name + '» حذف شود؟ سابقهٔ خوردن‌های قبلی در استریک می‌ماند.')) return;
    await cancelIds(medAllIds(editing.n)); S.meds = S.meds.filter(m => m.id !== editing.id); save(); closeSheet('shMed'); render(); toast('حذف شد');
  });

  /* ---------- اشتراک‌گذاری ---------- */
  const who = () => { S.who = $('#mWho').value.trim().slice(0, 30); save(); return S.who; };
  function openText(title, text){
    $('#txTitle').textContent = title; $('#txArea').value = text; $('#txShare').classList.toggle('hidden', !navigator.share); openSheet('shText');
    setTimeout(() => { try { $('#txArea').focus(); $('#txArea').select(); } catch (e) {} }, 250);
  }
  $('#mSendReport').addEventListener('click', () => {
    if (!S.meds.length) return toast('اول دارو اضافه کنید.');
    const rep = buildReport(who(), S.meds, S.log, today());
    openText('گزارش برای پشتیبان', reportText(rep) + '\n\nکد گزارش برای اپ یادیار (کل متن را بفرستید):\n' + encodeCode('R', rep));
  });
  $('#mSendProg').addEventListener('click', () => {
    if (!S.meds.length) return toast('اول دارو اضافه کنید.');
    const prog = buildProgram(who(), S.meds);
    openText('برنامهٔ دارو برای دیگری', programText(prog) + '\n\nبرای ثبت در یادیار: تب «دارو» ← «دریافت کد» و این کد را بچسبانید:\n' + encodeCode('P', prog));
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
    const dots = []; for (let i = 6; i >= 0; i--) { const iso = isoAddDays(t, i * -1), x = days.find(y => y.iso === iso); dots.push({ iso, state: x ? dayState(x.due, x.taken, i === 0) : 'none' }); }
    $('#rvOut').innerHTML = `<div class="rep"><h3>${esc(rep.w)}</h3><div class="muted">آخرین گزارش: ${esc(dateLabelISO(t))}</div>
      <div class="streak"><div class="s-top"><span class="flame">🔥</span><div><span class="num">${fa(rep.c)}</span> روز پیاپی<br><small>بهترین: ${fa(rep.b)} روز</small></div></div>
      <div class="dots">${dots.map(d => `<span class="dot ${d.state}">${{ ok: '✓', miss: '✗', today: '•', none: '' }[d.state]}</span>`).join('')}</div></div>
      ${days.map(d => `<div class="rday"><b>${esc(dateLabelISO(d.iso))}</b> <small>${fa(d.taken)} از ${fa(d.due)}</small><ul>${d.doses.map(x => `<li class="${x.took ? 'yes' : 'no'}">${x.took ? '✓' : '✗'} ${esc(x.name)} — ${fa(x.time)}${x.took ? ' (خورده شد ' + fa(x.took) + ')' : ''}</li>`).join('')}</ul></div>`).join('')}</div>`;
  }
  function showProgram(p){
    rvCurrent = p;
    $('#rvOut').innerHTML = `<div class="rep"><h3>برنامهٔ دارو از طرف ${esc(p.w)}</h3><ul>${p.m.map(x => `<li>💊 ${esc(x.name)}${x.dose ? ' (' + esc(x.dose) + ')' : ''} — ساعت ${x.times.map(fa).join('، ')}</li>`).join('')}</ul>
      <button type="button" class="btn" id="rvImport">افزودن به داروهای من</button></div>`;
  }
  $('#mRecv').addEventListener('click', () => { $('#rvIn').value = ''; $('#rvOut').innerHTML = ''; rvCurrent = null; openSheet('shRecv'); });
  $('#rvGo').addEventListener('click', () => {
    const r = decodeCode($('#rvIn').value);
    if (!r) return toast('کد معتبری پیدا نشد. کل پیام را بچسبانید.');
    if (r.kind === 'R') {
      reports = [r.data, ...reports.filter(x => x.w !== r.data.w)].slice(0, 10); put(RK, reports); showReport(r.data); render();
    } else showProgram(r.data);
  });
  $('#rvOut').addEventListener('click', async e => {
    if (!e.target.closest('#rvImport') || !rvCurrent) return;
    const res = importMeds(S.meds, rvCurrent, today());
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
