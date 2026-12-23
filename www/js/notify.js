/* 운동멱살 notify.js: 폰 알림(0.5.0, 2026-12-22). 식단멱살 알림과 같은 방식으로, 기록이나 설정이 바뀔 때마다 앞으로 7일 알림을 통째로 다시 예약한다.
 * 계획한 날 알림(그날 할 것을 알린다. 직접 고른 요일로도 된다, 그날 이미 운동했으면 안 울림), 쉰 날 알림(마지막 운동 뒤 4일째), 월요일 아침 지난주 성적표.
 * 계획은 core.buildNotifs(순수 함수, 시험 있음)가 짜고, 이 파일은 안드로이드 로컬 알림에 넣기만 한다.
 * 알림은 폰 안에서 만들고 서버를 거치지 않는다. 웹판에는 플러그인이 없어 예약하지 않고 다음 알림 시각만 보여 준다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON;
  const DOW7 = [[1, '월'], [2, '화'], [3, '수'], [4, '목'], [5, '금'], [6, '토'], [0, '일']];
  const IDS = [0, 1, 2, 3, 4, 5, 6].map((i) => core.NOTIF_ID.remind + i).concat([core.NOTIF_ID.idle, core.NOTIF_ID.weekly]);
  const TEST_ID = 8399;
  ui.PAGES.add('mynotify');

  function LN() { const C = root.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.LocalNotifications ? C.Plugins.LocalNotifications : null; }
  const isApp = () => !!LN();
  let chanReady = null;
  function channel(P) {
    if (!chanReady) chanReady = (async () => { try { await P.createChannel({ id: 'remind', name: '운동 알림', description: '운동하는 날, 쉰 날, 월요일 성적표를 알려 줘요', importance: 4, vibration: true }); } catch (e) { /* 채널 없음 */ } })();
    return chanReady;
  }
  async function permitted(ask) {
    const P = LN();
    if (!P) return false;
    try { let p = await P.checkPermissions(); if (p.display !== 'granted' && ask) p = await P.requestPermissions(); return p.display === 'granted'; } catch (e) { return false; }
  }

  // 월요일 알림 글: 그 월요일 바로 전 주 성적(폰에서 계산, 기록이 바뀔 때마다 다시 예약돼 마지막 기록까지 들어간다)
  function weeklyText(today, now) {
    let mon = null;
    for (let i = 0; i < 8 && !mon; i++) { const d = core.addDays(today, i); if (core.dowNum(d) === 1 && (d > today || now < '08:30')) mon = d; }
    if (!mon) return null;
    const wk = core.addDays(mon, -7), prev = ui.weekOf(core.addDays(mon, -14));
    const r = core.weekReport(S.workouts, wk, ui.scoreOpt(), prev && prev.days > 0 && !prev.rest ? prev.total : null);
    const lv = WM.mods.plan && WM.mods.plan.levelLine ? WM.mods.plan.levelLine() : '';
    if (!r.n) return { title: '지난주는 운동 기록이 없어요', body: '이번 주 첫 세트로 다시 시작해 봐요' };
    return { title: '지난주 ' + r.total + '점, 운동 ' + r.days + '일' + (r.delta ? ' (' + (r.delta > 0 ? '+' : '') + r.delta + '점)' : ''), body: r.line + '. ' + (lv ? '다음 단계: ' + lv : '이번 주 한 가지: ' + r.todo) };
  }
  function ctx() {
    const today = core.todayKST(), now = core.nowKST().time;
    const trained = S.workouts.filter((w) => w.date >= today && core.isActiveDay(w)).map((w) => w.date);
    let lastActive = null;
    for (let i = S.workouts.length - 1; i >= 0; i--) { const w = S.workouts[i]; if (w.date <= today && core.isActiveDay(w)) { lastActive = w.date; break; } }
    return { today, now, trained, lastActive, weekly: weeklyText(today, now), plan: WM.mods.plan ? WM.mods.plan.notifDays() : null };
  }
  const plan = () => core.buildNotifs(S.notify, ctx());
  const atOf = (n) => new Date(n.date + 'T' + n.time + ':00+09:00');
  function whenText(n) {
    const t = core.todayKST();
    const day = n.date === t ? '오늘' : n.date === core.addDays(t, 1) ? '내일' : ui.mdLabel(n.date) + ' (' + ui.dowOf(n.date) + ')';
    return day + ' ' + n.time;
  }
  function nextText(list) {
    if (!S.notify.on) return '알림이 꺼져 있어요';
    if (!list.length) return '앞으로 7일 동안 울릴 알림이 없어요';
    return '다음 알림: ' + whenText(list[0]) + ', ' + list[0].title + ' (7일 동안 ' + list.length + '개)';
  }
  let state = '';
  async function reschedule() {
    const list = plan();
    state = nextText(list);
    const P = LN();
    if (P) {
      try {
        await P.cancel({ notifications: IDS.map((id) => ({ id })) });
        if (S.notify.on && list.length && (await permitted(false))) {
          await channel(P);
          await P.schedule({ notifications: list.map((n) => ({ id: n.id, title: n.title, body: n.body, channelId: 'remind', schedule: { at: atOf(n), allowWhileIdle: true }, extra: { go: n.kind === 'weekly' ? 'report' : 'rec' } })) });
        }
      } catch (e) { state = '알림을 예약하지 못했어요: ' + e.message; }
    }
    const el = root.document.getElementById('nstate');
    if (el) el.textContent = state;
    return list;
  }

  // ---------- 마이 > 알림 ----------
  const sw = (act, on, label) => '<button class="switch' + (on ? ' on' : '') + '" data-act="' + act + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '"></button>';
  const row = (act, on, ic, t, label, sub) => '<div class="li">' + ui.lic(ic, t) + '<span class="grow">' + label + '<span class="sub">' + sub + '</span></span>' + sw(act, on, label) + '</div>';
  const byPlan = () => S.notify.byPlan !== false;
  function daysLabel() {
    if (byPlan()) return '계획한 날';
    const N = S.notify, ds = DOW7.filter(([v]) => (N.days || []).includes(v)).map(([, l]) => l);
    return ds.length === 7 ? '매일' : ds.length ? ds.join(', ') : '요일 없음';
  }
  function value() { return S.notify.on ? daysLabel() + ' ' + S.notify.time : '꺼짐'; }
  function pageHtml() {
    const N = S.notify;
    let h = ui.pageHead('알림');
    if (!isApp()) h += '<div class="card soft"><p class="small" style="margin:0">웹판에서는 폰 알림이 오지 않아요. 안드로이드 앱에서 켜면 아래 시각에 울려요.</p></div>';
    h += '<div class="list">' + row('ntoggle', N.on, 'bell', 'orange', '알림 받기', '아래 알림을 모두 켜고 꺼요') + '</div>';
    h += '<div class="sec-title"><span>운동하는 날 알림</span></div><div class="card"' + (N.on ? '' : ' style="opacity:.55"') + '>';
    h += '<div class="between"><span class="grow">계획한 날에 알림<span class="xs muted" style="display:block">그날 할 운동과 세트를 알려 줘요</span></span>' + sw('nbyplan', byPlan(), '계획한 날에 알림') + '</div>';
    if (!byPlan()) h += '<div class="field"><span>요일</span><div class="dows">' + DOW7.map(([v, l]) => '<button class="' + ((N.days || []).includes(v) ? 'on' : '') + '" data-act="nday" data-v="' + v + '" aria-pressed="' + ((N.days || []).includes(v) ? 'true' : 'false') + '">' + l + '</button>').join('') + '</div></div>';
    h += '<label class="field" style="margin-bottom:0"><span>시각</span><input class="inp" type="time" data-nt="time" value="' + esc(N.time) + '"></label>';
    h += '<p class="xs muted" style="margin:12px 0 0">그날 이미 운동을 기록했으면 울리지 않아요.' + (byPlan() ? ' 요일은 마이 > 주간 계획에서 바꿔요.' : '') + '</p></div>';
    h += '<div class="list"' + (N.on ? '' : ' style="opacity:.55"') + '>' + row('nweekly', N.weekly !== false, 'report', 'blue', '월요일 아침 성적표', '월요일 8시 30분에 지난주 점수와 이번 주 한 가지를 알려 줘요') +
      row('nidle', N.idle !== false, 'clock', 'pink', '쉰 날 알림', '마지막 운동 뒤 4일째에 알려 줘요. 5일째부터 캐릭터가 흐물해져요') + '</div>';
    h += '<div class="card"><div class="small" id="nstate">' + esc(state || nextText(plan())) + '</div>' + (isApp() ? '<button class="btn sub sm" style="margin-top:12px" data-act="ntest">' + ICON.bell + ' 시험 알림 보내기 (5초 뒤)</button>' : '') + '</div>';
    h += '<p class="xs muted pnote">알림은 폰 안에서 만들어요. 서버를 거치지 않아요. 휴식 타이머 알림은 따로 울려요.</p>';
    return '<div class="panel">' + h + '</div>';
  }
  async function save() { await store.setSetting('notify', S.notify); await reschedule(); ui.renderSheet(); ui.render(); }

  async function act(a, el, ds) {
    if (a === 'ntoggle') {
      if (!S.notify.on && isApp() && !(await permitted(true))) { ui.toast('폰 설정에서 운동멱살 알림을 허용해 주세요'); return true; }
      S.notify = { ...S.notify, on: !S.notify.on };
      await save();
      ui.toast(S.notify.on ? '알림을 켰어요. ' + nextText(plan()) : '알림을 껐어요');
      return true;
    }
    if (a === 'nbyplan') { S.notify = { ...S.notify, byPlan: !byPlan() }; await save(); return true; }
    if (a === 'nday') {
      const v = +ds.v, d = S.notify.days || [];
      S.notify = { ...S.notify, days: d.includes(v) ? d.filter((x) => x !== v) : d.concat([v]).sort() };
      await save(); return true;
    }
    if (a === 'nweekly') { S.notify = { ...S.notify, weekly: S.notify.weekly === false }; await save(); return true; }
    if (a === 'nidle') { S.notify = { ...S.notify, idle: S.notify.idle === false }; await save(); return true; }
    if (a === 'ntest') {
      const P = LN();
      if (!P) return true;
      if (!(await permitted(true))) { ui.toast('폰 설정에서 운동멱살 알림을 허용해 주세요'); return true; }
      await channel(P);
      try { await P.schedule({ notifications: [{ id: TEST_ID, title: '시험 알림이에요', body: '이렇게 알려 드려요. 운동하는 날 ' + S.notify.time + '에 울려요', channelId: 'remind', schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true } }] }); ui.toast('5초 뒤에 알림이 와요'); } catch (e) { ui.toast('알림을 보내지 못했어요: ' + e.message); }
      return true;
    }
    return false;
  }
  async function change(el) {
    if (el.dataset && el.dataset.nt === 'time') { if (/^\d{2}:\d{2}$/.test(el.value)) { S.notify = { ...S.notify, time: el.value }; await save(); } return true; }
    return false;
  }
  function init() {
    const P = LN();
    // 알림을 누르면: 월요일 성적표는 리포트, 나머지는 기록 화면으로
    if (P && P.addListener) P.addListener('localNotificationActionPerformed', (a) => {
      const go = a && a.notification && a.notification.extra && a.notification.extra.go;
      if (go === 'report' || go === 'rec') { if (S.sheet) ui.closeSheet(); ui.goTab(go); }
    });
  }
  WM.mods.notify = { act, change, init, reschedule, plan, value, isApp, sheets: { mynotify: pageHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
