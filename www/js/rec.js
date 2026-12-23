/* 운동멱살 rec.js: 기록 화면(아래 바 가운데 +).
 * 종목 고르기(부위 탭, 찾기, 최근, 내 종목), 세트 입력(지난번 값, 무게 +-2.5, 횟수 +-1, 완료 체크, 워밍업 표시, 세트 복사),
 * 휴식 타이머(웹판: 화면이 켜져 있을 때 진동과 소리), 루틴 저장과 시작, 고치기(캘린더에서).
 * 체크한 세트만 저장한다. 같은 날 두 번 기록하면 한 날로 합친다. 하던 기록은 폰에 바로 남아 앱을 다시 열어도 이어진다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const ex = () => WM.exdb;
  const S = ui.S, esc = ui.esc, toNum = ui.toNum;
  const doc = root.document;
  const $ = (s) => doc.querySelector(s);

  const blank = () => ({ date: core.todayKST(), mode: 'new', exs: [], act: {}, note: '', futsal: false, km: '', min: '', steps: '', more: false, time: '', url: '', ai: null, over: false });
  S.rec = blank();
  S.pick = { tab: '최근', q: '', sel: [], newPart: '가슴', newM: 'w' };
  S.timer = null;

  // ---------- 종목 정보 ----------
  const M_LABEL = { w: '무게와 횟수', b: '맨몸 횟수', t: '시간', c: '유산소' };
  const Q_SHORT = (q) => (q && q !== '기타' ? q : '');
  function lastOf(name, date, sameDay) {
    const k = core.exKey(name);
    for (let i = S.workouts.length - 1; i >= 0; i--) {
      const w = S.workouts[i];
      if (w.date > date || (!sameDay && w.date === date)) continue;
      const e = (w.exercises || []).find((x) => core.exKey(x.name) === k);
      if (e && e.sets && e.sets.length) return { date: w.date, sets: e.sets };
    }
    return null;
  }
  function metaOf(name) {
    const e = ex().find(name) || S.myEx.find((x) => x.n === name);
    if (e) return e;
    const prev = lastOf(name, '9999-12-31', true);
    const cardio = prev && core.isCardioExercise(name, prev.sets);
    const bw = prev && prev.sets.length && prev.sets.every((s) => !(s.kg > 0));
    const timed = prev && !cardio && prev.sets.every((s) => !(s.reps > 0) && s.sec > 0);
    return { n: name, p: cardio ? '유산소' : core.partOf(name, ui.partDict()), q: '', m: cardio ? 'c' : timed ? 't' : bw ? 'b' : 'w' };
  }
  // 최근 8주 한 종목(마지막 한 날 순)
  function recentNames() {
    const from = core.addDays(core.todayKST(), -56), seen = new Map();
    for (let i = S.workouts.length - 1; i >= 0; i--) {
      const w = S.workouts[i];
      if (w.date < from) break;
      for (const e of w.exercises || []) { const k = core.exKey(e.name); if (!seen.has(k) && !ODD_NAME.test(e.name)) seen.set(k, e.name); }
    }
    return [...seen.values()].slice(0, 30);
  }
  // 기록에만 있는 이름(사전에 없는 것). 옛 메모에서 읽은 이상한 이름(괄호 기호, 메인 번호, 세트 수)은 뺀다
  const ODD_NAME = /[【】\[\]]|메인\s*\d|\d+\s*세트|세트별/;
  function historyNames() {
    const set = new Map();
    for (const w of S.workouts) for (const e of w.exercises || []) if (!ODD_NAME.test(e.name) && !ex().find(e.name)) set.set(core.exKey(e.name), e.name);
    return [...set.values()];
  }

  // ---------- 세트 ----------
  const sv = (v) => (v === null || v === undefined || v === '' ? '' : String(v));
  // 파운드 머신: 입력과 지난번은 lb 로 보이고 저장은 kg 로 한다(e.u === 'lb')
  const isLb = (e) => e && e.u === 'lb';
  const disp = (e, kg) => (isLb(e) ? core.toLb(kg) : kg);
  const kgIn = (e, v) => { const n = toNum(v); return n === null ? null : isLb(e) ? core.fromLb(n) : n; };
  const uName = (e) => (isLb(e) ? 'lb' : 'kg');
  const newSet = (type) => ({ kg: '', reps: '', sec: '', km: '', min: '', type: type || 'n', done: false });
  function setFrom(s, done, e) {
    return { kg: sv(s.kg > 0 && isLb(e) ? core.toLb(s.kg) : s.kg), reps: sv(s.reps), sec: sv(s.sec), km: sv(s.km), min: s.sec ? sv(core.round1(s.sec / 60)) : '', type: s.type === 'w' ? 'w' : 'n', done: !!done };
  }
  function prevOf(e) {
    const p = lastOf(e.name, S.rec.date, S.rec.mode === 'new' && !S.rec.over); // 그날 기록을 바꾸는 중이면 그 전 기록과 견준다
    return p;
  }
  function addEx(name, n) {
    const m = metaOf(name);
    const prev = lastOf(m.n || name, S.rec.date, S.rec.mode === 'new');
    const cnt = n || (prev ? Math.min(prev.sets.length, 8) : m.m === 'c' ? 1 : 3);
    const sets = [];
    for (let i = 0; i < cnt; i++) sets.push(newSet(prev && prev.sets[i] && prev.sets[i].type === 'w' ? 'w' : 'n'));
    S.rec.exs.push({ name: m.n || name, p: m.p, m: m.m, u: m.m === 'w' ? ui.unitFor(m.n || name) : 'kg', sets });
  }
  const prevText = (m, s, e) => {
    if (!s) return '';
    if (m === 'c') return [s.km ? s.km + 'km' : '', s.sec ? core.round1(s.sec / 60) + '분' : ''].filter(Boolean).join(' ');
    if (m === 't') return s.sec ? s.sec + '초' : '';
    if (!(s.reps > 0)) return '';
    return (s.kg > 0 ? (isLb(e) ? core.toLb(s.kg) : core.fmtKg(s.kg)) + '×' : m === 'b' ? '맨몸×' : '0×') + s.reps;
  };
  function hasValue(s) { return [s.kg, s.reps, s.sec, s.km, s.min].some((v) => String(v || '').trim() !== ''); }
  // 비어 있는 입력은 지난번 값으로 채운다(체크할 때)
  // 계획에서 시작한 종목(e.tg)은 지난번이 아니라 계획 무게와 횟수로 채운다
  const guide = (e, si, prev) => (e.tg && e.sets[si].type !== 'w' ? { kg: e.tg.kg, reps: e.tg.reps } : prev && prev.sets[si]);
  function fillFromPrev(e, si, prev) {
    const s = e.sets[si], p = guide(e, si, prev);
    if (!p) return;
    if (e.m === 'w' || e.m === 'b') { if (s.kg === '' && p.kg > 0) s.kg = String(disp(e, p.kg)); if (s.reps === '' && p.reps > 0) s.reps = String(p.reps); }
    else if (e.m === 't') { if (s.sec === '' && p.sec > 0) s.sec = String(p.sec); }
    else { if (s.km === '' && p.km > 0) s.km = String(p.km); if (s.min === '' && p.sec > 0) s.min = String(core.round1(p.sec / 60)); }
  }
  function setReady(e, s) {
    if (e.m === 'w' || e.m === 'b') return toNum(s.reps) > 0;
    if (e.m === 't') return toNum(s.sec) > 0;
    return toNum(s.km) > 0 || toNum(s.min) > 0;
  }
  // 저장된 기록을 고칠 때(0.14.0): 세트마다 원래 값(o)을 들고 있다가, 손대지 않은 세트는 그대로 돌려준다(반올림, 드롭 세트 표시가 바뀌지 않게)
  const untouched = (e, s) => { if (!s.o) return false; const b = setFrom(s.o, true, e); return ['kg', 'reps', 'sec', 'km', 'min', 'type'].every((k) => String(b[k]).trim() === String(s[k]).trim()); };
  function toSave(e, s) {
    if (untouched(e, s)) return { ...s.o };
    const r = readSet(e, s);
    return r && s.o ? { ...s.o, ...r, type: s.type !== 'w' && s.o.type && s.o.type !== 'w' ? s.o.type : r.type } : r;
  }
  function readSet(e, s) {
    if (e.m === 'w' || e.m === 'b') {
      const reps = Math.round(toNum(s.reps) || 0), kg = kgIn(e, s.kg);
      return reps > 0 ? { kg: kg > 0 ? kg : null, reps, sec: null, km: null, type: s.type === 'w' ? 'w' : 'n' } : null;
    }
    if (e.m === 't') { const sec = Math.round(toNum(s.sec) || 0); return sec > 0 ? { kg: null, reps: null, sec, km: null, type: 'n' } : null; }
    const km = toNum(s.km), min = toNum(s.min);
    return km > 0 || min > 0 ? { kg: null, reps: null, sec: min > 0 ? Math.round(min * 60) : null, km: km > 0 ? km : null, type: 'n' } : null;
  }
  const activeOf = (ei) => {
    const e = S.rec.exs[ei];
    if (S.rec.act[ei] !== undefined && e.sets[S.rec.act[ei]]) return S.rec.act[ei];
    const i = e.sets.findIndex((s) => !s.done);
    return i >= 0 ? i : e.sets.length - 1;
  };

  // ---------- 하던 기록 남기기 ----------
  let draftTimer = null;
  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      const R = S.rec;
      const any = R.exs.length || R.futsal || R.km || R.min || R.steps || R.note;
      store.setSetting('recDraft', any ? R : null);
    }, 300);
  }

  // ---------- 휴식 타이머 ----------
  let tick = null, audio = null;
  function beep() {
    try {
      audio = audio || new (root.AudioContext || root.webkitAudioContext)();
      [0, 0.3].forEach((t) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = 880; g.gain.value = 0.15;
        o.connect(g); g.connect(audio.destination);
        o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.18);
      });
    } catch (e) { /* 소리 없음 */ }
  }
  function timerHtml() {
    const T = S.timer;
    if (!T) return '';
    const left = Math.max(0, Math.ceil((T.end - Date.now()) / 1000));
    const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
    return '<div class="tm"><span class="small">휴식</span><b class="num" id="tmLeft">' + mm + ':' + ss + '</b><button data-act="tmadd" data-v="-15">-15초</button><button data-act="tmadd" data-v="15">+15초</button><button class="end" data-act="tmstop">끝</button></div>';
  }
  function renderTimer() {
    const el = $('#timer');
    if (!el) return;
    el.innerHTML = timerHtml();
    el.hidden = !S.timer;
    doc.body.classList.toggle('timing', !!S.timer);
  }
  // 안드로이드 앱(Capacitor)에서는 화면이 잠겨도 울리게 폰 알림을 예약한다. 웹판에는 이 플러그인이 없어 그냥 넘어간다
  const LN_ID = 7001;
  let lnReady = null;
  function lnPlugin() { const C = root.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.LocalNotifications ? C.Plugins.LocalNotifications : null; }
  async function lnPrep(LN) {
    if (!lnReady) lnReady = (async () => {
      try { const p = await LN.checkPermissions(); if (p.display !== 'granted') await LN.requestPermissions(); } catch (e) { /* 권한 없음 */ }
      try { await LN.createChannel({ id: 'rest', name: '휴식 타이머', description: '휴식이 끝나면 알려 줘요', importance: 5, vibration: true }); } catch (e) { /* 채널 없음 */ }
    })();
    return lnReady;
  }
  async function lnSchedule(end) {
    const LN = lnPlugin(); if (!LN) return;
    try { await lnPrep(LN); await LN.cancel({ notifications: [{ id: LN_ID }] }); await LN.schedule({ notifications: [{ id: LN_ID, title: '휴식 끝', body: '다음 세트를 할 차례예요', channelId: 'rest', schedule: { at: new Date(end), allowWhileIdle: true } }] }); } catch (e) { /* 알림 못 함: 화면 타이머만 */ }
  }
  async function lnCancel() { const LN = lnPlugin(); if (!LN) return; try { await LN.cancel({ notifications: [{ id: LN_ID }] }); } catch (e) { /* 없음 */ } }
  function startTimer(sec) {
    if (!sec) return;
    try { audio = audio || new (root.AudioContext || root.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch (e) { /* 소리 없음 */ }
    S.timer = { end: Date.now() + sec * 1000, total: sec };
    lnSchedule(S.timer.end);
    renderTimer();
    clearInterval(tick);
    tick = setInterval(() => {
      if (!S.timer) { clearInterval(tick); return; }
      const left = Math.ceil((S.timer.end - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(tick); S.timer = null; renderTimer();
        try { if (root.navigator && root.navigator.vibrate) root.navigator.vibrate([200, 100, 200]); } catch (e) { /* 진동 없음 */ }
        beep(); ui.toast('휴식 끝. 다음 세트');
        return;
      }
      const b = $('#tmLeft');
      if (b) b.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }, 250);
  }
  function stopTimer() { S.timer = null; clearInterval(tick); lnCancel(); renderTimer(); }

  // ---------- 그리기 ----------
  function setRowHtml(e, ei, s, si, prev, act) {
    const p0 = prev && prev.sets[si], p = guide(e, si, prev);
    const ph = (v) => (v > 0 ? ' placeholder="' + esc(String(v)) + '"' : '');
    let h = '<tr class="' + (s.done ? 'done' : '') + (si === act ? ' act' : '') + '" data-row="' + ei + '-' + si + '">';
    h += '<td class="n"><button class="sn' + (s.type === 'w' ? ' w' : '') + '" data-act="rsw" data-ei="' + ei + '" data-si="' + si + '" aria-label="워밍업 표시">' + (s.type === 'w' ? 'W' : si + 1 - e.sets.slice(0, si).filter((x) => x.type === 'w').length) + '</button></td>';
    if (e.m !== 'c') h += '<td class="pv num">' + esc(prevText(e.m, p0, e) || '-') + '</td>';
    const inp = (f, mode, label, phv) => '<td><input class="inp num" inputmode="' + mode + '" data-rs="' + f + '" data-ei="' + ei + '" data-si="' + si + '" value="' + esc(s[f]) + '"' + phv + ' aria-label="' + label + '"></td>';
    if (e.m === 'w') h += inp('kg', 'decimal', '무게(' + uName(e) + ')', ph(p && p.kg > 0 ? disp(e, p.kg) : 0)) + inp('reps', 'numeric', '횟수', ph(p && p.reps));
    else if (e.m === 'b') h += inp('kg', 'decimal', '더한 무게(kg)', p && p.kg > 0 ? ph(p.kg) : ' placeholder="맨몸"') + inp('reps', 'numeric', '횟수', ph(p && p.reps));
    else if (e.m === 't') h += inp('sec', 'numeric', '시간(초)', ph(p && p.sec));
    else h += inp('km', 'decimal', '거리(km)', ph(p && p.km)) + inp('min', 'decimal', '시간(분)', ph(p && p.sec ? core.round1(p.sec / 60) : 0));
    h += '<td class="ck"><button class="okb' + (s.done ? ' on' : '') + '" data-act="rsdone" data-ei="' + ei + '" data-si="' + si + '" aria-label="세트 완료">' + ui.ICON.check + '</button></td></tr>';
    return h;
  }
  // 이 종목 지난 기록(최근 순, 최대 4번). 다음 무게 추천에 쓴다
  function sessionsOf(name) {
    const k = core.exKey(name), out = [];
    for (let i = S.workouts.length - 1; i >= 0 && out.length < 4; i--) {
      const w = S.workouts[i];
      if (w.date > S.rec.date || (S.rec.mode !== 'new' && w.date === S.rec.date)) continue;
      const x = (w.exercises || []).find((y) => core.exKey(y.name) === k);
      if (x && x.sets && x.sets.length) out.push({ date: w.date, sets: x.sets });
    }
    return out;
  }
  // 오늘 걸린 부상 부위
  function injuredToday() {
    const d = S.rec.date || core.todayKST();
    return (S.injuries || []).filter((x) => x && (!x.from || x.from <= d) && (!x.to || x.to >= d)).map((x) => x.part);
  }
  function targetOf(e) {
    if (e.tg) return { kind: 'plan', kg: e.tg.kg, reps: e.tg.reps, text: (e.tg.kg > 0 ? (isLb(e) ? core.toLb(e.tg.kg) + 'lb' : core.fmtKg(e.tg.kg) + 'kg') : '맨몸') + ' ' + e.tg.reps + '회, ' + e.sets.length + '세트', why: '이번 주 계획이에요. 체크만 하면 이대로 들어가요' };
    return core.nextTarget(e.name, sessionsOf(e.name), e.u);
  }
  function nextHtml(e, ei) {
    if (e.m !== 'w' && e.m !== 'b') return '';
    const nt = targetOf(e);
    if (!nt) return '';
    const done = e.sets.every((s) => s.done);
    if (done && S.rec.ai) return ''; // 이미 한 운동을 글로 넣은 것이면 목표를 보일 까닭이 없다
    return '<div class="nexttg k-' + nt.kind + '"><div class="grow"><div class="small"><b>오늘 목표</b> ' + esc(nt.text) + '</div><div class="xs muted">' + esc(nt.why) + '</div></div>' +
      (done ? '' : '<button class="btn sub sm" style="flex:0 0 auto;width:auto;padding:0 12px" data-act="rnext" data-ei="' + ei + '">채우기</button>') + '</div>';
  }
  function exCardHtml(e, ei) {
    const prev = prevOf(e), act = activeOf(ei);
    const heads = { w: [uName(e), '회'], b: ['+kg', '회'], t: ['초'], c: ['km', '분'] }[e.m] || ['kg', '회'];
    let h = '<div class="card exc"><div class="between"><div class="grow"><div class="nm">' + esc(e.name) + '</div><div class="xs muted">' + esc([e.p, M_LABEL[e.m]].filter(Boolean).join(', ')) + (prev ? ', 지난번 ' + esc(ui.mdLabel(prev.date)) : '') + '</div></div>' + (e.m === 'w' ? '<button class="link" data-act="runit" data-ei="' + ei + '" aria-label="무게 단위 바꾸기">' + (isLb(e) ? 'lb' : 'kg') + ' 단위</button>' : '') + '<button class="link" data-act="rxdel" data-ei="' + ei + '">빼기</button></div>';
    if (e.p && injuredToday().includes(e.p)) h += '<div class="xs warn" style="margin-top:4px">' + esc(e.p) + ' 부상 기간이에요. 아프면 빼고, 하면 가볍게 해요</div>';
    if (e.note) h += '<div class="xs muted" style="margin-top:4px">메모: ' + esc(e.note) + '</div>';
    h += nextHtml(e, ei);
    h += '<table class="sets2"><thead><tr><th class="n">세트</th>' + (e.m !== 'c' ? '<th class="pv">지난번</th>' : '') + heads.map((x) => '<th>' + x + '</th>').join('') + '<th class="ck"></th></tr></thead><tbody>';
    e.sets.forEach((s, si) => { h += setRowHtml(e, ei, s, si, prev, act); });
    h += '</tbody></table>';
    if (e.m === 'w' || e.m === 'b') h += '<div class="stepper"><span class="xs muted">' + (act + 1) + '세트</span><button data-act="rstep" data-ei="' + ei + '" data-f="kg" data-d="-' + (isLb(e) ? 5 : 2.5) + '">-' + (isLb(e) ? '5lb' : '2.5kg') + '</button><button data-act="rstep" data-ei="' + ei + '" data-f="kg" data-d="' + (isLb(e) ? 5 : 2.5) + '">+' + (isLb(e) ? '5lb' : '2.5kg') + '</button><button data-act="rstep" data-ei="' + ei + '" data-f="reps" data-d="-1">-1회</button><button data-act="rstep" data-ei="' + ei + '" data-f="reps" data-d="1">+1회</button></div>';
    else if (e.m === 't') h += '<div class="stepper"><span class="xs muted">' + (act + 1) + '세트</span><button data-act="rstep" data-ei="' + ei + '" data-f="sec" data-d="-15">-15초</button><button data-act="rstep" data-ei="' + ei + '" data-f="sec" data-d="15">+15초</button></div>';
    h += '<div class="btnrow" style="margin-top:8px"><button class="btn gray sm" data-act="rsadd" data-ei="' + ei + '">세트 더하기</button>' + (e.sets.length > 1 ? '<button class="btn gray sm" style="flex:0 0 auto;width:auto;padding:0 16px" data-act="rsdel" data-ei="' + ei + '">마지막 세트 빼기</button>' : '') + '</div></div>';
    return h;
  }
  function startHtml() {
    const R = S.rec;
    let h = '<div class="card"><label class="field" style="margin-top:0"><span>날짜</span><input class="inp" type="date" data-rin="date" value="' + esc(R.date) + '" max="' + core.todayKST() + '"></label>';
    h += '<button class="btn" data-act="pickopen">종목 고르기</button></div>';
    if (S.ai) h += ui.aiBoxHtml();
    if (S.routines.length) {
      h += '<div class="card"><h2>내 루틴</h2><div class="recent">' + S.routines.map((r) => '<button data-act="rtstart" data-id="' + esc(r.id) + '">' + esc(r.name) + '<br><span class="xs muted">' + r.exs.length + '종목</span></button>').join('') + '</div></div>';
    }
    const recent = S.workouts.filter(ui.isLiftDay).slice(-6).reverse();
    if (recent.length) {
      h += '<div class="card"><h2>지난 운동 그대로</h2><div class="recent">' + recent.map((w) => {
        const exs = w.exercises.filter((e) => !core.isCardioExercise(e.name, e.sets));
        return '<button data-act="redo" data-date="' + esc(w.date) + '">' + esc(ui.mdLabel(w.date)) + ' ' + esc(ui.dowOf(w.date)) + '<br><span class="xs muted">' + esc(exs[0].name) + (exs.length > 1 ? ' 외 ' + (exs.length - 1) : '') + '</span></button>';
      }).join('') + '</div><p class="xs muted" style="margin:12px 0 0">고르면 그날 종목과 세트 수를 그대로 가져와요. 지난번 무게와 횟수가 흐린 글씨로 깔려요.</p></div>';
    }
    h += extrasCardHtml();
    if (R.futsal || R.km || R.min || R.steps) h += saveBarHtml();
    if (!S.ai) h += '<div style="text-align:center"><button class="link" data-act="mode" data-v="paste">다른 앱 기록 붙여넣기</button></div>';
    h += '<div style="text-align:center;margin-top:8px"><label class="link" role="button">다른 앱 기록 파일 가져오기 (CSV)<input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" data-my="csv" hidden></label></div>';
    return h;
  }
  function extrasCardHtml() {
    const R = S.rec;
    const open = R.more || R.futsal || R.km || R.min || R.steps;
    if (!open) return '<div style="text-align:center"><button class="link" data-act="rmore">' + (R.exs.length ? '풋살, 유산소 더하기' : '풋살, 유산소만 따로 적기') + '</button></div>';
    return '<div class="card"><h2>풋살, 유산소</h2>' +
      '<label class="row" style="min-height:44px"><input type="checkbox" data-rin="futsal"' + (R.futsal ? ' checked' : '') + '><span>풋살을 했어요</span></label>' +
      '<div class="btnrow" style="gap:8px"><label class="field grow"><span>거리(km)</span><input class="inp sm" inputmode="decimal" data-rin="km" value="' + esc(R.km) + '"></label>' +
      '<label class="field grow"><span>시간(분)</span><input class="inp sm" inputmode="decimal" data-rin="min" value="' + esc(R.min) + '"></label>' +
      '<label class="field grow"><span>보행수</span><input class="inp sm" inputmode="numeric" data-rin="steps" value="' + esc(R.steps) + '"></label></div></div>';
  }
  function statsOf() {
    let sets = 0, vol = 0;
    for (const e of S.rec.exs) for (const s of e.sets) if (s.done) { sets++; vol += (kgIn(e, s.kg) || 0) * (toNum(s.reps) || 0); }
    return { sets, vol };
  }
  // 지금 하는 부위가 이번 주 목표 볼륨까지 얼마나 왔나(0.13.0). 체크한 세트만 더한다
  function weekVolHtml() {
    const R = S.rec, l = R.exs.filter((e) => e.m !== 'c').map((e) => ({ name: e.name, sets: e.sets.filter((s) => s.done).map((s) => toSave(e, s)).filter(Boolean) }));
    return WM.mods.vol.recHtml(R.date, l.filter((e) => e.sets.length), l.map((e) => e.name), R.mode === 'edit');
  }
  function saveBarHtml() {
    const R = S.rec;
    return '<div class="savebar"><button class="btn" data-act="rfinish"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '저장하는 중' : R.mode === 'edit' ? '고친 기록 저장' : '끝내고 저장') + '</button>' +
      '<div class="between" style="margin-top:4px"><button class="link" data-act="rtsaveopen"' + (R.exs.length ? '' : ' hidden') + '>루틴으로 저장</button><button class="link" data-act="rdiscard">' + (R.mode === 'edit' ? '고치기 그만' : '기록 버리기') + '</button></div></div>';
  }
  function html() {
    const R = S.rec;
    const title = R.mode === 'edit' ? ui.mdLabel(R.date) + ' 고치기' : '운동 기록';
    if (!R.exs.length) return '<div class="top"><h1>' + esc(title) + '</h1></div>' + aiNoteHtml() + machineHtml() + overHtml() + startHtml();
    const st = statsOf();
    let h = '<div class="top"><h1>' + esc(title) + '</h1>' + (R.mode === 'edit' ? '' : '<input class="inp sm dateinp" type="date" data-rin="date" value="' + esc(R.date) + '" max="' + core.todayKST() + '" aria-label="날짜">') + '</div>';
    h += '<div class="recsum small muted num">' + R.exs.length + '종목, 완료 ' + st.sets + '세트' + (st.vol ? ', 볼륨 ' + core.fmtInt(Math.round(st.vol)) + 'kg' : '') + '</div>';
    h += weekVolHtml();
    h += aiNoteHtml() + machineHtml() + overHtml() + R.exs.map(exCardHtml).join('');
    h += '<div class="card" style="background:none;box-shadow:none;padding:0 4px"><button class="btn sub" data-act="pickopen">종목 더하기</button>' + (S.ai && R.mode === 'new' ? '<div style="text-align:center"><button class="link" data-act="mode" data-v="paste">글이나 사진으로 더하기</button></div>' : '') + '</div>';
    h += extrasCardHtml();
    h += '<div class="card"><label class="field" style="margin:0"><span>메모</span><textarea class="inp short" data-rin="note" placeholder="컨디션, 특이사항">' + esc(R.note) + '</textarea></label></div>';
    h += saveBarHtml();
    return h;
  }
  function rerender() { ui.render(); renderTimer(); }

  // ---------- 글이나 사진으로 적기: AI 가 읽은 값을 입력에 채운다 (0.7.0, 0.9.2) ----------
  const inDict = (n) => !!(ex().find(n) || S.myEx.some((x) => x.n === n));
  const known = (n) => inDict(n) || !!lastOf(n, '9999-12-31', true);
  const lastKg = (n) => { const p = lastOf(n, '9999-12-31', true); return p ? Math.max(0, ...p.sets.map((s) => +s.kg || 0)) : 0; };
  const names = () => ({ all: [...new Set(ex().LIST.map((e) => e.n).concat(S.myEx.map((e) => e.n), historyNames()))], recent: recentNames() });
  function modeFor(name, x) {
    let m = known(name) ? metaOf(name).m : x.kind;
    const reps = x.sets.some((s) => s.reps > 0), dist = x.sets.some((s) => s.km > 0), sec = x.sets.some((s) => s.sec > 0), kg = x.sets.some((s) => s.kg > 0);
    if (reps && (m === 'c' || m === 't')) m = kg ? 'w' : 'b';
    else if (!reps && (dist || sec) && (m === 'w' || m === 'b')) m = dist || x.kind === 'c' ? 'c' : 't';
    return m;
  }
  // 못 채우면 까닭을 돌려준다
  const NO_NAME = '유산소 기구'; // 계기판만 찍혀 기구를 모를 때 AI 가 쓰는 이름(server/worker.js 의 사진 규칙 5)
  let picShow = []; // 올린 사진(작게). 숫자를 견주어 보라고 화면에만 두고 저장하지 않는다
  function fill(p, raw, pics) {
    const R = S.rec;
    if (R.mode === 'edit') return '고치던 기록이 있어요. 먼저 저장하거나 그만둬 주세요.';
    if (R.exs.length && p.date && p.date !== R.date) return ui.mdLabel(R.date) + ' 기록을 하던 중이에요. 먼저 저장하거나 버려 주세요.';
    let shot = '';
    if (p.date) R.date = p.date;
    else if (pics && pics.day && !R.exs.length && R.date === core.todayKST() && pics.day !== R.date) R.date = shot = pics.day; // 화면에 날짜가 없으면 사진을 찍은 날
    const other = pics && pics.day && !p.date && pics.day !== R.date ? pics.day : ''; // 하던 기록에 다른 날 찍은 사진을 더할 때
    const odd = [], empty = [], fresh = [], unit = [];
    for (const x of p.exercises) {
      const m = modeFor(x.name, x), meta = metaOf(x.name);
      let e = R.exs.find((y) => core.exKey(y.name) === core.exKey(x.name));
      if (e) e.sets = e.sets.filter((s) => s.done || hasValue(s));
      else {
        e = { name: x.name, p: x.known ? meta.p : x.part || meta.p, m, u: m === 'w' ? (x.u || ui.unitFor(x.name)) : 'kg', note: '', sets: [] };
        R.exs.push(e);
      }
      for (const s of x.sets) {
        const t = setFrom(s, false, e);
        if (s.ok === false) { if (!odd.includes(e.name)) odd.push(e.name); }
        else if (setReady(e, t)) t.done = true;
        else if (!empty.includes(e.name)) empty.push(e.name);
        e.sets.push(t);
      }
      if (!e.sets.length) { e.sets.push(newSet('n')); empty.push(e.name); }
      if (x.note) e.note = [e.note, x.note].filter(ui.nonEmpty).join(' / ');
      if (!x.known && e.name !== NO_NAME && !fresh.includes(e.name)) fresh.push(e.name);
      if (x.guess) unit.push(e.name + ' ' + x.guess);
    }
    if (p.futsal) R.futsal = true;
    for (const k of ['km', 'min', 'steps']) if (p[k]) R[k] = String(p[k]);
    if (p.note) R.note = [R.note, p.note].filter(ui.nonEmpty).join(' / ');
    if (p.time) R.time = p.time;
    if (p.hevyUrl) R.url = p.hevyUrl;
    R.over = !!p.hevy; // 헤비 글은 그날 전체라 바꾸기, 말로 쓴 글은 더하기가 기본
    picShow = pics ? pics.thumbs : [];
    const lost = R.exs.some((e) => e.name === NO_NAME) ? p.unread.filter((x) => !/기구/.test(x)) : p.unread; // 기구는 아래 「어떤 기구예요?」 카드가 묻는다
    R.ai = { odd, empty, fresh, unit, unread: lost, raw: [p.seen, raw].filter(ui.nonEmpty).join('\n').slice(0, 6000), photo: !!pics, shot, other };
    R.act = {};
    saveDraft();
    return '';
  }
  // 계기판만 찍어 기구 이름을 모를 때 한 번 눌러 고른다(최근에 한 유산소부터)
  const machines = () => [...new Set(recentNames().filter((n) => ex().find(n) && metaOf(n).p === '유산소').concat(['스피닝 (실내 자전거)', '트레드밀 (러닝머신)', '로잉 머신', '일립티컬 트레이너', '천국의 계단']))].slice(0, 6);
  function machineHtml() {
    if (!S.rec.ai || !S.rec.exs.some((e) => e.name === NO_NAME)) return '';
    return '<div class="card"><h2>어떤 기구예요?</h2><div class="small muted">사진에 기구 이름이 없어요. 하나 골라 주세요.</div><div class="recent" style="margin-top:12px">' + machines().map((n) => '<button data-act="aimachine" data-v="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div></div>';
  }
  function setMachine(n) {
    const R = S.rec, e = R.exs.find((x) => x.name === NO_NAME), m = metaOf(n);
    if (!e) return;
    e.name = m.n; e.p = m.p; e.m = m.m;
    if (core.STILL_BIKE.test(e.name)) for (const s of e.sets) if (toNum(s.km) > 0 && toNum(s.min) > 0) { e.note = [e.note, '계기판 거리 ' + s.km + 'km'].filter(ui.nonEmpty).join(', '); s.km = ''; }
    saveDraft();
  }
  function aiNoteHtml() {
    const R = S.rec, A = R.ai;
    if (!A) return '';
    const row = (t, list) => (list && list.length ? '<div class="small warn" style="margin-top:8px">' + t + ': ' + esc(list.join(', ')) + '</div>' : '');
    const pic = A.photo;
    return '<div class="card"><h2>' + (pic ? '사진을 읽었어요' : 'AI가 채웠어요') + '</h2><div class="small muted">' + (pic ? '사진과 숫자가 맞는지 보고' : '맞는지 보고') + ' 아래 「끝내고 저장」을 눌러 주세요.</div>' +
      (pic && picShow.length ? '<div class="aipics">' + picShow.map((s) => '<div' + (s.tall ? ' class="tall"' : '') + '><img src="' + s.src + '" alt="올린 사진"></div>').join('') + '</div>' : '') +
      (A.shot ? '<div class="small warn" style="margin-top:8px">사진을 찍은 ' + esc(ui.mdLabel(A.shot)) + ' 기록으로 넣었어요. 다른 날이면 날짜를 고쳐 주세요</div>' : '') +
      (A.other ? '<div class="small warn" style="margin-top:8px">' + esc(ui.mdLabel(A.other)) + '에 찍은 사진인데 ' + esc(ui.mdLabel(R.date)) + ' 기록에 넣었어요. 날짜가 맞는지 봐 주세요</div>' : '') +
      row(pic ? '사진에서 확실하지 않은 숫자라 체크를 꺼 뒀어요' : '글에 없는 숫자라 체크를 꺼 뒀어요', A.odd) + row('횟수나 시간이 비어 있어요', A.empty) + row('단위가 없어 지난번 무게를 보고 정했어요', A.unit) + row('처음 보는 종목이에요', A.fresh) + row(pic ? '넣지 않은 것이에요' : '못 읽은 글이에요', (A.unread || []).map((x) => '「' + x + '」')) +
      '<details class="fold" style="margin-top:8px"><summary><span class="small">' + (pic ? '사진에서 읽은 글' : '적은 글') + '</span></summary><div class="small muted airaw">' + esc(A.raw) + '</div></details></div>';
  }
  // 그날 기록이 이미 있으면 바꿀지 더할지 고른다
  function overHtml() {
    const R = S.rec;
    if (R.mode !== 'new' || !R.ai || !S.workouts.some((x) => x.date === R.date)) return '';
    return '<div class="card"><h2>' + esc(ui.mdLabel(R.date)) + ' 기록이 이미 있어요</h2><div class="seg2"><button class="' + (R.over ? 'on' : '') + '" data-act="rover" data-v="1">바꾸기</button><button class="' + (R.over ? '' : 'on') + '" data-act="rover" data-v="">더하기</button></div><p class="xs muted" style="margin:8px 0 0">' + (R.over ? '저장하면 그날 근력 기록을 지금 것으로 바꿔요. 풋살, 유산소, 메모는 새로 적은 게 없으면 그대로 둬요.' : '저장하면 그날 기록 뒤에 이어 붙여요.') + '</p></div>';
  }

  // ---------- 종목 고르기 시트 ----------
  const PICK_TABS = () => ['최근', '전체'].concat(ex().TABS, ['내 종목']);
  function pickList() {
    const P = S.pick, q = P.q.trim();
    const all = ex().LIST.concat(S.myEx);
    if (q) {
      const hist = historyNames().filter((n) => !S.myEx.some((m) => m.n === n)).map((n) => ({ n, p: core.partOf(n, ui.partDict()), q: '', m: 'w', hist: true }));
      return ex().search(q, all.concat(hist));
    }
    if (P.tab === '최근') return recentNames().map(metaOf);
    if (P.tab === '내 종목') return S.myEx.slice();
    if (P.tab === '전체') return all;
    return all.filter((e) => ex().tabOf(e.p) === P.tab);
  }
  function pickListHtml() {
    const P = S.pick, list = pickList(), q = P.q.trim();
    let h = '';
    if (!list.length) h += '<div class="empty">' + (P.tab === '최근' && !q ? '최근 8주 기록이 없어요. 부위 탭에서 골라 주세요.' : P.tab === '내 종목' && !q ? '내 종목이 없어요. 위에서 이름을 찾아 만들어 주세요.' : '찾는 종목이 없어요.') + '</div>';
    for (const e of list.slice(0, 80)) {
      const on = P.sel.includes(e.n);
      const last = lastOf(e.n, '9999-12-31', true);
      const sub = [e.p, Q_SHORT(e.q), last ? '지난번 ' + ui.mdLabel(last.date) : ''].filter(Boolean).join(', ');
      h += '<button class="pk-row' + (on ? ' on' : '') + '" data-act="pksel" data-n="' + esc(e.n) + '"><span class="grow"><b>' + esc(e.n) + '</b><span class="xs muted">' + esc(sub) + '</span></span><i class="pk-ck">' + (on ? ui.ICON.check : '') + '</i></button>';
    }
    if (q && !list.some((e) => ex().norm(e.n) === ex().norm(q)) && !ex().find(ex().canon(q))) { // 턱걸이처럼 사전 종목의 다른 이름이면 새로 만들지 않는다
      const parts = ['하체', '가슴', '등', '어깨', '후면어깨', '팔', '복근', '유산소'];
      h += '<div class="card soft pk-new"><div class="small"><b>「' + esc(q) + '」</b> 내 종목으로 만들기</div><div class="btnrow" style="margin-top:8px"><select class="inp sm" data-pk="part" aria-label="부위">' + parts.map((p) => '<option' + (p === P.newPart ? ' selected' : '') + '>' + p + '</option>').join('') + '</select><select class="inp sm" data-pk="m" aria-label="입력 방식">' + Object.keys(M_LABEL).map((k) => '<option value="' + k + '"' + (k === P.newM ? ' selected' : '') + '>' + M_LABEL[k] + '</option>').join('') + '</select></div><button class="btn sub sm" style="margin-top:8px" data-act="pknew">만들고 고르기</button></div>';
    }
    return h;
  }
  function pickSheetHtml() {
    const P = S.pick;
    let h = '<div class="panel pk"><div class="top"><h1>종목 고르기</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div>';
    h += '<div class="pk-head"><input class="inp" id="pkq" data-pk="q" placeholder="종목 찾기 (예: 벤치, 랫풀다운, squat)" value="' + esc(P.q) + '" autocomplete="off"><div class="pk-tabs">' + PICK_TABS().map((t) => '<button class="ptab' + (P.tab === t && !P.q.trim() ? ' on' : '') + '" data-act="pktab" data-v="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div></div>';
    h += '<div id="pkList" class="pk-list">' + pickListHtml() + '</div>';
    h += '<div class="pk-foot"><button class="btn" data-act="pkadd"' + (P.sel.length ? '' : ' disabled') + '>' + (P.sel.length ? P.sel.length + '개 더하기' : '종목을 골라 주세요') + '</button></div></div>';
    return h;
  }
  function renderPickList() { const el = $('#pkList'); if (el) el.innerHTML = pickListHtml(); const f = $('.pk-foot .btn'); if (f) { f.disabled = !S.pick.sel.length; f.textContent = S.pick.sel.length ? S.pick.sel.length + '개 더하기' : '종목을 골라 주세요'; } }

  // ---------- 확인 시트 ----------
  function pendSheetHtml() {
    const n = (S.sheetData && S.sheetData.pend) || 0;
    return '<div class="panel"><div class="top"><h1>체크 안 한 세트</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div><div class="card"><p class="small" style="margin-top:0">값을 넣고 체크하지 않은 세트가 ' + n + '개 있어요. 체크한 세트만 기록에 들어가요.</p><div class="stack"><button class="btn" data-act="rdoneall">모두 완료로 저장</button><button class="btn gray" data-act="rsavechecked">체크한 것만 저장</button><button class="btn gray" data-act="close">돌아가기</button></div></div></div>';
  }
  function routineSaveHtml() {
    const parts = [...new Set(S.rec.exs.map((e) => e.p).filter((p) => p && p !== '유산소'))].slice(0, 3);
    const dflt = (parts.join(', ') || '나의') + ' 루틴';
    return '<div class="panel"><div class="top"><h1>루틴으로 저장</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div><div class="card"><label class="field" style="margin-top:0"><span>루틴 이름</span><input class="inp" id="rtname" value="' + esc(dflt) + '" maxlength="20"></label><div class="small muted">' + esc(S.rec.exs.map((e) => e.name + ' ' + e.sets.length + '세트').join(', ')) + '</div><button class="btn" style="margin-top:12px" data-act="rtsave">저장</button></div></div>';
  }
  function discardHtml() {
    return '<div class="panel"><div class="top"><h1>' + (S.rec.mode === 'edit' ? '고치기 그만' : '기록 버리기') + '</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div><div class="card"><p class="small" style="margin-top:0">' + (S.rec.mode === 'edit' ? '고친 내용은 버리고 저장된 기록은 그대로 둬요.' : '지금 적은 세트를 모두 지워요.') + '</p><div class="stack"><button class="btn danger" data-act="rdiscardok">버리기</button><button class="btn gray" data-act="close">돌아가기</button></div></div></div>';
  }

  // ---------- 저장 ----------
  function mergeDay(old, add) {
    const exs = (old.exercises || []).map((e) => ({ ...e, sets: e.sets.slice() }));
    for (const e of add.exercises) { const t = exs.find((x) => x.name === e.name); if (t) t.sets.push(...e.sets); else exs.push(e); }
    const c1 = old.cardio || {}, c2 = add.cardio || {};
    const any = c1.min || c1.km || c1.steps || c2.min || c2.km || c2.steps;
    const cardio = any ? { min: (+c1.min || 0) + (+c2.min || 0), sec: (+c1.sec || 0) + (+c2.sec || 0), km: core.round2((+c1.km || 0) + (+c2.km || 0)), steps: (+c1.steps || 0) + (+c2.steps || 0) } : null;
    return { ...old, exercises: exs, cardio, futsal: !!(old.futsal || add.futsal), note: [old.note, add.note].filter(ui.nonEmpty).join(' / '), time: old.time || add.time, source: 'manual', title: old.title || add.title, hevyUrl: old.hevyUrl || add.hevyUrl || '' };
  }
  // 그날 근력 기록을 통째로 바꾼다. 새 글에 풋살, 유산소, 메모가 없으면 있던 것을 남긴다
  function replaceDay(old, w) {
    const lift = w.exercises.length ? w.exercises : old.exercises || [];
    const run = w.exercises.length && !w.exercises.some((e) => core.isCardioExercise(e.name, e.sets)) ? (old.exercises || []).filter((e) => core.isCardioExercise(e.name, e.sets)) : [];
    return { ...w, seen: old.seen || '', exercises: lift.concat(run), cardio: w.cardio || old.cardio || null, futsal: !!(w.futsal || old.futsal), note: w.note || old.note || '', time: w.time || old.time || '', hevyUrl: w.hevyUrl || old.hevyUrl || '' };
  }
  function pendingCount() { let n = 0; for (const e of S.rec.exs) for (const s of e.sets) if (!s.done && hasValue(s)) n++; return n; }
  async function finish(force) {
    const R = S.rec;
    if (!force) { const n = pendingCount(); if (n) { ui.openSheet('recpend', { pend: n }); return; } }
    const exs = R.exs.map((e) => ({ name: e.name, note: e.note || '', sets: e.sets.filter((s) => s.done).map((s) => toSave(e, s)).filter(Boolean) })).filter((e) => e.sets.length);
    const cardio = ui.extrasCardio(R);
    if (!exs.length && !cardio && !R.futsal) { ui.closeSheet(); ui.toast('완료한 세트가 없어요. 세트 오른쪽 체크를 눌러 주세요'); return; }
    // 이름이 처음 보는 종목이면 부위를 기억해 둔다(사전에 없는 내 종목, 기록에만 있던 이름)
    for (const e of R.exs) if (e.p && e.p !== '유산소' && !ex().find(e.name) && core.partOf(e.name, ui.partDict()) !== e.p) { S.parts[e.name] = e.p; await store.setDict('parts', e.name, e.p); }
    const today = core.todayKST();
    let w = { date: R.date, time: R.time || (R.date === today ? core.nowKST().time : ''), title: '운동 기록', note: R.note, hevyUrl: R.url || '', exercises: exs, cardio, futsal: R.futsal, source: 'manual' };
    if (R.mode === 'new') { const old = S.workouts.find((x) => x.date === R.date); if (old) w = R.ai && R.over ? replaceDay(old, w) : mergeDay(old, w); }
    else { const old = S.workouts.find((x) => x.date === R.date); if (old) w = { ...old, exercises: exs, cardio, futsal: R.futsal, note: R.note, source: 'manual' }; }
    S.sheet = null; S.sheetData = null;
    const r = await ui.saveWorkout(w);
    if (!r) return;
    stopTimer();
    S.rec = blank(); await store.setSetting('recDraft', null);
    S.tab = 'home';
    if (r.openDiff) S.sheet = 'compare';
    rerender(); root.scrollTo(0, 0); ui.toast(r.msg, 4800);
  }
  function loadEdit(date) {
    const w = S.workouts.find((x) => x.date === date);
    if (!w) return;
    const c = w.cardio || {};
    S.rec = { ...blank(), date, mode: 'edit', note: core.noteTrim(w.note, w.exercises), futsal: !!w.futsal, km: c.km ? String(c.km) : '', min: c.min ? String(c.min) : '', steps: c.steps ? String(c.steps) : '' };
    S.rec.exs = (w.exercises || []).map(editable);
    saveDraft();
  }
  // 저장된 종목 하나를 입력 모양으로. 기록 방식은 실제 세트를 보고 정한다(사전에 시간 종목이어도 횟수로 적었으면 횟수로 보인다)
  function kindOf(e) {
    const m = metaOf(e.name).m, sets = e.sets || [];
    if (core.isCardioExercise(e.name, sets)) return 'c';
    if (sets.length && sets.every((s) => !(s.reps > 0) && s.sec > 0)) return 't';
    return m === 'c' || m === 't' ? (sets.some((s) => s.kg > 0) ? 'w' : 'b') : m;
  }
  function editable(e) {
    const m = kindOf(e), u = m === 'w' ? ui.unitFor(e.name) : 'kg';
    return { name: e.name, p: metaOf(e.name).p, m, u, note: e.note || '', sets: (e.sets || []).map((s) => ({ ...setFrom(s, true, { u }), o: { ...s } })) };
  }
  function startNew(date) {
    if (S.rec.exs.length && S.rec.date !== date) { ui.toast('하던 기록이 있어요. 먼저 저장하거나 버려 주세요'); return false; }
    S.rec.date = date; S.rec.mode = 'new';
    saveDraft();
    return true;
  }

  // ---------- 동작 ----------
  async function act(a, el, ds) {
    const R = S.rec, ei = +ds.ei, si = +ds.si;
    if (a === 'pickopen') { S.pick = { tab: recentNames().length ? '최근' : '가슴', q: '', sel: [], newPart: '가슴', newM: 'w' }; ui.openSheet('pick'); return true; }
    if (a === 'pktab') { S.pick.tab = ds.v; S.pick.q = ''; ui.renderSheet(); return true; }
    if (a === 'pksel') { const n = ds.n, P = S.pick; P.sel = P.sel.includes(n) ? P.sel.filter((x) => x !== n) : [...P.sel, n]; renderPickList(); return true; }
    if (a === 'pknew') {
      const P = S.pick, name = P.q.trim().replace(/\s+/g, ' ');
      if (!name) return true;
      if (!S.myEx.some((x) => x.n === name)) { S.myEx.push({ n: name, p: P.newPart, q: '', m: P.newM, k: '' }); await store.setSetting('myEx', S.myEx); }
      if (P.newPart !== '유산소') { S.parts[name] = P.newPart; await store.setDict('parts', name, P.newPart); ui.touch(); }
      if (!P.sel.includes(name)) P.sel.push(name);
      P.q = ''; P.tab = '내 종목'; ui.renderSheet(); ui.toast('내 종목에 넣었어요'); return true;
    }
    if (a === 'pkadd' && S.pick.plan) { WM.mods.plan.addPicked(S.pick.sel); S.pick = { ...S.pick, sel: [], plan: false }; ui.closeSheet(); ui.render(); return true; } // 요일 계획에 종목 더하기
    if (a === 'pkadd') { for (const n of S.pick.sel) addEx(n); S.pick.sel = []; S.sheet = null; saveDraft(); rerender(); return true; }
    if (a === 'rxdel') { R.exs.splice(ei, 1); R.act = {}; saveDraft(); rerender(); return true; }
    if (a === 'rsadd') {
      const e = R.exs[ei], last = e.sets[e.sets.length - 1];
      const s = newSet('n');
      if (last) { s.kg = last.kg; s.reps = last.reps; s.sec = last.sec; s.km = last.km; s.min = last.min; }
      e.sets.push(s); R.act[ei] = e.sets.length - 1; saveDraft(); rerender(); return true;
    }
    if (a === 'rsdel') { const e = R.exs[ei]; if (e.sets.length > 1) e.sets.pop(); delete R.act[ei]; saveDraft(); rerender(); return true; }
    if (a === 'rsw') { const s = R.exs[ei].sets[si]; s.type = s.type === 'w' ? 'n' : 'w'; saveDraft(); rerender(); return true; }
    if (a === 'rsdone') {
      const e = R.exs[ei], s = e.sets[si];
      if (s.done) { s.done = false; saveDraft(); rerender(); return true; }
      fillFromPrev(e, si, prevOf(e));
      if (!setReady(e, s)) { ui.toast(e.m === 't' ? '시간(초)을 넣어 주세요' : e.m === 'c' ? '거리나 시간을 넣어 주세요' : '횟수를 넣어 주세요'); rerender(); return true; }
      s.done = true;
      const nx = e.sets.findIndex((x, i) => i > si && !x.done);
      if (nx >= 0) R.act[ei] = nx; else delete R.act[ei];
      saveDraft(); rerender();
      if (e.m !== 'c' && s.type !== 'w') startTimer(+S.prof.rest || 90);
      return true;
    }
    if (a === 'rstep') {
      const e = R.exs[ei], i = activeOf(ei), s = e.sets[i], f = ds.f, d = +ds.d;
      const p = prevOf(e), pv0 = p && p.sets[i] ? +p.sets[i][f] || 0 : 0, pv = f === 'kg' && pv0 > 0 ? disp(e, pv0) : pv0;
      const base = toNum(s[f]) !== null ? toNum(s[f]) : pv;
      let v = Math.max(0, base + d);
      v = f === 'kg' ? Math.round(v * 10) / 10 : Math.round(v);
      s[f] = String(v); R.act[ei] = i; saveDraft(); rerender(); return true;
    }
    if (a === 'runit') {
      const e = R.exs[ei], to = isLb(e) ? 'kg' : 'lb';
      // 이미 넣은 숫자도 새 단위로 바꾼다
      for (const s of e.sets) { const kg = kgIn(e, s.kg); if (kg > 0) s.kg = String(to === 'lb' ? core.toLb(kg) : core.round1(kg)); }
      e.u = to;
      S.units = { ...(S.units || {}), [core.exKey(e.name)]: to };
      await store.setSetting('units', S.units); ui.touch();
      saveDraft(); rerender(); ui.toast(e.name + ': 이제 ' + to + ' 로 보여요'); return true;
    }
    if (a === 'rnext') {
      const e = R.exs[ei], nt = targetOf(e);
      if (!nt) return true;
      let n = 0;
      for (const s of e.sets) {
        if (s.done || s.type === 'w') continue;
        if (nt.kg > 0) s.kg = String(disp(e, nt.kg));
        s.reps = String(nt.reps); n++;
      }
      saveDraft(); rerender(); ui.toast(n ? '남은 ' + n + '세트에 목표를 넣었어요' : '채울 세트가 없어요'); return true;
    }
    if (a === 'rover') { R.over = !!ds.v; saveDraft(); rerender(); return true; }
    if (a === 'rmore') { R.more = true; rerender(); return true; }
    if (a === 'aimachine') { setMachine(ds.v); rerender(); return true; }
    if (a === 'rfinish') { await finish(false); return true; }
    if (a === 'rdoneall') {
      for (const e of R.exs) { const p = prevOf(e); e.sets.forEach((s, i) => { if (!s.done && hasValue(s)) { fillFromPrev(e, i, p); if (setReady(e, s)) s.done = true; } }); }
      await finish(true); return true;
    }
    if (a === 'rsavechecked') { await finish(true); return true; }
    if (a === 'rdiscard') { ui.openSheet('recdiscard'); return true; }
    if (a === 'rdiscardok') { stopTimer(); S.rec = blank(); await store.setSetting('recDraft', null); S.sheet = null; rerender(); ui.toast('버렸어요'); return true; }
    if (a === 'rtsaveopen') { ui.openSheet('rtsave'); return true; }
    if (a === 'rtsave') {
      const name = ($('#rtname').value || '').trim() || '나의 루틴';
      S.routines.push({ id: Date.now().toString(36), name, exs: R.exs.map((e) => ({ name: e.name, n: e.sets.length })) });
      await store.setSetting('routines', S.routines);
      ui.closeSheet(); ui.toast('루틴 「' + name + '」을 저장했어요'); rerender(); return true;
    }
    if (a === 'rtstart') {
      const r = S.routines.find((x) => x.id === ds.id);
      if (!r) return true;
      for (const e of r.exs) addEx(e.name, e.n);
      saveDraft(); rerender(); return true;
    }
    if (a === 'redo') {
      const w = S.workouts.find((x) => x.date === ds.date);
      if (!w) return true;
      for (const e of w.exercises) if (!core.isCardioExercise(e.name, e.sets) && e.sets.some((s) => s.reps > 0 || s.sec > 0)) addEx(e.name, Math.min(8, e.sets.length));
      saveDraft(); rerender(); return true;
    }
    if (a === 'tmadd') { if (S.timer) { S.timer.end += +ds.v * 1000; if (S.timer.end < Date.now() + 1000) S.timer.end = Date.now() + 1000; lnSchedule(S.timer.end); renderTimer(); } return true; }
    if (a === 'tmstop') { stopTimer(); return true; }
    return false;
  }
  function input(el) {
    const ds = el.dataset || {};
    if (ds.rs) {
      const s = S.rec.exs[+ds.ei] && S.rec.exs[+ds.ei].sets[+ds.si];
      if (s) { s[ds.rs] = el.value; saveDraft(); }
      return true;
    }
    if (ds.rin && ds.rin !== 'futsal') {
      S.rec[ds.rin] = el.value; saveDraft();
      if (ds.rin === 'date') rerender();
      return true;
    }
    if (ds.pk === 'q') { S.pick.q = el.value; const g = core.partOf(el.value, ui.partDict()); if (g !== '기타') S.pick.newPart = g; renderPickList(); doc.querySelectorAll('.ptab').forEach((b) => b.classList.toggle('on', !el.value.trim() && b.dataset.v === S.pick.tab)); return true; }
    return false;
  }
  async function change(el) {
    const ds = el.dataset || {};
    if (ds.rin === 'futsal') { S.rec.futsal = el.checked; saveDraft(); rerender(); return true; }
    if (ds.pk === 'part') { S.pick.newPart = el.value; if (el.value === '유산소') S.pick.newM = 'c'; return true; }
    if (ds.pk === 'm') { S.pick.newM = el.value; return true; }
    return false;
  }
  // 세트 입력을 누르면 그 세트가 +-버튼의 대상이 된다
  doc.addEventListener('focusin', (ev) => {
    const el = ev.target, ds = (el && el.dataset) || {};
    if (!ds.rs) return;
    const ei = +ds.ei, si = +ds.si;
    if (S.rec.act[ei] === si) return;
    S.rec.act[ei] = si;
    const tb = el.closest('table');
    if (tb) tb.querySelectorAll('tr.act').forEach((r) => r.classList.remove('act'));
    const tr = el.closest('tr'); if (tr) tr.classList.add('act');
    const lab = el.closest('.exc') && el.closest('.exc').querySelector('.stepper .xs');
    if (lab) lab.textContent = (si + 1) + '세트';
  });

  // 홈에서 바로 시작(0.5.0): 부위 타일은 그 부위 탭으로 종목 고르기를 열고, 자주 하는 종목 칩은 그 종목을 바로 더한다
  function readyToday() {
    const R = S.rec;
    if (R.exs.length && R.mode === 'edit') { ui.toast('고치던 기록이 있어요. 먼저 저장하거나 그만둬 주세요'); return false; }
    if (!R.exs.length) { R.date = core.todayKST(); R.mode = 'new'; }
    S.mode = 'session';
    return true;
  }
  function openPick(part) {
    if (!readyToday()) { ui.goTab('rec'); return; }
    const tab = ex().TABS.includes(part) ? part : '전체';
    S.pick = { tab, q: '', sel: [], newPart: part || '가슴', newM: 'w' };
    ui.goTab('rec');
    ui.openSheet('pick');
  }
  function quickAdd(names) {
    if (!readyToday()) { ui.goTab('rec'); return; }
    let n = 0;
    for (const name of names || []) if (!S.rec.exs.some((e) => e.name === name)) { addEx(name); n++; }
    saveDraft();
    ui.goTab('rec'); renderTimer();
    if (n) ui.toast(names.length > 1 ? n + '종목을 더했어요' : '「' + names[0] + '」 더했어요. 지난번 값이 깔려 있어요');
  }
  function startRoutine(id) {
    const r = S.routines.find((x) => x.id === id);
    if (!r || !readyToday()) { ui.goTab('rec'); return; }
    for (const e of r.exs) if (!S.rec.exs.some((x) => x.name === e.name)) addEx(e.name, e.n);
    saveDraft(); ui.goTab('rec'); renderTimer();
    ui.toast('루틴 「' + r.name + '」 불러왔어요');
  }

  // 요일 계획의 하루를 불러온다. list: [{ name, n, tg: { kg, reps } }]. 세트는 비워 두고 계획 값을 흐린 글씨로 깐다
  function startPlan(list, title) {
    if (!readyToday()) { ui.goTab('rec'); return; }
    let n = 0;
    for (const x of list) {
      if (S.rec.exs.some((e) => e.name === x.name)) continue;
      addEx(x.name, x.n); n++;
      const e = S.rec.exs[S.rec.exs.length - 1];
      for (const s of e.sets) s.type = 'n';
      if (x.tg && x.tg.reps > 0 && (e.m === 'w' || e.m === 'b')) e.tg = { kg: x.tg.kg || 0, reps: x.tg.reps };
    }
    saveDraft(); ui.goTab('rec'); renderTimer();
    ui.toast(n ? title + ' 계획 ' + n + '종목을 불러왔어요. 하는 대로 체크해요' : '이미 불러온 계획이에요');
  }

  async function init() {
    const d = await store.getSetting('recDraft', null);
    if (d && Array.isArray(d.exs)) { S.rec = { ...blank(), ...d, act: {} }; for (const e of S.rec.exs) e.name = ui.canonName(e.name); } // 이름을 바꾸기 전에 적던 기록도 새 이름으로
    renderTimer();
  }
  WM.mods.rec = { html, act, input, change, init, loadEdit, startNew, openPick, quickAdd, startRoutine, startPlan, fill, names, known, lastKg, cell: { kindOf, editable, newSet, toSave, untouched, setReady, prevText, lastOf, uName, isLb }, sheets: { pick: pickSheetHtml, recpend: pendSheetHtml, rtsave: routineSaveHtml, recdiscard: discardHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
