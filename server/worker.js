/* 운동멱살 Worker (Cloudflare Workers, ES module)
 * /api/*  : 노션 운동기록_DB 읽기 쓰기. 헤더 x-app-key 가 APP_KEY 와 같아야 한다.
 * /app/latest, /app/apk : 앱 업데이트 안내(식단멱살과 같은 모양). 공개 저장소 릴리스 app-latest 를 읽는다. 앱 키 없이 열린다.
 * 그 밖의 길: 화면 파일(index.html, css, js). tools/build.js 가 dist/worker.js 에 화면 파일과 core.js 를 문자열로 넣는다.
 * 비밀값은 모두 env 로만 받는다: APP_KEY, NOTION_TOKEN, NOTION_MAP(JSON: DB ID 3개와 속성 이름표).
 * 코드 안에는 실제 DB ID 도 실제 속성 이름도 쓰지 않는다(공개 저장소). */

// build 가 앞에 WM_CORE, WM_ASSETS 를 붙인다. 직접 열 때(시험)는 전역에서 읽는다.
const core = (typeof WM_CORE !== 'undefined') ? WM_CORE : globalThis.WM_CORE;
const ASSETS = (typeof WM_ASSETS !== 'undefined') ? WM_ASSETS : (globalThis.WM_ASSETS || {});

const NOTION_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';
const DEFAULT_TITLE_PREFIX = '\u{1F3CB}\u{1F3FC}';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 응답 도구 ----------
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-app-key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function sameKey(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(String(a || ''))), crypto.subtle.digest('SHA-256', enc.encode(String(b || '')))]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

