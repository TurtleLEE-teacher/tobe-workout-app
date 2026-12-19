/* 운동멱살 my.js: 마이 탭. 캐릭터(성별, 옷), 주간 목표(목표 부위, 목표 세트, 목표 일수), 휴식 타이머,
 * 루틴 관리, 내 종목, 백업 파일 내보내기와 불러오기, 개인 연결(노션, 접어 둠), 앱 정보. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc;
  const doc = root.document;
  const PARTS6 = ['하체', '가슴', '등', '어깨', '팔', '복근'];
  const BACKUP_KEYS = ['profile', 'routines', 'myEx', 'restWeeks', 'goals', 'notionCsvSince', 'units', 'injuries'];
  const INJ_WEEKS = [[1, '1주'], [2, '2주'], [4, '4주'], [6, '6주'], [8, '8주']];
  const CSV_INPUT = '<input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" data-my="csv" hidden>';
  const NOTION_TPL_URL = 'https://minsssul.notion.site/a22e6a3263da4504b768d5a08cf7daa2';
  const PRIVACY_URL = /workers\.dev$/.test(location.hostname) ? '/privacy' : 'https://workout-mugsal.ahfifa88.workers.dev/privacy';

  function seg(key, opts) {
    return '<div class="seg2">' + opts.map(([v, l]) => '<button class="' + (String(S.prof[key]) === String(v) ? 'on' : '') + '" data-act="myset" data-k="' + key + '" data-v="' + esc(v) + '">' + esc(l) + '</button>').join('') + '</div>';
  }
  function html() {
    const P = S.prof, H = ui.history(), lv = H[H.length - 1].level;
    let h = '<div class="top"><h1>마이</h1></div>';
    // 캐릭터
    h += '<div class="card"><h2>내 캐릭터</h2><div class="my-char"><img src="' + ui.charSrc(lv) + '" alt="" width="88" height="128"><div class="grow">';
    h += '<div class="field" style="margin-top:0"><span>성별</span>' + seg('sex', [['m', '남자'], ['f', '여자']]) + '</div>';
    h += '<div class="field" style="margin-bottom:0"><span>옷</span>' + seg('costume', [['t', '기본 티'], ['w', '트레이닝복']]) + '</div></div></div>';
    if (!ui.CHAR_READY[P.sex + P.costume]) h += '<p class="xs muted" style="margin:12px 0 0">이 캐릭터 그림은 준비 중이다. 나올 때까지 기본 캐릭터로 보인다.</p>';
    h += '</div>';
    // 목표
    h += '<div class="card"><h2>주간 목표</h2>';
    h += '<div class="field" style="margin-top:0"><span>목표 부위 (부위 볼륨 60점을 똑같이 나눈다)</span><div class="chipset">' + PARTS6.map((p) => '<button class="opt' + (P.parts.includes(p) ? ' on' : '') + '" data-act="mypart" data-v="' + p + '">' + p + '</button>').join('') + '</div></div>';
    h += '<div class="field"><span>부위마다 주 목표 세트</span>' + seg('sets', [[6, '초보 6'], [10, '보통 10'], [14, '상급 14']]) + '</div>';
    h += '<div class="field"><span>주 목표 운동 일수</span>' + seg('days', [[2, '2일'], [3, '3일'], [4, '4일'], [5, '5일']]) + '</div>';
    h += '<div class="field" style="margin-bottom:0"><span>휴식 타이머</span>' + seg('rest', [[60, '60초'], [90, '90초'], [120, '2분'], [180, '3분']]) + '</div>';
    h += '<div class="field" style="margin-bottom:0"><span>무게 단위</span>' + seg('lb', [['auto', '자동 (파운드 머신은 lb)'], ['kg', '항상 kg']]) + '</div>';
    h += '<p class="xs muted" style="margin:12px 0 0">목표를 바꾸면 지난 주 점수도 새 목표로 다시 계산한다. 무게 단위는 기록 화면 종목 카드에서 종목마다 바꿀 수도 있다.</p></div>';
    h += injuryHtml();
    // 루틴, 내 종목
    h += '<div class="card"><h2>루틴</h2>';
    h += S.routines.length ? S.routines.map((r) => '<div class="li"><div class="grow"><b>' + esc(r.name) + '</b><div class="xs muted">' + esc(r.exs.map((e) => e.name + ' ' + e.n + '세트').join(', ')) + '</div></div><button class="link" data-act="myrtdel" data-id="' + esc(r.id) + '">빼기</button></div>').join('') : '<p class="small muted" style="margin:0">기록 화면에서 「루틴으로 저장」을 누르면 여기에 생긴다.</p>';
    h += '</div>';
    if (S.myEx.length) h += '<div class="card"><h2>내 종목</h2>' + S.myEx.map((e, i) => '<div class="li"><div class="grow"><b>' + esc(e.n) + '</b><div class="xs muted">' + esc(e.p) + '</div></div><button class="link" data-act="myexdel" data-i="' + i + '">빼기</button></div>').join('') + '</div>';
    // 데이터
    h += '<div class="card"><h2>데이터</h2><div class="stack"><button class="btn sub sm" data-act="mybackup">백업 파일 내보내기</button>';
    h += '<label class="btn gray sm" role="button">백업 파일 불러오기<input type="file" accept="application/json,.json" data-my="file" hidden></label>';
    h += '<label class="btn gray sm" role="button">다른 앱 기록 파일 가져오기 (CSV)' + CSV_INPUT + '</label>';
    h += '<button class="btn gray sm" data-act="mypaste">다른 앱 기록 붙여넣기</button>';
    h += '<button class="btn gray sm" data-act="mynotioncsv">노션용 CSV 내보내기</button></div>';
    h += '<p class="xs muted" style="margin:12px 0 0">Hevy, Strong, FitNotes 에서 내보낸 CSV 파일을 고르면 지난 기록이 한 번에 들어온다. 노션 템플릿에서 내보낸 CSV 와 날짜, 종목, 무게, 횟수 머리글이 있는 표도 읽는다. 노션용 CSV 는 노션 템플릿의 「운동 기록」 표에 「CSV 병합」으로 넣는다.</p>';
    h += '<p class="xs" style="margin:8px 0 0"><a class="link" style="padding:0" href="' + NOTION_TPL_URL + '" target="_blank" rel="noopener" data-act="mynotiontpl">노션 템플릿 받기 (복제해서 내 노션에 두기)</a></p>';
    h += '<p class="xs muted" style="margin:12px 0 0">기록은 이 폰에만 있다. 폰을 바꾸거나 앱을 지우기 전에 백업 파일을 내보내 둔다.' + (S.lastBackup ? ' 마지막 백업: ' + esc(ui.mdLabel(S.lastBackup)) : '') + '</p>';
    if (S.notionCsvSince) h += '<p class="xs muted" style="margin:8px 0 0">노션용 CSV: ' + esc(ui.mdLabel(S.notionCsvSince)) + '까지 내보냈다. 다음에는 그 뒤 기록만 나간다. <button class="link" style="padding:0" data-act="mynotioncsvall">전체 다시 내보내기</button></p>';
    h += '<div style="text-align:center;margin-top:8px"><button class="link" data-act="mywipe">모든 기록 지우기</button></div></div>';
    // 개인 연결(노션): 개발자 본인용이라 연결돼 있거나, 앱 정보를 5번 눌렀을 때만 보인다
    if (S.configured || S.devOpen) {
    h += '<details class="card adv"><summary><b>개인 연결 (노션)</b><span class="xs muted">' + (S.configured ? '연결됨' : '쓰지 않음') + '</span></summary>';
    h += '<form id="cfgForm" autocomplete="on" style="margin-top:12px"><input type="text" name="username" autocomplete="username" value="workout-mugsal" hidden readonly>';
    h += '<label class="field" style="margin-top:0"><span>앱 키' + (S.configured ? ' (저장돼 있다. 바꿀 때만 입력)' : '') + '</span><input class="inp" type="password" name="password" id="cfgKey" autocomplete="current-password" value=""></label>';
    h += '<label class="field"><span>서버 주소 (보통 비워 둔다)</span><input class="inp" type="url" id="cfgBase" autocomplete="off" placeholder="https://..." value="' + esc(S.apiBase) + '"></label>';
    h += '<button class="btn" type="submit">저장</button></form>';
    h += '<div class="stack" style="margin-top:12px"><button class="btn sub sm" data-act="health">서버와 노션 확인</button><div class="small" id="healthOut">' + esc(S.healthMsg) + '</div>';
    h += '<button class="btn sub sm" data-act="import">노션에서 지난 기록 가져오기</button><div class="small" id="importOut">' + esc(S.importMsg) + '</div></div></details>';
    }
    // 앱 정보
    const ver = (doc.querySelector('meta[name=app-build]') || {}).content || '';
    h += '<div class="card soft"><div class="small muted" data-act="myver">운동멱살 ' + esc(core.VERSION) + ' (' + esc(ver) + ')<br>폰에 저장된 운동 ' + S.workouts.length + '일' + (S.configured ? ', 못 보낸 기록 ' + S.outbox.length + '건' : '') + '</div><div class="small" style="margin-top:8px"><a class="link" href="' + PRIVACY_URL + '" target="_blank" rel="noopener" data-act="myprivacy">개인정보 처리방침</a></div></div>';
    return h;
  }

  // 부상 모드: 부위와 기간. 그 기간에는 주간 점수 목표에서 그 부위를 뺀다
  function injuryHtml() {
    const today = core.todayKST(), D = S.injDraft || (S.injDraft = { part: '하체', weeks: 4 });
    const list = (S.injuries || []).map((x, i) => ({ ...x, i })).filter((x) => !x.to || x.to >= core.addDays(today, -28));
    let h = '<div class="card"><h2>부상 모드</h2>';
    if (list.length) h += list.map((x) => {
      const on = (!x.from || x.from <= today) && (!x.to || x.to >= today);
      return '<div class="li"><div class="grow"><b>' + esc(x.part) + '</b> <span class="xs ' + (on ? 'warn' : 'muted') + '">' + (on ? '쉬는 중' : x.to < today ? '끝남' : '예정') + '</span><div class="xs muted">' + esc(ui.mdLabel(x.from)) + ' ~ ' + esc(x.to ? ui.mdLabel(x.to) : '끝날 때까지') + (x.memo ? ', ' + esc(x.memo) : '') + '</div></div>' +
        (on ? '<button class="link" data-act="myinjend" data-i="' + x.i + '">끝내기</button>' : '') + '<button class="link" data-act="myinjdel" data-i="' + x.i + '">빼기</button></div>';
    }).join('');
    h += '<div class="field"' + (list.length ? '' : ' style="margin-top:0"') + '><span>다친 부위</span><div class="chipset">' + PARTS6.map((p) => '<button class="opt' + (D.part === p ? ' on' : '') + '" data-act="myinjpart" data-v="' + p + '">' + p + '</button>').join('') + '</div></div>';
    h += '<div class="field"><span>쉬는 기간 (오늘부터)</span><div class="seg2">' + INJ_WEEKS.map(([v, l]) => '<button class="' + (D.weeks === v ? 'on' : '') + '" data-act="myinjwk" data-v="' + v + '">' + l + '</button>').join('') + '</div></div>';
    h += '<button class="btn sub sm" data-act="myinjadd">부상 등록</button>';
    h += '<p class="xs muted" style="margin:12px 0 0">쉬는 부위는 주간 점수 목표에서 빠지고 부위 볼륨 60점을 남은 목표 부위로 나눈다. 기록 화면에서 그 부위 종목에 표시가 뜬다.</p></div>';
    return h;
  }
  async function saveInjuries() { await store.setSetting('injuries', S.injuries); ui.touch(); ui.render(); }
  async function saveProf() { await store.setSetting('profile', S.prof); ui.touch(); }
  async function exportBackup() {
    const data = { app: 'workout-mugsal', ver: 1, at: new Date().toISOString(), workouts: await store.all('workouts'), settings: {}, parts: await store.dict('parts'), aliases: await store.dict('aliases') };
    for (const k of BACKUP_KEYS) data.settings[k] = await store.getSetting(k, null);
    const fname = '운동멱살_백업_' + core.todayKST() + '.json';
    if (WM.native && WM.native.isNative()) {
      try { await WM.native.saveText(fname, JSON.stringify(data)); } catch (e) { ui.toast('백업 파일을 만들지 못했다: ' + e.message); return; }
    } else {
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = doc.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fname;
      doc.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    S.lastBackup = core.todayKST();
    await store.setSetting('lastBackup', S.lastBackup);
    ui.toast('백업 파일을 내보냈다(운동 ' + data.workouts.length + '일)');
    ui.render();
  }
  async function importBackup(file) {
    const text = await file.text();
    let d;
    try { d = JSON.parse(text); } catch (e) { ui.toast('백업 파일이 아니다'); return; }
    if (!d || d.app !== 'workout-mugsal' || !Array.isArray(d.workouts)) { ui.toast('운동멱살 백업 파일이 아니다'); return; }
    let n = 0;
    for (const w of d.workouts) if (w && /^\d{4}-\d{2}-\d{2}$/.test(w.date) && Array.isArray(w.exercises)) { await store.put('workouts', w); n++; }
    for (const k of BACKUP_KEYS) if (d.settings && d.settings[k] !== null && d.settings[k] !== undefined) await store.setSetting(k, d.settings[k]);
    for (const [k, v] of Object.entries(d.parts || {})) await store.setDict('parts', k, v);
    for (const [k, v] of Object.entries(d.aliases || {})) await store.setDict('aliases', k, v);
    await ui.loadAll();
    ui.render();
    ui.toast('백업에서 운동 ' + n + '일을 불러왔다');
  }
  // ---------- 다른 앱 기록 파일(CSV) ----------
  function csvRead(text, unit) {
    const r = core.csvWorkouts(text, { unit });
    if (r.error) return r;
    const exdb = WM.exdb, renamed = new Set(), kept = new Set();
    for (const w of r.workouts) for (const e of w.exercises) {
      if (exdb && exdb.find(e.name)) continue;
      const ko = exdb && exdb.fromEnglish(e.name);
      if (ko) { renamed.add(e.name); e.name = ko; } else kept.add(e.name);
    }
    // 이름을 바꾸다 같은 날 같은 종목이 둘이 되면 합친다
    for (const w of r.workouts) {
      const m = new Map();
      for (const e of w.exercises) { if (m.has(e.name)) { const x = m.get(e.name); x.sets.push(...e.sets); if (e.note && !x.note.includes(e.note)) x.note = (x.note ? x.note + ' ' : '') + e.note; } else m.set(e.name, e); }
      w.exercises = [...m.values()];
    }
    const have = new Set(S.workouts.map((w) => w.date));
    r.fresh = r.workouts.filter((w) => !have.has(w.date));
    r.skip = r.workouts.length - r.fresh.length;
    r.renamed = renamed.size; r.kept = [...kept];
    r.unit = unit;
    return r;
  }
  async function csvOpen(file) {
    let text;
    try { text = await file.text(); } catch (e) { ui.toast('파일을 읽지 못했다'); return; }
    const r = csvRead(text, 'kg');
    if (r.error) { ui.toast('기록 파일로 읽지 못했다: ' + r.error); return; }
    if (!r.workouts.length) { ui.toast('파일에 세트가 없다'); return; }
    S.csvText = text;
    ui.openSheet('mycsv', r);
  }
  function csvSheetHtml() {
    const r = S.sheetData || {};
    const dot = (d) => String(d || '').replace(/-/g, '.');
    let h = '<div class="panel"><div class="top"><h1>다른 앱 기록 가져오기</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div><div class="card">';
    h += '<div class="small muted">' + esc(r.app === '표' ? '표 파일' : r.app + ' 파일') + '로 읽었다</div>';
    h += '<div class="big num" style="margin-top:4px">' + (r.fresh || []).length + '일</div>';
    h += '<p class="small" style="margin:8px 0 0">파일: 운동 ' + (r.workouts || []).length + '일, 세트 ' + core.fmtInt(r.sets || 0) + '개 (' + esc(dot(r.first) + ' ~ ' + dot(r.last)) + ')</p>';
    h += '<p class="small" style="margin:4px 0 0">' + (r.skip ? '폰에 기록이 있는 ' + r.skip + '일은 건너뛰고 ' : '') + '새로 ' + (r.fresh || []).length + '일을 더한다' + (r.bad ? '. 날짜나 종목이 없는 ' + r.bad + '줄은 뺐다' : '') + '</p>';
    if (r.renamed || (r.kept || []).length) h += '<p class="xs muted" style="margin:8px 0 0">' + (r.renamed ? '종목 이름 ' + r.renamed + '개를 한국어 이름으로 바꿨다. ' : '') + ((r.kept || []).length ? '사전에 없는 ' + r.kept.length + '개는 그대로 둔다: ' + esc(r.kept.slice(0, 5).join(', ')) + (r.kept.length > 5 ? ' 외 ' + (r.kept.length - 5) : '') : '') + '</p>';
    if (!r.unitKnown) h += '<div class="field"><span>파일의 무게 단위</span><div class="seg2">' + [['kg', 'kg'], ['lb', '파운드 (lb)']].map(([v, l]) => '<button class="' + (r.unit === v ? 'on' : '') + '" data-act="mycsvunit" data-v="' + v + '">' + l + '</button>').join('') + '</div></div>';
    h += '<div class="stack" style="margin-top:16px">' + ((r.fresh || []).length ? '<button class="btn" data-act="mycsvgo">' + r.fresh.length + '일 가져오기</button>' : '<p class="small muted" style="margin:0;text-align:center">새로 들어올 날이 없다</p>') + '<button class="btn gray" data-act="close">닫기</button></div></div></div>';
    return h;
  }
  async function csvImport() {
    const r = S.sheetData;
    if (!r || !r.fresh) return;
    let n = 0;
    for (const w of r.fresh) { await store.put('workouts', w); n++; }
    S.csvText = '';
    ui.closeSheet();
    await ui.loadAll();
    ui.render();
    ui.toast('다른 앱 기록 ' + n + '일을 가져왔다');
  }
  // 노션 템플릿 「운동 기록」 표에 넣을 CSV (하루 한 줄)
  // 처음에는 전부, 그다음부터는 지난번에 내보낸 날 뒤의 새 기록만(노션 「CSV 병합」은 같은 날이 또 들어가면 줄이 겹친다)
  async function exportNotionCsv(all) {
    const since = all ? '' : S.notionCsvSince || '';
    const list = S.workouts.filter((w) => w.date > since);
    const text = core.notionCsv(list, ui.partDict ? ui.partDict() : null);
    const n = text.split('\n').length - 1;
    if (!n) { ui.toast(since ? ui.mdLabel(since) + ' 뒤로 새 기록이 없다' : '내보낼 운동 기록이 없다'); return; }
    const fname = '운동멱살_노션용_' + core.todayKST() + '.csv';
    if (WM.native && WM.native.isNative()) {
      try { await WM.native.saveText(fname, text, '노션용 CSV 저장'); } catch (e) { ui.toast('파일을 만들지 못했다: ' + e.message); return; }
    } else {
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      const a = doc.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fname;
      doc.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    S.notionCsvSince = list.reduce((m, w) => (w.date > m ? w.date : m), since);
    await store.setSetting('notionCsvSince', S.notionCsvSince);
    ui.toast('노션용 CSV 를 만들었다(' + (since ? '새 기록 ' : '운동 ') + n + '일)');
    ui.render();
  }
  async function act(a, el, ds) {
    if (a === 'myset') {
      const k = ds.k, v = ds.v;
      S.prof[k] = ['sets', 'days', 'rest'].includes(k) ? +v : v;
      // 항상 kg 를 고르면 종목마다 고른 단위도 지운다
      if (k === 'lb' && v === 'kg' && Object.keys(S.units || {}).length) { S.units = {}; await store.setSetting('units', {}); }
      await saveProf(); ui.render(); return true;
    }
    if (a === 'mypart') {
      const p = ds.v, P = S.prof;
      if (P.parts.includes(p)) { if (P.parts.length === 1) { ui.toast('목표 부위는 1개 이상이다'); return true; } P.parts = P.parts.filter((x) => x !== p); }
      else P.parts = PARTS6.filter((x) => x === p || P.parts.includes(x));
      await saveProf(); ui.render(); return true;
    }
    if (a === 'myinjpart') { S.injDraft.part = ds.v; ui.render(); return true; }
    if (a === 'myinjwk') { S.injDraft.weeks = +ds.v; ui.render(); return true; }
    if (a === 'myinjadd') {
      const D = S.injDraft, from = core.todayKST();
      S.injuries = (S.injuries || []).concat([{ part: D.part, from, to: core.addDays(from, D.weeks * 7 - 1), memo: '' }]);
      await saveInjuries(); ui.toast(D.part + ' 부상 모드를 켰다(' + D.weeks + '주)'); return true;
    }
    if (a === 'myinjend') { const x = S.injuries[+ds.i]; if (x) { x.to = core.addDays(core.todayKST(), -1) < x.from ? x.from : core.addDays(core.todayKST(), -1); await saveInjuries(); ui.toast(x.part + ' 부상 모드를 끝냈다'); } return true; }
    if (a === 'myinjdel') { S.injuries.splice(+ds.i, 1); await saveInjuries(); return true; }
    if (a === 'myrtdel') { S.routines = S.routines.filter((r) => r.id !== ds.id); await store.setSetting('routines', S.routines); ui.render(); return true; }
    if (a === 'myexdel') { S.myEx.splice(+ds.i, 1); await store.setSetting('myEx', S.myEx); ui.render(); return true; }
    if (a === 'mybackup') { await exportBackup(); return true; }
    if (a === 'mycsvunit') { const r = csvRead(S.csvText || '', ds.v); if (!r.error) ui.openSheet('mycsv', r); return true; }
    if (a === 'mycsvgo') { await csvImport(); return true; }
    if (a === 'mynotioncsv') { await exportNotionCsv(false); return true; }
    if (a === 'mynotioncsvall') { await exportNotionCsv(true); return true; }
    if (a === 'mypaste') { S.mode = 'paste'; ui.goTab('rec'); return true; }
    if (a === 'mywipe') { ui.openSheet('mywipe'); return true; }
    if (a === 'mynotiontpl') { if (WM.native && WM.native.isNative()) { WM.native.openUrl(NOTION_TPL_URL); return true; } return false; }
    if (a === 'myprivacy') { if (WM.native && WM.native.isNative()) { WM.native.openUrl(PRIVACY_URL); return true; } return false; }
    if (a === 'mywipego') { await wipeAll(); return true; }
    if (a === 'myver') { S.verTap = (S.verTap || 0) + 1; if (S.verTap >= 5 && !S.devOpen) { S.devOpen = true; ui.render(); ui.toast('개인 연결 설정을 열었다'); } return true; }
    return false;
  }
  async function change(el) {
    if (el.dataset && el.dataset.my === 'csv') { const f = el.files && el.files[0]; if (f) await csvOpen(f); el.value = ''; return true; }
    if (el.dataset && el.dataset.my === 'file') { const f = el.files && el.files[0]; if (f) await importBackup(f); el.value = ''; return true; }
    return false;
  }
  async function init() { S.lastBackup = await store.getSetting('lastBackup', ''); S.notionCsvSince = await store.getSetting('notionCsvSince', ''); }
  // 모든 기록 지우기: 폰 안 저장소를 모두 비우고 처음 화면으로 돌아간다. 노션으로 보낸 기록은 노션에 남는다
  const STORES = ['workouts', 'aliases', 'parts', 'outbox', 'settings', 'compares'];
  async function wipeAll() {
    for (const s of STORES) await store.clear(s);
    try { for (const k of Object.keys(localStorage)) if (k.indexOf('wm_') === 0) localStorage.removeItem(k); } catch (e) { /* 없음 */ }
    ui.closeSheet();
    ui.toast('모든 기록을 지웠다');
    setTimeout(() => location.reload(), 600);
  }
  function wipeSheetHtml() {
    let h = '<div class="panel"><div class="top"><h1>모든 기록 지우기</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ui.ICON.close + '</button></div><div class="card">';
    h += '<p class="small" style="margin-top:0">이 폰에 저장된 운동 ' + S.workouts.length + '일, 루틴, 내 종목, 목표 설정을 모두 지운다. 되돌릴 수 없다.</p>';
    h += '<p class="small muted">' + (S.lastBackup ? '마지막 백업 파일: ' + esc(ui.mdLabel(S.lastBackup)) + '. ' : '아직 백업 파일을 내보낸 적이 없다. ') + '남겨 두려면 먼저 백업 파일을 내보낸다.' + (S.configured ? ' 노션으로 보낸 기록은 노션에 그대로 남는다.' : '') + '</p>';
    h += '<div class="stack"><button class="btn danger" data-act="mywipego">모두 지운다</button><button class="btn sub" data-act="mybackup">먼저 백업 파일 내보내기</button><button class="btn gray" data-act="close">돌아가기</button></div></div></div>';
    return h;
  }
  WM.mods.my = { html, act, change, init, sheets: { mywipe: wipeSheetHtml, mycsv: csvSheetHtml }, CSV_INPUT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
