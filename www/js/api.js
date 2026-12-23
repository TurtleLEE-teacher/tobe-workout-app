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

  WM.api = {
    APP_BASE, config, mode,
    configured: async () => !!(await mode()),
    health: via(() => WM.link.health(), () => call('GET', '/api/health')),
    goals: via(async () => [], async () => (await call('GET', '/api/goals')).goals || []),
    goalInfo: via(async () => ({ goals: [], plan: null }), async () => { const d = await call('GET', '/api/goals'); return { goals: d.goals || [], plan: d.plan || null }; }), // 목표 이름과 요일 계획(0.9.0)
    goalStep: async (changes) => { const d = await call('POST', '/api/goals/step', { changes }); return { goals: d.goals || [], plan: d.plan || null }; }, // 다음 단계: 노션 목표 표를 한 단계(0.10.0, 연결 키가 있을 때만)
    records: via((from, to) => WM.link.records(from, to), async (from, to) => (await call('GET', '/api/records?from=' + encodeURIComponent(from || '') + (to ? '&to=' + encodeURIComponent(to) : ''))).records || []),
    save: via((m, record) => WM.link.save(m, record), (m, record) => call('POST', '/api/save', { mode: m, record })),
    parse: async (body) => (await call('POST', '/api/parse', body, 58000)).result, // 글을 AI 로 읽는다(0.7.0)
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