// ---------- 노션 ----------
function getMap(env) {
  let m = env.NOTION_MAP;
  if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { m = null; } }
  if (!m || !m.dbs || !m.props || !m.props.workouts || !m.props.goals || !m.props.daily) throw new HttpError(500, 'NOTION_MAP 설정이 없거나 모양이 틀려요');
  return m;
}
async function notion(env, method, path, body) {
  if (!env.NOTION_TOKEN) throw new HttpError(500, 'NOTION_TOKEN 설정이 없어요');
  const retryMs = env.RETRY_MS !== undefined ? +env.RETRY_MS : 1000;
  const init = { method, headers: { Authorization: 'Bearer ' + env.NOTION_TOKEN, 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(NOTION_BASE + path, init);
    if (res.status === 429 && attempt < 2) { await sleep(retryMs); continue; }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { data = { message: text.slice(0, 200) }; }
    if (!res.ok) throw new HttpError(502, '노션 ' + res.status + ': ' + String((data && data.message) || '').slice(0, 200));
    return data;
  }
}
async function queryAll(env, dbId, body) {
  const out = [];
  let cursor = null;
  for (let i = 0; i < 60; i++) {
    const r = await notion(env, 'POST', '/databases/' + dbId + '/query', { ...(body || {}), page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    out.push(...(r.results || []));
    if (!r.has_more || !r.next_cursor) break;
    cursor = r.next_cursor;
  }
  return out;
}

// 노션 속성 값 읽기 (속성 종류를 보고 알아서)
function readProp(p) {
  if (!p) return null;
  switch (p.type) {
    case 'title': case 'rich_text': return (p[p.type] || []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('');
    case 'number': return p.number;
    case 'select': return p.select ? p.select.name : null;
    case 'multi_select': return (p.multi_select || []).map((o) => o.name);
    case 'status': return p.status ? p.status.name : null;
    case 'date': return p.date ? p.date.start : null;
    case 'relation': return (p.relation || []).map((r) => r.id);
    default: return null;
  }
}
const asList = (v) => Array.isArray(v) ? v : (typeof v === 'string' && v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);
const numOrNull = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

function rowToRecord(map, page) {
  const w = map.props.workouts, pr = page.properties || {};
  const start = readProp(pr[w.date]);
  const kp = start ? core.kstParts(start.length <= 10 ? start + 'T00:00:00+09:00' : start) : null;
  const detail = readProp(pr[w.detail]) || '';
  const mains = [];
  for (let i = 0; i < 5; i++) {
    const m = (w.main || [])[i];
    if (!m) continue;
    const name = readProp(pr[m.name]);
    if (!name) continue;
    mains.push({ name: Array.isArray(name) ? name[0] : name, kg: numOrNull(readProp(pr[m.kg])), sets: numOrNull(readProp(pr[m.sets])), reps: numOrNull(readProp(pr[m.reps])) });
  }
  // 세트: 지금 모양 → 옛 모양 → 메인 숫자 순서로 읽는다(core.parseDetailAll). from 으로 어디서 읽었는지 남긴다
  const pa = core.parseDetailAll(detail, mains);
  const st = w.status ? readProp(pr[w.status]) : '';
  return {
    id: page.id, pageUrl: page.url || '',
    date: kp ? kp.date : '', time: kp && start && start.length > 10 ? kp.time : '',
    status: Array.isArray(st) ? st[0] || '' : st || '',
    detail, sets: pa.sets, from: pa.from, mains,
    parts: asList(readProp(pr[w.parts])), types: asList(readProp(pr[w.types])),
    abs: numOrNull(readProp(pr[w.abs])),
    cardio: { min: numOrNull(readProp(pr[w.cardioMin])), km: numOrNull(readProp(pr[w.cardioKm])) },
    goalCount: (readProp(pr[w.goals]) || []).length,
  };
}

function dayFilter(map, from, to) {
  const dp = map.props.workouts.date, and = [];
  if (from) and.push({ property: dp, date: { on_or_after: from + 'T00:00:00+09:00' } });
  if (to) and.push({ property: dp, date: { before: core.addDays(to, 1) + 'T00:00:00+09:00' } });
  if (!and.length) return {};
  return { filter: and.length > 1 ? { and } : and[0], sorts: [{ property: dp, direction: 'ascending' }] };
}
async function findDayRow(env, map, date) {
  const rows = await queryAll(env, map.dbs.workouts, dayFilter(map, date, date));
  if (rows.length < 2) return rows.length ? rows[0] : null;
  // 같은 날 행이 둘 이상이면(완료 + 휴식 등) 완료이고 세부 기록이 있는 행을 고친다. 휴식 행을 덮어쓰지 않는다
  const done = valueOf(map, 'done', '완료');
  const score = (p) => { const r = rowToRecord(map, p); return (r.status === done ? 2 : 0) + (String(r.detail || '').trim() ? 1 : 0); };
  return rows.slice().sort((a, b) => score(b) - score(a))[0];
}
async function findDaily(env, map, date) {
  const r = await notion(env, 'POST', '/databases/' + map.dbs.daily + '/query', { filter: { property: map.props.daily.date, date: { equals: date } }, page_size: 1 });
  return (r.results || [])[0] || null;
}
async function goalIndex(env, map) {
  const rows = await queryAll(env, map.dbs.goals, {});
  const idx = new Map();
  for (const p of rows) {
    const name = readProp((p.properties || {})[map.props.goals.title]);
    if (name && !idx.has(name)) idx.set(name, p.id);
  }
  return idx;
}

// ---------- 속성 값 만들기 ----------
const text1 = (s) => [{ type: 'text', text: { content: String(s) } }];
function chunkText(s, size) {
  const out = [];
  s = String(s || '');
  let i = 0;
  while (i < s.length) {
    let end = Math.min(s.length, i + size);
    if (end < s.length) { const c = s.charCodeAt(end - 1); if (c >= 0xd800 && c <= 0xdbff) end--; }
    out.push(s.slice(i, end));
    i = end;
  }
  return out;
}
const richText = (s) => chunkText(s, 2000).slice(0, 100).map((c) => ({ type: 'text', text: { content: c } }));
const cleanOpt = (s) => String(s).replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
function selectLike(kind, value) {
  if (value === null || value === undefined || value === '') return kind === 'rich_text' ? { rich_text: [] } : kind === 'multi_select' ? { multi_select: [] } : kind === 'status' ? { status: null } : { select: null };
  const v = cleanOpt(value);
  if (kind === 'rich_text') return { rich_text: text1(v) };
  if (kind === 'title') return { title: text1(v) };
  if (kind === 'status') return { status: { name: v } };
  return { select: { name: v } };
}
const typeOf = (map, key, dflt) => (map.types && map.types[key]) || dflt;
const valueOf = (map, key, dflt) => (map.values && map.values[key] !== undefined ? map.values[key] : dflt);

function buildWorkoutProps(map, rec, goalIds, dailyIds, forPatch) {
  const w = map.props.workouts, p = {};
  const num = (v) => ({ number: v === null || v === undefined || v === '' || !isFinite(+v) ? null : +v });
  const put = (name, val, isEmpty) => { if (!name) return; if (isEmpty && !forPatch) return; p[name] = val; };
  const prefix = valueOf(map, 'titlePrefix', DEFAULT_TITLE_PREFIX);
  p[w.title] = { title: text1(prefix + rec.date) };
  p[w.date] = { date: { start: rec.date + 'T' + (rec.time || '06:15') + ':00+09:00' } };
  put(w.status, selectLike(typeOf(map, 'status', 'status'), valueOf(map, 'done', '완료')));
  const mainKind = typeOf(map, 'main', 'select');
  for (let i = 0; i < 5; i++) {
    const m = (w.main || [])[i];
    if (!m) continue;
    const r = rec.mains[i];
    put(m.name, selectLike(mainKind, r ? r.name : null), !r);
    put(m.kg, num(r ? r.kg : null), !r || r.kg === null || r.kg === undefined);
    put(m.sets, num(r ? r.sets : null), !r || r.sets === null || r.sets === undefined);
    put(m.reps, num(r ? r.reps : null), !r || r.reps === null || r.reps === undefined);
  }
  const multi = (kind, list) => (kind === 'select' ? { select: list.length ? { name: cleanOpt(list[0]) } : null } : { multi_select: list.map((x) => ({ name: cleanOpt(x) })) });
  put(w.parts, multi(typeOf(map, 'parts', 'multi_select'), rec.parts || []), !(rec.parts || []).length);
  put(w.types, multi(typeOf(map, 'types', 'multi_select'), rec.types || []), !(rec.types || []).length);
  put(w.abs, num(rec.absTotal || null), !rec.absTotal);
  const c = rec.cardio || {};
  put(w.cardioMin, num(c.min || null), !c.min);
  put(w.cardioKm, num(c.km || null), !c.km);
  put(w.detail, { rich_text: richText(rec.detail) }, !rec.detail);
  put(w.goals, { relation: (goalIds || []).map((id) => ({ id })) }, !(goalIds || []).length);
  if (dailyIds && dailyIds.length) put(w.daily, { relation: dailyIds.map((id) => ({ id })) });
  return p;
}

const LOWER_COMPOUND = /스쿼트|루마니안|레그\s*프레스|squat|romanian|leg\s*press/i;
function buildGoalProps(map, m, today) {
  const g = map.props.goals, p = {};
  const hasKg = typeof m.kg === 'number' && m.kg > 0;
  p[g.title] = { title: text1(m.name) };
  if (g.unit) p[g.unit] = selectLike(typeOf(map, 'unit', 'select'), valueOf(map, 'unit', 'volume'));
  if (m.name !== '풋살' && m.sets) {
    if (hasKg && g.weight) p[g.weight] = { number: core.round1(m.kg + (LOWER_COMPOUND.test(m.name) ? 5 : 2.5)) };
    if (g.sets) p[g.sets] = { number: m.sets };
    if (g.reps && m.reps) p[g.reps] = { number: hasKg ? m.reps : m.reps + 2 };
  }
  if (g.date) p[g.date] = { date: { start: today } };
  if (g.session) p[g.session] = selectLike(typeOf(map, 'session', 'select'), valueOf(map, 'unassigned', '미배정'));
  if (g.memo) p[g.memo] = { rich_text: text1('운동멱살 자동 등록 ' + today) };
  return p;
}

// ---------- 차이 표 ----------
const fmtSets = (sets) => (sets || []).map((s) => (s[0] ? core.fmtKg(s[0]) + 'kg×' : '맨몸×') + s[1]).join(', ');
const same = (a, b, tol) => (a === null || a === undefined || a === '') && (b === null || b === undefined || b === '') ? true : Math.abs((+a || 0) - (+b || 0)) <= (tol || 0);
const show = (v, unit) => (v === null || v === undefined || v === '' ? '없음' : String(v) + (unit || ''));
function diffRecord(row, rec) {
  const diffs = [];
  const add = (field, n, a) => diffs.push({ field, notion: n, app: a });
  for (let i = 0; i < 5; i++) {
    const n = row.mains[i] || null, a = (rec.mains || [])[i] || null;
    if ((n ? n.name : '') !== (a ? a.name : '')) add('메인 ' + (i + 1) + ' 종목', show(n && n.name), show(a && a.name));
    if (!same(n && n.kg, a && a.kg, 0.05)) add('메인 ' + (i + 1) + ' 무게', show(n && n.kg, 'kg'), show(a && a.kg, 'kg'));
    if (!same(n && n.sets, a && a.sets, 0)) add('메인 ' + (i + 1) + ' 세트', show(n && n.sets), show(a && a.sets));
    if (!same(n && n.reps, a && a.reps, 0)) add('메인 ' + (i + 1) + ' 횟수', show(n && n.reps), show(a && a.reps));
  }
  const sortJoin = (l) => (l || []).slice().sort().join(',');
  if (sortJoin(row.parts) !== sortJoin(rec.parts)) add('부위', show(row.parts.join(',')), show((rec.parts || []).join(',')));
  if (sortJoin(row.types) !== sortJoin(rec.types)) add('유형', show(row.types.join(',')), show((rec.types || []).join(',')));
  if (!same(row.abs, rec.absTotal, 0)) add('복근 횟수', show(row.abs), show(rec.absTotal || null));
  const c = rec.cardio || {};
  if (!same(row.cardio.min, c.min, 0.05)) add('유산소 시간', show(row.cardio.min, '분'), show(c.min, '분'));
  if (!same(row.cardio.km, c.km, 0.005)) add('유산소 거리', show(row.cardio.km, 'km'), show(c.km, 'km'));
  // 세부 기록은 세트로 풀어서 비교
  const nS = row.sets, aS = core.parseDetail(rec.detail || '');
  const byKey = (o) => { const m = new Map(); for (const k of Object.keys(o)) m.set(core.nz(k) || k, { name: k, sets: o[k] }); return m; };
  const nm = byKey(nS), am = byKey(aS);
  for (const key of new Set([...nm.keys(), ...am.keys()])) {
    const n = nm.get(key), a = am.get(key);
    if (JSON.stringify(n ? n.sets : null) !== JSON.stringify(a ? a.sets : null)) add('세트: ' + (a ? a.name : n.name), n ? fmtSets(n.sets) : '없음', a ? fmtSets(a.sets) : '없음');
  }
  const wantGoals = new Set((rec.mains || []).map((m) => m.name).filter(Boolean)).size;
  if (row.goalCount !== wantGoals) add('운동 목표 연결 수', String(row.goalCount), String(wantGoals));
  return diffs;
}

// ---------- 저장 ----------
function checkRecord(rec) {
  if (!rec || typeof rec !== 'object') throw new HttpError(400, 'record 가 없어요');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date || '')) throw new HttpError(400, 'record.date 모양이 틀려요');
  if (rec.time && !/^\d{2}:\d{2}$/.test(rec.time)) throw new HttpError(400, 'record.time 모양이 틀려요');
  if (!Array.isArray(rec.mains)) throw new HttpError(400, 'record.mains 가 없어요');
  if (rec.mains.length > 5) throw new HttpError(400, '메인은 5개까지');
  if (typeof rec.detail !== 'string' || rec.detail.length > 150000) throw new HttpError(400, 'record.detail 이 없거나 너무 길어요');
}
async function handleSave(env, map, body) {
  const mode = body && body.mode;
  if (mode !== 'preview' && mode !== 'commit') throw new HttpError(400, 'mode 는 preview 나 commit');
  const rec = body.record;
  checkRecord(rec);
  const row = await findDayRow(env, map, rec.date);
  if (mode === 'preview') {
    if (!row) return { ok: true, exists: false, pageUrl: '', diffs: [] };
    const r = rowToRecord(map, row);
    // 다른 루틴이 날짜만 넣어 둔 빈 행(메인도 세트도 없음)은 없는 것으로 보고 바로 채운다
    if (!r.mains.some((m) => m && m.name) && !Object.keys(r.sets || {}).length && !String(r.detail || '').trim()) return { ok: true, exists: false, emptyRow: true, pageUrl: r.pageUrl, diffs: [] };
    return { ok: true, exists: true, pageUrl: r.pageUrl, diffs: diffRecord(r, rec) };
  }
  // commit: 운동 목표 잇기(없으면 새로 만들기), Daily Task 잇기, 그날 행 만들기 또는 고치기
  const today = core.todayKST();
  const idx = await goalIndex(env, map);
  const goalIds = [], newGoals = [];
  for (const m of rec.mains) {
    if (!m || !m.name) continue;
    let id = idx.get(m.name);
    if (!id) {
      const page = await notion(env, 'POST', '/pages', { parent: { database_id: map.dbs.goals }, properties: buildGoalProps(map, m, today) });
      id = page.id; idx.set(m.name, id); newGoals.push(m.name);
    }
    if (!goalIds.includes(id)) goalIds.push(id);
  }
  const daily = await findDaily(env, map, rec.date);
  const dailyIds = daily ? [daily.id] : [];
  let page;
  if (row) page = await notion(env, 'PATCH', '/pages/' + row.id, { properties: buildWorkoutProps(map, rec, goalIds, dailyIds, true) });
  else page = await notion(env, 'POST', '/pages', { parent: { database_id: map.dbs.workouts }, properties: buildWorkoutProps(map, rec, goalIds, dailyIds, false) });
  return { ok: true, pageUrl: page.url || '', created: !row, newGoals };
}

// ---------- 길 ----------
async function handleApi(request, env, url) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (!env.APP_KEY) return json({ ok: false, error: 'APP_KEY 설정이 없어요' }, 500);
  if (!(await sameKey(request.headers.get('x-app-key'), env.APP_KEY))) return json({ ok: false, error: '앱 키가 틀려요' }, 401);
  const path = url.pathname;
  try {
    if (path === '/api/health' && request.method === 'GET') {
      let ok = false;
      try { const map = getMap(env); await notion(env, 'GET', '/databases/' + map.dbs.workouts); ok = true; } catch (e) { ok = false; }
      return json({ ok: true, notion: ok });
    }
    if (path === '/api/goals' && request.method === 'GET') {
      const map = getMap(env);
      const idx = await goalIndex(env, map);
      return json({ ok: true, goals: [...idx.keys()] });
    }
    if (path === '/api/records' && request.method === 'GET') {
      const map = getMap(env);
      const from = url.searchParams.get('from') || '', to = url.searchParams.get('to') || '';
      if ((from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (to && !/^\d{4}-\d{2}-\d{2}$/.test(to))) throw new HttpError(400, 'from, to 는 YYYY-MM-DD');
      const rows = await queryAll(env, map.dbs.workouts, dayFilter(map, from, to));
      // 같은 날 행이 둘 이상이면 하나로 합친다(헬스장 + 풋살, 완료 + 휴식). 폰은 하루 1개만 두기 때문이다
      const recs = rows.map((p) => rowToRecord(map, p)).filter((r) => r.date).map((r) => ({ date: r.date, time: r.time, status: r.status, detail: r.detail, sets: r.sets, from: r.from, mains: r.mains, parts: r.parts, types: r.types, abs: r.abs, cardio: r.cardio, pageUrl: r.pageUrl }));
      const records = core.mergeDayRecords(recs);
      return json({ ok: true, records });
    }
    if (path === '/api/save' && request.method === 'POST') {
      const map = getMap(env);
      let body;
      try { body = await request.json(); } catch (e) { throw new HttpError(400, '몸통이 JSON 이 아니에요'); }
      return json(await handleSave(env, map, body));
    }
    return json({ ok: false, error: '없는 길' }, 404);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return json({ ok: false, error: e instanceof HttpError ? e.message : '서버 오류' }, status);
  }
}

// ---------- 앱 업데이트 안내 ----------
// 안드로이드 빌드가 공개 저장소 릴리스 app-latest 에 APK 를 올린다(제목 「… (1.0.N)」, 본문 첫 줄 「새 소식: …」).
// APK 로 설치한 앱은 /app/latest 의 versionCode 를 자기 빌드 번호와 비교해 홈에 「새 버전」 카드를 띄우고, 업데이트를 누르면 /app/apk 로 받는다.
const REPO = 'TurtleLEE-teacher/tobe-workout-app';
const RELEASE_API = 'https://api.github.com/repos/' + REPO + '/releases/tags/app-latest';
const APK_URL = 'https://github.com/' + REPO + '/releases/download/app-latest/workout-mugsal.apk';
let latestMemo = null;
function parseRelease(r) {
  const m = /\(1\.0\.(\d+)\)/.exec(String((r && r.name) || ''));
  if (!m) return null;
  const vc = +m[1];
  const apk = (r.assets || []).find((a) => /\.apk$/.test(a.name || ''));
  const first = String(r.body || '').split('\n')[0].trim();
  const notes = /^새 소식:/.test(first) ? first.replace(/^새 소식:\s*/, '').slice(0, 200) : '';
  return { ok: true, versionCode: vc, versionName: '1.0.' + vc, size: apk ? apk.size || 0 : 0, notes, at: r.published_at || '' };
}
async function appLatest() {
  const now = Date.now();
  if (latestMemo && now - latestMemo.at < 5 * 60e3) return latestMemo.body;
  let res;
  try { res = await fetch(RELEASE_API, { headers: { 'User-Agent': 'workout-mugsal', Accept: 'application/vnd.github+json' }, cf: { cacheTtl: 300, cacheEverything: true } }); }
  catch (e) { throw new HttpError(502, '릴리스에 닿지 않았어요'); }
  if (!res.ok) throw new HttpError(502, '릴리스를 읽지 못했어요 (' + res.status + ')');
  const body = parseRelease(await res.json());
  if (!body) throw new HttpError(502, '릴리스 버전을 읽지 못했어요');
  latestMemo = { at: now, body };
  return body;
}
async function handleApp(request, url) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (url.pathname === '/app/apk') return new Response(null, { status: 302, headers: { Location: APK_URL, 'Cache-Control': 'no-store', ...CORS } });
  if (url.pathname === '/app/latest') {
    try { return json(await appLatest()); }
    catch (e) { return json({ ok: false, error: e instanceof HttpError ? e.message : '서버 오류' }, e instanceof HttpError ? e.status : 500); }
  }
  return json({ ok: false, error: '없는 길' }, 404);
}

function serveStatic(url) {
  let p = url.pathname;
  if (p === '/') p = '/index.html';
  if (p === '/privacy') p = '/privacy.html';
  const a = ASSETS[p];
  if (!a) return new Response('없는 파일', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (a.b64) {
    const bin = atob(a.b64), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return new Response(buf, { status: 200, headers: { 'Content-Type': a.type, 'Cache-Control': 'public, max-age=604800' } });
  }
  return new Response(a.body, { status: 200, headers: { 'Content-Type': a.type, 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return handleApi(request, env || {}, url);
    if (url.pathname.startsWith('/app/')) return handleApp(request, url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('허용하지 않는 방식', { status: 405 });
    return serveStatic(url);
  },
};
