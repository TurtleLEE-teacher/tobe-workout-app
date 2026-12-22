/* 운동멱살 share.js: 공유 그림 1080×1350 (0.5.0, 2026-12-22). 식단멱살 drawCard 와 같은 틀이다:
 * 위 날짜와 앱 이름, 큰 제목(이번 주 나 근육이), 캐릭터, 한마디 말풍선, 숫자 3개와 목표 부위 줄(숨기기 가능), 아래 앱 소개.
 * 그림은 폰 안 canvas 로 만들고 서버로 보내지 않는다. 앱은 안드로이드 공유 창, 웹판은 공유 창이 없으면 그림 파일로 내려받는다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON;
  const doc = root.document;
  const SIG = { good: '#10b26c', lgood: '#5fb83c', mid: '#d9a400', orng: '#f07d12', bad: '#f04452' };

  function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function wrapText(g, s, maxW, maxLines) {
    const out = []; let line = '';
    for (const ch of [...String(s || '')]) { if (g.measureText(line + ch).width > maxW && line.trim()) { out.push(line.trim()); line = ch.trim() ? ch : ''; } else line += ch; }
    if (line.trim()) out.push(line.trim());
    const n = maxLines || 2;
    if (out.length > n) { out.length = n; out[n - 1] = out[n - 1].slice(0, -1) + '…'; }
    return out;
  }
  function fitFont(g, s, weight, size, min, maxW, font) { let z = size; g.font = weight + ' ' + z + 'px ' + font; while (z > min && g.measureText(s).width > maxW) { z -= 4; g.font = weight + ' ' + z + 'px ' + font; } return z; }

  // o = { date, title, level, msg, cols:[[큰 글, 작은 글, 색]], parts:[[큰 글, 작은 글, 색]] }
  async function drawCard(o) {
    const W = 1080, H = 1350, P = 70, cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const css = getComputedStyle(doc.documentElement), v = (n, d) => css.getPropertyValue(n).trim() || d;
    try { if (doc.fonts && doc.fonts.ready) await doc.fonts.ready; } catch (e) { /* 글꼴 기다리기 없음 */ }
    const font = getComputedStyle(doc.body).fontFamily || 'sans-serif';
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, v('--hero-a', '#f4f8ff')); grd.addColorStop(0.6, v('--hero-b', '#dde8ff')); grd.addColorStop(1, v('--hero-c', '#c3d6ff'));
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    const ink = '#191f28', pri = v('--pri', '#2f6bff'), priD = v('--pri-d', '#1f4fd1');
    // 머리: 왼쪽 날짜, 오른쪽 앱 이름(대표 색 알약)
    const hy = 60; g.textBaseline = 'middle';
    g.font = '900 38px ' + font; const appName = '운동멱살', nw = g.measureText(appName).width;
    g.fillStyle = pri; rrect(g, W - P - nw - 48, hy, nw + 48, 72, 36); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(appName, W - P - (nw + 48) / 2, hy + 37);
    g.fillStyle = '#4e5968'; g.textAlign = 'left'; fitFont(g, o.date, '700', 38, 26, W - P * 2 - nw - 90, font); g.fillText(o.date, P, hy + 37);
    // 제목
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = ink;
    const tz = fitFont(g, o.title, '900', 88, 52, W - P * 2, font); const ty = hy + 72 + 44 + tz; g.fillText(o.title, W / 2, ty);
    // 말풍선 높이 먼저 잰다
    g.font = '700 42px ' + font; const lines = wrapText(g, o.msg, W - 280, 2), bh = 44 + lines.length * 56;
    const hide = !o.cols, statH = hide ? 0 : o.parts && o.parts.length ? 330 : 190, footY = H - 50, gap = 30, bottomLimit = footY - 50;
    const ih = Math.max(340, Math.min(hide ? 700 : 600, bottomLimit - (ty + gap) - gap - bh - (hide ? 0 : gap + statH)));
    const block = ih + gap + bh + (hide ? 0 : gap + statH), room = bottomLimit - (ty + gap);
    let y = ty + gap + Math.max(0, Math.round((room - block) / 2));
    try { const im = await loadImg(ui.charSrc(o.level)); const iw = (im.width * ih) / im.height; g.drawImage(im, (W - iw) / 2, y, iw, ih); } catch (e) { /* 그림 없음 */ }
    y += ih + gap;
    g.fillStyle = 'rgba(255,255,255,.94)'; rrect(g, 120, y, W - 240, bh, 40); g.fill();
    g.fillStyle = ink; g.font = '700 42px ' + font; lines.forEach((ln, i) => g.fillText(ln, W / 2, y + 68 + i * 56));
    y += bh;
    if (!hide) {
      y += gap; g.fillStyle = 'rgba(255,255,255,.94)'; rrect(g, 120, y, W - 240, statH, 40); g.fill();
      const colX = (i, n) => 120 + ((W - 240) / n) * (i + 0.5);
      o.cols.forEach(([big, small, color], i) => { g.fillStyle = color || ink; fitFont(g, String(big), '900', 64, 40, 250, font); g.fillText(big, colX(i, o.cols.length), y + 100); g.fillStyle = '#6b7684'; fitFont(g, small, '700', 32, 22, 260, font); g.fillText(small, colX(i, o.cols.length), y + 150); });
      if (o.parts && o.parts.length) {
        g.fillStyle = '#e5e8eb'; g.fillRect(180, y + 188, W - 360, 3);
        o.parts.forEach(([big, small, color], i) => { g.fillStyle = ink; fitFont(g, String(big), '900', 52, 34, 250, font); g.fillText(big, colX(i, o.parts.length), y + 262); g.fillStyle = color || priD; fitFont(g, small, '800', 30, 20, 260, font); g.fillText(small, colX(i, o.parts.length), y + 306); });
      }
      y += statH;
    }
    g.fillStyle = '#4e5968'; fitFont(g, '세트를 채우면 캐릭터가 자라는 운동 앱, 운동멱살', '700', 34, 22, W - P * 2, font);
    g.fillText('세트를 채우면 캐릭터가 자라는 운동 앱, 운동멱살', W / 2, Math.max(footY, y + 60));
    return cv.toDataURL('image/png');
  }

  // 목표 부위 줄: 세트 수와 부위(30% 미만 빨강, 다 채우면 초록)
  function partsRow(w) {
    return (w.parts || []).slice(0, 3).map((p) => { const v = w.g[p] || 0; return [v + '/' + w.goalSets, p + ' 세트', v >= w.goalSets ? SIG.good : v < w.goalSets * 0.3 ? SIG.bad : '']; });
  }
  // 이번 주는 홈과 같은 숫자를 쓴다: 이번 주 계획에서 꼭 할 부위 세트
  function planPartsRow(w, pv) {
    const ps = core.SIX.filter((p) => pv.parts[p] && pv.parts[p].p > 0).sort((a, b) => pv.parts[b].p - pv.parts[a].p).slice(0, 3);
    return core.SIX.filter((p) => ps.includes(p)).map((p) => { const v = w.g[p] || 0, o = pv.parts[p]; return [v + '/' + o.p, p + ' 세트', v >= o.p ? SIG.good : o.owe ? SIG.bad : '']; });
  }
  const setsOf = (w) => core.SIX.reduce((a, p) => a + (w.g[p] || 0), 0);
  function cardData(kind, hide) {
    if (kind === 'week') {
      const r = ui.lastWeekReport(), lv = core.level100(r.total), w = r.score;
      return { date: ui.mmdd(r.monday) + ' ~ ' + ui.mmdd(r.sunday), title: '지난주 운동 성적표', level: lv,
        msg: hide ? (r.days >= r.goalDays ? '한 주 목표를 채웠어요' : '이번 주는 더 꾸준히 해 볼게요') : r.line,
        cols: hide ? null : [[r.total + '점', '지난주 점수', SIG[ui.signal(r.total)]], [r.days + '/' + r.goalDays + '일', '운동한 날', r.days >= r.goalDays ? SIG.good : ''], [setsOf(w) + '세트', '본세트', '']],
        parts: hide ? null : partsRow(w) };
    }
    const H = ui.history(), w = H[H.length - 1], lv = w.level, today = core.todayKST(), pv = WM.mods.plan.view();
    const trained = ui.isLiftDay(S.workouts.find((x) => x.date === today));
    return { date: ui.mmdd(w.monday) + ' ~ ' + ui.mmdd(core.addDays(w.monday, 6)), title: '이번 주 운동', level: lv,
      msg: trained ? '오늘 펌핑 됐어요' : hide ? '이번 주도 세트를 채우는 중이에요' : '이번 주 ' + w.days + '일 운동했어요',
      cols: hide ? null : [pv.need ? [Math.round(Math.min(1, pv.rate) * 100) + '%', '계획 달성', pv.rate >= 0.8 ? SIG.good : ''] : [w.total + '점', '이번 주 점수', SIG[ui.signal(w.total)]], pv.need ? [pv.n + '/' + pv.need + '번', '계획한 운동', pv.n >= pv.need ? SIG.good : ''] : [w.days + '/' + w.goalDays + '일', '운동한 날', w.days >= w.goalDays ? SIG.good : ''], [setsOf(w) + '세트', '본세트', '']],
      parts: hide ? null : pv.need ? planPartsRow(w, pv) : partsRow(w) };
  }

  async function open(kind) {
    if (kind === 'week' && !ui.lastWeekReport().n) { ui.openSheet('share', { kind, empty: '지난주에 운동 기록이 없어서 공유할 성적표가 없어요.' }); return; }
    if (!S.workouts.length) { ui.openSheet('share', { kind, empty: '운동을 기록하면 공유 그림을 만들 수 있어요.' }); return; }
    const d = { kind, busy: true };
    ui.openSheet('share', d);
    await renderCard(d);
  }
  async function renderCard(d) {
    d.busy = true; d.url = ''; ui.renderSheet();
    try {
      const url = await drawCard(cardData(d.kind, !!S.shareHide));
      if (S.sheet === 'share' && S.sheetData === d) { d.url = url; d.busy = false; ui.renderSheet(); }
    } catch (e) { if (S.sheet === 'share') { ui.closeSheet(); ui.toast('그림을 만들지 못했어요'); } }
  }
  const fileName = () => '운동멱살_' + core.todayKST() + '.png';
  function download(url, name) {
    const a = doc.createElement('a'); a.href = url; a.download = name;
    doc.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 1000);
  }
  async function shareGo() {
    const d = S.sheetData;
    if (!d || !d.url) return;
    if (WM.native && WM.native.isNative()) {
      try { const ok = await WM.native.shareImage(fileName(), d.url); if (!ok) ui.toast('이 폰에서는 공유 창을 열 수 없어요'); } catch (e) { ui.toast('공유하지 못했어요: ' + e.message); }
      return;
    }
    try {
      const blob = await (await fetch(d.url)).blob();
      const file = new File([blob], fileName(), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: '운동멱살' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    download(d.url, fileName());
    ui.toast('그림 파일을 내려받았어요');
  }
  function sheetHtml() {
    const d = S.sheetData || {}, native = !!(WM.native && WM.native.isNative());
    let h = '<div class="panel"><div class="top"><h1>' + (d.kind === 'week' ? '지난주 성적표 공유' : '이번 주 공유') + '</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div><div class="card">';
    if (d.empty) return h + '<p class="small muted" style="margin:0">' + esc(d.empty) + '</p></div></div>';
    h += '<div class="sharebox">' + (d.url ? '<img src="' + d.url + '" alt="공유 그림 미리보기">' : '<span class="small muted">그림을 만드는 중이에요</span>') + '</div>';
    h += '<div class="between" style="margin-top:16px"><span class="grow small">숫자 숨기기<span class="xs muted" style="display:block">점수와 세트 수를 빼고 캐릭터만 보여요</span></span><button class="switch' + (S.shareHide ? ' on' : '') + '" data-act="sharehide" role="switch" aria-checked="' + (S.shareHide ? 'true' : 'false') + '" aria-label="숫자 숨기기"></button></div>';
    h += '<div class="stack" style="margin-top:16px"><button class="btn" data-act="sharego"' + (d.url ? '' : ' disabled') + '>' + ICON.share + ' 공유하기</button>' + (native ? '' : '<button class="btn sub" data-act="sharesave"' + (d.url ? '' : ' disabled') + '>' + ICON.download + ' 그림 저장</button>') + '</div>';
    h += '<p class="xs muted" style="margin:12px 0 0">그림은 이 폰에서 만들어요. 고른 곳으로만 보내져요.</p></div></div>';
    return h;
  }
  async function act(a, el, ds) {
    if (a === 'share') { await open(ds.v === 'week' ? 'week' : 'now'); return true; }
    if (a === 'sharego') { await shareGo(); return true; }
    if (a === 'sharesave') { const d = S.sheetData; if (d && d.url) { download(d.url, fileName()); ui.toast('그림 파일을 내려받았어요'); } return true; }
    if (a === 'sharehide') { S.shareHide = !S.shareHide; await store.setSetting('shareHide', S.shareHide); if (S.sheetData) await renderCard(S.sheetData); return true; }
    return false;
  }
  async function init() { S.shareHide = await store.getSetting('shareHide', false); }
  WM.mods.share = { act, init, drawCard, cardData, sheets: { share: sheetHtml } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
