/* 운동멱살 api.js: Worker(/api/*) 부르기. 앱 키는 헤더 x-app-key 로만 보낸다. */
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
  async function configured() {
    const c = await config();
    if (!c.key) return false;
    if (!c.base && root.location && root.location.protocol === 'file:') return false;
    return true;
  }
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
    APP_BASE,
    configured,
    health: () => call('GET', '/api/health'),
    goals: async () => (await call('GET', '/api/goals')).goals || [],
    records: async (from, to) => (await call('GET', '/api/records?from=' + encodeURIComponent(from || '') + (to ? '&to=' + encodeURIComponent(to) : ''))).records || [],
    save: (mode, record) => call('POST', '/api/save', { mode, record }),
    parse: async (body) => (await call('POST', '/api/parse', body, 58000)).result, // 글을 AI 로 읽는다(0.7.0)
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
