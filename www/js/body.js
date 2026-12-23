/* 운동멱살 body.js: 체중, 체성분 기록(0.5.0, 2026-12-22). 식단멱살 체중 기록과 같은 자리다.
 * 홈 맨 아래 체중 줄을 누르면 기록 시트(날짜, 체중, 체지방률, 골격근량), 리포트 접는 묶음 「체중, 체성분」에 꺾은선.
 * 폰에 저장한다(설정 weights: [{ date, kg, fat, muscle, bmr, visceral, score, by }]). 백업 파일에 들어간다.
 * 0.12.0: 인바디 사진으로 채우기(연결 키가 있는 폰), 식단멱살과 같이 보기(bodylink.js. READY 가 false 면 보이지 않는다) */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON;
  const RANGE = { kg: [20, 300], fat: [2, 70], muscle: [5, 120] };

  const num = (v) => { const n = ui.toNum(v); return n === null ? null : core.round1(n); };
  const last = () => (S.weights.length ? S.weights[S.weights.length - 1] : null);
  // ---------- 식단멱살과 같이 보기 ----------
  const BL = WM.bodylink, OPEN_DAY = '9999-12-31'; // 처리방침 시행일이 정해지면 바꾼다. 그 전에는 운영자 폰(연결 키)에서만 보인다
  const linkOn = () => BL.READY && (S.ai || core.todayKST() >= OPEN_DAY);
  const linked = () => !!(linkOn() && S.bodyLink && S.bodyLink.token);
  const io = { get: () => S.weights, set: async (list) => { S.weights = list; await store.setSetting('weights', list); ui.touch(); } };
  const redraw = () => { if (S.sheet === 'body') ui.renderSheet(); else if (!S.sheet) ui.render(); };
  let syncAt = 0, pollTm = null;
  async function syncBody(say) {
    if (!linked()) return;
    syncAt = Date.now();
    try {
      const n = await BL.sync(io);
      S.bodyLink = await BL.get(); S.bodyErr = '';
      if (say || n) ui.toast(n ? '식단멱살과 맞췄어요. ' + n + '일이 바뀌었어요' : '식단멱살과 같아요');
    } catch (e) { S.bodyLink = await BL.get(); S.bodyErr = e.code === 'auth' ? '' : e.message; if (say) ui.toast(e.message, 4800); }
    if (say || !S.bodyErr) redraw();
  }
  function poll(n) {
    clearInterval(pollTm); S.bodyWait = true;
    let busy = false;
    const tick = async () => {
      if (busy) return; busy = true;
      try {
        const l = await BL.check(n, S.weights);
        if (l) { clearInterval(pollTm); S.bodyWait = false; S.bodyLink = l; WM.native.closeUrl(); redraw(); await syncBody(true); }
      } catch (e) { clearInterval(pollTm); S.bodyWait = false; if (e.code !== 'stop') ui.toast(e.message, 4800); redraw(); }
      busy = false;
    };
    pollTm = setInterval(tick, 1500); tick();
  }
  function linkCard() {
    if (!linkOn()) return '';
    const l = S.bodyLink;
    let h = '<div class="card"><h2>식단멱살과 같이 보기</h2>';
    if (l && l.token) {
      const at = l.at ? new Date(l.at + 324e5).toISOString() : '';
      h += '<p class="small" style="margin:0 0 4px"><b>' + esc(l.who || '연결됨') + '</b> 계정에 연결했어요</p><p class="xs muted" style="margin:0 0 12px">' + (at ? '마지막으로 맞춘 때 ' + esc(ui.mdLabel(at.slice(0, 10))) + ' ' + at.slice(11, 16) : '아직 맞추지 않았어요') + '</p>';
      if (S.bodyErr) h += '<p class="small warn" style="margin:0 0 12px">' + esc(S.bodyErr) + '. 다음에 자동으로 다시 맞춰요.</p>';
      if (l.diet === 0) h += '<p class="small" style="margin:0 0 12px">식단멱살에서 온 기록이 아직 없어요. 식단멱살 마이의 백업 화면에서 「체중, 체성분 기록도 서버에 백업」을 켜 주세요.</p>';
      h += '<div class="btnrow"><button class="btn sub sm" data-act="bodysync">지금 맞추기</button><button class="btn gray sm" data-act="bodyoff">연결 끊기</button></div>';
    } else if (S.bodyWait) h += '<p class="small" style="margin:0 0 12px"><span class="spin">' + ICON.refresh + '</span> 열린 창에서 로그인하고 동의해 주세요. 끝나면 자동으로 이어져요.</p><button class="btn gray sm" data-act="bodystop">그만두기</button>';
    else h += '<p class="small muted" style="margin:0 0 12px">' + (l && l.lost ? '연결이 끊겼어요. 다시 연결하면 이어서 맞춰요.' : '식단멱살과 같은 구글 계정으로 로그인하면, 한쪽에만 올려도 두 앱에서 체중과 인바디를 볼 수 있어요. 식단 기록은 가져오지 않아요.') + '</p><button class="btn sub sm" data-act="bodylink">구글로 연결하기</button>';
    return h + '</div>';
  }
  // ---------- 인바디 사진 ----------
  const PH = [['shrink', '사진 줄이기'], ['read', '숫자 읽기'], ['check', '숫자 맞춰 보기']];
  function photoCard() {
    if (!S.ai) return '';
    const G = S.bodyPhoto || {};
    if (G.step) {
      const at = PH.findIndex((x) => x[0] === G.step);
      return '<div class="card"><h2>인바디를 읽고 있어요</h2><ol class="aip-l" style="margin-top:8px">' + PH.map(([, t], i) => '<li class="' + (i < at ? 'ok' : i === at ? 'run' : 'wait') + '"><span class="aip-i">' + (i < at ? ICON.check : i === at ? '<span class="spin">' + ICON.refresh + '</span>' : '<b>' + (i + 1) + '</b>') + '</span><span class="grow"><b>' + t + '</b></span></li>').join('') + '</ol></div>';
    }
    return '<div class="card"><label class="btn sub" role="button">인바디 사진으로 채우기<input type="file" accept="image/*" data-bdp="photo" hidden></label>' + (G.msg ? '<p class="small' + (G.bad ? ' warn' : '') + '" style="margin:12px 0 0">' + esc(G.msg) + '</p>' : '<p class="xs muted" style="margin:12px 0 0">결과지나 인바디 앱 화면을 올리면 숫자를 읽어 채워요. 보고 저장해 주세요.</p>') + '</div>';
  }
  const EXTRA = [['bmr', '기초대사량', 'kcal'], ['visceral', '내장지방', ''], ['score', '인바디 점수', '점']];
  const extraTxt = (w) => EXTRA.filter(([k]) => w && w[k] > 0).map(([k, t, u]) => t + ' ' + Number(w[k]).toLocaleString('ko-KR') + u).join(', ');
  async function readPhoto(file) {
    if (!file || (S.bodyPhoto && S.bodyPhoto.step)) return;
    const G = S.bodyPhoto = { step: 'shrink' }, step = (s) => { G.step = s; if (S.sheet === 'body') ui.renderSheet(); };
    step('shrink');
    try {
      const pics = await ui.readPhotos([file], () => {});
      step('read');
      const r = await ui.api.bodyPhoto(pics.parts);
      step('check');
      const f = fromPhoto(r, core.todayKST());
      if (!f) { S.bodyPhoto = { bad: true, msg: '인바디 결과를 찾지 못했어요. 숫자가 다 보이게 다시 찍어 주세요' }; return; }
      S.bodyDraft = { ...(S.bodyDraft || {}), ...f.draft };
      S.bodyPhoto = { bad: !!f.bad, msg: f.msg };
    } catch (e) { S.bodyPhoto = { bad: true, msg: e.message || '사진을 읽지 못했어요' }; }
    finally { if (S.sheet === 'body') ui.renderSheet(); if (WM.native.dropShots) WM.native.dropShots(); }
  }
  // 읽은 값을 입력란에 맞춘다. 범위를 벗어난 값은 버리고, 체지방량과 체지방률이 서로 안 맞으면 알려 준다
  function fromPhoto(r, today) {
    const ok = (v, a) => (typeof v === 'number' && v >= a[0] && v <= a[1] ? core.round1(v) : null);
    const kg = r && r.is_body ? ok(r.weight, RANGE.kg) : null;
    if (kg === null) return null;
    let fat = ok(r.fat_pct, RANGE.fat);
    const muscle = ok(r.smm, RANGE.muscle), fk = ok(r.fat_kg, [1, 200]), byKg = fk === null ? null : core.round1((fk / kg) * 100);
    const off = fat !== null && byKg !== null && Math.abs(byKg - fat) > 1;
    if (fat === null && byKg !== null) fat = ok(byKg, RANGE.fat);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.date <= today ? r.date : null;
    const s = (v) => (v === null ? '' : String(v));
    const draft = { kg: s(kg), fat: s(fat), muscle: s(muscle), bmr: ok(r.bmr, [500, 5000]), visceral: ok(r.visceral, [1, 59]), score: ok(r.score, [1, 150]), photo: true, ...(day ? { date: day } : {}) };
    const miss = [fat === null && '체지방률', muscle === null && '골격근량', !day && '날짜'].filter(Boolean);
    return { draft, bad: off || (muscle !== null && muscle >= kg), msg: off ? '체지방량과 체지방률이 서로 안 맞아요. 숫자를 확인해 주세요' : miss.length ? '읽었어요. 못 읽은 것: ' + miss.join(', ') : '읽었어요. 숫자가 맞는지 보고 저장해 주세요' };
  }

  async function persist() { S.weights.sort((a, b) => (a.date < b.date ? -1 : 1)); await store.setSetting('weights', S.weights); ui.touch(); }

  function sheetHtml() {
    const D = S.bodyDraft || {}, today = core.todayKST();
    let h = '<div class="panel"><div class="top"><h1>' + (S.ai || linkOn() ? '체중, 인바디' : '체중 기록') + '</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
    h += photoCard();
    h += '<div class="card"><label class="field" style="margin-top:0"><span>날짜</span><input class="inp" type="date" data-bd="date" value="' + esc(D.date) + '" max="' + today + '"></label>';
    h += '<label class="field"><span>체중 (kg)</span><input class="inp num" inputmode="decimal" data-bd="kg" value="' + esc(D.kg) + '" placeholder="' + (last() ? core.fmtKg(last().kg) : '예: 72.4') + '"></label>';
    h += '<div class="btnrow"><label class="field grow"><span>체지방률 (%)</span><input class="inp num" inputmode="decimal" data-bd="fat" value="' + esc(D.fat) + '" placeholder="선택"></label>';
    h += '<label class="field grow"><span>골격근량 (kg)</span><input class="inp num" inputmode="decimal" data-bd="muscle" value="' + esc(D.muscle) + '" placeholder="선택"></label></div>';
    if (extraTxt(D)) h += '<p class="small" style="margin:12px 0">' + esc(extraTxt(D)) + '</p>';
    h += '<button class="btn" data-act="bodysave">저장</button><p class="xs muted" style="margin:12px 0 0">인바디를 쟀으면 체지방률과 골격근량도 넣어 보세요. 같은 날짜를 다시 저장하면 바꿔요. ' + (linked() ? '저장하면 식단멱살에서도 보여요.' : '기록은 이 폰에만 있어요.') + '</p></div>' + linkCard();
    const list = S.weights.map((w, i) => ({ ...w, i })).slice(-8).reverse();
    if (list.length) {
      h += '<div class="card"><h2>최근 기록</h2>' + list.map((w) => '<div class="li"><span class="grow"><b class="num">' + core.fmtKg(w.kg) + 'kg</b> <span class="xs muted">' + esc(ui.mdLabel(w.date)) + ' (' + esc(ui.dowOf(w.date)) + ')' + (w.fat ? ', 체지방 ' + core.fmtKg(w.fat) + '%' : '') + (w.muscle ? ', 골격근 ' + core.fmtKg(w.muscle) + 'kg' : '') + (w.score ? ', ' + w.score + '점' : '') + (w.by === 'diet' ? ', 식단멱살' : '') + '</span></span><button class="link" data-act="bodydel" data-i="' + w.i + '">빼기</button></div>').join('') + '</div>';
    }
    return h + '</div>';
  }
  async function saveDraft() {
    const D = S.bodyDraft || {}, kg = num(D.kg), fat = num(D.fat), muscle = num(D.muscle);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(D.date || '') || D.date > core.todayKST()) { ui.toast('날짜를 골라 주세요'); return; }
    if (!(kg >= RANGE.kg[0] && kg <= RANGE.kg[1])) { ui.toast('체중을 kg 로 넣어 주세요 (예: 72.4)'); return; }
    if (fat !== null && !(fat >= RANGE.fat[0] && fat <= RANGE.fat[1])) { ui.toast('체지방률은 2~70% 사이로 넣어 주세요'); return; }
    if (muscle !== null && !(muscle >= RANGE.muscle[0] && muscle <= RANGE.muscle[1])) { ui.toast('골격근량을 kg 로 넣어 주세요'); return; }
    const prev = S.weights.filter((w) => w.date < D.date).slice(-1)[0];
    const i = S.weights.findIndex((w) => w.date === D.date), rec = { date: D.date, kg, fat, muscle };
    for (const [k] of EXTRA) { const v = D[k] || (i >= 0 && S.weights[i][k]); if (v) rec[k] = v; } // 화면에 입력란이 없는 값은 지킨다
    if (D.photo) rec.photo = true;
    if (i >= 0) S.weights[i] = rec; else S.weights.push(rec);
    await persist(); await BL.mark(D.date); S.bodyPhoto = null; syncBody();
    ui.closeSheet(); ui.render();
    const dk = prev ? core.round1(kg - prev.kg) : null;
    ui.toast('체중을 기록했어요' + (dk ? ' (지난번보다 ' + (dk > 0 ? '+' : '') + dk + 'kg)' : ''));
  }

  // 리포트 접는 묶음: 최근 180일 체중 꺾은선, 골격근량이 2번 넘게 있으면 따로 한 줄
  function chart(list, key, cls) {
    const pts = list.filter((w) => w[key] > 0);
    if (pts.length < 2) return '';
    const CW = 340, H = 150, L = 36, R = 10, T = 12, B = 22;
    const d0 = pts[0].date, span = Math.max(1, core.daysBetween(d0, pts[pts.length - 1].date));
    const vs = pts.map((w) => w[key]), lo = Math.floor(Math.min(...vs) - 1), hi = Math.ceil(Math.max(...vs) + 1);
    const x = (d) => L + ((CW - L - R) * core.daysBetween(d0, d)) / span, y = (v) => T + (H - T - B) * (1 - (v - lo) / Math.max(1, hi - lo));
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="' + (key === 'kg' ? '체중' : '골격근량') + ' 추이">';
    [lo, hi].forEach((v) => { s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="grid"/><text x="' + (L - 4) + '" y="' + (y(v) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + v + '</text>'; });
    s += '<path d="' + pts.map((w, i) => (i ? 'L' : 'M') + x(w.date).toFixed(1) + ' ' + y(w[key]).toFixed(1)).join(' ') + '" class="' + cls + '" data-m="draw" data-m-key="rp:body:' + key + ':' + pts.length + '"/>';
    pts.forEach((w, i) => { s += '<circle cx="' + x(w.date).toFixed(1) + '" cy="' + y(w[key]).toFixed(1) + '" r="3" class="' + (i === pts.length - 1 ? 'pt now' : 'pt') + '"/>'; });
    s += '<text x="' + L + '" y="' + (H - 4) + '" class="lab">' + ui.mmdd(d0) + '</text><text x="' + (CW - R) + '" y="' + (H - 4) + '" class="lab" text-anchor="end">' + ui.mmdd(pts[pts.length - 1].date) + '</text></svg>';
    return s;
  }
  function change30(key) {
    const L = last(); if (!L || !(L[key] > 0)) return null;
    const base = S.weights.filter((w) => w[key] > 0 && w.date <= core.addDays(L.date, -28)).slice(-1)[0];
    return base ? core.round1(L[key] - base[key]) : null;
  }
  function reportFold() {
    const L = last();
    if (!L) return ui.fold('body', '체중, 체성분', '기록 없음', '<div class="card"><p class="small muted" style="margin:0 0 12px">체중을 기록하면 여기에 추이가 보여요. 근육이 붙는지 같이 보면 좋아요.</p><button class="btn sub sm" data-act="bodyopen">체중 기록하기</button></div>');
    const list = S.weights.filter((w) => w.date >= core.addDays(core.todayKST(), -180));
    const dk = change30('kg'), dm = change30('muscle');
    const sign = (v) => (v > 0 ? '+' : '') + v;
    let b = '<div class="card" data-m-scope><div class="rp-facts" style="margin-top:0"><div><b class="num">' + core.fmtKg(L.kg) + '<small>kg</small></b><span>최근 체중</span></div><div><b class="num">' + (dk === null ? '-' : sign(dk)) + '</b><span>4주 변화(kg)</span></div><div><b class="num">' + (L.muscle ? core.fmtKg(L.muscle) : '-') + (dm ? '<small> ' + sign(dm) + '</small>' : '') + '</b><span>골격근(kg)</span></div></div>';
    if (extraTxt(L)) b += '<p class="small muted" style="margin:12px 0 0">' + esc(extraTxt(L)) + '</p>';
    b += chart(list, 'kg', 'ln') || '<p class="small muted" style="margin:12px 0 0">두 번 넘게 기록하면 꺾은선이 보여요.</p>';
    const mc = chart(list, 'muscle', 'ln mus');
    if (mc) b += '<div class="xs muted" style="margin-top:12px">골격근량</div>' + mc;
    b += '<button class="btn gray sm" style="margin-top:12px" data-act="bodyopen">체중 기록하기</button></div>';
    return ui.fold('body', '체중, 체성분', core.fmtKg(L.kg) + 'kg', b);
  }

  async function act(a, el, ds) {
    if (a === 'bodyopen') {
      const L = last(), today = core.todayKST(), t = L && L.date === today ? L : null;
      S.bodyDraft = { date: today, kg: t ? String(t.kg) : '', fat: t && t.fat ? String(t.fat) : '', muscle: t && t.muscle ? String(t.muscle) : '' };
      if (!(S.bodyPhoto && S.bodyPhoto.step)) S.bodyPhoto = null;
      ui.openSheet('body'); if (Date.now() - syncAt > 60e3) syncBody(); return true;
    }
    if (a === 'bodylink') { const b = BL.begin(WM.native.isNative()); WM.native.openUrl(b.url); await b.saved; poll(b.n); ui.renderSheet(); return true; }
    if (a === 'bodystop') { await BL.cancel(); clearInterval(pollTm); S.bodyWait = false; ui.renderSheet(); return true; }
    if (a === 'bodysync') { await syncBody(true); return true; }
    if (a === 'bodyoff') { const ok = await BL.off(); S.bodyLink = null; S.bodyErr = ''; ui.renderSheet(); ui.toast(ok ? '연결을 끊었어요. 지금까지 기록은 두 앱에 그대로 있어요' : '이 폰에서 연결을 지웠어요. 기록은 그대로 있어요', 4800); return true; }
    if (a === 'bodysave') { await saveDraft(); return true; }
    if (a === 'bodydel') {
      const i = +ds.i, w = S.weights[i];
      if (!w) return true;
      S.weights.splice(i, 1); await persist(); await BL.mark(w.date, true); syncBody(); ui.renderSheet(); ui.render();
      ui.toast(ui.mdLabel(w.date) + ' 체중을 뺐어요', 6000, { label: '되돌리기', fn: async () => { S.weights.push(w); await persist(); await BL.mark(w.date); syncBody(); ui.renderSheet(); ui.render(); ui.toast('되돌렸어요'); } });
      return true;
    }
    return false;
  }
  function input(el) {
    const k = el.dataset && el.dataset.bd;
    if (!k) return false;
    S.bodyDraft = { ...(S.bodyDraft || {}), [k]: el.value };
    return true;
  }
  async function change(el) {
    if (!el.dataset || el.dataset.bdp !== 'photo') return false;
    const f = (el.files || [])[0]; el.value = '';
    await readPhoto(f); return true;
  }
  // 앱을 열 때, 돌아왔을 때: 로그인하던 중이면 이어서 묻고, 연결했으면 10분에 한 번 맞춘다
  async function back() {
    if (!linkOn()) return;
    const n = await BL.pending();
    if (n) poll(n); else if (Date.now() - syncAt > 600e3) syncBody();
  }
  async function init() { S.bodyLink = await BL.get(); setTimeout(back, 1500); }
  WM.mods.body = { act, input, change, init, back, fromPhoto, reportFold, sheets: { body: sheetHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
