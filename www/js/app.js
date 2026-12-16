/* 운동멱살 app.js: 화면(홈, 기록, 리포트, 설정)과 저장 흐름. 1단계: 붙여넣기와 빠른 입력, 노션 대조 저장, 이번 주 게이지. */
(function (root) {
  'use strict';
  const WM = root.WM;
  const core = WM.core, store = WM.store, api = WM.api;
  const doc = root.document;
  const $ = (s, r) => (r || doc).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const dowOf = (d) => { const [y, m, dd] = d.split('-').map(Number); return DOW[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]; };
  const mdLabel = (d) => (+d.slice(5, 7)) + '월 ' + (+d.slice(8, 10)) + '일';
  const toNum = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : null; };
  const nonEmpty = (s) => String(s || '').trim().length > 0;

  const ICON = {
    home: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>',
    rec: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>',
    report: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>',
    gear: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.5-2.3 1a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.6a7 7 0 0 0-2 1.2l-2.3-1-2 3.5 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.5 2.3-1a7 7 0 0 0 2 1.2L10 21h4l.6-2.6a7 7 0 0 0 2-1.2l2.3 1 2-3.5-2-1.5c.1-.4.1-.8.1-1.2z"/></svg>',
    close: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };

  const S = {
    tab: 'home', mode: 'paste',
    workouts: [], aliases: {}, parts: {}, goals: [], outbox: [], configured: false,
    paste: { raw: '', parsed: null, date: '', time: '', note: '', dateTouched: false, ignoreBad: false },
    quick: { date: '', exercises: [] },
    extras: { futsal: false, km: '', min: '', steps: '' },
    sheet: null, sheetData: null, busy: false, importMsg: '', healthMsg: '', apiBase: '',
  };

  // ---------- 불러오기 ----------
  async function loadAll() {
    S.workouts = (await store.all('workouts')).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    S.aliases = await store.dict('aliases');
    S.parts = await store.dict('parts');
    S.outbox = (await store.all('outbox')).sort((a, b) => (a.date < b.date ? -1 : 1));
    S.goals = await store.getSetting('goals', []);
    S.apiBase = await store.getSetting('apiBase', '');
    S.configured = await api.configured();
  }
  const sortWorkouts = () => S.workouts.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // ---------- 작은 도구 ----------
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || 3600);
  }
  const setsLine = (sets) => (sets || []).map((s) => {
    if (s.km || (s.sec && !s.reps)) return [s.km ? s.km + 'km' : '', s.sec ? core.round1(s.sec / 60) + '분' : ''].filter(Boolean).join(' ');
    return (s.kg ? core.fmtKg(s.kg) + 'kg×' : '맨몸×') + (s.reps || 0) + (s.type && s.type !== 'n' ? '(' + s.type.toUpperCase() + ')' : '');
  }).join(', ');
  const optsHtml = (list, sel) => list.map((o) => '<option value="' + esc(o) + '"' + (o === sel ? ' selected' : '') + '>' + esc(o) + '</option>').join('');

  function extrasCardio() {
    const km = toNum(S.extras.km), min = toNum(S.extras.min), steps = toNum(S.extras.steps);
    if (!km && !min && !steps) return null;
    return { min: min || 0, sec: 0, km: km || 0, steps: steps || 0 };
  }
  function buildRecord(w) {
    const rec = core.toDayRecord(w, { userDict: S.parts, aliasDict: S.aliases, goalNames: S.goals });
    return { ...rec, exercises: w.exercises };
  }
  function currentWorkout() {
    if (S.mode === 'paste') {
      const p = S.paste.parsed;
      if (!p) return null;
      return { date: S.paste.date, time: S.paste.time, title: p.title, note: S.paste.note, hevyUrl: p.hevyUrl, exercises: p.exercises, cardio: extrasCardio(), futsal: S.extras.futsal, source: 'paste' };
    }
    const q = S.quick;
    const exs = q.exercises.map((e) => ({ name: e.name, note: '', sets: e.sets.filter((s) => toNum(s.reps) > 0).map((s) => ({ kg: toNum(s.kg), reps: Math.round(toNum(s.reps)), sec: null, km: null, type: s.type || 'n' })) })).filter((e) => e.sets.length);
    return { date: q.date, time: q.date === core.todayKST() ? core.nowKST().time : '', title: '빠른 입력', note: '', hevyUrl: '', exercises: exs, cardio: extrasCardio(), futsal: S.extras.futsal, source: 'quick' };
  }
  function hasContent(w) { return !!w && !!w.date && (w.exercises.length > 0 || !!w.cardio || w.futsal); }

  // ---------- 홈 ----------
  function barHtml(label, v, kind) {
    const pct = Math.min(100, Math.round((v / 10) * 100));
    const cls = kind === 'key' ? (v < 3 ? 'bad' : v >= 10 ? 'good' : '') : 'plain';
    const val = kind === 'key' ? v + ' / 10' : String(v);
    return '<div class="bar"><span class="lab">' + esc(label) + '</span><div class="track"><div class="fill ' + cls + '" style="width:' + pct + '%"></div></div><span class="val num">' + esc(val) + '</span></div>';
  }
  function homeHtml() {
    const today = core.todayKST(), monday = core.mondayOf(today), sunday = core.addDays(monday, 6);
    const g = core.weekGauge(S.workouts, monday, S.parts);
    const sh = (g['어깨'] || 0) + (g['후면어깨'] || 0);
    const left = ['하체', '가슴', '등'].filter((p) => (g[p] || 0) < 10).map((p) => p + ' ' + (10 - (g[p] || 0)) + '세트');
    const fut = core.weekFutsal(S.workouts, monday);
    let h = '<div class="top"><h1>운동멱살</h1><button class="iconbtn" data-act="settings" aria-label="설정">' + ICON.gear + '</button></div>';
    const failed = S.outbox.filter((o) => o.state !== 'diff'), diffs = S.outbox.filter((o) => o.state === 'diff');
    if (failed.length) h += '<div class="card soft"><div class="between"><span class="small">노션에 못 보낸 기록 ' + failed.length + '건</span><button class="btn sm sub" style="width:auto;padding:0 16px" data-act="flush">다시 보내기</button></div></div>';
    for (const d of diffs) h += '<div class="card soft"><div class="between"><span class="small">' + esc(mdLabel(d.date)) + ' 기록이 노션과 다르다</span><button class="btn sm sub" style="width:auto;padding:0 16px" data-act="opendiff" data-date="' + esc(d.date) + '">대조하기</button></div></div>';
    h += '<div class="card"><div class="between"><h2 style="margin:0">이번 주 본세트</h2><span class="small muted num">' + esc(mdLabel(monday) + ' ~ ' + mdLabel(sunday)) + '</span></div>';
    h += barHtml('하체', g['하체'] || 0, 'key') + barHtml('가슴', g['가슴'] || 0, 'key') + barHtml('등', g['등'] || 0, 'key');
    h += '<div style="height:4px"></div>' + barHtml('어깨', sh, 'plain') + barHtml('팔', g['팔'] || 0, 'plain') + barHtml('복근', g['복근'] || 0, 'plain');
    h += '<p class="small" style="margin:12px 0 0">이번 주 남은 것: <b>' + (left.length ? esc(left.join(', ')) : '없음') + '</b></p>';
    h += '<div style="margin-top:12px"><span class="badge num">풋살 ' + fut + '/2</span></div></div>';
    if (!S.workouts.length) h += '<div class="card soft"><p class="small" style="margin:0">아직 기록이 없다. 기록 탭에서 Hevy 글을 붙여 넣거나, 설정에서 노션 기록을 가져온다.</p></div>';
    h += '<div class="card soft"><p class="small muted" style="margin:0">2단계에서 캐릭터가 온다</p></div>';
    return h;
  }

  // ---------- 리포트 ----------
  function reportHtml() {
    const monday = core.mondayOf(core.todayKST());
    const rows = [];
    for (let i = 0; i < 8; i++) {
      const m = core.addDays(monday, -7 * i);
      const g = core.weekGauge(S.workouts, m, S.parts);
      rows.push({ m, g, sh: (g['어깨'] || 0) + (g['후면어깨'] || 0) });
    }
    const cell = (v, key) => '<td class="num ' + (key ? (v < 3 ? 'low' : v >= 10 ? 'full' : '') : '') + '">' + v + '</td>';
    let h = '<div class="top"><h1>리포트</h1></div><div class="card"><h2>최근 8주 부위별 본세트</h2><table class="tbl"><thead><tr><th>주(월요일)</th><th>하체</th><th>가슴</th><th>등</th><th>어깨</th><th>팔</th><th>복근</th></tr></thead><tbody>';
    for (const r of rows) h += '<tr><td class="num">' + esc(r.m.slice(5).replace('-', '/')) + '</td>' + cell(r.g['하체'] || 0, 1) + cell(r.g['가슴'] || 0, 1) + cell(r.g['등'] || 0, 1) + cell(r.sh) + cell(r.g['팔'] || 0) + cell(r.g['복근'] || 0) + '</tr>';
    h += '</tbody></table><p class="xs muted" style="margin:12px 0 0">본세트는 그 종목 그날 최고 무게의 90% 미만인 앞쪽 세트(워밍업)를 뺀 수다. 차트는 2단계에서 온다.</p></div>';
    return h;
  }

  // ---------- 기록: 공통 ----------
  function extrasHtml() {
    return '<div class="card"><h2>풋살, 유산소</h2>' +
      '<label class="row" style="min-height:44px"><input type="checkbox" data-in="futsal"' + (S.extras.futsal ? ' checked' : '') + '><span>풋살을 했다</span></label>' +
      '<div class="btnrow" style="gap:8px"><label class="field grow"><span>거리(km)</span><input class="inp sm" inputmode="decimal" data-in="km" value="' + esc(S.extras.km) + '"></label>' +
      '<label class="field grow"><span>시간(분)</span><input class="inp sm" inputmode="decimal" data-in="min" value="' + esc(S.extras.min) + '"></label>' +
      '<label class="field grow"><span>보행수</span><input class="inp sm" inputmode="numeric" data-in="steps" value="' + esc(S.extras.steps) + '"></label></div></div>';
  }
  function summaryHtml() {
    const w = currentWorkout();
    if (!hasContent(w)) return '';
    const rec = buildRecord(w);
    let h = '<div class="card"><h2>저장될 내용</h2><div class="stack small">';
    h += '<div>' + esc(mdLabel(rec.date)) + ' (' + esc(dowOf(rec.date)) + ')' + (rec.time ? ' ' + esc(rec.time) : '') + '</div>';
    if (rec.mains.length) h += '<div>' + rec.mains.map((m, i) => '<div>' + (i + 1) + '. ' + esc(m.name) + (m.sets ? ' <span class="num muted">' + (m.kg ? core.fmtKg(m.kg) + 'kg ' : '') + m.sets + '세트 ' + m.reps + '회</span>' : '') + '</div>').join('') + '</div>';
    else h += '<div class="muted">근력 메인 없음</div>';
    h += '<div>부위: ' + esc(rec.parts.join(', ') || '없음') + '</div><div>유형: ' + esc(rec.types.join(', ') || '없음') + '</div>';
    if (rec.absTotal) h += '<div>복근 횟수 합: <span class="num">' + rec.absTotal + '</span>회</div>';
    if (rec.cardio.min || rec.cardio.km) h += '<div>유산소: <span class="num">' + (rec.cardio.min ? rec.cardio.min + '분 ' : '') + (rec.cardio.km ? rec.cardio.km + 'km' : '') + '</span></div>';
    if (rec.newGoals.length && S.goals.length) h += '<div class="warn" style="color:#a86b00">새 운동 목표로 만든다: ' + esc(rec.newGoals.join(', ')) + '</div>';
    const local = S.workouts.find((x) => x.date === rec.date);
    if (local) h += '<div class="warn">이 날 폰에 기록이 이미 있다. 저장하면 덮어쓴다.</div>';
    h += '</div></div>';
    return h;
  }
  function renderSummary() { const el = $('#sumOut'); if (el) el.innerHTML = summaryHtml(); }

  // ---------- 기록: 붙여넣기 ----------
  function reparse() {
    const prev = S.paste.parsed;
    const p = core.parseHevy(S.paste.raw);
    S.paste.parsed = p;
    if (p.date && (!S.paste.dateTouched || !prev || prev.date !== p.date)) { S.paste.date = p.date; S.paste.dateTouched = false; }
    if (p.time && (!S.paste.dateTouched || !prev || prev.time !== p.time)) S.paste.time = p.time;
    if (!S.paste.date) S.paste.date = core.todayKST();
    S.paste.ignoreBad = false;
  }
  function exerciseCard(ex) {
    const isCardio = core.isCardioExercise(ex.name, ex.sets);
    let h = '<div class="ex"><div class="between"><span class="nm">' + esc(ex.name) + '</span>';
    if (isCardio) h += '<span class="tag">유산소 종목</span></div>';
    else {
      const part = core.partOf(ex.name, S.parts);
      h += '<select class="inp sm" style="width:auto" data-part="' + esc(ex.name) + '" aria-label="부위">' + optsHtml(core.PART_LIST, part) + '</select></div>';
    }
    h += '<div class="small muted num" style="margin-top:4px">' + esc(setsLine(ex.sets)) + '</div>';
    if (ex.note) h += '<div class="xs muted">메모: ' + esc(ex.note) + '</div>';
    if (!isCardio) {
      const vp = core.volumePreserve(ex.sets);
      h += '<div class="small num" style="margin-top:4px">' + (vp.bodyweight ? '총 ' + vp.totalReps + '회' : '총 Volume ' + core.fmtInt(vp.volume) + 'kg, 평균 ' + core.fmtKg(vp.avgKg) + 'kg') + '</div>';
      const mt = core.matchGoal(ex.name, S.goals, S.aliases);
      h += '<div class="row" style="margin-top:8px"><span class="tag ' + (mt.name ? 'ok' : 'new') + '">' + (mt.name ? '연결' : '새 목표') + '</span><select class="inp sm grow" data-goal="' + esc(ex.name) + '" aria-label="운동 목표"><option value="">새 목표로 만들기</option>' + optsHtml(S.goals, mt.name || '') + '</select></div>';
    }
    return h + '</div>';
  }
  function pasteOutHtml() {
    const p = S.paste.parsed;
    if (!nonEmpty(S.paste.raw)) return '<div class="empty">Hevy 앱에서 운동을 열고 「텍스트 복사」를 누른 뒤 여기에 붙여 넣는다.</div>';
    if (!p) return '';
    let h = '';
    const editable = p.bad.filter((b) => b.idx >= 0 && b.why !== '세트가 없음');
    const dropped = p.bad.filter((b) => b.why === '세트가 없음');
    const noDate = p.bad.some((b) => b.idx === -1);
    if (editable.length || dropped.length || noDate) {
      h += '<div class="card"><h2 class="c-bad">읽지 못한 줄</h2>';
      for (const b of editable) h += '<div class="badline"><div class="grow"><input class="inp sm" value="' + esc(b.line) + '" data-fix="' + b.idx + '" aria-label="고칠 줄"><div class="why">' + esc(b.why) + ' (고치고 나면 다시 읽는다)</div></div></div>';
      for (const b of dropped) h += '<div class="small" style="margin:8px 0"><span class="c-bad">' + esc(b.line) + '</span> <span class="muted">세트가 없어 빼고 저장한다</span></div>';
      if (noDate) h += '<div class="small c-bad">날짜를 못 읽었다. 아래에서 날짜를 직접 고른다.</div>';
      h += '</div>';
    }
    h += '<div class="card"><h2>' + esc(p.title || '운동') + '</h2><div class="btnrow"><label class="field grow"><span>날짜</span><input class="inp" type="date" data-in="pdate" value="' + esc(S.paste.date) + '"></label><label class="field grow"><span>시각</span><input class="inp" type="time" data-in="ptime" value="' + esc(S.paste.time) + '"></label></div>';
    h += '<label class="field"><span>메모</span><textarea class="inp short" data-in="pnote" placeholder="컨디션, 특이사항">' + esc(S.paste.note) + '</textarea></label></div>';
    if (p.exercises.length) h += '<div class="card"><h2>종목 ' + p.exercises.length + '개</h2>' + p.exercises.map(exerciseCard).join('') + '</div>';
    h += extrasHtml() + '<div id="sumOut">' + summaryHtml() + '</div>';
    const blocked = editable.length > 0 && !S.paste.ignoreBad;
    const w = currentWorkout();
    h += '<div class="card" style="background:none;box-shadow:none;padding:0 4px"><button class="btn" data-act="save" ' + (blocked || !hasContent(w) || S.busy ? 'disabled' : '') + '>' + (S.busy ? '저장하는 중' : '저장') + '</button>';
    if (blocked) h += '<div style="text-align:center"><button class="link" data-act="ignorebad">빨간 줄은 빼고 저장한다</button></div>';
    h += '</div>';
    return h;
  }
  function renderPasteOut() { const el = $('#pasteOut'); if (el) el.innerHTML = pasteOutHtml(); }
  function fixLine(idx, value) {
    const lines = S.paste.raw.replace(/\r/g, '').split('\n');
    if (idx < 0 || idx >= lines.length) return;
    lines[idx] = value;
    S.paste.raw = lines.join('\n');
    const ta = $('#rawText'); if (ta) ta.value = S.paste.raw;
    reparse(); renderPasteOut();
  }

  // ---------- 기록: 빠른 입력 ----------
  function knownNames() {
    const set = new Set();
    for (const w of S.workouts) for (const e of w.exercises || []) if (!core.isCardioExercise(e.name, e.sets)) set.add(e.name);
    return [...set].sort();
  }
  function quickHtml() {
    const recent = S.workouts.filter((w) => (w.exercises || []).some((e) => !core.isCardioExercise(e.name, e.sets))).slice(-10).reverse();
    let h = '<div class="card"><h2>최근 운동 날</h2>';
    if (recent.length) {
      h += '<div class="recent">' + recent.map((w) => {
        const exs = w.exercises.filter((e) => !core.isCardioExercise(e.name, e.sets));
        return '<button data-act="pick" data-date="' + esc(w.date) + '">' + esc(mdLabel(w.date)) + ' ' + esc(dowOf(w.date)) + '<br><span class="xs muted">' + esc(exs[0].name) + (exs.length > 1 ? ' 외 ' + (exs.length - 1) : '') + '</span></button>';
      }).join('') + '</div><p class="xs muted" style="margin:12px 0 0">하나를 고르면 그날 종목과 세트를 그대로 가져온다. 무게와 횟수만 고친다.</p>';
    } else h += '<div class="small muted">저장된 기록이 없다. 아래에서 종목을 직접 더한다.</div>';
    h += '</div>';
    h += '<div class="card"><label class="field" style="margin-top:0"><span>날짜</span><input class="inp" type="date" data-in="qdate" value="' + esc(S.quick.date) + '"></label><div id="quickEx">' + quickExHtml() + '</div>';
    h += '<div class="row" style="margin-top:12px"><input class="inp sm grow" id="qnew" list="knownNames" placeholder="종목 이름" aria-label="종목 이름"><datalist id="knownNames">' + knownNames().map((n) => '<option value="' + esc(n) + '">').join('') + '</datalist><button class="btn sub sm" style="width:auto;padding:0 16px" data-act="qaddex">종목 더하기</button></div></div>';
    h += extrasHtml() + '<div id="sumOut">' + summaryHtml() + '</div>';
    const w = currentWorkout();
    h += '<div class="card" style="background:none;box-shadow:none;padding:0 4px"><button class="btn" data-act="save" ' + (!hasContent(w) || S.busy ? 'disabled' : '') + '>' + (S.busy ? '저장하는 중' : '저장') + '</button></div>';
    return h;
  }
  function quickExHtml() {
    if (!S.quick.exercises.length) return '<div class="small muted">종목이 없다.</div>';
    return S.quick.exercises.map((e, ei) => {
      let h = '<div class="ex"><div class="between"><span class="nm">' + esc(e.name) + '</span><button class="link" data-act="qdelex" data-ei="' + ei + '">종목 빼기</button></div><table class="sets"><tbody>';
      e.sets.forEach((s, si) => {
        h += '<tr><td class="n num">' + (si + 1) + '</td><td><input class="inp" inputmode="decimal" data-q="kg" data-ei="' + ei + '" data-si="' + si + '" value="' + esc(s.kg == null ? '' : s.kg) + '" placeholder="kg" aria-label="무게(kg)"></td><td><input class="inp" inputmode="numeric" data-q="reps" data-ei="' + ei + '" data-si="' + si + '" value="' + esc(s.reps == null ? '' : s.reps) + '" placeholder="횟수" aria-label="횟수"></td><td style="width:44px"><button class="x" data-act="qdelset" data-ei="' + ei + '" data-si="' + si + '" aria-label="세트 빼기">' + ICON.close.replace('class="ico"', 'class="ico" style="width:18px;height:18px"') + '</button></td></tr>';
      });
      return h + '</tbody></table><button class="btn gray sm" style="margin-top:8px" data-act="qaddset" data-ei="' + ei + '">세트 더하기</button></div>';
    }).join('');
  }
  function renderQuickEx() { const el = $('#quickEx'); if (el) el.innerHTML = quickExHtml(); renderSummary(); }
  function pickRecent(date) {
    const w = S.workouts.find((x) => x.date === date);
    if (!w) return;
    S.quick.exercises = w.exercises.filter((e) => !core.isCardioExercise(e.name, e.sets)).map((e) => ({ name: e.name, sets: e.sets.filter((s) => s.reps > 0).map((s) => ({ kg: s.kg || null, reps: s.reps, type: s.type || 'n' })) })).filter((e) => e.sets.length);
    S.quick.date = core.todayKST();
    render();
  }

  function recHtml() {
    let h = '<div class="top"><h1>기록</h1></div><div class="seg"><button data-act="mode" data-v="paste" class="' + (S.mode === 'paste' ? 'on' : '') + '">붙여넣기</button><button data-act="mode" data-v="quick" class="' + (S.mode === 'quick' ? 'on' : '') + '">빠른 입력</button></div>';
    if (S.mode === 'paste') h += '<div class="card"><label class="field" style="margin:0"><span>Hevy 「텍스트 복사」 글</span><textarea class="inp" id="rawText" data-in="raw" placeholder="여기에 붙여 넣는다" spellcheck="false">' + esc(S.paste.raw) + '</textarea></label></div><div id="pasteOut">' + pasteOutHtml() + '</div>';
    else h += quickHtml();
    return h;
  }

  // ---------- 저장 흐름 ----------
  async function ensureGoals() {
    if (S.goals.length) return;
    S.goals = await api.goals();
    await store.setSetting('goals', S.goals);
  }
  async function setOutbox(date, state, error) {
    await store.put('outbox', { date, state, error: error || '', at: Date.now() });
    S.outbox = (await store.all('outbox')).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  async function clearOutbox(date) { await store.del('outbox', date); S.outbox = S.outbox.filter((o) => o.date !== date); }
  async function saveCompare(date, o) { await store.put('compares', { date, at: Date.now(), ...o }); }

  // 한 날을 노션과 맞춘다. 결과: created, same, diff, failed
  async function syncDay(w) {
    try {
      await ensureGoals();
      const rec = buildRecord(w);
      const pv = await api.save('preview', rec);
      if (!pv.exists) {
        const r = await api.save('commit', rec);
        await afterCommit(w.date, r, 'new');
        return { status: 'created', result: r };
      }
      if (!pv.diffs.length) {
        await saveCompare(w.date, { exists: true, diffs: [], choice: 'same' });
        await clearOutbox(w.date);
        return { status: 'same' };
      }
      await saveCompare(w.date, { exists: true, diffs: pv.diffs, pageUrl: pv.pageUrl, choice: null });
      await setOutbox(w.date, 'diff');
      S.sheetData = { date: w.date, diffs: pv.diffs, pageUrl: pv.pageUrl };
      return { status: 'diff' };
    } catch (e) {
      await setOutbox(w.date, 'failed', e.message);
      return { status: 'failed', error: e.message };
    }
  }
  async function afterCommit(date, r, choice) {
    if (r.newGoals && r.newGoals.length) { S.goals = [...new Set([...S.goals, ...r.newGoals])]; await store.setSetting('goals', S.goals); }
    await saveCompare(date, { exists: choice !== 'new', diffs: [], choice, pageUrl: r.pageUrl });
    await clearOutbox(date);
  }

  async function saveCurrent() {
    if (S.busy) return;
    const w = currentWorkout();
    if (!hasContent(w)) { toast('저장할 내용이 없다'); return; }
    S.busy = true; render();
    try {
      await store.put('workouts', w);
      const i = S.workouts.findIndex((x) => x.date === w.date);
      if (i >= 0) S.workouts[i] = w; else S.workouts.push(w);
      sortWorkouts();
      let msg = '폰에 저장했다';
      let openDiff = false;
      if (!S.configured) msg += '. 노션 연결은 설정에서 한다';
      else {
        const r = await syncDay(w);
        if (r.status === 'created') msg = '폰과 노션에 저장했다' + (r.result.newGoals && r.result.newGoals.length ? '. 새 목표 ' + r.result.newGoals.length + '개' : '');
        else if (r.status === 'same') msg = '노션과 같아서 그대로 뒀다';
        else if (r.status === 'diff') { openDiff = true; msg = '노션에 이미 있다. 차이를 고른다'; }
        else msg = '폰에는 저장했다. 노션에는 못 보냈다(' + r.error + '). 다음에 다시 보낸다';
      }
      resetForms();
      S.tab = 'home'; S.busy = false;
      if (openDiff) { S.sheet = 'compare'; }
      render(); toast(msg, 4800);
    } catch (e) {
      S.busy = false; render(); toast('저장하다 막혔다: ' + e.message);
    }
  }
  function resetForms() {
    S.paste = { raw: '', parsed: null, date: '', time: '', note: '', dateTouched: false, ignoreBad: false };
    S.quick = { date: core.todayKST(), exercises: [] };
    S.extras = { futsal: false, km: '', min: '', steps: '' };
  }
  async function resolveCompare(choice) {
    const d = S.sheetData;
    if (!d) return;
    const w = S.workouts.find((x) => x.date === d.date);
    if (choice === 'overwrite' && w) {
      try {
        const r = await api.save('commit', buildRecord(w));
        await afterCommit(d.date, r, 'overwrite');
        toast('앱 결과로 노션을 덮어썼다');
      } catch (e) { toast('덮어쓰지 못했다: ' + e.message); return; }
    } else {
      await saveCompare(d.date, { exists: true, diffs: d.diffs, pageUrl: d.pageUrl, choice: 'keep' });
      await clearOutbox(d.date);
      toast('노션 그대로 뒀다');
    }
    S.sheet = null; S.sheetData = null; render();
  }
  async function flushOutbox() {
    if (!S.configured) { toast('설정에서 앱 키부터 넣는다'); return; }
    let sent = 0, fail = 0, diff = 0;
    for (const o of [...S.outbox]) {
      if (o.state === 'diff') continue;
      const w = S.workouts.find((x) => x.date === o.date);
      if (!w) { await clearOutbox(o.date); continue; }
      const r = await syncDay(w);
      if (r.status === 'failed') fail++; else if (r.status === 'diff') diff++; else sent++;
    }
    render();
    toast(fail ? '아직 못 보낸 기록 ' + fail + '건' : diff ? '노션과 다른 기록 ' + diff + '건. 홈에서 대조한다' : sent ? '보냈다' : '보낼 기록이 없다');
  }

  // ---------- 설정 ----------
  function settingsHtml() {
    const ver = (doc.querySelector('meta[name=app-build]') || {}).content || '';
    return '<div class="panel"><div class="top"><h1>설정</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>' +
      '<form class="card" id="cfgForm" autocomplete="on"><label class="field" style="margin-top:0"><span>사용자</span><input class="inp" type="text" name="username" autocomplete="username" value="이선생" readonly></label>' +
      '<label class="field"><span>앱 키' + (S.configured ? ' (저장돼 있다. 바꿀 때만 입력)' : '') + '</span><input class="inp" type="password" name="password" id="cfgKey" autocomplete="current-password" value=""></label>' +
      '<label class="field"><span>서버 주소 (같은 주소에서 열었으면 비운다)</span><input class="inp" type="url" id="cfgBase" autocomplete="off" placeholder="https://..." value="' + esc(S.apiBase) + '"></label>' +
      '<button class="btn" type="submit">저장</button></form>' +
      '<div class="card"><div class="stack"><button class="btn sub sm" data-act="health">서버와 노션 확인</button><div class="small" id="healthOut">' + esc(S.healthMsg) + '</div>' +
      '<button class="btn sub sm" data-act="import">노션에서 지난 기록 가져오기</button><div class="small" id="importOut">' + esc(S.importMsg) + '</div></div></div>' +
      '<div class="card soft"><div class="small muted">운동멱살 ' + esc(core.VERSION) + ' (' + esc(ver) + ')<br>폰에 저장된 운동 ' + S.workouts.length + '일, 못 보낸 기록 ' + S.outbox.length + '건</div></div></div>';
  }
  function compareHtml() {
    const d = S.sheetData;
    if (!d) return '';
    let h = '<div class="panel"><div class="top"><h1>노션에 이미 있다</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
    h += '<div class="card"><p class="small" style="margin-top:0">' + esc(mdLabel(d.date)) + ' 기록이 노션에 있고, 앱 결과와 다르다.</p><table class="diff"><thead><tr><th>항목</th><th>노션</th><th>앱</th></tr></thead><tbody>';
    for (const x of d.diffs) h += '<tr><td>' + esc(x.field) + '</td><td class="num">' + esc(x.notion) + '</td><td class="num">' + esc(x.app) + '</td></tr>';
    h += '</tbody></table>' + (d.pageUrl ? '<p class="xs" style="margin-bottom:0"><a href="' + esc(d.pageUrl) + '" target="_blank" rel="noopener">노션에서 열기</a></p>' : '') + '</div>';
    h += '<div class="card" style="background:none;box-shadow:none"><div class="stack"><button class="btn" data-act="overwrite">앱 결과로 덮어쓰기</button><button class="btn gray" data-act="keep">노션 그대로 두기</button></div></div></div>';
    return h;
  }
  async function saveConfig() {
    const key = $('#cfgKey').value.trim(), base = $('#cfgBase').value.trim();
    if (key) await store.setSetting('appKey', key);
    await store.setSetting('apiBase', base); // 비워 두면 같은 주소
    S.apiBase = base;
    S.configured = await api.configured();
    toast(S.configured ? '저장했다' : '앱 키가 아직 없다');
    if (S.configured) refreshGoals();
    $('#cfgKey').value = '';
    render();
  }
  async function refreshGoals() {
    try { S.goals = await api.goals(); await store.setSetting('goals', S.goals); } catch (e) { /* 다음에 */ }
  }
  async function importRecords() {
    const out = $('#importOut');
    if (!S.configured) { S.importMsg = '앱 키부터 저장한다'; if (out) out.textContent = S.importMsg; return; }
    S.importMsg = '가져오는 중'; if (out) out.textContent = S.importMsg;
    try {
      const recs = await api.records('2026-01-01');
      let n = 0, skip = 0;
      for (const r of recs) {
        const local = S.workouts.find((x) => x.date === r.date);
        if (local && local.source !== 'notion') { skip++; continue; }
        const exercises = Object.entries(r.sets || {}).map(([name, sets]) => ({ name, note: '', sets: sets.map(([kg, reps]) => ({ kg: kg || null, reps, sec: null, km: null, type: 'n' })) }));
        const c = r.cardio || {};
        const w = { date: r.date, time: r.time || '', title: '노션 기록', note: '', hevyUrl: '', exercises, cardio: (c.min || c.km) ? { min: c.min || 0, sec: 0, km: c.km || 0, steps: 0 } : null, futsal: (r.types || []).includes('풋살'), source: 'notion' };
        await store.put('workouts', w);
        const i = S.workouts.findIndex((x) => x.date === r.date);
        if (i >= 0) S.workouts[i] = w; else S.workouts.push(w);
        n++;
      }
      sortWorkouts();
      await refreshGoals();
      // 지난 기록에서 종목 이름 짝을 배운다. 디렉터가 직접 고른 짝은 건드리지 않는다
      let learned = 0;
      const la = core.learnAliases(recs, S.goals);
      for (const k of Object.keys(la)) {
        if (Object.prototype.hasOwnProperty.call(S.aliases, k)) continue;
        S.aliases[k] = la[k]; await store.setDict('aliases', k, la[k]); learned++;
      }
      S.importMsg = n + '일 가져왔다' + (skip ? ', 폰 기록이 있는 ' + skip + '일은 그대로 뒀다' : '') + '. 운동 목표 ' + S.goals.length + '개' + (learned ? ', 이름 짝 ' + learned + '개 배움' : '');
    } catch (e) { S.importMsg = '가져오지 못했다: ' + e.message; }
    const o2 = $('#importOut'); if (o2) o2.textContent = S.importMsg;
  }
  async function checkHealth() {
    const out = $('#healthOut');
    if (out) out.textContent = '확인하는 중';
    try { const r = await api.health(); S.healthMsg = '서버는 된다. 노션 ' + (r.notion ? '연결됨' : '연결 안 됨'); }
    catch (e) { S.healthMsg = '막혔다: ' + e.message; }
    const o2 = $('#healthOut'); if (o2) o2.textContent = S.healthMsg;
  }

  // ---------- 그리기 ----------
  function tabsHtml() {
    const t = [['home', '홈', ICON.home], ['rec', '기록', ICON.rec], ['report', '리포트', ICON.report]];
    return t.map(([k, l, ic]) => '<button data-act="tab" data-v="' + k + '" class="' + (S.tab === k ? 'on' : '') + '" aria-label="' + l + '">' + ic + '<span>' + l + '</span></button>').join('');
  }
  function renderSheet() {
    const el = $('#sheet');
    if (!S.sheet) { el.hidden = true; el.innerHTML = ''; return; }
    el.innerHTML = S.sheet === 'settings' ? settingsHtml() : compareHtml();
    el.hidden = false;
  }
  function render() {
    $('#tabs').innerHTML = tabsHtml();
    $('#screen').innerHTML = S.tab === 'home' ? homeHtml() : S.tab === 'rec' ? recHtml() : reportHtml();
    renderSheet();
  }

  // ---------- 이벤트 ----------
  let parseTimer = null;
  doc.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act, ds = el.dataset;
    try {
      if (act === 'tab') { S.tab = ds.v; if (S.tab === 'rec' && !S.quick.date) S.quick.date = core.todayKST(); render(); }
      else if (act === 'mode') { S.mode = ds.v; if (!S.quick.date) S.quick.date = core.todayKST(); render(); }
      else if (act === 'settings') { S.sheet = 'settings'; renderSheet(); }
      else if (act === 'close') { S.sheet = null; render(); }
      else if (act === 'save') await saveCurrent();
      else if (act === 'ignorebad') { S.paste.ignoreBad = true; renderPasteOut(); }
      else if (act === 'pick') pickRecent(ds.date);
      else if (act === 'qaddset') { const e = S.quick.exercises[+ds.ei]; const last = e.sets[e.sets.length - 1] || {}; e.sets.push({ kg: last.kg || null, reps: last.reps || null, type: 'n' }); renderQuickEx(); }
      else if (act === 'qdelset') { const e = S.quick.exercises[+ds.ei]; e.sets.splice(+ds.si, 1); if (!e.sets.length) S.quick.exercises.splice(+ds.ei, 1); renderQuickEx(); }
      else if (act === 'qdelex') { S.quick.exercises.splice(+ds.ei, 1); renderQuickEx(); }
      else if (act === 'qaddex') { const inp = $('#qnew'); const name = inp.value.trim(); if (!name) return; S.quick.exercises.push({ name, sets: [{ kg: null, reps: null, type: 'n' }] }); inp.value = ''; renderQuickEx(); }
      else if (act === 'flush') await flushOutbox();
      else if (act === 'opendiff') { const c = await store.get('compares', ds.date); if (c) { S.sheetData = { date: ds.date, diffs: c.diffs || [], pageUrl: c.pageUrl || '' }; S.sheet = 'compare'; renderSheet(); } }
      else if (act === 'overwrite') await resolveCompare('overwrite');
      else if (act === 'keep') await resolveCompare('keep');
      else if (act === 'health') await checkHealth();
      else if (act === 'import') await importRecords();
    } catch (e) { toast('막혔다: ' + e.message); }
  });
  doc.addEventListener('input', (ev) => {
    const el = ev.target, k = el.dataset && el.dataset.in;
    if (k === 'raw') { S.paste.raw = el.value; clearTimeout(parseTimer); parseTimer = setTimeout(() => { reparse(); renderPasteOut(); }, 250); }
    else if (k === 'pdate') { S.paste.date = el.value; S.paste.dateTouched = true; renderSummary(); }
    else if (k === 'ptime') { S.paste.time = el.value; S.paste.dateTouched = true; renderSummary(); }
    else if (k === 'pnote') { S.paste.note = el.value; renderSummary(); }
    else if (k === 'qdate') { S.quick.date = el.value; renderSummary(); }
    else if (k === 'km' || k === 'min' || k === 'steps') { S.extras[k] = el.value; renderSummary(); }
    else if (el.dataset && el.dataset.q) { const s = S.quick.exercises[+el.dataset.ei].sets[+el.dataset.si]; s[el.dataset.q] = el.value; renderSummary(); }
  });
  doc.addEventListener('change', async (ev) => {
    const el = ev.target, ds = el.dataset || {};
    if (ds.in === 'futsal') { S.extras.futsal = el.checked; renderSummary(); }
    else if (ds.part !== undefined) { S.parts[ds.part] = el.value; await store.setDict('parts', ds.part, el.value); if (S.mode === 'paste') renderPasteOut(); }
    else if (ds.goal !== undefined) { S.aliases[ds.goal] = el.value; await store.setDict('aliases', ds.goal, el.value); if (S.mode === 'paste') renderPasteOut(); }
    else if (ds.fix !== undefined) fixLine(+ds.fix, el.value);
  });
  doc.addEventListener('submit', async (ev) => { if (ev.target.id === 'cfgForm') { ev.preventDefault(); await saveConfig(); } });

  // ---------- 시작 ----------
  async function init() {
    await loadAll();
    resetForms();
    render();
    if (S.configured) {
      refreshGoals();
      if (S.outbox.some((o) => o.state !== 'diff')) flushOutbox();
    }
  }
  init().catch((e) => { const t = $('#toast'); if (t) { t.textContent = '시작하지 못했다: ' + e.message; t.hidden = false; } });
  WM.app = { state: S, render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
