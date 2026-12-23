/* 운동멱살 cal.js: 캘린더 탭. 달력(월요일 시작)에 운동한 날 점, 주마다 점수 알약(누르면 점수 계산 시트),
 * 날을 누르면 그날 기록과 고치기, 더하기, 지우기.
 * 0.14.0(2026-12-23): 그날 기록을 종목마다 세트 표로 보이고, 줄을 누르면 그 종목만 고치는 시트를 연다(exSheetHtml).
 * 0.5.0(2026-12-22): 지우기는 식단멱살처럼 바로 지우고 토스트 「되돌리기」를 둔다. 메모는 계산 줄(총 N세트, 볼륨 환산)을 빼고 보인다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core;
  const S = ui.S, esc = ui.esc;

  const pad = (n) => String(n).padStart(2, '0');
  function shiftMonth(ym, d) {
    let [y, m] = ym.split('-').map(Number);
    m += d; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; }
    return y + '-' + pad(m);
  }
  function monthStats(ym) {
    let days = 0, lift = 0, sets = 0, vol = 0;
    for (const w of S.workouts) {
      if (w.date.slice(0, 7) !== ym || !core.isActiveDay(w)) continue;
      days++;
      if (ui.isLiftDay(w)) lift++;
      vol += core.dayVol(w, S.weights);
      for (const e of w.exercises || []) if (!core.isCardioExercise(e.name, e.sets)) sets += (e.sets || []).filter((s) => s.reps > 0).length;
    }
    return { days, lift, sets, vol };
  }
  // ---------- 하루 기록: 종목마다 세트 표 (0.14.0) ----------
  const cell = () => WM.mods.rec.cell;
  const unit = (n, u) => n + '<small>' + u + '</small>';
  const HEADS = { w: ['무게', '횟수', '볼륨'], b: ['무게', '횟수', '볼륨'], t: ['시간'], c: ['시간', '거리', '속도'] };
  // 세트 묶음의 합계 글: 「7세트, 31회, 볼륨 2,225kg」
  function sumOf(name, m, sets, bw) {
    if (m === 'c' || m === 't') {
      const sec = sets.reduce((a, s) => a + (+s.sec || 0), 0), km = sets.reduce((a, s) => a + (+s.km || 0), 0);
      return [sets.length > 1 ? sets.length + '세트' : '', sec ? (m === 't' && sec < 120 ? sec + '초' : core.round1(sec / 60) + '분') : '', km ? core.round2(km) + 'km' : ''].filter(Boolean).join(', ');
    }
    const vol = Math.round(core.exLoadVol(name, sets, bw));
    return [sets.length + '세트', sets.reduce((a, s) => a + (+s.reps || 0), 0) + '회', vol ? '볼륨 ' + core.fmtInt(vol) + 'kg' : ''].filter(Boolean).join(', ');
  }
  function setCells(name, m, s, u, bw) {
    if (m === 'c') return [s.sec ? unit(core.round1(s.sec / 60), '분') : '-', s.km ? unit(s.km, 'km') : '-', s.sec > 0 && s.km > 0 ? unit(core.round1(s.km / (s.sec / 3600)), 'km/h') : '-'];
    if (m === 't') return [s.sec < 120 ? unit(s.sec || 0, '초') : unit(core.round1(s.sec / 60), '분')];
    if (!(s.reps > 0)) return [esc(ui.setsLine([s], name)), '-', '-'];
    const v = Math.round(core.exLoadVol(name, [s], bw));
    return [s.kg > 0 ? unit(ui.wNum(s.kg, u), u) : '맨몸', unit(s.reps, '회'), s.type === 'w' ? '워밍업' : v ? unit(core.fmtInt(v), 'kg') : '-'];
  }
  function exBlockHtml(d, e, i, bw) {
    const m = cell().kindOf(e), u = m === 'w' ? ui.unitFor(e.name) : 'kg', sets = e.sets || [];
    const best = m === 'w' || m === 'b' ? core.bestSet(sets) : -1, at = ' data-act="exedit" data-date="' + d + '" data-i="' + i + '"';
    const part = m === 'c' ? '유산소' : core.partOf(e.name, ui.partDict());
    let h = '<div class="dx"><button class="dx-h"' + at + '><span class="grow"><b class="nm">' + esc(e.name) + '</b><span class="xs muted num">' + esc([part, m === 'c' && sets.length < 2 ? '' : sumOf(e.name, m, sets, bw)].filter(Boolean).join(', ')) + '</span></span><span class="dx-go">고치기</span></button>';
    h += '<div class="dxt k-' + m + '"><div class="dxr h"><span>세트</span>' + HEADS[m].map((x) => '<span>' + x + '</span>').join('') + '</div>';
    let n = 0;
    sets.forEach((s, si) => {
      const no = s.type === 'w' ? 'W' : ++n;
      h += '<button class="dxr num' + (si === best ? ' best' : '') + '"' + at + ' data-si="' + si + '" aria-label="' + esc(e.name) + ' ' + (si + 1) + '번째 세트 고치기"><span>' + no + '</span>' + setCells(e.name, m, s, u, bw).map((x, xi) => '<span>' + (xi === 0 && si === best ? '<em>최고</em>' : '') + x + '</span>').join('') + '</button>';
    });
    h += '</div>';
    if (e.note) h += '<div class="xs muted" style="margin-top:4px">메모: ' + esc(e.note) + '</div>';
    return h + '</div>';
  }

  // ---------- 종목 하나 고치기 시트 (0.14.0) ----------
  // S.dx: { date, name, was(고치기 전 세트), e(입력 모양), at(고르고 있는 줄), busy }. 저장은 그 종목의 세트만 바꾸고 나머지는 그대로 둔다
  S.dx = null;
  const dayOf = (d) => S.workouts.find((x) => x.date === d);
  function openEx(date, i, si) {
    const w = dayOf(date), ex = w && (w.exercises || [])[i];
    if (!ex) return;
    if (S.rec.mode === 'edit' && S.rec.date === date && S.rec.exs.length) { S.mode = 'session'; ui.goTab('rec'); ui.toast('이 날을 고치던 중이에요. 먼저 저장하거나 그만둬 주세요'); return; }
    const was = JSON.stringify(ex.sets || []), D = S.dx;
    if (!D || D.date !== date || D.name !== ex.name || D.was !== was) S.dx = { date, name: ex.name, was, e: cell().editable(ex), at: 0, busy: false }; // 고치다 닫은 값은 이어서 보인다
    S.dx.at = Math.min(Math.max(0, si || 0), S.dx.e.sets.length - 1);
    ui.openSheet('exedit');
  }
  const dxNow = () => S.dx.e.sets.map((s) => cell().toSave(S.dx.e, s)).filter(Boolean);
  function dxSumHtml() {
    const D = S.dx, bw = core.bwAt(S.weights, D.date), now = dxNow(), a = sumOf(D.name, D.e.m, now, bw), b = sumOf(D.name, D.e.m, JSON.parse(D.was), bw);
    const same = JSON.stringify(now) === D.was;
    return '<div class="small"><b class="num">' + esc(a || '비었어요') + '</b></div>' + (same ? '' : '<div class="xs muted num">고치기 전 ' + esc(b) + ' <button class="link" data-act="exreset">처음 값으로</button></div>');
  }
  function exSheetHtml() {
    const D = S.dx, C = cell();
    if (!D) return '';
    const e = D.e, w = dayOf(D.date), prev = C.lastOf(D.name, D.date, false), lb = C.isLb(e);
    const heads = { w: [C.uName(e), '회'], b: ['+kg', '회'], t: ['초'], c: ['km', '분'] }[e.m];
    const flds = { w: [['kg', 'decimal', '무게'], ['reps', 'numeric', '횟수']], b: [['kg', 'decimal', '더한 무게'], ['reps', 'numeric', '횟수']], t: [['sec', 'numeric', '시간(초)']], c: [['km', 'decimal', '거리(km)'], ['min', 'decimal', '시간(분)']] }[e.m];
    let h = '<div class="panel pk"><div class="top"><h1>' + esc(D.name) + '</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div>';
    h += '<div class="card exc"><div class="xs muted">' + esc(ui.mdLabel(D.date)) + ' (' + esc(ui.dowOf(D.date)) + ') 기록' + (prev ? ', 지난번 ' + esc(ui.mdLabel(prev.date)) : '') + '</div>';
    h += '<table class="sets2 dxs"><thead><tr><th class="n">세트</th>' + (e.m !== 'c' ? '<th class="pv">지난번</th>' : '') + heads.map((x) => '<th>' + x + '</th>').join('') + '<th class="ck"></th></tr></thead><tbody>';
    let n = 0;
    e.sets.forEach((s, si) => {
      const no = s.type === 'w' ? 'W' : ++n;
      h += '<tr class="' + (si === D.at ? 'act' : '') + '" data-dxr="' + si + '"><td class="n">' + (e.m === 'w' || e.m === 'b' ? '<button class="sn' + (s.type === 'w' ? ' w' : '') + '" data-act="exw" data-si="' + si + '" aria-label="워밍업 표시">' + no + '</button>' : '<span class="sn dn">' + no + '</span>') + '</td>';
      if (e.m !== 'c') h += '<td class="pv num">' + esc(C.prevText(e.m, prev && prev.sets[si], e) || '-') + '</td>';
      for (const [f, mode, label] of flds) h += '<td><input class="inp num" inputmode="' + mode + '" data-dx="' + f + '" data-si="' + si + '" value="' + esc(s[f]) + '"' + (f === 'kg' ? ' placeholder="맨몸"' : '') + ' aria-label="' + (si + 1) + '번째 세트 ' + label + '"></td>';
      h += '<td class="ck"><button class="dxx" data-act="exdelset" data-si="' + si + '" aria-label="' + (si + 1) + '번째 세트 지우기">' + ui.ICON.close + '</button></td></tr>';
    });
    h += '</tbody></table>';
    const st = { w: [['kg', lb ? 5 : 2.5, lb ? 'lb' : 'kg'], ['reps', 1, '회']], b: [['kg', 2.5, 'kg'], ['reps', 1, '회']], t: [['sec', 5, '초']], c: [['km', 0.1, 'km'], ['min', 1, '분']] }[e.m];
    h += '<div class="stepper"><span class="xs muted" id="dxAt">' + (D.at + 1) + '번째</span>' + st.map(([f, v, u]) => ['-', '+'].map((sg) => '<button data-act="exstep" data-f="' + f + '" data-d="' + (sg === '-' ? -v : v) + '">' + sg + v + u + '</button>').join('')).join('') + '</div>';
    h += '<div class="btnrow" style="margin-top:8px"><button class="btn gray sm" data-act="exaddset">세트 더하기</button></div></div>';
    const only = !w || !core.isActiveDay({ ...w, exercises: (w.exercises || []).filter((x) => x.name !== D.name) });
    h += '<div class="pk-foot"><div id="dxSum" style="margin-bottom:8px">' + dxSumHtml() + '</div><button class="btn" data-act="exsave"' + (D.busy ? ' disabled' : '') + '>' + (D.busy ? '저장하는 중' : '이 종목 저장') + '</button>' + (only ? '' : '<div style="text-align:center"><button class="link" data-act="exdrop">이 종목 빼기</button></div>') + '</div>';
    return h + '</div>';
  }
  // 줄을 더하거나 숫자를 올려도 보던 자리에 머문다
  function dxRender() {
    const at = () => root.document.querySelector('#sheet .panel'), y = at() ? at().scrollTop : 0;
    ui.renderSheet(); if (at()) at().scrollTop = y;
  }
  function dxMark(si) {
    if (!S.dx || S.dx.at === si) return;
    S.dx.at = si;
    root.document.querySelectorAll('[data-dxr]').forEach((r) => r.classList.toggle('act', +r.dataset.dxr === si));
    const el = root.document.querySelector('#dxAt'); if (el) el.textContent = si + 1 + '번째';
  }
  async function saveEx(drop) {
    const D = S.dx, C = cell();
    if (!D || D.busy) return;
    const cur = dayOf(D.date), i = cur ? (cur.exercises || []).findIndex((x) => x.name === D.name) : -1;
    if (i < 0 || JSON.stringify(cur.exercises[i].sets || []) !== D.was) { S.dx = null; ui.closeSheet(); ui.render(); ui.toast('그 사이 기록이 바뀌었어요. 다시 열어 주세요'); return; }
    let exercises;
    if (drop) exercises = cur.exercises.filter((x, n) => n !== i);
    else {
      const bad = D.e.sets.findIndex((s) => !C.untouched(D.e, s) && !C.setReady(D.e, s));
      if (bad >= 0) { D.at = bad; dxRender(); ui.toast(bad + 1 + '번째 세트에 ' + (D.e.m === 't' ? '시간(초)을' : D.e.m === 'c' ? '거리나 시간을' : '횟수를') + ' 넣어 주세요'); return; }
      const sets = dxNow();
      if (JSON.stringify(sets) === D.was) { S.dx = null; ui.closeSheet(); ui.toast('바뀐 것이 없어요'); return; }
      exercises = cur.exercises.map((x, n) => (n === i ? { ...x, sets } : x));
    }
    const before = cur.exercises;
    D.busy = true; dxRender();
    let r = null;
    try { r = await ui.saveWorkout({ ...cur, exercises, note: core.noteTrim(cur.note, cur.exercises), source: 'manual' }); }
    finally { D.busy = false; if (!r) dxRender(); }
    if (!r) { ui.toast('다른 기록을 저장하는 중이에요. 잠시 뒤에 다시 눌러 주세요'); return; }
    S.dx = null; S.sheet = r.openDiff ? 'compare' : null; if (!r.openDiff) S.sheetData = null;
    ui.render();
    ui.toast((drop ? '「' + D.name + '」 종목을 뺐어요. ' : '') + r.msg, 6000, r.openDiff ? null : { label: '되돌리기', fn: () => undoEx(D.date, before) });
  }
  async function undoEx(date, exercises) {
    const cur = dayOf(date);
    if (!cur) return;
    const r = await ui.saveWorkout({ ...cur, exercises, source: 'manual' });
    if (!r) { ui.toast('다른 기록을 저장하는 중이에요. 잠시 뒤에 고쳐 주세요'); return; }
    if (r.openDiff) S.sheet = 'compare';
    ui.render(); ui.toast('되돌렸어요. ' + r.msg);
  }
  function input(el) {
    const ds = el.dataset || {};
    if (!ds.dx || !S.dx) return false;
    const s = S.dx.e.sets[+ds.si];
    if (s) { s[ds.dx] = el.value; dxMark(+ds.si); const b = root.document.querySelector('#dxSum'); if (b) b.innerHTML = dxSumHtml(); }
    return true;
  }
  if (root.document) root.document.addEventListener('focusin', (ev) => { const ds = ev.target && ev.target.dataset; if (ds && ds.dx) dxMark(+ds.si); });

  function dayCardHtml(d) {
    const today = core.todayKST();
    const w = S.workouts.find((x) => x.date === d);
    let h = '<div class="card"><div class="between"><h2 style="margin:0">' + esc(ui.mdLabel(d)) + ' (' + esc(ui.dowOf(d)) + ')</h2>' + (w && S.configured ? '<span class="tag">' + (w.source === 'notion' ? '노션 기록' : '폰 기록') + '</span>' : '') + '</div>';
    if (w && core.isActiveDay(w)) {
      const v = core.dayVol(w, S.weights);
      const bw = core.bwAt(S.weights, d);
      if (v) h += '<div class="small muted num" style="margin-top:4px">총볼륨 <b class="ink">' + core.fmtInt(v) + 'kg</b></div>';
      if ((w.exercises || []).length) h += '<div class="xs muted" style="margin-top:4px">줄을 누르면 그 종목만 바로 고칠 수 있어요</div>';
      h += '<div style="margin-top:8px">';
      (w.exercises || []).forEach((e, i) => { h += exBlockHtml(d, e, i, bw); });
      const c = w.cardio || {};
      if (w.futsal || c.min || c.km) h += '<div class="dx"><button class="dx-h" data-act="caledit" data-date="' + d + '"><span class="grow"><b class="nm">' + [w.futsal ? '풋살' : '', c.min || c.km ? '유산소' : ''].filter(Boolean).join(', ') + '</b><span class="xs muted num">' + esc([c.min ? c.min + '분' : '', c.km ? c.km + 'km' : '', c.steps ? core.fmtInt(c.steps) + '보' : ''].filter(Boolean).join(', ')) + '</span></span><span class="dx-go">고치기</span></button></div>';
      const memo = core.noteView(core.noteTrim(w.note, w.exercises));
      if (memo) h += '<div class="xs muted" style="margin-top:8px;white-space:pre-line">메모: ' + esc(memo) + '</div>';
      const sc = ui.weekOf(core.mondayOf(d));
      if (ui.isLiftDay(w) && !sc.rest) h += '<button class="link" style="padding:8px 0 0" data-act="score" data-mon="' + core.mondayOf(d) + '">이 주 점수 ' + sc.total + '점 보기</button>';
      h += '</div><div class="btnrow" style="margin-top:12px"><button class="btn sub sm" data-act="caledit" data-date="' + d + '">하루 전체 고치기</button><button class="btn gray sm" data-act="caladd" data-date="' + d + '">운동 더하기</button></div>';
      if (S.linkMode !== 'key') h += '<div style="text-align:center"><button class="link" data-act="caldel" data-date="' + d + '">이 날 기록 지우기</button></div>';
    } else if (d <= today) {
      h += '<p class="small muted">기록이 없어요.</p><button class="btn sub sm" data-act="caladd" data-date="' + d + '">이 날 기록하기</button>';
    } else h += '<p class="small muted" style="margin-bottom:0">아직 오지 않은 날이에요.</p>';
    return h + '</div>';
  }
  function html() {
    const today = core.todayKST();
    if (!S.cal.month) S.cal.month = today.slice(0, 7);
    if (!S.cal.sel) S.cal.sel = today;
    const ym = S.cal.month, [y, mo] = ym.split('-').map(Number);
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const first = ym + '-01', end = ym + '-' + pad(last);
    const firstData = S.workouts.length ? S.workouts[0].date : today;
    const byDate = {};
    for (const w of S.workouts) if (w.date >= core.addDays(first, -7) && w.date <= core.addDays(end, 7)) byDate[w.date] = w;
    let h = '<div class="top"><h1>캘린더</h1>' + (ym !== today.slice(0, 7) ? '<button class="link" data-act="caltoday">오늘</button>' : '') + '</div>';
    h += '<div class="card cal-card"><div class="between"><button class="iconbtn" data-act="calmon" data-v="-1" aria-label="지난달">' + ui.ICON.left + '</button><b class="cal-t num">' + y + '년 ' + mo + '월</b><button class="iconbtn" data-act="calmon" data-v="1" aria-label="다음 달"' + (ym >= today.slice(0, 7) ? ' disabled' : '') + '>' + ui.ICON.right + '</button></div>';
    h += '<div class="cal"><div class="cal-r cal-h">' + ['월', '화', '수', '목', '금', '토', '일'].map((d) => '<span>' + d + '</span>').join('') + '<span>점수</span></div>';
    for (let m = core.mondayOf(first); m <= end; m = core.addDays(m, 7)) {
      h += '<div class="cal-r">';
      for (let i = 0; i < 7; i++) {
        const d = core.addDays(m, i), w = byDate[d];
        const cls = ['cd', d.slice(0, 7) !== ym ? 'out' : '', d > today ? 'fut' : '', d === today ? 'today' : '', d === S.cal.sel ? 'sel' : ''].filter(Boolean).join(' ');
        h += '<button class="' + cls + '" data-act="calsel" data-date="' + d + '"><span class="num">' + (+d.slice(8, 10)) + '</span><i class="dot ' + ui.dayKind(w) + '"></i></button>';
      }
      if (m <= today && core.addDays(m, 6) >= firstData) {
        const wk = ui.weekOf(m);
        h += wk.rest ? '<button class="pill" data-act="score" data-m="' + m + '">쉼</button>' : '<button class="pill ' + ui.signal(wk.total) + '" data-act="score" data-m="' + m + '" aria-label="' + esc(ui.mdLabel(m)) + ' 주 점수"><span class="num">' + wk.total + '</span></button>';
      } else h += '<span></span>';
      h += '</div>';
    }
    const st = monthStats(ym);
    h += '</div><div class="legend" style="margin-top:12px"><span><i class="dot lift"></i>근력</span><span><i class="dot cardio"></i>유산소, 풋살</span><span class="muted">점수를 누르면 계산을 볼 수 있어요</span></div>';
    h += '<div class="small" style="margin-top:12px">이 달 운동 <b class="num">' + st.days + '일</b>' + (st.lift !== st.days ? ' (근력 ' + st.lift + '일)' : '') + ', 근력 <b class="num">' + st.sets + '세트</b>' + (st.vol ? ', 볼륨 <b class="num">' + core.fmtInt(st.vol) + 'kg</b>' : '') + '</div></div>';
    h += dayCardHtml(S.cal.sel);
    return h;
  }
  // 지운 날을 되돌린다(토스트 6초 안). 내 노션에 연결돼 있으면 휴지통으로 옮긴 행(gone)도 되살린다
  async function undoDelete(w, gone) {
    if (!w || S.workouts.some((x) => x.date === w.date)) return;
    await ui.store.put('workouts', w);
    S.workouts.push(w); ui.sortWorkouts(); ui.touch(); ui.notifyLater();
    S.cal.sel = w.date; ui.render(); ui.toast('되돌렸어요');
    if (gone && gone.length) {
      try { await WM.link.restore(gone); await ui.store.put('compares', { date: w.date, at: Date.now(), exists: true, diffs: [], choice: 'same' }); }
      catch (e) { await ui.setOutbox(w.date, 'failed', e.message); ui.toast('폰에는 되돌렸어요. 노션에는 다음에 다시 보낼게요'); }
    }
  }
  async function act(a, el, ds) {
    const R = WM.mods.rec;
    if (a === 'calmon') { S.cal.month = shiftMonth(S.cal.month, +ds.v); ui.render(); return true; }
    if (a === 'caltoday') { S.cal.month = core.todayKST().slice(0, 7); S.cal.sel = core.todayKST(); ui.render(); return true; }
    if (a === 'calsel') { S.cal.sel = ds.date; if (ds.date.slice(0, 7) !== S.cal.month) S.cal.month = ds.date.slice(0, 7); ui.render(); return true; }
    if (a === 'caledit') {
      if (S.rec.exs.length && !(S.rec.mode === 'edit' && S.rec.date === ds.date)) { ui.toast('하던 기록이 있어요. 먼저 저장하거나 버려 주세요'); ui.goTab('rec'); return true; }
      R.loadEdit(ds.date); S.mode = 'session'; ui.goTab('rec'); return true;
    }
    if (a === 'exedit') { openEx(ds.date, +ds.i, +ds.si || 0); return true; }
    if (/^ex(w|delset|addset|step|reset|save|drop)$/.test(a)) {
      const D = S.dx, si = +ds.si;
      if (!D || D.busy) return true;
      const l = D.e.sets;
      if (a === 'exsave' || a === 'exdrop') { await saveEx(a === 'exdrop'); return true; }
      if (a === 'exw') { l[si].type = l[si].type === 'w' ? 'n' : 'w'; D.at = si; }
      if (a === 'exdelset') { if (l.length < 2) { ui.toast('세트가 하나뿐이에요. 종목을 빼려면 아래 「이 종목 빼기」를 눌러 주세요'); return true; } l.splice(si, 1); D.at = Math.min(si, l.length - 1); }
      if (a === 'exaddset') { const z = l[l.length - 1]; l.push({ ...cell().newSet('n'), kg: z.kg, reps: z.reps, sec: z.sec, km: z.km, min: z.min }); D.at = l.length - 1; }
      if (a === 'exstep') { const s = l[D.at], v = Math.max(0, (ui.toNum(s[ds.f]) || 0) + +ds.d); s[ds.f] = String(ds.f === 'reps' || ds.f === 'sec' ? Math.round(v) : Math.round(v * 100) / 100); }
      if (a === 'exreset') D.e = cell().editable({ ...(dayOf(D.date).exercises.find((x) => x.name === D.name) || {}), sets: JSON.parse(D.was) });
      if (a === 'exreset') D.at = Math.min(D.at, D.e.sets.length - 1);
      dxRender(); return true;
    }
    if (a === 'caladd') { if (R.startNew(ds.date)) { S.mode = 'session'; } ui.goTab('rec'); return true; }
    if (a === 'caldel') {
      const w = S.workouts.find((x) => x.date === ds.date);
      if (!w) return true;
      const copy = JSON.parse(JSON.stringify(w));
      let gone;
      try { gone = await ui.deleteWorkout(ds.date); } catch (e) { ui.toast('노션에서 지우지 못해 그대로 뒀어요: ' + e.message, 4800); return true; }
      ui.render();
      ui.toast(ui.mdLabel(ds.date) + ' 기록을 지웠어요', 6000, { label: '되돌리기', fn: () => undoDelete(copy, gone) });
      return true;
    }
    return false;
  }
  WM.mods.cal = { html, act, input, undoDelete, sheets: { exedit: exSheetHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
