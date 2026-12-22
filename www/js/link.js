/* 운동멱살 link.js(0.8.0): 「노션으로 연결」. 노션 로그인으로 받은 토큰을 이 폰에만 두고, 기록은 폰이 노션에 바로 보낸다.
 * 1) start: 한 번 쓰는 열쇠 한 쌍을 만들고 노션 허용 화면을 연다(앱은 바깥 브라우저, 웹은 새 창)
 * 2) take: 돌아온 잠긴 값을 푼다. 운영자 계정이면 연결 키(key), 다른 사람이면 자기 노션 토큰(token)이 들어 있다
 * 3) findDbs, makeDb, useDb: 운동 기록 표를 찾거나 만든다. 표를 읽고 쓰는 코드는 서버와 같이 쓴다(nt.js)
 * 앱(안드로이드)은 노션 API 를 폰에서 바로 부른다. 웹판은 브라우저 제한 때문에 서버 중계(/notion/proxy)를 거치고, 중계는 아무것도 남기지 않는다. */
(function (root) {
  const WM = root.WM = root.WM || {};
  const store = WM.store, NT = WM.nt;
  const LINK = 'notionLink', PEND = 'notionPend', LSK = 'wm_nt';
  const PEND_MS = 20 * 60e3;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isNative = () => !!(WM.native && WM.native.isNative());
  const subtle = () => root.crypto && root.crypto.subtle;
  function fail(msg, code, status) { const e = new Error(msg); e.code = code || 'api'; e.status = status || 0; return e; }
  const LOST = '노션 연결이 끊겼어요. 마이 > 노션 연결에서 다시 연결해 주세요';

  const get = () => store.getSetting(LINK, null);
  const set = (l) => store.setSetting(LINK, l);
  const base = async () => (await WM.api.config()).base || (isNative() ? WM.api.APP_BASE : root.location.origin);

  // ---------- 노션 부르기 ----------
  // 한 번 부르고 { status, data, wait }. 폰은 바로, 웹은 중계
  async function send(token, method, path, body) {
    const ms = 25000;
    if (isNative()) {
      const H = root.Capacitor.Plugins && root.Capacitor.Plugins.CapacitorHttp;
      if (!H) throw fail('앱을 새 버전으로 바꿔 주세요', 'old');
      let r;
      try { r = await H.request({ url: 'https://api.notion.com/v1' + path, method, headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, data: body, connectTimeout: 15000, readTimeout: ms }); }
      catch (e) { throw fail('노션에 닿지 않았어요', 'net'); }
      let d = r.data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = {}; } }
      const h = r.headers || {};
      return { status: r.status, data: d || {}, wait: +(h['Retry-After'] || h['retry-after']) || 0 };
    }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = ctl ? setTimeout(() => ctl.abort(), ms) : null;
    let res;
    try { res = await fetch('/notion/proxy', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-notion-token': token }, body: JSON.stringify({ method, path, body }), signal: ctl ? ctl.signal : undefined }); }
    catch (e) { throw fail('노션에 닿지 않았어요', 'net'); }
    finally { if (tm) clearTimeout(tm); }
    return { status: res.status, data: await res.json().catch(() => ({})), wait: +res.headers.get('retry-after') || 0 };
  }
  // 토큰이 만료됐으면 한 번 새로 받는다. 못 받으면 다시 연결하게 한다
  let renewing = null;
  function renew(link) {
    if (!link.refresh) return Promise.resolve(false);
    if (!renewing) {
      renewing = (async () => {
        let r;
        try { r = await fetch((await base()) + '/notion/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: link.refresh }) }); } catch (e) { throw fail('서버에 닿지 않았어요', 'net'); }
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.token) return false;
        link.token = j.token; if (j.refresh) link.refresh = j.refresh;
        await set({ ...(await get()), token: link.token, refresh: link.refresh });
        return true;
      })().finally(() => { renewing = null; });
    }
    return renewing;
  }
  // nt.js 가 부르는 모양: notion(link, method, path, body)
  async function notion(link, method, path, body) {
    let renewed = false;
    for (let i = 0; ; i++) {
      const r = await send(link.token, method, path, body);
      if ((r.status === 429 || r.status === 503 || r.status === 529) && i < 4) { await sleep(Math.min(Math.max(r.wait, 1), 20) * 1000); continue; }
      if (r.status === 401) { if (!renewed && (await renew(link))) { renewed = true; continue; } throw fail(LOST, 'auth', 401); }
      if (r.status === 404) throw fail('노션 표를 찾지 못했어요. 마이 > 노션 연결에서 표를 다시 골라 주세요', 'nodb', 404);
      if (r.status >= 400) throw fail('노션 ' + r.status + ': ' + String((r.data && r.data.message) || '').slice(0, 160), 'api', r.status);
      return r.data;
    }
  }
  const nt = NT.create(WM.core, notion, (status, msg) => fail(msg, 'api', status));

  // ---------- 로그인 ----------
  // 누르는 순간에 불러야 웹에서 새 창이 막히지 않는다
  async function start(o) {
    o = o || {};
    let win = null;
    if (!isNative()) { try { win = root.open('about:blank', 'wmnotion', 'popup,width=520,height=760'); } catch (e) { win = null; } }
    try {
      if (!subtle()) throw fail('이 브라우저에서는 연결할 수 없어요', 'old');
      const was = await store.getSetting(PEND, null), again = !!(was && Date.now() - was.at < PEND_MS);
      const kp = await NT.box.pair(subtle());
      await store.setSetting(PEND, { jwk: kp.jwk, at: Date.now() });
      try { root.localStorage.removeItem(LSK); } catch (e) { /* 없음 */ }
      // 앱: 처음은 허용하면 바로 앱으로 돌아온다. 못 돌아와 다시 누르면 「돌아가기」 버튼이 있는 화면을 거친다
      const url = (await base()) + '/notion/start?k=' + kp.pub + '&m=' + (!isNative() ? 'web' : again ? 'page' : 'app') + (o.asUser ? '&as=me' : '');
      if (isNative()) await WM.native.openUrl(url);
      else if (win) win.location.href = url;
      else root.location.href = url; // 새 창이 막히면 이 창에서
    } catch (e) { if (win) win.close(); throw e; }
  }
  const pending = async () => { const p = await store.getSetting(PEND, null); return !!(p && Date.now() - p.at < PEND_MS); };
  const cancel = () => store.del('settings', PEND);
  // 잠긴 값을 푼다. 내가 시작한 연결이 아니면 null. 「!cancel」 처럼 ! 로 시작하면 까닭만 돌려준다
  async function take(d) {
    d = String(d || '');
    if (!d) return null;
    const p = await store.getSetting(PEND, null);
    if (!p) return null;
    if (d[0] === '!') { if (d !== '!cancel') await cancel(); return { kind: 'none', why: d.slice(1) }; }
    let out;
    try { out = await NT.box.open(subtle(), p.jwk, d); } catch (e) { return null; }
    await cancel();
    return out && (out.kind === 'key' || out.kind === 'token') ? out : null;
  }
  // 돌아온 값을 기다린다: 앱은 앱 주소, 웹은 같은 주소의 저장소
  function listen(fn) {
    const web = () => { let d = null; try { d = root.localStorage.getItem(LSK); if (d) root.localStorage.removeItem(LSK); } catch (e) { /* 없음 */ } if (d) fn(d); };
    if (isNative()) {
      WM.native.onUrl((u) => {
        const m = /:\/\/notion\/?\?(d|e)=([A-Za-z0-9_.-]+)/.exec(String(u || ''));
        if (m) { WM.native.closeUrl(); fn(m[1] === 'd' ? m[2] : '!' + m[2]); }
      });
      return;
    }
    root.addEventListener('storage', (ev) => { if (ev.key === LSK && ev.newValue) web(); });
    try { new BroadcastChannel(LSK).onmessage = web; } catch (e) { /* 없음 */ }
    root.addEventListener('focus', web);
    web();
  }

  // ---------- 운동 기록 표 ----------
  async function findDbs(link) {
    const out = [];
    let cur = null;
    for (let i = 0; i < 5; i++) {
      const r = await notion(link, 'POST', '/search', { filter: { property: 'object', value: 'database' }, page_size: 100, ...(cur ? { start_cursor: cur } : {}) });
      for (const d of r.results || []) { if (d.archived || d.in_trash) continue; const m = NT.mapDb(d); if (m) out.push(m); }
      if (!r.has_more) break;
      cur = r.next_cursor;
    }
    return out.sort((a, b) => b.score - a.score);
  }
  // 전에 쓰던 표를 번호로 바로 찾는다(막 만든 표는 노션 검색에 몇 분 늦게 나온다). 못 찾으면 null
  async function getDb(link, id) {
    if (!/^[0-9a-f-]{32,36}$/.test(String(id || ''))) return null;
    try { const d = await notion(link, 'GET', '/databases/' + id); return d.archived || d.in_trash ? null : NT.mapDb(d); }
    catch (e) { if (e.code === 'auth' || e.code === 'net') throw e; return null; }
  }
  // 새 표: 워크스페이스 맨 위 「운동멱살」 페이지 아래에 만든다. 막혀 있으면 사용자가 고른 첫 페이지 아래에
  async function makeDb(link) {
    const pages = ((await notion(link, 'POST', '/search', { filter: { property: 'object', value: 'page' }, page_size: 100 })).results || []).filter((p) => !p.archived && !p.in_trash && p.parent && p.parent.type !== 'database_id' && p.parent.type !== 'data_source_id');
    const nameOf = (p) => { const t = Object.values(p.properties || {}).find((x) => x.type === 'title'); return ((t && t.title) || []).map((x) => x.plain_text || '').join(''); };
    let home = pages.find((p) => nameOf(p) === '운동멱살');
    if (!home) {
      try { home = await notion(link, 'POST', '/pages', { parent: { type: 'workspace', workspace: true }, properties: { title: { title: [{ text: { content: '운동멱살' } }] } } }); }
      catch (e) { if (e.code !== 'api') throw e; home = pages[0]; }
    }
    if (!home) throw fail('노션에서 페이지를 하나 골라 주세요. 다시 연결하면 고를 수 있어요', 'nopage');
    const d = NT.mapDb(await notion(link, 'POST', '/databases', NT.newDb(home.id)));
    if (!d) throw fail('표를 만들지 못했어요', 'api');
    return d;
  }
  async function useDb(link, d) {
    const l = { ...link, dbId: d.id, dbName: d.name, dbUrl: d.url, map: d.map, at: Date.now() };
    await set(l);
    return l;
  }
  // 연결 끊기: 폰에서 토큰을 지우고 노션 쪽 허용도 거둔다(닿지 않으면 폰에서만)
  async function off() {
    const l = await get();
    await store.del('settings', LINK); await cancel();
    if (l && l.token) { try { await fetch((await base()) + '/notion/revoke', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: l.token }) }); } catch (e) { /* 다음에 다시 연결하면 새 토큰 */ } }
  }

  // ---------- api.js 가 부르는 것 ----------
  const L = async () => { const l = await get(); if (!l || !l.token || !l.map) throw fail(LOST, 'auth', 401); return l; };
  WM.link = {
    get, start, take, listen, pending, cancel, findDbs, getDb, makeDb, useDb, off,
    health: async () => { const l = await L(); await notion(l, 'GET', '/databases/' + l.dbId); return { ok: true, notion: true }; },
    records: async (from, to) => { const l = await L(); return nt.records(l, l.map, from || '', to || ''); },
    save: async (mode, record) => { const l = await L(); return nt.save(l, l.map, { mode, record }); },
    remove: async (date) => { const l = await L(); return nt.remove(l, l.map, date); },
    restore: async (ids) => nt.restore(await L(), ids),
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
