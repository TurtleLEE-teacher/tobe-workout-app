/* 운동멱살 store.js: 폰 안 저장(IndexedDB). IndexedDB 가 없으면 localStorage 로 대신한다.
 * workouts(날짜 키, 하루 1개), aliases(헤비 이름 > 목표 이름), parts(이름 > 부위), outbox(노션에 못 보낸 날짜),
 * settings(appKey, apiBase 등), compares(날짜별 대조 결과) */
(function (root) {
  const WM = root.WM = root.WM || {};
  const DBN = 'workout-mugsal', VER = 1;
  const KEYS = { workouts: 'date', aliases: 'key', parts: 'key', outbox: 'date', settings: 'key', compares: 'date' };
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      try {
        if (typeof indexedDB === 'undefined') return resolve(null);
        const req = indexedDB.open(DBN, VER);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const s of Object.keys(KEYS)) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: KEYS[s] });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return dbp;
  }
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 가득 참 */ } },
  };
  const lsKey = (store) => 'wm_' + store;

  async function all(store) {
    const db = await open();
    if (!db) return LS.get(lsKey(store), []);
    return new Promise((res) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
  }
  async function get(store, key) {
    const db = await open();
    if (!db) return LS.get(lsKey(store), []).find((x) => x[KEYS[store]] === key) || null;
    return new Promise((res) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
  }
  async function put(store, obj) {
    const db = await open();
    if (!db) {
      const a = LS.get(lsKey(store), []); const k = KEYS[store];
      const i = a.findIndex((x) => x[k] === obj[k]);
      if (i >= 0) a[i] = obj; else a.push(obj);
      LS.set(lsKey(store), a); return;
    }
    return new Promise((res) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(obj); t.oncomplete = () => res(); t.onerror = () => res(); });
  }
  async function del(store, key) {
    const db = await open();
    if (!db) { const k = KEYS[store]; LS.set(lsKey(store), LS.get(lsKey(store), []).filter((x) => x[k] !== key)); return; }
    return new Promise((res) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = () => res(); t.onerror = () => res(); });
  }
  async function clear(store) {
    const db = await open();
    if (!db) { LS.set(lsKey(store), []); return; }
    return new Promise((res) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).clear(); t.oncomplete = () => res(); t.onerror = () => res(); });
  }

  // 설정과 사전 도우미
  async function getSetting(key, dflt) { const r = await get('settings', key); return r && r.value !== undefined ? r.value : dflt; }
  async function setSetting(key, value) { return put('settings', { key, value }); }
  async function dict(store) { const o = {}; for (const r of await all(store)) o[r.key] = r.value; return o; }
  async function setDict(store, key, value) { return put(store, { key, value }); }

  WM.store = { open, all, get, put, del, clear, getSetting, setSetting, dict, setDict };
})(typeof globalThis !== 'undefined' ? globalThis : this);
