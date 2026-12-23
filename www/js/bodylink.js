/* 운동멱살 bodylink.js(0.12.0): 체중, 체성분을 식단멱살과 같이 본다.
 * 식단멱살과 같은 구글 계정으로 로그인하고 동의하면 체중, 체성분만 읽고 쓰는 열쇠를 받는다. 식단 기록이나 구독은 이 열쇠로 못 본다.
 * 열쇠와 못 보낸 날 목록은 이 폰에만 둔다(백업 파일에 넣지 않는다). 기록은 폰 것이 먼저고, 닿지 않으면 다음에 보낸다.
 * READY: 식단멱살 서버에 길(/api/body)을 2026-12-23 에 올려 true. false 로 바꾸면 화면에 보이지 않고 아무것도 보내지 않는다.
 * 지금은 운영자 폰(연결 키)과 운영자 계정만 된다. 모두에게 여는 날은 body.js 의 OPEN_DAY 와 식단멱살 서버 설정 body_link_open 으로 정한다(처리방침을 먼저 고치고 7일 전에 알린다) */
(function (root) {
  const WM = root.WM = root.WM || {};
  const BASE = 'https://diet-ai-macro.ahfifa88.workers.dev';
  const LINK = 'bodyLink', DIRTY = 'bodyDirty', PEND = 'bodyPend', PEND_MS = 10 * 60e3;
  const LOST = '식단멱살 연결이 끊겼어요. 다시 연결해 주세요';
  const KEEP = ['fat', 'muscle', 'bmr', 'visceral', 'score'];
  function fail(msg, code) { const e = new Error(msg); e.code = code || 'api'; return e; }
  const dayStart = (d) => Date.parse(d + 'T00:00:00+09:00');

  // 서버에서 온 하루를 폰 기록에 맞춘다. 서버에 없는 값은 폰 것을 지킨다
  function merge(old, it) {
    const w = { ...(old || {}), date: it.day, kg: it.kg, by: it.by };
    for (const k of KEEP) { const v = it[k] || (old && old[k]) || null; if (v !== null || k === 'fat' || k === 'muscle') w[k] = v; else delete w[k]; }
    delete w.photo;
    return w;
  }
  const toChange = (w, u) => ({ day: w.date, updated: u, kg: w.kg, fat: w.fat || null, muscle: w.muscle || null, bmr: w.bmr || null, visceral: w.visceral || null, score: w.score || null, photo: !!w.photo });

  function create(o) {
    const store = o.store, now = o.now || (() => Date.now());
    const web = (...a) => (o.fetch || root.fetch)(...a);
    const get = () => store.getSetting(LINK, null);
    const linked = async () => { const l = await get(); return !!(l && l.token); };
    async function call(token, path, body) {
      let r;
      try { r = await web(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) }); }
      catch (e) { throw fail('식단멱살 서버에 닿지 않았어요', 'net'); }
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) throw fail(LOST, 'auth');
      if (!r.ok || !j.ok) throw fail(j.error || '식단멱살 서버 오류 ' + r.status);
      return j;
    }
    // 고치거나 지운 날을 적어 둔다. 연결하지 않았으면 적지 않는다
    async function mark(date, del) {
      if (!(await get())) return;
      const d = await store.getSetting(DIRTY, {});
      d[date] = { u: now(), d: del ? 1 : 0 };
      await store.setSetting(DIRTY, d);
    }
    // 처음 연결할 때: 폰 기록을 모두 보낼 목록에 넣는다. 같은 날이 식단멱살에도 있으면 그쪽이 이기게 그날 0시로 적는다
    async function markAll(weights) {
      const d = await store.getSetting(DIRTY, {}); // 끊긴 동안 고치거나 지운 날은 그대로 보낸다
      for (const w of weights) if (!d[w.date]) d[w.date] = { u: dayStart(w.date), d: 0 };
      await store.setSetting(DIRTY, d);
    }
    let run = null;
    function sync(io) { if (!run) run = once(io).finally(() => { run = null; }); return run; }
    // io.get() 폰 기록 목록, io.set(목록) 저장. 바뀐 날 수를 돌려준다
    async function once(io) {
      let n = 0;
      for (let i = 0; i < 30; i++) {
        const l = await get();
        if (!l || !l.token) return n;
        const dirty = await store.getSetting(DIRTY, {}), byDay = new Map(io.get().map((w) => [w.date, w]));
        const days = Object.keys(dirty).sort().slice(0, 300);
        const changes = days.map((d) => (dirty[d].d || !byDay.get(d) ? { day: d, deleted: true, updated: dirty[d].u } : toChange(byDay.get(d), dirty[d].u)));
        let j;
        try { j = await call(l.token, '/api/body', { since: l.since || 0, changes }); }
        catch (e) { if (e.code === 'auth') await store.setSetting(LINK, { ...l, token: '', lost: true }); throw e; }
        const cur = await get();
        if (!cur || cur.token !== l.token) return n; // 그 사이 끊거나 다시 연결했다
        const left = await store.getSetting(DIRTY, {});
        for (const d of days) if (left[d] && left[d].u === dirty[d].u) delete left[d]; // 보내는 사이 또 고친 날은 남는다
        await store.setSetting(DIRTY, left);
        const list = new Map(io.get().map((w) => [w.date, w]));
        let ch = 0;
        for (const it of j.items || []) {
          if (left[it.day]) continue;
          const old = list.get(it.day);
          if (it.deleted) { if (old) { list.delete(it.day); ch++; } continue; }
          if (!(it.kg > 0)) continue;
          const w = merge(old, it);
          if (JSON.stringify(w) !== JSON.stringify(old)) { list.set(it.day, w); if (!old || ['kg'].concat(KEEP).some((k) => (old[k] || 0) !== (w[k] || 0))) ch++; }
        }
        await io.set([...list.values()].sort((a, b) => (a.date < b.date ? -1 : 1)));
        n += ch;
        await store.setSetting(LINK, { ...cur, since: j.next, at: now(), diet: j.diet });
        if (!j.more && !Object.keys(left).length) return n;
      }
      return n;
    }

    // ---------- 로그인 ----------
    const rid = () => Array.from(root.crypto.getRandomValues(new Uint8Array(24)), (x) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[x % 62]).join('');
    // 누르는 순간에 불러야 웹에서 새 창이 막히지 않는다. 주소를 바로 돌려주고 번호는 뒤에서 적는다
    function begin(native) { const n = rid(); return { n, saved: store.setSetting(PEND, { n, at: now() }), url: BASE + '/auth/start?app=workout&m=' + (native ? 'app' : 'web') + '&n=' + n }; }
    // 로그인이 끝났는지 한 번 묻는다: 끝났으면 연결 정보, 아직이면 null, 시간이 지났으면 오류
    async function check(n, weights) {
      const p = await store.getSetting(PEND, null);
      if (!p || p.n !== n) throw fail('연결을 그만뒀어요', 'stop');
      if (now() - p.at > PEND_MS) { await store.del('settings', PEND); throw fail('로그인 시간이 지났어요. 다시 눌러 주세요', 'late'); }
      let j; try { j = await (await web(BASE + '/auth/poll?n=' + n)).json(); } catch (e) { return null; }
      if (!j || !j.ok || j.kind !== 'body' || !j.token) return null;
      await store.del('settings', PEND);
      await markAll(weights);
      const l = { token: j.token, who: j.who || '', since: 0, at: 0, diet: null };
      await store.setSetting(LINK, l);
      return l;
    }
    const cancel = () => store.del('settings', PEND);
    const pending = async () => { const p = await store.getSetting(PEND, null); return p && now() - p.at < PEND_MS ? p.n : null; };
    // 끊기: 서버에서 이 폰의 열쇠를 없애고 폰에서도 지운다. 기록은 두 곳에 그대로 남는다. 닿지 않으면 폰에서만 지우고 false
    async function off() {
      const l = await get();
      await store.del('settings', LINK); await store.del('settings', DIRTY); await cancel();
      if (!l || !l.token) return true;
      try { await call(l.token, '/api/body/off'); return true; } catch (e) { return e.code === 'auth'; }
    }
    return { get, linked, mark, markAll, sync, begin, check, cancel, pending, off };
  }
  WM.bodylink = { READY: true, create, merge, ...(WM.store ? create({ store: WM.store }) : {}) };
  if (typeof module !== 'undefined' && module.exports) module.exports = WM.bodylink;
})(typeof globalThis !== 'undefined' ? globalThis : this);
