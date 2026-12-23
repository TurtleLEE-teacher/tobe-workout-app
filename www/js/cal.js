/* 운동멱살 cal.js: 캘린더 탭. 달력(월요일 시작)에 운동한 날 점, 주마다 점수 알약(누르면 점수 계산 시트),
 * 날을 누르면 그날 기록과 고치기, 더하기, 지우기.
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
  function dayCardHtml(d) {
    const today = core.todayKST();
    const w = S.workouts.find((x) => x.date === d);
    let h = '<div class="card"><div class="between"><h2 style="margin:0">' + esc(ui.mdLabel(d)) + ' (' + esc(ui.dowOf(d)) + ')</h2>' + (w && S.configured ? '<span class="tag">' + (w.source === 'notion' ? '노션 기록' : '폰 기록') + '</span>' : '') + '</div>';
    if (w && core.isActiveDay(w)) {
      const v = core.dayVol(w, S.weights);
      if (v) h += '<div class="small muted num" style="margin-top:4px">총볼륨 <b class="ink">' + core.fmtInt(v) + 'kg</b></div>';
      h += '<div style="margin-top:8px">';
      for (const e of w.exercises || []) h += '<div class="ex"><div class="nm">' + esc(e.name) + '</div><div class="small muted num">' + esc(ui.setsLine(e.sets, e.name)) + '</div></div>';
      const c = w.cardio || {};
      if (w.futsal || c.min || c.km) h += '<div class="ex"><div class="nm">' + [w.futsal ? '풋살' : '', c.min || c.km ? '유산소' : ''].filter(Boolean).join(', ') + '</div><div class="small muted num">' + esc([c.min ? c.min + '분' : '', c.km ? c.km + 'km' : '', c.steps ? core.fmtInt(c.steps) + '보' : ''].filter(Boolean).join(', ')) + '</div></div>';
      const memo = core.noteView(w.note);
      if (memo) h += '<div class="xs muted" style="margin-top:8px;white-space:pre-line">메모: ' + esc(memo) + '</div>';
      const sc = ui.weekOf(core.mondayOf(d));
      if (ui.isLiftDay(w) && !sc.rest) h += '<button class="link" style="padding:8px 0 0" data-act="score" data-mon="' + core.mondayOf(d) + '">이 주 점수 ' + sc.total + '점 보기</button>';
      h += '</div><div class="btnrow" style="margin-top:12px"><button class="btn sub sm" data-act="caledit" data-date="' + d + '">고치기</button><button class="btn gray sm" data-act="caladd" data-date="' + d + '">운동 더하기</button></div>';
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
  WM.mods.cal = { html, act, undoDelete };
})(typeof globalThis !== 'undefined' ? globalThis : this);
