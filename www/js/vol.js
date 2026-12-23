/* 운동멱살 vol.js(0.13.0, 2026-12-23): 총볼륨, 유산소, 복근.
 * 홈 「이번 주 볼륨」(총볼륨 막대, 부위 타일 6개, 유산소 타일), 리포트 위쪽 고르기(성적표, 볼륨, 유산소, 복근), 하위 화면 「부위별 목표 볼륨」, 「근거와 출처」.
 * 계산은 core.js 16장, 근거 글은 evid.js. 여기는 그리기와 누르기만 한다. 노션에는 아무것도 보내지 않는다 */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON, SIX = core.SIX;
  const CW = 340, N = core.fmtInt, G = core.CARDIO_GOAL;
  for (const p of ['volgoal', 'evid']) ui.PAGES.add(p);
  S.rpTab = S.rpTab || 'card'; S.volMon = ''; S.cdMon = '';

  const thisMon = () => core.mondayOf(core.todayKST());
  const volOpt = () => ({ userDict: ui.partDict(), weights: S.weights, sets: S.prof.sets, parts: S.prof.parts, vg: S.prof.vg, rest: S.rest, injuries: S.injuries });
  const cdOpt = () => ({ weights: S.weights, fix: S.cdFix, pace: memo('pace', () => core.futsalPace(S.workouts)) });
  let mk = '', mv = {};
  function memo(k, f) {
    const key = [S.dataVer, S.workouts.length, JSON.stringify(S.prof), S.rest.join(','), JSON.stringify([S.cdFix || {}, S.injuries || []]), Object.keys(S.parts).length, core.todayKST()].join('|');
    if (key !== mk) { mk = key; mv = {}; }
    if (!(k in mv)) mv[k] = f();
    return mv[k];
  }
  const weekV = (m) => memo('v' + m, () => core.weekVol(S.workouts, m, volOpt()));
  const goals = (m) => memo('g' + m, () => core.volGoals(S.workouts, m, volOpt()));
  const weekC = (m) => memo('c' + m, () => core.cardioWeek(S.workouts, m, cdOpt()));
  const last12 = () => { const out = [], m = thisMon(), first = S.workouts.length ? core.mondayOf(S.workouts[0].date) : m; for (let i = 11; i >= 0; i--) { const d = core.addDays(m, -7 * i); if (d >= first) out.push(d); } return out; };
  const pct = (v, g) => (g > 0 ? Math.min(100, Math.round((v / g) * 100)) : 0);
  const sign = (v) => (v > 0 ? '+' : '') + N(v);
  const range = (m) => ui.mmdd(m) + ' ~ ' + ui.mmdd(core.addDays(m, 6));
  const grow = (key, d) => ' data-m="grow" data-m-key="' + key + '" data-m-d="' + (d || 0) + '"';
  const more = (ch) => '<button class="link vlink" data-act="evopen" data-v="' + ch + '">왜 이렇게 보나요? 근거와 출처</button>';

  // ---------- 홈 ----------
  // 총볼륨 막대와 부위 타일. 큰 숫자는 볼륨(kg), 작은 줄은 세트(뒤 숫자는 이번 주 계획 세트)
  function homeHtml(w) {
    const m = w.monday, v = weekV(m), g = goals(m), inj = w.injured || [], plan = WM.mods.plan.view().parts;
    const prev = core.weekVol(S.workouts, core.addDays(m, -7), { ...volOpt(), to: core.addDays(core.todayKST(), -7) }).total;
    const p = pct(v.total, g.total), day = ui.dowOf(core.todayKST());
    let h = '<div class="sec-title"><span>이번 주 볼륨</span><button class="link" data-act="myopen" data-v="volgoal">목표 바꾸기</button></div>';
    h += '<button class="card vh" data-act="rpgo" data-v="vol" data-m-scope><div class="vh-n"><b class="num"><span data-m="count" data-m-key="home:vol" data-m-v="' + v.total + '">' + N(v.total) + '</span><small>kg</small></b><span class="small muted num">' + (g.total ? '목표 ' + N(g.total) + 'kg의 ' + p + '%' : '기록이 쌓이면 목표를 추천해요') + '</span></div>';
    h += '<div class="vbar"><i class="' + (g.total && v.total >= g.total ? 'good' : '') + '"' + grow('home:volb') + ' style="width:' + p + '%"></i></div>';
    h += '<div class="small muted num">' + (prev || v.total ? '지난주 ' + day + '요일까지보다 <b class="' + (v.total >= prev ? 'c-good' : 'c-bad') + '">' + sign(v.total - prev) + 'kg</b>' : '무게와 횟수를 곱해 모두 더한 값이에요') + '</div></button>';
    const tiles = SIX.map((x, i) => {
      const o = plan[x] || { p: 0, opt: 0, owe: 0 }, hurt = inj.includes(x), k = v.sets[x], kg = v.parts[x], q = g[x].kg, full = q && kg >= q;
      const cls = hurt ? ' inj' : full ? ' full' : o.owe && k < o.p ? ' low' : '';
      const sets = o.p ? k + ' / ' + o.p + '세트' : k + '세트';
      const sub = hurt ? '쉬는 중' : o.owe && k < o.p ? sets + ' 밀림' : sets;
      return '<button class="pt' + cls + '" data-act="homepart" data-v="' + x + '"><span class="pt-n">' + x + '</span><span class="pt-v num"><b data-m="count" data-m-key="home:pt:' + x + '" data-m-v="' + kg + '" data-m-d="' + i * 60 + '">' + N(kg) + '</b>kg</span><span class="pt-bar"><i' + grow('home:ptb:' + x, i * 60) + ' style="width:' + (q ? pct(kg, q) : kg ? 100 : 0) + '%"></i></span><span class="pt-g num">' + (q ? '목표 ' + N(q) : '목표 없음') + '</span><span class="pt-s num">' + sub + '</span></button>';
    }).join('');
    h += '<div class="ptiles" data-m-scope>' + tiles + cardioTile(m) + '</div>';
    h += '<p class="xs muted pnote">세트 뒤 숫자는 이번 주에 꼭 할 계획이에요. ' + (inj.length ? esc(inj.join(', ')) + core.josa(inj[inj.length - 1], '은', '는') + ' 부상 모드라 뺐어요. ' : '') + '타일을 누르면 그 부위 종목을 골라 바로 기록해요.</p>';
    if (v.nobw) h += '<p class="xs muted pnote">체중을 기록하면 풀 업과 딥스도 볼륨에 들어가요.</p>';
    return h;
  }
  function cardioTile(m) {
    const c = weekC(m), days = [...new Set(c.items.map((x) => x.date))];
    const names = days.slice(-3).map((d) => ui.dowOf(d) + ' ' + c.items.filter((x) => x.date === d).map((x) => x.name.replace(/\s*\([^)]*\)/g, '')).join(', ')).join(', ');
    return '<button class="pt ct' + (c.eq >= G.lo ? ' full' : '') + '" data-act="rpgo" data-v="cardio"><span class="between ct-t"><span class="pt-n">유산소</span><span class="pt-v num"><b data-m="count" data-m-key="home:cd" data-m-v="' + c.eq + '">' + c.eq + '</b> / ' + G.lo + '분</span></span><span class="pt-bar"><i' + grow('home:cdb') + ' style="width:' + pct(c.eq, G.lo) + '%"></i></span><span class="pt-s">' + (c.items.length ? esc(names) + (c.h ? '. 숨찬 운동은 2배로 셌어요' : '') : '이번 주 기록이 없어요') + '</span></button>';
  }
  // 홈 맨 아래 목록의 복근 줄
  function absRow() {
    const b = absBase();
    const sub = !b ? '체지방률을 넣으면 단계를 보여 줘요' : b.next ? '다음 단계 ' + b.next.pct + '%까지 ' + core.fmtKg(b.next.lose) + 'kg' : '마지막 단계까지 왔어요';
    return '<button class="li" data-act="rpgo" data-v="abs">' + ui.lic('target', 'green') + '<span class="grow">복근 로드맵<span class="sub num">' + sub + '</span></span><span class="lv">' + (b ? '<b class="num wv">' + core.fmtKg(b.fat) + '%</b>' : '') + ICON.right + '</span></button>';
  }

  // ---------- 리포트 위쪽 고르기 ----------
  const TABS = [['card', '성적표'], ['vol', '볼륨'], ['cardio', '유산소'], ['abs', '복근']];
  function tabsHtml() { return '<div class="seg2 rptabs" role="tablist">' + TABS.map(([k, l]) => '<button role="tab" aria-selected="' + (S.rpTab === k) + '" class="' + (S.rpTab === k ? 'on' : '') + '" data-act="rptab" data-v="' + k + '">' + l + '</button>').join('') + '</div>'; }
  function bodyHtml() { return S.rpTab === 'vol' ? volHtml() : S.rpTab === 'cardio' ? cardioHtml() : S.rpTab === 'abs' ? absHtml() : ''; }
  const nav = (m, key, title) => '<div class="between"><button class="iconbtn" data-act="' + key + '" data-v="' + core.addDays(m, -7) + '" aria-label="지난주"' + (S.workouts.length && core.mondayOf(S.workouts[0].date) < m ? '' : ' disabled') + '>' + ICON.left + '</button><span class="vnav"><b>' + title + '</b><span class="xs muted num">' + range(m) + '</span></span><button class="iconbtn" data-act="' + key + '" data-v="' + core.addDays(m, 7) + '" aria-label="다음 주"' + (m < thisMon() ? '' : ' disabled') + '>' + ICON.right + '</button></div>';
  const wkName = (m) => { const n = Math.round(core.daysBetween(m, thisMon()) / 7); return n === 0 ? '이번 주' : n === 1 ? '지난주' : n + '주 전'; };

  // ---------- 볼륨 ----------
  const VERDICT = {
    done: ['good', '다 채웠어요'], fewsets: ['mid', '볼륨은 찼는데 세트가 모자라요'], light: ['good', '세트는 다 채웠어요'],
    go: ['', ''], none: ['', '아직 안 했어요'], free: ['', ''],
  };
  function volHtml() {
    const m = S.volMon || thisMon(), v = weekV(m), g = goals(m), now = m === thisMon(), p = pct(v.total, g.total);
    const sets = SIX.reduce((a, x) => a + v.sets[x], 0), avg4 = SIX.reduce((a, x) => a + g[x].avg, 0);
    let h = '<div class="card" data-m-scope>' + nav(m, 'volwk', wkName(m) + ' 총볼륨');
    h += '<div class="vbig"><b class="num"><span data-m="count" data-m-key="vol:t:' + m + '" data-m-v="' + v.total + '">' + N(v.total) + '</span><small>kg</small></b><span class="small muted num">' + (g.total ? '목표 ' + N(g.total) + 'kg의 ' + p + '%' : '목표가 아직 없어요') + '</span></div>';
    h += '<div class="vbar lg"><i class="' + (g.total && v.total >= g.total ? 'good' : '') + '"' + grow('vol:b:' + m) + ' style="width:' + p + '%"></i></div>';
    h += '<div class="rp-facts"><div><b class="num">' + sets + '</b><span>본세트</span></div><div><b class="num">' + v.days + '<small>일</small></b><span>근력 운동한 날</span></div><div><b class="num">' + N(avg4) + '</b><span>4주 평균(kg)</span></div></div></div>';
    h += partsCard(v, g, now) + chart12(m) + smallCard() + topCard(m);
    h += '<div class="vfoot">' + more('vol') + '</div>';
    return h;
  }
  // 부위 6줄: 막대는 목표 볼륨까지, 그 아래 세트(직접 + 간접)
  function partsCard(v, g, now) {
    let h = '<div class="card" data-m-scope><div class="between"><h2 style="margin:0">부위별 볼륨과 목표</h2><button class="link" data-act="myopen" data-v="volgoal">목표 바꾸기</button></div>';
    SIX.forEach((x, i) => {
      const q = g[x], kg = v.parts[x], k = v.sets[x], ind = v.ind[x], [cls, txt] = q.hurt && now ? ['', '쉬는 중'] : VERDICT[core.volVerdict(kg, q.kg, k, q.need)];
      const left = q.kg && kg < q.kg && now && !txt ? N(q.kg - kg) + 'kg 남음' : txt;
      h += '<div class="vrow"><div class="between"><b>' + x + '</b><span class="num"><b>' + N(kg) + '</b><span class="muted"> / ' + (q.kg ? N(q.kg) + 'kg' : '목표 없음') + '</span></span></div>';
      h += '<div class="vbar"><i class="' + (q.kg && kg >= q.kg ? 'good' : '') + '"' + grow('vol:p:' + v.monday + ':' + x, i * 60) + ' style="width:' + (q.kg ? pct(kg, q.kg) : 0) + '%"></i></div>';
      h += '<div class="between xs num"><span class="muted">본세트 ' + k + ' / ' + q.need + (ind ? ', 간접 ' + core.round1(ind) : '') + '</span>' + (left ? '<span class="vt ' + cls + '">' + left + '</span>' : '') + '</div></div>';
    });
    return h + '<p class="xs muted" style="margin:12px 0 0">간접은 다른 부위를 할 때 같이 쓴 세트예요. 벤치 프레스 1세트는 팔과 어깨에 0.5세트씩 더해요.' + (v.bw ? ' 풀 업과 딥스는 몸무게를 든 것으로 셌어요.' : '') + '</p></div>';
  }
  const axis = (H, B, L, R, y, ticks, fmt) => ticks.map((t) => '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '" class="grid"/><text x="' + (L - 4) + '" y="' + (y(t) + 4).toFixed(1) + '" class="lab" text-anchor="end">' + fmt(t) + '</text>').join('');
  const step = (max) => { const u = max / 3, b = Math.pow(10, Math.floor(Math.log10(Math.max(1, u)))); return [1, 2, 2.5, 5, 10].map((x) => x * b).find((x) => x >= u) || b * 10; };
  function chart12(sel) {
    const ms = last12(); if (ms.length < 2) return '';
    const vs = ms.map(weekV), goal = goals(thisMon()).total, H = 190, L = 34, R = 8, T = 12, B = 24, max = Math.max(goal, ...vs.map((v) => v.total), 1), st = step(max), top = Math.ceil(max / st) * st;
    const y = (v) => T + (H - T - B) * (1 - v / top), gw = (CW - L - R) / ms.length, bw = Math.min(18, gw - 6);
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 12주 총볼륨. 이번 주 ' + N(vs[vs.length - 1].total) + 'kg">' + axis(H, B, L, R, y, Array.from({ length: Math.round(top / st) + 1 }, (_, i) => i * st), (t) => (t ? core.round1(t / 1000) + '톤' : '0'));
    vs.forEach((v, i) => {
      const bx = L + i * gw + (gw - bw) / 2; let acc = 0;
      SIX.forEach((p, k) => { const a = v.parts[p]; if (a <= 0) return; const y1 = y(acc + a), y0 = y(acc); acc += a; s += '<rect x="' + bx.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, y0 - y1).toFixed(1) + '" class="p' + k + (v.monday === sel ? '' : ' dim') + '" data-m="fade" data-m-key="vol:12:' + v.monday + ':' + k + '" data-m-d="' + i * 30 + '"/>'; });
      s += '<rect x="' + (L + i * gw).toFixed(1) + '" y="' + T + '" width="' + gw.toFixed(1) + '" height="' + (H - T) + '" class="hit" data-act="volwk" data-v="' + v.monday + '"/>';
      if ((vs.length - 1 - i) % 3 === 0) s += '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="middle">' + ui.mmdd(v.monday) + '</text>';
    });
    if (goal) s += '<line x1="' + L + '" x2="' + (CW - R) + '" y1="' + y(goal).toFixed(1) + '" y2="' + y(goal).toFixed(1) + '" class="goal"/>';
    s += '</svg>';
    const done = vs.slice(0, -1).filter((v) => v.total > 0), f = done.slice(-4), b = done.slice(-8, -4), av = (l) => l.reduce((a, x) => a + x.total, 0) / l.length;
    const d = f.length === 4 && b.length === 4 ? Math.round((av(f) / av(b) - 1) * 100) : null;
    return '<div class="card" data-m-scope><h2>12주 총볼륨' + (d === null ? '' : ' <span class="small ' + (d >= 0 ? 'c-good' : 'c-bad') + ' num">' + (d ? '그 전 4주보다 ' + (d > 0 ? '+' : '') + d + '%' : '그 전 4주와 같아요') + '</span>') + '</h2><div class="legend">' + SIX.map((p, k) => '<span><i class="p' + k + '"></i>' + p + '</span>').join('') + (goal ? '<span class="muted">점선 목표</span>' : '') + '</div>' + s + '<p class="xs muted" style="margin:8px 0 0">막대를 누르면 그 주로 바뀌어요. 1톤은 1,000kg이에요.</p></div>';
  }
  // 부위마다 12주 작은 막대. 점선은 지금 목표
  function smallCard() {
    const ms = last12(); if (ms.length < 3) return '';
    const vs = ms.map(weekV), g = goals(thisMon()), W = 150, H = 56, gw = W / ms.length;
    return '<div class="card" data-m-scope><h2>부위마다 12주 흐름</h2><div class="vgrid">' + SIX.map((p, k) => {
      const q = g[p].kg || 0, max = Math.max(q, ...vs.map((v) => v.parts[p]), 1), y = (v) => 4 + (H - 4) * (1 - v / max), a4 = g[p].avg;
      let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="chart mini" role="img" aria-label="' + p + ' 12주">';
      vs.forEach((v, i) => { const a = v.parts[p]; s += '<rect x="' + (i * gw + 2).toFixed(1) + '" y="' + y(a).toFixed(1) + '" width="' + (gw - 4).toFixed(1) + '" height="' + Math.max(a ? 1 : 0, H - y(a)).toFixed(1) + '" rx="1" class="' + (q && a >= q ? 'okb0' : 'b0') + (i === vs.length - 1 ? ' now' : '') + '"/>'; });
      if (q) s += '<line x1="0" x2="' + W + '" y1="' + y(q).toFixed(1) + '" y2="' + y(q).toFixed(1) + '" class="goal"/>';
      return '<div><div class="between"><b class="small">' + p + '</b><span class="xs muted num">평균 ' + N(a4) + '</span></div>' + s + '</svg></div>';
    }).join('') + '</div><p class="xs muted" style="margin:12px 0 0">평균은 지난 4주 kg이에요. 초록 막대는 지금 목표를 넘긴 주예요.</p></div>';
  }
  function topCard(m) {
    const ex = {};
    for (let i = 0; i < 4; i++) for (const e of Object.values(weekV(core.addDays(m, -7 * i)).ex)) { const o = ex[e.name] || (ex[e.name] = { name: e.name, vol: 0, sets: 0 }); o.vol += e.vol; o.sets += e.sets; }
    const l = Object.values(ex).filter((e) => e.vol > 0).sort((a, b) => b.vol - a.vol).slice(0, 5); if (!l.length) return '';
    return '<div class="card" data-m-scope><h2>볼륨이 많은 종목 (최근 4주)</h2>' + l.map((e, i) => '<div class="vrow t"><div class="between small"><span>' + esc(e.name) + '</span><b class="num">' + N(Math.round(e.vol)) + 'kg</b></div><div class="vbar sm"><i' + grow('vol:x:' + e.name, i * 60) + ' style="width:' + pct(e.vol, l[0].vol) + '%"></i></div></div>').join('') + '</div>';
  }

  // ---------- 부위별 목표 볼륨 ----------
  function goalPage() {
    const g = goals(thisMon()), v = weekV(thisMon()), avg = SIX.reduce((a, x) => a + g[x].avg, 0);
    let h = ui.pageHead('부위별 목표 볼륨') + '<div class="card"><div class="small muted">한 주 목표 합계</div><div class="vbig" style="margin-top:4px"><b class="num">' + N(g.total) + '<small>kg</small></b><span class="small muted num">지난 4주 평균 ' + N(avg) + 'kg</span></div><p class="xs muted" style="margin:8px 0 0">추천은 목표 세트를 다 했을 때의 볼륨까지 한 번에 20%씩만 올려요. 이미 그만큼 하고 있으면 요즘 평균보다 5% 높게 잡아요.</p></div>';
    for (const x of SIX) {
      const q = g[x], opts = [], add = (l, kg) => { if (kg > 0 && !opts.some((o) => o[1] === kg)) opts.push([l, kg]); };
      if (q.rec) add('추천', q.rec);
      if (q.avg > 0) { add('요즘만큼', core.niceKg(q.avg)); }
      if (q.full && q.full > q.rec) add(q.need + '세트 다', q.full);
      opts.sort((a, b) => a[1] - b[1]);
      h += '<div class="card vg"><div class="between"><h2 style="margin:0">' + x + '</h2><label class="vg-in"><input class="inp num" inputmode="numeric" data-vg="' + x + '" value="' + (q.kg ? N(q.kg) : '') + '" placeholder="정하기" aria-label="' + x + ' 목표 볼륨 kg"><span class="small muted">kg</span></label></div>';
      h += '<p class="small muted num" style="margin:8px 0 12px">' + (q.avgSets ? '요즘 한 주 ' + N(q.avg) + 'kg, ' + q.avgSets + '세트' + (q.act > q.avg * 1.2 ? '. 빠진 주를 빼면 ' + N(q.act) + 'kg' : '') : '지난 4주 기록이 없어요') + (q.kg && q.per ? '. 목표는 약 ' + Math.max(1, Math.round(q.kg / q.per)) + '세트 분량' : '') + '</p>';
      if (opts.length) h += '<div class="chipset">' + opts.map(([l, kg]) => { const on = l === '추천' ? !q.own : q.own && q.kg === kg; return '<button class="opt sm num' + (on ? ' on' : '') + '" data-act="volset" data-p="' + x + '" data-v="' + (l === '추천' ? '' : kg) + '">' + l + ' ' + N(kg) + '</button>'; }).join('') + '</div>';
      else h += '<p class="small" style="margin:0">' + (v.ind[x] || x === '팔' ? '가슴과 등을 할 때 팔도 같이 써요. ' : '') + '한 번 기록하면 추천이 나와요. 처음은 6세트로 시작해 보세요.</p>';
      if (q.own && q.act > 0 && q.kg > q.act * 1.25) h += '<p class="xs warn" style="margin:12px 0 0">하던 양의 ' + core.round1(q.kg / q.act) + '배예요. 한 주에 20%씩 나눠 올려도 돼요.</p>';
      h += '</div>';
    }
    h += '<p class="xs muted pnote">목표 부위는 ' + S.prof.sets + '세트, 나머지 부위는 ' + core.SIDE_SETS + '세트로 계산해요. 리포트 100점은 지금처럼 세트로 매겨요.</p><div class="vfoot"><button class="link vlink" data-act="myopen" data-v="mygoal">목표 부위와 세트 바꾸기</button>' + more('vol') + '</div>';
    return '<div class="panel">' + h + '</div>';
  }
  async function setGoal(p, kg) {
    const vg = { ...(S.prof.vg || {}) };
    if (kg > 0) vg[p] = Math.min(200000, Math.round(kg)); else delete vg[p];
    S.prof.vg = vg; await store.setSetting('profile', S.prof); ui.touch(); ui.render();
  }
  // 기록 화면: 지금 하는 부위가 이번 주 목표까지 얼마나 왔나. list 는 체크한 세트, over 는 그날 기록을 바꾸는 중
  function recHtml(date, list, names, over) {
    const m = core.mondayOf(date), ws = over ? S.workouts.filter((w) => w.date !== date) : S.workouts;
    const a = core.weekVol(ws, m, volOpt()), b = core.weekVol([{ date, exercises: list }], m, volOpt()), g = goals(m), d = ui.partDict();
    const ps = SIX.filter((p) => names.some((n) => core.p6(core.partOf(n, d)) === p));
    if (!ps.length) return '';
    return '<div class="recv">' + ps.slice(0, 3).map((p) => { const t = a.parts[p] + b.parts[p], q = g[p].kg; return '<div class="recv-r"><div class="between small"><b>이번 주 ' + p + '</b><span class="num"><b>' + N(t) + '</b><span class="muted">' + (q ? ' / ' + N(q) : '') + 'kg, ' + (a.sets[p] + b.sets[p]) + '세트</span></span></div><div class="vbar sm"><i class="' + (q && t >= q ? 'good' : '') + '" style="width:' + (q ? pct(t, q) : 0) + '%"></i></div></div>'; }).join('') + '</div>';
  }

  // ---------- 유산소 ----------
  const FEEL = [['e', '가벼움'], ['m', '중간'], ['h', '숨참']];
  const footHurt = () => (S.injuries || []).some((x) => x.part === '발' && (!x.from || x.from <= core.todayKST()) && (!x.to || x.to >= core.todayKST()));
  function cardioHtml() {
    const m = S.cdMon || thisMon(), c = weekC(m), left = Math.max(0, G.lo - c.eq), jump = core.runJump(S.workouts, m);
    let h = '<div class="card" data-m-scope>' + nav(m, 'cdwk', wkName(m) + ' 유산소');
    h += '<div class="vbig"><b class="num"><span data-m="count" data-m-key="cd:t:' + m + '" data-m-v="' + c.eq + '">' + c.eq + '</span><small>분</small></b><span class="small muted num">' + (c.eq >= G.hi ? '넉넉한 목표 300분도 넘었어요' : left ? '목표 150분까지 ' + left + '분' : '목표 150분을 넘었어요') + '</span></div>';
    h += '<div class="vbar lg scale"><i class="' + (left ? '' : 'good') + '"' + grow('cd:b:' + m) + ' style="width:' + pct(c.eq, G.hi) + '%"></i><em style="left:50%"></em></div><div class="vscale xs muted num"><span>0</span><span>150분</span><span>300분</span></div>';
    h += '<div class="rp-facts"><div><b class="num">' + c.min + '<small>분</small></b><span>실제 시간</span></div><div><b class="num">' + core.fmtKg(c.km) + '<small>km</small></b><span>거리</span></div><div><b class="num">' + (c.kcal ? N(c.kcal) : '-') + '</b><span>열량(kcal, 어림)</span></div></div>';
    h += '<div class="rp-facts"><div><b class="num">' + N(c.mm) + '</b><span>MET-분 / ' + G.mm + '</span></div><div><b class="num">' + c.days + '<small>일</small></b><span>유산소 한 날</span></div><div><b class="num ' + (c.lift >= G.lift ? 'c-good' : '') + '">' + c.lift + '<small>/' + G.lift + '일</small></b><span>근력 권고</span></div></div>';
    h += '<p class="xs muted" style="margin:12px 0 0">큰 숫자는 환산 시간이에요. 숨찬 운동 1분은 2분으로, 가벼운 운동은 0분으로 세요.</p></div>';
    if (jump) h += '<div class="card soft"><b class="' + (jump.hard ? 'c-bad' : '') + '">' + esc(ui.mdLabel(jump.date)) + ' 달리기가 갑자기 길었어요</b><p class="small" style="margin:4px 0 0">지난 30일 가장 긴 거리 ' + jump.prev + 'km의 ' + jump.times + '배인 ' + jump.km + 'km를 뛰었어요. 다음에는 조금 줄여 보세요.</p></div>';
    if (footHurt()) h += footCard();
    h += listCard(c) + cd12(m) + mixCard(m);
    if (!footHurt()) h += ui.fold('foot', '발을 다쳤을 때', '', footCard());
    h += '<div class="vfoot">' + more('cardio') + '</div>';
    return h;
  }
  function footCard() {
    return '<div class="card"><h2>' + (footHurt() ? '발 부상 모드' : '발이나 발목을 다쳤다면') + '</h2><p class="small" style="margin:0 0 8px"><b class="c-good">의사에게 허락받으면</b> 팔로 돌리는 자전거, 상체 운동부터 해요.</p><p class="small" style="margin:0 0 8px"><b class="c-bad">나을 때까지 쉬어요</b> 달리기, 풋살, 줄넘기, 계단. 발가락 골절은 보통 6~8주 뒤에 조금씩 돌아가요.</p><p class="small" style="margin:0">실내 자전거와 수영도 발가락으로 밀거나 차게 돼서, 아프거나 부으면 바로 멈춰요.</p><p class="xs muted" style="margin:12px 0 0">일반 안내예요. 담당 의사 말이 먼저예요.</p>' + (footHurt() ? '' : '<button class="btn sub sm" style="margin-top:12px" data-act="myopen" data-v="myinj">부상 모드에 발 등록하기</button>') + '</div>';
  }
  // 하루하루 기록: 숨찬 정도를 고치고, 시간이 없으면 채운다
  function listCard(c) {
    if (!c.items.length) return '<div class="card"><h2>이번 기록</h2><p class="small muted" style="margin:0">이 주에는 유산소 기록이 없어요.</p></div>';
    let h = '<div class="card"><h2>얼마나 숨찼나요?</h2><p class="xs muted" style="margin:-8px 0 4px">중간은 말은 되지만 노래는 어려운 정도, 숨참은 말하기 힘든 정도예요.</p>';
    for (const x of c.items.slice().reverse()) {
      h += '<div class="cdr"><div class="between"><span><b>' + esc(x.name) + '</b> <span class="xs muted num">' + esc(ui.mdLabel(x.date)) + ' (' + ui.dowOf(x.date) + ')</span></span><span class="small num">' + [x.min ? (x.guess ? '약 ' : '') + x.min + '분' : '', x.km ? core.round2(x.km) + 'km' : ''].filter(Boolean).join(', ') + '</span></div>';
      h += '<div class="seg2 feel">' + FEEL.map(([k, l]) => '<button class="' + (x.lv === k ? 'on' : '') + '" data-act="cdfeel" data-id="' + esc(x.id) + '" data-v="' + k + '">' + l + '</button>').join('') + '</div>';
      if (x.noMin) h += '<div class="row" style="margin-top:8px"><span class="xs muted grow">' + (x.guess ? '시간이 없어 거리로 어림했어요' : '뛴 시간을 골라 주세요') + '</span>' + [40, 60, 90, 120].map((n) => '<button class="opt sm num' + ((S.cdFix[x.id] || {}).min === n ? ' on' : '') + '" data-act="cdmin" data-id="' + esc(x.id) + '" data-v="' + n + '">' + n + '분</button>').join('') + '</div>';
      h += '</div>';
    }
    return h + '</div>';
  }
  function cd12(sel) {
    const ms = last12(); if (ms.length < 2) return '';
    const cs = ms.map(weekC), H = 180, L = 34, R = 8, T = 12, B = 24, max = Math.max(G.hi + 20, ...cs.map((c) => c.eq)), y = (v) => T + (H - T - B) * (1 - v / max), gw = (CW - L - R) / ms.length, bw = Math.min(18, gw - 6);
    let s = '<svg class="chart" viewBox="0 0 ' + CW + ' ' + H + '" role="img" aria-label="최근 12주 유산소 환산 시간">';
    s += '<rect x="' + L + '" y="' + y(G.hi).toFixed(1) + '" width="' + (CW - L - R) + '" height="' + (y(G.lo) - y(G.hi)).toFixed(1) + '" class="zone"/>' + axis(H, B, L, R, y, [0, G.lo, G.hi], (t) => t);
    cs.forEach((c, i) => {
      const bx = L + i * gw + (gw - bw) / 2, a = c.m, b = c.h * 2, dim = c.monday === sel ? '' : ' dim';
      if (a) s += '<rect x="' + bx.toFixed(1) + '" y="' + y(a).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (y(0) - y(a)).toFixed(1) + '" class="b1' + dim + '" data-m="fade" data-m-key="cd:12m:' + c.monday + '" data-m-d="' + i * 30 + '"/>';
      if (b) s += '<rect x="' + bx.toFixed(1) + '" y="' + y(a + b).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (y(a) - y(a + b)).toFixed(1) + '" class="b0' + dim + '" data-m="fade" data-m-key="cd:12h:' + c.monday + '" data-m-d="' + i * 30 + '"/>';
      s += '<rect x="' + (L + i * gw).toFixed(1) + '" y="' + T + '" width="' + gw.toFixed(1) + '" height="' + (H - T) + '" class="hit" data-act="cdwk" data-v="' + c.monday + '"/>';
      if ((cs.length - 1 - i) % 3 === 0) s += '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" class="lab" text-anchor="middle">' + ui.mmdd(c.monday) + '</text>';
    });
    const past = cs.slice(0, -1), ok = past.filter((c) => c.eq >= G.lo).length;
    return '<div class="card" data-m-scope><h2>12주 유산소 <span class="small muted num">' + past.length + '주 중 ' + ok + '주 목표 달성</span></h2><div class="legend"><span><i class="b0"></i>숨참(2배)</span><span><i class="b1"></i>중간</span><span class="muted">초록 띠 150~300분</span></div>' + s + '</svg></div>';
  }
  // 최근 4주: 종목별 시간, 강도 나누기
  function mixCard(m) {
    const cs = [0, 1, 2, 3].map((i) => weekC(core.addDays(m, -7 * i))), by = {}, t = { e: 0, m: 0, h: 0 };
    for (const c of cs) { for (const x of c.items) { const n = x.name.replace(/\s*\([^)]*\)/g, ''); by[n] = (by[n] || 0) + x.min; } for (const k of ['e', 'm', 'h']) t[k] += c[k]; }
    const l = Object.entries(by).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5), all = t.e + t.m + t.h; if (!all) return '';
    let h = '<div class="card" data-m-scope><h2>최근 4주 <span class="small muted num">' + N(all) + '분</span></h2>';
    h += l.map(([n, v], i) => '<div class="vrow t"><div class="between small"><span>' + esc(n) + '</span><b class="num">' + N(v) + '분</b></div><div class="vbar sm"><i' + grow('cd:x:' + n, i * 60) + ' style="width:' + pct(v, l[0][1]) + '%"></i></div></div>').join('');
    const p = (k) => Math.round((t[k] / all) * 100);
    h += '<div class="small b" style="margin-top:20px">강도 나누기</div><div class="mix">' + [['h', 'b0'], ['m', 'b1'], ['e', 'b2']].filter(([k]) => t[k]).map(([k, c]) => '<i class="' + c + '" style="flex:' + t[k] + '"></i>').join('') + '</div><div class="legend"><span><i class="b0"></i>숨참 ' + p('h') + '%</span><span><i class="b1"></i>중간 ' + p('m') + '%</span><span><i class="b2"></i>가벼움 ' + p('e') + '%</span></div>';
    return h + '<p class="xs muted" style="margin:8px 0 0">' + (t.h > all * 0.7 ? '숨찬 운동이 대부분이에요. 쉬는 날 걷기를 더하면 회복하면서 시간도 채워요.' : t.h < all * 0.05 ? '숨찬 운동이 거의 없어요. 일주일에 한 번 짧게 넣어 보세요.' : '숨찬 운동과 편한 운동이 섞여 있어요.') + '</p></div>';
  }
  async function setFix(id, k, v) {
    const f = { ...(S.cdFix || {}) }, o = { ...(f[id] || {}) };
    if (o[k] === v) delete o[k]; else o[k] = v; // 같은 것을 다시 누르면 자동 값으로 돌아간다
    if (Object.keys(o).length) f[id] = o; else delete f[id];
    S.cdFix = f; await store.setSetting('cdFix', f); ui.render();
  }

  // ---------- 복근 ----------
  const lastFat = () => S.weights.filter((w) => w.fat > 0).slice(-1)[0] || null;
  function absBase() { const w = lastFat(); return w ? core.absPlan({ kg: w.kg, fat: w.fat, sex: S.prof.sex, h: S.prof.h, goal: S.prof.ag }) : null; }
  const STEP_NAME = ['아직 덮임', '윤곽', '윗배 보임', '또렷함'];
  // 몸통 그림: 단계가 오를수록 허리가 들어가고 복근 선이 진해진다(그림은 예시다)
  function torso(lv) {
    const w = [11, 15, 17, 18][lv], o = [0, 0.35, 0.7, 1][lv], mir = (d) => d + ' ' + d.replace(/([MLQ ])(-?[\d.]+) (-?[\d.]+)/g, (a, c, x, y) => c + core.round1(72 - +x) + ' ' + y);
    const ln = (d, op) => (op ? '<path d="' + d + '" class="ts-l" style="opacity:' + op + '"/>' : '');
    let s = '<svg viewBox="0 0 72 88" class="torso" aria-hidden="true"><path class="ts-b" d="M27 2 L27 9 Q14 12 7 20 Q5 28 10 36 Q' + (w - 2) + ' 50 ' + w + ' 62 Q' + (w - 1) + ' 74 13 86 L59 86 Q' + (73 - w) + ' 74 ' + (72 - w) + ' 62 Q' + (74 - w) + ' 50 62 36 Q67 28 65 20 Q58 12 45 9 L45 2 Z"/>';
    s += ln(mir('M12 33 Q22 43 34 35'), [0.3, 0.5, 0.7, 0.9][lv]);
    if (!lv) return s + ln('M24 70 Q36 77 48 70', 0.35) + '<circle cx="36" cy="66" r="1.5" class="ts-n"/></svg>';
    s += ln('M36 38 L36 80', o) + ln(mir('M25 42 Q22 58 27 80'), o * 0.8);
    s += ln(mir('M27 49 Q31 51 34 49'), lv > 1 ? o : 0) + ln(mir('M26 58 Q31 60 34 58'), lv > 1 ? o * 0.9 : 0) + ln(mir('M26 68 Q31 70 34 68'), lv > 2 ? o : 0);
    if (lv > 2) s += ln(mir('M20 48 L23 53'), 0.7) + ln(mir('M20 57 L23 62'), 0.7) + ln(mir('M17 72 Q24 80 28 86'), 0.8);
    return s + '<circle cx="36" cy="66" r="1.5" class="ts-n"/></svg>';
  }
  // 단계 줄 위의 자리(%). 단계 사이는 비례로 잡는다
  function posOf(fat, steps) {
    const x = [12.5, 37.5, 62.5, 87.5];
    if (fat >= steps[0]) return Math.max(2, 12.5 - (fat - steps[0]) * 2);
    for (let i = 1; i < 4; i++) if (fat >= steps[i]) return x[i - 1] + ((steps[i - 1] - fat) / (steps[i - 1] - steps[i])) * 25;
    return Math.min(98, 87.5 + (steps[3] - fat) * 3);
  }
  const wkDate = (n) => { const d = core.addDays(core.todayKST(), n * 7); return (d.slice(0, 4) !== core.todayKST().slice(0, 4) ? d.slice(0, 4) + '년 ' : '') + ui.mdLabel(d); };
  function absHtml() {
    const b = absBase(), w = lastFat();
    if (!b) return '<div class="card"><h2>체지방률을 먼저 넣어 주세요</h2><p class="small muted" style="margin:0 0 16px">체중과 체지방률이 있으면 복근이 보이는 단계까지 얼마나 남았는지, 이번 주에 무엇을 하면 되는지 보여 줘요.</p><button class="btn" data-act="bodyopen">체중, 체지방률 넣기</button></div>' + workCard() + '<div class="vfoot">' + more('abs') + '</div>';
    const st = b.list.map((x) => x.pct), at = posOf(b.fat, st), dxa = S.prof.sex === 'm' ? posOf(b.fat + 4.2, st) : null, goal = b.goal;
    let h = '<div class="card" data-m-scope><div class="between"><h2 style="margin:0">복근까지</h2><span class="xs muted num">' + esc(ui.mdLabel(w.date)) + ' 기록</span></div>';
    h += '<div class="vbig"><b class="num">' + core.fmtKg(b.fat) + '<small>%</small></b><span class="small muted num">' + (b.next ? '다음 단계 ' + b.next.pct + '%까지 ' + core.fmtKg(b.next.lose) + 'kg' : '마지막 단계까지 왔어요') + '</span></div>';
    h += '<div class="steps">' + b.list.map((x, i) => '<button class="stp' + (x.pct === goal.pct ? ' on' : '') + (x.on ? ' done' : '') + '" data-act="absgoal" data-v="' + x.pct + '" aria-label="' + x.pct + '% 목표로 하기">' + torso(i) + '<b class="num">' + x.pct + '%</b><span>' + STEP_NAME[i] + '</span></button>').join('') + '</div>';
    h += '<div class="axis">' + (dxa !== null ? '<em style="left:' + dxa.toFixed(1) + '%;width:' + Math.max(0, at - dxa).toFixed(1) + '%"></em>' : '') + '<i style="left:' + at.toFixed(1) + '%"></i></div><div class="axis-t"><span class="xs num" style="left:' + Math.min(88, Math.max(12, at)).toFixed(1) + '%">지금 ' + core.fmtKg(b.fat) + '%</span></div>';
    h += '<p class="xs muted" style="margin:8px 0 0">그림을 누르면 목표가 바뀌어요. ' + (dxa !== null ? '옅은 띠는 정밀 검사로 재면 나올 수 있는 자리예요. 인바디는 평균 4%p쯤 낮게 나왔어요. ' : '') + '보이는 정도는 사람마다 달라요.</p></div>';
    h += leverCard(b, w) + weekCard(b, w) + workCard();
    h += '<div class="card soft"><b>복근 운동만으로는 뱃살이 잘 빠지지 않아요</b><p class="small" style="margin:4px 0 0">복근 운동은 근육을 두껍게 하고, 뱃살은 먹는 양과 전체 운동이 줄여요. 둘을 같이 해야 보여요.</p></div>';
    h += '<p class="xs muted pnote">건강한 성인을 위한 일반 정보예요. 병이 있거나 약을 먹고 있으면 의사와 먼저 상의해 주세요.</p><div class="vfoot">' + more('abs') + '</div>';
    return h;
  }
  const lever = (t, val, sub, p, cls) => '<div class="vrow"><div class="between"><b>' + t + '</b><span class="num">' + val + '</span></div>' + (p === null ? '' : '<div class="vbar"><i class="' + (cls || '') + '"' + grow('abs:' + t) + ' style="width:' + p + '%"></i></div>') + '<div class="xs muted num">' + sub + '</div></div>';
  // 필요한 것 3가지: 체지방, 근육량, 복근 운동
  function leverCard(b, w) {
    const g = b.goal, t = core.bodyTrend(S.weights), W4 = [1, 2, 3, 4].map((i) => weekV(core.addDays(thisMon(), -7 * i))), avg = core.round1(W4.reduce((a, x) => a + x.sets['복근'], 0) / 4), A = core.ABS_WORK;
    let h = '<div class="card" data-m-scope><h2>' + g.pct + '%까지 필요한 것</h2>';
    const start = Math.max(b.list[0].pct + 5, b.fat);
    h += lever('체지방', g.on ? '도착' : '<b>' + core.fmtKg(g.lose) + 'kg</b> 줄이기', g.on ? '이 단계에 왔어요. 지금 몸을 유지해 보세요' : '근육을 지키면 체중 ' + core.fmtKg(g.to) + 'kg쯤이에요. ' + (g.wkFast === g.wkSlow ? g.wkSlow + '주' : g.wkFast + '~' + g.wkSlow + '주') + ', 빨라도 ' + esc(wkDate(g.wkFast)), Math.round(Math.min(100, Math.max(4, ((start - b.fat) / (start - g.pct)) * 100))), g.on ? 'good' : '');
    const mus = w.muscle ? core.fmtKg(w.muscle) + 'kg' : '제지방 ' + core.fmtKg(b.lean) + 'kg';
    const keep = t && t.mus !== null ? (t.mus <= -1 ? '최근 ' + t.days + '일에 ' + t.mus + 'kg. 줄이는 속도를 늦춰 보세요' : '최근 ' + t.days + '일 ' + (t.mus > 0 ? '+' : '') + t.mus + 'kg. 잘 지키고 있어요') : '감량 중에는 늘리기보다 지키는 것이 목표예요';
    h += lever('골격근', '<b>' + mus + '</b> 지키기', keep, null);
    h += ffmiHtml(b);
    h += lever('복근 운동', '한 주 <b>' + A.sets + '세트</b>', '최근 4주 평균 ' + avg + '세트. 4~10세트면 충분해요', pct(avg, A.sets), avg >= A.sets ? 'good' : '');
    return h + '</div>';
  }
  function ffmiHtml(b) {
    if (!b.ffmi) return '<div class="vrow"><label class="between"><span><b>키</b> <span class="xs muted">근육량을 비교하려면 필요해요</span></span><span class="vg-in"><input class="inp num" inputmode="decimal" data-abs="h" placeholder="예: 173" aria-label="키 cm"><span class="small muted">cm</span></span></label></div>';
    const x = (v) => Math.min(100, Math.max(0, ((v - 15) / 12) * 100)), f = S.prof.sex === 'f', mid = f ? 15.4 : 18.9;
    return '<div class="vrow"><div class="between"><b>제지방지수</b><span class="num"><b>' + b.ffmi + '</b></span></div><div class="ffmi"><em style="left:' + x(mid).toFixed(1) + '%"></em>' + (f ? '' : '<em style="left:' + x(25).toFixed(1) + '%"></em>') + '<i style="left:' + x(b.ffmi).toFixed(1) + '%"></i></div><div class="ffmi-t xs muted num"><span style="left:' + Math.max(8, x(mid)).toFixed(1) + '%">보통 ' + mid + '</span>' + (f ? '' : '<span style="left:' + x(25).toFixed(1) + '%">선수 위쪽 25</span>') + '</div><div class="xs muted num">키에 견준 근육량이에요. 높을수록 같은 체지방에서도 복근이 도드라져요. 키 ' + S.prof.h + 'cm <button class="link" style="padding:0 4px" data-act="absh">고치기</button></div></div>';
  }
  // 이번 주에 할 것: 체중 속도, 단백질, 덜 먹는 양
  function weekCard(b, w) {
    const t = core.bodyTrend(S.weights), lo = core.round1(w.kg * 0.005), hi = core.round1(w.kg * 0.01);
    let say = '4주쯤 간격으로 체지방률을 재면 지금 속도를 알려 줘요';
    if (t) {
      const r = -t.rate, f = t.fatKg;
      say = '최근 ' + t.days + '일 체중 ' + (t.kg > 0 ? '+' : '') + t.kg + 'kg, 체지방 ' + (f > 0 ? '+' : '') + f + 'kg. ' + (b.goal.on ? '' : r > 1 ? '너무 빨라요. 조금 더 먹어도 돼요' : r >= 0.5 ? '딱 좋은 속도예요' : f < 0 ? '천천히 빠지고 있어요. 서두르지 않아도 돼요' : '아직 줄지 않았어요. 먹는 양을 조금 줄여 보세요');
    }
    let h = '<div class="card"><h2>한 주 기준</h2><div class="rp-facts" style="margin-top:0"><div><b class="num">' + lo + '~' + hi + '</b><span>한 주 감량(kg)</span></div><div><b class="num">' + (b.goal.on ? b.protBase : b.protLo) + '<small>g</small></b><span>하루 단백질' + (b.goal.on ? '' : ' 최소') + '</span></div><div><b class="num">500</b><span>덜 먹는 양 상한(kcal)</span></div></div>';
    h += '<p class="small num" style="margin:16px 0 0">' + say + '</p>';
    if (b.goal.pct <= 10 && S.prof.sex === 'm') h += '<p class="xs warn" style="margin:8px 0 0">10% 아래로는 권하지 않아요. 피로, 근력 저하가 오면 멈추고 다시 먹어요.</p>';
    if (S.prof.sex === 'f' && b.goal.pct <= 18) h += '<p class="xs warn" style="margin:8px 0 0">생리가 끊기거나 많이 피곤하면 바로 멈추고 의사와 상의해 주세요.</p>';
    return h + '</div>';
  }
  function workCard() {
    const v = weekV(thisMon()), A = core.ABS_WORK, k = v.sets['복근'], r = v.reps['복근'];
    const mine = core.freqLifts(S.workouts.map((w) => ({ ...w, exercises: (w.exercises || []).filter((e) => core.partOf(e.name, ui.partDict()) === '복근') })), core.addDays(core.todayKST(), -120), core.todayKST(), 2).map((x) => x.name);
    const list = [...new Set([...mine, '케이블 크런치', '행잉 레그 레이즈'])].slice(0, 3);
    let h = '<div class="card" data-m-scope><h2>이번 주 복근 운동</h2>';
    h += lever('세트', '<b>' + k + '</b><span class="muted"> / ' + A.sets + '세트</span>', '이틀로 나눠 3세트씩이 하기 쉬워요', pct(k, A.sets), k >= A.sets ? 'good' : '');
    h += lever('횟수', '<b>' + r + '</b><span class="muted"> / ' + A.repLo + '~' + A.repHi + '회</span>', '세트마다 8~20회. 20회가 쉬우면 횟수보다 무게를 올려요', pct(r, A.repLo), r >= A.repLo ? 'good' : '');
    return h + '<div class="chipset" style="margin-top:12px">' + list.map((n) => '<button class="opt sm" data-act="homeex" data-v="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div><p class="xs muted" style="margin:12px 0 0">누르면 기록 화면에 바로 들어가요.</p></div>';
  }

  // ---------- 근거와 출처 ----------
  const GRADE = { 3: ['good', '근거 탄탄'], 2: ['mid', '근거 보통'], 1: ['weak', '흔한 기준'] };
  function evidPage() {
    const E = WM.evid, cur = E[S.evTab] ? S.evTab : 'vol', e = E[cur];
    let h = ui.pageHead('근거와 출처') + '<div class="hscroll evtabs">' + Object.entries(E).map(([k, x]) => '<button class="ptab' + (k === cur ? ' on' : '') + '" data-act="evtab" data-v="' + k + '">' + esc(x.t) + '</button>').join('') + '</div>';
    if (e.items.some((x) => x[0])) h += '<div class="card soft"><p class="small" style="margin:0"><span class="gr good">근거 탄탄</span> 여러 연구를 모은 결과나 공식 지침<br><span class="gr mid">근거 보통</span> 연구가 적거나 조건이 달라요<br><span class="gr weak">흔한 기준</span> 직접 잰 연구가 없어 참고만 해요</p></div>';
    h += '<div class="card">' + e.items.map(([g, t, body, links]) => '<div class="ev"><div class="between"><b>' + esc(t) + '</b>' + (g ? '<span class="gr ' + GRADE[g][0] + '">' + GRADE[g][1] + '</span>' : '') + '</div><p class="small" style="margin:4px 0 8px">' + esc(body) + '</p><div class="evl">' + links.map(([n, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener" data-act="evlink">' + esc(n) + '</a>').join('') + '</div></div>').join('') + '</div>';
    h += '<p class="xs muted pnote">2026년 12월 23일에 모았어요. 논문은 초록을 읽고 정리했어요. 의학 조언이 아니에요.</p>';
    return '<div class="panel">' + h + '</div>';
  }

  async function act(a, el, ds) {
    if (a === 'rpgo') { S.rpTab = ds.v; S.volMon = ''; S.cdMon = ''; ui.goTab('report'); return true; }
    if (a === 'rptab') { S.rpTab = ds.v; S.volMon = ''; S.cdMon = ''; root.scrollTo(0, 0); ui.render(); return true; }
    if (a === 'volwk') { S.volMon = ds.v; ui.render(); return true; }
    if (a === 'cdwk') { S.cdMon = ds.v; ui.render(); return true; }
    if (a === 'volset') { await setGoal(ds.p, +ds.v); ui.toast(ds.v ? ds.p + ' 목표를 ' + N(+ds.v) + 'kg으로 정했어요' : ds.p + ' 목표를 추천에 맡겼어요'); return true; }
    if (a === 'cdfeel') { await setFix(ds.id, 'f', ds.v); return true; }
    if (a === 'cdmin') { await setFix(ds.id, 'min', +ds.v); return true; }
    if (a === 'absgoal') { S.prof.ag = +ds.v; await store.setSetting('profile', S.prof); ui.render(); return true; }
    if (a === 'absh') { delete S.prof.h; await store.setSetting('profile', S.prof); ui.render(); return true; }
    if (a === 'evopen') { S.evTab = ds.v; ui.openSheet('evid'); return true; }
    if (a === 'evtab') { S.evTab = ds.v; ui.renderSheet(); return true; }
    if (a === 'evlink') { if (WM.native && WM.native.isNative()) WM.native.openUrl(el.getAttribute('href')); return true; }
    return false;
  }
  async function change(el) {
    const ds = el.dataset || {};
    if (ds.vg) {
      const kg = ui.toNum(String(el.value).replace(/[,\s]/g, ''));
      if (el.value.trim() && !(kg >= 50 && kg <= 200000)) { ui.toast('50에서 200,000 사이 숫자로 넣어 주세요'); ui.renderSheet(); return true; }
      await setGoal(ds.vg, kg || 0); return true;
    }
    if (ds.abs === 'h') {
      const v = ui.toNum(el.value);
      if (!(v >= 120 && v <= 220)) { ui.toast('키를 cm 로 넣어 주세요 (예: 173)'); return true; }
      S.prof.h = core.round1(v); await store.setSetting('profile', S.prof); ui.render(); return true;
    }
    return false;
  }
  WM.mods.vol = { act, change, homeHtml, absRow, tabsHtml, bodyHtml, recHtml, sheets: { volgoal: goalPage, evid: evidPage } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
