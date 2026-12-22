/* 시험용 가짜 노션. fetch 를 대신해서 /v1/databases/:id/query, GET /databases/:id, POST /pages, PATCH /pages/:id 만 흉내 낸다.
 * 실제 노션과 같은 응답 모양(속성 값에 type, plain_text)으로 돌려준다. 가짜 NOTION_MAP 의 DB ID 로만 동작한다. */
'use strict';

function toResponseProp(v) {
  if (v === null || v === undefined) return { type: 'rich_text', rich_text: [] };
  if ('title' in v) return { type: 'title', title: (v.title || []).map((t) => ({ type: 'text', text: t.text, plain_text: t.text.content })) };
  if ('rich_text' in v) return { type: 'rich_text', rich_text: (v.rich_text || []).map((t) => ({ type: 'text', text: t.text, plain_text: t.text.content })) };
  if ('number' in v) return { type: 'number', number: v.number };
  if ('select' in v) return { type: 'select', select: v.select ? { name: v.select.name } : null };
  if ('multi_select' in v) return { type: 'multi_select', multi_select: (v.multi_select || []).map((o) => ({ name: o.name })) };
  if ('status' in v) return { type: 'status', status: v.status ? { name: v.status.name } : null };
  if ('date' in v) return { type: 'date', date: v.date ? { start: v.date.start } : null };
  if ('relation' in v) return { type: 'relation', relation: (v.relation || []).map((r) => ({ id: r.id })) };
  throw new Error('가짜 노션이 모르는 속성 값: ' + JSON.stringify(v).slice(0, 80));
}

function createFakeNotion(dbIds) {
  const pages = new Map();
  const calls = [];
  const state = { n: 0, rateLimit: 0, failAll: 0 };
  const known = new Set(Object.values(dbIds));
  const uid = (c) => (c + (++state.n).toString(16)).padStart(32, '0'); // 진짜 노션처럼 32자리(웹 중계가 모양을 본다)
  const dbs = new Map(), tops = []; // 사용자 표(0.8.0): 앱이 만든 데이터베이스와 맨 위 페이지
  const res = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } });

  function addPage(db, props) {
    const id = uid('a');
    const properties = {};
    for (const k of Object.keys(props || {})) properties[k] = toResponseProp(props[k]);
    const page = { object: 'page', id, url: 'https://www.notion.so/' + id, parent: { database_id: db }, properties };
    pages.set(id, page);
    return page;
  }
  const dateMs = (s) => Date.parse(s.length <= 10 ? s + 'T00:00:00Z' : s);
  function test(page, f) {
    if (f.and) return f.and.every((x) => test(page, x));
    const p = page.properties[f.property];
    if (f.date) {
      const start = p && p.date ? p.date.start : null;
      if (!start) return false;
      if (f.date.equals) return start.slice(0, 10) === f.date.equals.slice(0, 10);
      if (f.date.on_or_after) return dateMs(start) >= dateMs(f.date.on_or_after);
      if (f.date.before) return dateMs(start) < dateMs(f.date.before);
    }
    return true;
  }

  async function fetchFake(url, init) {
    init = init || {};
    const u = new URL(url);
    if (u.host !== 'api.notion.com') throw new Error('가짜 노션: 모르는 주소 ' + u.host);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const path = u.pathname.replace(/^\/v1/, '');
    calls.push({ method: init.method || 'GET', path, body, headers: init.headers });
    if (state.rateLimit > 0) { state.rateLimit--; return res({ message: 'rate limited' }, 429); }
    if (state.failAll > 0) return res({ message: 'boom' }, 500);
    let m;
    if ((m = /^\/databases\/([^/]+)$/.exec(path)) && init.method === 'GET') return dbs.has(m[1]) ? res(dbs.get(m[1])) : known.has(m[1]) ? res({ object: 'database', id: m[1] }) : res({ message: 'not found' }, 404);
    if ((m = /^\/databases\/([^/]+)\/query$/.exec(path)) && init.method === 'POST') {
      if (!known.has(m[1])) return res({ message: 'not found' }, 404);
      let rows = [...pages.values()].filter((p) => p.parent.database_id === m[1] && !p.archived);
      if (body.filter) rows = rows.filter((p) => test(p, body.filter));
      if (body.sorts && body.sorts[0]) {
        const k = body.sorts[0].property;
        rows.sort((a, b) => String(((a.properties[k] || {}).date || {}).start || '').localeCompare(String(((b.properties[k] || {}).date || {}).start || '')));
      }
      const size = body.page_size || 100, from = body.start_cursor ? +body.start_cursor : 0;
      const slice = rows.slice(from, from + size);
      const more = from + size < rows.length;
      return res({ object: 'list', results: slice, has_more: more, next_cursor: more ? String(from + size) : null });
    }
    if (path === '/search' && init.method === 'POST') {
      const list = body.filter.value === 'database' ? [...dbs.values()] : tops;
      return res({ object: 'list', results: list, has_more: false, next_cursor: null });
    }
    if (path === '/databases' && init.method === 'POST') {
      const id = uid('d'), properties = {};
      for (const k of Object.keys(body.properties)) { const type = Object.keys(body.properties[k])[0]; properties[k] = { id: k, name: k, type, [type]: body.properties[k][type] }; }
      const db = { object: 'database', id, url: 'https://www.notion.so/' + id, title: body.title.map((t) => ({ plain_text: t.text.content })), parent: body.parent, properties };
      dbs.set(id, db); known.add(id);
      return res(db);
    }
    if (path === '/pages' && init.method === 'POST' && !body.parent.database_id) {
      if (body.parent.workspace && state.noTop) return res({ message: 'no workspace level' }, 400);
      const page = { object: 'page', id: uid('b'), parent: body.parent, properties: { title: { type: 'title', title: body.properties.title.title.map((t) => ({ plain_text: t.text.content })) } } };
      tops.push(page);
      return res(page);
    }
    if (path === '/pages' && init.method === 'POST') {
      if (!known.has(body.parent.database_id)) return res({ message: 'bad parent' }, 400);
      return res(addPage(body.parent.database_id, body.properties));
    }
    if ((m = /^\/pages\/([^/]+)$/.exec(path)) && init.method === 'PATCH') {
      const page = pages.get(m[1]);
      if (!page) return res({ message: 'not found' }, 404);
      if (body.archived !== undefined) page.archived = body.archived;
      for (const k of Object.keys(body.properties || {})) page.properties[k] = toResponseProp(body.properties[k]);
      return res(page);
    }
    return res({ message: 'unknown route ' + path }, 404);
  }
  return { fetch: fetchFake, pages, calls, state, addPage, dbs, tops };
}

module.exports = { createFakeNotion };
