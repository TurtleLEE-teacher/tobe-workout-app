/* 운동멱살 body.js: 체중, 체성분 기록(0.5.0, 2026-12-22). 식단멱살 체중 기록과 같은 자리다.
 * 홈 맨 아래 체중 줄을 누르면 기록 시트(날짜, 체중, 체지방률, 골격근량), 리포트 접는 묶음 「체중, 체성분」에 꺾은선.
 * 폰에만 저장한다(설정 weights: [{ date, kg, fat, muscle }]). 백업 파일에 들어간다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON;
  const RANGE = { kg: [20, 300], fat: [2, 70], muscle: [5, 120] };

  const num = (v) => { const n = ui.toNum(v); return n === null ? null : core.round1(n); };
  const last = () => (S.weights.length ? S.weights[S.weights.length - 1] : null);
  async function persist() { S.weights.sort((a, b) => (a.date < b.date ? -1 : 1)); await store.setSetting('weights', S.weights); ui.touch(); }

  function sheetHtml() {
    const D = S.bodyDraft || {}, today = core.todayKST();
    let h = '<div class="panel"><div class="top"><h1>체중 기록</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
    h += '<div class="card"><label class="field" style="margin-top:0"><span>날짜</span><input class="inp" type="date" data-bd="date" value="' + esc(D.date) + '" max="' + today + '"></label>';
    h += '<label class="field"><span>체중 (kg)</span><input class="inp num" inputmode="decimal" data-bd="kg" value="' + esc(D.kg) + '" placeholder="' + (last() ? core.fmtKg(last().kg) : '예: 72.4') + '"></label>';
    h += '<div class="btnrow"><label class="field grow"><span>체지방률 (%)</span><input class="inp num" inputmode="decimal" data-bd="fat" value="' + esc(D.fat) + '" placeholder="선택"></label>';
    h += '<label class="field grow"><span>골격근량 (kg)</span><input class="inp num" inputmode="decimal" data-bd="muscle" value="' + esc(D.muscle) + '" placeholder="선택"></label></div>';
    h += '<button class="btn" data-act="bodysave">저장</button><p class="xs muted" style="margin:12px 0 0">인바디를 쟀으면 체지방률과 골격근량도 넣어 보세요. 같은 날짜를 다시 저장하면 바꿔요. 기록은 이 폰에만 있어요.</p></div>';
    const list = S.weights.map((w, i) => ({ ...w, i })).slice(-8).reverse();
    if (list.length) {
      h += '<div class="card"><h2>최근 기록</h2>' + list.map((w) => '<div class="li"><span class="grow"><b class="num">' + core.fmtKg(w.kg) + 'kg</b> <span class="xs muted">' + esc(ui.mdLabel(w.date)) + ' (' + esc(ui.dowOf(w.date)) + ')' + (w.fat ? ', 체지방 ' + core.fmtKg(w.fat) + '%' : '') + (w.muscle ? ', 골격근 ' + core.fmtKg(w.muscle) + 'kg' : '') + '</span></span><button class="link" data-act="bodydel" data-i="' + w.i + '">빼기</button></div>').join('') + '</div>';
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
    const rec = { date: D.date, kg, fat, muscle };
    const i = S.weights.findIndex((w) => w.date === D.date);
    if (i >= 0) S.weights[i] = rec; else S.weights.push(rec);
    await persist();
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
      ui.openSheet('body'); return true;
    }
    if (a === 'bodysave') { await saveDraft(); return true; }
    if (a === 'bodydel') {
      const i = +ds.i, w = S.weights[i];
      if (!w) return true;
      S.weights.splice(i, 1); await persist(); ui.renderSheet(); ui.render();
      ui.toast(ui.mdLabel(w.date) + ' 체중을 뺐어요', 6000, { label: '되돌리기', fn: async () => { S.weights.push(w); await persist(); ui.renderSheet(); ui.render(); ui.toast('되돌렸어요'); } });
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
  WM.mods.body = { act, input, reportFold, sheets: { body: sheetHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
