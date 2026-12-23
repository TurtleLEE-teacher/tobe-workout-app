/* 운동멱살 api.js: 노션 기록 읽고 쓰기의 앞문. 연결 방식(mode)에 따라 길이 다르다.
 * key: 운영자 연결 키. Worker(/api/*)를 부르고 키는 헤더 x-app-key 로만 보낸다. AI 읽기도 이쪽만 된다
 * token: 「노션으로 연결」을 누른 사용자. link.js 가 폰에서 노션을 바로 부른다(서버에 기록을 보내지 않는다) */
(function (root) {
  const WM = root.WM = root.WM || {};
  const TIMEOUT_MS = 25000;
  // 안드로이드 앱은 화면 파일이 폰 안(https://localhost)에 있어 /api 가 서버로 가지 않는다. 주소를 비워 두면 이 서버를 쓴다
  const APP_BASE = 'https://workout-mugsal.ahfifa88.workers.dev';
  const isNative = () => { const C = root.Capacitor; return !!(C && C.isNativePlatform && C.isNativePlatform()); };

  function fail(msg, code, status) { const e = new Error(msg); e.code = code || 'api'; e.status = status || 0; return e; }

  async function config() {
    const key = await WM.store.getSetting('appKey', '');
    let base = String(await WM.store.getSetting('apiBase', '') || '').trim().replace(/\/+$/, '');
    if (!base && isNative()) base = APP_BASE;
    return { key, base };
  }
  async function mode() {
    const c = await config();
    if (c.key && (c.base || !(root.location && root.location.protocol === 'file:'))) return 'key';
    const l = await WM.store.getSetting('notionLink', null);
    return l && l.token && l.dbId ? 'token' : '';
  }
  // 토큰 연결이면 link.js, 아니면 서버
  const via = (own, server) => async (...a) => ((await mode()) === 'token' ? own(...a) : server(...a));
  async function call(method, path, body, ms) {
    const c = await config();
    if (!c.key) throw fail('앱 키를 설정에 넣어 주세요', 'nokey');
    if (!c.base && root.location && root.location.protocol === 'file:') throw fail('서버 주소를 설정에 넣어 주세요', 'nobase');
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), ms || TIMEOUT_MS) : null;
    let res;
    try {
      res = await fetch(c.base + path, {
        method,
        headers: { 'x-app-key': c.key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctl ? ctl.signal : undefined,
      });
    } catch (e) { throw fail('서버에 닿지 않았어요', 'net'); }
    finally { if (timer) clearTimeout(timer); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (res.status === 401) throw fail('앱 키가 틀려요', 'auth', 401);
    if (!res.ok || !data || data.ok === false) throw fail((data && data.error) || ('서버 오류 ' + res.status), 'api', res.status);
    return data;
  }

  // 글, 사진을 AI 로 읽는다(0.7.0). 0.11.0: 서버가 어디까지 했는지 한 줄씩 보내면 on(단계, 값)으로 알린다. ctl.stop() 이면 멈춘다
  //   send(보낸 %), sent, got, see(사진 글자), fill(종목), again(다른 AI 로 다시)
  const whole = async (body) => (await call('POST', '/api/parse', body, 58000)).result;
  async function parse(body, on, ctl) {
    if (!on || typeof XMLHttpRequest === 'undefined') return whole(body);
    const c = await config();
    if (!c.key) throw fail('앱 키를 설정에 넣어 주세요', 'nokey');
    try { return await live(c, body, on, ctl || {}); } catch (e) {
      if (e.code !== 'cut') throw e;
      on('again', {}); return whole(body); // 흘려 받다가 끊기면 한 번에 받는 길로 다시
    }
  }
  function live(c, body, on, ctl) {
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      let at = 0, last = Date.now(), got = false, end = false, tm = null;
      const fin = (f, v) => { if (end) return; end = true; clearInterval(tm); ctl.stop = null; f(v); };
      const nd = () => /ndjson/.test(x.getResponseHeader('Content-Type') || '');
      const read = () => {
        const t = x.responseText || ''; let i;
        while (!end && (i = t.indexOf('\n', at)) >= 0) {
          const s = t.slice(at, i).trim(); at = i + 1;
          let m = null; try { m = s ? JSON.parse(s) : null; } catch (e) { m = null; }
          if (!m) continue;
          got = true;
          if (m.s === 'done') fin(ok, m.result);
          else if (m.s === 'fail') fin(no, fail(m.error || 'AI 가 대답하지 않았어요', 'api', m.status));
          else if (m.s !== 'tick') on(m.s, m);
        }
      };
      tm = setInterval(() => { if (Date.now() - last > (got ? 25000 : 60000)) { fin(no, fail('서버에 닿지 않았어요', 'net')); x.abort(); } }, 1000);
      x.open('POST', c.base + '/api/parse');
      x.setRequestHeader('x-app-key', c.key); x.setRequestHeader('Content-Type', 'application/json');
      if (x.upload) {
        x.upload.onprogress = (e) => { last = Date.now(); if (e.lengthComputable && e.total) on('send', { p: Math.min(100, Math.round((e.loaded / e.total) * 100)) }); };
        x.upload.onload = () => { last = Date.now(); on('sent', {}); };
      }
      x.onprogress = () => { last = Date.now(); if (x.status === 200 && nd()) read(); };
      x.onload = () => {
        if (x.status === 200 && nd()) { read(); fin(no, fail('읽던 중에 끊겼어요', 'cut')); return; }
        let d = null; try { d = JSON.parse(x.responseText); } catch (e) { d = null; }
        if (x.status === 401) fin(no, fail('앱 키가 틀려요', 'auth', 401));
        else if (x.status !== 200 || !d || d.ok === false) fin(no, fail((d && d.error) || '서버 오류 ' + x.status, 'api', x.status));
        else fin(ok, d.result);
      };
      x.onerror = () => fin(no, got ? fail('읽던 중에 끊겼어요', 'cut') : fail('서버에 닿지 않았어요', 'net'));
      ctl.stop = () => { fin(no, fail('그만뒀어요', 'stop')); x.abort(); };
      x.send(JSON.stringify({ ...body, live: 1 }));
    });
  }

  WM.api = {
    APP_BASE, config, mode,
    configured: async () => !!(await mode()),
    health: via(() => WM.link.health(), () => call('GET', '/api/health')),
    goals: via(async () => [], async () => (await call('GET', '/api/goals')).goals || []),
    goalInfo: via(async () => ({ goals: [], plan: null }), async () => { const d = await call('GET', '/api/goals'); return { goals: d.goals || [], plan: d.plan || null }; }), // 목표 이름과 요일 계획(0.9.0)
    goalStep: async (changes) => { const d = await call('POST', '/api/goals/step', { changes }); return { goals: d.goals || [], plan: d.plan || null }; }, // 다음 단계: 노션 목표 표를 한 단계(0.10.0, 연결 키가 있을 때만)
    records: via((from, to) => WM.link.records(from, to), async (from, to) => (await call('GET', '/api/records?from=' + encodeURIComponent(from || '') + (to ? '&to=' + encodeURIComponent(to) : ''))).records || []),
    save: via((m, record) => WM.link.save(m, record), (m, record) => call('POST', '/api/save', { mode: m, record })),
    parse,
    bodyPhoto: async (photos) => (await call('POST', '/api/body-photo', { photos }, 58000)).result, // 인바디 사진(0.12.0, 연결 키가 있을 때만)
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
