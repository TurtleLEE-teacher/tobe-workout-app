/* 운동멱살 app.js: 앱 뼈대(상태, 아래 바 5개, 홈, 리포트, 점수 계산 시트, 저장 흐름, 노션 연결).
 * 1단계: 붙여넣기, 노션 대조 저장. 2단계 앞당김(2026-12-17): 홈 캐릭터 카드, 리포트 차트, 쉼, 열 때 자동 가져오기.
 * v2(2026-12-18): 주간 100점(부위 볼륨 60, 꾸준함 20, 성장 10, 균형 10), 몸 등급은 지난 두 주 평균.
 * 0.5.0(2026-12-22): 식단멱살 틀 이식. 홈(연속 칩, 공유, 부위 타일, 자주 하는 종목, 알림 줄, 체중 줄), 리포트(지난주 성적표, 접는 묶음), 움직임(motion.js), 화면 색, 되돌리기 토스트.
 *   알림(notify.js), 공유 그림(share.js), 체중(body.js)도 WM.ui 를 쓴다.
 * 기록(rec.js), 캘린더(cal.js), 마이(my.js)는 따로 두고 WM.ui 로 이 파일의 도구를 쓴다. */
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
  const svg = (d, extra) => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (extra || '') + '>' + d + '</svg>';

  const ICON = {
    home: svg('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
    cal: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>', ' stroke-width="2.6"'),
    report: svg('<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>'),
    my: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    left: svg('<path d="M15 5l-7 7 7 7"/>'),
    right: svg('<path d="M9 5l7 7-7 7"/>'),
    check: svg('<path d="M5 12l5 5 9-10"/>', ' stroke-width="3"'),
    // 마이 목록 아이콘(식단멱살 icons.js 와 같은 선 아이콘)
    target: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>'),
    scale: svg('<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M8 9a5 5 0 0 1 8 0l-3 3"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
    pen: svg('<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>'),
    aid: svg('<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5h6v2M12 10.5v6M9 13.5h6"/>'),
    download: svg('<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>'),
    upload: svg('<path d="M12 20V9M7 14l5-5 5 5M4 4h16"/>'),
    notion: svg('<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M9 16.5v-9l6 9v-9"/>'),
    shield: svg('<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
    camera: svg('<path d="M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
    image: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 18l5-5 3.5 3.5L16 13l4.5 4.5"/>'),
    trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    // 0.5.0 (식단멱살 icons.js 와 같은 선 아이콘)
    down: svg('<path d="M6 9l6 6 6-6"/>'),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    flame: svg('<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.5 3 2.5 3-1-3-1-5 0-8z"/>'),
    share: svg('<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.4 13.3l7.2 4.2M15.6 6.5l-7.2 4.2"/>'),
    palette: svg('<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.4-2l-.4-1a1.5 1.5 0 0 1 1.4-2H17a4 4 0 0 0 4-4c0-5-4-9-9-9z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>'),
    book: svg('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/><path d="M9 8h6"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>'),
    dumbbell: svg('<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/>'),
    spark: svg('<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z"/>'),
  };
  // 목록 아이콘 타일 색(식단멱살 마이와 같은 묶음). my.js, body.js, notify.js 도 쓴다
  const TILE = {
    pri: ['var(--pri-l)', 'var(--pri-d)'], orange: ['#fff5e0', '#c47f00'], purple: ['#f0ecff', '#6b47ff'], blue: ['#e8f1ff', '#2563eb'],
    green: ['#eafaf1', '#10b26c'], pink: ['#fff0f5', '#e0457b'], gray: ['#f2f4f6', '#4e5968'], ink: ['var(--line2)', 'var(--ink)'],
  };
  const lic = (ic, t) => '<span class="lic" style="background:' + TILE[t][0] + ';color:' + TILE[t][1] + '">' + ICON[ic] + '</span>';
  // 화면 색(식단멱살 테마와 같은 방식: CSS 변수만 바꾼다). 대표 색, 눌린 색, 연한 바탕, 차트 중간색, 나의 몸 카드 3단 그라데이션
  const THEMES = {
    blue: { n: '파랑', pri: '#2f6bff', d: '#1f4fd1', l: '#e4ecff', m: '#8fb0ff', h: ['#f4f8ff', '#dde8ff', '#c3d6ff'] },
    green: { n: '초록', pri: '#0f9f6e', d: '#0b7a55', l: '#ddf4ea', m: '#7fd0b0', h: ['#f2fbf7', '#d8f3e8', '#b6e7d2'] },
    purple: { n: '보라', pri: '#6b47ff', d: '#5230e0', l: '#ece7ff', m: '#b3a1ff', h: ['#f6f3ff', '#e6deff', '#d0c2ff'] },
    coral: { n: '코랄', pri: '#f0525a', d: '#cc363e', l: '#ffe6e7', m: '#ff9ea2', h: ['#fff5f4', '#ffe1df', '#ffc8c5'] },
    ink: { n: '차콜', pri: '#333d4b', d: '#191f28', l: '#e5e8eb', m: '#8b95a1', h: ['#f7f8fa', '#e9ecef', '#d3d8de'] },
  };
  function applyTheme() {
    const th = THEMES[S.theme] || THEMES.blue, st = doc.documentElement.style;
    [['--pri', th.pri], ['--pri-d', th.d], ['--pri-l', th.l], ['--pri-m', th.m], ['--hero-a', th.h[0]], ['--hero-b', th.h[1]], ['--hero-c', th.h[2]]].forEach(([k, v]) => st.setProperty(k, v));
  }

  const PROF0 = { sex: 'm', costume: 't', parts: ['하체', '가슴', '등'], sets: 10, days: 3, rest: 90, lb: 'auto' };
  const S = {
    tab: 'home', mode: 'session',
    workouts: [], aliases: {}, parts: {}, goals: [], outbox: [], configured: false, linkMode: '', ai: false, link: null, linkUi: '', linkDbs: null,
    paste: { raw: '', parsed: null, date: '', time: '', note: '', dateTouched: false, ignoreBad: false },
    extras: { futsal: false, km: '', min: '', steps: '' },
    sheet: null, sheetData: null, busy: false, importMsg: '', healthMsg: '', apiBase: '',
    rest: [], syncing: false, prof: { ...PROF0 }, routines: [], myEx: [], dataVer: 0, units: {}, injuries: [],
    cal: { month: '', sel: '' }, sheetBack: null, update: null,
    // 0.9.0: 요일 계획(plan.js). plan 은 매주 계획, planWk 는 주마다 옮긴 것과 건너뛴 것
    plan: null, planWk: {}, planRows: null, planMon: '', planOpen: null, planEd: 1, planScope: 'all',
    // 0.5.0: 체중, 알림, 화면 색, 리포트 접기 상태, 본 성적표, 알림 줄 숨김
    weights: [], notify: { on: false, days: [1, 3, 5], time: '19:00', weekly: true, idle: true }, theme: 'blue', rpOpen: {}, rpSeen: '', hide: {}, shareHide: false,
    // 0.6.0: 노션 동기화 버튼(마지막으로 맞춘 시각, 실패 이유, 아직 노션에 안 보낸 폰 기록 수)
    lastSync: 0, syncErr: '', phoneOnly: 0,
  };
  // 캐릭터 그림: img/char/{성별}{등급}{옷}.webp. 아직 없는 묶음은 남자 기본 티로 보인다
  const CHAR_READY = { mt: true, mw: true, ft: true, fw: true }; // 24장 모두 있음(2026-12-18)
  const charSrc = (lv) => { const k = S.prof.sex + S.prof.costume; const [s, c] = CHAR_READY[k] ? [S.prof.sex, S.prof.costume] : ['m', 't']; return 'img/char/' + s + lv + c + '.webp'; };
  // 점수 신호등(식단멱살과 같다): 90 초록, 80 연두, 70 노랑, 60 주황, 60 미만 빨강
  const signal = (v) => (v >= 90 ? 'good' : v >= 80 ? 'lgood' : v >= 70 ? 'mid' : v >= 60 ? 'orng' : 'bad');

  // ---------- 불러오기 ----------
  async function loadAll() {
    S.workouts = (await store.all('workouts')).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    S.myEx = await store.getSetting('myEx', []);
    // 예전 이름(랫풀다운(케이블), Lat Pulldown 등)을 사전 이름 하나로 묶는다. 바뀐 날만 다시 저장한다
    for (const w of S.workouts) {
      const fixed = canonExercises(w.exercises);
      if (fixed !== w.exercises) { w.exercises = fixed; await store.put('workouts', w); }
    }
    S.aliases = await store.dict('aliases');
    S.parts = await store.dict('parts');
    S.outbox = (await store.all('outbox')).sort((a, b) => (a.date < b.date ? -1 : 1));
    S.goals = await store.getSetting('goals', []);
    S.rest = await store.getSetting('restWeeks', []);
    S.apiBase = await store.getSetting('apiBase', '');
    S.prof = { ...PROF0, ...(await store.getSetting('profile', {})) };
    S.routines = await store.getSetting('routines', []);
    S.units = await store.getSetting('units', {});
    S.injuries = await store.getSetting('injuries', []);
    S.weights = (await store.getSetting('weights', [])).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    S.notify = { ...S.notify, ...(await store.getSetting('notify', {})) };
    S.theme = await store.getSetting('theme', 'blue');
    S.rpOpen = await store.getSetting('rpOpen', {});
    S.rpSeen = await store.getSetting('rpSeen', '');
    S.hide = await store.getSetting('hide', {});
    S.shareHide = await store.getSetting('shareHide', false);
    S.lastSync = await store.getSetting('lastSync', 0);
    S.aiMs = await store.getSetting('aiMs', {});
    await loadLink();
    await moveNames();
    await linkGoals();
    await countPhoneOnly();
    if (WM.mods.plan) await WM.mods.plan.load();
    applyTheme();
    touch();
  }
  // 노션 연결 상태. mode: key(운영자 연결 키), token(내 노션으로 로그인), 빈 글자(연결 안 함). AI 읽기는 key 일 때만 된다
  async function loadLink() {
    S.linkMode = await api.mode(); S.configured = !!S.linkMode; S.ai = S.linkMode === 'key';
    const l = S.linkMode === 'token' ? await WM.link.get() : null;
    S.link = l ? { ws: l.ws || '', dbName: l.dbName || '', dbUrl: l.dbUrl || '' } : null;
  }
  // 0.6.0 에서 종목 이름을 헤비 표기로 바꿨다. 이름으로 저장해 둔 설정(루틴, 무게 단위, 고른 부위)도 새 이름으로 옮긴다. 이미 옮겼으면 아무것도 안 한다
  async function moveNames() {
    let ch = false;
    for (const r of S.routines) for (const e of r.exs || []) { const c = canonName(e.name); if (c !== e.name) { e.name = c; ch = true; } }
    if (ch) await store.setSetting('routines', S.routines);
    const u = { ...S.units }; ch = false;
    for (const [o, n] of (WM.exdb && WM.exdb.OLD) || []) { const a = core.exKey(o), b = core.exKey(n); if (a !== b && u[a] && !u[b]) { u[b] = u[a]; delete u[a]; ch = true; } }
    if (ch) { S.units = u; await store.setSetting('units', u); }
    for (const k of Object.keys(S.parts)) { const c = canonName(k); if (c !== k && !S.parts[c]) { S.parts[c] = S.parts[k]; await store.setDict('parts', c, S.parts[k]); } }
  }
  // 화면은 사전 이름을 쓴다. 사전 이름이 노션 운동 목표와 이어지게 짝을 더한다(풀 업 → 턱걸이. 노션 목표 이름은 그대로)
  async function linkGoals() {
    let n = 0;
    for (const g of S.goals || []) {
      const c = canonName(g);
      if (!c || c === g || Object.prototype.hasOwnProperty.call(S.aliases, c) || S.goals.includes(c)) continue;
      if (core.matchGoal(c, S.goals, null).name === g) continue;
      S.aliases[c] = g; await store.setDict('aliases', c, g); n++;
    }
    return n;
  }
  const sortWorkouts = () => S.workouts.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  function touch() { S.dataVer++; unitMemo.clear(); }

  // ---------- 종목 이름 하나로 (화면, 점수용. 노션에는 src 원래 이름이 간다) ----------
  function canonName(n) {
    const raw = String(n || '');
    if (!raw || (S.myEx || []).some((x) => x.n === raw) || !WM.exdb || !WM.exdb.canon) return raw;
    let t = core.tidyName(raw);
    if (!t || core.isJunkName(t)) t = raw;
    return WM.exdb.canon(t) || raw;
  }
  // 바뀐 것이 없으면 같은 배열을 돌려준다. 같은 날 같은 종목으로 모이면 세트를 잇는다
  function canonExercises(exs) {
    if (!Array.isArray(exs) || !exs.length) return exs;
    let changed = false;
    const out = [];
    for (const ex of exs) {
      if (!ex) continue;
      const c = canonName(ex.name);
      if (c !== ex.name) changed = true;
      const same = out.find((x) => x.name === c);
      if (same) { same.sets = (same.sets || []).concat(ex.sets || []); changed = true; continue; }
      out.push(c !== ex.name ? { ...ex, name: c, src: ex.src || ex.name } : ex);
    }
    return changed ? out : exs;
  }
  // 무게 단위: 종목별로 고른 것 > 항상 kg 설정 > 기록이 대부분 파운드 핀이면 lb
  const unitMemo = new Map();
  function unitFor(name) {
    const k = core.exKey(name);
    if (S.units && S.units[k]) return S.units[k];
    if (S.prof.lb === 'kg') return 'kg';
    if (!unitMemo.has(k)) unitMemo.set(k, core.unitOf(name, S.workouts));
    return unitMemo.get(k);
  }
  const wTxt = (kg, u) => (u === 'lb' ? core.toLb(kg) + 'lb' : core.fmtKg(kg) + 'kg');
  const wNum = (kg, u) => (u === 'lb' ? core.toLb(kg) : core.round1(kg));

  // ---------- 작은 도구 ----------
  let toastTimer = null, toastFn = null;
  // act = { label, fn } 이면 오른쪽에 버튼(식단멱살 「되돌리기」 알림과 같다)
  function toast(msg, ms, act) {
    const t = $('#toast');
    toastFn = act && act.fn ? act.fn : null;
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (toastFn ? '<button class="toast-act" data-act="toastact">' + esc(act.label || '되돌리기') + '</button>' : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; toastFn = null; }, ms || (toastFn ? 6000 : 3600));
  }
  async function toastAct() { const fn = toastFn; toastFn = null; $('#toast').hidden = true; if (fn) await fn(); }
  // ---------- 앱 업데이트 안내 (식단멱살과 같은 방식) ----------
  // APK 로 설치한 앱만 본다. 서버 /app/latest 의 versionCode 가 내 빌드 번호보다 크면 홈 맨 위에 「새 버전」 카드를 띄운다.
  // Play 에서 받은 앱(AAB)에는 channel.json {"channel":"play"} 이 들어 있다. 서명이 달라 APK 덮어 설치가 안 되므로 카드를 끄고 Play 가 업데이트한다.
  // 운영 Worker 주소는 api.js 한 곳에만 둔다
  const APP_BASE = WM.api.APP_BASE;
  const PLAY_PAGE = 'https://play.google.com/store/apps/details?id=kr.turtlelee.tobeworkout';
  let appChannel = null, updChecked = 0, appInfoMemo = null;
  async function getChannel() {
    if (appChannel !== null) return appChannel;
    try { const r = await fetch('channel.json', { cache: 'no-store' }); appChannel = r.ok ? ((await r.json()).channel || '') : ''; } catch (e) { appChannel = ''; }
    return appChannel;
  }
  async function appInfo() { if (!appInfoMemo && WM.native && WM.native.appInfo) appInfoMemo = await WM.native.appInfo(); return appInfoMemo; }
  async function checkUpdate(force) {
    if (!(WM.native && WM.native.isNative()) && !root.__fakeBuild) return null;
    if ((await getChannel()) === 'play') { S.update = null; return null; }
    if (!force && Date.now() - updChecked < 6 * 3600e3) return S.update;
    updChecked = Date.now();
    try {
      const b = root.__fakeBuild || ((await appInfo()) || {}).build || 0;
      const j = await fetch(APP_BASE + '/app/latest', { cache: 'no-store' }).then((r) => r.json());
      const had = !!S.update;
      S.update = j && j.versionCode > b ? j : null;
      if (!!S.update !== had && S.tab === 'home' && !S.sheet) render();
      return S.update;
    } catch (e) { return S.update; }
  }
  function updCardHtml() {
    const u = S.update;
    if (!u) return '';
    return '<div class="card upd"><span class="lic" style="background:var(--pri-l);color:var(--pri-d)">' + ICON.download + '</span><span class="grow"><b>새 버전 ' + esc(u.versionName) + '이 나왔어요</b><span class="xs muted">받아서 설치해도 기록은 그대로 남아요</span></span><button class="btn sm" data-act="update">업데이트</button></div>';
  }
  async function startUpdate() {
    if ((await getChannel()) === 'play') { if (WM.native) WM.native.openUrl(PLAY_PAGE); return; }
    if (WM.native) WM.native.openUrl(APP_BASE + '/app/apk');
    toast('내려받기가 끝나면 알림을 눌러 설치해 주세요', 4500);
  }

  // name 을 주면 그 종목 단위(kg, lb)로 보인다
  const setsLine = (sets, name) => { const u = name ? unitFor(name) : 'kg'; return (sets || []).map((s) => {
    if (s.km || (s.sec && !s.reps)) return [s.km ? s.km + 'km' : '', s.sec ? (s.sec < 120 && !s.km ? s.sec + '초' : core.round1(s.sec / 60) + '분') : ''].filter(Boolean).join(' ');
    return (s.kg ? wTxt(s.kg, u) + '×' : '맨몸×') + (s.reps || 0) + (s.type === 'w' ? '(W)' : s.type && s.type !== 'n' ? '(' + s.type.toUpperCase() + ')' : '');
  }).join(', '); };
  const optsHtml = (list, sel) => list.map((o) => '<option value="' + esc(o) + '"' + (o === sel ? ' selected' : '') + '>' + esc(o) + '</option>').join('');
  // 부위 사전: 기본 종목 사전 위에 사용자가 고른 부위를 얹는다
  const partDict = () => Object.assign({}, (WM.exdb && WM.exdb.PARTS) || {}, S.parts);
  const isLiftDay = (w) => !!w && (w.exercises || []).some((e) => !core.isCardioExercise(e.name, e.sets) && (e.sets || []).some((s) => s.reps > 0));

  // ---------- 점수 ----------
  const scoreOpt = () => ({ parts: S.prof.parts, sets: S.prof.sets, days: S.prof.days, userDict: partDict(), injuries: S.injuries });
  function historyMondays() {
    const thisMon = core.mondayOf(core.todayKST());
    let from = core.addDays(thisMon, -7 * 15);
    const first = S.workouts.length ? core.mondayOf(S.workouts[0].date) : thisMon;
    if (first > from) from = first;
    const out = [];
    for (let m = from; m <= thisMon; m = core.addDays(m, 7)) out.push(m);
    return out;
  }
  let histCache = null, histKey = '';
  // 지난 15주와 이번 주의 주간 점수, 그 주에 보이는 등급. 마지막이 이번 주(진행 중)
  function history() {
    const key = [S.dataVer, S.workouts.length, JSON.stringify(S.prof), S.rest.join(','), JSON.stringify(S.injuries), Object.keys(S.parts).length, core.todayKST()].join('|');
    if (histCache && key === histKey) return histCache;
    histKey = key;
    histCache = core.scoreHistory(S.workouts, historyMondays(), scoreOpt(), S.rest);
    return histCache;
  }
  function weekOf(monday) {
    const h = history().find((x) => x.monday === monday);
    return h || { ...core.weekScore100(S.workouts, monday, scoreOpt()), basis: null, level: null, lastTotal: null, rest: S.rest.includes(monday) };
  }
  // 이번 주에 더 하면 오르는 점수(큰 순)
  function gainsOf(w) {
    const out = [];
    const per = 60 / w.parts.length;
    for (const p of w.parts) { const k = w.goalSets - w.g[p]; if (k > 0) out.push({ t: p + ' ' + k + '세트', pts: Math.round((per * k) / w.goalSets) }); }
    if (w.days < w.goalDays) out.push({ t: '하루 더', pts: Math.round(20 / w.goalDays) });
    for (const p of w.others) if (w.g[p] < 3) out.push({ t: p + ' ' + (3 - w.g[p]) + '세트', pts: Math.round(10 / w.others.length) });
    return out.filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts);
  }

  // ---------- 홈 ----------
  function barHtml(label, v, goal, kind) {
    const pct = Math.min(100, Math.round((v / goal) * 100));
    const cls = kind === 'key' ? (v >= goal ? 'good' : v < goal * 0.3 ? 'bad' : '') : v >= goal ? 'good' : 'plain';
    return '<div class="bar"><span class="lab">' + esc(label) + '</span><div class="track"><div class="fill ' + cls + '" style="width:' + pct + '%"></div></div><span class="val num">' + esc(v + ' / ' + goal) + '</span></div>';
  }
  function arcSvg(rate) {
    // 식단멱살 홈과 같은 아치 게이지. rate 0~1
    const r = 120, cx = 150, cy = 150, a0 = Math.PI * 1.1, a1 = Math.PI * -0.1;
    const pt = (a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    const d = 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A' + r + ' ' + r + ' 0 1 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
    const pct = Math.round(Math.max(0, Math.min(1, rate)) * 100);
    // 길이를 100 으로 재고 남은 만큼 밀어 둔다(motion.js ring 이 12시 방향 끝까지 채운다)
    return '<svg class="arc" viewBox="0 0 300 190" aria-hidden="true"><path d="' + d + '" class="arc-t"/><path d="' + d + '" class="arc-f" pathLength="100" stroke-dasharray="100 100" stroke-dashoffset="' + (100 - pct) + '" data-m="ring" data-m-key="home:arc" data-m-v="' + pct + '"/></svg>';
  }
  const SWEAT = '<svg class="sweat" viewBox="0 0 120 60" aria-hidden="true"><path d="M14 8c4 7 7 11 7 15a7 7 0 0 1-14 0c0-4 3-8 7-15z"/><path d="M104 2c3 6 6 9 6 13a6 6 0 0 1-12 0c0-4 3-7 6-13z"/><path d="M92 30c3 5 5 8 5 11a5 5 0 0 1-10 0c0-3 2-6 5-11z"/></svg>';
  const dayKind = (w) => (isLiftDay(w) ? 'lift' : core.isActiveDay(w) ? 'cardio' : '');
  // 마지막으로 운동한 날부터 오늘까지 쉰 날 수(기록이 없으면 null)
  function idleDays(today) {
    for (let i = S.workouts.length - 1; i >= 0; i--) {
      const w = S.workouts[i];
      if (w.date <= today && core.isActiveDay(w)) return core.daysBetween ? core.daysBetween(w.date, today) : Math.round((Date.parse(today) - Date.parse(w.date)) / 86400000);
    }
    return null;
  }
  // 이번 주 계획 카드(0.9.0): 게이지와 큰 숫자는 계획 세트 가운데 한 만큼이다. 몸 그림은 지난 두 주 점수로 바뀐다(이름은 붙이지 않는다)
  function heroHtml(w, today) {
    const P = WM.mods.plan.heroInfo(), v = P.v;
    const trained = isLiftDay(S.workouts.find((x) => x.date === today));
    const idle = idleDays(today);
    const limp = !trained && !v.rest && idle !== null && idle > 4; // 4일 넘게 쉬면 흐물
    const streak = core.goalStreak(history());
    let h = '<div class="hero"><div class="between"><span class="hero-title">이번 주 계획</span><div class="chips">' + (streak ? '<button class="chip num" data-act="streak">' + ICON.flame + streak + '주 연속</button>' : '') + (v.need ? '<span class="chip num">운동 ' + v.n + '/' + v.need + '번</span>' : '') + '<button class="hshare" data-act="share" data-v="now" aria-label="공유하기">' + ICON.share + '</button></div></div>';
    h += '<div class="stage">' + (v.need && !v.rest ? '<button class="scoreball' + (P.tone === 'good' ? ' sc-good' : v.owe.length ? ' sc-bad' : '') + '" data-act="planday" data-date="' + today + '" aria-label="계획의 ' + P.pct + '% 했어요. 요일별로 보기"><b class="num"><span data-m="count" data-m-key="home:pct" data-m-v="' + P.pct + '">' + P.pct + '</span><small>%</small></b><span>계획</span></button>' : '') + arcSvg(v.rest ? 0 : Math.min(1, v.rate));
    h += '<img class="char' + (trained ? ' pump' : limp ? ' limp' : '') + '" src="' + charSrc(w.level) + '" alt="내 캐릭터" width="150" height="220">' + (trained ? SWEAT : '') + '</div>';
    h += '<div class="bubble">' + esc(limp && !P.now ? idle + '일째 쉬는 중이에요. 몸이 흐물해져요' : P.bubble) + '</div>';
    h += '<div class="hero-big ' + P.tone + '"><b class="num">' + esc(P.big) + '</b> ' + esc(P.unit) + '</div>';
    h += '<div class="hero-sub num">' + esc(P.sub) + '</div>';
    if (P.now && P.now.k === 'lift' && !(S.rec && S.rec.exs && S.rec.exs.length)) h += '<button class="btn hero-go" data-act="planstart" data-id="' + P.now.id + '">' + (P.now.d ? '남은 것 이어서 하기' : '오늘 계획대로 시작') + '</button>';
    h += '<div class="between hero-foot">' + (v.need || v.rest ? '<span class="xs muted">' + (v.rest ? '' : '바쁜 주는 쉼으로 두세요') + '</span>' : '<button class="chipbtn" data-act="myopen" data-v="plan">계획 세우기</button>') + restBtnHtml(w.monday) + '</div></div>';
    return h;
  }
  function restBtnHtml(mon) {
    const on = S.rest.includes(mon);
    if (on) return '<button class="chipbtn on" data-act="rest">쉼 풀기</button>';
    const recent = S.rest.some((m) => m < mon && m >= core.addDays(mon, -21));
    return recent ? '<span class="xs muted">쉼은 4주에 1번</span>' : '<button class="chipbtn" data-act="rest">이번 주 쉼</button>';
  }
  async function toggleRest() {
    const mon = core.mondayOf(core.todayKST());
    if (S.rest.includes(mon)) { S.rest = S.rest.filter((m) => m !== mon); toast('쉼을 풀었어요. 이번 주 계획을 다시 이어 가요'); }
    else { S.rest = [...S.rest, mon].sort(); toast('이번 주는 쉼으로 둘게요. 밀린 것으로 세지 않아요'); }
    await store.setSetting('restWeeks', S.rest);
    render();
  }
  // 이번 주 부위 타일 6개(식단멱살 끼니 타일 자리). 목표는 이번 주 계획에서 꼭 할 그 부위 세트 수다(선택 운동은 뺀다. 합이 위 카드의 계획 세트와 같다). 누르면 그 부위 종목 고르기로 바로 간다
  function partsCardHtml(w) {
    const inj = w.injured || [], plan = WM.mods.plan.view().parts;
    const tiles = core.SIX.map((p, i) => {
      const o = plan[p] || { p: 0, opt: 0, owe: 0 }, hurt = inj.includes(p), goal = o.p, v = w.g[p] || 0, pct = goal ? Math.min(100, Math.round((v / goal) * 100)) : v ? 100 : 0;
      const cls = hurt ? ' inj' : !goal ? ' nop' : v >= goal ? ' full' : o.owe ? ' low' : '';
      const sub = hurt ? '쉬는 중' : !goal ? (o.opt ? '선택 ' + o.opt + '세트' : v ? '계획 없이 했어요' : '계획 없음') : v >= goal ? '다 채웠어요' : o.owe ? '밀린 것 ' + Math.min(o.owe, goal - v) + '세트' : (goal - v) + '세트 남음';
      return '<button class="pt' + cls + '" data-act="homepart" data-v="' + p + '"><span class="pt-n">' + p + '</span><span class="pt-v num"><b data-m="count" data-m-key="home:pt:' + p + '" data-m-v="' + v + '" data-m-d="' + i * 60 + '">' + v + '</b>' + (goal ? ' / ' + goal : '') + '</span><span class="pt-bar"><i data-m="grow" data-m-key="home:ptb:' + p + '" data-m-d="' + i * 60 + '" style="width:' + pct + '%"></i></span><span class="pt-s">' + sub + '</span></button>';
    }).join('');
    let h = '<div class="sec-title"><span>이번 주 부위</span></div>';
    h += '<div class="ptiles" data-m-scope>' + tiles + cardioTile(w.monday) + '</div>';
    h += '<p class="xs muted pnote">뒤 숫자는 이번 주에 꼭 할 세트예요. ' + (inj.length ? esc(inj.join(', ')) + core.josa(inj[inj.length - 1], '은', '는') + ' 부상 모드라 뺐어요. ' : '') + '타일을 누르면 그 부위 종목을 골라 바로 기록해요.</p>';
    return h;
  }
  // 부위 타일 아래 넓은 타일: 이번 주에 한 유산소와 풋살(0.11.0). 누르면 마지막 날 기록으로 간다
  function cardioTile(mon) {
    const end = core.addDays(mon, 6), days = S.workouts.filter((x) => x.date >= mon && x.date <= end).map((x) => ({ d: x.date, it: core.cardioItems(x) })).filter((x) => x.it.length);
    if (!days.length) return '<button class="pt ct nop" data-act="tab" data-v="rec"><span class="pt-n">유산소, 풋살</span><span class="pt-s">이번 주 기록이 없어요</span></button>';
    const all = days.flatMap((x) => x.it), min = all.reduce((a, x) => a + x.min, 0), km = core.round2(all.reduce((a, x) => a + x.km, 0)), last = days[days.length - 1];
    const v = [min ? Math.round(min) + '분' : '', km ? km + 'km' : ''].filter(Boolean).join(', ');
    return '<button class="pt ct full" data-act="gocal" data-date="' + esc(last.d) + '"><span class="pt-n">유산소, 풋살</span><span class="pt-v num"><b>' + days.length + '번</b>' + (v ? ' ' + v : '') + '</span><span class="pt-s">' + esc(days.slice(-3).map((x) => dowOf(x.d) + ' ' + x.it.map((y) => y.name.replace(/\s*\([^)]*\)/g, '')).join(', ')).join(', ')) + '</span></button>';
  }
  // 루틴, 자주 하는 종목 칩(식단멱살 「자주 먹는 음식」 자리). 누르면 기록 화면에 바로 들어간다
  function quickHtml(today) {
    const rts = S.routines.slice(0, 6);
    const fr = core.freqLifts(S.workouts, core.addDays(today, -56), today, 8);
    if (!rts.length && !fr.length) return '';
    let h = '<div class="sec-title"><span>' + (rts.length ? '내 루틴, 자주 하는 종목' : '자주 하는 종목') + '</span></div><div class="hscroll">';
    h += rts.map((r) => '<button class="qchip rt" data-act="homert" data-id="' + esc(r.id) + '">' + ICON.list + esc(r.name) + ' <small class="num">' + r.exs.length + '종목</small></button>').join('');
    h += fr.map((x) => '<button class="qchip" data-act="homeex" data-v="' + esc(x.name) + '">' + esc(x.name) + ' <small class="num">' + x.n + '번</small></button>').join('');
    return h + '</div>';
  }
  // 알림 줄(식단멱살 홈 위 알림 줄과 같다): 누르면 그 화면으로, 닫기는 7일 숨김
  function noticeLine(attrs, ic, title, sub, hideKey) {
    return '<div class="nt"><button class="nt-go" ' + attrs + '>' + lic(ic, 'pri') + '<span class="grow"><b>' + esc(title) + '</b>' + (sub ? '<span class="xs muted">' + esc(sub) + '</span>' : '') + '</span>' + ICON.right + '</button>' + (hideKey ? '<button class="nt-x" data-act="nthide" data-v="' + hideKey + '" aria-label="7일 동안 숨기기">' + ICON.close + '</button>' : '') + '</div>';
  }
  const hidden = (k) => !!(S.hide && S.hide[k] && S.hide[k] > core.todayKST());
  function noticesHtml(today) {
    const out = [];
    const failed = S.outbox.filter((o) => o.state !== 'diff'), diffs = S.outbox.filter((o) => o.state === 'diff');
    if (failed.length) out.push(noticeLine('data-act="flush"', 'refresh', '노션에 못 보낸 기록 ' + failed.length + '건', '누르면 다시 보내요'));
    for (const d of diffs) out.push(noticeLine('data-act="opendiff" data-date="' + esc(d.date) + '"', 'notion', mdLabel(d.date) + ' 기록이 노션과 달라요', '누르면 대조해요'));
    if (S.configured && S.phoneOnly && !hidden('phoneonly')) out.push(noticeLine('data-act="myopen" data-v="mynotion"', 'notion', '노션에 없는 폰 기록 ' + S.phoneOnly + '일', '누르면 노션으로 보낼 수 있어요', 'phoneonly'));
    if (S.paste.busy) out.push(noticeLine('data-act="tab" data-v="rec"', S.paste.busy === 'photo' ? 'image' : 'pen', (S.paste.busy === 'photo' ? '사진을' : '글을') + ' 읽고 있어요', '다 읽으면 알려 드려요. 누르면 어디까지 읽었는지 보여요'));
    if (S.rec && S.rec.exs && S.rec.exs.length) out.push(noticeLine('data-act="tab" data-v="rec"', 'pen', '기록하던 운동이 있어요', S.rec.exs.length + '종목. 누르면 이어서 기록해요'));
    // 월~수: 지난주 성적표(열어 보면 사라진다)
    const thisMon = core.mondayOf(today), lastMon = core.addDays(thisMon, -7);
    if (core.daysBetween(thisMon, today) <= 2 && S.rpSeen !== lastMon && !S.rest.includes(lastMon)) {
      const r = lastWeekReport();
      if (r.n) out.push(noticeLine('data-act="tab" data-v="report"', 'report', '지난주 성적표가 나왔어요', r.total + '점, 운동 ' + r.days + '일. 누르면 보기'));
    }
    for (const x of (S.injuries || []).filter((y) => (!y.from || y.from <= today) && (!y.to || y.to >= today))) out.push(noticeLine('data-act="myopen" data-v="myinj"', 'aid', x.part + ' 부상 모드', (x.to ? mdLabel(x.to) + '까지 ' : '') + '점수 목표에서 빼고 있어요'));
    // 처리방침 14항: 시행 7일 전 앱 안 공지(v1.7 「노션으로 연결」, 2026-12-29 시행)
    if (S.linkMode !== 'key' && today < '2026-12-30' && !hidden('pv17')) out.push(noticeLine('data-act="nlinkpv"', 'notion', '12월 29일에 처리방침이 바뀌어요', '내 노션으로 연결하는 기능이 열려요. 누르면 보기', 'pv17'));
    // 노션을 안 쓰는 사람: 기록이 폰에만 있다는 알림(백업 14일 넘으면)
    const lb = S.lastBackup || '';
    if (!S.configured && S.workouts.length >= 5 && (!lb || core.daysBetween(lb, today) >= 14) && !hidden('backup')) out.push(noticeLine('data-act="myopen" data-v="mydata"', 'download', '기록이 이 폰에만 있어요', lb ? '마지막 백업 ' + core.daysBetween(lb, today) + '일 전. 누르면 백업 파일을 만들어요' : '폰을 바꾸기 전에 백업 파일을 만들어 두세요', 'backup'));
    return out.length ? '<div class="nts">' + out.join('') + '</div>' : '';
  }
  // 체중 줄(식단멱살 홈 맨 아래 체중 카드 자리)
  function weightRowHtml() {
    const w = S.weights.length ? S.weights[S.weights.length - 1] : null;
    return '<div class="list"><button class="li" data-act="bodyopen">' + lic('scale', 'purple') + '<span class="grow">체중<span class="sub">' + (w ? esc(mdLabel(w.date)) + ' 기록' + (w.muscle ? ', 골격근 ' + core.fmtKg(w.muscle) + 'kg' : '') : '기록하면 리포트에 추이가 보여요') + '</span></span><span class="lv">' + (w ? '<b class="num wv">' + core.fmtKg(w.kg) + 'kg</b>' : '') + ICON.right + '</span></button></div>';
  }
  function recentHtml() {
    const list = S.workouts.filter((w) => dayKind(w)).slice(-4).reverse(); // 유산소, 풋살만 한 날도 넣는다(0.11.0)
    if (!list.length) return '';
    let h = '<div class="sec-title"><span>최근 운동</span><button class="link" data-act="tab" data-v="cal">캘린더</button></div><div class="card" data-m-scope>';
    for (const [ri, w] of list.entries()) {
      const exs = w.exercises.filter((e) => !core.isCardioExercise(e.name, e.sets));
      const sets = exs.reduce((a, e) => a + e.sets.filter((s) => s.reps > 0).length, 0);
      const vol = exs.reduce((a, e) => a + e.sets.reduce((b, s) => b + (s.kg || 0) * (s.reps || 0), 0), 0);
      // 종목마다 세트(kg×횟수) 한 줄. 4종목까지 보이고 나머지는 「외 N종목」
      const cds = core.cardioItems(w).map((c) => '<div class="rw-x"><b>' + esc(c.name) + '</b> <span class="muted num">' + esc(c.text) + '</span></div>').join('');
      const head = [mdLabel(w.date), sets ? sets + '세트' : '', vol ? '볼륨 ' + core.fmtInt(Math.round(vol)) + 'kg' : '', !sets && !vol ? (w.futsal ? '풋살' : '유산소') : ''].filter(Boolean).join(', ');
      const lines = exs.slice(0, 4).map((e) => '<div class="rw-x"><b>' + esc(e.name) + '</b> <span class="muted num">' + esc(setsLine(e.sets, e.name)) + '</span></div>').join('') + (exs.length > 4 ? '<div class="rw-x muted">외 ' + (exs.length - 4) + '종목</div>' : '');
      h += '<button class="rw top" data-act="gocal" data-date="' + esc(w.date) + '" data-m="rise" data-m-key="home:rw:' + esc(w.date) + '" data-m-d="' + ri * 60 + '"><div class="rw-d"><b class="num">' + (+w.date.slice(8, 10)) + '</b><span>' + esc(dowOf(w.date)) + '</span></div><div class="grow"><div class="small muted num">' + head + '</div>' + lines + cds + '</div></button>';
    }
    return h + '</div>';
  }
  // 노션 버튼(식단멱살 홈의 노션 버튼과 같다): 마지막으로 맞춘 시각, 도는 중, 실패하면 빨간 점. 연결 전에는 연결 화면을 연다
  function nChipHtml() {
    const at = S.lastSync ? new Date(S.lastSync) : null, p2 = (n) => String(n).padStart(2, '0');
    const t = !S.configured ? '노션' : !at ? '가져오기' : at.toDateString() === new Date().toDateString() ? p2(at.getHours()) + ':' + p2(at.getMinutes()) : (at.getMonth() + 1) + '/' + at.getDate();
    const label = !S.configured ? '노션 연결' : S.syncing ? '노션과 맞추는 중' : '노션과 지금 맞추기' + (S.syncErr ? '. 지난번에 못 했어요: ' + S.syncErr : at ? '. 마지막 ' + t : '');
    return '<button class="nsync' + (S.configured && S.syncing ? ' busy' : '') + (S.configured && S.syncErr ? ' err' : '') + '" data-act="nsync" aria-label="' + esc(label) + '">' + (S.configured && S.syncing ? ICON.refresh : ICON.notion) + '<span class="num">' + esc(t) + '</span></button>';
  }
  function nChipRefresh() { const b = $('#screen .nsync'); if (b) b.outerHTML = nChipHtml(); }
  function homeHtml() {
    const today = core.todayKST();
    const H = history(), w = H[H.length - 1];
    let h = '<div class="top"><h1>' + esc(mdLabel(today)) + ' (' + esc(dowOf(today)) + ')</h1><div class="topr">' + nChipHtml() + '<button class="iconbtn" data-act="myopen" data-v="mynotify" aria-label="알림 설정">' + ICON.bell + '</button></div></div>';
    h += updCardHtml();
    h += WM.mods.plan.stripHtml(today);
    h += noticesHtml(today);
    h += WM.mods.plan.fixHtml();
    h += WM.mods.plan.levelHtml(true); // 계획을 잘 지킨 주가 쌓였을 때만
    if (!S.workouts.length) h += '<div class="card soft"><p class="small" style="margin:0">' + (S.syncing ? '지난 기록을 가져오는 중이에요.' : '아직 기록이 없어요. 아래 요일 계획대로 해 보고, 가운데 + 버튼으로 기록해 보세요. 기록하면 계획과 저절로 맞춰지고, 캐릭터도 자라요.') + '</p>' + (S.syncing ? '' : '<button class="btn sub sm" style="margin-top:12px" data-act="tab" data-v="my">캐릭터와 목표 고르기</button><label class="btn gray sm" role="button" style="margin-top:8px">다른 앱 기록 파일 가져오기 (CSV)<input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" data-my="csv" hidden></label><p class="xs muted" style="margin:8px 0 0">Hevy, Strong 같은 앱을 쓰던 분은 내보낸 CSV 파일로 지난 기록을 한 번에 옮길 수 있어요.</p>') + '</div>';
    h += heroHtml(w, today);
    h += WM.mods.plan.weekHtml();
    h += partsCardHtml(w);
    h += quickHtml(today);
    h += recentHtml();
    h += weightRowHtml();
    return h;
  }

  // ---------- 점수 계산 시트 ----------
  function scoreSheetHtml() {
    const m = (S.sheetData && S.sheetData.monday) || core.mondayOf(core.todayKST());
    const w = weekOf(m);
    const thisWeek = m === core.mondayOf(core.todayKST());
    const row = (title, v, max, body) => '<div class="sc-row"><div class="between"><b>' + title + '</b><span class="num"><b>' + v + '</b> / ' + max + '</span></div><div class="track"><div class="fill" style="width:' + Math.round((v / max) * 100) + '%"></div></div><div class="small muted">' + body + '</div></div>';
    let h = '<div class="panel"><div class="top"><h1>점수 계산</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
    h += '<div class="card"><div class="between"><div><div class="small muted">' + esc(mdLabel(m) + ' ~ ' + mdLabel(core.addDays(m, 6))) + (thisWeek ? ', 진행 중' : '') + '</div><div class="big num">' + w.total + '점</div></div><span class="pill ' + (w.rest ? '' : signal(w.total)) + '">' + (w.rest ? '쉼 주' : '100점 만점') + '</span></div>';
    const partLines = w.parts.map((p) => esc(p) + ' ' + w.g[p] + ' / ' + w.goalSets + '세트: ' + core.round1(w.partPts[p]) + '점').join('<br>');
    const injTxt = (w.injured || []).length ? '부상 모드로 ' + esc(w.injured.join(', ')) + ' 뺐어요.<br>' : '';
    h += row('부위 볼륨', w.vol, 60, injTxt + (w.parts.length ? '목표 부위 ' + w.parts.length + '개에 60점을 똑같이 나눠요.<br>' + partLines : '목표 부위가 모두 쉬는 중이라 운동한 날로 세요.'));
    h += row('꾸준함', w.cons, 20, '운동한 날 ' + w.days + '일 / 목표 ' + w.goalDays + '일. 유산소, 풋살만 한 날도 세요.');
    let gl = '자주 하는 종목 4개가 지난 4주 최고를 넘으면 10점, 같은 무게에서 횟수만 늘면 5점.';
    if (w.prs.length) gl = w.prs.map((p) => esc(p.name) + ' 추정 1RM ' + p.from + ' → ' + p.to + 'kg').join('<br>');
    else if (w.repPrs.length) gl = w.repPrs.map((p) => esc(p.name) + ' ' + (p.kg ? core.fmtKg(p.kg) + 'kg' : '맨몸') + ' ' + p.from + ' → ' + p.to + '회').join('<br>');
    h += row('성장', w.growth, 10, gl);
    h += row('균형', w.bal, 10, w.others.length ? '목표 밖 부위를 3세트 이상 한 비율.<br>' + w.others.map((p) => esc(p) + ' ' + w.g[p] + '세트' + (w.g[p] >= 3 ? '' : ' (모자람)')).join(', ') : '모든 부위가 목표라 균형은 10점이에요.');
    h += '</div>';
    h += '<div class="card soft"><div class="small">' + (w.basis !== null && w.basis !== undefined ? '지난 두 주 평균: <b class="num">' + w.basis + '점</b><br>' : '') + '캐릭터 몸은 지난 두 주 평균 점수로 바뀌어요. 쉼 주는 평균에서 빼요.</div>';
    if (thisWeek) { const gs = gainsOf(w).slice(0, 4); if (gs.length) h += '<div class="small" style="margin-top:8px">이번 주 더 할 것: ' + esc(gs.map((x) => x.t + ' +' + x.pts + '점').join(', ')) + '</div>'; }
    h += '</div></div>';
    return h;
  }

  // ---------- 리포트 ----------
  const CW = 340;
  const mmdd = (d) => (+d.slice(5, 7)) + '/' + (+d.slice(8, 10));
  function reportHtml() {
    if (!S.workouts.length) return '<div class="top"><h1>리포트</h1></div><div class="card"><h2>아직 볼 것이 없어요</h2><p class="small muted" style="margin:0 0 16px">운동을 기록하면 이번 주 점수, 주간 점수 추이, 목표 부위 세트, 출석 12주, 추정 1RM 이 여기에 쌓여요.</p><button class="btn" data-act="tab" data-v="rec">첫 운동 기록하기</button></div>';
    const monday = core.mondayOf(core.todayKST());
    const rows = [];
    for (let i = 0; i < 8; i++) {
      const m = core.addDays(monday, -7 * i);
      rows.push({ m, g: core.six(core.weekGauge(S.workouts, m, partDict())) });
    }
    const goals = S.prof.parts;
    const cell = (v, p) => '<td class="num ' + (goals.includes(p) ? (v < S.prof.sets * 0.3 ? 'low' : v >= S.prof.sets ? 'full' : '') : '') + '">' + v + '</td>';
    // 2026-12-22 0.5.0: 식단멱살 리포트와 같은 틀. 첫 화면은 「지난주 성적표」 카드 하나, 나머지는 접어 두고 필요할 때 연다(열림 상태는 기억)
    let h = '<div class="top"><h1>리포트</h1></div>' + rpHeroHtml();
    const wNow = weekOf(monday);
    h += fold('week', '이번 주 점수', wNow.rest ? '쉼' : wNow.total + '점', donutHtml());
    h += scoreChartHtml() + setsChartHtml(rows.slice().reverse()) + heatmapHtml() + e1rmChartHtml() + prListHtml();
    let tb = '<div class="card"><table class="tbl"><thead><tr><th>주(월요일)</th>' + core.SIX.map((p) => '<th>' + p + '</th>').join('') + '</tr></thead><tbody>';
    for (const r of rows) tb += '<tr><td class="num">' + esc(mmdd(r.m)) + '</td>' + core.SIX.map((p) => cell(r.g[p], p)).join('') + '</tr>';
    tb += '</tbody></table><p class="xs muted" style="margin:12px 0 0">본세트는 그 종목 그날 최고 무게의 90% 미만인 앞쪽 세트(워밍업)를 뺀 수예요. 어깨는 후면어깨를 더한 값이에요.</p></div>';
    h += fold('table', '부위별 본세트 표', '8주', tb);
    if (WM.mods.body) h += WM.mods.body.reportFold();
    h += '<p class="xs muted pnote" style="text-align:center">제목을 누르면 열고 접어요. 연 묶음은 다음에도 열려 있어요.</p>';
    return h;
  }
  // 접는 묶음(식단멱살 rpFold 와 같다). side 는 접힌 채로도 보이는 한 줄 값
  function fold(key, title, side, body) {
    return '<details class="rp-fold" data-fold="' + key + '"' + (S.rpOpen && S.rpOpen[key] ? ' open' : '') + '><summary class="sec-title"><span>' + esc(title) + '</span><span class="rt">' + (side ? '<span class="small muted num">' + esc(side) + '</span>' : '') + ICON.down + '</span></summary>' + body + '</details>';
  }
  // 지난주(월~일) 성적표. 그 전 주에 운동한 날이 있어야 점수 차이를 본다
  function lastWeekReport() {
    const mon = core.addDays(core.mondayOf(core.todayKST()), -7);
    const H = history(), i = H.findIndex((x) => x.monday === mon);
    const prev = i > 0 ? H[i - 1] : null;
    const r = core.weekReport(S.workouts, mon, scoreOpt(), prev && !prev.rest && prev.days > 0 ? prev.total : null);
    r.rest = S.rest.includes(mon);
    r.level = i >= 0 ? H[i].level : 1;
    return r;
  }
  function rpHeroHtml() {
    const r = lastWeekReport();
    const head = '<div class="between"><span class="small b">지난주 성적표</span><span class="xs muted num">' + mmdd(r.monday) + ' ~ ' + mmdd(r.sunday) + '</span></div>';
    if (r.rest) return '<div class="card rp-hero">' + head + '<div class="rp-line">지난주는 쉼 주였어요. 두 주 평균에서 뺐어요.</div><div class="rp-todo"><span class="xs muted">이번 주 한 가지</span><b>주 ' + r.goalDays + '일 다시 시작하기</b></div></div>';
    if (!r.n) return '<div class="card rp-hero">' + head + '<div class="rp-line">지난주는 운동 기록이 없어요. 이번 주에 기록하면 다음 월요일에 성적표가 나와요.</div><button class="btn sm" style="margin-top:16px" data-act="tab" data-v="rec">오늘 운동 기록하기</button></div>';
    const dl = r.delta > 0 || r.delta < 0 ? ', <b class="' + (r.delta > 0 ? 'c-good' : 'c-bad') + '">그 전 주보다 ' + (r.delta > 0 ? '+' : '') + r.delta + '점</b>' : r.delta === 0 ? ', 그 전 주와 같아요' : '';
    const dayCls = r.days >= r.goalDays ? 'c-good' : r.days * 2 < r.goalDays ? 'c-bad' : '';
    let h = '<div class="card rp-hero" data-m-scope>' + head;
    h += '<div class="rp-score"><b class="num c-' + signal(r.total) + '"><span data-m="count" data-m-key="rp:hs" data-m-v="' + r.total + '">' + r.total + '</span><small>점</small></b><span class="small muted">' + (dl ? dl.replace(/^, /, '') : '한 주 점수') + '</span></div>';
    h += '<div class="rp-line">' + esc(r.line) + '</div>';
    const pv = WM.mods.plan.view(r.monday);
    if (pv.p && !pv.guess) h += '<div class="rp-big xs muted">계획 <b class="num">' + pv.p + '세트 중 ' + pv.d + '세트</b>, 운동 <b class="num">' + pv.n + '/' + pv.need + '번</b></div>';
    h += '<div class="rp-facts"><div><b class="num ' + dayCls + '">' + r.days + '<small>/' + r.goalDays + '일</small></b><span>운동한 날</span></div><div><b class="num" data-m="count" data-m-key="rp:sets" data-m-v="' + r.sets + '" data-m-d="80">' + r.sets + '</b><span>본세트</span></div><div><b class="num" data-m="count" data-m-key="rp:vol" data-m-v="' + r.vol + '" data-m-d="160">' + core.fmtInt(r.vol) + '</b><span>볼륨(kg)</span></div></div>';
    if (r.best) h += '<div class="rp-big xs muted">가장 센 날: <b>' + esc(mdLabel(r.best.date)) + ' (' + esc(dowOf(r.best.date)) + ')</b> ' + r.best.sets + '세트' + (r.best.vol ? ', ' + core.fmtInt(r.best.vol) + 'kg' : '') + '</div>';
    const pr = r.prs[0], rp = r.repPrs[0];
    if (pr) h += '<div class="rp-big xs muted">기록 경신: <b>' + esc(pr.name) + '</b> 추정 1RM ' + pr.from + ' → ' + pr.to + 'kg</div>';
    else if (rp) h += '<div class="rp-big xs muted">기록 경신: <b>' + esc(rp.name) + '</b> ' + (rp.kg ? core.fmtKg(rp.kg) + 'kg' : '맨몸') + ' ' + rp.from + ' → ' + rp.to + '회</div>';
    h += '<div class="rp-todo"><span class="xs muted">이번 주 한 가지</span><b>' + esc(r.todo) + '</b></div>';
    h += '<div class="btnrow" style="margin-top:16px"><button class="btn sm" style="flex:2" data-act="score" data-m="' + r.monday + '">지난주 자세히 보기</button><button class="btn sub sm" style="flex:1" data-act="share" data-v="week">' + ICON.share + ' 공유</button></div></div>';
    return h;
  }
  // 이번 주 점수 도넛: 항목 4개를 한 고리로. 누르면 점수 계산 시트
  function donutHtml() {
    const m = core.mondayOf(core.todayKST()), w = weekOf(m);
    const items = [['부위 볼륨', w.vol, 60, 'b0'], ['꾸준함', w.cons, 20, 'b1'], ['성장', w.growth, 10, 'b3'], ['균형', w.bal, 10, 'b2']];
    const R = 52, C = 2 * Math.PI * R;
    let off = 0, s = '<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="이번 주 점수 ' + w.total + '점"><circle cx="70" cy="70" r="' + R + '" class="dn-bg"/>';
    for (const it of items) {
      const len = (C * it[1]) / 100;
      if (len > 0) s += '<circle cx="70" cy="70" r="' + R + '" class="dn ' + it[3] + '" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 70 70)"/>';
      off += len;
    }
    s += '<text x="70" y="72" class="dn-t" text-anchor="middle">' + w.total + '</text><text x="70" y="94" class="dn-s" text-anchor="middle">이번 주</text></svg>';
    const list = items.map((it) => '<div class="dn-row"><i class="' + it[3] + '"></i><span class="grow">' + it[0] + '</span><b class="num">' + it[1] + '</b><span class="small muted num">/ ' + it[2] + '</span></div>').join('');
    return '<button class="card dn-card" data-act="score" data-m="' + m + '"><div class="dn-wrap" style="margin-top:0">' + s + '<div class="dn-list">' + list + '</div></div><p class="xs muted" style="margin:8px 0 0">누르면 항목별 계산을 볼 수 있어요.</p></button>';
  }
  // 12주 출석 히트맵: 열은 주, 줄은 요일. 진할수록 본세트가 많다. 누르면 그 날 캘린더
  function heatmapHtml() {
    const today = core.todayKST(), thisMon = core.mondayOf(today), weeks = 12;
    const byDate = {};
    for (const w of S.workouts) if (w && w.date) byDate[w.date] = w;
    const L = 24, T = 4, gw = (CW - L - 8) / weeks, cs = Math.min(22, gw - 4), rh = cs + 4, H = T + rh * 7 + 22;
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 12주 출석">', days = 0;
    ['월', '', '수', '', '금', '', '일'].forEach((t, r) => { if (t) s += '<text x="' + (L - 6) + '" y="' + (T + r * rh + cs / 2 + 4).toFixed(1) + '" class="lab" text-anchor="end">' + t + '</text>'; });
    for (let c = 0; c < weeks; c++) {
      const mon = core.addDays(thisMon, -7 * (weeks - 1 - c));
      for (let r = 0; r < 7; r++) {
        const d = core.addDays(mon, r); if (d > today) continue;
        const w = byDate[d], kind = w ? dayKind(w) : '';
        let lv = 'h0';
        if (kind === 'lift') { const g = core.six(core.weekGauge([w], mon, partDict())); const n = core.SIX.reduce((a, p) => a + (g[p] || 0), 0); lv = n >= 20 ? 'h4' : n >= 10 ? 'h3' : 'h2'; days++; }
        else if (kind === 'cardio') { lv = 'h1'; days++; }
        s += '<rect x="' + (L + c * gw + (gw - cs) / 2).toFixed(1) + '" y="' + (T + r * rh).toFixed(1) + '" width="' + cs.toFixed(1) + '" height="' + cs.toFixed(1) + '" rx="4" class="' + lv + (d === today ? ' tdy' : '') + '" data-act="gocal" data-date="' + d + '" data-m="fade" data-m-key="rp:hm:' + d + '" data-m-d="' + c * 30 + '"><title>' + esc(mdLabel(d)) + '</title></rect>';
      }
      if (c % 3 === 0 || c === weeks - 1) s += '<text x="' + (L + c * gw + gw / 2).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="middle">' + mmdd(mon) + '</text>';
    }
    s += '</svg>';
    const avg = Math.round((days / weeks) * 10) / 10;
    return fold('heat', '출석 12주', days + '일, 주 평균 ' + avg + '일', '<div class="card" data-m-scope><div class="legend"><span><i class="h1"></i>유산소, 풋살</span><span><i class="h2"></i>1~9세트</span><span><i class="h3"></i>10~19</span><span><i class="h4"></i>20 이상</span></div>' + s + '<p class="xs muted" style="margin:8px 0 0">네모를 누르면 그날 캘린더로 가요.</p></div>');
  }
  function scoreChartHtml() {
    const sc = history().slice(-12);
    if (!sc.length) return '';
    const H = 200, L = 32, R = 12, T = 12, B = 24;
    const y = (v) => T + (H - T - B) * (1 - v / 100);
    const gw = (CW - L - R) / sc.length, bw = Math.min(16, gw - 6);
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="주간 점수">';
    [25, 50, 75, 100].forEach((t) => {
      s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '" class="grid"/><text x="' + (L - 6) + '" y="' + (y(t) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + t + '</text>';
    });
    sc.forEach((w, i) => {
      const bx = L + i * gw + (gw - bw) / 2, last = i === sc.length - 1;
      s += '<rect x="' + (L + i * gw).toFixed(1) + '" y="' + T + '" width="' + gw.toFixed(1) + '" height="' + (H - T - B) + '" class="hit" data-act="score" data-m="' + w.monday + '"/>';
      if (w.rest) s += '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (y(0) - 4).toFixed(1) + '" class="lab" text-anchor="middle">쉼</text>';
      else s += '<rect x="' + bx.toFixed(1) + '" y="' + y(w.total).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, y(0) - y(w.total)).toFixed(1) + '" rx="3" class="sc-' + signal(w.total) + (last ? ' now' : '') + '" data-act="score" data-mon="' + w.monday + '" data-m="grow" data-m-key="rp:sc:' + w.monday + '" data-m-d="' + i * 40 + '"/>';
      if (i % 3 === 0 || last) s += '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="middle">' + mmdd(w.monday) + '</text>';
    });
    const pts = sc.map((w, i) => (w.basis !== null ? [L + i * gw + gw / 2, y(w.basis)] : null)).filter(Boolean);
    if (pts.length > 1) s += '<path d="' + pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ') + '" class="ln2" data-m="fade" data-m-key="rp:scl" data-m-d="500"/>';
    s += '</svg>';
    const cur = sc[sc.length - 1];
    return fold('trend', '주간 점수 흐름', cur.basis !== null ? '두 주 평균 ' + cur.basis + '점' : '', '<div class="card" data-m-scope><div class="legend"><span><i class="sc-good"></i>막대: 그 주 점수</span><span><i class="ln2"></i>선: 지난 두 주 평균</span></div>' + s + '<p class="xs muted" style="margin:8px 0 0">마지막 흐린 막대는 진행 중인 이번 주(' + cur.total + '점)예요. 막대를 누르면 그 주 점수 계산을 볼 수 있어요.</p></div>');
  }
  function setsChartHtml(rows) {
    const goals = S.prof.parts.slice(0, 4), gs = S.prof.sets;
    const H = 170, L = 24, R = 8, T = 12, B = 24, maxY = Math.max(gs + 2, ...rows.map((r) => Math.max(...goals.map((p) => r.g[p] || 0))));
    const y = (v) => T + (H - T - B) * (1 - v / maxY);
    const n = goals.length, gw = (CW - L - R) / rows.length, bw = Math.min(10, (gw - 6) / n);
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 8주 목표 부위 본세트">';
    s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(gs).toFixed(1) + '" y2="' + y(gs).toFixed(1) + '" class="goal"/><text x="' + (L - 4) + '" y="' + (y(gs) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + gs + '</text>';
    rows.forEach((r, i) => {
      goals.forEach((p, k) => {
        const v = r.g[p] || 0, bx = L + i * gw + (gw - bw * n - 2 * (n - 1)) / 2 + k * (bw + 2);
        s += '<rect x="' + bx.toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, H - B - y(v)).toFixed(1) + '" rx="2" class="b' + k + (v < gs * 0.3 ? ' low' : '') + '" data-m="grow" data-m-key="rp:set:' + r.m + ':' + k + '" data-m-d="' + i * 40 + '"/>';
      });
      if (i % 2 === 1 || i === rows.length - 1) s += '<text x="' + (L + i * gw + gw / 2).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="middle">' + mmdd(r.m) + '</text>';
    });
    s += '</svg>';
    return fold('sets', '목표 부위 본세트 8주', '목표 ' + gs + '세트', '<div class="card" data-m-scope><div class="legend">' + goals.map((p, k) => '<span><i class="b' + k + '"></i>' + esc(p) + '</span>').join('') + '<span class="muted">점선 ' + gs + '세트 목표</span></div>' + s + '</div>');
  }
  function e1rmChartHtml() {
    const thisMon = core.mondayOf(core.todayKST());
    const mondays = [];
    for (let i = 15; i >= 0; i--) mondays.push(core.addDays(thisMon, -7 * i));
    // 많이 한 종목 3개. 가장 무거운 종목의 절반이 안 되는 종목은 빼서 선이 눌리지 않게 한다
    let lifts = core.topLifts(S.workouts, mondays[0], 5);
    if (!lifts.length) return '';
    let series = lifts.map((l) => core.e1rmSeries(S.workouts, l.key, mondays));
    const top = Math.max(0, ...series.map((sr) => Math.max(0, ...sr.filter((v) => v > 0))));
    const keep = series.map((sr) => Math.max(0, ...sr.filter((v) => v > 0)) >= top * 0.5);
    lifts = lifts.filter((l, i) => keep[i]).slice(0, 3); series = series.filter((sr, i) => keep[i]).slice(0, 3);
    const vals = series.flat().filter((v) => v > 0);
    if (!vals.length) return '';
    const H = 170, L = 32, R = 8, T = 12, B = 24, lo = Math.floor(Math.min(...vals) / 10) * 10, hi = Math.ceil(Math.max(...vals) / 10) * 10 || lo + 10;
    const x = (i) => L + (i * (CW - L - R)) / (mondays.length - 1);
    const y = (v) => T + (H - T - B) * (1 - (v - lo) / Math.max(10, hi - lo));
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 16주 추정 1RM">';
    [lo, hi].forEach((v) => { s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="grid"/><text x="' + (L - 4) + '" y="' + (y(v) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + v + '</text>'; });
    const legend = [];
    series.forEach((ser, ki) => {
      const pts = ser.map((v, i) => (v > 0 ? [x(i), y(v), v] : null)).filter(Boolean);
      if (!pts.length) return;
      s += '<path d="' + pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ') + '" class="e' + ki + '" data-m="draw" data-m-key="rp:e1:' + ki + ':' + lifts[ki].key + '" data-m-d="' + ki * 200 + '"/>';
      pts.forEach((p, pi) => { s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3" class="e' + ki + '" data-m="pop" data-m-key="rp:e1p:' + ki + ':' + pi + '" data-m-d="' + (ki * 200 + 300 + pi * 40) + '"/>'; });
      legend.push('<span><i class="e' + ki + '"></i>' + esc(lifts[ki].name) + ' <b class="num">' + Math.round(pts[pts.length - 1][2]) + 'kg</b></span>');
    });
    [0, 8, 15].forEach((i) => { s += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="' + (i === 0 ? 'start' : i === 15 ? 'end' : 'middle') + '">' + mmdd(mondays[i]) + '</text>'; });
    s += '</svg>';
    return fold('e1rm', '추정 1RM (주별 최고)', lifts.length + '종목', '<div class="card" data-m-scope><div class="legend">' + legend.join('') + '</div>' + s + '<p class="xs muted" style="margin:8px 0 0">최근 16주 무게를 단 날이 많은 종목이에요. 3~12회 세트로 계산해요(무게 × (1 + 횟수/30)).</p></div>');
  }
  function prListHtml() {
    const ev = core.prTimeline(S.workouts).slice(-8).reverse();
    if (!ev.length) return '';
    return fold('pr', '1RM 신기록', '마지막 ' + mmdd(ev[0].date), '<div class="card" data-m-scope>' + ev.map((e, i) => '<div class="pr" data-m="rise" data-m-key="rp:pr:' + e.date + ':' + e.key + '" data-m-d="' + i * 50 + '"><span class="small muted num">' + esc(mmdd(e.date)) + '</span><span class="grow">' + esc(e.name) + '</span><span class="num small">' + core.fmtKg(e.kg) + 'kg×' + e.reps + '</span><b class="num">' + e.e1 + 'kg</b></div>').join('') + '<p class="xs muted" style="margin:8px 0 0">추정 1RM 이 그 종목 이전 최고를 넘은 날이에요.</p></div>');
  }

  // ---------- 다른 앱 기록 붙여넣기 ----------
  function extrasCardio(x) {
    const km = toNum(x.km), min = toNum(x.min), steps = toNum(x.steps);
    if (!km && !min && !steps) return null;
    return { min: min || 0, sec: 0, km: km || 0, steps: steps || 0 };
  }
  // 노션에 쓸 종목 이름: 그 종목을 노션에서 마지막으로 부른 이름을 잇는다(화면은 풀 업, 노션은 하던 대로 턱걸이). 띄어쓰기만 다르면 화면 이름 그대로
  function notionName(name, date) {
    for (let i = S.workouts.length - 1; i >= 0; i--) {
      const x = S.workouts[i];
      if (x.date >= date) continue;
      const e = (x.exercises || []).find((y) => y.name === name && y.src);
      if (e) return core.nz(e.src) === core.nz(name) ? name : e.src;
    }
    return name;
  }
  function buildRecord(w) {
    const exs = (w.exercises || []).map((e) => { if (e.src) return e; const n = notionName(e.name, w.date); return n === e.name ? e : { ...e, src: n }; });
    const rec = core.toDayRecord({ ...w, exercises: exs }, { userDict: partDict(), aliasDict: S.aliases, goalNames: S.goals });
    return { ...rec, exercises: w.exercises };
  }
  function pasteWorkout() {
    const p = S.paste.parsed;
    if (!p) return null;
    return { date: S.paste.date, time: S.paste.time, title: p.title, note: S.paste.note, hevyUrl: p.hevyUrl, exercises: p.exercises, cardio: extrasCardio(S.extras), futsal: S.extras.futsal, source: 'paste' };
  }
  const hasContent = (w) => !!w && !!w.date && (w.exercises.length > 0 || !!w.cardio || w.futsal);
  function extrasHtml() {
    return '<div class="card"><h2>풋살, 유산소</h2>' +
      '<label class="row" style="min-height:44px"><input type="checkbox" data-in="futsal"' + (S.extras.futsal ? ' checked' : '') + '><span>풋살을 했어요</span></label>' +
      '<div class="btnrow" style="gap:8px"><label class="field grow"><span>거리(km)</span><input class="inp sm" inputmode="decimal" data-in="km" value="' + esc(S.extras.km) + '"></label>' +
      '<label class="field grow"><span>시간(분)</span><input class="inp sm" inputmode="decimal" data-in="min" value="' + esc(S.extras.min) + '"></label>' +
      '<label class="field grow"><span>보행수</span><input class="inp sm" inputmode="numeric" data-in="steps" value="' + esc(S.extras.steps) + '"></label></div></div>';
  }
  function summaryHtml() {
    const w = pasteWorkout();
    if (!hasContent(w)) return '';
    const rec = buildRecord(w);
    let h = '<div class="card"><h2>저장될 내용</h2><div class="stack small">';
    h += '<div>' + esc(mdLabel(rec.date)) + ' (' + esc(dowOf(rec.date)) + ')' + (rec.time ? ' ' + esc(rec.time) : '') + '</div>';
    if (rec.mains.length) h += '<div>' + rec.mains.map((m, i) => '<div>' + (i + 1) + '. ' + esc(m.name) + (m.sets ? ' <span class="num muted">' + (m.kg ? core.fmtKg(m.kg) + 'kg ' : '') + m.sets + '세트 ' + m.reps + '회</span>' : '') + '</div>').join('') + '</div>';
    else h += '<div class="muted">근력 메인 없음</div>';
    h += '<div>부위: ' + esc(rec.parts.join(', ') || '없음') + '</div><div>유형: ' + esc(rec.types.join(', ') || '없음') + '</div>';
    if (rec.absTotal) h += '<div>복근 횟수 합: <span class="num">' + rec.absTotal + '</span>회</div>';
    if (rec.cardio.min || rec.cardio.km) h += '<div>유산소: <span class="num">' + (rec.cardio.min ? rec.cardio.min + '분 ' : '') + (rec.cardio.km ? rec.cardio.km + 'km' : '') + '</span></div>';
    if (rec.newGoals.length && S.goals.length) h += '<div class="warn" style="color:#a86b00">새 운동 목표로 만들어요: ' + esc(rec.newGoals.join(', ')) + '</div>';
    if (S.workouts.find((x) => x.date === rec.date)) h += '<div class="warn">이 날 폰에 기록이 이미 있어요. 저장하면 덮어써요.</div>';
    h += '</div></div>';
    return h;
  }
  function renderSummary() { const el = $('#sumOut'); if (el) el.innerHTML = summaryHtml(); }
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
    else h += '<select class="inp sm" style="width:auto" data-part="' + esc(ex.name) + '" aria-label="부위">' + optsHtml(core.PART_LIST, core.partOf(ex.name, partDict())) + '</select></div>';
    h += '<div class="small muted num" style="margin-top:4px">' + esc(setsLine(ex.sets, ex.name)) + '</div>';
    if (ex.note) h += '<div class="xs muted">메모: ' + esc(ex.note) + '</div>';
    if (!isCardio) {
      const vp = core.volumePreserve(ex.sets);
      h += '<div class="small num" style="margin-top:4px">' + (vp.bodyweight ? '총 ' + vp.totalReps + '회' : '총 볼륨 ' + core.fmtInt(vp.volume) + 'kg, 평균 ' + core.fmtKg(vp.avgKg) + 'kg') + '</div>';
      if (S.linkMode === 'key') { // 운동 목표 표는 운영자 노션에만 있다
        const mt = core.matchGoal(ex.name, S.goals, S.aliases);
        h += '<div class="row" style="margin-top:8px"><span class="tag ' + (mt.name ? 'ok' : 'new') + '">' + (mt.name ? '연결' : '새 목표') + '</span><select class="inp sm grow" data-goal="' + esc(ex.name) + '" aria-label="운동 목표"><option value="">새 목표로 만들기</option>' + optsHtml(S.goals, mt.name || '') + '</select></div>';
      }
    }
    return h + '</div>';
  }
  function pasteOutHtml() {
    const p = S.paste.parsed;
    if (!nonEmpty(S.paste.raw)) return '<div class="empty">운동 앱에서 운동 기록을 열고 「텍스트 복사」나 공유 글을 복사해 여기에 붙여 넣어 주세요.</div>';
    if (!p) return '';
    let h = '';
    const editable = p.bad.filter((b) => b.idx >= 0 && b.why !== '세트가 없어요');
    const dropped = p.bad.filter((b) => b.why === '세트가 없어요');
    const noDate = p.bad.some((b) => b.idx === -1);
    if (editable.length || dropped.length || noDate) {
      h += '<div class="card"><h2 class="c-bad">읽지 못한 줄</h2>';
      for (const b of editable) h += '<div class="badline"><div class="grow"><input class="inp sm" value="' + esc(b.line) + '" data-fix="' + b.idx + '" aria-label="고칠 줄"><div class="why">' + esc(b.why) + ' (고치면 다시 읽어요)</div></div></div>';
      for (const b of dropped) h += '<div class="small" style="margin:8px 0"><span class="c-bad">' + esc(b.line) + '</span> <span class="muted">세트가 없어 빼고 저장해요</span></div>';
      if (noDate) h += '<div class="small c-bad">날짜를 못 읽었어요. 아래에서 날짜를 직접 골라 주세요.</div>';
      h += '</div>';
    }
    h += '<div class="card"><h2>' + esc(p.title || '운동') + '</h2><div class="btnrow"><label class="field grow"><span>날짜</span><input class="inp" type="date" data-in="pdate" value="' + esc(S.paste.date) + '"></label><label class="field grow"><span>시각</span><input class="inp" type="time" data-in="ptime" value="' + esc(S.paste.time) + '"></label></div>';
    h += '<label class="field"><span>메모</span><textarea class="inp short" data-in="pnote" placeholder="컨디션, 특이사항">' + esc(S.paste.note) + '</textarea></label></div>';
    if (p.exercises.length) h += '<div class="card"><h2>종목 ' + p.exercises.length + '개</h2>' + p.exercises.map(exerciseCard).join('') + '</div>';
    h += extrasHtml() + '<div id="sumOut">' + summaryHtml() + '</div>';
    const blocked = editable.length > 0 && !S.paste.ignoreBad;
    const w = pasteWorkout();
    h += '<div class="card" style="background:none;box-shadow:none;padding:0 4px"><button class="btn" data-act="save" ' + (blocked || !hasContent(w) || S.busy ? 'disabled' : '') + '>' + (S.busy ? '저장하는 중' : '저장') + '</button>';
    if (blocked) h += '<div style="text-align:center"><button class="link" data-act="ignorebad">빨간 줄은 빼고 저장하기</button></div>';
    return h + '</div>';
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
  // ---------- 글이나 사진으로 적기: AI 가 읽어 종목과 세트 입력에 채운다 (0.7.0, 사진은 0.9.2, 연결 키가 있는 폰에서만) ----------
  const PHOTO_PICK = 4, PHOTO_PARTS = 6; // 한 번에 고르는 사진 수, 나눈 조각까지 보내는 장 수
  const touchy = () => !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  const photoBtn = (ic, label, attr, off) => '<label class="btn gray' + (off ? ' off' : '') + '" role="button">' + ICON[ic] + label + '<input type="file" accept="image/*"' + attr + ' data-ai="photo"' + (off ? ' disabled' : '') + ' hidden></label>';
  // 읽는 동안 지금 무엇을 하는지 한 단계씩 보인다(0.11.0, 식단멱살 「AI가 계산하고 있어요」 화면과 같은 방식). 단계는 서버가 실제로 알려 준 것만 넘긴다
  const AI_STEPS = {
    photo: [['shrink', '사진 줄이기', '찍은 곳 정보를 빼고 작게 만들어요'], ['send', '사진 보내기', ''], ['see', '사진 속 글자 읽기', '숫자와 이름표를 줄마다 옮겨 적어요'], ['fill', '종목과 세트 나누기', '무게, 횟수, 시간을 제자리에 넣어요'], ['check', '숫자 맞춰 보기', '사진에 있는 숫자인지 한 번 더 봐요']],
    text: [['send', '적은 글 보내기', ''], ['fill', '종목과 세트 나누기', '무게, 횟수, 시간을 제자리에 넣어요'], ['check', '숫자 맞춰 보기', '글에 있는 숫자인지 한 번 더 봐요']],
  };
  let aiTick = null;
  function progStart(kind, n) {
    const ms = (S.aiMs && S.aiMs[kind]) || [], est = ms.length ? Math.max(1, Math.round(ms.slice().sort((a, b) => a - b)[Math.floor(ms.length / 2)] / 1000)) : 0;
    const G = S.paste.prog = { kind, n: n || 0, i: 0, d: {}, t0: Date.now(), est, img: '', again: false, ctl: {} };
    clearInterval(aiTick);
    aiTick = setInterval(() => { if (S.paste.prog !== G) { clearInterval(aiTick); return; } progSec(); }, 1000);
    return G;
  }
  const progSay = (G) => { const s = Math.floor((Date.now() - G.t0) / 1000), slow = s > Math.max(12, G.est * 2); return s + '초' + (slow ? ', 평소보다 오래 걸려요. 계속 읽고 있어요' : ', 보통 ' + (G.est ? G.est + '초' : G.kind === 'photo' ? '4~10초' : '3~6초')); };
  function progSec() { const el = $('#aiSec'), G = S.paste.prog; if (el && G) el.textContent = progSay(G); }
  const progState = (G, i) => (i < G.i ? 'ok' : i === G.i ? 'run' : 'wait');
  const progBody = (G, i) => { const st = AI_STEPS[G.kind][i]; return G.d[st[0]] || (progState(G, i) === 'ok' ? '' : st[2]); };
  const progIc = (s, i) => (s === 'ok' ? ICON.check : s === 'run' ? '<span class="spin">' + ICON.refresh + '</span>' : '<b class="num">' + (i + 1) + '</b>');
  function progHtml() {
    const G = S.paste.prog, st = AI_STEPS[G.kind];
    return '<div class="aip" id="aiProg" aria-busy="true"><div class="aip-h">' + (G.kind === 'photo' ? '<span class="aip-f"><img id="aiThumb" alt="" ' + (G.img ? 'src="' + G.img + '"' : 'hidden') + '><i></i></span>' : '') +
      '<div class="grow"><b class="aip-t" role="status">' + (G.kind === 'photo' ? '사진을 읽고 있어요' : '적은 글을 읽고 있어요') + '</b><span class="small muted num" id="aiSec">' + esc(progSay(G)) + '</span></div></div>' +
      '<ol class="aip-l">' + st.map((x, i) => { const s = progState(G, i); return '<li class="' + s + '" data-ps="' + i + '" data-st="' + s + '"><span class="aip-i">' + progIc(s, i) + '</span><div class="grow"><b>' + x[1] + '</b><span class="aip-b num">' + esc(progBody(G, i)) + '</span></div></li>'; }).join('') + '</ol>' +
      '<div class="btnrow"><button class="btn gray sm" data-act="aibg">기다리지 않기</button><button class="btn gray sm fit" data-act="aistop">그만두기</button></div>' +
      '<p class="xs muted" style="margin:8px 0 0">다른 화면을 봐도 계속 읽고, 끝나면 알려 드려요.</p></div>';
  }
  // 바뀐 줄만 고친다(다시 그리면 도는 표시가 끊긴다)
  function progPaint() {
    const box = $('#aiProg'), G = S.paste.prog;
    if (!box || !G) return;
    const im = $('#aiThumb'); if (im && G.img && im.hidden) { im.src = G.img; im.hidden = false; }
    for (const li of box.querySelectorAll('[data-ps]')) {
      const i = +li.dataset.ps, s = progState(G, i), b = li.querySelector('.aip-b'), t = progBody(G, i);
      if (li.dataset.st !== s) { li.dataset.st = s; li.className = s; li.querySelector('.aip-i').innerHTML = progIc(s, i); }
      if (b.textContent !== t) b.textContent = t;
    }
    progSec();
  }
  // key 단계로 넘어간다(뒤로 가지 않는다). text 는 그 단계에 적을 말
  function progTo(G, key, text) {
    if (S.paste.prog !== G) return;
    const i = AI_STEPS[G.kind].findIndex((x) => x[0] === key);
    if (i < 0) return;
    if (text !== undefined) G.d[key] = text;
    if (i > G.i) G.i = i;
    progPaint();
  }
  const cut1 = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
  // 서버가 보낸 진행 알림(api.parse)을 단계로 바꾼다
  function progFrom(G, s, m) {
    const pic = G.kind === 'photo', size = G.kb ? ' (' + G.kb + ')' : '';
    if (s === 'send') progTo(G, 'send', m.p + '% 보냈어요' + size);
    else if (s === 'sent') progTo(G, 'send', '다 보냈어요' + size);
    else if (s === 'got') progTo(G, pic ? 'see' : 'fill');
    else if (s === 'see') { if (m.n) progTo(G, 'see', m.n + '줄 읽었어요. 「' + cut1(m.t || '', 24) + '」'); }
    else if (s === 'fill') { if (m.n) G.d.see = m.n + '줄 읽었어요'; progTo(G, 'fill', m.k ? m.k + '종목째, ' + m.names[m.names.length - 1] : undefined); }
    else if (s === 'again') { G.i = Math.max(0, AI_STEPS[G.kind].findIndex((x) => x[0] === (pic ? 'see' : 'fill'))); G.d.see = G.d.fill = ''; G.d[pic ? 'see' : 'fill'] = '한 번 막혀서 다시 읽고 있어요'; progPaint(); }
  }
  function progEnd(G, ok) {
    clearInterval(aiTick);
    if (ok) { const ms = Date.now() - G.t0, a = { ...(S.aiMs || {}) }; a[G.kind] = [...(a[G.kind] || []), ms].slice(-5); S.aiMs = a; store.setSetting('aiMs', a); } // 다음에 「보통 N초」로 보인다(폰에만)
    if (S.paste.prog === G) S.paste.prog = null;
  }
  function aiBoxInner() {
    const P = S.paste, busy = P.busy;
    if (busy && P.prog) return progHtml();
    return '<label class="field" style="margin:0"><span>글이나 사진으로 적기</span><textarea class="inp aitext" id="rawText" data-in="raw" spellcheck="false" placeholder="헤비에서 복사한 글을 붙여넣거나 말하듯 적어 주세요.&#10;예: 어제 벤치 60에 10개 3세트, 러닝 20분"' + (busy ? ' readonly' : '') + '>' + esc(P.raw) + '</textarea></label>' +
      (P.err ? '<p class="small c-bad" role="alert" style="margin:8px 0 0">' + esc(P.err) + '</p>' + (P.pics ? '<button class="btn gray sm" style="margin-top:8px" data-act="aiagain">' + ICON.refresh + '올린 사진 다시 읽기</button>' : '') : '') +
      '<button class="btn sub" style="margin-top:12px" data-act="airead"' + (busy ? ' disabled aria-busy="true"' : '') + '>AI로 채우기</button>' +
      '<div class="btnrow" style="margin-top:8px">' + (touchy() ? photoBtn('camera', '사진 찍기', ' capture="environment"', busy) + photoBtn('image', '앨범에서', ' multiple', busy) : photoBtn('image', '사진 올리기', ' multiple', busy)) + '</div>' +
      '<p class="xs muted" style="margin:8px 0 0">자전거나 러닝머신 계기판, 워치나 운동 앱 화면, 운동 노트를 읽어요. 글과 사진은 클로드 AI로 보내 읽고, 입력란에 채워 드려요. 보고 저장하면 끝나요.</p>';
  }
  const aiBoxHtml = () => '<div class="card" id="aiBox">' + aiBoxInner() + '</div>';
  function renderAiBox() { const el = $('#aiBox'); if (el) el.innerHTML = aiBoxInner(); }
  // 사진을 줄여 JPEG 로 바꾼다. 새로 그리므로 찍은 곳(GPS) 같은 사진 속 정보는 빠진다
  function openImg(file) {
    return new Promise((ok, no) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => ok({ im, free: () => URL.revokeObjectURL(u) });
      im.onerror = () => { URL.revokeObjectURL(u); no(new Error('사진 열기')); };
      im.src = u;
    });
  }
  function drawJpg(im, y, h, dw, dh, q) {
    const c = doc.createElement('canvas'); c.width = dw; c.height = dh;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, dw, dh);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, y, im.naturalWidth, h, 0, 0, dw, dh);
    const s = c.toDataURL('image/jpeg', q); c.width = c.height = 0;
    return s;
  }
  const breathe = () => new Promise((r) => setTimeout(r, 30)); // 사진을 줄이는 동안 화면이 멈추지 않게 한 번 쉰다
  async function readPhotos(files, on) {
    const out = { parts: [], thumbs: [], day: '' }, each = Math.floor(PHOTO_PARTS / files.length);
    for (const [i, f] of files.entries()) {
      on(i, out); await breathe();
      const { im, free } = await openImg(f);
      try {
        const w = im.naturalWidth, h = im.naturalHeight, tall = h > w * 2.4, k = Math.min(1, 720 / (tall ? w : Math.max(w, h)), 6000 / h);
        if (!w || !h) throw new Error('사진 크기');
        for (const c of core.photoCuts(w, h, each)) out.parts.push(drawJpg(im, c.y, c.h, c.dw, c.dh, .85).split(',')[1]);
        out.thumbs.push({ tall, src: drawJpg(im, 0, h, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), .7) });
      } finally { free(); }
      const head = await f.slice(0, 65536).arrayBuffer().then((b) => new TextDecoder('latin1').decode(b), () => '');
      const d = core.photoDay(f.name, head, core.todayKST());
      if (d > out.day) out.day = d;
    }
    return out;
  }
  async function aiPhoto(list) {
    const P = S.paste, all = [...list], files = all.slice(0, PHOTO_PICK);
    if (P.busy || !files.length) return;
    clearTimeout(parseTimer); parseTimer = null;
    P.busy = 'photo'; P.err = ''; P.pics = null;
    const G = progStart('photo', files.length);
    renderAiBox();
    let pics = null;
    try { pics = await readPhotos(files, (i, o) => { if (i && !G.img) G.img = o.thumbs[0].src; progTo(G, 'shrink', files.length > 1 ? files.length + '장 가운데 ' + (i + 1) + '장째' : undefined); }); } catch (e) { pics = null; }
    if (WM.native && WM.native.dropShots) WM.native.dropShots(); // 앱이 찍어 둔 임시 사진은 바로 지운다
    P.busy = false;
    if (S.paste.prog !== G) return; // 그만뒀다
    if (!pics) { progEnd(G); P.err = '이 사진은 열 수 없어요. 화면 캡처나 JPG 사진으로 올려 주세요.'; renderAiBox(); return; }
    if (all.length > PHOTO_PICK) toast('사진은 한 번에 ' + PHOTO_PICK + '장까지 읽어요');
    pics.n = files.length;
    await aiRead(pics, G);
  }
  const kbTxt = (parts) => { const b = parts.reduce((a, s) => a + s.length * 0.75, 0); return b > 1048576 ? core.round1(b / 1048576) + 'MB' : Math.max(1, Math.round(b / 1024)) + 'KB'; };
  // 읽던 것을 그만둔다. 사진은 남겨 두어 다시 고르지 않아도 된다
  function aiStop() {
    const P = S.paste, G = P.prog;
    if (!G) return;
    const stop = G.ctl.stop;
    progEnd(G); P.busy = false; if (stop) stop();
    if (S.tab === 'rec' && !S.sheet) render();
    toast('읽기를 그만뒀어요');
  }
  async function aiRead(pics, G) {
    const P = S.paste, raw = P.raw.trim(), rec = WM.mods.rec;
    clearTimeout(parseTimer); parseTimer = null;
    if (P.busy) return;
    if (!raw && !pics) { toast('운동한 내용을 먼저 적어 주세요'); return; }
    if (!S.ai) { if (G) progEnd(G); toast('AI 읽기는 아직 쓸 수 없어요'); return; }
    P.busy = pics ? 'photo' : true; P.err = ''; P.pics = pics || null;
    if (!G) { G = progStart(pics ? 'photo' : 'text', pics ? pics.n : 0); renderAiBox(); }
    if (pics) { G.img = pics.thumbs[0].src; G.kb = kbTxt(pics.parts); G.d.shrink = (pics.n || 1) + '장을 ' + G.kb + '로 줄였어요'; }
    progTo(G, 'send', '');
    let p = null, err = '';
    try {
      const n = rec.names();
      const ai = await api.parse({ text: raw, today: core.todayKST(), names: n.all, recent: n.recent, ...(pics ? { photos: pics.parts } : {}) }, (s, m) => progFrom(G, s, m), G.ctl);
      if (S.paste.prog !== G) return; // 그만뒀다
      p = core.fromAi(ai, { text: raw, today: core.todayKST(), canon: canonName, known: rec.known, unitOf: unitFor, lastKg: rec.lastKg, photo: !!pics });
      if (!p.exercises.length && !p.futsal && !p.km && !p.min && !p.steps) {
        err = pics ? '사진에서 운동 기록을 찾지 못했어요.' + (p.unread.length ? ' (' + p.unread[0] + ')' : '') + ' 숫자가 크게 보이게 다시 찍어 주세요.' : '운동 기록을 찾지 못했어요. 종목과 횟수를 넣어 다시 적어 주세요.';
        p = null;
      }
    } catch (e) { if (S.paste.prog !== G) return; err = e.code ? e.message + '.' : '읽다가 문제가 생겼어요. 다시 해 주세요.'; p = null; }
    if (p) {
      const sets = p.exercises.flatMap((x) => x.sets), bad = sets.filter((s) => s.ok === false).length;
      G.d.fill = p.exercises.length ? p.exercises.length + '종목, ' + sets.length + '세트' : '풋살, 유산소';
      progTo(G, 'check', bad ? '확인할 숫자 ' + bad + '곳이 있어요' : '숫자가 모두 맞아요');
      await new Promise((r) => setTimeout(r, 450)); // 맞춰 본 결과를 읽을 짬
      if (S.paste.prog !== G) return;
    }
    progEnd(G, !!p);
    P.busy = false;
    if (p) {
      const why = rec.fill(p, raw, pics);
      if (!why) { S.paste = { raw: '', parsed: null, date: '', time: '', note: '', dateTouched: false, ignoreBad: false }; S.mode = 'session'; if (!S.sheet) { render(); if (S.tab === 'rec') root.scrollTo(0, 0); } toast(p.exercises.length ? p.exercises.length + '종목을 채웠어요. 보고 저장해 주세요' : '채웠어요. 보고 저장해 주세요', 0, S.tab === 'rec' ? null : { label: '보기', fn: () => goTab('rec') }); return; }
      err = why;
    } else if (raw) {
      // AI 가 막혀도 헤비 글은 앱이 직접 읽을 수 있다
      reparse();
      if (P.parsed.exercises.length) { S.mode = 'paste'; err += ' 앱이 읽은 결과를 아래에 보여 드려요.'; }
    }
    P.err = err;
    if (S.tab === 'rec' && !S.sheet) render(); else toast(err);
  }
  function pasteHtml() {
    if (S.ai) return '<div class="top"><h1>글이나 사진으로 적기</h1><button class="link" data-act="mode" data-v="session">직접 기록으로</button></div>' + aiBoxHtml() + '<div id="pasteOut">' + (S.paste.err && S.paste.parsed && S.paste.parsed.exercises.length ? pasteOutHtml() : '') + '</div>';
    return '<div class="top"><h1>기록 붙여넣기</h1><button class="link" data-act="mode" data-v="session">직접 기록으로</button></div>' +
      '<div class="card"><label class="field" style="margin:0"><span>다른 운동 앱의 기록 글</span><textarea class="inp" id="rawText" data-in="raw" placeholder="여기에 붙여 넣어 주세요" spellcheck="false">' + esc(S.paste.raw) + '</textarea></label></div><div id="pasteOut">' + pasteOutHtml() + '</div>';
  }
  async function savePaste() {
    const w = pasteWorkout();
    if (!hasContent(w)) { toast('저장할 내용이 없어요'); return; }
    const r = await saveWorkout(w);
    if (!r) return;
    S.paste = { raw: '', parsed: null, date: '', time: '', note: '', dateTouched: false, ignoreBad: false };
    S.extras = { futsal: false, km: '', min: '', steps: '' };
    S.mode = 'session'; S.tab = 'home';
    if (r.openDiff) S.sheet = 'compare';
    render(); toast(r.msg, 4800);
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
  // 한 날을 노션과 맞춘다. 결과: created, updated, same, diff, failed
  // 그 날짜 행이 이미 있으면(0.11.0): 앱이 마지막으로 본 그대로이거나 있던 것에 덧붙이기만 한 기록이면 묻지 않고 그 행을 고친다.
  // 그 사이 노션에서 바뀐 값이 있어 덮으면 사라질 것이 있을 때만 대조 화면을 연다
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
      const known = !!pv.sig && pv.sig === w.seen;
      if (!pv.diffs.length && !(pv.words && (known || pv.adds))) {
        await saveCompare(w.date, { exists: true, diffs: [], choice: 'same' });
        await clearOutbox(w.date);
        await keepSeen(w.date, pv.sig);
        return { status: 'same' };
      }
      if (known || pv.adds) {
        const r = await api.save('commit', rec);
        await afterCommit(w.date, r, 'update');
        return { status: 'updated', result: r };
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
  // 폰이 마지막으로 본 노션 행의 지문을 그날 기록에 적어 둔다
  async function keepSeen(date, sig) {
    const w = S.workouts.find((x) => x.date === date);
    if (!w || !sig || w.seen === sig) return;
    w.seen = sig; await store.put('workouts', w);
  }
  async function afterCommit(date, r, choice) {
    if (r.newGoals && r.newGoals.length) { S.goals = [...new Set([...S.goals, ...r.newGoals])]; await store.setSetting('goals', S.goals); }
    await saveCompare(date, { exists: choice !== 'new', diffs: [], choice, pageUrl: r.pageUrl });
    await clearOutbox(date);
    await keepSeen(date, r.sig);
  }
  // 하루 기록을 폰에 저장하고, 연결돼 있으면 노션에도 보낸다. 결과 글과 대조 시트 여부를 돌려준다
  async function saveWorkout(w) {
    if (S.busy) return null;
    S.busy = true;
    try {
      const thisMon = core.mondayOf(core.todayKST());
      const before = WM.mods.plan.view().d;
      await store.put('workouts', w);
      const i = S.workouts.findIndex((x) => x.date === w.date);
      if (i >= 0) S.workouts[i] = w; else S.workouts.push(w);
      sortWorkouts(); touch();
      let msg = '저장했어요', openDiff = false;
      if (S.configured) {
        const r = await syncDay(w);
        if (r.status === 'created') msg = '폰과 노션에 저장했어요' + (r.result.newGoals && r.result.newGoals.length ? '. 새 목표 ' + r.result.newGoals.length + '개' : '');
        else if (r.status === 'updated') msg = '폰에 저장하고, 노션 ' + mdLabel(w.date) + ' 기록도 고쳤어요' + (r.result.newGoals && r.result.newGoals.length ? '. 새 목표 ' + r.result.newGoals.length + '개' : '');
        else if (r.status === 'same') msg = '노션과 같아서 그대로 뒀어요';
        else if (r.status === 'diff') { openDiff = true; msg = '노션 기록이 그 사이 바뀌었어요. 남길 쪽을 골라 주세요'; }
        else msg = '폰에는 저장했어요. 노션에는 못 보냈어요 (' + r.error + '). 다음에 다시 보낼게요';
      }
      const pv = WM.mods.plan.view();
      if (w.date >= thisMon && pv.p && pv.d !== before) msg += '. 이번 주 계획 ' + pv.p + '세트 중 ' + pv.d + '세트';
      notifyLater();
      return { msg, openDiff };
    } finally { S.busy = false; }
  }
  // 내 노션(token)에 연결돼 있으면 노션 행도 휴지통으로 옮긴다. 안 그러면 다음에 맞출 때 되살아난다. 옮긴 행 id 를 돌려줘 되돌리기에 쓴다
  async function deleteWorkout(date) {
    let gone = [];
    if (S.linkMode === 'token') { gone = await WM.link.remove(date); await store.del('compares', date); }
    await store.del('workouts', date);
    S.workouts = S.workouts.filter((x) => x.date !== date);
    await clearOutbox(date);
    touch();
    notifyLater();
    return gone;
  }
  // 기록이 바뀌면 폰 알림을 다시 예약한다(notify.js, 앱에서만)
  let notifyTimer = null;
  function notifyLater() { clearTimeout(notifyTimer); notifyTimer = setTimeout(() => { if (WM.mods.notify) WM.mods.notify.reschedule(); }, 400); }
  async function resolveCompare(choice) {
    const d = S.sheetData;
    if (!d) return;
    const w = S.workouts.find((x) => x.date === d.date);
    if (choice === 'overwrite' && w) {
      try {
        const r = await api.save('commit', buildRecord(w));
        await afterCommit(d.date, r, 'overwrite');
        toast('앱 결과로 노션을 덮어썼어요');
      } catch (e) { toast('덮어쓰지 못했어요: ' + e.message); return; }
    } else {
      await saveCompare(d.date, { exists: true, diffs: d.diffs, pageUrl: d.pageUrl, choice: 'keep' });
      await clearOutbox(d.date);
      toast('노션 그대로 뒀어요');
      autoSync({ force: true }); // 폰 기록도 노션 값으로 바꾼다
    }
    S.sheet = null; S.sheetData = null; render();
  }
  // 못 보낸 기록을 보낸다. 화면은 건드리지 않고 수만 돌려준다
  async function sendOutbox() {
    let sent = 0, fail = 0, diff = 0;
    for (const o of [...S.outbox]) {
      if (o.state === 'diff') continue;
      const w = S.workouts.find((x) => x.date === o.date);
      if (!w) { await clearOutbox(o.date); continue; }
      const r = await syncDay(w);
      if (r.status === 'failed') fail++; else if (r.status === 'diff') diff++; else sent++;
    }
    return { sent, fail, diff };
  }
  async function flushOutbox() {
    if (!S.configured) { toast('마이에서 노션 연결부터 해 주세요'); return; }
    const { sent, fail, diff } = await sendOutbox();
    render();
    toast(fail ? '아직 못 보낸 기록 ' + fail + '건' : diff ? '노션과 다른 기록 ' + diff + '건. 홈에서 대조해 주세요' : sent ? '보냈어요' : '보낼 기록이 없어요');
  }
  // 노션에 보낸 적도, 대조한 적도 없는 폰 기록(연결하기 전에 저장한 날, 다른 앱에서 가져온 날)
  async function phoneOnlyList() {
    const done = new Set((await store.all('compares')).map((c) => c.date)), wait = new Set(S.outbox.map((o) => o.date));
    return S.workouts.filter((w) => w.source !== 'notion' && !done.has(w.date) && !wait.has(w.date));
  }
  async function countPhoneOnly() { S.phoneOnly = S.configured ? (await phoneOnlyList()).length : 0; }
  // 누를 때만 보낸다(시험 삼아 적은 기록이 노션에 저절로 쌓이지 않게). 한 번에 40일까지, 내 노션(token)은 처음 옮기는 날이 많아 200일까지
  async function sendPhoneOnly() {
    if (!S.configured || S.syncing) return;
    const all = await phoneOnlyList(), list = all.slice(S.linkMode === 'token' ? -200 : -40);
    if (!list.length) { toast('보낼 기록이 없어요'); return; }
    S.syncing = true; nChipRefresh();
    let sent = 0, diff = 0, fail = 0, i = 0;
    try {
      for (const w of list) {
        toast('노션으로 보내는 중 ' + (++i) + ' / ' + list.length, 30000);
        const r = await syncDay(w);
        if (r.status === 'failed') { fail++; if (fail >= 3) break; } else if (r.status === 'diff') diff++; else sent++;
      }
    } finally { S.syncing = false; S.sheetData = null; }
    await countPhoneOnly(); render();
    toast('노션으로 ' + sent + '일 보냈어요' + (diff ? '. 노션과 다른 ' + diff + '일은 홈에서 골라 주세요' : '') + (fail ? '. ' + fail + '일은 못 보냈어요' : '') + (all.length > list.length ? '. 아직 ' + (all.length - list.length) + '일 남았어요' : ''), 4800);
  }
  function compareHtml() {
    const d = S.sheetData;
    if (!d) return '';
    let h = '<div class="panel"><div class="top"><h1>노션에 이미 있어요</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
    h += '<div class="card"><p class="small" style="margin-top:0">' + esc(mdLabel(d.date)) + ' 기록이 노션에 있고, 앱 결과와 달라요.</p><table class="diff"><thead><tr><th>항목</th><th>노션</th><th>앱</th></tr></thead><tbody>';
    for (const x of d.diffs) h += '<tr><td>' + esc(x.field) + '</td><td class="num">' + esc(x.notion) + '</td><td class="num">' + esc(x.app) + '</td></tr>';
    h += '</tbody></table>' + (d.pageUrl ? '<p class="xs" style="margin-bottom:0"><a href="' + esc(d.pageUrl) + '" target="_blank" rel="noopener">노션에서 열기</a></p>' : '') + '</div>';
    h += '<div class="card" style="background:none;box-shadow:none"><div class="stack"><button class="btn" data-act="overwrite">앱 결과로 덮어쓰기</button><button class="btn gray" data-act="keep">노션 그대로 두기</button></div></div></div>';
    return h;
  }

  // ---------- 개인 연결(노션) ----------
  async function saveConfig() {
    const key = $('#cfgKey').value.trim(), base = $('#cfgBase').value.trim();
    const before = await linkId();
    if (key) await store.setSetting('appKey', key);
    await store.setSetting('apiBase', base); // 비워 두면 같은 주소
    S.apiBase = base;
    $('#cfgKey').value = '';
    await linked(before, (await api.configured()) ? '저장했어요' : '앱 키가 아직 없어요');
  }
  // 어디에 이어져 있나: key, 표 id, 빈 글자
  async function linkId() { const m = await api.mode(); if (m !== 'token') return m; const l = await WM.link.get(); return l.dbId; }
  // 연결이 바뀐 뒤 할 일. 다른 표로 바꿨으면 「보냈다」는 표시를 지우고, 앞 표에서 가져온 날도 폰 기록으로 바꿔 새 표로 보낼 수 있게 한다
  async function linked(before, msg) {
    const now = await linkId(), last = before || (await store.getSetting('linkLast', ''));
    if (now && last && last !== now) {
      await store.clear('compares'); await store.clear('outbox'); S.outbox = [];
      for (const w of S.workouts) if (w.source === 'notion') { w.source = 'phone'; await store.put('workouts', w); }
      S.lastSync = 0; await store.setSetting('lastSync', 0);
    }
    if (now) await store.setSetting('linkLast', now);
    if (now !== last) await store.setSetting('importVer', 0);
    await loadLink();
    if (S.linkMode === 'token') { S.goals = []; await store.setSetting('goals', []); } // 운동 목표 표는 운영자 노션에만 있다
    if (S.linkMode !== 'key' && WM.mods.plan) WM.mods.plan.detach();
    S.syncErr = ''; S.importMsg = ''; S.healthMsg = '';
    if (msg) toast(msg);
    await countPhoneOnly();
    render(); if (S.sheet) renderSheet();
    if (S.configured) await autoSync({ force: true });
  }
  async function refreshGoals() {
    try { const g = await api.goalInfo(); S.goals = g.goals; await store.setSetting('goals', S.goals); if (WM.mods.plan) WM.mods.plan.fromGoals(g.plan); } catch (e) { /* 다음에 */ }
  }
  // 노션 기록을 폰에 넣는다. 폰에서 직접 저장한 날(기록, 붙여넣기)은 건드리지 않는다.
  // 세트도 유산소도 풋살도 없는 행(휴식, 부상, 감기)은 운동한 날로 넣지 않는다.
  async function importRecords(from, quiet) {
    const out = $('#importOut');
    const res = { ok: false, changed: 0, removed: 0, error: '' };
    if (!S.configured) { S.importMsg = '노션 연결부터 해 주세요'; if (out) out.textContent = S.importMsg; res.error = S.importMsg; return res; }
    if (!quiet) { S.importMsg = '가져오는 중'; if (out) out.textContent = S.importMsg; }
    try {
      from = from || '2026-01-01';
      const recs = await api.records(from);
      let n = 0, skip = 0, empty = 0;
      for (const r of recs) {
        const local = S.workouts.find((x) => x.date === r.date);
        // 폰에서 직접 저장한 날은 그대로 둔다. 단 비교 화면에서 「노션 그대로」를 고른 날은 노션 기록으로 바꾼다
        if (local && local.source !== 'notion') {
          const cp = await store.get('compares', r.date);
          if (!(cp && cp.choice === 'keep')) {
            // 폰 기록에 메모가 없거나 시험용 Hevy 주소면 노션의 메모와 주소만 가져온다(세트는 폰 기록 그대로)
            const nn = r.memo || core.noteFromDetail(r.detail, true), hv0 = String(r.detail || '').match(/https:\/\/hevy\.com\/workout\/[\w-]+/);
            let ch = false;
            if (!String(local.note || '').trim() && nn) { local.note = nn; ch = true; }
            if (hv0 && (!local.hevyUrl || /\/workout\/test$/.test(local.hevyUrl)) && local.hevyUrl !== hv0[0]) { local.hevyUrl = hv0[0]; ch = true; }
            else if (!hv0 && /\/workout\/test$/.test(local.hevyUrl || '')) { local.hevyUrl = ''; ch = true; }
            if (ch) await store.put('workouts', local);
            skip++; continue;
          }
        }
        const c0 = r.cardio || {};
        if (!Object.keys(r.sets || {}).length && !c0.min && !c0.km && !(r.types || []).includes('풋살')) {
          empty++;
          if (local) { await store.del('workouts', r.date); S.workouts = S.workouts.filter((x) => x.date !== r.date); res.removed++; }
          continue;
        }
        // 노션 AI 가 쓴 세부 기록의 엉터리 이름(세트별, 세트1, 60kg)을 고치고 사전 이름 하나로 묶는다
        const fixedSets = core.repairSets(r.sets || {}, r.detail, r.mains).sets;
        const exercises = canonExercises(Object.entries(fixedSets).map(([name, sets]) => ({ name, note: '', sets: sets.map(([kg, reps]) => ({ kg: kg || null, reps, sec: null, km: null, type: 'n' })) })));
        // 세부 기록에 이름이 적힌 유산소(스피닝, 러닝)는 종목으로 넣고, 남은 시간과 거리만 그날 유산소로 둔다(0.11.0)
        const runs = core.cardioFromDetail(r.detail), sumOf = (k) => runs.reduce((a, x) => a + (+x[k] || 0), 0);
        const left = (v, u, tol) => { const d = core.round2((+v || 0) - u); return d > tol ? d : 0; };
        const c = { min: left(c0.min, sumOf('sec') / 60, 0.1), km: left(c0.km, sumOf('km'), 0.02) };
        if (runs.length) exercises.push(...canonExercises(runs.map((x) => ({ name: x.name, note: '', sets: [{ kg: null, reps: null, sec: x.sec, km: x.km, type: 'n' }] }))));
        const hv = String(r.detail || '').match(/https:\/\/hevy\.com\/workout\/[\w-]+/);
        const w = { date: r.date, time: r.time || '', title: '노션 기록', note: r.memo || core.noteFromDetail(r.detail, Object.keys(fixedSets).length > 0), hevyUrl: hv ? hv[0] : '', exercises, cardio: (c.min || c.km) ? { min: c.min || 0, sec: 0, km: c.km || 0, steps: 0 } : null, futsal: (r.types || []).includes('풋살'), source: 'notion', from: r.from || '', seen: WM.nt.sigOf(r) };
        n++;
        const bare = (x) => JSON.stringify({ ...x, seen: '' });
        if (local && local.seen === w.seen && bare(local) === bare(w)) continue; // 바뀐 것이 없다
        await store.put('workouts', w);
        if (local && bare(local) === bare(w)) { local.seen = w.seen; continue; } // 지문만 새로 적는다
        const i = S.workouts.findIndex((x) => x.date === r.date);
        if (i >= 0) S.workouts[i] = w; else S.workouts.push(w);
        res.changed++;
      }
      // 노션에서 지운 날은 폰에서도 지운다(노션에서 온 날만). 한꺼번에 6일 넘게 비면 읽기가 덜 된 것일 수 있어 그대로 둔다
      const got = new Set(recs.map((r) => r.date));
      const gone = recs.length ? S.workouts.filter((w) => w.source === 'notion' && w.date >= from && w.date <= core.todayKST() && !got.has(w.date)) : [];
      if (gone.length <= 5) for (const w of gone) { await store.del('workouts', w.date); S.workouts = S.workouts.filter((x) => x !== w); res.removed++; }
      sortWorkouts(); touch();
      await refreshGoals();
      // 지난 기록에서 종목 이름 짝을 배운다. 직접 고른 짝은 건드리지 않는다
      let learned = 0;
      const la = core.learnAliases(recs, S.goals);
      for (const k of Object.keys(la)) {
        if (Object.prototype.hasOwnProperty.call(S.aliases, k)) continue;
        S.aliases[k] = la[k]; await store.setDict('aliases', k, la[k]); learned++;
      }
      learned += await linkGoals();
      S.importMsg = '노션 기록 ' + n + '일' + (skip ? ', 폰에서 적은 ' + skip + '일' : '') + (learned ? ', 이름 짝 ' + learned + '개 배움' : '');
      S.lastSync = Date.now(); await store.setSetting('lastSync', S.lastSync);
      res.ok = true;
    } catch (e) { res.error = e.message; S.importMsg = '가져오지 못했어요: ' + e.message; }
    const o2 = $('#importOut'); if (o2) o2.textContent = S.importMsg;
    return res;
  }
  // 앱을 열 때: 처음이면 올해 기록 전부, 아니면 최근 3주를 노션에서 다시 읽는다(노션 AI 로 넣은 날도 홈에 뜨게)
  const IMPORT_VER = 6;
  // 폰에서 저장해 노션에 보낸 날을 그 뒤에 노션에서 고쳤는지 본다(최근 2주). 다르면 덮지 않고 홈 위에 대조 줄을 띄운다
  async function checkSentDays() {
    const from = core.addDays(core.todayKST(), -14);
    let diff = 0;
    for (const w of S.workouts.filter((x) => x.date >= from && x.source !== 'notion')) {
      const cp = await store.get('compares', w.date);
      if (!cp || !cp.choice || cp.choice === 'keep') continue; // 아직 안 보낸 날, 고르는 중인 날
      const pv = await api.save('preview', buildRecord(w));
      if (!pv.exists || !pv.diffs.length) continue;
      await saveCompare(w.date, { exists: true, diffs: pv.diffs, pageUrl: pv.pageUrl, choice: null });
      await setOutbox(w.date, 'diff');
      diff++;
    }
    return diff;
  }
  // 노션과 맞추기: 못 보낸 기록 보내기 → 노션 기록 읽기. 저절로 돌 때(앱을 열 때, 돌아올 때, 홈이 떠 있는 동안 5분마다)는 최근 3주만,
  // 홈의 노션 버튼을 누르면(manual) 올해 전부를 읽고 보낸 날이 노션에서 바뀌었는지도 본다
  let syncAt = 0;
  async function autoSync(opts) {
    const manual = !!(opts && opts.manual), force = !!(opts && opts.force);
    if (!S.configured) return;
    if (S.syncing) { if (manual) toast('지금 노션과 맞추고 있어요'); return; }
    if (!manual && !force && Date.now() - syncAt < 120e3) return;
    syncAt = Date.now();
    // 읽는 방식이 바뀌면(IMPORT_VER) 한 번은 올해 기록을 전부 다시 읽는다. 2: 옛 세부 기록, 메인 숫자, 빈 행 빼기. 3: 세부 기록의 메모(컨디션, 유산소, 풋살 내용). 4: 엉터리 종목 이름 고치기, 사전 이름 하나로. 5: 폰 기록에 빠진 노션 메모 채우기. 6: 유산소 종목 이름
    const ver = await store.getSetting('importVer', 0);
    const first = ver < IMPORT_VER || (S.linkMode === 'key' && !S.workouts.some((w) => w.source === 'notion'));
    S.syncing = true; nChipRefresh(); if (first && S.tab === 'home' && !S.sheet) render();
    let out = { sent: 0, fail: 0, diff: 0 }, r = { ok: false, changed: 0, removed: 0, error: '' };
    try {
      if (S.outbox.some((o) => o.state !== 'diff')) out = await sendOutbox();
      r = await importRecords(first || manual ? '2026-01-01' : core.addDays(core.mondayOf(core.todayKST()), -21), true);
      if (r.ok && first) await store.setSetting('importVer', IMPORT_VER);
      if (r.ok && manual) out.diff += await checkSentDays();
      await countPhoneOnly();
      S.syncErr = r.ok ? (out.fail ? '못 보낸 기록 ' + out.fail + '건' : '') : r.error;
    } catch (e) { r.ok = false; r.error = e.message; S.syncErr = e.message; }
    finally {
      S.syncing = false;
      const moved = first || manual || r.changed || r.removed || out.sent || out.diff;
      if (!S.sheet && S.tab === 'home' && moved) render();
      else if (!S.sheet && moved && (S.tab === 'report' || S.tab === 'cal')) render(); // 기록, 마이에서 쓰는 중이면 다시 그리지 않는다
      else nChipRefresh();
      if (S.sheet === 'mynotion' && !S.linkUi && !(($('#cfgKey') || {}).value)) renderSheet();
    }
    const say = [];
    if (out.sent) say.push('노션으로 ' + out.sent + '일 보냈어요');
    if (r.changed) say.push('노션에서 ' + r.changed + '일 가져왔어요');
    if (r.removed) say.push('노션에 없는 ' + r.removed + '일을 지웠어요');
    if (out.diff) say.push('노션과 다른 ' + out.diff + '일은 홈에서 골라 주세요');
    if (!r.ok) { if (manual) toast('노션과 맞추지 못했어요: ' + r.error, 4800); }
    else if (out.fail) { if (manual) toast('아직 못 보낸 기록 ' + out.fail + '건', 4800); }
    else if (say.length) toast(say.join('. '), 4800);
    else if (manual) toast('노션과 같아요. 새로 바뀐 게 없어요');
  }
  async function checkHealth() {
    const out = $('#healthOut');
    if (out) out.textContent = '확인하는 중';
    try { const r = await api.health(); S.healthMsg = '서버는 돼요. 노션 ' + (r.notion ? '연결됨' : '연결 안 됨'); }
    catch (e) { S.healthMsg = '문제가 생겼어요: ' + e.message; }
    const o2 = $('#healthOut'); if (o2) o2.textContent = S.healthMsg;
  }

  // ---------- 그리기 ----------
  const mods = () => Object.values(WM.mods || {});
  function tabsHtml() {
    const t = [['home', '홈', ICON.home], ['cal', '캘린더', ICON.cal], ['rec', '기록', ICON.plus], ['report', '리포트', ICON.report], ['my', '마이', ICON.my]];
    return t.map(([k, l, ic]) => k === 'rec'
      ? '<button data-act="tab" data-v="rec" class="plus' + (S.tab === k ? ' on' : '') + '" aria-label="운동 기록"><span class="fab">' + ic + '</span><span>' + l + '</span></button>'
      : '<button data-act="tab" data-v="' + k + '" class="' + (S.tab === k ? 'on' : '') + '" aria-label="' + l + '">' + ic + '<span>' + l + '</span></button>').join('');
  }
  function sheetHtml() {
    if (S.sheet === 'compare') return compareHtml();
    if (S.sheet === 'score') return scoreSheetHtml();
    for (const m of mods()) if (m.sheets && m.sheets[S.sheet]) return m.sheets[S.sheet]();
    return '';
  }
  // 하위 화면(마이의 목표, 백업 등): 식단멱살 페이지처럼 화면 전체를 덮고 왼쪽 위 뒤로 버튼을 둔다.
  // 하위 화면에서 시트를 열면 닫을 때 그 하위 화면으로 돌아간다(sheetBack).
  const PAGES = new Set(), PARENT = {}; // PARENT: 하위 화면의 하위 화면이 돌아갈 곳(요일 고치기 → 주간 계획)
  function renderSheet() {
    const el = $('#sheet');
    if (!S.sheet) { el.hidden = true; el.innerHTML = ''; el.classList.remove('pg'); return; }
    el.innerHTML = sheetHtml();
    el.classList.toggle('pg', PAGES.has(S.sheet));
    el.hidden = false;
  }
  function openSheet(name, data) {
    if (S.sheet && S.sheet !== name && PAGES.has(S.sheet)) S.sheetBack = S.sheet;
    if (PAGES.has(name) && S.sheet !== name) { const el = $('#sheet'); if (el) el.scrollTop = 0; }
    S.sheet = name; if (data !== undefined) S.sheetData = data; renderSheet();
  }
  function closeSheet() {
    const back = S.sheetBack || PARENT[S.sheet]; S.sheetBack = null;
    if (back && back !== S.sheet) { S.sheet = back; S.sheetData = null; renderSheet(); return; }
    S.sheet = null; S.sheetData = null; renderSheet();
  }
  function pageHead(title) { return '<div class="phead"><button class="iconbtn" data-act="close" aria-label="뒤로">' + ICON.left + '</button><div class="t">' + esc(title) + '</div></div>'; }
  function screenHtml() {
    const M = WM.mods || {};
    if (S.tab === 'home') return homeHtml();
    if (S.tab === 'report') return reportHtml();
    if (S.tab === 'rec') return S.mode === 'paste' ? pasteHtml() : M.rec ? M.rec.html() : '';
    if (S.tab === 'cal') return M.cal ? M.cal.html() : '';
    if (S.tab === 'my') return M.my ? M.my.html() : '';
    return '';
  }
  // 움직임(motion.js v1.2, 식단멱살과 같은 키트): 같은 키가 같은 값이면 다시 춤추지 않는다
  const motion = (el) => { try { if (root.Motion && el) root.Motion.play(el); } catch (e) { /* 움직임 없이 */ } };
  function render() {
    $('#tabs').innerHTML = tabsHtml();
    $('#screen').innerHTML = screenHtml();
    renderSheet();
    motion($('#screen'));
  }
  function goTab(t) {
    S.tab = t;
    root.scrollTo(0, 0);
    // 탭을 새로 열면 등장부터 다시 움직인다
    try { if (root.Motion) root.Motion.reset(); } catch (e) { /* 없음 */ }
    if (t === 'report') { const lm = core.addDays(core.mondayOf(core.todayKST()), -7); if (S.rpSeen !== lm) { S.rpSeen = lm; store.setSetting('rpSeen', lm); } }
    render();
  }

  // ---------- 이벤트 ----------
  let parseTimer = null;
  doc.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    if (el.closest('#sheet') && ev.target.id === 'sheet') return;
    const act = el.dataset.act, ds = el.dataset;
    if ((act === 'myprivacy' || act === 'mynotiontpl') && WM.native && WM.native.isNative()) ev.preventDefault();
    try {
      if (act === 'tab') goTab(ds.v);
      else if (act === 'mode') { S.mode = ds.v; S.paste.err = ''; render(); }
      else if (act === 'airead') await aiRead();
      else if (act === 'aiagain') await aiRead(S.paste.pics);
      else if (act === 'aistop') aiStop();
      else if (act === 'aibg') goTab('home');
      else if (act === 'close') { closeSheet(); render(); }
      else if (act === 'update') await startUpdate();
      else if (act === 'save') await savePaste();
      else if (act === 'ignorebad') { S.paste.ignoreBad = true; renderPasteOut(); }
      else if (act === 'flush') await flushOutbox();
      else if (act === 'opendiff') { const c = await store.get('compares', ds.date); if (c) openSheet('compare', { date: ds.date, diffs: c.diffs || [], pageUrl: c.pageUrl || '' }); }
      else if (act === 'overwrite') await resolveCompare('overwrite');
      else if (act === 'keep') await resolveCompare('keep');
      else if (act === 'health') await checkHealth();
      else if (act === 'nsync') { if (S.configured) await autoSync({ manual: true }); else openSheet('mynotion'); }
      else if (act === 'nlink') await WM.mods.my.startLink(ds.v === 'user');
      else if (act === 'nsendphone') await sendPhoneOnly();
      else if (act === 'rest') await toggleRest();
      else if (act === 'score') openSheet('score', { monday: ds.mon || ds.m });
      else if (act === 'toastact') await toastAct();
      else if (act === 'homepart') { if (WM.mods.rec) WM.mods.rec.openPick(ds.v); }
      else if (act === 'homeex') { if (WM.mods.rec) WM.mods.rec.quickAdd([ds.v]); }
      else if (act === 'homert') { if (WM.mods.rec) WM.mods.rec.startRoutine(ds.id); }
      else if (act === 'streak') toast('주 ' + S.prof.days + '일 목표를 ' + core.goalStreak(history()) + '주 연속 채웠어요. 쉼 주는 건너뛰어요');
      else if (act === 'nthide') { S.hide = { ...S.hide, [ds.v]: core.addDays(core.todayKST(), 7) }; await store.setSetting('hide', S.hide); render(); toast('7일 동안 숨길게요'); }
      else if (act === 'gocal') { S.cal.sel = ds.date; S.cal.month = ds.date.slice(0, 7); goTab('cal'); }
      else { for (const m of mods()) if (m.act && (await m.act(act, el, ds))) break; }
    } catch (e) { S.busy = false; toast('문제가 생겼어요: ' + e.message); }
  });
  // 시트 바깥(어두운 곳)을 누르면 닫는다
  doc.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'sheet' && !PAGES.has(S.sheet)) closeSheet(); });
  // 안드로이드 뒤로 가기: 시트 닫기(하위 화면에서 연 시트면 그 화면으로) → 홈 → 앱 끝내기
  if (WM.native) WM.native.onBack(() => {
    if (S.sheet) closeSheet();
    else if (S.tab !== 'home') goTab('home');
    else WM.native.exit();
  });
  doc.addEventListener('input', (ev) => {
    const el = ev.target, k = el.dataset && el.dataset.in;
    if (k === 'raw' && S.ai) {
      // 빈 입력란에 여러 줄이 한 번에 들어오면 붙여넣은 것이다. 버튼을 누르지 않아도 바로 읽는다
      const was = S.paste.raw.trim(); S.paste.raw = el.value;
      // 자판에 따라 글이 나뉘어 들어오므로 조금 기다렸다 읽는다
      if (parseTimer || (!was && el.value.trim().length >= 30 && /\n/.test(el.value.trim()))) { clearTimeout(parseTimer); parseTimer = setTimeout(() => { parseTimer = null; aiRead(); }, 600); }
    }
    else if (k === 'raw') { S.paste.raw = el.value; clearTimeout(parseTimer); parseTimer = setTimeout(() => { parseTimer = null; reparse(); renderPasteOut(); }, 250); }
    else if (k === 'pdate') { S.paste.date = el.value; S.paste.dateTouched = true; renderSummary(); }
    else if (k === 'ptime') { S.paste.time = el.value; S.paste.dateTouched = true; renderSummary(); }
    else if (k === 'pnote') { S.paste.note = el.value; renderSummary(); }
    else if (k === 'km' || k === 'min' || k === 'steps') { S.extras[k] = el.value; renderSummary(); }
    else for (const m of mods()) if (m.input && m.input(el)) break;
  });
  doc.addEventListener('change', async (ev) => {
    const el = ev.target, ds = el.dataset || {};
    try {
      if (ds.ai === 'photo') { const fs = [...(el.files || [])]; el.value = ''; await aiPhoto(fs); }
      else if (ds.in === 'futsal') { S.extras.futsal = el.checked; renderSummary(); }
      else if (ds.part !== undefined) { S.parts[ds.part] = el.value; await store.setDict('parts', ds.part, el.value); touch(); renderPasteOut(); }
      else if (ds.goal !== undefined) { S.aliases[ds.goal] = el.value; await store.setDict('aliases', ds.goal, el.value); renderPasteOut(); }
      else if (ds.fix !== undefined) fixLine(+ds.fix, el.value);
      else for (const m of mods()) if (m.change && (await m.change(el))) break;
    } catch (e) { toast('문제가 생겼어요: ' + e.message); }
  });
  doc.addEventListener('submit', async (ev) => { if (ev.target.id === 'cfgForm') { ev.preventDefault(); await saveConfig(); } });
  // 리포트 접기: 열고 접은 상태를 기억한다(toggle 은 거품이 없어 잡아서 듣는다)
  doc.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (!d || !d.dataset || !d.dataset.fold) return;
    S.rpOpen = { ...S.rpOpen, [d.dataset.fold]: d.open };
    store.setSetting('rpOpen', S.rpOpen);
    if (d.open) motion(d);
  }, true);

  // 다른 파일(rec.js, cal.js, my.js)이 쓰는 도구
  WM.mods = WM.mods || {};
  WM.ui = {
    S, core, store, api, $, esc, toast, render, renderSheet, openSheet, closeSheet, goTab, mdLabel, dowOf, DOW, toNum, nonEmpty, ICON, PAGES, PARENT, pageHead, checkUpdate, getChannel, appInfo, APP_BASE, PLAY_PAGE,
    charSrc, CHAR_READY, signal, scoreOpt, partDict, history, weekOf, isLiftDay, dayKind, setsLine, unitFor, wTxt, wNum, canonName, canonExercises, saveWorkout, deleteWorkout, sortWorkouts, touch, loadAll, loadLink, linkId, linked, setOutbox, syncDay, extrasCardio, aiBoxHtml, readPhotos,
    lic, TILE, THEMES, applyTheme, lastWeekReport, fold, motion, notifyLater, mmdd,
  };

  // ---------- 시작 ----------
  async function init() {
    await loadAll();
    for (const m of mods()) if (m.init) await m.init();
    render();
    if (WM.link) WM.link.listen((d) => { WM.mods.my.linkBack(d).catch((e) => toast('연결하지 못했어요: ' + e.message, 4800)); });
    setTimeout(() => { checkUpdate(); }, 4000);
    notifyLater();
    // 앱으로 돌아오면: 새 버전 확인, 날이 바뀌었으면 다시 그리기, 알림 다시 예약
    let lastDay = core.todayKST();
    if (WM.native && WM.native.onResume) WM.native.onResume(() => { checkUpdate(); notifyLater(); autoSync(); if (WM.mods.body.back) WM.mods.body.back(); if (core.todayKST() !== lastDay) { lastDay = core.todayKST(); if (!S.sheet) render(); } });
    autoSync();
    // 화면으로 돌아왔을 때(2분에 한 번까지), 홈이 떠 있는 동안 5분마다 노션과 맞춘다(식단멱살과 같은 방식)
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') autoSync(); });
    setInterval(() => { if (doc.visibilityState === 'visible' && S.tab === 'home' && !S.sheet && Date.now() - syncAt > 300e3) autoSync(); }, 60e3);
  }
  const start = () => init().catch((e) => { const t = $('#toast'); if (t) { t.textContent = '시작하지 못했어요: ' + e.message; t.hidden = false; } });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);
  WM.app = { state: S, render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
