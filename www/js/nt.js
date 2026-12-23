/* 운동멱살 nt.js(0.8.0): 노션 운동 기록 표를 읽고 쓰는 부분. 서버(worker.js)와 폰(link.js)이 같은 코드를 쓴다.
 * create(core, notion, fail): notion(env, method, path, body) 로 노션에 묻고 결과를 앱 기록으로 바꾼다. 어디로 어떻게 보내는지는 부르는 쪽이 정한다.
 *   서버: 운영자 표(NOTION_MAP 이름표, 운동 목표와 하루 할 일까지 잇는다)
 *   폰:   「노션으로 연결」을 누른 사용자 표(노션 템플릿 「운동 기록」과 같은 속성). 이름표는 mapDb 가 표를 보고 만든다
 * box: 로그인 결과를 그 폰만 풀 수 있게 잠그고 푼다(ECDH P-256, HKDF, AES-GCM). 서버는 잠그기만 하고 남기지 않는다
 * 실제 DB ID 와 운영자 표의 속성 이름은 쓰지 않는다(공개 저장소) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.WM = root.WM || {}; root.WM.nt = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DEFAULT_TITLE_PREFIX = '\u{1F3CB}\u{1F3FC}';

  // 노션 행의 지문(0.11.0). 폰이 마지막으로 본 노션과 지금 노션이 같은지 견줄 때만 쓴다
  function sigOf(r) {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : Math.round(+v * 100) / 100), c = r.cardio || {};
    const s = JSON.stringify([r.date, r.time || '', (r.mains || []).map((m) => [m.name, n(m.kg), n(m.sets), n(m.reps)]), (r.parts || []).slice().sort(), (r.types || []).slice().sort(), n(r.abs), n(c.min), n(c.km), r.detail || '', r.memo || '']);
    let a = 0x811c9dc5, b = 0x1000193;
    for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 0x01000193); b = Math.imul(b + x, 0x85ebca6b) ^ (b >>> 13); }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36);
  }

  function create(core, notion, fail) {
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
        memo: (w.memo && readProp(pr[w.memo])) || '',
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
      if (!map.dbs.daily) return null;
      const r = await notion(env, 'POST', '/databases/' + map.dbs.daily + '/query', { filter: { property: map.props.daily.date, date: { equals: date } }, page_size: 1 });
      return (r.results || [])[0] || null;
    }
    async function goalIndex(env, map, rowsIn) {
      if (!map.dbs.goals) return null; // 목표 표가 없는 사용자 표
      const rows = rowsIn || await queryAll(env, map.dbs.goals, {});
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
      // 사용자 표(own)는 템플릿과 같은 모양으로 쓴다: 제목 「12월 22일 운동」, 시각을 모르면 날짜만, 메모는 따로
      const own = !!valueOf(map, 'own', false);
      if (w.title && !(own && forPatch)) p[w.title] = { title: text1(own ? dayTitle(rec.date) : prefix + rec.date) }; // 고칠 때는 사용자가 바꾼 제목을 지킨다
      p[w.date] = { date: { start: own && !rec.time ? rec.date : rec.date + 'T' + (rec.time || '06:15') + ':00+09:00' } };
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
      const detail = w.memo ? noMemo(rec.detail) : rec.detail;
      put(w.detail, { rich_text: richText(detail) }, !detail);
      if (w.exs || w.setCount || w.volume) {
        const sets = core.parseDetail(rec.detail || ''), names = Object.keys(sets), all = names.reduce((a, n) => a.concat(sets[n]), []);
        const vol = Math.round(all.reduce((a, s) => a + (s[0] || 0) * (s[1] || 0), 0));
        put(w.exs, { rich_text: richText(names.join(', ')) }, !names.length);
        put(w.setCount, num(all.length || null), !all.length);
        put(w.volume, num(vol || null), !vol);
      }
      if (w.memo) put(w.memo, { rich_text: richText(rec.note || '') }, !rec.note);
      put(w.goals, { relation: (goalIds || []).map((id) => ({ id })) }, !(goalIds || []).length);
      if (dailyIds && dailyIds.length) put(w.daily, { relation: dailyIds.map((id) => ({ id })) });
      return p;
    }

    const dayTitle = (d) => (+d.slice(5, 7)) + '월 ' + (+d.slice(8, 10)) + '일 운동';
    // 메모 속성이 따로 있으면 세부 기록에서 메모 줄(◦)을 뺀다
    const noMemo = (s) => String(s || '').split('\n').filter((l) => !/^◦/.test(l)).join('\n');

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
    function diffRecord(map, row, rec) {
      const w = map.props.workouts; // 표에 없는 속성은 견주지 않는다
      const diffs = [];
      const add = (field, n, a) => diffs.push({ field, notion: n, app: a });
      if ((w.main || []).length) for (let i = 0; i < 5; i++) {
        const n = row.mains[i] || null, a = (rec.mains || [])[i] || null;
        if ((n ? n.name : '') !== (a ? a.name : '')) add('메인 ' + (i + 1) + ' 종목', show(n && n.name), show(a && a.name));
        if (!same(n && n.kg, a && a.kg, 0.05)) add('메인 ' + (i + 1) + ' 무게', show(n && n.kg, 'kg'), show(a && a.kg, 'kg'));
        if (!same(n && n.sets, a && a.sets, 0)) add('메인 ' + (i + 1) + ' 세트', show(n && n.sets), show(a && a.sets));
        if (!same(n && n.reps, a && a.reps, 0)) add('메인 ' + (i + 1) + ' 횟수', show(n && n.reps), show(a && a.reps));
      }
      const sortJoin = (l) => (l || []).slice().sort().join(',');
      if (w.parts && sortJoin(row.parts) !== sortJoin(rec.parts)) add('부위', show(row.parts.join(',')), show((rec.parts || []).join(',')));
      if (w.types && sortJoin(row.types) !== sortJoin(rec.types)) add('유형', show(row.types.join(',')), show((rec.types || []).join(',')));
      if (w.abs && !same(row.abs, rec.absTotal, 0)) add('복근 횟수', show(row.abs), show(rec.absTotal || null));
      const c = rec.cardio || {};
      if (w.cardioMin && !same(row.cardio.min, c.min, 0.05)) add('유산소 시간', show(row.cardio.min, '분'), show(c.min, '분'));
      if (w.cardioKm && !same(row.cardio.km, c.km, 0.005)) add('유산소 거리', show(row.cardio.km, 'km'), show(c.km, 'km'));
      // 세부 기록은 세트로 풀어서 비교
      const nS = row.sets, aS = core.parseDetail(rec.detail || '');
      const byKey = (o) => { const m = new Map(); for (const k of Object.keys(o)) m.set(core.nz(k) || k, { name: k, sets: o[k] }); return m; };
      const nm = byKey(nS), am = byKey(aS);
      for (const key of new Set([...nm.keys(), ...am.keys()])) {
        const n = nm.get(key), a = am.get(key);
        if (JSON.stringify(n ? n.sets : null) !== JSON.stringify(a ? a.sets : null)) add('세트: ' + (a ? a.name : n.name), n ? fmtSets(n.sets) : '없음', a ? fmtSets(a.sets) : '없음');
      }
      const wantGoals = new Set((rec.mains || []).map((m) => m.name).filter(Boolean)).size;
      if (w.goals && row.goalCount !== wantGoals) add('운동 목표 연결 수', String(row.goalCount), String(wantGoals));
      return diffs;
    }

    // 메모 줄만(순서 그대로). 표에 메모 속성이 따로 있으면 그것을 쓴다
    const memoOf = (map, detail, memo, sets) => String((map.props.workouts.memo ? memo : core.noteFromDetail(detail, sets)) || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const cardioNames = (detail) => core.cardioFromDetail(detail).map((x) => core.nz(x.name)).sort();
    // 숫자는 같아도 메모나 유산소 종목 이름이 달라졌나(차이 표에는 안 나온다)
    function wordsDiffer(map, row, rec) {
      const a = memoOf(map, row.detail, row.memo, true), b = memoOf(map, rec.detail, rec.note, true);
      return a.join('\n') !== b.join('\n') || cardioNames(row.detail).join() !== cardioNames(rec.detail).join();
    }
    // 앱 기록이 노션에 있던 것을 모두 담고 있나(덧붙이기만 했나). 하나라도 빠지거나 바뀌었으면 false
    function onlyAdds(map, row, rec) {
      const aS = core.parseDetail(rec.detail || ''), am = new Map(Object.keys(aS).map((k) => [core.nz(k) || k, aS[k].map((s) => JSON.stringify(s))]));
      for (const k of Object.keys(row.sets || {})) {
        const have = (am.get(core.nz(k) || k) || []).slice();
        for (const s of row.sets[k]) { const i = have.indexOf(JSON.stringify(s)); if (i < 0) return false; have.splice(i, 1); }
      }
      if (row.mains.some((m) => m.name && m.name !== '풋살') && !Object.keys(row.sets || {}).length) return false; // 세트를 못 읽은 근력 날은 묻는다
      const c = rec.cardio || {}, c0 = row.cardio || {};
      if ((+c0.min || 0) > (+c.min || 0) + 0.05 || (+c0.km || 0) > (+c.km || 0) + 0.005) return false;
      if ((row.types || []).some((t) => !(rec.types || []).includes(t))) return false;
      const memo = (map.props.workouts.memo ? String(rec.note || '') : String(rec.detail || '') + '\n' + String(rec.note || '')).replace(/\s+/g, '');
      if (!memoOf(map, row.detail, row.memo, true).every((l) => memo.includes(l.replace(/\s+/g, '')))) return false;
      return cardioNames(row.detail).every((x) => cardioNames(rec.detail).includes(x));
    }

    // ---------- 저장 ----------
    function checkRecord(rec) {
      if (!rec || typeof rec !== 'object') throw fail(400, 'record 가 없어요');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date || '')) throw fail(400, 'record.date 모양이 틀려요');
      if (rec.time && !/^\d{2}:\d{2}$/.test(rec.time)) throw fail(400, 'record.time 모양이 틀려요');
      if (!Array.isArray(rec.mains)) throw fail(400, 'record.mains 가 없어요');
      if (rec.mains.length > 5) throw fail(400, '메인은 5개까지');
      if (typeof rec.detail !== 'string' || rec.detail.length > 150000) throw fail(400, 'record.detail 이 없거나 너무 길어요');
    }
    async function handleSave(env, map, body) {
      const mode = body && body.mode;
      if (mode !== 'preview' && mode !== 'commit') throw fail(400, 'mode 는 preview 나 commit');
      const rec = body.record;
      checkRecord(rec);
      const row = await findDayRow(env, map, rec.date);
      if (mode === 'preview') {
        if (!row) return { ok: true, exists: false, pageUrl: '', diffs: [] };
        const r = rowToRecord(map, row);
        // 다른 루틴이 날짜만 넣어 둔 빈 행(메인도 세트도 없음)은 없는 것으로 보고 바로 채운다
        if (!r.mains.some((m) => m && m.name) && !Object.keys(r.sets || {}).length && !String(r.detail || '').trim()) return { ok: true, exists: false, emptyRow: true, pageUrl: r.pageUrl, diffs: [] };
        return { ok: true, exists: true, pageUrl: r.pageUrl, diffs: diffRecord(map, r, rec), sig: sigOf(r), adds: onlyAdds(map, r, rec), words: wordsDiffer(map, r, rec) };
      }
      // commit: 운동 목표 잇기(없으면 새로 만들기), Daily Task 잇기, 그날 행 만들기 또는 고치기
      const today = core.todayKST();
      const idx = await goalIndex(env, map);
      const goalIds = [], newGoals = [];
      if (idx) for (const m of rec.mains) {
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
      return { ok: true, pageUrl: page.url || '', created: !row, newGoals, sig: page.properties ? sigOf(rowToRecord(map, page)) : '' };
    }

    // ---------- 부르는 쪽이 쓰는 것 ----------
    async function goals(env, map) { const idx = await goalIndex(env, map); return idx ? [...idx.keys()] : []; }
    // 목표 이름과 함께 요일 계획 줄도 준다. 요일 속성(props.goals.day)을 적지 않은 표면 계획은 null
    // values.plan: { cardio: [유산소 세션], alt: [유산소를 못 가면 하는 세션], opt: [빠져도 되는 세션], optDays: [빠져도 되는 유산소 요일] }
    const DOW_KO = { '일': 0, '월': 1, '화': 2, '수': 3, '목': 4, '금': 5, '토': 6 };
    function planRows(map, rows) {
      const g = map.props.goals, cfg = (map.values && map.values.plan) || {}, has = (k, v) => (cfg[k] || []).includes(v);
      if (!g.day || !g.session) return null;
      const out = [];
      for (const p of rows) {
        const pr = p.properties || {}, s = readProp(pr[g.session]), n = readProp(pr[g.title]);
        const d = asList(readProp(pr[g.day])).map((x) => DOW_KO[x]).filter((x) => x !== undefined);
        if (!s || !n || !d.length) continue;
        const kg = readProp(pr[g.unit]) === map.values.unit ? numOrNull(readProp(pr[g.weight])) : null; // 횟수만 세는 종목의 무게 1 은 무게가 아니다
        out.push({ s, n, d, k: has('cardio', s) ? 'cardio' : has('alt', s) ? 'alt' : 'lift', opt: has('opt', s), optd: has('cardio', s) ? (cfg.optDays || []).map((x) => DOW_KO[x]) : [],
          o: numOrNull(readProp(pr[g.order])), kg, st: numOrNull(readProp(pr[g.sets])), r: numOrNull(readProp(pr[g.reps])), lo: numOrNull(readProp(pr[g.lo])), hi: numOrNull(readProp(pr[g.hi])) });
      }
      return out;
    }
    async function goalInfo(env, map) {
      if (!map.dbs.goals) return { goals: [], plan: null };
      const rows = await queryAll(env, map.dbs.goals, {});
      return { goals: [...(await goalIndex(env, map, rows)).keys()], plan: planRows(map, rows) };
    }
    // 다음 단계(0.10.0): 「이 계획으로 바꾸기」를 눌렀을 때만 목표 표의 무게나 세트를 한 단계 바꾼다. 표가 계획의 원본이라 헬스 코치도 같은 값을 읽는다
    // changes: [{ n 이름, s 세션, prop: 'kg' | 's', from, to }]. 하나라도 표의 값이 앱이 본 값과 다르면 아무것도 바꾸지 않는다
    async function stepGoals(env, map, changes) {
      const g = map.props.goals, list = Array.isArray(changes) ? changes : [];
      if (!map.dbs.goals || !list.length || list.length > 3) throw fail(400, '바꿀 목표를 1개에서 3개까지 보내 주세요');
      const rows = await queryAll(env, map.dbs.goals, {}), todo = [];
      for (const c of list) {
        const prop = c && c.prop === 'kg' ? g.weight : c && c.prop === 's' ? g.sets : '', from = c && numOrNull(c.from), to = c && numOrNull(c.to);
        const one = prop && from > 0 && to > 0 && from !== to && (c.prop === 'kg' ? Math.abs(to - from) <= 5.1 : Number.isInteger(to) && Math.abs(to - from) === 1 && to <= 6);
        if (!one) throw fail(400, '한 번에 한 단계만 바꿀 수 있어요');
        const row = rows.find((p) => readProp((p.properties || {})[g.title]) === c.n && readProp((p.properties || {})[g.session]) === c.s);
        if (!row) throw fail(404, '노션 목표 표에 ' + String(c.n).slice(0, 40) + ' 줄이 없어요');
        if (Math.abs((numOrNull(readProp(row.properties[prop])) || 0) - from) > 0.05) throw fail(409, '노션 목표 표가 그사이 바뀌었어요. 노션과 맞춘 뒤 다시 눌러 주세요');
        todo.push([row.id, { [prop]: { number: to }, ...(g.date ? { [g.date]: { date: { start: core.todayKST() } } } : {}) }]);
      }
      for (const [id, properties] of todo) await notion(env, 'PATCH', '/pages/' + id, { properties });
      return goalInfo(env, map);
    }
    // 같은 날 행이 둘 이상이면 하나로 합친다(헬스장 + 풋살, 완료 + 휴식). 폰은 하루 1개만 두기 때문이다
    async function records(env, map, from, to) {
      const rows = await queryAll(env, map.dbs.workouts, dayFilter(map, from, to));
      return core.mergeDayRecords(rows.map((p) => rowToRecord(map, p)).filter((r) => r.date).map((r) => ({ date: r.date, time: r.time, status: r.status, detail: r.detail, sets: r.sets, from: r.from, mains: r.mains, parts: r.parts, types: r.types, abs: r.abs, cardio: r.cardio, pageUrl: r.pageUrl, ...(r.memo ? { memo: r.memo } : {}) })));
    }
    // 그날 행을 노션 휴지통으로 옮긴다(30일 안에 되살릴 수 있다). 되돌리기는 restore
    async function remove(env, map, date) {
      const ids = (await queryAll(env, map.dbs.workouts, dayFilter(map, date, date))).map((p) => p.id);
      for (const id of ids) await notion(env, 'PATCH', '/pages/' + id, { archived: true });
      return ids;
    }
    async function restore(env, ids) { for (const id of ids || []) await notion(env, 'PATCH', '/pages/' + id, { archived: false }); }

    return { queryAll, rowToRecord, goals, goalInfo, stepGoals, records, save: handleSave, remove, restore };
  }

  // ---------- 사용자 표 알아보기 (노션 템플릿 「운동 기록」 기준) ----------
  const FIELDS = {
    date: ['date', ['날짜', '운동 날짜', '일자', 'Date', 'Workout date']],
    detail: ['rich_text', ['세부 기록', '세부기록', '상세 기록', 'Details']],
    exs: ['rich_text', ['종목', '운동 종목', 'Exercises']],
    types: ['multi_select', ['운동 유형', '유형', 'Type']],
    parts: ['multi_select', ['부위', '운동 부위', 'Body part']],
    setCount: ['number', ['세트 수', '총 세트', 'Sets']],
    volume: ['number', ['볼륨(kg)', '볼륨', 'Volume (kg)']],
    cardioMin: ['number', ['유산소(분)', '유산소 시간(분)', 'Cardio (min)']],
    cardioKm: ['number', ['유산소(km)', '유산소 거리(km)', 'Cardio (km)']],
    memo: ['rich_text', ['메모', 'Memo', 'Notes']],
  };
  const plain = (a) => (Array.isArray(a) ? a : []).map((t) => t.plain_text || (t.text && t.text.content) || '').join('');
  // 표의 속성을 보고 이름표를 만든다. 날짜와 세부 기록에 더해 하나 이상 맞아야 운동 기록 표로 본다. 아니면 null
  function mapDb(db) {
    const props = Object.entries((db && db.properties) || {}), w = { main: [] };
    const title = props.find(([, v]) => v.type === 'title');
    if (title) w.title = title[0];
    let score = 0;
    for (const [k, [type, names]] of Object.entries(FIELDS)) {
      const hit = names.find((n) => props.some(([name, v]) => name === n && v.type === type));
      if (hit) { w[k] = hit; score++; }
    }
    if (!w.date || !w.detail || score < 3) return null;
    return { id: db.id, name: plain(db.title) || '제목 없음', url: db.url || '', score, map: { dbs: { workouts: db.id }, props: { workouts: w }, values: { own: true } } };
  }
  // 새 표: 템플릿과 같은 속성
  function newDb(pageId) {
    const opt = (list) => ({ options: list.map(([name, color]) => ({ name, color })) });
    return {
      parent: { type: 'page_id', page_id: pageId }, title: [{ type: 'text', text: { content: '운동 기록' } }],
      properties: {
        이름: { title: {} }, 날짜: { date: {} },
        '운동 유형': { multi_select: opt([['근력', 'blue'], ['유산소', 'green'], ['풋살', 'orange']]) },
        부위: { multi_select: opt([['하체', 'blue'], ['가슴', 'red'], ['등', 'green'], ['어깨', 'yellow'], ['팔', 'purple'], ['복근', 'orange'], ['상체', 'pink'], ['전신', 'gray']]) },
        종목: { rich_text: {} }, '세트 수': { number: {} }, '볼륨(kg)': { number: { format: 'number_with_commas' } },
        '유산소(분)': { number: {} }, '유산소(km)': { number: {} }, '세부 기록': { rich_text: {} }, 메모: { rich_text: {} },
      },
    };
  }

  // ---------- 잠그기, 풀기 ----------
  const EC = { name: 'ECDH', namedCurve: 'P-256' };
  const b64u = (buf) => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  async function keyOf(subtle, priv, pub, use) {
    const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256);
    const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode('wm-notion-1') }, hk, { name: 'AES-GCM', length: 256 }, false, [use]);
  }
  const box = {
    b64u, unb64u,
    // 폰: 한 번 쓰는 열쇠 한 쌍. pub 은 서버로, jwk 는 폰에만 둔다
    async pair(subtle) {
      const kp = await subtle.generateKey(EC, true, ['deriveBits']);
      return { pub: b64u(await subtle.exportKey('raw', kp.publicKey)), jwk: await subtle.exportKey('jwk', kp.privateKey) };
    },
    async seal(c, pub, obj) {
      const to = await c.subtle.importKey('raw', unb64u(pub), EC, false, []);
      const me = await c.subtle.generateKey(EC, true, ['deriveBits']);
      const iv = c.getRandomValues(new Uint8Array(12));
      const ct = await c.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(c.subtle, me.privateKey, to, 'encrypt'), new TextEncoder().encode(JSON.stringify(obj)));
      return [b64u(await c.subtle.exportKey('raw', me.publicKey)), b64u(iv), b64u(ct)].join('.');
    },
    async open(subtle, jwk, blob) {
      const [e, iv, ct] = String(blob).split('.');
      const priv = await subtle.importKey('jwk', jwk, EC, false, ['deriveBits']);
      const from = await subtle.importKey('raw', unb64u(e), EC, false, []);
      return JSON.parse(new TextDecoder().decode(await subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await keyOf(subtle, priv, from, 'decrypt'), unb64u(ct))));
    },
  };

  return { create, mapDb, newDb, box, sigOf };
});
