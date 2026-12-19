/* 운동멱살 exdb.js: 기본 종목 사전. 이름은 Hevy 한국어 모양(이름 (기구))을 따른다.
 * p 부위: 하체, 가슴, 등, 어깨, 후면어깨, 팔, 복근, 유산소
 * q 기구: 바벨, 덤벨, 머신, 케이블, 스미스, 맨몸, 밴드, 기타
 * m 입력: w 무게와 횟수, b 맨몸 횟수(무게는 더할 때만), t 시간(초), c 유산소(분, km)
 * k 찾기 낱말(영어 이름 등)
 * 부위는 core.partOf 와 어긋나면 안 된다(시험이 본다). partOf 가 모르는 이름만 사전 부위로 정해진다. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WM = root.WM || {}; root.WM.exdb = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const L = [
    // 가슴
    ['벤치 프레스 (바벨)', '가슴', '바벨', 'w', 'bench press'],
    ['벤치 프레스 (덤벨)', '가슴', '덤벨', 'w', 'dumbbell bench press'],
    ['벤치 프레스 (스미스 머신)', '가슴', '스미스', 'w', 'smith machine bench press'],
    ['인클라인 벤치 프레스 (바벨)', '가슴', '바벨', 'w', 'incline bench press'],
    ['인클라인 벤치 프레스 (덤벨)', '가슴', '덤벨', 'w', 'incline dumbbell bench press'],
    ['인클라인 벤치 프레스 (스미스 머신)', '가슴', '스미스', 'w', 'incline smith bench press'],
    ['디클라인 벤치 프레스 (바벨)', '가슴', '바벨', 'w', 'decline bench press'],
    ['체스트 프레스 (머신)', '가슴', '머신', 'w', 'chest press'],
    ['인클라인 체스트 프레스 (머신)', '가슴', '머신', 'w', 'incline chest press'],
    ['아이소 래터럴 디클라인 프레스 (머신)', '가슴', '머신', 'w', 'iso lateral decline press'],
    ['아이소 래터럴 체스트 프레스 (머신)', '가슴', '머신', 'w', 'iso lateral chest press'],
    ['버터플라이 (펙덱)', '가슴', '머신', 'w', 'pec deck butterfly'],
    ['케이블 플라이 크로스오버', '가슴', '케이블', 'w', 'cable crossover fly'],
    ['플라이 (덤벨)', '가슴', '덤벨', 'w', 'dumbbell fly'],
    ['인클라인 플라이 (덤벨)', '가슴', '덤벨', 'w', 'incline fly'],
    ['딥스', '가슴', '맨몸', 'b', 'dips chest dip'],
    ['푸시업', '가슴', '맨몸', 'b', 'push up pushup'],
    ['인클라인 푸시업', '가슴', '맨몸', 'b', 'incline push up'],
    ['체스트 프레스 (밴드)', '가슴', '밴드', 'w', 'band chest press'],
    ['어시스트 딥스 (머신)', '가슴', '머신', 'w', 'assisted dip'],
    // 등
    ['턱걸이', '등', '맨몸', 'b', 'pull up pullup'],
    ['친업', '등', '맨몸', 'b', 'chin up'],
    ['어시스트 풀업 (머신)', '등', '머신', 'w', 'assisted pull up'],
    ['랫 풀다운 (케이블)', '등', '케이블', 'w', 'lat pulldown'],
    ['랫 풀다운 (머신)', '등', '머신', 'w', 'lat pulldown machine'],
    ['원암 랫 풀다운 (케이블)', '등', '케이블', 'w', 'single arm lat pulldown'],
    ['시티드 로우 (머신)', '등', '머신', 'w', 'seated row'],
    ['시티드 케이블 로우', '등', '케이블', 'w', 'seated cable row'],
    ['벤트오버 로우 (바벨)', '등', '바벨', 'w', 'barbell bent over row'],
    ['원암 로우 (덤벨)', '등', '덤벨', 'w', 'dumbbell row'],
    ['T바 로우', '등', '바벨', 'w', 't bar row'],
    ['아이소 래터럴 로우 (머신)', '등', '머신', 'w', 'iso lateral row'],
    ['아이소 래터럴 하이 로우 (머신)', '등', '머신', 'w', 'iso lateral high row'],
    ['로우 로우 (머신)', '등', '머신', 'w', 'low row'],
    ['암 풀다운 (케이블)', '등', '케이블', 'w', 'straight arm pulldown'],
    ['인버티드 로우', '등', '맨몸', 'b', 'inverted row'],
    ['백 익스텐션', '등', '맨몸', 'b', 'back extension hyperextension'],
    ['풀오버 (덤벨)', '등', '덤벨', 'w', 'pullover'],
    ['슈러그 (덤벨)', '등', '덤벨', 'w', 'shrug'],
    ['슈러그 (바벨)', '등', '바벨', 'w', 'barbell shrug'],
    // 하체
    ['스쿼트 (바벨)', '하체', '바벨', 'w', 'squat'],
    ['프론트 스쿼트 (바벨)', '하체', '바벨', 'w', 'front squat'],
    ['스쿼트 (스미스 머신)', '하체', '스미스', 'w', 'smith squat'],
    ['핵 스쿼트 (머신)', '하체', '머신', 'w', 'hack squat'],
    ['펜듈럼 스쿼트 (머신)', '하체', '머신', 'w', 'pendulum squat'],
    ['벨트 스쿼트 (머신)', '하체', '머신', 'w', 'belt squat'],
    ['고블릿 스쿼트 (덤벨)', '하체', '덤벨', 'w', 'goblet squat'],
    ['불가리안 스플릿 스쿼트 (덤벨)', '하체', '덤벨', 'w', 'bulgarian split squat'],
    ['맨몸 스쿼트', '하체', '맨몸', 'b', 'air squat bodyweight'],
    ['레그 프레스 (머신)', '하체', '머신', 'w', 'leg press'],
    ['레그 익스텐션 (머신)', '하체', '머신', 'w', 'leg extension'],
    ['라잉 레그 컬 (머신)', '하체', '머신', 'w', 'lying leg curl'],
    ['시티드 레그 컬 (머신)', '하체', '머신', 'w', 'seated leg curl'],
    ['루마니안 데드리프트 (바벨)', '하체', '바벨', 'w', 'romanian deadlift rdl'],
    ['루마니안 데드리프트 (덤벨)', '하체', '덤벨', 'w', 'dumbbell rdl'],
    ['데드리프트 (바벨)', '하체', '바벨', 'w', 'deadlift'],
    ['스모 데드리프트 (바벨)', '하체', '바벨', 'w', 'sumo deadlift'],
    ['런지 (덤벨)', '하체', '덤벨', 'w', 'lunge'],
    ['워킹 런지 (덤벨)', '하체', '덤벨', 'w', 'walking lunge'],
    ['힙 쓰러스트 (바벨)', '하체', '바벨', 'w', 'hip thrust'],
    ['힙 쓰러스트 (머신)', '하체', '머신', 'w', 'hip thrust machine'],
    ['힙 어브덕션 (머신)', '하체', '머신', 'w', 'hip abduction'],
    ['힙 어덕션 (머신)', '하체', '머신', 'w', 'hip adduction'],
    ['카프 레이즈 (머신)', '하체', '머신', 'w', 'calf raise'],
    ['카프 프레스 (머신)', '하체', '머신', 'w', 'calf press'],
    ['글루트 킥백 (머신)', '하체', '머신', 'w', 'glute kickback'],
    ['스텝업 (덤벨)', '하체', '덤벨', 'w', 'step up'],
    ['굿모닝 (바벨)', '하체', '바벨', 'w', 'good morning'],
    // 어깨
    ['오버헤드 프레스 (바벨)', '어깨', '바벨', 'w', 'overhead press ohp'],
    ['숄더 프레스 (덤벨)', '어깨', '덤벨', 'w', 'shoulder press'],
    ['숄더 프레스 (머신)', '어깨', '머신', 'w', 'shoulder press machine'],
    ['숄더 프레스 (스미스 머신)', '어깨', '스미스', 'w', 'smith shoulder press'],
    ['아놀드 프레스 (덤벨)', '어깨', '덤벨', 'w', 'arnold press'],
    ['레터럴 레이즈 (덤벨)', '어깨', '덤벨', 'w', 'lateral raise'],
    ['레터럴 레이즈 (머신)', '어깨', '머신', 'w', 'lateral raise machine'],
    ['레터럴 레이즈 (케이블)', '어깨', '케이블', 'w', 'cable lateral raise'],
    ['프론트 레이즈 (덤벨)', '어깨', '덤벨', 'w', 'front raise'],
    ['케이블 Y 레이즈', '어깨', '케이블', 'w', 'y raise'],
    ['리버스 펙덱 플라이 (머신)', '후면어깨', '머신', 'w', 'reverse pec deck rear delt fly'],
    ['페이스풀 (케이블)', '후면어깨', '케이블', 'w', 'face pull'],
    ['리어 델트 레이즈 (덤벨)', '후면어깨', '덤벨', 'w', 'rear delt raise'],
    ['리어 델트 플라이 (케이블)', '후면어깨', '케이블', 'w', 'rear delt fly cable'],
    // 팔
    ['바벨 컬', '팔', '바벨', 'w', 'barbell curl biceps'],
    ['EZ바 컬', '팔', '바벨', 'w', 'ez bar curl'],
    ['덤벨 컬', '팔', '덤벨', 'w', 'dumbbell curl bicep'],
    ['해머 컬 (덤벨)', '팔', '덤벨', 'w', 'hammer curl'],
    ['프리처 컬 (머신)', '팔', '머신', 'w', 'preacher curl'],
    ['케이블 컬', '팔', '케이블', 'w', 'cable curl'],
    ['케이블 해머 컬', '팔', '케이블', 'w', 'cable hammer curl'],
    ['컨센트레이션 컬 (덤벨)', '팔', '덤벨', 'w', 'concentration curl'],
    ['리스트 컬 (덤벨)', '팔', '덤벨', 'w', 'wrist curl'],
    ['트라이셉스 푸시다운 (케이블)', '팔', '케이블', 'w', 'triceps pushdown'],
    ['로프 푸시다운 (케이블)', '팔', '케이블', 'w', 'rope pushdown'],
    ['오버헤드 트라이셉스 익스텐션 (케이블)', '팔', '케이블', 'w', 'overhead triceps extension'],
    ['오버헤드 트라이셉스 익스텐션 (덤벨)', '팔', '덤벨', 'w', 'dumbbell triceps extension'],
    ['라잉 트라이셉스 익스텐션 (바벨)', '팔', '바벨', 'w', 'skull crusher lying triceps'],
    ['트라이셉스 킥백 (덤벨)', '팔', '덤벨', 'w', 'triceps kickback'],
    ['스컬 크러셔 (EZ바)', '팔', '바벨', 'w', 'skull crusher'],
    // 복근
    ['케이블 크런치', '복근', '케이블', 'w', 'cable crunch'],
    ['크런치', '복근', '맨몸', 'b', 'crunch'],
    ['크런치 (머신)', '복근', '머신', 'w', 'crunch machine'],
    ['바이시클 크런치', '복근', '맨몸', 'b', 'bicycle crunch'],
    ['행잉 레그 레이즈', '복근', '맨몸', 'b', 'hanging leg raise'],
    ['레그 레이즈', '복근', '맨몸', 'b', 'leg raise'],
    ['데드버그', '복근', '맨몸', 'b', 'dead bug'],
    ['앱 롤아웃', '복근', '기타', 'b', 'ab rollout wheel'],
    ['러시안 트위스트', '복근', '맨몸', 'b', 'russian twist'],
    ['싯업', '복근', '맨몸', 'b', 'sit up situp'],
    ['플랭크', '복근', '맨몸', 't', 'plank'],
    ['사이드 플랭크', '복근', '맨몸', 't', 'side plank'],
    // 유산소
    ['러닝 (트레드밀)', '유산소', '기타', 'c', 'treadmill run running'],
    ['야외 러닝', '유산소', '기타', 'c', 'outdoor run'],
    ['걷기', '유산소', '기타', 'c', 'walk walking'],
    ['인클라인 걷기 (트레드밀)', '유산소', '기타', 'c', 'incline walk'],
    ['사이클 (실내)', '유산소', '기타', 'c', 'bike cycle cycling'],
    ['천국의 계단', '유산소', '기타', 'c', 'stair climber stairmaster stair machine'],
    ['로잉 머신', '유산소', '기타', 'c', 'rowing machine erg'],
    ['일립티컬', '유산소', '기타', 'c', 'elliptical trainer'],
    ['줄넘기', '유산소', '기타', 'c', 'jump rope'],
    ['수영', '유산소', '기타', 'c', 'swim'],
  ];
  const LIST = L.map(([n, p, q, m, k]) => ({ n, p, q, m, k: k || '' }));
  // 부위 사전: 유산소는 빼고(유산소는 세트 모양으로 가린다) 이름 > 부위
  const PARTS = {};
  for (const e of LIST) if (e.p !== '유산소') PARTS[e.n] = e.p;
  const TABS = ['가슴', '등', '하체', '어깨', '팔', '복근', '유산소'];
  const tabOf = (p) => (p === '후면어깨' ? '어깨' : p);
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s()]/g, '');
  function find(name) { const k = norm(name); return LIST.find((e) => norm(e.n) === k) || null; }
  function search(q, list) {
    const k = norm(q);
    if (!k) return (list || LIST).slice();
    return (list || LIST).filter((e) => norm(e.n).includes(k) || norm(e.k).includes(k) || norm(e.q) === k);
  }
  // 다른 앱의 영어 이름(예: Bench Press (Dumbbell))을 사전의 한국어 이름으로 바꾼다. 못 찾으면 null
  const EQ_EN = [[/smith/i, '스미스'], [/barbell|ez ?bar|trap bar/i, '바벨'], [/dumbbell|kettlebell/i, '덤벨'], [/cable/i, '케이블'], [/machine|lever|plate|hammer strength/i, '머신'], [/band/i, '밴드'], [/bodyweight|weighted|assisted/i, '맨몸']];
  const en = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // 앞에 붙는 말이 한쪽에만 있으면 다른 종목이다(Incline Bench Press 와 벤치 프레스)
  const MODS = [['incline', /인클라인/], ['decline', /디클라인/], ['seated', /시티드/], ['lying', /라잉/], ['romanian', /루마니안/], ['front', /프론트/], ['reverse', /리버스/], ['sumo', /스모/], ['hack', /핵/], ['bulgarian', /불가리안/], ['rear', /리어|리버스/], ['hammer', /해머/], ['high', /하이/], ['assisted', /어시스트/], ['walk', /걷기/]];
  function fromEnglish(name) {
    const s = String(name || '').trim();
    if (!/[a-z]/i.test(s) || /[가-힣]/.test(s)) return null;
    const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(s);
    const base = m ? m[1] : s, eqTxt = m ? m[2] : '';
    let eq = '';
    for (const [re, q] of EQ_EN) if (re.test(eqTxt)) { eq = q; break; }
    const nb = en(base), full = en(base + ' ' + eqTxt);
    if (nb.length < 3) return null;
    let best = null, bs = 0;
    for (const e of LIST) {
      const words = String(e.k || '').toLowerCase().split(/\s+/).map(en).filter((w) => w.length >= 2);
      if (!words.length) continue;
      const mark = new Array(nb.length).fill(false);
      let miss = 0;
      for (const w of words) {
        const forms = w.length > 4 && /s$/.test(w) ? [w, w.slice(0, -1)] : [w];
        let hit = false;
        for (const f of forms) {
          const i = nb.indexOf(f);
          if (i >= 0) { for (let j = i; j < i + f.length; j++) mark[j] = true; hit = true; break; }
          if (full.includes(f)) { hit = true; break; }
        }
        if (!hit) miss += w.length;
      }
      const cover = mark.filter(Boolean).length / nb.length;
      if (cover < 0.6) continue;
      let sc = 100 * cover - miss * 0.5;
      if (eq) { if (e.q === eq) sc += 30; else if (e.q !== '기타' && e.q !== '맨몸') sc -= 30; }
      for (const [w, re] of MODS) if (full.includes(w) !== re.test(e.n)) sc -= 40;
      if (sc > bs) { bs = sc; best = e; }
    }
    return best && bs >= 60 ? best.n : null;
  }
  // ---------- 기록에 쌓인 여러 이름을 사전 이름 하나로 ----------
  // 랫풀다운(케이블), 렛 풀다운(케이블), Lat Pulldown (Cable) → 랫 풀다운 (케이블). 못 찾으면 들어온 이름 그대로
  const EQ_KO = [[/스미스|smith/i, '스미스'], [/바벨|barbell|ez ?bar/i, '바벨'], [/덤벨|dumbbell/i, '덤벨'], [/케이블|cable/i, '케이블'], [/머신|machine|원판|plate|레버|lever/i, '머신'], [/밴드|band/i, '밴드']];
  const eqOf = (s) => { for (const [re, q] of EQ_KO) if (re.test(s)) return q; return ''; };
  const ck = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').replace(/렛/g, '랫').replace(/래터럴|레터랄|레토럴/g, '레터럴').replace(/^iso/, '아이소').replace(/밴치/g, '벤치').replace(/컴$/, '컬');
  const split = (s) => { const m = /^(.*?)\s*\((.*)\)\s*$/.exec(String(s || '').trim()); return m ? [m[1], m[2]] : [String(s || '').trim(), '']; };
  const BY_BASE = new Map();
  for (const e of LIST) { const k = ck(split(e.n)[0]); if (!BY_BASE.has(k)) BY_BASE.set(k, []); BY_BASE.get(k).push(e); }
  // 사전과 이름이 달라 기계가 못 잇는 것(괄호 밖 이름 기준)
  const MANUAL = {
    '숄더머신': '숄더 프레스 (머신)', '숄더프레스': '숄더 프레스 (머신)', '시티드숄더프레스': '숄더 프레스 (머신)', '아이소숄더프레스': '숄더 프레스 (머신)',
    '암풀다운': '암 풀다운 (케이블)', '스트레이트암풀다운': '암 풀다운 (케이블)',
    '펙덱': '버터플라이 (펙덱)', '펙덱플라이': '버터플라이 (펙덱)', '버터플라이펙덱': '버터플라이 (펙덱)', '버터플라이펙덱플라이': '버터플라이 (펙덱)',
    '레터럴체스트프레스': '아이소 래터럴 체스트 프레스 (머신)',
    '인클라인체스트': '인클라인 체스트 프레스 (머신)',
    '덤벨프레스': '벤치 프레스 (덤벨)', '덤벨벤치프레스': '벤치 프레스 (덤벨)',
    '풀업': '턱걸이', '랫풀다운머신': '랫 풀다운 (머신)',
  };
  const memo = new Map();
  function canon(name) {
    const raw = String(name || '').trim();
    if (!raw) return raw;
    if (memo.has(raw)) return memo.get(raw);
    const done = (v) => { memo.set(raw, v); return v; };
    const hit = find(raw);
    if (hit) return done(hit.n);
    const [base, inner] = split(raw);
    // 영어 이름(괄호 안에 한글 설명이 있으면 괄호 밖 이름)
    const enName = fromEnglish(raw) || (inner && /[가-힣]/.test(inner) ? fromEnglish(base) : null);
    if (enName) return done(enName);
    const kb = ck(base);
    if (MANUAL[kb]) return done(MANUAL[kb]);
    const eq = eqOf(inner);
    const cands = BY_BASE.get(kb) || [];
    if (cands.length) {
      if (eq) { const e = cands.find((c) => c.q === eq || (eq === '스미스' && /스미스/.test(c.n))); if (e) return done(e.n); if (cands.length === 1 && (cands[0].q === '기타' || cands[0].q === '맨몸' || !/\(/.test(cands[0].n))) return done(cands[0].n); return done(raw); }
      return done(cands[0].n); // 기구를 안 적었으면 사전 첫 기구(벤치 프레스는 바벨, 랫 풀다운은 케이블)
    }
    return done(raw);
  }
  return { LIST, PARTS, TABS, tabOf, find, search, norm, fromEnglish, canon };
});
