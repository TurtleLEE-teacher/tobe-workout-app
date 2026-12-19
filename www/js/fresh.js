/* 운동멱살 fresh.js: 열어 둔 웹판 탭이 새 배포를 저절로 받게 한다(식단멱살 fresh.js v1.0 과 같은 방식, 2026-12-19).
 * - 페이지를 연 지 3초 뒤 지금 페이지 HTML 을 한 번 받아 지문을 남긴다.
 * - 탭으로 돌아오거나(visibilitychange) 창을 다시 누르면(focus) 30초에 한 번까지 다시 받아 비교한다.
 * - 지문이 바뀌었으면(새로 배포됨) 새로고침한다.
 * - 입력란에 커서가 있거나 시트가 열려 있으면 새로고침하지 않고 아래에 「새 버전이 있어요」 띠만 띄운다. 다음에 돌아왔을 때 안전하면 그때 새로고침한다.
 * - 안드로이드 앱은 화면 파일이 폰 안에 있어 지문이 바뀌지 않는다. 앱 업데이트는 홈의 「새 버전」 카드가 맡는다. */
(function () {
  'use strict';
  if (window.__freshKit) return;
  window.__freshKit = true;
  const C = window.Capacitor;
  if (C && C.isNativePlatform && C.isNativePlatform()) return;
  const GAP = 30e3;
  let base = null, last = 0, busy = false, found = false;
  const hash = (s) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x; };
  const pageUrl = () => location.pathname + (location.search ? location.search + '&' : '?') + '_fresh=' + Date.now();
  async function grab() {
    try { const r = await fetch(pageUrl(), { cache: 'no-store', credentials: 'same-origin' }); return r.ok ? hash(await r.text()) : null; } catch (e) { return null; }
  }
  function unsafe() {
    const a = document.activeElement;
    if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
    const sh = document.getElementById('sheet');
    if (sh && !sh.hidden) return true;
    return !!document.querySelector('[role="dialog"], dialog[open], [data-fresh-hold]');
  }
  function banner() {
    if (document.getElementById('fresh-bar')) return;
    const b = document.createElement('button');
    b.id = 'fresh-bar';
    b.type = 'button';
    b.textContent = '새 버전이 있어요. 누르면 새로고침해요';
    b.style.cssText = 'position:fixed;left:50%;bottom:calc(80px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;'
      + 'border:0;border-radius:999px;padding:12px 16px;background:#191f28;color:#fff;font:700 13px/1.2 "Pretendard Variable",system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25);cursor:pointer';
    b.onclick = () => location.reload();
    document.body.appendChild(b);
  }
  async function check(force) {
    if (busy || document.hidden) return;
    if (found) { if (!unsafe()) location.reload(); return; }
    if (!force && Date.now() - last < GAP) return;
    busy = true; last = Date.now();
    const h = await grab();
    busy = false;
    if (h == null) return;
    if (base == null) { base = h; return; }
    if (h !== base) {
      found = true;
      if (unsafe()) banner(); else location.reload();
    }
  }
  setTimeout(() => check(true), 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('focus', () => check());
  window.addEventListener('pageshow', (e) => { if (e.persisted) check(true); });
})();
