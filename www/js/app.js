/* 운동멱살 app.js: 화면(홈, 기록, 리포트, 설정)과 저장 흐름.
 * 1단계: 붙여넣기와 빠른 입력, 노션 대조 저장, 이번 주 게이지.
 * 2단계 앞당김(2026-12-17): 식단멱살 홈 틀(날짜 줄, 캐릭터 카드), 몸 등급 6단계와 주간 점수, 리포트 차트, 이번 주 쉴, 열 때 노션 자동 가져오기. */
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
    rest: [], syncing: false,
  };
  // 몸 등급(R3): 점수는 2026-09-28 주부터 쌓는다(11주 시뮬레이션과 같은 시작). 등급은 지난 주 결산 점수로 정한다
  const SCORE_START = '2026-09-28';
  const LEVELS = ['비실이', '말랑이', '보통이', '탄탄이', '근육이', '몸짱'];
  const KEY3 = ['하체', '가슴', '등'];
  const levelOf = (score) => core.THRESHOLDS.filter((t) => score >= t).length; // 1~6

  // ---------- 불러오기 ----------
  async function loadAll() {
    S.workouts = (await store.all('workouts')).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    S.aliases = await store.dict('aliases');
    S.parts = await store.dict('parts');
    S.outbox = (await store.all('outbox')).sort((a, b) => (a.date < b.date ? -1 : 1));
    S.goals = await store.getSetting('goals', []);
    S.rest = await store.getSetting('restWeeks', []);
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
  // ---------- 점수와 코치 ----------
  const isLiftDay = (w) => !!w && (w.exercises || []).some((e) => !core.isCardioExercise(e.name, e.sets) && (e.sets || []).some((s) => s.reps > 0));
  function scoreState() {
    const thisMon = core.mondayOf(core.todayKST());
    const mondays = [];
    for (let m = SCORE_START; m <= thisMon; m = core.addDays(m, 7)) mondays.push(m);
    const weeks = core.buildWeeks(S.workouts, mondays, S.parts).map((w) => ({ ...w, rest: S.rest.includes(w.monday) }));
    const scores = core.weekScores(weeks);
    const cur = scores[scores.length - 1];
    const base = scores.length > 1 ? scores[scores.length - 2].score : 0; // 지난 주까지 결산된 점수
    return { weeks, scores, cur, base, level: levelOf(base), gauge: weeks[weeks.length - 1].gauge || {} };
  }
  function coachOf(st) {
    const g = st.gauge, base = st.base, lv = st.level;
    const nextName = LEVELS[lv] || '';
    const upNext = lv < 6 && base + 1 >= core.THRESHOLDS[lv];
    if (st.cur.rest) return { tone: 'rest', big: '이번 주는 쉴', unit: '', sub: '점수 ' + base + '점 그대로 간다', bubble: '푹 쉬고 다음 주에 보자' };
    const sum = KEY3.reduce((a, p) => a + Math.min(10, g[p] || 0), 0);
    const low = KEY3.filter((p) => (g[p] || 0) < 3).map((p) => [p, 3 - (g[p] || 0)]);
    const room = KEY3.filter((p) => (g[p] || 0) < 10).sort((a, b) => (g[a] || 0) - (g[b] || 0)).map((p) => p + ' ' + (10 - (g[p] || 0)));
    if (low.length) {
      const n = low.reduce((a, x) => a + x[1], 0);
      return { tone: 'bad', big: n + '세트', unit: '더 하면 감점을 피한다', sub: low.map(([p, k]) => p + ' ' + k).join(', ') + '세트가 모자라다(부위별 3세트 미만이면 감점)', bubble: low[0][0] + ' 좀 하자. 말랑해진다' };
    }
    if (sum < 15) return { tone: 'mid', big: (15 - sum) + '세트', unit: '더 하면 감점을 피한다', sub: '남은 것: ' + room.join(', ') + '세트', bubble: '조금만 더 하면 된다' };
    if (sum < 24) return { tone: 'go', big: (24 - sum) + '세트', unit: '더 하면 +1점' + (upNext ? ', ' + nextName + ' 승급' : ''), sub: '남은 것: ' + room.join(', ') + '세트', bubble: upNext ? nextName + '까지 한 걸음' : '이번 주 채우면 +1점' };
    return { tone: 'good', big: '+' + (st.cur.delta || 1) + '점', unit: '이번 주 확보' + (upNext ? ', ' + nextName + ' 승급 예정' : ''), sub: st.cur.growth ? '기록을 깨서 성장 보너스도 받았다' : '벤치, 스쿌트, 루마니안 중 하나 e1RM 기록을 깨면 +1점 더', bubble: '이번 주 잘하고 있다' };
  }
  function arcSvg(rate) {
    // 식단멱살 홈과 같은 아치 게이지. rate 0~1
    const r = 120, cx = 150, cy = 150, a0 = Math.PI * 1.1, a1 = Math.PI * -0.1;
    const pt = (a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    const d = 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A' + r + ' ' + r + ' 0 1 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
    const len = r * (a0 - a1);
    const f = Math.max(0, Math.min(1, rate));
    return '<svg class="arc" viewBox="0 0 300 190" aria-hidden="true"><path d="' + d + '" class="arc-t"/><path d="' + d + '" class="arc-f" stroke-dasharray="' + (len * f).toFixed(1) + ' ' + len.toFixed(1) + '"/></svg>';
  }
  const SWEAT = '<svg class="sweat" viewBox="0 0 120 60" aria-hidden="true"><path d="M14 8c4 7 7 11 7 15a7 7 0 0 1-14 0c0-4 3-8 7-15z"/><path d="M104 2c3 6 6 9 6 13a6 6 0 0 1-12 0c0-4 3-7 6-13z"/><path d="M92 30c3 5 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11z"/></svg>';
  function weekStripHtml(today) {
    const mon = core.mondayOf(today);
    let h = '<div class="week">';
    for (let i = 0; i < 7; i++) {
      const d = core.addDays(mon, i), w = S.workouts.find((x) => x.date === d);
      const kind = isLiftDay(w) ? 'lift' : w && (w.futsal || w.cardio || (w.exercises || []).length) ? 'cardio' : '';
      h += '<div class="day' + (d === today ? ' on' : '') + (d > today ? ' fut' : '') + '"><span class="dw">' + DOW[(i + 1) % 7] + '</span><span class="dd num">' + (+d.slice(8, 10)) + '</span><i class="dot ' + kind + '"></i></div>';
    }
    return h + '</div>';
  }
  function heroHtml(st, today) {
    const lv = st.level, name = LEVELS[lv - 1], c = coachOf(st);
    const g = st.gauge, sum = KEY3.reduce((a, p) => a + Math.min(10, g[p] || 0), 0);
    const mon = core.mondayOf(today);
    const days = S.workouts.filter((w) => w.date >= mon && w.date <= today && isLiftDay(w)).length;
    const fut = core.weekFutsal(S.workouts, mon);
    const trained = isLiftDay(S.workouts.find((x) => x.date === today));
    const nextAt = core.THRESHOLDS[lv];
    let h = '<div class="hero"><div class="between"><span class="hero-title">나의 몸</span><div class="chips"><span class="chip num">이번 주 ' + days + '일</span><span class="chip num">풋살 ' + fut + '/2</span></div></div>';
    h += '<div class="stage"><div class="scoreball"><b class="num">' + st.base + '</b><span>점</span></div>' + arcSvg(sum / 30);
    h += '<img class="char' + (trained ? ' pump' : '') + '" src="img/char/W' + lv + '.webp" alt="' + esc(name) + '" width="150" height="220">' + (trained ? SWEAT : '') + '</div>';
    h += '<div class="bubble">' + esc(trained ? '오늘 펌핑 됐다' : c.bubble) + '</div>';
    h += '<div class="lvname">' + esc(name) + '</div>';
    h += '<div class="hero-big ' + c.tone + '"><b class="num">' + esc(c.big) + '</b> ' + esc(c.unit) + '</div>';
    h += '<div class="hero-sub">' + esc(c.sub) + '</div>';
    h += '<div class="ladder">' + LEVELS.map((n, i) => '<div class="step' + (i + 1 < lv ? ' past' : i + 1 === lv ? ' on' : '') + '"><i></i><span>' + esc(n) + '</span></div>').join('') + '</div>';
    h += '<div class="between hero-foot"><span class="small">' + (nextAt === undefined ? '몸짱이다. 나쁜 주만 피하면 된다' : esc(LEVELS[lv]) + '까지 <b class="num">' + (nextAt - st.base) + '점</b>') + '</span>' + restBtnHtml(mon) + '</div></div>';
    return h;
  }
  function restBtnHtml(mon) {
    const on = S.rest.includes(mon);
    if (on) return '<button class="chipbtn on" data-act="rest">쉴 풀기</button>';
    const recent = S.rest.some((m) => m < mon && m >= core.addDays(mon, -21));
    return recent ? '<span class="xs muted">쉴은 4주에 1번</span>' : '<button class="chipbtn" data-act="rest">이번 주 쉴</button>';
  }
  async function toggleRest() {
    const mon = core.mondayOf(core.todayKST());
    if (S.rest.includes(mon)) { S.rest = S.rest.filter((m) => m !== mon); toast('쉴을 풀었다. 이번 주도 점수에 들어간다'); }
    else { S.rest = [...S.rest, mon].sort(); toast('이번 주는 쉴으로 둔다. 점수는 그대로다'); }
    await store.setSetting('restWeeks', S.rest);
    render();
  }
  function recentHtml() {
    const list = S.workouts.filter(isLiftDay).slice(-3).reverse();
    if (!list.length) return '';
    let h = '<div class="card"><h2>최근 운동</h2>';
    for (const w of list) {
      const exs = w.exercises.filter((e) => !core.isCardioExercise(e.name, e.sets));
      const sets = exs.reduce((a, e) => a + e.sets.filter((s) => s.reps > 0).length, 0);
      const vol = exs.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.kg || 0) * (s.reps || 0), 0), 0);
      h += '<div class="rw"><div class="rw-d"><b class="num">' + (+w.date.slice(8, 10)) + '</b><span>' + esc(dowOf(w.date)) + '</span></div><div class="grow"><div class="rw-n">' + esc(exs.slice(0, 3).map((e) => e.name).join(', ') + (exs.length > 3 ? ' 외 ' + (exs.length - 3) : '')) + '</div><div class="small muted num">' + mdLabel(w.date) + ', ' + sets + '세트' + (vol ? ', 볼륨 ' + core.fmtInt(Math.round(vol)) + 'kg' : '') + '</div></div></div>';
    }
    return h + '</div>';
  }
  function homeHtml() {
    const today = core.todayKST(), monday = core.mondayOf(today), sunday = core.addDays(monday, 6);
    const st = scoreState();
    const g = st.gauge;
    const sh = (g['어깨'] || 0) + (g['후면어깨'] || 0);
    let h = '<div class="top"><h1>' + esc(mdLabel(today)) + ' (' + esc(dowOf(today)) + ')</h1><button class="iconbtn" data-act="settings" aria-label="설정">' + ICON.gear + '</button></div>';
    h += weekStripHtml(today);
    const failed = S.outbox.filter((o) => o.state !== 'diff'), diffs = S.outbox.filter((o) => o.state === 'diff');
    if (failed.length) h += '<div class="card soft"><div class="between"><span class="small">노션에 못 보낸 기록 ' + failed.length + '건</span><button class="btn sm sub" style="width:auto;padding:0 16px" data-act="flush">다시 보내기</button></div></div>';
    for (const d of diffs) h += '<div class="card soft"><div class="between"><span class="small">' + esc(mdLabel(d.date)) + ' 기록이 노션과 다르다</span><button class="btn sm sub" style="width:auto;padding:0 16px" data-act="opendiff" data-date="' + esc(d.date) + '">대조하기</button></div></div>';
    if (!S.workouts.length) h += '<div class="card soft"><p class="small" style="margin:0">' + (S.syncing ? '노션에서 지난 기록을 가져오는 중이다.' : S.configured ? '아직 기록이 없다. 기록 탭에서 Hevy 글을 붙여 넣는다.' : '설정에서 앱 키를 넣으면 노션 기록을 알아서 가져온다.') + '</p></div>';
    h += heroHtml(st, today);
    h += '<div class="card"><div class="between"><h2 style="margin:0">이번 주 본세트</h2><span class="small muted num">' + esc(mdLabel(monday) + ' ~ ' + mdLabel(sunday)) + '</span></div>';
    h += barHtml('하체', g['하체'] || 0, 'key') + barHtml('가슴', g['가슴'] || 0, 'key') + barHtml('등', g['등'] || 0, 'key');
    h += '<div style="height:4px"></div>' + barHtml('어깨', sh, 'plain') + barHtml('팔', g['팔'] || 0, 'plain') + barHtml('복근', g['복근'] || 0, 'plain');
    h += '<p class="xs muted" style="margin:12px 0 0">하체, 가슴, 등은 주 10세트가 목표다. 어깨, 팔, 복근은 점수에 들어가지 않는다.</p></div>';
    h += recentHtml();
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
    let h = '<div class="top"><h1>리포트</h1></div>' + scoreChartHtml() + setsChartHtml(rows.slice().reverse()) + e1rmChartHtml() + '<div class="card"><h2>부위별 본세트 표</h2><table class="tbl"><thead><tr><th>주(월요일)</th><th>하체</th><th>가슴</th><th>등</th><th>어깨</th><th>팔</th><th>복근</th></tr></thead><tbody>';
    for (const r of rows) h += '<tr><td class="num">' + esc(r.m.slice(5).replace('-', '/')) + '</td>' + cell(r.g['하체'] || 0, 1) + cell(r.g['가슴'] || 0, 1) + cell(r.g['등'] || 0, 1) + cell(r.sh) + cell(r.g['팔'] || 0) + cell(r.g['복근'] || 0) + '</tr>';
    h += '</tbody></table><p class="xs muted" style="margin:12px 0 0">본세트는 그 종목 그날 최고 무게의 90% 미만인 앞쪽 세트(워밍업)를 뺀 수다.</p></div>';
    return h;
  }
  // 차트: 폭 340 기준 SVG. 글자는 12px
  const CW = 340;
  const mmdd = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10));
  function scoreChartHtml() {
    const st = scoreState(), sc = st.scores;
    if (!sc.length) return '';
    const H = 200, L = 52, R = 12, T = 12, B = 24, maxY = Math.max(16, ...sc.map((s) => s.score + 1)); // 몸짱(15점) 선까지 늘 보인다
    const x = (i) => L + (sc.length === 1 ? 0 : (i * (CW - L - R)) / (sc.length - 1));
    const y = (v) => T + (H - T - B) * (1 - v / maxY);
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="주간 점수 흐름">';
    // 등급 선과 이름. 글자가 격치면(14px 안) 아래 이름은 뺀다
    let lastY = Infinity;
    core.THRESHOLDS.forEach((t, i) => {
      if (t > maxY) return;
      const ty = y(t);
      s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + ty.toFixed(1) + '" y2="' + ty.toFixed(1) + '" class="grid"/>';
      const next = core.THRESHOLDS[i + 1];
      if (next !== undefined && next <= maxY && ty - y(next) < 14) return;
      if (lastY - ty < 14) return;
      s += '<text x="' + (L - 6) + '" y="' + (ty + 4).toFixed(1) + '" class="lab" text-anchor="end">' + LEVELS[i] + '</text>';
      lastY = ty;
    });
    let d = '';
    sc.forEach((p, i) => { const px = x(i).toFixed(1), py = y(p.score).toFixed(1); d += (i ? ' H' + px + ' V' + py : 'M' + px + ' ' + py); });
    s += '<path d="' + d + '" class="ln"/>';
    sc.forEach((p, i) => { const last = i === sc.length - 1; s += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.score).toFixed(1) + '" r="' + (last ? 5 : 3) + '" class="' + (last ? 'pt now' : 'pt') + '"/>'; });
    [0, Math.floor((sc.length - 1) / 2), sc.length - 1].filter((v, i, a) => a.indexOf(v) === i).forEach((i) => { s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="' + (i === 0 ? 'start' : i === sc.length - 1 ? 'end' : 'middle') + '">' + mmdd(sc[i].monday) + '</text>'; });
    s += '</svg>';
    const cur = sc[sc.length - 1];
    return '<div class="card"><div class="between"><h2 style="margin:0">몸 등급 흐름</h2><span class="small muted">' + esc(LEVELS[st.level - 1]) + ' <b class="num" style="color:var(--ink)">' + st.base + '점</b></span></div>' + s + '<p class="xs muted" style="margin:8px 0 0">마지막 점은 이번 주가 지금 끝난다면 ' + cur.score + '점(' + (cur.delta > 0 ? '+' + cur.delta : cur.delta < 0 ? String(cur.delta) : '변동 없음') + ')이다. 점수는 9월 28일 주부터 쌔는다.</p></div>';
  }
  function setsChartHtml(rows) {
    const H = 170, L = 24, R = 8, T = 12, B = 24, maxY = Math.max(12, ...rows.map((r) => Math.max(r.g['하체'] || 0, r.g['가슴'] || 0, r.g['등'] || 0)));
    const y = (v) => T + (H - T - B) * (1 - v / maxY);
    const gw = (CW - L - R) / rows.length, bw = Math.min(10, (gw - 6) / 3);
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 8주 하체, 가슴, 등 본세트">';
    s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(10).toFixed(1) + '" y2="' + y(10).toFixed(1) + '" class="goal"/><text x="' + (L - 4) + '" y="' + (y(10) + 4).toFixed(1) + '" class="lab" text-anchor="end">10</text>';
    rows.forEach((r, i) => {
      KEY3.forEach((p, k) => {
        const v = r.g[p] || 0, bx = L + i * gw + (gw - bw * 3 - 4) / 2 + k * (bw + 2);
        s += '<rect x="' + bx.toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, H - B - y(v)).toFixed(1) + '" rx="2" class="b' + k + (v < 3 ? ' low' : '') + '"/>';
      });
      if (i % 2 === 1 || i === rows.length - 1) s += '<text x="' + (L + i * gw + gw / 2).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="middle">' + mmdd(r.m) + '</text>';
    });
    s += '</svg>';
    return '<div class="card"><h2>최근 8주 본세트</h2><div class="legend"><span><i class="b0"></i>하체</span><span><i class="b1"></i>가슴</span><span><i class="b2"></i>등</span><span class="muted">점선 10세트 목표</span></div>' + s + '</div>';
  }
  function e1rmChartHtml() {
    const thisMon = core.mondayOf(core.todayKST());
    const mondays = [];
    for (let i = 15; i >= 0; i--) mondays.push(core.addDays(thisMon, -7 * i));
    const bests = mondays.map((m) => core.weekBest(S.workouts, m));
    const keys = [['벤치', '벤치프레스'], ['스쿌트', '스쿌트'], ['루마니안', '루마니안']];
    const vals = bests.flatMap((b) => keys.map(([k]) => b[k]).filter((v) => v > 0));
    if (!vals.length) return '';
    const H = 170, L = 32, R = 8, T = 12, B = 24, lo = Math.floor(Math.min(...vals) / 10) * 10, hi = Math.ceil(Math.max(...vals) / 10) * 10 || lo + 10;
    const x = (i) => L + (i * (CW - L - R)) / (mondays.length - 1);
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / Math.max(10, hi - lo));
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 16주 추정 1RM">';
    [lo, hi].forEach((v) => { s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="grid"/><text x="' + (L - 4) + '" y="' + (y(v) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + v + '</text>'; });
    const legend = [];
    keys.forEach(([k, label], ki) => {
      const pts = bests.map((b, i) => (b[k] > 0 ? [x(i), y(b[k]), b[k]] : null)).filter(Boolean);
      if (!pts.length) return;
      s += '<path d="' + pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ') + '" class="e' + ki + '"/>';
      pts.forEach((p) => { s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" class="e' + ki + ' dotc"/>'; });
      legend.push('<span><i class="e' + ki + '"></i>' + label + ' <b class="num">' + Math.round(pts[pts.length - 1][2]) + 'kg</b></span>');
    });
    [0, 8, 15].forEach((i) => { s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="' + (i === 0 ? 'start' : i === 15 ? 'end' : 'middle') + '">' + mmdd(mondays[i]) + '</text>'; });
    s += '</svg>';
    return '<div class="card"><h2>추정 1RM (주별 최고)</h2><div class="legend">' + legend.join('') + '</div>' + s + '<p class="xs muted" style="margin:8px 0 0">3~12회 세트로 계산한다(무게 × (1 + 횟수/30)). 성장 보너스는 이 값이 지난 4주 최고를 넘을 때다.</p></div>';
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
    if (S.configured) { refreshGoals(); autoSync(); }
    $('#cfgKey').value = '';
    render();
  }
  async function refreshGoals() {
    try { S.goals = await api.goals(); await store.setSetting('goals', S.goals); } catch (e) { /* 다음에 */ }
  }
  // 노션 기록을 폰에 넣는다. 폰에서 직접 저장한 날(붙여넣기, 빠른 입력)은 건드리지 않는다.
  // 세트도 유산소도 풋살도 없는 행(휴식, 부상, 감기)은 운동한 날로 넣지 않는다.
  async function importRecords(from, quiet) {
    const out = $('#importOut');
    if (!S.configured) { S.importMsg = '앱 키부터 저장한다'; if (out) out.textContent = S.importMsg; return; }
    if (!quiet) { S.importMsg = '가져오는 중'; if (out) out.textContent = S.importMsg; }
    try {
      const recs = await api.records(from || '2026-01-01');
      let n = 0, skip = 0, empty = 0;
      for (const r of recs) {
        const local = S.workouts.find((x) => x.date === r.date);
        if (local && local.source !== 'notion') { skip++; continue; }
        const c0 = r.cardio || {};
        if (!Object.keys(r.sets || {}).length && !c0.min && !c0.km && !(r.types || []).includes('풋살')) {
          empty++;
          if (local) { await store.del('workouts', r.date); S.workouts = S.workouts.filter((x) => x.date !== r.date); }
          continue;
        }
        const exercises = Object.entries(r.sets || {}).map(([name, sets]) => ({ name, note: '', sets: sets.map(([kg, reps]) => ({ kg: kg || null, reps, sec: null, km: null, type: 'n' })) }));
        const c = r.cardio || {};
        const w = { date: r.date, time: r.time || '', title: '노션 기록', note: '', hevyUrl: '', exercises, cardio: (c.min || c.km) ? { min: c.min || 0, sec: 0, km: c.km || 0, steps: 0 } : null, futsal: (r.types || []).includes('풋살'), source: 'notion', from: r.from || '' };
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
      S.importMsg = n + '일 가져왔다' + (skip ? ', 폰 기록이 있는 ' + skip + '일은 그대로 뒀다' : '') + (empty ? ', 쉴었던 날 ' + empty + '일은 빼다' : '') + '. 운동 목표 ' + S.goals.length + '개' + (learned ? ', 이름 짝 ' + learned + '개 배움' : '');
      await store.setSetting('lastSync', Date.now());
    } catch (e) { S.importMsg = '가져오지 못했다: ' + e.message; }
    const o2 = $('#importOut'); if (o2) o2.textContent = S.importMsg;
  }
  // 앱을 열 때: 처음이면 올해 기록 전부, 아니면 최근 3주를 노션에서 다시 읽는다(노션 AI 로 넣은 날도 홈에 뜨게)
  const IMPORT_VER = 2;
  async function autoSync() {
    if (!S.configured || S.syncing) return;
    // 읽는 방식이 바뀌면(IMPORT_VER) 한 번은 올해 기록을 전부 다시 읽는다. 2: 옛 세부 기록, 메인 숫자, 빈 행 빼기
    const ver = await store.getSetting('importVer', 0);
    const first = !S.workouts.some((w) => w.source === 'notion') || ver < IMPORT_VER;
    S.syncing = true; if (first && S.tab !== 'rec') render();
    try {
      await importRecords(first ? '2026-01-01' : core.addDays(core.mondayOf(core.todayKST()), -21), true);
      if (first && !/못했다/.test(S.importMsg || '')) await store.setSetting('importVer', IMPORT_VER);
    } finally { S.syncing = false; if (!S.sheet && S.tab !== 'rec') render(); } // 기록 탭에서 쓰는 중이면 화면을 다시 그리지 않는다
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
      else if (act === 'import') await importRecords('2026-01-01');
      else if (act === 'rest') await toggleRest();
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
      autoSync();
    }
  }
  init().catch((e) => { const t = $('#toast'); if (t) { t.textContent = '시작하지 못했다: ' + e.message; t.hidden = false; } });
  WM.app = { state: S, render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
