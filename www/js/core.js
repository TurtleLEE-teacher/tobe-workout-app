/* 운동멱살 core.js: 순수 함수 모음.
 * 브라우저에서는 전역 WM.core, node 와 Worker 에서는 module.exports 로 쓴다.
 * 헬스 코치(health_coach.js)의 숫자와 같아야 하는 부분(parseDetail, partOf, workSets, weekGauge)은 동작을 바꾸지 않는다. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  else { root.WM = root.WM || {}; root.WM.core = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- 작은 도구 ----------
  const round1 = (x) => Math.round(x * 10) / 10;
  const round2 = (x) => Math.round(x * 100) / 100;
  const round3 = (x) => Math.round(x * 1000) / 1000;
  const pad2 = (n) => String(n).padStart(2, '0');
  const isNum = (x) => typeof x === 'number' && isFinite(x);
  const kgOf = (s) => (Array.isArray(s) ? (+s[0] || 0) : (+(s && s.kg) || 0));
  const repsOf = (s) => (Array.isArray(s) ? (+s[1] || 0) : (+(s && s.reps) || 0));
  const fmtInt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtKg = (n) => String(round1(n));

  // ---------- 날짜 (한국 시각) ----------
  function kstParts(iso) {
    // ISO 글자(어느 시간대든)를 한국 시각의 날짜와 시각으로
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    const k = new Date(d.getTime() + 9 * 3600 * 1000);
    return { date: k.getUTCFullYear() + '-' + pad2(k.getUTCMonth() + 1) + '-' + pad2(k.getUTCDate()), time: pad2(k.getUTCHours()) + ':' + pad2(k.getUTCMinutes()) };
  }
  const kstDate = (iso) => { const p = kstParts(iso); return p ? p.date : ''; };
  function nowKST() { return kstParts(new Date().toISOString()); }
  function todayKST() { return nowKST().date; }
  function addDays(dateStr, n) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + n));
    return t.getUTCFullYear() + '-' + pad2(t.getUTCMonth() + 1) + '-' + pad2(t.getUTCDate());
  }
  function mondayOf(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=일
    return addDays(dateStr, -((wd + 6) % 7));
  }

  // ---------- 1. Hevy 텍스트 읽기 ----------
  const MONTHS = [['juin', 6], ['juil', 7], ['jan', 1], ['ene', 1], ['gen', 1], ['feb', 2], ['fev', 2], ['mar', 3], ['apr', 4], ['avr', 4], ['abr', 4], ['may', 5], ['mai', 5], ['mag', 5], ['mei', 5], ['jun', 6], ['giu', 6], ['jul', 7], ['lug', 7], ['aug', 8], ['aou', 8], ['ago', 8], ['sep', 9], ['set', 9], ['oct', 10], ['okt', 10], ['ott', 10], ['nov', 11], ['dec', 12], ['dez', 12], ['dic', 12]];
  function monthNum(tok) {
    const t = String(tok).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const [p, n] of MONTHS) if (t.startsWith(p)) return n;
    return 0;
  }
  const cleanLine = (s) => String(s).replace(/[\u00a0\u2007\u2009\u200a\u200b\u202f\ufeff]/g, ' ').replace(/^\s+|\s+$/g, '');

  function parseTimeText(line) {
    const m = /(?<![\d:])(\d{1,2})\s*[:hH]\s*(\d{2})(?!\d)/.exec(line);
    if (!m) return null;
    let h = +m[1]; const mi = +m[2];
    if (mi > 59 || h > 24) return null;
    const after = line.slice(m.index + m[0].length, m.index + m[0].length + 6);
    const before = line.slice(Math.max(0, m.index - 6), m.index);
    const pm = /^\s*p\.?\s*m\b/i.test(after) || /오후\s*$/.test(before) || /\bp\.?m\.?\s*$/i.test(before);
    const am = /^\s*a\.?\s*m\b/i.test(after) || /오전\s*$/.test(before) || /\ba\.?m\.?\s*$/i.test(before);
    if (pm && h < 12) h += 12;
    if (am && h === 12) h = 0;
    if (h === 24) h = 0;
    return pad2(h) + ':' + pad2(mi);
  }
  function parseHevyDate(line) {
    let y = 0, mo = 0, d = 0, m;
    if ((m = /(20\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(line))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/.exec(line))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else {
      const reMDY = /(\p{L}{3,10})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})/gu;
      let hit = null;
      for (const x of line.matchAll(reMDY)) { if (monthNum(x[1])) { hit = x; break; } }
      if (hit) { mo = monthNum(hit[1]); d = +hit[2]; y = +hit[3]; }
      else {
        const reDMY = /(\d{1,2})(?:er|\.)?\s+(?:de\s+)?(\p{L}{3,10})\.?,?\s+(?:de\s+)?(20\d{2})/gu;
        for (const x of line.matchAll(reDMY)) { if (monthNum(x[2])) { hit = x; break; } }
        if (hit) { d = +hit[1]; mo = monthNum(hit[2]); y = +hit[3]; }
      }
    }
    if (!y || !mo || !d || mo > 12 || d > 31) return null;
    const time = parseTimeText(line) || '';
    return { date: y + '-' + pad2(mo) + '-' + pad2(d), time };
  }

  const NUMRE = '(\\d+(?:[.,]\\d+)?)';
  function toNum(s) {
    s = String(s);
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return parseFloat(s.replace(/,/g, ''));
    return parseFloat(s.replace(',', '.'));
  }
  const LB = 0.45359237;
  const RE_WR = new RegExp('^(?:(bw|body ?weight|맨몸|poids du corps|peso corporal|k\\u00f6rpergewicht)|([+\\-\\u2212]?)\\s*' + NUMRE + '\\s*(kg|kgs|lbs?|lb|파운드|킬로그램|킬로)?)\\s*[x\\u00d7*\\u2715\\u2716]\\s*(\\d+)(?:\\s*(?:회|reps?|rep\\.?|r\\u00e9p\\.?|r\\u00e9p\\u00e9titions?|wdh))?(?:\\s*(?:@|rpe).*)?$', 'iu');
  const RE_REPS = /^(\d+)\s*(?:회|reps?|rep\.?|r\u00e9p\.?|r\u00e9p\u00e9titions?|wdh)?$/iu;
  const RE_DIST = new RegExp(NUMRE + '\\s*(km|kilometers?|kilom\\u00e8tres?|킬로미터|mi|miles?|meters?|m\\u00e8tres?|미터|m)(?![\\p{L}])', 'iu');

  function parseDuration(s) {
    s = s.replace(/^[\s|,\-\u2013\/]+|[\s|,\-\u2013\/]+$/g, '').replace(/^(?:in|en|\u00e0|durante|dauer)\s+/i, '');
    if (!s) return null;
    let m;
    if ((m = /^(\d+):(\d{2}):(\d{2})$/.exec(s))) return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]);
    if ((m = /^(\d+):(\d{2})$/.exec(s))) return (+m[1]) * 60 + (+m[2]);
    m = /^(?:(\d+)\s*(?:h|hr|hrs|hours?|heures?|시간)\s*)?(?:(\d+)\s*(?:min|mins|mn|minutes?|분)\s*)?(?:(\d+(?:[.,]\d+)?)\s*(?:s|sec|secs|seconds?|secondes?|초))?$/i.exec(s);
    if (m && (m[1] || m[2] || m[3])) return Math.round((+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (m[3] ? toNum(m[3]) : 0));
    return null;
  }
  function parseDistTime(v) {
    let km = null, rest = v;
    const d = RE_DIST.exec(v);
    if (d) {
      const n = toNum(d[1]); const u = d[2].toLowerCase();
      if (/^(km|kilo|킬로)/.test(u)) km = round3(n);
      else if (/^mi/.test(u)) km = round3(n * 1.609344);
      else if (n >= 50) km = round3(n / 1000); // m 는 50 이상일 때만 미터로 본다
      else return null;
      rest = v.slice(0, d.index) + ' ' + v.slice(d.index + d[0].length);
    }
    const t = rest.replace(/^[\s|,\-\u2013\/]+|[\s|,\-\u2013\/]+$/g, '');
    if (!t) return km === null ? null : { km, sec: null };
    const sec = parseDuration(t);
    if (sec === null) return null;
    return { km, sec };
  }

  const TYPE_WORDS = [['w', /warm|워밍|웜업|\u00e9chauff|calent|aufw|riscald/i], ['d', /drop|드롭|d\u00e9gress|degress/i], ['f', /fail|실패|\u00e9chec|versag/i]];
  function typeFromText(s) { for (const [t, re] of TYPE_WORDS) if (re.test(s)) return t; return ''; }
  const typeFromLetter = (c) => ({ w: 'w', d: 'd', f: 'f' }[String(c).toLowerCase()] || '');

  const SET_HEAD = /^([\p{L}][\p{L}.'\u2019-]*)\s*(\d{1,3}|[WwDdFf]|\[[WwDdFf]\])?\s*(\[[WwDdFf]\]|\([^)]{1,30}\))?\s*[:\uff1a]\s*(.*)$/u;
  const SET_NOCOLON = /^(set|sets|세트|s\u00e9rie|serie|satz|s\u00e6t|seria)\s+(\d{1,3}|[WwDdFf])\s+(\d.*)$/iu;

  // 세트 줄이면 { set } 또는 { error }, 아니면 null
  function parseSetLine(t) {
    let token = '', marker = '', value = null;
    let m = SET_HEAD.exec(t);
    if (m && (m[2] || m[3])) { token = m[2] || ''; marker = m[3] || ''; value = m[4]; }
    else if ((m = SET_NOCOLON.exec(t))) { token = m[2]; value = m[3]; }
    else return null;
    let type = '';
    if (/^\[?[WwDdFf]\]?$/.test(token)) type = typeFromLetter(token.replace(/[\[\]]/g, ''));
    if (marker) type = type || (/^\[/.test(marker) ? typeFromLetter(marker.replace(/[\[\]]/g, '')) : typeFromText(marker));
    let v = cleanLine(value);
    // 값 끝의 표시: [W], (Warm up), (Drop set), 낱글자 W D F
    let tm;
    while ((tm = /(?:\s*\[([WwDdFf])\]|\s*\(([^)]{1,30})\)|\s+([WwDdFf]))$/.exec(v))) {
      const t2 = tm[1] ? typeFromLetter(tm[1]) : tm[3] ? typeFromLetter(tm[3]) : typeFromText(tm[2]);
      if (tm[2] && !t2) break; // 괄호 안이 표시가 아니면 그대로 둔다
      type = type || t2;
      v = v.slice(0, tm.index).trim();
    }
    v = v.replace(/[\u00d7\u2715\u2716]/g, 'x');
    const mk = (o) => ({ set: { kg: null, reps: null, sec: null, km: null, type: type || 'n', ...o } });
    if (!v) return { error: '값이 비어 있어요' };
    let r;
    if ((r = RE_WR.exec(v))) {
      let kg = 0;
      if (r[3] !== undefined) {
        kg = toNum(r[3]);
        const unit = (r[4] || 'kg').toLowerCase();
        if (/^(lb|lbs|파운드)$/.test(unit)) kg = round1(kg * LB);
        if (r[2] === '-' || r[2] === '\u2212') kg = 0; // 보조(어시스트) 무게는 무게 없이 횟수만
      }
      return mk({ kg: round2(kg), reps: +r[5] });
    }
    if ((r = RE_REPS.exec(v))) return mk({ reps: +r[1] });
    if ((r = parseDistTime(v))) return mk({ km: r.km, sec: r.sec });
    return { error: '값을 못 읽었어요' };
  }

  const isQuote = (t) => /^["\u201c\u201d\u300c\u300e'\u2018][\s\S]*["\u201c\u201d\u300d\u300f'\u2019]$/.test(t) && t.length >= 2;
  const stripQuote = (t) => t.slice(1, -1).trim();

  function parseHevy(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const out = { title: '', date: '', time: '', hevyUrl: '', note: '', exercises: [], bad: [] };
    let li = 0;
    while (li < lines.length && !cleanLine(lines[li])) li++;
    if (li >= lines.length) return out;
    out.title = cleanLine(lines[li]); li++;
    // 날짜 줄: 제목 다음 비어 있지 않은 줄 3개 안에서 찾는다
    let probe = li, seen = 0, found = null;
    while (probe < lines.length && seen < 3) {
      const t = cleanLine(lines[probe]);
      if (t) { seen++; const d = parseHevyDate(t); if (d) { found = d; li = probe + 1; break; } }
      probe++;
    }
    if (found) { out.date = found.date; out.time = found.time; }
    else out.bad.push({ idx: -1, line: '(날짜 줄)', why: '날짜를 못 읽었어요' });
    let cur = null;
    const closeCur = () => {
      if (!cur) return;
      if (cur.sets.length) out.exercises.push({ name: cur.name, note: cur.note, sets: cur.sets });
      else if (!cur.badCount) out.bad.push({ idx: cur.idx, line: cur.name, why: '세트가 없어요' });
      cur = null;
    };
    for (; li < lines.length; li++) {
      const t = cleanLine(lines[li]);
      if (!t) continue;
      if (/^@?hevyapp\b/i.test(t)) continue;
      const um = /https?:\/\/\S+/.exec(t);
      if (um && /hevy\.com/i.test(um[0])) { out.hevyUrl = um[0].replace(/[).,]+$/, ''); continue; }
      if (isQuote(t)) {
        const q = stripQuote(t);
        if (cur) cur.note = cur.note ? cur.note + ' ' + q : q;
        else out.note = out.note ? out.note + ' ' + q : q;
        continue;
      }
      const s = parseSetLine(t);
      if (s) {
        if (!cur) { out.bad.push({ idx: li, line: t, why: '종목 이름 없이 세트 줄이 먼저 나옴' }); continue; }
        if (s.error) { cur.badCount++; out.bad.push({ idx: li, line: t, why: s.error }); }
        else cur.sets.push(s.set);
        continue;
      }
      closeCur();
      cur = { name: t, note: '', sets: [], idx: li, badCount: 0 };
    }
    closeCur();
    return out;
  }

  // ---------- AI 가 읽은 결과를 입력 모양으로 (0.7.0) ----------
  // 숫자는 AI 를 그대로 믿지 않는다. 헤비 공유 글은 코드가 읽은 세트를 쓰고, 말로 쓴 글은 원문에 없는 무게나 횟수면 ok 를 끈다(화면에서 체크가 꺼진 채로 나온다)
  const KO_D = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 };
  const KO_U = { 십: 10, 백: 100, 천: 1000 };
  const KO_T = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50 };
  const KO_O = { 하나: 1, 한: 1, 둘: 2, 두: 2, 셋: 3, 세: 3, 넷: 4, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
  const KO_UNIT = '\\s*(?=킬로|키로|kg|파운드|개|번|회|세트|미터|보|분|초|시간)';
  const RE_SINO = new RegExp('([영공일이삼사오육륙칠팔구십백천]+)' + KO_UNIT, 'gi');
  const RE_NATIVE = new RegExp('(열|스물|스무|서른|마흔|쉰)?\\s*(하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)?' + KO_UNIT, 'g');
  function koSino(s) {
    let total = 0, now = 0;
    for (const c of s) { if (KO_U[c]) { total += (now || 1) * KO_U[c]; now = 0; } else now = now * 10 + KO_D[c]; }
    return total + now;
  }
  // 글에 나온 숫자 모음(「삼십오 킬로」, 「열두 개」도 읽는다)
  function textNumbers(text) {
    const t = String(text || ''), out = new Set();
    for (const m of t.matchAll(/\d+(?:\.\d+)?/g)) out.add(+m[0]);
    for (const m of t.matchAll(/\d{1,3}(?:,\d{3})+/g)) out.add(+m[0].replace(/,/g, ''));
    for (const m of t.matchAll(/(\d+),(\d)(?!\d)/g)) out.add(+(m[1] + '.' + m[2]));
    for (const m of t.matchAll(RE_SINO)) if (m[1].length > 1 || !/^\s*[번개]/.test(t.slice(m.index + 1))) out.add(koSino(m[1])); // 「이번」의 이는 숫자가 아니다
    for (const m of t.matchAll(RE_NATIVE)) if (m[1] || m[2]) out.add((KO_T[m[1]] || 0) + (KO_O[m[2]] || 0));
    return out;
  }
  // 글에 나온 걸린 시간(초): 40:12, 1:05:30, 1시간 5분, 40분, 40 min
  function textSecs(text) {
    const t = String(text || ''), out = [];
    for (const m of t.matchAll(/(?<![\d:])(\d{1,3}):([0-5]\d)(?::([0-5]\d))?(?![\d:])/g)) { out.push(m[3] ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2]); if (!m[3]) out.push(+m[1] * 3600 + +m[2] * 60); }
    for (const m of t.matchAll(/(\d+)\s*(?:시간|h|hr)\s*(?:(\d+)\s*(?:분|m))?/gi)) out.push(+m[1] * 3600 + (+m[2] || 0) * 60);
    for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:분|m\b|min)/gi)) out.push(+m[1] * 60);
    return out;
  }
  const rawKey = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const pos = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null);
  // ---------- 사진 올리기 (0.9.2) ----------
  const PHOTO_SIDE = 1568; // 클로드가 줄이지 않고 읽는 긴 변
  // 사진을 어떻게 잘라 줄일지: 아주 긴 화면(스크롤 캡처)은 글씨가 뭉개지지 않게 조금 겹쳐 나눈다
  function photoCuts(w, h, max) {
    const long = h > w * 2.4, n = long ? Math.min(Math.max(1, max || 4), Math.ceil((h - w * 0.2) / (w * 1.8))) : 1;
    const lap = n > 1 ? w * 0.2 : 0, ph = (h + lap * (n - 1)) / n, out = [];
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, PHOTO_SIDE / Math.max(w, ph));
      out.push({ y: Math.round(i * (ph - lap)), h: Math.round(ph), dw: Math.max(1, Math.round(w * k)), dh: Math.max(1, Math.round(ph * k)) });
    }
    return out;
  }
  // 찍은 날: 파일 이름(20261221_190201.jpg, Screenshot_20261221-...)이나 사진 머리의 촬영 시각
  function photoDay(name, head, today) {
    const fit = (m) => { const d = m ? m[1] + '-' + m[2] + '-' + m[3] : '', t = d ? Date.parse(d + 'T00:00:00Z') : NaN; return d && !isNaN(t) && new Date(t).toISOString().slice(0, 10) === d && d <= today && d >= addDays(today, -800) ? d : ''; };
    return fit(/(?:^|\D)(20\d\d)[-_.]?(\d\d)[-_.]?(\d\d)(?=\D|$)/.exec(String(name || ''))) || fit(/(20\d\d):(\d\d):(\d\d) \d\d:\d\d:\d\d/.exec(String(head || '')));
  }
  // 실내 자전거 계기판 거리는 바퀴 둘레로 셈한 값이라 달린 거리(주간 유산소 km)에 더하지 않고 메모에 둔다
  const STILL_BIKE = /스피닝|실내\s*자전거|실내\s*사이클|사이클\s*\(실내/;
  // o: { text, today, canon(이름), known(이름), unitOf(이름), lastKg(이름): 지난번 가장 무거운 세트, photo: 사진에서 읽은 것이면 true(글은 ai.seen) }
  function fromAi(ai, o) {
    ai = ai || {}; o = o || {};
    const text = [o.photo ? ai.seen : '', o.text].filter((s) => typeof s === 'string' && s.trim()).join('\n'), today = o.today || todayKST();
    const canon = o.canon || ((n) => n), known = o.known || (() => false), unitFor = o.unitOf || (() => 'kg'), lastKg = o.lastKg || (() => 0);
    // 단위를 안 적었고 평소 파운드로 적는 종목이면, 지난번 무게에 가까운 쪽으로 본다(지난번 90lb 에 「45」면 45kg)
    const guessUnit = (name, sets) => {
      const top = Math.max(0, ...sets.filter((s) => s.unit !== 'lb' && s.unit !== 'kg').map((s) => pos(s.weight) || 0));
      if (!top || unitFor(name) !== 'lb') return '';
      const last = pos(lastKg(name));
      if (!last) return 'lb';
      const far = (kg) => Math.abs(Math.log(kg / last));
      return far(top) < far(fromLb(top)) ? 'kg' : 'lb';
    };
    const nums = textNumbers(text), secs = o.photo ? textSecs(text) : [];
    const timeOk = (sec) => !o.photo || !sec || nums.has(Math.round(sec / 60)) || secs.some((v) => Math.abs(v - sec) <= 60); // 사진은 시간도 읽은 글과 맞춰 본다
    // 헤비처럼 「세트 1: 60 kg x 10」 줄로 된 글이면 코드가 읽은 값이 맞다
    const hv = parseHevy(text), hvSets = hv.exercises.reduce((a, e) => a + e.sets.length, 0);
    const numbered = text.split('\n').filter((l) => /^\s*[\p{L}.]+\s*(?:\d+|[A-Z])\s*(?:[[(][^\])]*[\])])?\s*[:：]/u.test(l)).length;
    const hvOk = !!hv.date && hvSets > 0 && numbered >= hvSets && !hv.bad.some((b) => b.idx >= 0 && b.why !== '세트가 없어요');
    const left = hvOk ? hv.exercises.slice() : [];
    const nameOf = (raw, name) => { const a = canon(name), b = canon(raw); const pick = hvOk ? [b, a] : [a, b]; for (const n of pick) if (n && known(n)) return n; return String(name || raw || '').trim(); };
    const plain = (s) => ({ kg: s.kg, reps: s.reps, sec: s.sec, km: s.km, type: s.type === 'w' ? 'w' : 'n', ok: true });
    const out = { date: '', time: '', hevyUrl: hv.hevyUrl || '', hevy: hvOk, note: '', exercises: [], futsal: !!ai.futsal, km: null, min: null, steps: null, unread: [] };
    for (const e of (Array.isArray(ai.exercises) ? ai.exercises : []).slice(0, 40)) {
      const raw = String((e && e.raw) || (e && e.name) || '').trim();
      if (!raw) continue;
      const name = nameOf(raw, e.name);
      const x = { name, raw, part: e.part && e.part !== '기타' ? e.part : '', kind: ['w', 'b', 't', 'c'].includes(e.kind) ? e.kind : 'w', note: String(e.note || '').trim().slice(0, 200), known: !!known(name), u: '', guess: '', sets: [] };
      const hi = left.findIndex((h) => rawKey(h.name) === rawKey(raw));
      if (hi >= 0) { const h = left.splice(hi, 1)[0]; x.sets = h.sets.map(plain); x.note = h.note || x.note; out.exercises.push(x); continue; }
      const list = (Array.isArray(e.sets) ? e.sets : []).filter(Boolean).slice(0, 40);
      x.guess = guessUnit(name, list);
      for (const s of list) {
        const u = s.unit === 'lb' || s.unit === 'kg' ? s.unit : x.guess || 'kg';
        const w = pos(s.weight), reps = pos(s.reps) ? Math.round(s.reps) : null, sec = Math.round((pos(s.min) || 0) * 60 + (pos(s.sec) || 0)) || null;
        let km = pos(s.km);
        if (o.photo && km && sec && STILL_BIKE.test(name)) { x.note = [x.note, '계기판 거리 ' + round2(km) + 'km'].filter(Boolean).join(', ').slice(0, 200); km = null; }
        if (w && !x.u) x.u = u;
        const ok = (!w || nums.has(w)) && (!reps || nums.has(reps)) && (!km || nums.has(km) || /미터|meter|\d\s*m\b|마일|mile|\bmi\b/i.test(text)) && timeOk(sec);
        const one = { kg: w ? (u === 'lb' ? fromLb(w) : round2(w)) : null, reps, sec, km, type: s.warmup ? 'w' : 'n', ok };
        for (let i = Math.min(20, Math.max(1, Math.round(+s.times) || 1)); i > 0 && x.sets.length < 40; i--) x.sets.push({ ...one });
      }
      out.exercises.push(x);
    }
    // AI 가 빠뜨린 헤비 종목은 코드가 읽은 대로 넣는다
    for (const h of left) { const n = nameOf(h.name, h.name); out.exercises.push({ name: n, raw: h.name, part: '', kind: isCardioExercise(n, h.sets) ? 'c' : 'w', note: h.note || '', known: !!known(n), u: '', guess: '', sets: h.sets.map(plain) }); }
    const d = hvOk ? hv.date : /^\d{4}-\d{2}-\d{2}$/.test(ai.date || '') ? ai.date : '';
    if (d && d <= today && d >= addDays(today, -800)) out.date = d;
    out.time = hvOk && hv.time ? hv.time : /^([01]\d|2[0-3]):[0-5]\d$/.test(ai.time || '') ? ai.time : '';
    out.note = String((hvOk && hv.note) || ai.note || '').trim().slice(0, 300);
    const x = ai.extra || {};
    out.km = pos(x.km); out.min = pos(x.min) ? Math.round(x.min) : null; out.steps = pos(x.steps) ? Math.round(x.steps) : null;
    out.unread = (Array.isArray(ai.unread) ? ai.unread : []).map((s) => String(s || '').trim()).filter(Boolean).slice(0, 10).map((s) => s.slice(0, 120));
    out.seen = o.photo ? String(ai.seen || '').trim().slice(0, 4000) : '';
    return out;
  }

  // ---------- 2. 세부 기록 읽기 (헬스 코치 parseSetsDetail 을 그대로 옮김, 동작을 바꾸지 않는다) ----------
  // 원문의 가운뎃점 글자는 \u00b7 로 적었다(옛 기록에 남아 있는 글자를 읽기 위해서만 쓴다)
  const PAIR = /(\d+(?:\.\d+)?)\s*(?:kg)?\s*[×xX]\s*(\d+(?:\s*\/\s*\d+(?![\d.]|\s*(?:kg)?\s*[×xX]))*)(?![\d.])(?!\s*세트)/g;
  const NOT_EX = /^(세션|실제|전체|원본|Hevy|메인 운동|출처|유산소|거리|풋살|심박|총|평균|하루|표시|Mi Fitness)/i;
  function parseSetsDetail(detail) {
    const res = {}, declared = {};
    for (let raw of String(detail || '').split(/\n|•|\||\ \/ (?=[\[가-힣A-Za-z])/)) {
      raw = raw.trim();
      if (!raw || raw.startsWith('◦') || /^https?:/.test(raw)) continue;
      let seg = raw.split('→')[0].split(/\u00b7\s*(?=\d+\s*세트|실제|총|평균|원본|운동 목표)/)[0];
      const dc = raw.match(/(\d+)\s*세트\s*(?:\u00b7|\s)\s*(?:총\s*)?\d+\s*회/) || raw.match(/\((\d+)세트\u00b7/);
      seg = seg.replace(/(\d+(?:\.\d+)?)\s*(kg)?\s*[×xX]\s*(\d+)\s*회?\s*[×xX]\s*(\d+)\s*세트/g, (m0, w, kg, r, n) => `${w}${kg || ''}×${Array(Math.min(+n, 12)).fill(r).join('/')}`);
      seg = seg.replace(/(\d)\s*\u00b7\s*(?=\d)/g, '$1/');
      const pairs = [...seg.matchAll(PAIR)];
      let name, sets = [];
      if (pairs.length) {
        name = seg.slice(0, pairs[0].index);
        for (const p of pairs) for (const r of p[2].split('/')) { const k = parseInt(r.trim(), 10); if (k > 0) sets.push([+p[1], k]); }
      } else {
        const m = seg.match(/^(.*?[가-힣A-Za-z)\]])\s*:?\s*(?:맨몸|BW)?\s*[×xX]?\s*(\d+(?:\s*[/,]\s*\d+)+)\s*회?\s*$/i);
        if (!m) continue;
        name = m[1]; sets = m[2].split(/[/,]/).map(x => [0, parseInt(x.trim(), 10)]).filter(([, k]) => k > 0 && k <= 100);
      }
      name = name.replace(/^\s*(\[[^\]]*\]\s*)+/, '').split(':')[0].split(/ \u00b7 |, /).pop().replace(/[:\s]+$/, '').trim();
      if (!name || !/[가-힣A-Za-z]/.test(name) || NOT_EX.test(name) || !sets.length) continue;
      if (res[name]) res[name].push(...sets); else res[name] = sets;
      if (dc) declared[name] = +dc[1];
    }
    return { sets: res, declared };
  }
  function parseDetail(text) { return parseSetsDetail(text).sets; }

  // ---------- 옛 세부 기록 (2026년 2월 ~ 7월에 노션 AI 가 쓴 여러 모양) ----------
  // parseSetsDetail 이 한 세트도 못 읽은 날에만 쓴다. 헬스 코치와 같아야 하는 parseSetsDetail 은 바꾸지 않는다.
  // 읽는 모양: [이름] 60×5, 70×5 / 이름 50kg: 10/10/6 / 이름 70kg 7/6/3, 65kg 3/4 / 이름 70kg×5세트 (5,5,4) /
  //   이름: 13/6/4회 (50kg) / 이름: 13회, 5회, 4회 (맨몸) / 이름 없는 60×5 줄(그날 메인 운동 1 이름을 쓴다)
  const LEG_CARDIO = /러닝|유산소|천국의 ?계단|트레드밀|걷기|풋살|축구|사이클|줄넘기/;
  const LEG_SKIP = /^(https?:|출처|원본|Hevy|hevy\.com|컨디션|특이사항|회복|※|메인 근력 운동 없음)/i;
  function cleanLegacyName(s) {
    return String(s || '')
      .replace(/^[\s\-\u2022]+/, '')
      .replace(/^\D{0,2}\s*메인\s*\d\s*/, '')
      .replace(/\u00b7.*$/, '')
      .replace(/\s*\d+\s*세트\s*$/, '')
      .replace(/\((?:메인|세부)\s*\d?\)/g, '')
      .replace(/\(맨몸\)|\(BW\)/gi, '')
      .replace(/\s*세트별\s*$/, '')
      .replace(/[:\s]+$/, '')
      .trim();
  }
  // opt.ctx: 줄 단위 맥락 읽기(앱 화면용 repairSets 가 쓴다). 제목 줄(숫자 없는 종목 이름)을 기억해 「세트별:」, 「세트1:」 줄을 그 종목에 붙이고,
  //   「평균」, 「환산」 요약 줄은 세트로 읽지 않고, 무게×횟수와 무게: 횟수 목록이 한 줄에 섞여 있으면 둘 다 읽는다
  function parseLegacyDetail(text, fallbackName, opt) {
    const ctx = !!(opt && opt.ctx);
    const res = {};
    const add = (name, sets) => {
      name = cleanLegacyName(name);
      sets = sets.filter(([kg, r]) => r > 0 && r <= 100 && kg >= 0 && kg < 400);
      if (!name || !/[가-힣A-Za-z]/.test(name) || LEG_CARDIO.test(name) || !sets.length) return false;
      (res[name] = res[name] || []).push(...sets);
      return true;
    };
    let cur = '';
    let src = String(text || '').replace(/\r/g, '');
    if (ctx) src = src.replace(/【([^】]+)】/g, '[$1]');
    const chunks = src.split(/\n|\s\|\s|(?=\[)|\.\s+(?=[가-힣A-Za-z\[])|\s\/\s(?=[가-힣A-Za-z\[])|\s\u00b7\s/);
    for (let s of chunks) {
      s = String(s || '').trim().replace(/^[-\u2022]\s*/, '');
      if (!s || LEG_SKIP.test(s)) continue;
      if (ctx) {
        if (/^(?:→|평균|환산|요약|코멘트|총\s)/.test(s)) continue;
        // 숫자 없는 짧은 줄은 종목 제목이다(스쿼트(바벨), 숄더머신(머신))
        if (!/\d/.test(s) && /[가-힣A-Za-z]{2}/.test(s) && s.length <= 40 && !/^\[/.test(s) && !/[:：]\s*\S/.test(s)) {
          const t = tidyName(cleanLegacyName(s));
          if (t && !isJunkName(t) && !LEG_CARDIO.test(t)) cur = t;
          continue;
        }
        s = s.split(/→\s*(?=평균|환산|총|Vol|요약|볼륨|가중)/i)[0];
      }
      const bm = s.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (bm) {
        if (!ctx || !/^(?:근력|유산소|세부|메인\s*\d*|요약)/.test(bm[1].trim())) cur = ctx ? tidyName(cleanLegacyName(bm[1])) : cleanLegacyName(bm[1]);
        s = bm[2];
      }
      // 요약 괄호와 요약 꼬리, 빈 봉 워밍업은 뺀다
      s = s.replace(/\((?=[^)]*(?:총|평균|볼륨|Vol|세트|※|휴식))[^)]*\)/gi, ' ');
      s = s.split(/→\s*(?=총|Vol)|총\s*Vol|총\s*볼륨|총볼륨/i)[0];
      s = s.replace(/(?:워밍업\s*)?빈봉\s*[×xX]?\s*\d+\s*(?:번|회)?(?:\s*워밍업)?(?:\s*제외)?/g, ' ').replace(/→/g, ' ');
      s = s.replace(/,\s*세트간.*$/, '');
      if (!/\d/.test(s)) continue;
      let sets = [], first = -1;
      const mark = (i) => { if (first < 0 || i < first) first = i; };
      // ① 무게×세트 (횟수 목록)
      for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*kg\s*[×xX]\s*(\d+)\s*세트\s*\(([\d,\s/]+)\)/g)) { mark(m.index); for (const r of m[3].split(/[,/]/)) sets.push([+m[1], parseInt(r, 10)]); }
      if (!sets.length && ctx) {
        // ②+③ 섞인 줄(60kg: 11/10/10/8, 70kg×6)은 둘 다 읽어 순서대로 둔다
        const got = [];
        for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(?:kg)?\s*[×xX]\s*(\d+)(?!\s*세트|\d)/g)) got.push([m.index, [[+m[1], +m[2]]]]);
        for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*kg\s*:?\s*(\d+(?:\s*\/\s*\d+)*)(?![\d.]*\s*(?:kg|[×xX]|km|분|초|세트))/g)) got.push([m.index, m[2].split('/').map((r) => [+m[1], parseInt(r, 10)])]);
        got.sort((a, b) => a[0] - b[0]);
        for (const [i, ss] of got) { mark(i); sets.push(...ss); }
      }
      if (!sets.length) {
        // ② 무게×횟수 짝
        for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*(?:kg)?\s*[×xX]\s*(\d+)(?!\s*세트|\d)/g)) { mark(m.index); sets.push([+m[1], +m[2]]); }
      }
      if (!sets.length) {
        // ③ 무게 다음 횟수 목록 (50kg: 10/10/6, 65kg 3/4, 22.5kg 6)
        for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*kg\s*:?\s*(\d+(?:\s*\/\s*\d+)*)(?![\d.]*\s*(?:kg|[×xX]|km|분|초|세트))/g)) { mark(m.index); for (const r of m[2].split('/')) sets.push([+m[1], parseInt(r, 10)]); }
      }
      if (!sets.length && !/보\b|보\s|걸음|보행|kcal|bpm|심박|칼로리|거리|km|분|초|진단|골절|부상|통증|\d+월\s*\d+일/i.test(s)) {
        // ④ 횟수 목록 다음 (무게) 또는 (맨몸). 목록이 줄 끝에 있을 때만 읽는다(날짜 12/12, 천 단위 쉼표를 세트로 읽지 않게)
        const m = s.match(/(\d+(?:(?:\s*\/\s*|회\s*,\s*|,\s+)\d+)+)\s*회?\s*(?:\((\d+(?:\.\d+)?)\s*kg\)|\((?:맨몸|BW)\))?[\s.,]*$/i);
        if (m) { mark(m.index); const kg = m[2] ? +m[2] : 0; for (const r of m[1].split(/[\/,]/)) sets.push([kg, parseInt(r, 10)]); }
      }
      if (!sets.length) continue;
      let name = cleanLegacyName(s.slice(0, Math.max(0, first)));
      if (ctx) name = tidyName(name);
      if (!name || !/[가-힣A-Za-z]{2}/.test(name) || (ctx && isJunkName(name))) name = cur || fallbackName || '';
      if (LEG_CARDIO.test(name)) continue;
      add(name, sets);
    }
    return res;
  }
  // 세부 기록이 없거나 못 읽는 날은 메인 운동 1~5 의 숫자(무게, 세트, 평균 횟수)로 세트를 만든다
  function setsFromMains(mains) {
    const res = {};
    for (const m of mains || []) {
      if (!m || !m.name || LEG_CARDIO.test(m.name)) continue;
      const n = Math.round(+m.sets || 0), reps = Math.round(+m.reps || 0);
      if (!(n > 0 && n <= 20 && reps > 0 && reps <= 100)) continue;
      const kg = +m.kg > 1 ? +m.kg : 0;
      res[m.name] = Array.from({ length: n }, () => [kg, reps]);
    }
    return res;
  }
  // 노션 한 행에서 세트를 꺼낸다. from: detail(지금 모양), legacy(옛 모양), mains(메인 숫자로 만듦), ''(없음)
  function parseDetailAll(detail, mains) {
    let sets = parseSetsDetail(detail).sets;
    if (Object.keys(sets).length) return { sets, from: 'detail' };
    const fb = (mains || []).find((m) => m && m.name && !LEG_CARDIO.test(m.name));
    sets = parseLegacyDetail(detail, fb ? fb.name : '');
    if (Object.keys(sets).length) return { sets, from: 'legacy' };
    sets = setsFromMains(mains);
    if (Object.keys(sets).length) return { sets, from: 'mains' };
    return { sets: {}, from: '' };
  }
  // 같은 날 노션 행이 둘 이상이면 하나로 합친다(헬스장 + 풋살, 완료 + 휴식). 세트는 종목별로 이어 붙인다
  function mergeDayRecords(records) {
    const by = new Map();
    for (const r of records || []) {
      if (!r || !r.date) continue;
      const a = by.get(r.date);
      if (!a) { by.set(r.date, { ...r, sets: { ...(r.sets || {}) }, parts: [...(r.parts || [])], types: [...(r.types || [])], cardio: { ...(r.cardio || {}) }, rows: 1 }); continue; }
      for (const [k, v] of Object.entries(r.sets || {})) a.sets[k] = (a.sets[k] || []).concat(v);
      a.parts = [...new Set([...a.parts, ...(r.parts || [])])];
      a.types = [...new Set([...a.types, ...(r.types || [])])];
      const c = r.cardio || {};
      a.cardio = { min: (a.cardio.min || 0) + (c.min || 0) || null, km: round2((a.cardio.km || 0) + (c.km || 0)) || null };
      a.abs = (a.abs || 0) + (r.abs || 0) || null;
      a.detail = [a.detail, r.detail].filter((x) => String(x || '').trim()).join('\n');
      a.mains = (a.mains || []).concat(r.mains || []);
      if (!a.from || (a.from === 'mains' && r.from && r.from !== 'mains')) a.from = r.from || a.from;
      if ((!a.status || a.status !== '완료') && r.status === '완료') { a.status = r.status; a.pageUrl = r.pageUrl || a.pageUrl; a.time = r.time || a.time; }
      a.rows++;
    }
    return [...by.values()].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  }
  function parseDetailWarn(detail) {
    const { sets, declared } = parseSetsDetail(detail);
    const out = [];
    for (const [k, n] of Object.entries(declared)) if (sets[k] && sets[k].length !== n) out.push(`${k}: 요약 ${n}세트 ≠ 읽음 ${sets[k].length}세트`);
    return out;
  }

  // ---------- 2-2. 종목 이름 고치기 (앱 화면, 점수용. 노션에 가는 글과 헬스 코치 숫자는 바꾸지 않는다) ----------
  // 노션 AI 가 쓴 세부 기록에서 읽은 이름에 붙은 꼬리(메인 번호, 세트별, 세트 수, 원명, 신규운동)와 괄호 기호를 뗀다
  function tidyName(raw) {
    let s = String(raw || '').replace(/[\u00a0\u200b\u2007\u2009\u202f]/g, ' ').trim();
    s = s.replace(/^[\s\-\u2022*]+/, '').replace(/^\[(?:메인|세부)\s*\d*\]\s*/, '').replace(/[【】]/g, '');
    if (/\.\s/.test(s)) s = s.split(/\.\s+/).pop();
    s = s.replace(/^메인\s*\d\s*/, '')
      .replace(/\((?:메인|세부)\s*\d?\)/g, '')
      .replace(/\((?:신규\s*운동|맨몸|BW|복근)\)/gi, '')
      .replace(/\s*\d+\s*세트.*$/, '')
      .replace(/\s*[\u2014\u2013=].*$/, '')
      .replace(/\s*\(\s*원명.*$/, '')
      .replace(/\s*(?:세트별|워밍업)\s*$/, '')
      .replace(/\s+\d+(?:\.\d+)?\s*kg$/i, '')
      .replace(/[,;:.\s]+$/, '').replace(/\s{2,}/g, ' ').trim();
    return s;
  }
  const JUNK_NAME = /^(?:세트\s*\d*|세트별|평균.*|환산.*|워밍업.*|요약.*|총\s.*|\d.*)$/;
  function isJunkName(s) { s = String(s || '').trim(); return !s || !/[가-힣A-Za-z]{2}/.test(s) || JUNK_NAME.test(s); }
  const EQ_WORD = /^(?:머신|케이블|바벨|덤벨|스미스(?:\s*머신)?|밴드|machine|cable|barbell|dumbbell|smith)$/i;
  const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 쉼표에서 잘린 이름 조각(「후면 삼각근)」, 「ISO)」)과 「이름(원명」을 세부 기록 원문에서 다시 찾는다
  function unfragment(key, detail) {
    const k = String(key || '').trim(), text = String(detail || '');
    const om = k.match(/^(.*?)\s*\(\s*원명$/);
    if (om) {
      const mm = text.match(new RegExp(escRe(k) + '\\s*:\\s*([^\\n]*?\\))\\)\\s*:'));
      return mm ? mm[1].trim() : om[1].trim();
    }
    if (!/\)$/.test(k) || k.includes('(')) return k;
    const i = text.indexOf(k);
    if (i < 0) return k;
    const st = Math.max(text.lastIndexOf('\n', i), text.lastIndexOf('|', i), text.lastIndexOf('\u2022', i), text.lastIndexOf(']', i)) + 1;
    const m = text.slice(st, i + k.length).match(/^\s*(.*?)\(([^()]*)\)\s*$/);
    if (!m || !m[1].trim()) return k;
    const first = m[2].split(/[,/]/)[0].trim();
    return EQ_WORD.test(first) ? m[1].trim() + ' (' + first + ')' : m[1].trim();
  }
  // 노션 한 날의 세트 묶음(이름 > 세트)을 고친다. 이름을 다듬고, 「세트별」, 「세트1」, 「60kg」 같은 엉터리 이름이 있으면
  //   줄 단위 맥락 읽기로 다시 읽는다. 그래도 못 고치면 앞 종목(없으면 메인 1)에 붙이고 「평균」 줄은 버린다
  function repairSets(sets, detail, mains) {
    const keys = Object.keys(sets || {});
    if (!keys.length) return { sets: {}, fixed: false };
    const fb = (mains || []).find((m) => m && m.name && !LEG_CARDIO.test(m.name));
    const out = {}, list = [];
    let junk = 0, fixed = false, total = 0;
    for (const k of keys) {
      const n = tidyName(unfragment(k, detail));
      if (n !== k) fixed = true;
      const bad = isJunkName(n), avg = /^(?:평균|환산|요약)/.test(n);
      if (bad) junk++; else (out[n] = out[n] || []).push(...sets[k]);
      if (!avg) total += (sets[k] || []).length;
      list.push({ k, n, bad, avg });
    }
    if (!junk) return { sets: out, fixed };
    const lg = parseLegacyDetail(detail, fb ? tidyName(fb.name) : '', { ctx: true });
    const lgKeys = Object.keys(lg);
    const lgTotal = lgKeys.reduce((a, k) => a + lg[k].length, 0);
    if (lgKeys.length && !lgKeys.some((k) => isJunkName(tidyName(k))) && lgTotal >= Math.ceil(total * 0.6)) {
      const o2 = {};
      for (const k of lgKeys) { const n = tidyName(k); (o2[n] = o2[n] || []).push(...lg[k]); }
      return { sets: o2, fixed: true };
    }
    const o3 = {};
    let prev = fb ? tidyName(fb.name) : '';
    for (const x of list) {
      if (x.avg) continue;
      const n = x.bad ? prev : x.n;
      if (!n) continue;
      (o3[n] = o3[n] || []).push(...sets[x.k]);
      if (!x.bad) prev = x.n;
    }
    return { sets: o3, fixed: true };
  }

  // ---------- 2-3. 파운드 머신 (Hevy 와 같이 1lb = 1/2.2kg) ----------
  const LB_HEVY = 2.2;
  const toLb = (kg) => Math.round(+kg * LB_HEVY * 2) / 2;
  const fromLb = (lb) => Math.round((+lb / LB_HEVY) * 10) / 10;
  // 36.4kg(80lb), 40.9kg(90lb)처럼 파운드 핀을 kg 로 바꾼 값인가. 1.25kg 배수(원판 무게)는 뺀다
  function lbLike(kg) {
    kg = +kg;
    if (!(kg > 0)) return false;
    const lb = kg * LB_HEVY, plate = Math.abs(kg / 1.25 - Math.round(kg / 1.25));
    return Math.abs(lb - Math.round(lb / 5) * 5) <= 0.35 && plate > 0.03;
  }
  // 한 종목 기록의 무게가 대부분 파운드 핀이면 'lb'
  function unitOf(name, workouts) {
    const k = exKey(name);
    let n = 0, lb = 0;
    for (let i = (workouts || []).length - 1; i >= 0 && n < 40; i--) {
      for (const ex of workouts[i].exercises || []) {
        if (exKey(ex.name) !== k) continue;
        for (const s of ex.sets || []) { const kg = kgOf(s); if (!(kg > 0) || (s && s.type === 'w')) continue; n++; if (lbLike(kg)) lb++; }
      }
    }
    return n >= 3 && lb / n >= 0.6 ? 'lb' : 'kg';
  }

  // ---------- 2-4. 다음 무게 추천 (점진적 과부하: 횟수를 다 채우면 무게를 올린다) ----------
  // 목표 횟수: 단일 관절(레이즈, 플라이, 컬, 익스텐션) 10~15, 바벨과 스미스 5~8, 나머지 8~12
  const ISO_RE = /레이즈|플라이|펙덱|버터플라이|컬|익스텐션|킥백|푸시다운|크런치|카프|어브덕션|어덕션|슈러그|풀오버|raise|fly|curl|extension/i;
  function repRange(name) {
    if (ISO_RE.test(name)) return [10, 15];
    if (/바벨|스미스|barbell|smith/i.test(name)) return [5, 8];
    return [8, 12];
  }
  // 한 날 한 종목의 주 무게: 최고 무게 75% 이상 세트 중 가장 많이 든 무게(같으면 무거운 쪽). 피라미드로 해도 본 무게를 잡는다
  function workWeight(sets) {
    const ss = (sets || []).filter((s) => repsOf(s) > 0 && !(s && s.type === 'w'));
    const top = Math.max(0, ...ss.map(kgOf));
    if (!top) return { kg: 0, sets: ss };
    const cnt = new Map();
    for (const s of ss) { const k = round1(kgOf(s)); if (k >= top * 0.75) cnt.set(k, (cnt.get(k) || 0) + 1); }
    let best = 0, bn = 0;
    for (const [k, n] of cnt) if (n > bn || (n === bn && k > best)) { best = k; bn = n; }
    return { kg: best, sets: ss.filter((s) => Math.abs(kgOf(s) - best) < 0.05) };
  }
  // sessions: 이 종목의 지난 기록(최근 순) [{ date, sets }]. unit: 'kg' | 'lb'
  // 돌려주는 것: { kind: up|reps|deload|bw, kg, reps, lo, hi, text, why } 또는 null
  // range: 계획에 적힌 횟수 범위 [하한, 상한]. 없으면 종목으로 정한다
  function nextTarget(name, sessions, unit, range) {
    const last = (sessions || [])[0];
    if (!last || !last.sets || !last.sets.length) return null;
    const [lo, hi] = range && range[0] > 0 && range[1] >= range[0] ? range : repRange(name);
    const ww = workWeight(last.sets);
    if (!ww.sets.length) return null;
    const reps = ww.sets.map(repsOf);
    const minR = Math.min(...reps), maxR = Math.max(...reps);
    if (!(ww.kg > 0)) {
      return { kind: 'bw', kg: 0, reps: maxR + 1, lo, hi, text: '세트마다 1회씩 더', why: '지난번 ' + reps.join(', ') + '회' };
    }
    const lb = unit === 'lb';
    const step = lb ? 5 : /덤벨|dumbbell/i.test(name) ? 2 : 2.5;
    const show = (kg) => (lb ? toLb(kg) + 'lb' : fmtKg(kg) + 'kg');
    const addStep = (kg, d) => (lb ? fromLb(toLb(kg) + d * step) : round1(kg + d * step));
    // 정체: 최근 3번 주 무게가 오르지 않고 그 무게 총 횟수도 늘지 않았다
    const hist = (sessions || []).slice(0, 3).map((x) => workWeight(x.sets)).filter((x) => x.kg > 0);
    if (hist.length === 3 && minR < hi) {
      const sum = (x) => x.sets.reduce((a, s) => a + repsOf(s), 0);
      const flat = hist[0].kg <= hist[2].kg + 1e-9 && hist[1].kg <= hist[2].kg + 1e-9 && sum(hist[0]) <= sum(hist[2]) && sum(hist[1]) <= sum(hist[2]);
      if (flat) {
        const kg = lb ? fromLb(Math.max(step, Math.round((toLb(ww.kg) * 0.9) / step) * step)) : Math.max(step, Math.round((ww.kg * 0.9) / step) * step);
        return { kind: 'deload', kg, reps: Math.min(hi, lo + 2), lo, hi, text: show(kg) + '로 내려 다시 쌓기', why: show(ww.kg) + '에서 3번 제자리예요' };
      }
    }
    if (minR >= hi) {
      const kg = addStep(ww.kg, 1);
      return { kind: 'up', kg, reps: lo, lo, hi, text: '다음 무게 ' + show(kg) + ', ' + lo + '회부터', why: show(ww.kg) + ' 모든 세트 ' + hi + '회 이상 채웠어요' };
    }
    return { kind: 'reps', kg: ww.kg, reps: Math.min(hi, minR + 1), lo, hi, text: show(ww.kg) + ' 그대로, 세트마다 1회 더', why: '목표 ' + lo + '~' + hi + '회, 지난번 ' + reps.join(', ') + '회. 모두 ' + hi + '회가 되면 무게를 올려요' };
  }

  // ---------- 이름 맞추기 (헬스 코치 sameKind, nz) ----------
  const eqTag = (s) => /스미스|smith/i.test(s) ? 'S' : /머신|machine/i.test(s) ? 'M' : /케이블|cable/i.test(s) ? 'C' : /덤벨|dumbbell/i.test(s) ? 'D' : /바벨|barbell/i.test(s) ? 'B' : '';
  const nz = (s) => { let t = String(s || '').replace(/\((덤벨|dumbbell)\)/gi, '덤벨'); for (let i = 0; i < 3; i++) t = t.replace(/\([^()]*\)/g, ''); return t.replace(/[()\s]/g, '').replace(/렛/g, '랫').replace(/밴치/g, '벤치').replace(/컴$/, '컬').toLowerCase(); };
  const parenOf = (s) => { const m = String(s || '').match(/\(([^()]*)\)/); return m ? m[1] : ''; };

  // ---------- 3. 부위 ----------
  const GAUGE_MUSCLE = [['후면어깨', /리버스 ?(?:펙덱|플라이)|페이스 ?풀|리어/i], ['복근', /크런치|복근|플랭크|레그 ?레이즈|니 ?레이즈|데드 ?버그/i], ['어깨', /레터럴 ?레이즈|숄더|업라이트/i], ['팔', /트라이셉|벤치 ?딥|인클라인 ?(?:덤벨 ?|해머 ?)?컬/i], ['등', /체스트 ?서포티드.*로우|chest supported.*row/i], ['가슴', /벤치|인클라인|디클라인|펙덱|버터플라이|플라이|딥스|체스트|푸[시쉬] ?업|decline|덤벨 ?프레스/i], ['등', /랫|로우|row|턱걸이|풀 ?업|친 ?업|t ?바|풀 ?다운/i], ['하체', /스쿼트|레그|런지|데드|힙|카프|leg/i]];
  const ARM_RE = /컬|curl|푸[시쉬] ?다운|pushdown|트라이셉|삼두|이두|해머/i;
  const PART_LIST = ['하체', '가슴', '등', '어깨', '후면어깨', '팔', '복근', '기타'];
  function partOf(name, userDict) {
    name = String(name || '');
    if (userDict) {
      if (userDict[name]) return userDict[name];
      const k = nz(name);
      for (const key of Object.keys(userDict)) if (userDict[key] && nz(key) === k) return userDict[key];
    }
    for (const [p, re] of GAUGE_MUSCLE) if (re.test(name)) return p;
    if (ARM_RE.test(name)) return '팔';
    return '기타';
  }

  // ---------- 4. 본세트 ----------
  function workSets(sets) {
    sets = sets || [];
    const mx = Math.max(0, ...sets.map(kgOf));
    if (!mx) return sets.length;
    let i = 0; while (i < sets.length && kgOf(sets[i]) < 0.9 * mx) i++;
    return sets.length - i;
  }

  // ---------- 5. 주간 게이지 ----------
  function mergeByName(exercises, keepAll) {
    const m = new Map();
    for (const ex of exercises || []) {
      const sets = (ex.sets || []).filter((s) => keepAll || repsOf(s) > 0);
      if (!sets.length) continue;
      if (m.has(ex.name)) m.get(ex.name).push(...sets); else m.set(ex.name, sets.slice());
    }
    return m;
  }
  function weekGauge(workouts, monday, userDict) {
    const sunday = addDays(monday, 6);
    const g = {};
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < monday || w.date > sunday) continue;
      for (const [name, sets] of mergeByName(w.exercises)) {
        if (isCardioExercise(name, sets)) continue;
        const p = partOf(name, userDict);
        g[p] = (g[p] || 0) + workSets(sets);
      }
    }
    return g;
  }

  // ---------- 6. 볼륨 보존 역산 ----------
  function volumePreserve(sets) {
    const ss = (sets || []).filter((s) => repsOf(s) > 0);
    const S = ss.length;
    const R = ss.reduce((a, s) => a + repsOf(s), 0);
    const V = ss.reduce((a, s) => a + kgOf(s) * repsOf(s), 0);
    const r = S ? Math.round(R / S) : 0;
    if (!S) return { volume: 0, totalReps: 0, avgKg: null, sets: 0, reps: 0, recalc: null, errPct: 0, bodyweight: true };
    if (!ss.some((s) => kgOf(s) > 0)) return { volume: 0, totalReps: R, avgKg: null, sets: S, reps: r, recalc: null, errPct: 0, bodyweight: true };
    let W = round1(V / R);
    // v2.8 자가검증: 재계산이 총 Volume 의 ±5% 밖이면 W 를 V ÷ (S × r) 로 미세 보정한다(노션 스킬과 같은 값)
    if (V && Math.abs(W * S * r - V) / V > 0.05) W = round1(V / (S * r));
    const recalc = round1(W * S * r);
    const errPct = V ? round1(((recalc - V) / V) * 100) : 0;
    return { volume: round1(V), totalReps: R, avgKg: W, sets: S, reps: r, recalc, errPct, bodyweight: false };
  }

  // ---------- 유산소 종목 가려내기 ----------
  const CARDIO_NAME = /러닝|런닝|트레드밀|treadmill|\brun|cycl|bike|사이클|싸이클|로잉|rowing|elliptical|일립티컬|걷기|워킹|walk|천국의 계단|stair|줄넘기|jump rope|수영|swim|유산소|hiking|하이킹|등산|달리기|자전거|스피닝/i;
  const isCardioSet = (s) => !!s && ((+s.km > 0) || (+s.sec > 0 && !(+s.reps > 0) && !(+s.kg > 0)));
  function isCardioExercise(name, sets) {
    if (!sets || !sets.length) return false;
    if (Array.isArray(sets[0])) return false;
    if (sets.every((s) => isCardioSet(s))) return partOf(name) !== '복근' || /러닝|트레드밀|treadmill|run/i.test(name);
    return false;
  }

  // ---------- 7. 메인 고르기 ----------
  function exVolume(sets) {
    const ss = (sets || []).filter((s) => repsOf(s) > 0);
    const v = ss.reduce((a, s) => a + kgOf(s) * repsOf(s), 0);
    if (v > 0) return v;
    return ss.reduce((a, s) => a + repsOf(s), 0); // 맨몸은 횟수 합
  }
  function pickMains(exercises, partFn) {
    const pf = partFn || ((n) => partOf(n));
    const items = [];
    for (const [name, sets] of mergeByName(exercises)) {
      if (isCardioExercise(name, sets)) continue;
      const part = pf(name);
      const vp = volumePreserve(sets);
      items.push({ name, part, sets, volume: exVolume(sets), vp });
    }
    const abs = items.filter((x) => x.part === '복근');
    const absTotal = abs.reduce((a, x) => a + x.vp.totalReps, 0);
    const absOnly = abs.length > 0 && abs.length === items.length;
    // 복근 종목도 볼륨 순으로 메인에 넣는다(노션 기록 15일 중 11일이 그랬다, 케이블 크런치는 운동 목표도 있다).
    //   복근 횟수 합계는 따로 채운다. 근력 종목이 5개를 넘으면 복근은 뒤로 밀려 세부 기록에만 남는다
    let pool = items.slice();
    if (items.length - abs.length >= 5) pool = items.filter((x) => x.part !== '복근').concat(abs);
    pool.sort((a, b) => (items.length - abs.length >= 5 && (a.part === '복근') !== (b.part === '복근') ? (a.part === '복근' ? 1 : -1) : b.volume - a.volume));
    const parts = [...new Set(pool.map((x) => x.part))];
    let ordered = pool.slice();
    if (parts.length >= 2) {
      const first = pool[0];
      const second = pool.find((x) => x.part !== first.part);
      ordered = [first, second, ...pool.filter((x) => x !== first && x !== second)];
    }
    const mk = (x) => ({ name: x.name, part: x.part, kg: x.vp.avgKg, sets: x.vp.sets, reps: x.vp.reps, volume: x.volume });
    return { mains: ordered.slice(0, 5).map(mk), rest: ordered.slice(5).map(mk), absTotal, absOnly };
  }

  // ---------- 8. 세부 기록 글 ----------
  const cleanName = (n) => String(n || '').replace(/[|•→]/g, ' ').replace(/:/g, ' -').replace(/,\s+/g, ',').replace(/\s+/g, ' ').trim();
  function setsText(sets) {
    const ss = sets.filter((s) => repsOf(s) > 0);
    const allBw = ss.length > 0 && ss.every((s) => !(kgOf(s) > 0));
    if (allBw) return ss.length >= 2 ? '맨몸 ' + ss.map(repsOf).join(' / ') : '맨몸 0kg×' + repsOf(ss[0]);
    return ss.map((s) => fmtKg(kgOf(s)) + 'kg×' + repsOf(s)).join(' / ');
  }
  function exerciseLine(name, sets) {
    const vp = volumePreserve(sets);
    const head = '• ' + cleanName(name) + ': ' + setsText(sets);
    if (vp.bodyweight) return head + ' → 총 ' + vp.totalReps + '회 (' + vp.sets + '세트, 평균 ' + vp.reps + '회 → ' + vp.sets + '세트×' + vp.reps + '회)';
    return head + ' → 총 Volume ' + fmtInt(vp.volume) + 'kg (' + vp.sets + '세트, 총 ' + vp.totalReps + '회, 평균 ' + fmtKg(vp.avgKg) + 'kg → ' + vp.sets + '세트×' + vp.reps + '회)';
  }
  function manualCardio(workout) {
    const c = (workout && workout.cardio) || {};
    const min = round2((+c.min || 0) + (+c.sec || 0) / 60);
    return { min: min || null, km: +c.km || null, steps: +c.steps || null };
  }
  function cardioSummary(workout) {
    const c = manualCardio(workout);
    const bits = [];
    if (c.min) bits.push(c.min + '분');
    if (c.km) bits.push(c.km + 'km');
    if (c.steps) bits.push('걸음 ' + fmtInt(c.steps) + '보');
    return bits.join(', ');
  }
  // 그날 한 유산소를 하나씩(0.11.0, 홈과 요일 줄). 이름을 모르면 「유산소」, 풋살 날의 시간과 거리는 풋살 것이다
  function cardioItems(w) {
    const out = [];
    if (!w) return out;
    const add = (name, min, km, steps) => {
      const t = [];
      if (min > 0) t.push((min < 10 ? round1(min) : Math.round(min)) + '분');
      if (km > 0) t.push(round2(km) + 'km');
      if (steps > 0 && !(min > 0) && !(km > 0)) t.push('걸음 ' + fmtInt(steps) + '보');
      out.push({ name, min: round2(min || 0), km: round3(km || 0), text: t.join(', ') });
    };
    for (const [name, sets] of mergeByName(w.exercises, true)) {
      if (!isCardioExercise(name, sets)) continue;
      add(name === '유산소 기구' ? '유산소' : name, sets.reduce((a, s) => a + (+s.sec || 0) / 60, 0), sets.reduce((a, s) => a + (+s.km || 0), 0), 0);
    }
    const c = w.cardio || {}, min = (+c.min || 0) + (+c.sec || 0) / 60, any = min > 0 || +c.km > 0 || +c.steps > 0;
    if (w.futsal || any) add(w.futsal ? '풋살' : '유산소', min, +c.km || 0, +c.steps || 0);
    return out;
  }
  // 세부 기록의 유산소 종목 줄(「• 스피닝 (실내 자전거): 20분, 2.52km」)을 읽는다. 이름 없는 「유산소: …」, 풋살 줄은 합계라 읽지 않는다
  const CARDIO_LINE = /^[•\-]?\s*([^:]{1,40}?)\s*:\s*(?:([\d.]+)\s*분)?(?:\s*,\s*)?(?:([\d.]+)\s*km)?\s*$/i;
  function cardioLine(line) {
    if (/^\s*◦/.test(line || '')) return null; // 메모 줄은 종목이 아니다(0.14.0)
    const m = String(line || '').trim().match(CARDIO_LINE);
    if (!m || (!(+m[2] > 0) && !(+m[3] > 0)) || /^(유산소|풋살|축구|메모)$/.test(m[1]) || !CARDIO_NAME.test(m[1])) return null;
    return { name: m[1], sec: +m[2] > 0 ? Math.round(+m[2] * 60) : null, km: +m[3] > 0 ? +m[3] : null };
  }
  const cardioFromDetail = (detail) => String(detail || '').split(/\n+/).map(cardioLine).filter(Boolean);
  function detailText(day) {
    const out = [];
    const note = String((day && day.note) || '').replace(/[|•]/g, ' ').trim();
    if (note) note.split(/\n+/).forEach((l, i) => { if (l.trim()) out.push('◦ ' + (i === 0 ? '메모: ' : '') + l.trim()); });
    for (const [name, sets] of mergeByName(day.exercises, true)) {
      if (isCardioExercise(name, sets)) {
        const bits = [];
        const sec = sets.reduce((a, s) => a + (+s.sec || 0), 0), km = round3(sets.reduce((a, s) => a + (+s.km || 0), 0));
        if (sec) bits.push(round2(sec / 60) + '분');
        if (km) bits.push(km + 'km');
        out.push('• ' + cleanName(name) + ': ' + (bits.join(', ') || '기록'));
      } else if (sets.every((s) => !(repsOf(s) > 0))) {
        const secs = sets.map((s) => (+s.sec > 0 ? s.sec + '초' : '')).filter(Boolean);
        if (secs.length) out.push('• ' + cleanName(name) + ': ' + secs.join(' / '));
      } else out.push(exerciseLine(name, sets.filter((s) => repsOf(s) > 0)));
    }
    const cs = cardioSummary(day);
    if (day.futsal) out.push('• 풋살' + (cs ? ' ' + cs : ''));
    else if (cs) out.push('• 유산소: ' + cs);
    if (day.hevyUrl) out.push('• Hevy: ' + day.hevyUrl);
    return out.join('\n');
  }

  // ---------- 다른 앱 기록 파일(CSV) ----------
  // Hevy, Strong, FitNotes 가 내보낸 파일과 「날짜, 종목, 무게, 횟수」 머리글이 있는 표를 읽는다. 한 줄이 한 세트다.
  function parseCsv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/, 1)[0] || '';
    const cnt = (ch) => first.split(ch).length - 1;
    const sep = cnt(';') > cnt(',') ? ';' : cnt('\t') > cnt(',') ? '\t' : ',';
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some((x) => x.trim() !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell);
    if (row.some((x) => x.trim() !== '')) rows.push(row);
    return rows;
  }
  const CSV_COLS = [
    ['date', ['start time', 'date', 'workout date', '날짜', '일자', '운동 날짜']],
    ['exercise', ['exercise title', 'exercise name', 'exercise', '종목', '종목 이름', '운동', '운동 이름']],
    ['title', ['title', 'workout name', '제목', '루틴']],
    ['kg', ['weight kg', 'weight kgs', '무게 kg', '중량 kg']],
    ['lb', ['weight lbs', 'weight lb']],
    ['weight', ['weight', '무게', '중량']],
    ['wunit', ['weight unit', 'unit', '단위']],
    ['reps', ['reps', 'repetitions', '횟수', '반복']],
    ['stype', ['set type']],
    ['sorder', ['set order', '세트 종류']],
    ['dkm', ['distance km']],
    ['dmi', ['distance miles', 'distance mi']],
    ['dist', ['distance', '거리', '거리 km']],
    ['dunit', ['distance unit']],
    ['sec', ['duration seconds', 'seconds', '초']],
    ['dur', ['time', '시간']],
    ['xnote', ['exercise notes', 'notes', 'comment', '메모']],
    ['wnote', ['description', 'workout notes']],
  ];
  const csvHead = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9가-힣]+/g, ' ').trim();
  function csvDate(v) {
    v = String(v || '').trim();
    let m = /(20\d{2})[-./](\d{1,2})[-./](\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/.exec(v);
    if (m) return { date: m[1] + '-' + pad2(+m[2]) + '-' + pad2(+m[3]), time: m[4] ? pad2(+m[4]) + ':' + m[5] : '' };
    const d = parseHevyDate(v);
    return d && d.date ? { date: d.date, time: d.time || '' } : null;
  }
  // opts.unit: 'kg' | 'lb'. 단위를 적지 않은 파일(Strong)의 무게를 어떻게 읽을지
  function csvWorkouts(text, opts) {
    opts = opts || {};
    const rows = parseCsv(text);
    if (rows.length < 2) return { error: '읽을 줄이 없어요' };
    const heads = rows[0].map(csvHead);
    if (heads.includes('세부 기록')) return csvDayRows(rows, heads);
    const col = {};
    for (const [key, names] of CSV_COLS) {
      const i = heads.findIndex((h, j) => names.includes(h) && !Object.values(col).includes(j));
      if (i >= 0) col[key] = i;
    }
    if (col.date === undefined || col.exercise === undefined) return { error: '날짜와 종목 머리글을 찾지 못했어요' };
    const app = col.stype !== undefined && heads.includes('exercise title') ? 'Hevy' : col.sorder !== undefined && heads.includes('workout name') ? 'Strong' : heads.includes('category') ? 'FitNotes' : '표';
    const unitKnown = col.kg !== undefined || col.lb !== undefined || col.wunit !== undefined;
    const days = new Map();
    let sets = 0, bad = 0;
    const get = (r, k) => (col[k] === undefined ? '' : String(r[col[k]] == null ? '' : r[col[k]]).trim());
    const num = (s) => { if (s === '') return null; const n = toNum(s); return isFinite(n) ? n : null; };
    for (const r of rows.slice(1)) {
      const order = get(r, 'sorder');
      if (/rest/i.test(order)) continue;
      const d = csvDate(get(r, 'date'));
      const name = get(r, 'exercise');
      if (!d || !name) { bad++; continue; }
      let kg = num(get(r, 'kg'));
      if (kg === null && col.lb !== undefined) { const lb = num(get(r, 'lb')); kg = lb === null ? null : round1(lb * LB); }
      if (kg === null && col.weight !== undefined) {
        const w = num(get(r, 'weight'));
        const u = get(r, 'wunit').toLowerCase();
        kg = w === null ? null : (/lb/.test(u) || (!u && opts.unit === 'lb')) ? round1(w * LB) : w;
      }
      const reps = num(get(r, 'reps'));
      let km = num(get(r, 'dkm'));
      if (km === null && col.dmi !== undefined) { const mi = num(get(r, 'dmi')); km = mi === null ? null : Math.round(mi * 1609.344) / 1000; }
      if (km === null && col.dist !== undefined) {
        const v = num(get(r, 'dist')), u = get(r, 'dunit').toLowerCase();
        km = v === null ? null : /^m$|meter|미터/.test(u) ? v / 1000 : /mi/.test(u) ? Math.round(v * 1609.344) / 1000 : v;
      }
      let sec = num(get(r, 'sec'));
      if (sec === null && get(r, 'dur')) sec = parseDuration(get(r, 'dur'));
      if (!(reps > 0) && !(sec > 0) && !(km > 0)) continue;
      const st = (get(r, 'stype') + ' ' + order).toLowerCase();
      const type = /warm|^w\b|\bw$/.test(st) ? 'w' : /drop|^d\b|\bd$/.test(st) ? 'd' : /fail|^f\b|\bf$/.test(st) ? 'f' : 'n';
      if (!days.has(d.date)) days.set(d.date, { date: d.date, time: d.time, title: get(r, 'title'), note: '', hevyUrl: '', exercises: [], cardio: null, futsal: false, source: 'csv', from: app });
      const w = days.get(d.date);
      if (d.time && (!w.time || d.time < w.time)) w.time = d.time;
      const wn = get(r, 'wnote');
      if (wn && !w.note.split('\n').includes(wn)) w.note = w.note ? w.note + '\n' + wn : wn;
      let ex = w.exercises.find((e) => e.name === name);
      if (!ex) { ex = { name, note: '', sets: [] }; w.exercises.push(ex); }
      const xn = get(r, 'xnote');
      if (xn && !ex.note.includes(xn)) ex.note = ex.note ? ex.note + ' ' + xn : xn;
      ex.sets.push({ kg: kg > 0 ? kg : null, reps: reps > 0 ? Math.round(reps) : null, sec: sec > 0 ? Math.round(sec) : null, km: km > 0 ? km : null, type });
      sets++;
    }
    const workouts = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return { app, unitKnown, workouts, sets, bad, first: workouts.length ? workouts[0].date : '', last: workouts.length ? workouts[workouts.length - 1].date : '' };
  }

  // ---------- 노션 템플릿과 주고받는 CSV (하루 한 줄) ----------
  // 노션 템플릿 「운동 기록」 DB 의 속성 이름과 같다. 노션에서 「CSV 병합」으로 넣고, 노션에서 내보낸 CSV 를 다시 앱으로 가져온다.
  const NOTION_CSV_HEAD = ['이름', '날짜', '운동 유형', '부위', '종목', '세트 수', '볼륨(kg)', '유산소(분)', '유산소(km)', '세부 기록', '메모'];
  const csvCell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function notionCsv(workouts, userDict) {
    const out = [NOTION_CSV_HEAD.join(',')];
    for (const w of workouts || []) {
      if (!w || !/^\d{4}-\d{2}-\d{2}$/.test(w.date)) continue;
      const lifts = (w.exercises || []).filter((e) => !isCardioExercise(e.name, e.sets) && (e.sets || []).some((s) => repsOf(s) > 0));
      const sets = lifts.reduce((a, e) => a + e.sets.filter((s) => repsOf(s) > 0).length, 0);
      const vol = lifts.reduce((a, e) => a + exVolume(e.sets), 0);
      const c = cardioOf(w);
      const types = [];
      if (sets) types.push('근력');
      if (c.min || c.km) types.push('유산소');
      if (w.futsal) types.push('풋살');
      if (!types.length) continue;
      const parts = [...new Set(lifts.map((e) => partOf(e.name, userDict)).filter((p) => p !== '기타'))];
      const name = (+w.date.slice(5, 7)) + '월 ' + (+w.date.slice(8, 10)) + '일 운동';
      out.push([name, w.date, types.join(', '), parts.join(', '), lifts.map((e) => e.name).join(', '), sets || '', vol ? Math.round(vol) : '', c.min ? round1(c.min) : '', c.km ? round2(c.km) : '', detailText({ ...w, note: '' }), w.note || ''].map(csvCell).join(','));
    }
    return out.join('\n');
  }
  // 하루 한 줄 파일(노션 템플릿, 노션 운동 기록 DB 내보내기): 「세부 기록」 글을 세트로 읽는다
  function csvDayRows(rows, heads) {
    const idx = (names) => heads.findIndex((h) => names.includes(h));
    const iDate = idx(['날짜', 'work out date', 'workout date', 'date', '운동 날짜']), iDetail = heads.indexOf('세부 기록');
    const iMemo = idx(['메모']), iMin = idx(['유산소 분', '유산소 시간 분']), iKm = idx(['유산소 km', '유산소 거리 km']), iType = idx(['운동 유형', '운동유형']);
    if (iDate < 0) return { error: '날짜 머리글을 찾지 못했어요' };
    const cell = (r, i) => (i < 0 ? '' : String(r[i] == null ? '' : r[i]).trim());
    const num = (s) => { if (!s) return 0; const n = toNum(s); return isFinite(n) && n > 0 ? n : 0; };
    const days = new Map();
    let sets = 0, bad = 0;
    for (const r of rows.slice(1)) {
      const d = csvDate(cell(r, iDate));
      if (!d) { bad++; continue; }
      const detail = cell(r, iDetail);
      const exercises = Object.entries(parseDetailAll(detail, []).sets).map(([name, ss]) => ({ name, note: '', sets: ss.map(([kg, reps]) => ({ kg: kg || null, reps: reps || null, sec: null, km: null, type: 'n' })) }));
      const min = num(cell(r, iMin)), km = num(cell(r, iKm)), futsal = /풋살/.test(cell(r, iType));
      if (!exercises.length && !min && !km && !futsal) continue;
      const note = cell(r, iMemo) || noteFromDetail(detail, exercises.length > 0);
      const w = days.get(d.date) || { date: d.date, time: d.time, title: '', note: '', hevyUrl: '', exercises: [], cardio: null, futsal: false, source: 'csv', from: '노션' };
      for (const e of exercises) { const x = w.exercises.find((y) => y.name === e.name); if (x) x.sets.push(...e.sets); else w.exercises.push(e); sets += e.sets.length; }
      if (min || km) w.cardio = { min: ((w.cardio && w.cardio.min) || 0) + min, sec: 0, km: ((w.cardio && w.cardio.km) || 0) + km, steps: 0 };
      if (futsal) w.futsal = true;
      if (note && !w.note.includes(note)) w.note = w.note ? w.note + '\n' + note : note;
      days.set(d.date, w);
    }
    const workouts = [...days.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return { app: '노션', unitKnown: true, workouts, sets, bad, first: workouts.length ? workouts[0].date : '', last: workouts.length ? workouts[workouts.length - 1].date : '' };
  }

  // 노션 「세부 기록」에서 화면에 보일 메모만 고른다.
  // 앱이 쓴 글이면 ◦ 줄(메모)만, 근력 날은 종목 줄과 원본 링크를 빼고, 유산소, 풋살 날은 글을 그대로 둔다.
  // 기록 규칙 설명(디렉터 명시, 규칙에 따라 비움 같은 말)은 뺀다.
  function noteFromDetail(detail, hasSets) {
    let lines = String(detail || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return '';
    const runs = lines.map(cardioLine).filter(Boolean);
    lines = lines.filter((l) => !cardioLine(l)); // 유산소 종목 줄은 종목으로 들어온다
    const clean = (l) => l.replace(/^[•\-]\s*/, '')
      .replace(/\s*\((디렉터|추정 아님)[^)]*\)/g, '')
      .replace(/[\s,/]*(메인\s*1?\s*)?중량[^.]*규칙에 따라 비움\.?/g, '')
      .trim();
    // 화면에 필요 없는 기록 규칙, 출처, 검산 줄
    const junk = /(https?:\/\/|^(원본|Hevy)\s*:|매핑|메인\s*\d|슬롯|옵션에 없어|평균 계산 제외|^출처\s*:|Hevy|volume|vol\b|볼륨 검산|신규 목표 등록|세트 합계 \d+회 기입)/i;
    const keep = (l) => l && !junk.test(l) && !NOTE_CALC.test(l);
    if (lines.some((l) => /^◦/.test(l))) return noteTrim(lines.filter((l) => /^◦/.test(l)).map((l) => l.replace(/^◦\s*(메모:\s*)?/, '')).map(clean).filter(keep).join('\n'), runs);
    let out = lines.map(clean);
    // 근력 날: 세트 줄(무게×횟수), 종목 이름만 있는 줄은 세트로 이미 보인다
    if (hasSets) out = out.filter((l) => !/^[^:]{1,40}:\s*[\d.,]+\s*(kg|회|x|×|\/)/i.test(l) && !/\d\s*(kg)?\s*[×x]\s*\d/i.test(l) && !/^[\[【][^\]】]*[\]】]$/.test(l) && !(/^[^\d]{1,30}$/.test(l) && /\((머신|바벨|덤벨|케이블|스미스)/.test(l)));
    return out.filter(keep).join('\n');
  }

  // ---------- 9. 하루 기록 ----------
  function cardioOf(workout) {
    const c = (workout && workout.cardio) || {};
    let min = 0, km = 0;
    for (const ex of (workout && workout.exercises) || []) {
      if (!isCardioExercise(ex.name, ex.sets)) continue;
      for (const s of ex.sets) { min += (+s.sec || 0) / 60; km += +s.km || 0; }
    }
    min += (+c.min || 0) + (+c.sec || 0) / 60;
    km += +c.km || 0;
    const steps = +c.steps || 0;
    if (!km && steps) km = round1(steps * 0.00072);
    return { min: min ? round2(min) : null, km: km ? round3(km) : null, steps: steps || null };
  }
  const TAG_OF = { '하체': '하체', '가슴': '가슴', '등': '등', '어깨': '어깨', '후면어깨': '어깨', '복근': '복근' };
  function toDayRecord(workout, opts) {
    opts = opts || {};
    // 앱이 이름을 사전 이름으로 바꾼 종목(src 가 원래 이름)은 노션에 원래 이름으로 보낸다(헬스 코치, 운동 목표가 그 이름을 읽는다)
    if ((workout.exercises || []).some((ex) => ex && ex.src)) workout = { ...workout, exercises: workout.exercises.map((ex) => (ex && ex.src ? { ...ex, name: ex.src } : ex)) };
    const goalNames = opts.goalNames || [];
    const canon = (n) => canonicalName(n, goalNames, opts.aliasDict) || n;
    // 같은 운동 목표로 이어지는 종목(바벨과 스미스 머신 벤치 등)은 목표 이름으로 합쳐서 메인을 고른다
    const origOf = new Map();
    const exs = (workout.exercises || []).map((ex) => { const c = canon(ex.name); if (!origOf.has(c)) origOf.set(c, ex.name); return { ...ex, name: c }; });
    const pf = (n) => { const a = partOf(origOf.get(n) || n, opts.userDict); return a !== '기타' ? a : partOf(n, opts.userDict); };
    const picked = pickMains(exs, pf);
    const cardio = cardioOf(workout);
    const futsal = !!workout.futsal || /풋살|futsal/i.test(workout.title || '');
    let mains = picked.mains.map((m) => ({ name: m.name, kg: m.kg, sets: m.sets, reps: m.reps, hevyName: origOf.get(m.name) || m.name, part: m.part }));
    const hasStrength = mains.length > 0;
    // 부위 태그: 메인 순서대로, 복근은 끝
    const tags = [];
    for (const m of picked.mains) {
      const t = TAG_OF[m.part];
      if (t && t !== '복근' && !tags.includes(t)) tags.push(t);
    }
    const hasAbs = picked.absTotal > 0;
    if (!tags.length && picked.mains.some((m) => m.part === '팔')) tags.push('상체');
    if (hasAbs && !tags.includes('복근')) tags.push('복근');
    let parts = tags;
    const types = [];
    if (hasStrength) types.push('근력');
    if (futsal) {
      types.push('풋살');
      mains = [{ name: '풋살', kg: null, sets: null, reps: null, hevyName: '', part: '전신' }, ...mains].slice(0, 5);
      parts = ['전신', ...tags];
    }
    if (futsal || cardio.min || cardio.km) types.push('유산소');
    const names = mains.map((m) => m.name);
    const matched = names.filter((n) => goalNames.includes(n));
    const newGoals = names.filter((n) => !goalNames.includes(n));
    return {
      date: workout.date, time: workout.time || '',
      mains, absTotal: picked.absTotal || 0, parts, types,
      cardio, futsal, detail: detailText({ ...workout, futsal }),
      goalNames: matched, newGoals, note: workout.note || '',
    };
  }

  // ---------- 10. 운동 목표 이름 맞추기 ----------
  function matchGoal(hevyName, goalNames, aliasDict) {
    const name = String(hevyName || '').trim();
    if (aliasDict && Object.prototype.hasOwnProperty.call(aliasDict, name)) {
      const a = aliasDict[name];
      return a ? { name: a, how: 'alias' } : { name: null, how: 'new' };
    }
    const goals = goalNames || [];
    if (goals.includes(name)) return { name, how: 'exact' };
    const strip = (s) => String(s).replace(/\s+/g, '');
    const g3 = goals.find((g) => strip(g) === strip(name));
    if (g3) return { name: g3, how: 'nospace' };
    const hTag = eqTag(parenOf(name));
    const g4 = goals.find((g) => nz(g) === nz(name) && (!eqTag(parenOf(g)) || eqTag(parenOf(g)) === hTag));
    if (g4) return { name: g4, how: 'base' };
    return { name: null, how: 'none' };
  }
  function canonicalName(hevyName, goalNames, aliasDict) { return matchGoal(hevyName, goalNames, aliasDict).name; }
  // 지난 노션 기록에서 「Hevy 이름 → 그날 메인에 쓴 운동 목표 이름」 짝을 배운다(가져오기 때).
  //   1) 괄호를 뺀 이름이 같은 메인이 있고 그 메인이 지금 맞추기 결과와 다르면 그 메인으로
  //   2) 서로 못 맞춘 세부 종목 1개와 메인 1개가 남으면 둘을 잇는다. 같은 이름은 가장 최근 기록을 따른다
  function learnAliases(records, goalNames) {
    const goals = goalNames || [];
    const out = {};
    const recs = (records || []).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const r of recs) {
      const mains = (r.mains || []).map((m) => m && m.name).filter((n) => n && goals.includes(n));
      const names = Object.keys(r.sets || {});
      const usedM = new Set(), leftE = [];
      for (const e of names) {
        const now = matchGoal(e, goals, null).name;
        if (now && mains.includes(now)) { usedM.add(now); delete out[e]; continue; } // 최근에 제 이름 그대로 썼으면 별칭을 지운다
        const m = mains.find((x) => !usedM.has(x) && nz(x) === nz(e));
        if (m) { usedM.add(m); if (m !== e) out[e] = m; continue; }
        leftE.push(e);
      }
      const leftM = mains.filter((x) => !usedM.has(x));
      // 남은 짝은 「아직 어떤 목표에도 안 맞는 이름」이고 부위가 같을 때만 잇는다(노션 AI 가 메인에 없는 종목을 넣은 날 잘못 잇지 않게)
      if (leftE.length === 1 && leftM.length === 1 && leftE[0] !== leftM[0]) {
        const e = leftE[0], m = leftM[0], pe = partOf(e), pm = partOf(m);
        if (!matchGoal(e, goals, null).name && pe !== '기타' && pe === pm) out[e] = m;
      }
    }
    return out;
  }

  // ---------- 11. e1RM, 성장 ----------
  function e1rm(kg, reps) {
    kg = +kg; reps = +reps;
    if (!(kg > 0) || !(reps >= 3 && reps <= 12)) return null;
    return kg * (1 + reps / 30);
  }
  const GROWTH = [
    ['벤치', (n) => /벤치|bench/i.test(n) && !/인클라인|덤벨|스미스|incline|dumbbell|smith/i.test(n)],
    ['스쿼트', (n) => /스쿼트|squat/i.test(n) && !/불가리안|스플릿|split|bulgarian/i.test(n)],
    ['루마니안', (n) => /루마니안|romanian/i.test(n)],
  ];
  function weekBest(workouts, monday) {
    const sunday = addDays(monday, 6);
    const best = {};
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < monday || w.date > sunday) continue;
      for (const ex of w.exercises || []) {
        for (const [key, test] of GROWTH) {
          if (!test(ex.name)) continue;
          for (const s of ex.sets || []) {
            const e = e1rm(kgOf(s), repsOf(s));
            if (e !== null && (best[key] === undefined || e > best[key])) best[key] = e;
          }
        }
      }
    }
    return best;
  }
  function buildWeeks(workouts, mondays, userDict) {
    return mondays.map((monday) => ({ monday, gauge: weekGauge(workouts, monday, userDict), best: weekBest(workouts, monday) }));
  }

  // ---------- 12. 주간 점수 ----------
  const KEY3 = ['하체', '가슴', '등'];
  const THRESHOLDS = [0, 1, 3, 6, 10, 15];
  function hasGrowth(weeks, i) {
    const best = weeks[i].best || {};
    for (const k of Object.keys(best)) {
      const v = best[k];
      if (!isNum(v)) continue;
      const prior = weeks.slice(Math.max(0, i - 4), i).map((x) => x.best && x.best[k]).filter(isNum);
      if (prior.length && v > Math.max(...prior)) return true;
    }
    return false;
  }
  function weekScores(weeks) {
    let score = 0;
    return weeks.map((w, i) => {
      const g = w.gauge || {};
      const sum = KEY3.reduce((a, p) => a + Math.min(10, g[p] || 0), 0); // 30 이 만점
      // 쉼 주는 디렉터가 누른 「이번 주 쉼」만이다(R3). 운동을 안 한 주는 쉼이 아니라 과락이다
      const rest = !!w.rest;
      let delta = 0, growth = false, low = false;
      if (!rest) {
        low = KEY3.some((p) => (g[p] || 0) < 3);
        if (low) delta = -1;
        else {
          if (sum >= 24) delta += 1; else if (sum < 15) delta -= 1;
          growth = sum >= 24 && hasGrowth(weeks, i); // 성장 보너스는 좋은 주에만
          if (growth) delta += 1;
        }
      }
      score = Math.max(0, score + delta);
      const level = THRESHOLDS.filter((t) => score >= t).length;
      return { monday: w.monday, score, delta, rate: round2(sum / 30), growth, low, rest, level, nextAt: THRESHOLDS[level] === undefined ? null : THRESHOLDS[level] };
    });
  }

  // ---------- 13. 100점 점수 (v2, 2026-12-18 디렉터 선택 「주간 100점, 등급 2주 평균」) ----------
  // 주간 100점 = 부위 볼륨 60 + 꾸준함 20 + 성장 10 + 균형 10
  //  부위 볼륨: 목표 부위(기본 하체, 가슴, 등)에 60 을 똑같이 나눔. 부위마다 min(1, 본세트 / 목표 세트)
  //  꾸준함: min(1, 운동한 날 / 목표 일수) x 20. 유산소, 풋살만 한 날도 운동한 날이다
  //  성장: 어느 종목이든 추정 1RM 이 지난 4주 최고를 넘으면 10, 맨몸 최다 횟수만 늘면 5
  //  균형: 목표가 아닌 부위 중 3세트 이상 한 부위 비율 x 10 (목표가 6부위 전부면 10)
  // 캐릭터 그림 6단계는 지난 두 주(쉼 주 빼고) 평균으로 정한다: 30, 45, 60, 75, 90. 단계 이름은 화면에 쓰지 않는다(0.9.0)
  const SIX = ['하체', '가슴', '등', '어깨', '팔', '복근'];
  const LV_CUT = [0, 30, 45, 60, 75, 90];
  const SCORE_GOAL = { parts: ['하체', '가슴', '등'], sets: 10, days: 3 };
  function six(g) {
    g = g || {};
    return { '하체': g['하체'] || 0, '가슴': g['가슴'] || 0, '등': g['등'] || 0, '어깨': (g['어깨'] || 0) + (g['후면어깨'] || 0), '팔': g['팔'] || 0, '복근': g['복근'] || 0 };
  }
  const exKey = (name) => nz(name) + '|' + eqTag(parenOf(name)) + (/어시스트|assist/i.test(parenOf(name)) ? 'A' : ''); // 풀 업과 풀 업 (어시스트)는 다른 종목이다
  const hasLift = (w) => !!w && (w.exercises || []).some((ex) => !isCardioExercise(ex.name, ex.sets) && (ex.sets || []).some((s) => repsOf(s) > 0));
  function isActiveDay(w) {
    if (!w) return false;
    const c = w.cardio || {};
    return hasLift(w) || !!w.futsal || +c.min > 0 || +c.km > 0 || +c.sec > 0 || (w.exercises || []).some((ex) => isCardioExercise(ex.name, ex.sets));
  }
  // 기간 안 종목별 최고: 추정 1RM(e1), 맨몸 최다 횟수(bw). 워밍업 세트는 뺀다
  function bests(workouts, from, to) {
    const out = {};
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < from || w.date > to) continue;
      for (const ex of w.exercises || []) {
        if (isCardioExercise(ex.name, ex.sets)) continue;
        const k = exKey(ex.name);
        for (const s of ex.sets || []) {
          const kg = kgOf(s), r = repsOf(s);
          if (!(r > 0) || (s && s.type === 'w')) continue;
          const o = out[k] || (out[k] = { name: ex.name, e1: 0, bw: 0, byKg: {} });
          if (kg > 0) { const e = e1rm(kg, r); if (e && e > o.e1) { o.e1 = e; o.name = ex.name; } }
          else if (r > o.bw) o.bw = r;
          const kk = String(round1(kg));
          if (!(o.byKg[kk] >= r)) o.byKg[kk] = r;
        }
      }
    }
    return out;
  }
  function weekScore100(workouts, monday, opt) {
    opt = opt || {};
    const goalParts = (opt.parts && opt.parts.length ? opt.parts : SCORE_GOAL.parts).filter((p) => SIX.includes(p));
    const goalSets = +opt.sets || SCORE_GOAL.sets, goalDays = +opt.days || SCORE_GOAL.days;
    const sunday = addDays(monday, 6);
    // 부상 모드: 그 주에 걸친 부상 부위는 목표와 균형에서 뺀다. 부위 볼륨 60점은 남은 목표 부위로 나눈다
    const injured = [...new Set((opt.injuries || []).filter((x) => x && SIX.includes(x.part) && (!x.from || x.from <= sunday) && (!x.to || x.to >= monday)).map((x) => x.part))];
    const parts = goalParts.filter((p) => !injured.includes(p));
    const g = six(weekGauge(workouts, monday, opt.userDict));
    const days = (workouts || []).filter((w) => w && w.date >= monday && w.date <= sunday && isActiveDay(w)).length;
    const per = parts.length ? 60 / parts.length : 0, partPts = {};
    let vol = 0;
    for (const p of parts) { partPts[p] = round1(per * Math.min(1, g[p] / goalSets)); vol += per * Math.min(1, g[p] / goalSets); }
    if (!parts.length) vol = 60 * Math.min(1, days / goalDays); // 목표 부위가 모두 부상이면 나온 날로 대신한다
    const cons = 20 * Math.min(1, days / goalDays);
    // 성장은 자주 하는 종목(지난 8주 날 수 위 4개)만 본다. 종목을 많이 한다고 성장 점수가 쉽게 나오지 않게
    const keys = new Set(opt.keyLifts || freqLifts(workouts, addDays(monday, -56), addDays(monday, -1), 4).map((x) => x.key));
    const cur = bests(workouts, monday, sunday), prior = bests(workouts, addDays(monday, -28), addDays(monday, -1));
    const prs = [], repPrs = [];
    for (const k of Object.keys(cur)) {
      const c = cur[k], p = prior[k];
      if (!p || !keys.has(k)) continue;
      if (c.e1 > 0 && p.e1 > 0 && c.e1 > p.e1 + 1e-9) { prs.push({ name: c.name, from: round1(p.e1), to: round1(c.e1) }); continue; }
      for (const kk of Object.keys(c.byKg)) {
        if (p.byKg[kk] > 0 && c.byKg[kk] > p.byKg[kk]) { repPrs.push({ name: c.name, kg: +kk, from: p.byKg[kk], to: c.byKg[kk] }); break; }
      }
    }
    const growth = prs.length ? 10 : repPrs.length ? 5 : 0;
    const others = SIX.filter((p) => !goalParts.includes(p) && !injured.includes(p));
    const balHit = others.filter((p) => g[p] >= 3);
    const bal = others.length ? (10 * balHit.length) / others.length : 10;
    const r = Math.round;
    const total = Math.min(100, r(vol) + r(cons) + growth + r(bal));
    return { monday, total, vol: r(vol), cons: r(cons), growth, bal: r(bal), g, days, parts, goalSets, goalDays, partPts, prs, repPrs, others, balHit, injured };
  }
  const level100 = (avg) => LV_CUT.filter((t) => +avg >= t).length; // 1~6
  // 주마다 점수와 그 주에 보이는 등급(지난 두 주 평균, 쉼 주 뺀다). 마지막 주는 진행 중이어도 된다
  function scoreHistory(workouts, mondays, opt, restWeeks) {
    const rest = new Set(restWeeks || []);
    const list = mondays.map((m) => ({ ...weekScore100(workouts, m, opt), rest: rest.has(m) }));
    list.forEach((w, i) => {
      const prev = list.slice(0, i).filter((x) => !x.rest).slice(-2);
      w.basis = prev.length ? Math.round(prev.reduce((a, x) => a + x.total, 0) / prev.length) : null;
      w.level = w.basis === null ? 1 : level100(w.basis);
      w.lastTotal = prev.length ? prev[prev.length - 1].total : null;
    });
    return list;
  }
  // 다음 주 등급 기준이 cut 에 닿으려면 이번 주에 몇 점이 필요한가(지난 주 점수 last 와 평균)
  function needThisWeek(cut, lastTotal) {
    if (lastTotal === null || lastTotal === undefined) return cut;
    return Math.max(0, 2 * cut - lastTotal);
  }
  // 추정 1RM 신기록이 나온 날(종목별 처음 기록은 기준이라 빼고, 그 뒤 넘은 날만)
  function prTimeline(workouts) {
    const best = {}, ev = [];
    const ws = (workouts || []).filter((w) => w && w.date).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const w of ws) {
      const day = {};
      for (const ex of w.exercises || []) {
        if (isCardioExercise(ex.name, ex.sets)) continue;
        const k = exKey(ex.name);
        for (const s of ex.sets || []) {
          if (s && s.type === 'w') continue;
          const e = e1rm(kgOf(s), repsOf(s));
          if (e && (!day[k] || e > day[k].e1)) day[k] = { e1: e, kg: kgOf(s), reps: repsOf(s), name: ex.name };
        }
      }
      for (const k of Object.keys(day)) {
        const d = day[k], b = best[k];
        if (b !== undefined && d.e1 > b + 1e-9) ev.push({ date: w.date, key: k, name: d.name, e1: round1(d.e1), prev: round1(b), kg: d.kg, reps: d.reps });
        if (b === undefined || d.e1 > b) best[k] = d.e1;
      }
    }
    return ev;
  }
  // 주마다 한 종목(exKey)의 추정 1RM 최고. 없으면 null
  function e1rmSeries(workouts, key, mondays) {
    return mondays.map((m) => { const b = bests(workouts, m, addDays(m, 6))[key]; return b && b.e1 > 0 ? round1(b.e1) : null; });
  }
  // 근력 종목(맨몸 포함) 중 기간 안 많이 한 순서(날 수)
  function freqLifts(workouts, from, to, n) {
    const c = {};
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < from || w.date > to) continue;
      const seen = new Set();
      for (const ex of w.exercises || []) {
        if (isCardioExercise(ex.name, ex.sets) || !(ex.sets || []).some((s) => repsOf(s) > 0)) continue;
        const k = exKey(ex.name);
        if (seen.has(k)) continue; seen.add(k);
        c[k] = c[k] || { key: k, name: ex.name, n: 0, last: '' };
        c[k].n++; if (w.date >= c[k].last) { c[k].last = w.date; c[k].name = ex.name; }
      }
    }
    return Object.values(c).sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)).slice(0, n || 4);
  }
  // 무게를 단 종목 중 많이 한 순서(날 수)
  function topLifts(workouts, from, n) {
    const c = {};
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < from) continue;
      const seen = new Set();
      for (const ex of w.exercises || []) {
        if (isCardioExercise(ex.name, ex.sets)) continue;
        if (!(ex.sets || []).some((s) => e1rm(kgOf(s), repsOf(s)))) continue;
        const k = exKey(ex.name);
        if (seen.has(k)) continue; seen.add(k);
        c[k] = c[k] || { key: k, name: ex.name, n: 0, last: '' };
        c[k].n++; if (w.date >= c[k].last) { c[k].last = w.date; c[k].name = ex.name; }
      }
    }
    return Object.values(c).sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1)).slice(0, n || 4);
  }

  // ---------- 0.5.0 (2026-12-22): 식단멱살 틀 2차(성적표, 연속 주, 알림, 메모 거르기) ----------
  // 날짜 두 개 사이 날 수(b - a)
  function daysBetween(a, b) {
    const t = (d) => { const [y, m, dd] = String(d).split('-').map(Number); return Date.UTC(y, m - 1, dd); };
    return Math.round((t(b) - t(a)) / 86400000);
  }
  // 요일 번호(0 일요일 ~ 6 토요일)
  function dowNum(d) { const [y, m, dd] = String(d).split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay(); }
  // 화면에 보일 메모: 노션 AI 가 적은 볼륨 계산, 검산 줄은 뺀다. 저장된 메모는 그대로 두고 보일 때만 거른다
  const NOTE_CALC = /^(총\s*\d+\s*세트|총\s*[\d,.]+\s*kg|실제\s*총\s*\d|볼륨\s*(보존|환산|검산|계산)|실제\s*평균\s*중량|세트\s*합계)|볼륨\s*보존|속성\s*중량|역산|볼륨\s*[\d,.]+\s*kg\s*$|\d\.\d{5,}\s*kg/i;
  function noteView(note) {
    return String(note || '').split(/\n+|\s+\/\s+/).map((l) => l.trim()).filter((l) => l && !NOTE_CALC.test(l)).join('\n');
  }
  // 메모에서 그날 종목과 같은 유산소 줄(「유산소 기구: 20.1분, 2km」)을 뺀다(0.14.0). 종목을 고쳐도 메모에 옛 값이 남아 어긋나서다
  function noteTrim(note, exercises) {
    const ks = new Set((exercises || []).map((e) => exKey(e.name)));
    if (!note || !ks.size) return String(note || '');
    const dup = (p) => { const c = cardioLine(p.replace(/^\s*메모:\s*/, '')); return !!c && ks.has(exKey(c.name)); };
    return String(note).split('\n').map((l) => { const ps = l.split(/\s+\/\s+/); return ps.some(dup) ? ps.filter((p) => !dup(p)).join(' / ') || null : l; }).filter((l) => l !== null).join('\n').trim();
  }
  // 가장 무거운 본세트의 자리(같으면 횟수가 많은 것). 견줄 것이 없거나 모두 같으면 -1
  function bestSet(sets) {
    const l = (sets || []).map((s, i) => ({ i, kg: kgOf(s), r: repsOf(s), w: s && s.type === 'w' })).filter((x) => x.r > 0 && !x.w);
    if (l.length < 2 || l.every((x) => x.kg === l[0].kg && x.r === l[0].r)) return -1;
    return l.reduce((a, x) => (x.kg > a.kg || (x.kg === a.kg && x.r > a.r) ? x : a)).i;
  }
  // 받침이 있으면 a, 없으면 b (은/는, 이/가, 을/를)
  function josa(word, a, b) {
    const c = String(word || '').trim().slice(-1).charCodeAt(0);
    if (!(c >= 0xac00 && c <= 0xd7a3)) return b;
    return (c - 0xac00) % 28 ? a : b;
  }
  // 주 목표 일수를 채운 주가 몇 주 이어졌나. 진행 중인 이번 주는 이미 채웠을 때만 센다. 쉼 주는 건너뛴다
  function goalStreak(list) {
    let n = 0;
    for (let i = (list || []).length - 1; i >= 0; i--) {
      const w = list[i];
      if (!w || w.rest) continue;
      const met = w.days >= w.goalDays;
      if (i === list.length - 1 && !met) continue;
      if (!met) break;
      n++;
    }
    return n;
  }
  // 한 주 성적표(식단멱살 「지난주 성적표」와 같은 틀): 점수, 운동한 날, 본세트, 볼륨, 가장 센 날, 결론 한 줄, 이번 주 한 가지
  // prevTotal 은 그 전 주 점수(없으면 null)
  function weekReport(workouts, monday, opt, prevTotal) {
    const w = weekScore100(workouts, monday, opt);
    const sunday = addDays(monday, 6);
    const act = (workouts || []).filter((x) => x && x.date >= monday && x.date <= sunday && isActiveDay(x));
    let vol = 0, best = null, liftDays = 0;
    for (const d of act) {
      let ds = 0, dv = 0;
      for (const ex of d.exercises || []) {
        if (isCardioExercise(ex.name, ex.sets)) continue;
        for (const s of ex.sets || []) { const r = repsOf(s); if (!(r > 0) || (s && s.type === 'w')) continue; ds++; dv += setLoad(ex.name, s, bwAt(opt && opt.weights, d.date)) * r; }
      }
      vol += dv;
      if (ds) { liftDays++; if (!best || ds > best.sets || (ds === best.sets && dv > best.vol)) best = { date: d.date, sets: ds, vol: Math.round(dv) }; }
    }
    const sets = SIX.reduce((a, p) => a + (w.g[p] || 0), 0);
    const ratio = (p) => (w.goalSets ? (w.g[p] || 0) / w.goalSets : 1);
    const weak = w.parts.slice().sort((a, b) => ratio(a) - ratio(b))[0];
    const allFull = w.parts.length > 0 && w.parts.every((p) => ratio(p) >= 1);
    const pr = w.prs[0] || null, rp = w.repPrs[0] || null;
    const good = w.days >= w.goalDays ? '운동 ' + w.goalDays + '일 목표를 채웠고'
      : pr ? pr.name + ' 기록을 넘었고'
      : allFull ? '목표 부위를 다 채웠고' : '';
    const bad = !act.length ? '운동한 날이 없어요'
      : weak && ratio(weak) < 0.5 ? weak + josa(weak, '은', '는') + ' ' + (w.g[weak] || 0) + '세트뿐이에요'
      : w.days < w.goalDays ? '운동한 날이 ' + w.days + '일이에요'
      : weak && ratio(weak) < 1 ? weak + ' 세트가 조금 모자라요' : '';
    const line = good && bad ? good + ', ' + bad : good ? good.replace(/고$/, '어요') : bad || '고르게 잘 채운 한 주였어요';
    const todo = weak && ratio(weak) < 1 ? '이번 주 ' + weak + ' ' + w.goalSets + '세트 채우기'
      : w.days < w.goalDays ? '이번 주 ' + w.goalDays + '일 운동하기'
      : !pr && !rp ? '자주 하는 종목 하나 무게 올려 보기'
      : '지금처럼 주 ' + w.goalDays + '일 이어가기';
    const delta = prevTotal === null || prevTotal === undefined ? null : w.total - prevTotal;
    return { monday, sunday, n: act.length, liftDays, days: w.days, goalDays: w.goalDays, total: w.total, delta, sets, vol: Math.round(vol), best, prs: w.prs, repPrs: w.repPrs, weak, line, todo, score: w };
  }
  // 폰 알림 계획(앞으로 7일). 식단멱살 buildNotifs 와 같은 생각: 매번 다시 계산해 통째로 다시 예약한다
  // cfg: { on, byPlan, days:[요일 번호], time:'19:00', weekly, idle }, ctx: { today, now:'HH:MM', trained:[날짜], lastActive, weekly:{title, body}, plan:{ 날짜: {title, body} } }
  const NOTIF_ID = { remind: 8100, idle: 8200, weekly: 8300 };
  function buildNotifs(cfg, ctx) {
    if (!cfg || !cfg.on || !ctx || !ctx.today) return [];
    const out = [], today = ctx.today, now = ctx.now || '00:00', time = cfg.time || '19:00';
    const trained = new Set(ctx.trained || []);
    const future = (d, t) => d > today || (d === today && t > now);
    // 쉰 날 알림: 마지막 운동 뒤 4일째(내일까지 쉬면 흐물). 이미 지났으면 다음 알림 시각에 한 번
    let idleDate = null;
    if (cfg.idle !== false && ctx.lastActive) {
      let d = addDays(ctx.lastActive, 4);
      if (!future(d, time)) d = future(today, time) ? today : addDays(today, 1);
      if (daysBetween(today, d) <= 6) {
        idleDate = d;
        const idle = daysBetween(ctx.lastActive, d);
        out.push({ id: NOTIF_ID.idle, kind: 'idle', date: d, time, title: idle + '일째 쉬고 있어요', body: idle >= 5 ? '캐릭터가 흐물해졌어요. 가볍게 한 번만 해도 돌아와요' : '내일까지 쉬면 캐릭터가 흐물해져요. 오늘 가볍게 해 볼까요' });
      }
    }
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const p = ctx.plan && cfg.byPlan !== false ? ctx.plan[d] : null; // 계획이 있으면 요일 대신 계획한 날에 그날 할 것을 알린다
      if (!(ctx.plan && cfg.byPlan !== false ? p : (cfg.days || []).includes(dowNum(d))) || trained.has(d) || d === idleDate || !future(d, time)) continue;
      out.push({ id: NOTIF_ID.remind + i, kind: 'remind', date: d, time, title: p ? p.title : '오늘은 운동하는 날이에요', body: p ? p.body : '세트를 채우면 이번 주 계획이 채워져요' });
    }
    if (cfg.weekly !== false) {
      for (let i = 0; i < 8; i++) {
        const d = addDays(today, i);
        if (dowNum(d) !== 1 || !future(d, '08:30')) continue;
        const wk = ctx.weekly || {};
        out.push({ id: NOTIF_ID.weekly, kind: 'weekly', date: d, time: '08:30', title: wk.title || '지난주 성적표가 나왔어요', body: wk.body || '점수와 이번 주 한 가지를 확인해 보세요' });
        break;
      }
    }
    return out.sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
  }

  // ---------- 14. 요일 계획과 실적 (0.9.0, 2026-12-22 디렉터 「계획을 먼저 월화수목금토일로, 실적이 나오면 맞춰 준다」) ----------
  // 계획: { v, src, at, days: { 요일(0 일 ~ 6 토): { k: 'lift' | 'cardio', t, fut, opt, alt, x: [{ n, p, s, kg, r, lo, hi }] } } }. 없는 요일은 쉬는 날
  //   src: goals(노션 운동 목표 표), auto(지난 기록), tpl(처음 쓰는 사람 기본), my(직접 고침). opt: 빠져도 밀린 것으로 세지 않는다
  // 그 주만의 사정(wk): { days: 그 주 계획 사본, own: { 요일: 바꾼 하루 | null(쉼) }, mv: { 요일: 옮긴 요일 }, skip: [요일], at: 계획을 만든 날 }
  const WEEK = [1, 2, 3, 4, 5, 6, 0];
  const p6 = (p) => (p === '후면어깨' ? '어깨' : p);
  const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
  const hasCardio = (w) => { const c = w.cardio || {}; return !!w.futsal || +c.min > 0 || +c.km > 0 || +c.sec > 0 || (w.exercises || []).some((e) => isCardioExercise(e.name, e.sets)); };
  // 하루 이름: 세트가 절반 넘는 부위. 섞여 있으면 상체, 전신, 선택하는 날이면 보강
  function dayTitle(d, userDict) {
    if (!d) return '쉼';
    if (d.k === 'cardio') return d.t || (d.fut ? '풋살' : '유산소');
    const g = {};
    for (const e of d.x || []) { const p = p6(e.p || partOf(e.n, userDict)); g[p] = (g[p] || 0) + (+e.s || 0); }
    const ks = Object.keys(g).sort((a, b) => g[b] - g[a]), n = sum(ks, (k) => g[k]);
    if (!ks.length) return '운동';
    if (ks.length === 1 || g[ks[0]] > n / 2) return ks[0];
    return d.opt ? '보강' : g['하체'] ? '전신' : '상체';
  }
  function planDays(plan, wk) {
    const base = (wk && wk.days) || (plan && plan.days) || {}, own = (wk && wk.own) || {}, out = {};
    for (const d of WEEK) {
      const v = Object.prototype.hasOwnProperty.call(own, d) ? own[d] : base[d];
      if (v && (v.k === 'cardio' || (v.x || []).length)) out[d] = v;
    }
    return out;
  }
  // 실적에서 보여 줄 세트 하나: 가장 무거운 세트(같으면 횟수가 많은 쪽)
  function topSet(sets) {
    let b = null;
    for (const s of sets || []) if (repsOf(s) > 0 && (!b || kgOf(s) > kgOf(b) || (kgOf(s) === kgOf(b) && repsOf(s) > repsOf(b)))) b = s;
    return b ? { kg: kgOf(b), reps: repsOf(b) } : null;
  }
  const SES_MIN = 0.5; // 계획한 세트의 절반부터 「계획한 운동」 1번으로 센다(홈, 성적표, 공유 그림이 같은 수를 쓴다)
  // 한 주의 계획과 실적을 맞춘다. 세트는 본세트(weekGauge 와 같은 셈)로 센다.
  //   1) 그날 계획한 세션부터 채운다: 같은 종목 → 기구만 다른 종목 → 같은 부위의 다른 종목
  //   2) 남은 세트는 앞서 밀린 세션을 채운다
  //   3) 앞으로 할 세션은 절반 넘게 했을 때만 당겨서 한 것으로 본다(가슴을 조금 더 했다고 금요일 계획이 채워지지 않게)
  // opt: { userDict, injuries, rest }
  function planWeek(plan, wk, workouts, monday, today, opt) {
    opt = opt || {}; wk = wk || {};
    const days = planDays(plan, wk), mv = wk.mv || {}, skip = new Set((wk.skip || []).map(Number));
    const dict = opt.userDict, sunday = addDays(monday, 6), dateOf = (d) => addDays(monday, (d + 6) % 7);
    const hurtOn = (p, d) => (opt.injuries || []).some((x) => x && x.part === p && (!x.from || x.from <= d) && (!x.to || x.to >= d));
    const ses = WEEK.filter((d) => days[d]).map((id) => {
      const d = days[id], to = mv[id] === undefined ? id : +mv[id], date = dateOf(to);
      const x = d.k === 'lift' ? (d.x || []).map((e) => {
        const p = e.p || partOf(e.n, dict), g = p6(p);
        return { ...e, p, g, s: +e.s || 0, key: exKey(e.n), base: nz(e.n), hurt: hurtOn(g, date), d: 0, by: [], same: false, top: null };
      }) : [];
      const on = x.filter((e) => !e.hurt);
      return { id, dow: to, date, at: date, moved: to !== id, k: d.k, fut: !!d.fut, opt: !!d.opt, alt: d.alt || null, t: dayTitle(d, dict), x, on, p: sum(on, (e) => e.s), d: 0, doneDate: '', skip: skip.has(id) };
    });
    const recs = (workouts || []).filter((w) => w && w.date >= monday && w.date <= sunday).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    const byDate = {};
    for (const w of recs) {
      const pool = [];
      for (const [name, sets] of mergeByName(w.exercises)) {
        if (isCardioExercise(name, sets)) continue;
        const n = workSets(sets);
        if (n > 0) pool.push({ name, key: exKey(name), base: nz(name), g: p6(partOf(name, dict)), n, sets });
      }
      const total = sum(pool, (q) => q.n);
      const SAME = [(e, q) => e.key === q.key, (e, q) => e.base === q.base, (e, q) => e.g === q.g && q.g !== '기타'];
      const take = (s) => {
        let got = 0;
        SAME.forEach((ok, lv) => { for (const e of s.on) for (const q of pool) {
          const k = q.n > 0 && ok(e, q) ? Math.min(e.s - e.d, q.n) : 0;
          if (k <= 0) continue;
          e.d += k; q.n -= k; got += k;
          if (!e.by.includes(q.name)) e.by.push(q.name);
          if (!e.top) { e.top = topSet(q.sets); e.same = lv < 2; }
        } });
        if (got) { s.d += got; s.doneDate = s.doneDate || w.date; }
      };
      const cover = (s) => {
        const have = {}; for (const q of pool) have[q.g] = (have[q.g] || 0) + q.n;
        let c = 0; for (const e of s.on) { const k = Math.min(e.s - e.d, have[e.g] || 0); have[e.g] -= k; c += k; }
        return s.p ? c / s.p : 0;
      };
      const lifts = ses.filter((s) => s.k === 'lift' && s.p > 0);
      for (const s of lifts) if (s.date === w.date && !s.skip) take(s);
      for (const s of lifts) if (s.date < w.date && !s.skip && s.d < s.p) take(s);
      for (const a of lifts.filter((s) => (s.date > w.date || s.skip) && !s.d).map((s) => ({ s, c: cover(s) })).sort((x, y) => y.c - x.c)) if (cover(a.s) >= 0.5) { take(a.s); a.s.skip = false; }
      // 유산소, 풋살: 그날 것부터, 없으면 이번 주 아직 안 한 것
      const cardio = hasCardio(w), okc = (s) => s.k === 'cardio' && !s.d && (s.fut ? !!w.futsal : cardio);
      const c1 = ses.find((s) => okc(s) && s.date === w.date) || ses.find((s) => okc(s));
      if (c1) { c1.d = 1; c1.doneDate = w.date; c1.skip = false; }
      // 풋살 날에 자전거, 로잉 같은 다른 유산소를 했으면 대신 한 것으로 본다(그날 20분, 밀린 풋살은 30분부터. 앞날 풋살은 채우지 않는다)
      if (cardio && !w.futsal && !c1) {
        const co = cardioOf(w), m = co.min || (co.km ? co.km * 6 : 0), futs = ses.filter((s) => s.k === 'cardio' && s.fut && !s.d && !s.skip);
        const c3 = futs.find((s) => s.date === w.date && m >= 20) || futs.find((s) => s.date < w.date && !s.opt && m >= 30);
        if (c3) { c3.d = 1; c3.doneDate = w.date; c3.bySub = true; }
      }
      // 풋살을 못 가면 하는 맨몸 운동(alt)
      const c2 = !w.futsal && ses.find((s) => s.k === 'cardio' && !s.d && s.alt && s.date === w.date);
      if (c2 && pool.some((q) => q.n > 0 && c2.alt.some((e) => exKey(e.n) === q.key))) { c2.d = 1; c2.doneDate = w.date; c2.byAlt = true; }
      byDate[w.date] = { w, sets: total, extra: sum(pool, (q) => q.n), cardio };
    }
    for (const s of ses) {
      s.pct = s.k === 'cardio' ? (s.d ? 1 : 0) : s.p ? s.d / s.p : 0;
      if (s.doneDate && s.pct >= 0.5) s.at = s.doneDate; // 다른 날 했으면 그날로 옮겨 보인다
      const past = s.date < today;
      s.st = s.skip ? 'skip' : s.k === 'lift' && !s.on.length ? 'hurt' : s.pct >= 0.8 ? 'good' : s.pct >= 0.5 ? 'mid' : s.pct > 0 ? 'low'
        : wk.at && s.date < wk.at ? 'none' : past ? (s.opt ? 'off' : 'miss') : s.date === today ? 'today' : 'plan';
      s.owe = past && !s.opt && !opt.rest && (s.st === 'miss' || s.st === 'low');
    }
    const live = ses.filter((s) => !['skip', 'hurt', 'none'].includes(s.st)), req = live.filter((s) => !s.opt);
    const lift = req.filter((s) => s.k === 'lift');
    const parts = {};
    for (const s of live) for (const e of s.on) { const o = parts[e.g] || (parts[e.g] = { p: 0, opt: 0, owe: 0 }); if (s.opt) o.opt += e.s; else o.p += e.s; if (s.owe) o.owe += e.s - e.d; } // p 는 꼭 할 세트(주간 계획 합과 같다), opt 는 빠져도 되는 세트
    const P = sum(lift, (s) => s.p), D = sum(lift, (s) => s.d), n = req.filter((s) => s.pct >= SES_MIN).length;
    const rank = (s) => (s.opt ? 2 : 0) + (s.k === 'lift' ? 0 : 1);
    return {
      monday, sunday, today, rest: !!opt.rest, ses, parts, p: P, d: D, left: Math.max(0, P - D), n, need: req.length,
      rate: P ? D / P : req.length ? n / req.length : 0, plus: sum(live.filter((s) => s.opt && s.k === 'lift'), (s) => s.d), extra: sum(Object.values(byDate), (x) => x.extra),
      owe: ses.filter((s) => s.owe),
      days: WEEK.map((dow) => { const date = dateOf(dow), r = byDate[date] || null; return { date, dow, ses: ses.filter((s) => s.at === date).sort((a, b) => rank(a) - rank(b)), rec: r ? r.w : null, sets: r ? r.sets : 0, extra: r ? r.extra : 0, cardio: !!(r && r.cardio) }; }),
    };
  }
  // 조금 하다 만 세션 하나(0.14.1): 오늘 것 먼저, 없으면 밀린 것. min 은 1번으로 세는 세트 수, more 는 거기까지 남은 세트.
  //   홈에서 「한 세트 했는데 왜 0번이지」가 되지 않게 기준을 적어 주는 데 쓴다(드림보트 의견, 2026-12-30)
  function sesShort(v) {
    if (!v || v.rest) return null;
    const low = v.ses.filter((s) => s.k === 'lift' && !s.opt && s.st === 'low');
    const s = low.find((x) => x.date === v.today) || low[0];
    if (!s) return null;
    const min = Math.ceil(s.p * SES_MIN);
    return { id: s.id, t: s.t, dow: s.dow, now: s.date === v.today, min, more: min - s.d };
  }
  // 이 세션을 옮길 수 있는 날. bad 0: 좋음, 1: 조건부, 2: 권하지 않음, 3: 이미 다른 것이 있음. 저절로 권하는 것은 0, 1 뿐이다
  //   하체는 풋살 앞뒤 날에 두지 않고, 원래 쉬는 일요일은 권하지 않는다(헬스 코치 다시 배치 규칙과 같다)
  function planMoves(v, id) {
    const s = v.ses.find((x) => x.id === id);
    if (!s) return [];
    const others = v.ses.filter((x) => x !== s && !['skip', 'hurt', 'none'].includes(x.st));
    const at = (d, f) => others.filter((x) => x.at === d && f(x));
    const car = (x) => x.k === 'cardio', lif = (x) => x.k === 'lift';
    const mine = new Set(s.on.map((e) => e.g)), leg = mine.has('하체');
    const out = [];
    for (const day of v.days) {
      const d = day.date;
      if (d < v.today || (d === s.date && !s.owe)) continue;
      const y = addDays(d, -1), t = addDays(d, 1), c = at(d, car)[0], hard = at(d, (x) => lif(x) && !x.opt)[0], soft = at(d, (x) => lif(x) && x.opt)[0];
      const near = [y, t].flatMap((k) => at(k, lif)).find((x) => x.on.some((e) => mine.has(e.g)));
      let bad = 0, why = '비어 있는 날이에요';
      if (day.sets > 0) { bad = 3; why = '이미 운동한 날이에요'; }
      else if (hard) { bad = 3; why = hard.t + ' 하는 날이에요'; }
      else if (c && (!c.opt || c.d)) { bad = 3; why = c.t + ' 하는 날이에요'; }
      else if (leg && at(t, car).length) { bad = 2; why = at(t, car)[0].t + ' 전날이라 다리가 무거울 수 있어요'; }
      else if (leg && at(y, car).length) { bad = 2; why = at(y, car)[0].t + ' 다음 날이라 다리가 무거울 수 있어요'; }
      else if (day.dow === 0) { bad = 2; why = '쉬는 날이에요'; }
      else if (c) { bad = 1; why = c.t + josa(c.t, '을', '를') + ' 안 하면 이날 해요'; }
      else if (near) { bad = 1; why = '앞뒤 날에 같은 부위가 있어요'; }
      else if (soft) why = soft.t + ' 대신 해요';
      out.push({ date: d, dow: day.dow, bad, why });
    }
    return out;
  }
  function planBest(v, id) { return planMoves(v, id).filter((x) => x.bad < 2).sort((a, b) => a.bad - b.bad || (a.date < b.date ? -1 : 1))[0] || null; }
  // 계획 종목의 이번 목표. fixed(노션 목표 표를 그대로 따르는 계획)면 표의 무게와 횟수를 쓰고,
  // 아니면 지난 실적으로 정한다(횟수를 다 채웠으면 무게가 오른다). 실적이 없을 때만 계획에 적힌 값을 쓴다
  function planTarget(e, sessions, unit, fixed) {
    const own = e.r > 0 ? { kg: e.kg > 0 ? e.kg : 0, reps: e.r, src: 'plan' } : null;
    if (own && fixed) return own;
    const nt = nextTarget(e.n, sessions, unit, e.lo && e.hi ? [e.lo, e.hi] : null);
    return nt ? { kg: nt.kg, reps: nt.reps, src: nt.kind } : own;
  }

  // ---------- 계획 제안 ----------
  const DEF_EX = {
    '하체': ['레그 프레스 (머신)', '라잉 레그 컬 (머신)', '레그 익스텐션 (머신)'], '가슴': ['벤치 프레스 (바벨)', '체스트 프레스 (머신)', '버터플라이 (펙덱)'],
    '등': ['랫 풀다운 (케이블)', '시티드 로우 (머신)', '덤벨 로우'], '어깨': ['숄더 프레스 (덤벨)', '레터럴 레이즈 (덤벨)'], '팔': ['바이셉스 컬 (덤벨)', '트라이셉스 푸쉬 다운'], '복근': ['케이블 크런치', '크런치'],
  };
  const DEF_DOW = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6] };
  function perms(n) {
    let out = [[]];
    for (let i = 0; i < n; i++) out = out.flatMap((p) => Array.from({ length: n }, (x, k) => k).filter((k) => !p.includes(k)).map((k) => p.concat(k)));
    return out;
  }
  // 지난 8주 기록으로 요일 계획을 짠다. 근력 운동한 날이 4일보다 적으면 기본 계획을 준다
  // opt: { parts, sets, days, userDict } (마이의 목표와 같다)
  function planPropose(workouts, today, opt) {
    opt = opt || {};
    const goal = (opt.parts && opt.parts.length ? opt.parts : SCORE_GOAL.parts).filter((p) => SIX.includes(p));
    const goalSets = +opt.sets || SCORE_GOAL.sets, n = Math.max(1, Math.min(6, +opt.days || SCORE_GOAL.days)), dict = opt.userDict;
    const from = addDays(today, -56), recs = (workouts || []).filter((w) => w && w.date >= from && w.date <= today);
    const cnt = {}, mainAt = {}, mains = {}, fut = {}, exs = {}, pals = {};
    let lifts = 0;
    for (const w of recs) {
      const dow = dowNum(w.date), g = {}, seen = [];
      if (w.futsal) fut[dow] = (fut[dow] || 0) + 1;
      for (const [name, sets] of mergeByName(w.exercises)) {
        if (isCardioExercise(name, sets)) continue;
        const p = p6(partOf(name, dict)), k = exKey(name), o = exs[p] || (exs[p] = {});
        g[p] = (g[p] || 0) + workSets(sets); seen.push(p);
        o[k] = { n: name, c: ((o[k] && o[k].c) || 0) + 1 };
      }
      const m = SIX.filter((p) => g[p]).sort((a, b) => g[b] - g[a])[0];
      if (!m) continue;
      lifts++; cnt[dow] = (cnt[dow] || 0) + 1; mains[m] = (mains[m] || 0) + 1;
      (mainAt[dow] || (mainAt[dow] = {}))[m] = (mainAt[dow][m] || 0) + 1;
      for (const p of new Set(seen)) if (p !== m) { const o = pals[p] || (pals[p] = {}); o[m] = (o[m] || 0) + 1; }
    }
    const auto = lifts >= 4, futDays = auto ? WEEK.filter((d) => fut[d] >= 3) : [];
    let dows = DEF_DOW[n].slice();
    if (auto) {
      const free = WEEK.filter((d) => !futDays.includes(d) && cnt[d]).sort((a, b) => cnt[b] - cnt[a] || WEEK.indexOf(a) - WEEK.indexOf(b)).slice(0, n);
      for (const d of DEF_DOW[n].concat([1, 3, 5, 2, 4, 6])) if (free.length < n && !free.includes(d) && !futDays.includes(d)) free.push(d);
      dows = free;
    }
    dows.sort((a, b) => WEEK.indexOf(a) - WEEK.indexOf(b));
    const m = dows.length, slots = Array.from({ length: m }, () => []);
    goal.forEach((p, i) => slots[i % m].push(p));
    const often = goal.slice().sort((a, b) => (mains[b] || 0) - (mains[a] || 0));
    for (let i = goal.length; i < m; i++) slots[i].push(often[(i - goal.length) % often.length]);
    // 부위를 자주 하던 요일에 둔다. 같은 부위가 이어지거나 하체가 풋살 옆이면 깎는다
    let best = null, bs = -1e9;
    for (const q of perms(m)) {
      let v = 0;
      q.forEach((si, i) => {
        for (const p of slots[si]) {
          v += (mainAt[dows[i]] && mainAt[dows[i]][p]) || 0;
          if (i && dows[i] - dows[i - 1] === 1 && slots[q[i - 1]].includes(p)) v -= 2;
          if (p === '하체' && futDays.some((f) => [1, 6].includes(Math.abs(f - dows[i])))) v -= 1.5;
        }
      });
      if (v > bs + 1e-9) { bs = v; best = q; }
    }
    const times = {}, used = {};
    for (const s of slots) for (const p of s) times[p] = (times[p] || 0) + 1;
    const listOf = (p) => { const own = Object.values(exs[p] || {}).sort((a, b) => b.c - a.c).filter((x) => x.c >= 2).map((x) => x.n); return own.concat((DEF_EX[p] || []).filter((d) => !own.some((o) => exKey(o) === exKey(d)))); };
    const item = (name, s) => { const [lo, hi] = repRange(name); return { n: name, p: partOf(name, dict), s, lo, hi }; };
    const pick = (p, sets) => {
      const c = sets >= 9 ? 3 : sets >= 5 ? 2 : 1, list = listOf(p), st = used[p] || 0, out = [];
      for (let i = 0; i < c; i++) out.push(item(list[(st + i) % list.length], Math.floor(sets / c) + (i < sets % c ? 1 : 0)));
      used[p] = st + c;
      return out;
    };
    const days = {};
    dows.forEach((d, i) => { days[d] = { k: 'lift', x: slots[best[i]].flatMap((p) => pick(p, Math.max(3, Math.ceil(goalSets / times[p])))) }; days[d].main = slots[best[i]]; });
    // 목표는 아니지만 자주 하는 부위(3일 이상)는 같이 하던 날에 3세트
    if (auto) for (const p of SIX.filter((x) => !goal.includes(x))) {
      const top = Object.values(exs[p] || {}).sort((a, b) => b.c - a.c)[0];
      if (!top || top.c < 3) continue;
      const to = dows.filter((d) => days[d].x.length < 5).sort((a, b) => sum(days[b].main, (q) => (pals[p] || {})[q] || 0) - sum(days[a].main, (q) => (pals[p] || {})[q] || 0) || days[a].x.length - days[b].x.length)[0];
      if (to !== undefined) days[to].x.push(item(top.n, 3));
    }
    for (const d of dows) delete days[d].main;
    for (const f of futDays) if (!days[f]) days[f] = { k: 'cardio', fut: true, t: '풋살', opt: fut[f] < 6, x: [] };
    return { v: 1, src: auto ? 'auto' : 'tpl', at: auto ? mondayOf(today) : today, days };
  }
  // 노션 운동 목표 표의 줄(nt.js planRows)을 요일 계획으로. nameOf: 표의 이름을 기록에 쓰는 종목 이름으로 바꾼다
  function planFromGoals(rows, today, nameOf, userDict) {
    const days = {};
    for (const r of (rows || []).slice().sort((a, b) => (a.s === b.s ? (a.o || 0) - (b.o || 0) : a.s < b.s ? -1 : 1))) for (const d of r.d || []) {
      const opt = !!r.opt || (r.optd || []).includes(d);
      if (r.k === 'cardio') { days[d] = { ...(days[d] || {}), k: 'cardio', t: r.s, fut: /풋살|축구/.test(r.s), opt, x: [] }; continue; }
      const name = nameOf ? nameOf(r.n) : r.n, e = { n: name, p: partOf(name, userDict), s: r.st || 3, r: r.r || null, kg: r.kg || null, lo: r.lo || null, hi: r.hi || null, gn: r.n, gs: r.s }; // gn, gs: 표의 이름과 세션(다음 단계에서 그 줄을 찾는다)
      if (r.k === 'alt') { const o = days[d] || (days[d] = { k: 'cardio', t: r.s, opt: true, x: [] }); o.alt = (o.alt || []).concat(e); continue; }
      const o = days[d] && days[d].k === 'lift' ? days[d] : (days[d] = { k: 'lift', opt, x: [] });
      o.x.push(e);
    }
    return Object.keys(days).length ? { v: 1, src: 'goals', at: mondayOf(today), days } : null;
  }

  // ---------- 15. 다음 단계 제안 (0.10.0, 2026-12-23 디렉터 「루틴 성과가 좋으면 점진적으로 목표를 올리도록 주기적으로 코칭과 함께 제안」) ----------
  // 끝난 주만 본다(쉼 주는 뺀다). 최근 4주 가운데 75% 넘는 주에서 계획 세트를 80% 넘게 했고 지난주도 지켰을 때만 제안한다. 누르기 전에는 아무것도 바꾸지 않는다
  //   한 번에 한 가지만 올린다
  //   1) 무게: 노션 목표 표를 쓰는 계획만. 마지막으로 한 날 계획 무게로 모든 세트의 횟수를 채운 종목을 한 단계(최대 3종목). 앱 계획의 무게는 실적으로 이미 저절로 오른다
  //   2) 세트: 목표 세트에 못 미치게 짜 둔 부위에 1세트. 다 찼으면 다음 목표(6, 10, 14)까지 1세트씩. 노션 표 계획은 지금 목표까지만
  //   3) 목표: 모든 목표 부위의 계획이 다음 목표에 닿으면 리포트 목표 세트를 올린다
  //   바꾼 주가 지나고 2주를 더 본 뒤에야 다시 제안한다. 바꾼 뒤 2주 내리 60% 아래면 이전으로 돌아가자고 한다
  //   올리지 않는 때: 최근 4주 기록에 다친 이야기가 있을 때, 부상 모드인 부위, 체중이 주 0.4% 넘게 빠지는 동안의 세트(감량 중에는 세트를 더 해도 근육을 더 지키지 않는다: Roth 2022)
  const LEVEL_RULE = { weeks: 4, minWeeks: 2, pass: 0.8, share: 0.75, fail: 0.6, hurtDays: 28, exMax: 5, dayMax: 16, partDay: 11, maxKg: 3, cut: 0.4, near: 0.5 };
  const SETS_TIER = [6, 10, 14];
  const HURT_RE = /골절|부상|통증|염좌|접질|삐었|삐끗|다쳤|다침|깁스|수술/;
  const HURT_NOT = /(통증|부상)\s*(은|는|이|도)?\s*(전혀\s*)?(없|안\s|예방|방지)/g;
  const isHurtNote = (t) => HURT_RE.test(String(t || '').replace(HURT_NOT, ''));
  // 무게 한 단계. 파운드 머신은 핀(5lb), 스쿼트는 5kg, 덤벨은 2kg, 나머지는 2.5kg
  function stepKg(name, kg, unit) {
    if (unit === 'lb') return fromLb(Math.round(toLb(kg) / 5) * 5 + 5);
    return round1(kg + (/스쿼트|squat/i.test(name) ? 5 : /덤벨|dumbbell/i.test(name) ? 2 : 2.5));
  }
  const levelNeed = (n) => Math.max(LEVEL_RULE.minWeeks, Math.ceil(n * LEVEL_RULE.share));
  // o: { plan, planWk, workouts, today, prof:{parts, sets}, rest:[쉼 주 월요일], injuries, userDict, unitOf(이름), weights:[{date, kg}], log }
  // log(저장해 두는 것): { n 오른 횟수, at 마지막으로 바꾼 날, up 올린 것인가, ack 「지금 계획 유지」를 누른 날, heal 「다 나았어요」를 누른 날, kind, changes }
  // status: none 계획 없음, hurt 다친 기록, wait 적응 기간, nolog 주가 모자람, almost 조금 더, up 제안, back 되돌리기 제안, hold 올릴 종목이 아직 없음, cut 체중이 빠지는 중, top 충분함
  function levelCheck(o) {
    const R = LEVEL_RULE, L = o.log || {}, today = o.today, plan = o.plan, thisMon = mondayOf(today), dict = o.userDict, unitOfName = o.unitOf || (() => 'kg');
    const ws = (o.workouts || []).filter((w) => w && w.date && w.date <= today), rest = o.rest || [];
    const out = { status: 'none', kind: '', weeks: [], n: 0, good: 0, need: R.minWeeks, left: 0, changes: [], snooze: !!(L.ack && daysBetween(L.ack, today) < 14), fixed: !!plan && plan.src === 'goals' };
    const lifts = Object.entries((plan && plan.days) || {}).filter(([, d]) => d && d.k === 'lift' && (d.x || []).length);
    if (!lifts.length) return out;
    const since = L.at ? addDays(mondayOf(L.at), 7) : '', firstDay = (ws.find((w) => hasLift(w)) || {}).date || '';
    for (let i = 1, m = addDays(thisMon, -7); i <= 12 && out.weeks.length < R.weeks; i++, m = addDays(m, -7)) {
      if (!firstDay || addDays(m, 6) < firstDay || (since && m < since)) break;
      if (rest.includes(m)) continue;
      const v = planWeek(plan, (o.planWk || {})[m], ws, m, today, { userDict: dict, injuries: o.injuries });
      if (v.p) out.weeks.unshift({ monday: m, p: v.p, d: v.d, pct: Math.round(Math.min(1, v.rate) * 100), ok: v.rate >= R.pass });
    }
    const W = out.weeks; out.n = W.length; out.good = W.filter((w) => w.ok).length; out.need = levelNeed(W.length);
    const hurt = ws.slice().reverse().find((w) => daysBetween(w.date, today) <= R.hurtDays && (!L.heal || w.date > L.heal) && isHurtNote(w.note));
    if (hurt) { out.status = 'hurt'; out.date = hurt.date; out.until = addDays(hurt.date, R.hurtDays + 1); return out; }
    const lastOf = (name, after) => { const k = exKey(name), r = []; for (let i = ws.length - 1; i >= 0 && r.length < 2; i--) { if (after && ws[i].date <= after) break; const x = (ws[i].exercises || []).filter((e) => exKey(e.name) === k).flatMap((e) => e.sets || []).filter((s) => repsOf(s) > 0 && !(s && s.type === 'w')); if (x.length) r.push({ date: ws[i].date, sets: x }); } return r; };
    const hits = (sets, kg, reps) => sets.filter((s) => kgOf(s) >= kg - R.near && repsOf(s) >= reps).length;
    if (since) {
      const until = addDays(since, 14);
      // 올린 무게가 버거운가: 바꾼 뒤 두 번을 했는데 한 세트도 하한 횟수에 못 닿았다
      const heavy = L.up && L.kind === 'kg' && (L.changes || []).some((c) => { const r = lastOf(c.n, L.at); return r.length === 2 && r.every((x) => !hits(x.sets, c.to, c.lo || 1)); });
      const low = L.up && W.length >= 2 && W.slice(-2).every((w) => w.pct < R.fail * 100);
      if (heavy || low) { out.status = 'back'; out.why = heavy ? 'heavy' : 'low'; out.kind = L.kind; out.changes = L.changes || []; return out; }
      if (today < until) { out.status = 'wait'; out.until = until; out.left = daysBetween(today, until); return out; }
    }
    if (out.n < R.minWeeks) { out.status = 'nolog'; out.left = R.minWeeks - out.n; return out; }
    if (out.good < out.need || !W[W.length - 1].ok) {
      const sim = W.map((w) => w.ok); out.status = 'almost';
      for (let k = 1; k <= R.weeks && !out.left; k++) { sim.push(true); const s = sim.slice(-R.weeks); if (s.filter(Boolean).length >= levelNeed(s.length)) out.left = k; }
      return out;
    }
    const hurtPart = new Set((o.injuries || []).filter((x) => x && (!x.from || x.from <= today) && (!x.to || x.to >= today)).map((x) => x.part));
    const items = lifts.flatMap(([d, x]) => x.x.map((e) => ({ e, day: +d, opt: !!x.opt, g: p6(e.p || partOf(e.n, dict)), t: sum(x.x, (y) => +y.s || 0) }))).filter((q) => !hurtPart.has(q.g));
    const change = (q, prop, from, to) => ({ prop, day: q.day, n: q.e.n, gn: q.e.gn || '', gs: q.e.gs || '', from, to, r: q.e.r || null, lo: q.e.lo || null, s: q.e.s, g: q.g });
    // 1) 무게
    if (out.fixed) {
      const kg = [];
      for (const q of items.sort((a, b) => a.opt - b.opt || WEEK.indexOf(a.day) - WEEK.indexOf(b.day))) {
        if (!(q.e.kg > 0) || !(q.e.r > 0)) continue;
        const last = lastOf(q.e.n)[0];
        if (!last || daysBetween(last.date, today) > R.hurtDays) continue;
        const h = hits(last.sets, q.e.kg, q.e.r);
        if (h >= q.e.s) kg.push(change(q, 'kg', q.e.kg, stepKg(q.e.n, q.e.kg, unitOfName(q.e.n))));
        else if (!out.close || h / q.e.s > out.close.h / out.close.s) out.close = { n: q.e.n, h, s: q.e.s, r: q.e.r, kg: q.e.kg };
      }
      if (kg.length) { out.status = 'up'; out.kind = 'kg'; out.changes = kg.slice(0, R.maxKg); return out; }
    }
    // 2) 세트. 체중이 빠지는 동안은 늘리지 않는다
    const bw = (o.weights || []).filter((x) => x && x.kg > 0 && x.date <= today && daysBetween(x.date, today) <= 28).sort((a, b) => (a.date < b.date ? -1 : 1));
    const span = bw.length > 1 ? daysBetween(bw[0].date, bw[bw.length - 1].date) : 0;
    const cut = span >= 14 && ((bw[0].kg - bw[bw.length - 1].kg) / bw[0].kg) * 100 / (span / 7) > R.cut;
    const prof = o.prof || {}, goal = +prof.sets || SCORE_GOAL.sets, parts = (prof.parts && prof.parts.length ? prof.parts : SCORE_GOAL.parts).filter((p) => !hurtPart.has(p));
    const pp = {}; for (const q of items) pp[q.g] = (pp[q.g] || 0) + (+q.e.s || 0);
    const short = (to) => parts.filter((p) => pp[p] > 0 && pp[p] < to).sort((a, b) => pp[a] - pp[b]);
    let to = goal, lag = short(goal);
    if (!lag.length && !out.fixed) { to = SETS_TIER.find((t) => t > goal) || 0; lag = to ? short(to) : []; }
    if (cut && (lag.length || to > goal)) { out.status = 'cut'; return out; }
    for (const p of lag) {
      const c = items.filter((q) => q.g === p && !q.opt && q.e.s < R.exMax && q.t < R.dayMax && sum(items.filter((y) => y.day === q.day && y.g === p), (y) => y.e.s) < R.partDay).sort((a, b) => a.e.s - b.e.s || a.t - b.t)[0];
      if (!c) continue;
      out.status = 'up'; out.kind = 'sets'; out.part = p; out.from = pp[p]; out.to = pp[p] + 1; out.goal = goal; out.goalTo = to;
      out.changes = [change(c, 's', c.e.s, c.e.s + 1)];
      return out;
    }
    // 3) 목표
    if (!lag.length && to > goal && parts.length && parts.every((p) => pp[p] >= to)) { out.status = 'up'; out.kind = 'tier'; out.from = goal; out.to = to; return out; }
    out.status = out.close ? 'hold' : 'top';
    return out;
  }
  // 바꾼 것을 요일 계획에 넣는다. back 이면 되돌린다. 그사이 직접 고친 종목은 건드리지 않고, 바꿀 것이 없으면 null
  function levelDays(days, changes, back) {
    const out = JSON.parse(JSON.stringify(days || {})); let n = 0;
    for (const c of changes || []) {
      const e = ((out[c.day] || {}).x || []).find((x) => exKey(x.n) === exKey(c.n)), k = c.prop === 'kg' ? 'kg' : 's';
      if (!e || Math.abs((+e[k] || 0) - (back ? c.to : c.from)) > 0.05) continue;
      e[k] = back ? c.from : c.to; n++;
    }
    return n ? out : null;
  }

  // ---------- AI 답이 오는 동안 어디까지 읽었나 (0.11.0) ----------
  // 도중까지 온 JSON 글에서 본 것만 센다. s: see(사진 글자 읽는 중), fill(종목 나누는 중). lines, last: 읽은 줄 수와 마지막 줄, names: 나눈 종목
  function peekAi(json, photo) {
    const src = String(json || ''), out = { s: photo ? 'see' : 'fill', lines: 0, last: '', names: [] };
    const str = (i) => { // 따옴표 다음부터 글자 하나씩. 안 닫혔으면 거기까지
      let j = i, v = '';
      for (; j < src.length; j++) {
        if (src[j] === '\\') { const n = src[j + 1]; if (n === undefined) break; v += n === 'n' ? '\n' : n === 'u' ? '?' : n === 't' || n === 'r' ? ' ' : n; j += n === 'u' ? 5 : 1; } else if (src[j] === '"') return { v, end: j, done: true };
        else v += src[j];
      }
      return { v, end: j, done: false };
    };
    const m = src.match(/"seen"\s*:\s*"/);
    let rest = src;
    if (m) {
      const r = str(m.index + m[0].length), ls = r.v.split('\n').map((x) => x.trim());
      const full = (r.done ? ls : ls.slice(0, -1)).filter(Boolean); // 아직 쓰는 중인 줄은 세지 않는다
      out.lines = full.length; out.last = (full[full.length - 1] || '').slice(0, 40);
      if (r.done) out.s = 'fill';
      rest = r.done ? src.slice(r.end) : '';
    } else if (photo) rest = '';
    const re = /"name"\s*:\s*"/g; let k;
    while ((k = re.exec(rest))) { const i = src.length - rest.length + k.index + k[0].length, r = str(i); if (r.done && r.v) out.names.push(r.v.slice(0, 40)); }
    return out;
  }

  // ---------- 노션 기록 행에서 주 단위 풋살 횟수 ----------
  function weekFutsal(workouts, monday) {
    const sunday = addDays(monday, 6);
    return (workouts || []).filter((w) => w && w.futsal && w.date >= monday && w.date <= sunday).length;
  }

  // ---------- 16. 총볼륨, 유산소, 복근 (0.13.0, 2026-12-23 디렉터 「총볼륨이 중요하다. 부위별 목표 볼륨, 유산소 지표, 복근 제안」) ----------
  // 근거와 출처는 js/evid.js 에 있다. 여기 숫자를 바꾸면 그쪽 글도 같이 고친다
  // 총볼륨 = 무게 × 횟수의 합. 워밍업으로 표시한 세트는 뺀다. 화면에만 쓰고 노션에 보내는 글(volumePreserve)은 바꾸지 않는다
  // 맨몸 종목은 몸무게를 든 만큼 센다. 풀 업과 딥스는 몸무게 전부, 푸쉬 업은 일부(어림값). 그 밖의 맨몸 종목은 횟수만 있고 볼륨은 0 이다
  function bwShare(name) {
    const n = String(name || '');
    if (/밴드|벤치 ?딥/.test(n)) return 0;
    if (/풀 ?업|친 ?업|턱걸이|딥스/.test(n)) return 1;
    if (/푸[시쉬] ?업|팔굽혀/.test(n)) return /인클라인/.test(n) ? 0.5 : /디클라인/.test(n) ? 0.75 : 0.65;
    return 0;
  }
  const isAssist = (name) => /어시스트|assist/i.test(String(name || ''));
  // 그날 몸무게: 그날이나 그 전 마지막 기록. 없으면 그 뒤 첫 기록
  function bwAt(weights, date) {
    let best = 0;
    for (const w of weights || []) { if (!(w && w.kg > 0)) continue; if (w.date <= date || !best) best = w.kg; if (w.date > date) break; }
    return best;
  }
  // 세트 하나에서 든 무게
  function setLoad(name, s, bw) {
    const kg = kgOf(s), share = bwShare(name);
    if (!share) return kg;
    if (isAssist(name)) return bw > 0 ? Math.max(0, bw - kg) : 0; // 어시스트 무게는 도와준 무게다
    return bw > 0 ? bw * share + kg : kg;
  }
  function exLoadVol(name, sets, bw) {
    let v = 0;
    for (const s of sets || []) { const r = repsOf(s); if (r > 0 && !(s && s.type === 'w')) v += setLoad(name, s, bw) * r; }
    return v;
  }
  function dayVol(w, weights) {
    let v = 0; const bw = bwAt(weights, w && w.date);
    for (const [n, sets] of mergeByName(w && w.exercises)) if (!isCardioExercise(n, sets)) v += exLoadVol(n, sets, bw);
    return Math.round(v);
  }
  // 간접 세트: 가슴, 등, 어깨를 밀고 당길 때 같이 쓰는 부위. 1세트를 0.5세트로 센다(어림)
  function indirectOf(name, part) {
    if (part === '가슴') return /플라이|펙덱|버터플라이|풀 ?오버/.test(name) ? [] : ['팔', '어깨'];
    if (part === '등') return /스트레이트 ?암|풀 ?오버|익스텐션|슈러그|데드/.test(name) ? [] : ['팔'];
    if (part === '어깨') return /프레스/.test(name) ? ['팔'] : [];
    return [];
  }
  const zero6 = () => SIX.reduce((a, p) => { a[p] = 0; return a; }, {});
  // 한 주(또는 월요일부터 opt.to 까지) 총볼륨. parts 볼륨, sets 본세트, ind 간접 세트, reps 횟수, ex 종목별 볼륨
  function weekVol(workouts, monday, opt) {
    opt = opt || {};
    const end = opt.to || addDays(monday, 6), o = { monday, total: 0, parts: zero6(), sets: zero6(), ind: zero6(), reps: zero6(), other: 0, days: 0, ex: {}, bw: false, nobw: false };
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < monday || w.date > end) continue;
      const bw = bwAt(opt.weights, w.date);
      let any = false;
      for (const [name, sets] of mergeByName(w.exercises)) {
        if (isCardioExercise(name, sets)) continue;
        const raw = partOf(name, opt.userDict), p = raw === '후면어깨' ? '어깨' : raw, v = exLoadVol(name, sets, bw), k = workSets(sets);
        any = true; o.total += v;
        if (bwShare(name)) { if (bw > 0) o.bw = true; else o.nobw = true; }
        const e = o.ex[name] || (o.ex[name] = { name, part: p, vol: 0, sets: 0 }); e.vol += v; e.sets += k;
        if (!SIX.includes(p)) { o.other += v; continue; }
        o.parts[p] += v; o.sets[p] += k;
        o.reps[p] += sets.reduce((a, s) => a + (s && s.type === 'w' ? 0 : repsOf(s)), 0);
        for (const q of indirectOf(name, raw)) o.ind[q] += k * 0.5;
      }
      if (any) o.days++;
    }
    o.total = Math.round(o.total); o.other = Math.round(o.other);
    for (const p of SIX) o.parts[p] = Math.round(o.parts[p]);
    return o;
  }
  const niceKg = (v) => (v >= 1000 ? Math.round(v / 100) * 100 : Math.max(50, Math.round(v / 50) * 50));
  // 부위별 목표 볼륨. 직접 정한 값(opt.vg)이 먼저고, 없으면 내 기록으로 추천한다
  //  다 채운 양(full) = 목표 세트 × 내 1세트 평균 볼륨(지난 8주). 추천은 거기까지 가되, 그 부위를 한 주의 평균에서 한 번에 20%까지만 올린다
  //  요즘(지난 4주 평균) 이미 그보다 많이 하면 요즘 평균의 5% 위
  //  목표 세트: 목표 부위는 설정한 세트, 나머지 부위는 6세트(효율이 좋은 5~10세트 안)
  const SIDE_SETS = 6;
  function volGoals(workouts, monday, opt) {
    opt = opt || {};
    const rest = new Set(opt.rest || []), first = (workouts || [])[0] ? mondayOf(workouts[0].date) : monday, weeks = [];
    for (let m = addDays(monday, -7), i = 0; m >= first && i < 26; m = addDays(m, -7), i++) if (!rest.has(m)) weeks.push(weekVol(workouts, m, { ...opt, to: null }));
    const parts = opt.parts && opt.parts.length ? opt.parts : SCORE_GOAL.parts, vg = opt.vg || {}, out = {};
    const end = addDays(monday, 6), hurt = new Set((opt.injuries || []).filter((x) => x && (!x.from || x.from <= end) && (!x.to || x.to >= monday)).map((x) => x.part)); // 쉬는 부위는 합계에서 뺀다
    for (const p of SIX) {
      const sum = (l, k) => l.reduce((a, w) => a + w[k][p], 0);
      let base = weeks.slice(0, 8); if (!sum(base, 'sets')) base = weeks;
      const sets = sum(base, 'sets'), per = sets ? sum(base, 'parts') / sets : 0, l4 = weeks.slice(0, 4), avg = l4.length ? sum(l4, 'parts') / l4.length : 0;
      const need = parts.includes(p) ? +opt.sets || SCORE_GOAL.sets : SIDE_SETS;
      const on = base.filter((w) => w.sets[p] > 0), act = on.length ? sum(on, 'parts') / on.length : 0;
      const plain = per * need, rec = per > 0 ? niceKg(avg >= plain ? avg * 1.05 : Math.min(plain, act * 1.2)) : null;
      const own = +vg[p] > 0 ? +vg[p] : null;
      out[p] = { kg: own || rec, rec, full: per > 0 ? niceKg(plain) : null, own: !!own, act: Math.round(act), avg: Math.round(avg), avgSets: l4.length ? round1(sum(l4, 'sets') / l4.length) : 0, per: Math.round(per), need, hurt: hurt.has(p) };
    }
    out.total = SIX.reduce((a, p) => a + (out[p].hurt ? 0 : out[p].kg || 0), 0);
    return out;
  }
  // 부위 한 줄 판정: 볼륨과 세트를 같이 본다. 가벼운 무게로 횟수만 늘리면 볼륨은 커져도 세트가 모자란다
  function volVerdict(v, goal, sets, need) {
    if (!goal) return sets ? 'free' : 'none';
    if (v >= goal) return sets >= need * 0.7 ? 'done' : 'fewsets';
    if (sets >= need) return 'light';
    return v || sets ? 'go' : 'none';
  }

  // 유산소: 2024 성인 신체활동 표(Compendium)의 MET. 속도를 알면 속도 표를 쓴다. 심박 없이 어림한 값이다
  const MET_SPEED = [[3.2, 2.3], [4, 2.8], [4.5, 3], [5.6, 3.8], [6.4, 4.8], [6.9, 5.5], [8, 7.8], [8.9, 8.5], [9.7, 9], [10.8, 9.3], [11.3, 10.5], [12.1, 11], [12.9, 11.8], [13.8, 12], [14.5, 12.5], [15, 13], [99, 14.8]];
  const MET_NAME = [[/풋살|축구/, 7.8], [/스피닝|자전거|사이클|싸이클|cycl|bike/i, 6.8], [/천국의 계단|스텝 ?밀|스테어/, 9.3], [/계단|stair/i, 6.8], [/줄넘기|jump rope/i, 11], [/로잉|rowing/i, 5], [/일립티컬|elliptical/i, 5], [/수영|swim/i, 5.8]];
  const ON_FOOT = /러닝|런닝|달리기|트레드밀|treadmill|\brun|걷기|워킹|walk|^유산소$/i;
  function metOf(name, min, km) {
    const n = String(name || '');
    if (ON_FOOT.test(n)) {
      if (min > 0 && km > 0) { const v = km / (min / 60); return MET_SPEED.find((x) => v < x[0] || x[0] === 99)[1]; }
      return /러닝|런닝|달리기|\brun/i.test(n) ? 9.3 : /걷기|워킹|walk/i.test(n) ? 3.8 : 5;
    }
    for (const [re, m] of MET_NAME) if (re.test(n)) return m;
    return 5;
  }
  const FEEL = { e: [1.5, 2.8], m: [3, 5.9], h: [6, 20] };
  // 풋살에 시간이 없을 때 쓸 1km 당 분: 시간과 거리가 다 있는 내 풋살 기록의 가운데 값(3번 넘게 있을 때). 없으면 14분
  function futsalPace(workouts) {
    const l = [];
    for (const w of workouts || []) for (const c of cardioItems(w)) if (c.name === '풋살' && c.min >= 20 && c.km > 0) l.push(c.min / c.km);
    if (l.length < 3) return 14;
    l.sort((a, b) => a - b); return round1(l[Math.floor(l.length / 2)]);
  }
  // 유산소 한 번: 분, 거리, MET, 숨찬 정도(e 가벼움, m 중간, h 숨참), 환산 분(중간 1배, 숨참 2배), MET-분. fix 는 내가 고친 숨찬 정도와 시간
  function cardioOne(date, c, opt) {
    const id = date + '|' + c.name, fx = (opt.fix || {})[id] || {};
    let min = +fx.min > 0 ? +fx.min : c.min, guess = false;
    if (!(min > 0) && c.km > 0) { min = Math.round(c.km * (c.name === '풋살' ? opt.pace || 14 : 11)); guess = true; }
    let met = metOf(c.name, guess ? 0 : min, c.km);
    const auto = met >= 6 ? 'h' : met >= 3 ? 'm' : 'e', lv = FEEL[fx.f] ? fx.f : auto;
    if (lv !== auto) met = Math.min(FEEL[lv][1], Math.max(FEEL[lv][0], met));
    min = Math.round(min || 0);
    return { id, date, name: c.name, km: c.km, min, guess, noMin: !(c.min > 0), met: round1(met), lv, set: !!FEEL[fx.f], eq: lv === 'h' ? min * 2 : lv === 'm' ? min : 0, mm: Math.round(met * min) };
  }
  function cardioWeek(workouts, monday, opt) {
    opt = opt || {};
    const end = opt.to || addDays(monday, 6), items = [], days = new Set(), lift = new Set();
    for (const w of workouts || []) {
      if (!w || !w.date || w.date < monday || w.date > end) continue;
      if (hasLift(w)) lift.add(w.date);
      for (const c of cardioItems(w)) { items.push(cardioOne(w.date, c, opt)); days.add(w.date); }
    }
    const sum = (k, f) => items.reduce((a, x) => a + (!f || f(x) ? x[k] : 0), 0), bw = bwAt(opt.weights, end);
    return { monday, items, days: days.size, lift: lift.size, min: sum('min'), km: round1(sum('km')), eq: sum('eq'), e: sum('min', (x) => x.lv === 'e'), m: sum('min', (x) => x.lv === 'm'), h: sum('min', (x) => x.lv === 'h'), mm: sum('mm'), kcal: bw ? Math.round((sum('mm') * bw) / 60) : 0, guess: items.filter((x) => x.guess).length };
  }
  const CARDIO_GOAL = { lo: 150, hi: 300, mm: 500, mmHi: 1000, lift: 2 };
  // 달리기 한 번 거리가 지난 30일 가장 긴 거리보다 10% 넘게 길면 알린다(다른 종목은 근거가 없어 보지 않는다)
  function runJump(workouts, monday) {
    const run = (w) => Math.max(0, ...cardioItems(w).filter((c) => c.km > 0 && c.min > 0 && ON_FOOT.test(c.name) && c.km / (c.min / 60) >= 6.9).map((c) => c.km));
    let out = null;
    for (const w of workouts || []) {
      if (!w || w.date < monday || w.date > addDays(monday, 6)) continue;
      const km = run(w); if (!km) continue;
      const prev = Math.max(0, ...workouts.filter((x) => x.date < w.date && x.date >= addDays(w.date, -30)).map(run));
      if (prev && km > prev * 1.1) out = { date: w.date, km, prev, times: round1(km / prev), hard: km > prev * 2 };
    }
    return out;
  }

  // 복근 로드맵: 체지방 단계는 업계에서 흔히 쓰는 말이고 직접 잰 연구는 없다. 그래서 한 숫자로 단정하지 않고 단계로만 보인다
  const ABS_STEPS = { m: [20, 15, 12, 10], f: [28, 24, 21, 18] };
  const ABS_WORK = { sets: 6, lo: 4, hi: 10, repLo: 60, repHi: 150 };
  function absPlan(o) {
    const { kg, fat } = o, steps = ABS_STEPS[o.sex === 'f' ? 'f' : 'm'];
    if (!(kg > 0) || !(fat > 0)) return null;
    const lean = kg * (1 - fat / 100), weeks = (to, r) => (to >= kg ? 0 : Math.ceil(Math.log(to / kg) / Math.log(1 - r)));
    const list = steps.map((pct, i) => { const to = lean / (1 - pct / 100), on = fat <= pct; return { i, pct, on, to: round1(to), lose: on ? 0 : round1(kg - to), wk: on ? 0 : weeks(to, 0.007), wkFast: on ? 0 : weeks(to, 0.01), wkSlow: on ? 0 : weeks(to, 0.005) }; });
    const at = list.filter((x) => x.on).length - 1, next = list.find((x) => !x.on) || null; // at -1: 첫 단계 전
    const goal = list.find((x) => x.pct === o.goal) || list[2];
    return { kg, fat, lean: round1(lean), fatKg: round1(kg - lean), list, at, next, goal, ffmi: o.h > 0 ? round1(lean / (o.h / 100) ** 2) : null, protLo: Math.round(lean * 2.3), protHi: Math.round(lean * 3.1), protBase: Math.round(kg * 1.6) };
  }
  // 몸 변화: 마지막 2주 평균과 그 4주쯤 전 평균. 하루 값은 물과 식사로 흔들려서 평균끼리 견준다
  function bodyTrend(weights) {
    const l = (weights || []).filter((w) => w && w.kg > 0 && w.fat > 0), z = l[l.length - 1];
    if (!z) return null;
    const pick = (a, b) => l.filter((w) => w.date >= addDays(z.date, a) && w.date <= addDays(z.date, b)), A = pick(-14, 0), B = pick(-42, -21);
    if (!A.length || !B.length) return null;
    const avg = (x, f) => { const v = x.map(f).filter((n) => n > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const mid = (x) => x.reduce((a, w) => a + daysBetween(z.date, w.date), 0) / x.length, wks = (mid(A) - mid(B)) / 7;
    const d = (f) => { const a = avg(A, f), b = avg(B, f); return a === null || b === null ? null : round1(a - b); };
    const kg = d((w) => w.kg), fatKg = d((w) => (w.kg * w.fat) / 100), mus = d((w) => w.muscle);
    return { days: Math.round(wks * 7), kg, fatKg, mus, rate: round2(((avg(A, (w) => w.kg) - avg(B, (w) => w.kg)) / wks / avg(B, (w) => w.kg)) * 100), n: A.length + B.length };
  }

  return {
    VERSION: '0.14.1', PART_LIST, tidyName, isJunkName, unfragment, repairSets, LB_HEVY, toLb, fromLb, lbLike, unitOf, repRange, workWeight, nextTarget, noteFromDetail, parseCsv, csvWorkouts, notionCsv, NOTION_CSV_HEAD,
    round1, round2, fmtInt, fmtKg, kstParts, kstDate, nowKST, todayKST, addDays, mondayOf,
    parseHevy, parseHevyDate, parseSetLine, textNumbers, textSecs, fromAi, peekAi, photoCuts, photoDay, STILL_BIKE,
    parseDetail, parseSetsDetail, parseDetailWarn, parseLegacyDetail, setsFromMains, parseDetailAll, mergeDayRecords,
    partOf, workSets, weekGauge, volumePreserve, pickMains, detailText, toDayRecord, cardioOf, cardioItems, cardioLine, cardioFromDetail,
    matchGoal, canonicalName, nz, eqTag,
    e1rm, weekBest, buildWeeks, weekScores, weekFutsal, isCardioExercise, mergeByName, learnAliases,
    THRESHOLDS, KEY3,
    SIX, LV_CUT, SCORE_GOAL, six, exKey, hasLift, isActiveDay, bests, weekScore100, level100, scoreHistory, needThisWeek, prTimeline, e1rmSeries, topLifts, freqLifts,
    daysBetween, dowNum, noteView, noteTrim, bestSet, josa, goalStreak, weekReport, buildNotifs, NOTIF_ID,
    WEEK, p6, dayTitle, planDays, planWeek, sesShort, planMoves, planBest, planTarget, planPropose, planFromGoals,
    LEVEL_RULE, SETS_TIER, isHurtNote, stepKg, levelCheck, levelDays,
    bwShare, bwAt, setLoad, exLoadVol, dayVol, weekVol, volGoals, volVerdict, niceKg, SIDE_SETS, metOf, futsalPace, cardioWeek, CARDIO_GOAL, runJump, ABS_STEPS, ABS_WORK, absPlan, bodyTrend,
  };
});
