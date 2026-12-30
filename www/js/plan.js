/* 운동멱살 plan.js: 요일 계획과 실적(0.9.0, 2026-12-22 디렉터 「계획을 먼저 월화수목금토일로, 실적이 나오면 맞춰 준다」).
 * 계산은 core.js 14장(planWeek, planMoves, planPropose)이 하고, 이 파일은 저장, 홈 화면 조각, 계획 고치기 화면을 맡는다.
 * 계획은 폰 안에만 둔다(settings 의 plan, planWk). 노션 운동 목표 표를 쓰는 운영자는 그 표가 계획의 원본이다.
 * 참고한 앱: Runna(밀린 운동을 같은 주 다른 날로 옮기기, 건너뛰기), Fitbod(요일과 주 목표). 옮길 날은 앱이 먼저 고르고 한 번 눌러 확정한다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON;
  const DN = ['일', '월', '화', '수', '목', '금', '토'];
  const dayName = (d) => DN[d] + '요일';
  const KEEP_WEEKS = 26;
  ui.PAGES.add('plan'); ui.PAGES.add('planday');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const thisMon = () => core.mondayOf(core.todayKST());

  // ---------- 저장 ----------
  let ver = 0, memo = {}, memoKey = '';
  const bump = () => { ver++; };
  function save() { bump(); store.setSetting('plan', S.plan); store.setSetting('planWk', S.planWk); ui.notifyLater(); }
  const propose = () => core.planPropose(S.workouts, core.todayKST(), { parts: S.prof.parts, sets: S.prof.sets, days: S.prof.days, userDict: ui.partDict() });
  // 이번 주 계획을 지금 계획과 같게 한다. 옮긴 것, 건너뛴 것, 이번 주만 바꾼 하루는 그대로 둔다
  function stamp() {
    const m = thisMon(), old = S.planWk[m] || {};
    S.planWk = { ...S.planWk, [m]: { ...old, days: clone(S.plan.days), at: old.at !== undefined ? old.at : S.plan.at > m ? S.plan.at : '' } };
    const ks = Object.keys(S.planWk).sort();
    for (const k of ks.slice(0, Math.max(0, ks.length - KEEP_WEEKS))) delete S.planWk[k];
  }
  // 계획이 없으면 제안을 바로 쓰고, 새 주가 되면 그 주 계획을 남긴다(뒤에 계획을 바꿔도 지난주는 그대로 보이게)
  function ensure() {
    let ch = false;
    if (!S.plan || S.plan.src === 'tpl') {
      const p = propose();
      if (!S.plan || p.src === 'auto') { S.plan = p; ch = true; const w = S.planWk[thisMon()]; if (w && p.src === 'auto') w.at = ''; }
    }
    if (ch || !S.planWk[thisMon()]) { stamp(); save(); }
  }
  async function load() { S.plan = await store.getSetting('plan', null); S.planWk = await store.getSetting('planWk', {}); S.lv = await store.getSetting('lv', {}); bump(); }
  // 노션 운동 목표 표를 다시 읽었을 때. 직접 고친 계획은 덮지 않는다
  function nameOf(goal) {
    const cn = ui.canonName(goal);
    for (let i = S.workouts.length - 1, n = 0; i >= 0 && n < 60; i--, n++) for (const e of S.workouts[i].exercises || []) {
      if (e.name === cn || core.matchGoal(e.name, S.goals, S.aliases).name === goal) return e.name; // 이 목표로 이어지는 종목 가운데 마지막에 한 것(랫 풀다운 케이블과 머신은 목표가 다르다)
    }
    return cn;
  }
  function fromGoals(rows, force) {
    S.planRows = rows;
    if (!rows || (!force && S.plan && S.plan.src === 'my')) return false;
    const p = core.planFromGoals(rows, core.todayKST(), nameOf, ui.partDict());
    if (!p || (S.plan && S.plan.src === 'goals' && JSON.stringify(p.days) === JSON.stringify(S.plan.days))) return false;
    S.plan = p; const w = S.planWk[thisMon()]; if (w) w.at = '';
    stamp(); save();
    if (S.tab === 'home' && !S.sheet) ui.render();
    return true;
  }
  // 노션 연결을 끊거나 내 표로 바꾸면 가져온 계획은 내 계획이 된다
  function detach() { S.planRows = null; if (S.plan && S.plan.src === 'goals') { S.plan = { ...S.plan, src: 'my' }; save(); } }

  // ---------- 한 주 보기 ----------
  function view(mon) {
    ensure();
    mon = mon || thisMon();
    const today = core.todayKST(), key = [ver, S.dataVer, S.workouts.length, today, S.rest.join(','), JSON.stringify(S.injuries)].join('|');
    if (key !== memoKey) { memo = {}; memoKey = key; }
    if (!memo[mon]) {
      memo[mon] = core.planWeek(S.plan, S.planWk[mon], S.workouts, mon, today, { userDict: ui.partDict(), injuries: S.injuries, rest: S.rest.includes(mon) });
      memo[mon].guess = !S.planWk[mon] && mon < thisMon(); // 그 주에는 계획이 없었다
    }
    return memo[mon];
  }
  const find = (id, mon) => view(mon).ses.find((s) => s.id === +id);
  const wkEdit = (mon, f) => { const w = clone(S.planWk[mon] || { days: S.plan.days, at: '' }); f(w); S.planWk = { ...S.planWk, [mon]: w }; save(); };

  // ---------- 글 ----------
  const amount = (s) => (s.k === 'lift' ? s.p + '세트' : '');
  const ST = {
    good: '다 했어요', mid: '거의 했어요', low: '조금 했어요', miss: '밀렸어요', off: '안 했어요', skip: '건너뛰었어요', today: '오늘 해요', plan: '예정', none: '계획 전이에요', hurt: '부상으로 쉬어요',
  };
  function stText(s) {
    if (s.at !== s.date) return ui.dowOf(s.at) + '요일에 ' + (s.at < s.date ? '당겨서' : '미뤄서') + ' 했어요';
    if (s.bySub) return '다른 유산소로 했어요';
    if (s.k === 'cardio' && s.byAlt) return '맨몸 운동으로 했어요';
    if (s.st === 'miss' && s.date < thisMon()) return s.k === 'cardio' ? '기록이 없어요' : '못 했어요'; // 끝난 주는 밀린 것이 아니다
    return s.k === 'cardio' && s.st === 'good' ? '했어요' : ST[s.st];
  }
  function sessionsBefore(name, date) {
    const k = core.exKey(name), out = [];
    for (let i = S.workouts.length - 1; i >= 0 && out.length < 4; i--) {
      const w = S.workouts[i]; if (w.date >= date) continue;
      const x = (w.exercises || []).find((y) => core.exKey(y.name) === k);
      if (x && x.sets && x.sets.length) out.push({ date: w.date, sets: x.sets });
    }
    return out;
  }
  function target(e, date) {
    const u = ui.unitFor(e.n), t = core.planTarget(e, sessionsBefore(e.n, date), u, S.plan.src === 'goals');
    return t && t.kg > 0 && u === 'lb' ? { ...t, kg: core.fromLb(Math.round(core.toLb(t.kg) / 5) * 5) } : t; // 파운드 머신은 핀(5lb)에 맞춘다
  }
  const kgr = (name, kg, reps) => (kg > 0 ? ui.wTxt(kg, ui.unitFor(name)) : '맨몸') + (reps ? ' ' + reps + '회' : '');
  function planText(e, date) {
    const t = target(e, date);
    return (t ? kgr(e.n, t.kg, t.reps) : e.lo ? e.lo + '~' + e.hi + '회' : '') + ' ' + e.s + '세트';
  }
  function doneText(e) {
    if (!e.d) return '';
    const by = e.by.filter((n) => core.exKey(n) !== e.key);
    return e.d + '세트' + (e.same && e.top ? ', 최고 ' + kgr(e.by[0], e.top.kg, e.top.reps) : '') + (by.length ? ', ' + by[0] + josaRo(by[0]) + (e.same ? '도' : '') + ' 채움' : '');
  }
  const josaRo = (w) => { const c = String(w).replace(/\s*\([^)]*\)\s*$/, '').slice(-1).charCodeAt(0) - 0xac00, b = c >= 0 && c < 11172 ? c % 28 : 0; return b && b !== 8 ? '으로' : '로'; };

  // ---------- 홈: 요일 줄 ----------
  // 날짜 동그라미 색이 곧 그날의 계획 대비 실적이다. 누르면 아래 요일별 줄이 열린다
  function dayState(d, v) {
    const s = d.ses[0];
    if (v.rest && !d.sets && !d.cardio) return 'rest';
    if (!s) return d.sets || d.cardio ? 'free' : 'rest';
    return s.st;
  }
  function stripHtml(today) {
    const v = view();
    return '<div class="week pw">' + v.days.map((d) => {
      const st = dayState(d, v), s = d.ses[0], away = !s && v.ses.find((x) => x.id === d.dow && x.at !== d.date), l = s ? s.t : d.sets ? '자유' : d.cardio ? '유산소' : away ? '옮김' : '쉼';
      const say = dayName(d.dow) + ', ' + (s ? '계획 ' + s.t + ' ' + amount(s) + ', ' + stText(s) : l);
      return '<button class="day' + (d.date === today ? ' on' : '') + ' s-' + st + (s && s.opt ? ' soft' : '') + '" data-act="planday" data-date="' + d.date + '" aria-label="' + esc(say) + '"><span class="dw">' + DN[d.dow] + '</span><span class="dd num">' + (+d.date.slice(8, 10)) + '</span><span class="dl">' + esc(l) + '</span></button>';
    }).join('') + '</div>';
  }

  // ---------- 홈: 밀린 운동 옮기기 ----------
  function fixHtml() {
    const v = view();
    if (v.rest || !v.owe.length) return '';
    return v.owe.map((s) => {
      const b = core.planBest(v, s.id), left = s.k === 'lift' ? s.p - s.d : 0;
      const n = dayName(s.dow) + ' ' + s.t + (left ? ' ' + left + '세트' : ''), t = n + core.josa(n, '이', '가') + ' 밀렸어요';
      let h = '<div class="card fixc"><div class="row">' + ui.lic('refresh', 'pink') + '<span class="grow"><b>' + esc(t) + '</b><span class="xs muted">' + esc(b ? (b.date === v.today ? '오늘' : dayName(b.dow)) + '로 옮기는 게 좋아요. ' + b.why : '이번 주에는 옮길 만한 날이 없어요. 다음 주 계획에서 이어 가요') + '</span></span></div>';
      h += '<div class="btnrow">' + (b ? '<button class="btn sm" data-act="planmv" data-id="' + s.id + '" data-to="' + b.dow + '">' + (b.date === v.today ? '오늘' : dayName(b.dow)) + '로 옮기기</button>' : '') + '<button class="btn gray sm fit" data-act="planmvopen" data-id="' + s.id + '">다른 날</button><button class="btn gray sm fit" data-act="planskip" data-id="' + s.id + '">건너뛰기</button></div></div>';
      return h;
    }).join('');
  }

  // ---------- 다음 단계(0.10.0): 계획을 잘 지킨 주가 쌓이면 한 단계 올리자고 한다 ----------
  // 계산은 core.levelCheck. 누르기 전에는 아무것도 바꾸지 않는다. S.lv: { n 오른 횟수, at, up, ack, heal, kind, changes, from, to }
  let lvMemo = null, lvKey = '', lvBusy = false;
  function level() {
    ensure();
    const today = core.todayKST(), key = [ver, S.dataVer, S.workouts.length, today, S.rest.join(','), JSON.stringify([S.injuries, S.prof, S.lv]), S.weights.length].join('|');
    if (!lvMemo || key !== lvKey) { lvKey = key; lvMemo = core.levelCheck({ plan: S.plan, planWk: S.planWk, workouts: S.workouts, today, prof: S.prof, rest: S.rest, injuries: S.injuries, userDict: ui.partDict(), unitOf: ui.unitFor, weights: S.weights, log: S.lv }); }
    return lvMemo;
  }
  const saveLv = (v) => { S.lv = v; bump(); return store.setSetting('lv', v); };
  const lvVal = (c, v) => (c.prop === 'kg' ? ui.wTxt(v, ui.unitFor(c.n)) : v + '세트');
  const lvRows = (r, back) => (r.changes || []).map((c) => '<div class="lv-r"><span class="grow">' + esc(c.n) + '</span><span class="num muted">' + esc(lvVal(c, back ? c.to : c.from)) + '</span>' + ICON.right + '<b class="num">' + esc(lvVal(c, back ? c.from : c.to)) + '</b></div>').join('');
  const kept = (r) => '최근 ' + r.n + '주 중 ' + r.good + '주, 계획 세트를 80% 넘게 했어요.';
  // [제목, 이유, 해 보는 법]
  function lvText(r) {
    const dd = (d) => ui.mdLabel(d);
    if (r.status === 'up' && r.kind === 'kg') { const c = r.changes[0]; return [r.changes.length > 1 ? r.changes.length + '종목 무게를 올릴 때예요' : '무게를 한 단계 올릴 때예요', kept(r) + ' 지난번에 계획한 횟수도 모든 세트에서 채웠어요.', r.changes.length === 1 && c.lo && c.lo < c.r ? '처음에는 횟수가 ' + c.lo + '회까지 줄어도 괜찮아요. 2주 동안 다시 ' + c.r + '회로 늘려 가요.' : '처음에는 횟수가 한두 번 줄어도 괜찮아요. 2주 동안 다시 채워 가요.']; }
    if (r.status === 'up' && r.kind === 'sets') return [r.part + ' 세트를 하나 늘릴 때예요', kept(r) + ' ' + r.part + core.josa(r.part, '은', '는') + ' 한 주 ' + r.from + '세트에서 ' + r.to + '세트가 돼요.', '무게는 그대로 두고 세트만 더해요. 마지막 세트에서 2번쯤 더 할 수 있을 만큼만 힘을 써요.'];
    if (r.status === 'up') return ['목표를 부위마다 주 ' + r.to + '세트로 올릴 때예요', kept(r) + ' 계획도 이미 ' + r.to + '세트를 채우고 있어요.', '요일 계획은 그대로예요. 리포트 점수의 목표만 ' + r.from + '세트에서 ' + r.to + '세트로 바뀌어요.'];
    if (r.status === 'back') return ['한 단계 내려가는 게 좋아요', r.why === 'heavy' ? '올린 무게로 두 번 했는데 횟수를 못 채웠어요.' : '바꾼 뒤 2주 동안 계획을 60%도 못 했어요.', '내려가서 2주 채우고 다시 올리는 편이 더 빨라요.'];
    if (r.status === 'hurt') return ['지금은 올리지 않아요', dd(r.date) + ' 기록 메모에 다친 이야기가 있어요. ' + dd(r.until) + '부터 다시 볼게요.', '다친 곳을 안 쓰는 운동만 지금 계획대로 이어 가요.'];
    if (r.status === 'wait') return ['바꾼 계획에 익숙해지는 중이에요', dd(r.until) + '부터 다시 봐요. ' + r.left + '일 남았어요.', ''];
    if (r.status === 'nolog') return ['아직 지켜보는 중이에요', '끝난 주가 ' + r.left + '주 더 쌓이면 올릴지 알려 줄게요.', ''];
    if (r.status === 'almost') return ['조금만 더 하면 올릴 수 있어요', '최근 ' + r.n + '주 중 ' + r.good + '주를 지켰어요. ' + r.left + '주 더 계획 세트를 80% 넘게 하면 다음 단계를 제안해요.', ''];
    if (r.status === 'hold') return ['지금 무게를 채우는 중이에요', kept(r) + ' ' + r.close.n + core.josa(r.close.n.replace(/\s*\([^)]*\)\s*$/, ''), '은', '는') + ' 지난번 ' + r.close.s + '세트 중 ' + r.close.h + '세트에서 ' + r.close.r + '회를 했어요.', '모든 세트에서 채우면 무게를 올리자고 할게요.'];
    if (r.status === 'cut') return ['체중이 빠지는 동안은 세트를 늘리지 않아요', kept(r) + ' 지금은 무게를 지키는 것만으로 충분해요.', ''];
    if (r.status === 'top') return ['지금 계획으로 충분해요', kept(r) + ' 더 늘리지 않고 이어 가면 돼요.', ''];
    return null;
  }
  // home 이면 올리거나 내릴 것이 있을 때만 보인다. 주간 계획 화면에는 늘 지금 상태가 보인다
  function levelHtml(home) {
    const r = level(), ask = r.status === 'up' || r.status === 'back', t = lvText(r);
    if (!t || (home && (!ask || r.snooze || S.rest.includes(thisMon())))) return '';
    let h = '<div class="card fixc lvc"><div class="row">' + ui.lic(r.status === 'hurt' ? 'aid' : r.status === 'back' ? 'refresh' : 'target', r.status === 'hurt' || r.status === 'back' ? 'pink' : 'green') + '<span class="grow"><b>' + esc(t[0]) + '</b><span class="xs muted">' + esc(t[1]) + '</span></span></div>';
    if (ask && r.kind !== 'tier') h += '<div class="lv-l">' + lvRows(r, r.status === 'back') + '</div>';
    else if (r.status === 'wait' && (S.lv || {}).up && S.lv.kind !== 'tier') h += '<div class="lv-l">' + lvRows(S.lv) + '</div>';
    if (t[2]) h += '<p class="xs muted lv-p">' + esc(t[2]) + '</p>';
    if (!home && r.weeks.length) h += '<div class="lv-w">' + r.weeks.map((w) => '<span class="' + (w.ok ? 'ok' : '') + '"><b class="num">' + w.pct + '%</b>' + ui.mmdd(w.monday) + ' 주</span>').join('') + '</div>';
    if (ask) h += '<div class="btnrow"><button class="btn sm" data-act="' + (r.status === 'back' ? 'planlvback' : 'planlvup') + '">' + (r.status === 'back' ? '이전 계획으로' : '이 계획으로 바꾸기') + '</button><button class="btn gray sm fit" data-act="planlvkeep">지금 계획 유지</button></div>';
    if (r.status === 'wait' && (S.lv || {}).up) h += '<div class="btnrow"><button class="btn gray sm" data-act="planlvback">이전 계획으로</button></div>';
    if (r.status === 'hurt') h += '<div class="btnrow"><button class="btn gray sm" data-act="planlvheal">다 나았어요</button></div>';
    return h + '</div>';
  }
  // 바꾼 것을 넣는다. 노션 표 계획은 표를 먼저 바꾸고(실패하면 앱도 그대로), 앱 계획은 폰에서 바꾼다
  async function lvWrite(x, back) {
    if (x.kind === 'tier') { S.prof = { ...S.prof, sets: back ? x.from : x.to }; await store.setSetting('profile', S.prof); ui.touch(); bump(); return; }
    if (S.plan.src === 'goals') {
      const g = await WM.api.goalStep(x.changes.map((c) => ({ n: c.gn, s: c.gs, prop: c.prop, from: back ? c.to : c.from, to: back ? c.from : c.to })));
      S.goals = g.goals; await store.setSetting('goals', S.goals); fromGoals(g.plan); return;
    }
    const days = core.levelDays(S.plan.days, x.changes, back);
    if (!days) throw new Error('그사이 계획이 바뀌었어요. 다시 확인해 주세요');
    S.plan = { ...S.plan, src: S.plan.src === 'tpl' ? 'my' : S.plan.src, days }; stamp(); save();
  }
  async function lvAct(a) {
    const r = level(), old = S.lv || {}, today = core.todayKST(), redrawAll = () => { if (S.sheet) ui.renderSheet(); ui.render(); };
    if (a === 'planlvkeep') { await saveLv({ ...old, ack: today }); redrawAll(); ui.toast('지금 계획을 이어 가요. 2주 뒤에 다시 물어볼게요'); return; }
    if (a === 'planlvheal') { await saveLv({ ...old, heal: today }); redrawAll(); ui.toast('다시 볼게요. 처음 며칠은 가볍게 해요'); return; }
    const back = a === 'planlvback';
    if (lvBusy || (back ? !old.up : r.status !== 'up')) return;
    const x = back ? { kind: old.kind, changes: old.changes, from: old.from, to: old.to } : { kind: r.kind, changes: r.changes, from: r.from, to: r.to };
    lvBusy = true;
    try {
      await lvWrite(x, back);
      await saveLv({ n: Math.max(0, (old.n || 0) + (back ? -1 : 1)), at: today, up: !back, heal: old.heal || '', ...x });
      redrawAll();
      ui.toast(back ? '이전 계획으로 돌아왔어요' : '다음 계획부터 바뀌었어요. 2주 뒤에 다시 볼게요', 8000, { label: '되돌리기', fn: async () => {
        try { await lvWrite(x, !back); await saveLv(old); redrawAll(); ui.toast('바꾸기 전으로 되돌렸어요'); } catch (e) { ui.toast('되돌리지 못했어요: ' + e.message); }
      } });
    } catch (e) { ui.toast('바꾸지 못했어요: ' + e.message); }
    finally { lvBusy = false; }
  }
  // 월요일 알림에 붙이는 한 줄
  function levelLine() { const r = level(); return r.snooze ? '' : r.status === 'up' ? lvText(r)[0] : ''; }

  // ---------- 홈: 큰 카드에 들어갈 말 ----------
  function heroInfo() {
    const v = view(), today = v.today, d = v.days.find((x) => x.date === today), trained = d.sets > 0 || d.cardio;
    const todo = d.ses.filter((s) => s.at === today && !s.skip && (s.st === 'today' || (s.st === 'low' && s.k === 'lift')));
    const now = todo.find((s) => !s.opt) || todo[0], next = v.ses.filter((s) => s.date > today && s.st === 'plan' && !s.opt).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
    const pct = Math.round(Math.min(1, v.rate) * 100), all = v.need > 0 && v.n >= v.need && v.rate >= 0.8;
    const o = { v, pct, now, trained, tone: '', big: '', unit: '', sub: '', rule: '', bubble: '' };
    if (v.rest) return { ...o, tone: 'rest', big: '쉼', unit: '이번 주', sub: '계획은 다음 주 월요일부터 이어져요', bubble: '푹 쉬고 다음 주에 만나요' };
    if (!v.need) return { ...o, big: v.d + v.extra + v.plus + '세트', unit: '했어요', sub: '이번 주 계획이 없어요. 계획을 먼저 세워 볼까요', bubble: '계획을 세우면 같이 맞춰 가요' };
    o.big = all ? '100%' : v.left ? v.left + '세트' : v.need - v.n + '번'; o.unit = all ? '계획을 채웠어요' : '남았어요';
    if (all && pct < 100) o.big = pct + '%';
    o.tone = all ? 'good' : '';
    o.sub = '계획 ' + v.p + '세트 중 ' + v.d + '세트, 계획한 운동 ' + v.n + '/' + v.need + '번' + (v.plus + v.extra ? ', 더 한 것 ' + (v.plus + v.extra) + '세트' : '');
    // 0.14.1: 한 세트만 하고 저장하면 번수가 그대로라 헷갈린다. 덜 채운 날이 있으면 몇 세트부터 1번인지 적는다
    const sh = core.sesShort(v);
    if (sh) o.rule = (sh.now ? '' : dayName(sh.dow) + ' ') + sh.t + core.josa(sh.t, '은', '는') + ' ' + sh.min + '세트부터 1번으로 세요. ' + sh.more + '세트 더 하면 돼요';
    o.bubble = all ? '이번 주 계획을 다 했어요' : now ? '오늘은 ' + now.t + (now.k === 'lift' ? ' ' + (now.p - now.d) + '세트' : '') + (now.k === 'lift' ? '예요' : core.josa(now.t, '이에요', '예요')) : trained ? (d.ses.some((s) => s.st === 'good' || s.st === 'mid') ? '오늘 계획 다 했어요' : '계획에 없던 날도 했네요') : v.owe.length ? dayName(v.owe[0].dow) + ' ' + v.owe[0].t + core.josa(v.owe[0].t, '이', '가') + ' 밀렸어요' : next ? '오늘은 쉬고, ' + dayName(next.dow) + '에 ' + next.t + core.josa(next.t, '을', '를') + ' 해요' : '오늘은 쉬는 날이에요';
    return o;
  }

  // ---------- 홈: 요일별 계획과 실적 ----------
  function itemHtml(e, s) {
    const cls = e.hurt ? 'hurt' : e.d >= e.s ? 'good' : e.d ? 'mid' : '';
    return '<div class="pi ' + cls + '"><i class="pi-c">' + (e.d >= e.s && !e.hurt ? ICON.check : '') + '</i><div class="grow"><b>' + esc(e.n) + '</b><div class="pi-t num"><span>계획</span>' + esc(planText(e, s.at)) + '</div>' + (e.hurt ? '<div class="pi-t"><span>쉼</span>' + esc(e.g) + ' 부상 모드예요</div>' : e.d ? '<div class="pi-t num did"><span>실적</span>' + esc(doneText(e)) + '</div>' : '') + '</div><span class="pi-n num"><b>' + e.d + '</b>/' + e.s + '</span></div>';
  }
  function bodyHtml(s, d, v) {
    const cur = v.monday === thisMon(), fut = v.monday > thisMon();
    let h = '<div class="pw-b">';
    if (s.k === 'lift') h += s.x.map((e) => itemHtml(e, s)).join('');
    else h += '<div class="small muted">' + (s.st === 'good' ? '기록에 ' + esc(s.byAlt ? '맨몸 운동' : s.t) + core.josa(s.byAlt ? '운동' : s.t, '이', '가') + ' 있어요.' : esc(s.t) + core.josa(s.t, '을', '를') + ' 기록하면 저절로 채워져요.') + (s.alt && s.st !== 'good' ? '<br>못 가면: ' + esc(s.alt.map((e) => e.n + ' ' + e.s + '세트').join(', ')) : '') + '</div>';
    const runs = d.cardio && d.ses[0] === s ? runsOf(d.date) : [];
    if (runs.length) h += '<div class="small pw-note"><b>이날 유산소</b> <span class="muted num">' + esc(runs.map((x) => x.name + (x.text ? ' ' + x.text : '')).join(', ')) + '</span></div>';
    if (s.opt) h += '<div class="xs muted pw-note">선택이에요. 안 해도 밀린 것으로 세지 않아요.</div>';
    if (d.extra && d.ses[0] === s) h += '<div class="xs muted pw-note">계획보다 ' + d.extra + '세트 더 했어요.</div>';
    const b = [];
    const open = ['today', 'plan', 'miss', 'low', 'off'].includes(s.st);
    if (cur && s.at === v.today && s.k === 'lift' && (s.st === 'today' || s.st === 'low')) b.push('<button class="btn sm" data-act="planstart" data-id="' + s.id + '">' + (s.d ? '남은 것 이어서 하기' : '계획대로 시작') + '</button>');
    if (cur && open && !s.skip) b.push('<button class="btn gray sm' + (b.length ? ' fit' : '') + '" data-act="planmvopen" data-id="' + s.id + '">다른 날로</button>');
    if (cur && s.moved && open) b.push('<button class="btn gray sm fit" data-act="planback" data-id="' + s.id + '">되돌리기</button>');
    if (cur && s.skip) b.push('<button class="btn gray sm" data-act="planunskip" data-id="' + s.id + '">다시 하기</button>');
    if (d.rec) b.push('<button class="btn gray sm' + (b.length ? ' fit' : '') + '" data-act="gocal" data-date="' + d.date + '">기록 보기</button>');
    if (!d.rec && (cur || fut) && s.at >= v.today) b.push('<button class="btn gray sm fit" data-act="planedit" data-v="' + s.id + '">고치기</button>');
    return h + (b.length ? '<div class="btnrow">' + b.join('') + '</div>' : '') + '</div>';
  }
  // 그날 한 유산소(0.11.0). 줄에는 짧게(괄호 뺀 이름), 펼치면 시간과 거리까지
  const runsOf = (date) => core.cardioItems(S.workouts.find((x) => x.date === date));
  const runName = (n) => n.replace(/\s*\([^)]*\)/g, '');
  function rowHtml(d, s, i, v, maxP) {
    const id = d.date + ':' + (s ? s.id : 'x'), open = S.planOpen === id || (S.planOpen === d.date && !i);
    const head = i ? '<span class="pw-d"></span>' : '<span class="pw-d' + (d.date === v.today ? ' now' : '') + '"><b>' + DN[d.dow] + '</b><span class="num">' + (+d.date.slice(8, 10)) + '</span></span>';
    const runs = d.cardio ? runsOf(d.date) : [];
    if (!s) {
      const did = d.sets || d.cardio, only = !d.sets && runs.length, away = v.ses.find((x) => x.id === d.dow && x.at !== d.date); // 다른 날로 옮긴 계획은 원래 자리에 흔적을 남긴다
      return '<div class="pw-r s-' + (did ? 'free' : 'rest') + '"><button class="pw-h" ' + (did ? 'data-act="gocal"' : 'data-act="planedit" data-v="' + d.dow + '"') + ' data-date="' + d.date + '">' + head + '<span class="grow pw-m"><span class="pw-t">' + (only ? esc(runName(runs[0].name)) + '<span class="pw-s">' + esc(runs[0].text) + '</span>' : did ? '계획에 없던 운동' + (runs.length ? '<i>유산소</i>' : '') : away ? esc(away.t) + '<span class="pw-s">' + DN[core.dowNum(away.at)] + '요일로 옮겼어요</span>' : '쉼') + '</span></span><span class="pw-n num">' + (d.sets ? '<b>' + d.sets + '</b>세트' : d.cardio ? (only && runs[0].name === '유산소' ? '했어요' : '유산소') : '') + '</span></button></div>';
    }
    const st = s.st, tag = (s.opt ? '<i>선택</i>' : '') + (s.moved ? '<i>옮김</i>' : '') + (runs.length && !i && s.k === 'lift' ? '<i>유산소</i>' : '');
    const w = s.k === 'lift' ? Math.max(24, Math.round((s.p / maxP) * 100)) : 24, f = Math.round(Math.min(1, s.pct) * 100);
    return '<div class="pw-r s-' + st + (open ? ' open' : '') + '"><button class="pw-h" data-act="planrow" data-v="' + id + '" aria-expanded="' + open + '">' + head +
      '<span class="grow pw-m"><span class="pw-t">' + esc(s.t) + tag + '<span class="pw-s">' + esc(stText(s)) + '</span></span><span class="pw-bar" style="width:' + w + '%"><i data-m="grow" data-m-key="home:pw:' + d.date + s.id + '" data-m-d="' + d.dow * 40 + '" style="width:' + f + '%"></i></span></span>' +
      '<span class="pw-n num">' + (s.k === 'lift' ? '<b>' + s.d + '</b>/' + s.p : st === 'good' ? '<b>1</b>/1' : '0/1') + '</span>' + ICON.down + '</button>' + (open ? bodyHtml(s, d, v) : '') + '</div>';
  }
  function weekHtml() {
    const mon = S.planMon || thisMon(), v = view(mon), today = v.today, tm = thisMon();
    if (S.planOpen === undefined || S.planOpen === null) S.planOpen = today;
    const maxP = Math.max(1, ...v.ses.map((s) => s.p));
    const first = S.workouts.length ? core.mondayOf(S.workouts[0].date) : tm;
    let h = '<div class="sec-title" id="planWeek"><span>요일별 계획과 실적</span><button class="link" data-act="myopen" data-v="plan">계획 고치기</button></div><div class="card pwbox" data-m-scope>';
    h += '<div class="pw-nav"><button class="iconbtn" data-act="planwk" data-v="-7" aria-label="지난주"' + (mon <= first ? ' disabled' : '') + '>' + ICON.left + '</button><span><b>' + (mon === tm ? '이번 주' : mon === core.addDays(tm, -7) ? '지난주' : mon === core.addDays(tm, 7) ? '다음 주' : ui.mmdd(mon) + ' 주') + '</b><span class="xs muted num">' + ui.mmdd(mon) + ' ~ ' + ui.mmdd(v.sunday) + (v.need && mon <= tm ? ', 계획 ' + v.p + '세트 중 ' + v.d + '세트' : v.p ? ', 계획 ' + v.p + '세트' : '') + '</span></span><button class="iconbtn" data-act="planwk" data-v="7" aria-label="다음 주"' + (mon > tm ? ' disabled' : '') + '>' + ICON.right + '</button></div>';
    for (const d of v.days) h += d.ses.length ? d.ses.map((s, i) => rowHtml(d, s, i, v, maxP)).join('') : rowHtml(d, null, 0, v, maxP);
    if (v.guess) h += '<p class="xs muted pw-foot">그 주에는 계획이 없어서 지금 계획과 견줬어요.</p>';
    else if (mon === tm) h += '<p class="xs muted pw-foot">' + SRC[S.plan.src] + ' 운동을 저장하면 요일이 달라도 같은 부위 계획에 맞춰 채워요.' + (v.ses.some((s) => s.st === 'none') ? ' 시작하기 전 요일은 이번 주 계획에서 뺐어요.' : '') + '</p>';
    return h + '</div>';
  }
  const SRC = {
    goals: '노션 운동 목표 표에서 가져온 계획이에요.', auto: '지난 8주 기록으로 짠 계획이에요.', tpl: '처음 시작하기 좋은 기본 계획이에요.', my: '직접 고친 계획이에요.',
  };

  // ---------- 계획 고치기 화면 ----------
  const scope = () => S.planScope || 'all';
  const editDays = () => (scope() === 'wk' ? core.planDays(S.plan, S.planWk[thisMon()]) : core.planDays(S.plan, null));
  function partsLine(days) {
    const g = {}; let opt = 0;
    for (const d of Object.values(days)) if (d.k === 'lift') for (const e of d.x) {
      if (d.opt) { opt += e.s; continue; } // 빠져도 되는 날은 따로 적는다(홈 숫자와 같게)
      const p = core.p6(e.p || core.partOf(e.n, ui.partDict())); g[p] = (g[p] || 0) + e.s; }
    return core.SIX.filter((p) => g[p]).map((p) => p + ' ' + g[p]).concat(opt ? '선택 ' + opt : []).join(', ');
  }
  function pageHtml() {
    ensure();
    const lv = levelHtml(false), days = editDays(), wk = S.planWk[thisMon()] || {}, changed = Object.keys(wk.own || {}).length + Object.keys(wk.mv || {}).length + (wk.skip || []).length;
    let h = ui.pageHead('주간 계획');
    h += '<div class="card"><div class="seg2"><button class="' + (scope() === 'all' ? 'on' : '') + '" data-act="planscope" data-v="all">매주</button><button class="' + (scope() === 'wk' ? 'on' : '') + '" data-act="planscope" data-v="wk">이번 주만</button></div>';
    h += '<p class="xs muted" style="margin:12px 0 0">' + (scope() === 'wk' ? '이번 주에만 바뀌고, 다음 주에는 매주 계획으로 돌아가요.' : SRC[S.plan.src] + (S.plan.src === 'goals' ? ' 여기서 고치면 그때부터는 앱 계획을 써요.' : '')) + '</p></div>';
    if (lv && scope() === 'all') h += '<div class="sec-title"><span>다음 단계</span></div>' + lv + '<div class="sec-title"><span>요일별 계획</span></div>';
    h += '<div class="list">' + core.WEEK.map((d) => {
      const x = days[d], n = x && x.k === 'lift' ? x.x.reduce((a, e) => a + e.s, 0) : 0;
      return '<button class="li" data-act="planedit" data-v="' + d + '"><span class="pw-d"><b>' + DN[d] + '</b></span><span class="grow">' + esc(core.dayTitle(x, ui.partDict())) + (x && x.opt ? ' <span class="xs muted">선택</span>' : '') + '<span class="sub">' + esc(!x ? '쉬는 날' : x.k === 'cardio' ? '유산소' : x.x.map((e) => e.n + ' ' + e.s).join(', ')) + '</span></span><span class="lv">' + (n ? '<span class="num">' + n + '세트</span>' : '') + ICON.right + '</span></button>';
    }).join('') + '</div>';
    const pl = partsLine(days);
    if (pl) h += '<p class="xs muted pnote">한 주 세트: ' + esc(pl) + '</p>';
    h += '<div class="card" style="background:none;box-shadow:none;padding:0 4px"><div class="stack">';
    if (changed) h += '<button class="btn sub" data-act="planwkreset">이번 주 바꾼 것 되돌리기</button>';
    if (S.planRows && S.plan.src !== 'goals') h += '<button class="btn sub" data-act="plangoals">노션 목표 표 계획으로 되돌리기</button>';
    if (S.plan.src !== 'goals') h += '<button class="btn gray" data-act="planauto">내 기록으로 다시 짜기</button>';
    h += '</div></div><p class="xs muted pnote">' + (S.plan.src === 'goals' ? '무게와 횟수는 노션 운동 목표 표를 따라요. 표를 고치면 다음 동기화 때 바뀌어요.' : '무게는 지난 실적으로 정해요. 모든 세트에서 횟수를 다 채우면 다음 계획 무게가 올라가요.') + ' 운동 일수와 목표 부위는 마이 > 목표와 부위에서 바꿔요.</p>';
    return '<div class="panel">' + h + '</div>';
  }
  function dayHtml() {
    const d = S.planEd, x = editDays()[d], kind = x ? x.k : 'rest';
    let h = ui.pageHead(dayName(d) + (scope() === 'wk' ? ' (이번 주만)' : ''));
    const kb = (k, l) => '<button class="' + (kind === k ? 'on' : '') + '" data-act="plankind" data-v="' + k + '">' + l + '</button>';
    h += '<div class="card"><div class="seg2">' + kb('lift', '근력') + kb('cardio', '풋살, 유산소') + kb('rest', '쉼') + '</div>';
    if (x) h += '<div class="between" style="margin-top:16px"><span class="grow">빠져도 되는 날<span class="xs muted" style="display:block">켜면 안 해도 밀린 것으로 세지 않아요</span></span><button class="switch' + (x.opt ? ' on' : '') + '" data-act="planopt" role="switch" aria-checked="' + !!x.opt + '" aria-label="빠져도 되는 날"></button></div>';
    if (x && x.k === 'cardio') h += '<div class="seg2" style="margin-top:16px"><button class="' + (x.fut ? 'on' : '') + '" data-act="planfut" data-v="1">풋살</button><button class="' + (x.fut ? '' : 'on') + '" data-act="planfut" data-v="">다른 유산소</button></div>';
    h += '</div>';
    if (kind === 'lift') {
      h += '<div class="card">' + x.x.map((e, i) => '<div class="pe"><div class="grow"><b>' + esc(e.n) + '</b><span class="xs muted num">' + esc(planText(e, core.addDays(core.todayKST(), 1))) + '</span></div><div class="pe-s"><button data-act="plansets" data-i="' + i + '" data-d="-1" aria-label="' + (e.s > 1 ? '한 세트 빼기' : '종목 빼기') + '">' + (e.s > 1 ? '-' : ICON.trash) + '</button><b class="num">' + e.s + '</b><button data-act="plansets" data-i="' + i + '" data-d="1" aria-label="한 세트 더하기">+</button></div></div>').join('') +
        '<button class="btn sub sm" style="margin-top:12px" data-act="planpick">종목 더하기</button></div>';
    }
    if (x) h += '<div class="card"><div class="field" style="margin:0"><span>다른 요일과 바꾸기</span><div class="dows">' + core.WEEK.map((k) => '<button class="' + (k === d ? 'on' : '') + '" data-act="planswap" data-v="' + k + '"' + (k === d ? ' disabled' : '') + '>' + DN[k] + '</button>').join('') + '</div></div></div>';
    return '<div class="panel">' + h + '</div>';
  }
  function moveHtml() {
    const v = view(), id = (S.sheetData || {}).id, s = find(id);
    if (!s) return '';
    const best = core.planBest(v, id), list = core.planMoves(v, id);
    let h = '<div class="panel"><div class="top"><h1>' + esc(s.t) + ' 옮기기</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
    if (!list.length) h += '<div class="card"><p class="small" style="margin:0">이번 주에는 남은 날이 없어요. 건너뛰면 다음 주 계획에서 이어 가요.</p></div>';
    else h += '<div class="list">' + list.map((m) => '<button class="li" data-act="planmv" data-id="' + id + '" data-to="' + m.dow + '"' + (m.bad > 2 ? ' disabled' : '') + '><span class="pw-d"><b>' + DN[m.dow] + '</b><span class="num">' + (+m.date.slice(8, 10)) + '</span></span><span class="grow">' + (m.date === v.today ? '오늘' : dayName(m.dow)) + (best && best.date === m.date ? ' <span class="pill good">추천</span>' : '') + '<span class="sub">' + esc(m.why) + '</span></span><span class="lv">' + (m.bad > 2 ? '' : ICON.right) + '</span></button>').join('') + '</div>';
    h += '<div class="card" style="background:none;box-shadow:none;padding:0 4px"><button class="btn gray" data-act="planskip" data-id="' + id + '">이번 주는 건너뛰기</button></div></div>';
    return h;
  }

  // ---------- 고치기 ----------
  // 고른 범위(매주, 이번 주만)에 하루를 쓴다. v 가 null 이면 쉬는 날
  function setDay(d, v) {
    if (scope() === 'wk') { wkEdit(thisMon(), (w) => { w.own = { ...(w.own || {}), [d]: v }; }); return; }
    const days = clone(S.plan.days);
    if (v) days[d] = v; else delete days[d];
    S.plan = { ...S.plan, src: 'my', days };
    const w = S.planWk[thisMon()]; if (w && w.own) { delete w.own[d]; } // 매주 계획을 고친 날은 이번 주에도 그대로 쓴다
    stamp(); save();
  }
  const curDay = () => clone(editDays()[S.planEd] || null);
  const redraw = () => { ui.renderSheet(); ui.render(); };
  function addPicked(names) {
    const x = curDay() || { k: 'lift', x: [] };
    for (const n of names) if (!x.x.some((e) => core.exKey(e.n) === core.exKey(n))) { const p = core.partOf(n, ui.partDict()), one = (WM.exdb.find(n) || {}).m; if (one !== 'c') x.x.push({ n, p, s: 3 }); }
    setDay(S.planEd, x);
  }
  async function act(a, el, ds) {
    if (!a.startsWith('plan')) return false;
    const mon = thisMon(), id = +ds.id;
    if (a.startsWith('planlv')) { await lvAct(a); return true; }
    if (a === 'planday') { S.planMon = ''; S.planOpen = ds.date; ui.render(); const t = root.document.getElementById('planWeek'); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
    if (a === 'planrow') { const cur = S.planOpen === ds.v || (S.planOpen === ds.v.slice(0, 10) && el.getAttribute('aria-expanded') === 'true'); S.planOpen = cur ? '' : ds.v; ui.render(); return true; }
    if (a === 'planwk') { S.planMon = core.addDays(S.planMon || mon, +ds.v); if (S.planMon === mon) S.planMon = ''; S.planOpen = S.planMon ? '' : core.todayKST(); ui.render(); return true; }
    if (a === 'planmvopen') { ui.openSheet('planmove', { id }); return true; }
    if (a === 'planmv') {
      const s = find(id), to = +ds.to;
      wkEdit(mon, (w) => { w.mv = { ...(w.mv || {}), [id]: to }; if (to === id) delete w.mv[id]; w.skip = (w.skip || []).filter((x) => +x !== id); });
      if (S.sheet) ui.closeSheet();
      S.planOpen = core.addDays(mon, (to + 6) % 7) + ':' + id; ui.render(); ui.toast((s ? s.t : '운동') + core.josa(s ? s.t : '동', '을', '를') + ' ' + dayName(to) + '로 옮겼어요'); return true;
    }
    if (a === 'planback') { wkEdit(mon, (w) => { if (w.mv) delete w.mv[id]; }); ui.render(); ui.toast('원래 요일로 되돌렸어요'); return true; }
    if (a === 'planskip') { wkEdit(mon, (w) => { w.skip = [...new Set((w.skip || []).map(Number).concat(id))]; }); if (S.sheet) ui.closeSheet(); ui.render(); ui.toast('이번 주는 건너뛸게요. 다음 주 계획은 그대로예요'); return true; }
    if (a === 'planunskip') { wkEdit(mon, (w) => { w.skip = (w.skip || []).filter((x) => +x !== id); }); ui.render(); return true; }
    if (a === 'planstart') { const s = find(id); if (s && WM.mods.rec) WM.mods.rec.startPlan(s.on.filter((e) => e.d < e.s).map((e) => ({ name: e.n, n: e.s - e.d, tg: target(e, core.todayKST()) })), s.t); return true; }
    if (a === 'planedit') { S.planEd = +ds.v; ui.PARENT.planday = S.sheet === 'plan' ? 'plan' : ''; if (!S.sheet) S.planScope = 'all'; ui.openSheet('planday'); return true; }
    if (a === 'planscope') { S.planScope = ds.v; ui.renderSheet(); return true; }
    if (a === 'plankind') {
      const x = curDay(), k = ds.v;
      if ((x ? x.k : 'rest') === k) return true;
      if (k === 'rest') setDay(S.planEd, null);
      else if (k === 'cardio') setDay(S.planEd, { k, fut: true, t: '풋살', opt: !!(x && x.opt), x: [] });
      else { setDay(S.planEd, null); S.pickPlan = true; openPick(); return true; }
      redraw(); return true;
    }
    if (a === 'planopt') { const x = curDay(); if (x) { x.opt = !x.opt; setDay(S.planEd, x); } redraw(); return true; }
    if (a === 'planfut') { const x = curDay(); if (x) { x.fut = !!ds.v; x.t = x.fut ? '풋살' : '유산소'; setDay(S.planEd, x); } redraw(); return true; }
    if (a === 'plansets') { const x = curDay(), e = x && x.x[+ds.i]; if (e) { e.s = Math.min(12, e.s + +ds.d); if (e.s < 1) x.x.splice(+ds.i, 1); setDay(S.planEd, x.x.length ? x : null); } redraw(); return true; }
    if (a === 'planswap') { const to = +ds.v, all = editDays(), p = clone(all[S.planEd] || null), q = clone(all[to] || null); setDay(S.planEd, q); setDay(to, p); const from = S.planEd; S.planEd = to; redraw(); ui.toast(dayName(from) + '과 ' + dayName(to) + '을 바꿨어요'); return true; }
    if (a === 'planpick') { openPick(); return true; }
    if (a === 'planwkreset') { wkEdit(mon, (w) => { delete w.own; delete w.mv; delete w.skip; }); redraw(); ui.toast('이번 주도 매주 계획으로 돌렸어요'); return true; }
    if (a === 'planauto') { S.plan = propose(); const w = S.planWk[mon]; if (w) delete w.own; stamp(); save(); redraw(); ui.toast(S.plan.src === 'auto' ? '지난 8주 기록으로 다시 짰어요' : '기록이 아직 적어서 기본 계획으로 짰어요'); return true; }
    if (a === 'plangoals') { fromGoals(S.planRows, true); redraw(); ui.toast('노션 목표 표 계획으로 돌렸어요'); return true; }
    return false;
  }
  function openPick() { S.pick = { tab: '전체', q: '', sel: [], newPart: '가슴', newM: 'w', plan: true }; ui.openSheet('pick'); }

  // ---------- 다른 화면이 쓰는 것 ----------
  // 알림: 앞으로 7일, 날짜마다 할 근력 세션
  function notifDays() {
    const today = core.todayKST(), out = {};
    for (let i = 0; i < 7; i++) {
      const date = core.addDays(today, i), v = view(core.mondayOf(date));
      if (v.rest) continue;
      const s = v.ses.find((x) => x.date === date && x.k === 'lift' && !x.opt && (x.st === 'plan' || x.st === 'today'));
      if (s) out[date] = { title: '오늘은 ' + s.t + ' ' + s.p + '세트예요', body: s.on.slice(0, 3).map((e) => e.n.replace(/\s*\([^)]*\)/, '') + ' ' + planText(e, today)).join(', ') };
    }
    return out;
  }
  function myValue() { const v = view(); return v.need ? '주 ' + v.need + '번, ' + v.p + '세트' : '없음'; }
  WM.mods.plan = { act, load, ensure, view, fromGoals, detach, addPicked, stripHtml, fixHtml, heroInfo, weekHtml, levelHtml, levelLine, notifDays, myValue, target, sheets: { plan: pageHtml, planday: dayHtml, planmove: moveHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
