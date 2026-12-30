/* 운동멱살 my.js: 마이 탭. 식단멱살 마이와 같은 틀이다(2026-12-19 0.4.0, 2026-12-22 0.5.0: 알림, 체중, 화면 색, 사용 가이드, 의견 보내기를 더했다).
 * 맨 위 캐릭터 카드와 주간 목표 카드, 그 아래 목록(아이콘 타일 + 이름 + 지금 값 + 꺾쇠). 목록을 누르면 하위 화면이나 시트가 열린다.
 * 하위 화면(화면 전체, 왼쪽 위 뒤로): 목표와 부위, 부상 모드, 루틴과 내 종목, 백업과 내보내기, 다른 앱 기록 가져오기, 노션 연결, 앱 정보.
 * 시트(아래에서 올라옴): 캐릭터, 휴식 타이머, 무게 단위, 모든 기록 지우기, 다른 앱 기록 확인.
 * 화면 글은 식단멱살처럼 해요체로 쓴다. */
(function (root) {
  'use strict';
  const WM = root.WM, ui = WM.ui, core = WM.core, store = WM.store;
  const S = ui.S, esc = ui.esc, ICON = ui.ICON;
  const doc = root.document;
  const PARTS6 = ['하체', '가슴', '등', '어깨', '팔', '복근'];
  const BACKUP_KEYS = ['profile', 'routines', 'myEx', 'restWeeks', 'goals', 'notionCsvSince', 'units', 'injuries', 'weights', 'notify', 'theme', 'shareHide', 'plan', 'planWk', 'lv', 'cdFix'];
  const FEEDBACK_MAIL = 'ahfifa88@gmail.com';
  const INJ_WEEKS = [[1, '1주'], [2, '2주'], [4, '4주'], [6, '6주'], [8, '8주']];
  const CSV_INPUT = '<input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" data-my="csv" hidden>';
  const NOTION_TPL_URL = 'https://minsssul.notion.site/a22e6a3263da4504b768d5a08cf7daa2';
  const PRIVACY_URL = /workers\.dev$/.test(location.hostname) ? '/privacy' : 'https://workout-mugsal.ahfifa88.workers.dev/privacy';
  const SETS_NAME = { 6: '초보', 10: '보통', 14: '상급' };
  const REST_NAME = (s) => (s >= 120 ? s / 60 + '분' : s + '초');
  // 아이콘 타일 색(식단멱살 마이와 같은 묶음)
  const TILE = {
    pri: ['var(--pri-l)', 'var(--pri-d)'], orange: ['#fff5e0', '#c47f00'], purple: ['#f0ecff', '#6b47ff'], blue: ['#e8f1ff', '#2563eb'],
    green: ['#eafaf1', '#10b26c'], pink: ['#fff0f5', '#e0457b'], gray: ['#f2f4f6', '#4e5968'], ink: ['var(--line2)', 'var(--ink)'],
  };
  const PAGE_NAMES = ['mygoal', 'myinj', 'myrt', 'mydata', 'myimport', 'mynotion', 'myabout', 'myguide'];
  for (const p of PAGE_NAMES) ui.PAGES.add(p);

  const lic = (ic, t) => '<span class="lic" style="background:' + TILE[t][0] + ';color:' + TILE[t][1] + '">' + ICON[ic] + '</span>';
  // 의견 보내기: 메일 앱에 초안만 만든다(보내기는 사용자가 누를 때만). 앱이 따로 받는 정보는 없다
  function feedbackUrl() {
    const A = S.about || {}, ver = (A.native ? '앱 ' + (A.version || '') : '웹판') + ' ' + core.VERSION;
    const body = '좋았던 점:\n\n불편했던 점:\n\n있었으면 하는 기능:\n\n(' + ver + ')';
    return 'mailto:' + FEEDBACK_MAIL + '?subject=' + encodeURIComponent('[운동멱살 의견] ' + ver) + '&body=' + encodeURIComponent(body);
  }
  // 목록 한 줄: 누르면 act(data-v) 를 부른다. sub 는 이름 아래 작은 글, val 은 오른쪽 지금 값
  function li(act, v, ic, t, label, val, sub, valOn) {
    return '<button class="li" data-act="' + act + '" data-v="' + (v || '') + '">' + lic(ic, t) + '<span class="grow">' + label + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</span><span class="lv' + (valOn ? ' on' : '') + '">' + (val ? esc(val) : '') + ICON.right + '</span></button>';
  }
  function seg(key, opts) {
    return '<div class="seg2">' + opts.map(([v, l]) => '<button class="' + (String(S.prof[key]) === String(v) ? 'on' : '') + '" data-act="myset" data-k="' + key + '" data-v="' + esc(v) + '">' + esc(l) + '</button>').join('') + '</div>';
  }
  const sheetTop = (title) => '<div class="top"><h1>' + esc(title) + '</h1><button class="iconbtn" data-act="close" aria-label="닫기">' + ICON.close + '</button></div>';
  const activeInjuries = () => { const t = core.todayKST(); return (S.injuries || []).filter((x) => (!x.from || x.from <= t) && (!x.to || x.to >= t)); };

  // ---------- 마이 첫 화면 ----------
  function html() {
    const P = S.prof, H = ui.history(), lv = H[H.length - 1].level;
    const look = (P.sex === 'f' ? '여자' : '남자') + ', ' + (P.costume === 'w' ? '트레이닝복' : '기본 티');
    let h = '<div class="top"><h1>마이</h1></div>';
    // 캐릭터 카드(식단멱살 프로필 카드 자리)
    h += '<div class="card"><button class="between prof" data-act="myopen" data-v="mychar"><span class="row"><img class="prof-img" src="' + ui.charSrc(lv) + '" alt="" width="56" height="81"><span><b class="prof-n">내 캐릭터</b><span class="small muted">' + esc(look) + '</span></span></span>' + ICON.right + '</button></div>';
    // 주간 계획 카드(식단멱살 목표 칼로리 카드 자리)
    h += '<div class="card"><button class="between goalc" data-act="myopen" data-v="plan"><span><span class="xs muted">주간 계획</span><b class="goal-big num">' + esc(WM.mods.plan.myValue()) + '</b><span class="small muted">요일마다 할 운동을 정해 둬요</span></span>' + ICON.right + '</button></div>';
    // 운동 설정
    const inj = activeInjuries();
    h += '<div class="list">' +
      li('myopen', 'mygoal', 'target', 'pri', '목표와 부위', (SETS_NAME[P.sets] || '') + ' ' + P.sets + '세트') +
      li('myopen', 'volgoal', 'dumbbell', 'blue', '부위별 목표 볼륨', Object.keys(P.vg || {}).length ? '직접 정함' : '추천') +
      li('myopen', 'myinj', 'aid', 'pink', '부상 모드', inj.length ? inj.map((x) => x.part).join(', ') + ' 쉬는 중' : '꺼짐', '', inj.length > 0) +
      li('myopen', 'myrest', 'clock', 'orange', '휴식 타이머', REST_NAME(P.rest)) +
      li('myopen', 'myunit', 'scale', 'green', '무게 단위', P.lb === 'kg' ? '항상 kg' : '자동') +
      li('myopen', 'myrt', 'list', 'purple', '루틴과 내 종목', S.routines.length + S.myEx.length ? '루틴 ' + S.routines.length + '개' : '') +
      li('myopen', 'mynotify', 'bell', 'orange', '알림', WM.mods.notify ? WM.mods.notify.value() : '', '', !!(S.notify && S.notify.on)) + '</div>';
    // 기록
    const wl = S.weights.length ? S.weights[S.weights.length - 1] : null;
    h += '<div class="list">' +
      li('bodyopen', '', 'scale', 'purple', '체중 기록', wl ? core.fmtKg(wl.kg) + 'kg' : '') +
      li('myopen', 'mydata', 'download', 'blue', '백업과 내보내기', S.lastBackup ? ui.mdLabel(S.lastBackup) + ' 백업' : '아직 안 함') +
      li('myopen', 'myimport', 'upload', 'green', '다른 앱 기록 가져오기', '') +
      li('myopen', 'mynotion', 'notion', 'ink', '노션 연결', S.configured ? '연결됨' : '연결하기', '', S.configured) + '</div>';
    // 앱
    h += '<div class="list">' +
      li('myopen', 'mychar', 'my', 'pri', '캐릭터', look) +
      li('myopen', 'mytheme', 'palette', 'pink', '화면 색', (ui.THEMES[S.theme] || ui.THEMES.blue).n) +
      li('myopen', 'myguide', 'book', 'blue', '사용 가이드', '') +
      '<a class="li" href="' + feedbackUrl() + '" data-act="myfeedback">' + lic('mail', 'green') + '<span class="grow">의견 보내기<span class="sub">메일 앱에서 초안이 열려요</span></span><span class="lv">' + ICON.right + '</span></a>' +
      '<a class="li" href="' + PRIVACY_URL + '" target="_blank" rel="noopener" data-act="myprivacy">' + lic('shield', 'gray') + '<span class="grow">개인정보 처리방침</span><span class="lv">' + ICON.right + '</span></a>' +
      li('myopen', 'myabout', 'info', 'gray', '앱 정보', S.update ? '새 버전' : core.VERSION, '', !!S.update) + '</div>';
    return h;
  }

  // ---------- 하위 화면 ----------
  function goalPage() {
    const P = S.prof;
    let h = ui.pageHead('목표와 부위') + '<div class="card">';
    h += '<div class="field" style="margin-top:0"><span>목표 부위</span><div class="chipset">' + PARTS6.map((p) => '<button class="opt' + (P.parts.includes(p) ? ' on' : '') + '" data-act="mypart" data-v="' + p + '">' + p + '</button>').join('') + '</div></div>';
    h += '<div class="field"><span>부위마다 주 목표 세트</span>' + seg('sets', [[6, '초보 6'], [10, '보통 10'], [14, '상급 14']]) + '</div>';
    h += '<div class="field" style="margin-bottom:0"><span>주 목표 운동 일수</span>' + seg('days', [[2, '2일'], [3, '3일'], [4, '4일'], [5, '5일']]) + '</div></div>';
    h += '<div class="list"><button class="li" data-act="myopen" data-v="volgoal"><span class="grow">부위별 목표 볼륨<span class="sub">무게와 횟수를 곱한 kg 목표예요</span></span><span class="lv">' + ICON.right + '</span></button></div>';
    h += '<p class="xs muted pnote">리포트 점수의 목표예요. 부위 볼륨 60점을 목표 부위에 똑같이 나눠요. 주간 계획에서 「내 기록으로 다시 짜기」를 누르면 이 목표로 요일 계획을 새로 짜요.</p>';
    return '<div class="panel">' + h + '</div>';
  }
  // 부상 모드: 부위와 기간. 그 기간에는 주간 점수 목표에서 그 부위를 뺀다
  function injuryPage() {
    const today = core.todayKST(), D = S.injDraft || (S.injDraft = { part: '하체', weeks: 4 });
    const list = (S.injuries || []).map((x, i) => ({ ...x, i })).filter((x) => !x.to || x.to >= core.addDays(today, -28));
    let h = ui.pageHead('부상 모드');
    if (list.length) h += '<div class="card">' + list.map((x) => {
      const on = (!x.from || x.from <= today) && (!x.to || x.to >= today);
      return '<div class="li"><div class="grow"><b>' + esc(x.part) + '</b> <span class="xs ' + (on ? 'warn' : 'muted') + '">' + (on ? '쉬는 중' : x.to < today ? '끝남' : '예정') + '</span><div class="xs muted">' + esc(ui.mdLabel(x.from)) + ' ~ ' + esc(x.to ? ui.mdLabel(x.to) : '끝날 때까지') + (x.memo ? ', ' + esc(x.memo) : '') + '</div></div>' +
        (on ? '<button class="link" data-act="myinjend" data-i="' + x.i + '">끝내기</button>' : '') + '<button class="link" data-act="myinjdel" data-i="' + x.i + '">빼기</button></div>';
    }).join('') + '</div>';
    h += '<div class="card"><h2>부상 등록</h2>';
    h += '<div class="field" style="margin-top:0"><span>다친 부위</span><div class="chipset">' + [...PARTS6, '발'].map((p) => '<button class="opt' + (D.part === p ? ' on' : '') + '" data-act="myinjpart" data-v="' + p + '">' + p + '</button>').join('') + '</div></div>';
    h += '<div class="field"><span>쉬는 기간 (오늘부터)</span><div class="seg2">' + INJ_WEEKS.map(([v, l]) => '<button class="' + (D.weeks === v ? 'on' : '') + '" data-act="myinjwk" data-v="' + v + '">' + l + '</button>').join('') + '</div></div>';
    h += '<button class="btn sub sm" data-act="myinjadd">부상 등록</button></div>';
    h += '<p class="xs muted pnote">쉬는 부위는 주간 점수 목표에서 빠지고, 부위 볼륨 60점을 남은 목표 부위로 나눠요. 기록 화면에서 그 부위 종목에 표시가 떠요. 발은 점수를 바꾸지 않고, 유산소 화면에서 쉴 운동을 알려 줘요.</p>';
    return '<div class="panel">' + h + '</div>';
  }
  function routinePage() {
    let h = ui.pageHead('루틴과 내 종목') + '<div class="card"><h2>루틴</h2>';
    h += S.routines.length ? S.routines.map((r) => '<div class="li"><div class="grow"><b>' + esc(r.name) + '</b><div class="xs muted">' + esc(r.exs.map((e) => e.name + ' ' + e.n + '세트').join(', ')) + '</div></div><button class="link" data-act="myrtdel" data-id="' + esc(r.id) + '">빼기</button></div>').join('') : '<p class="small muted" style="margin:0">기록 화면에서 「루틴으로 저장」을 누르면 여기에 생겨요.</p>';
    h += '</div><div class="card"><h2>내 종목</h2>';
    h += S.myEx.length ? S.myEx.map((e, i) => '<div class="li"><div class="grow"><b>' + esc(e.n) + '</b><div class="xs muted">' + esc(e.p) + '</div></div><button class="link" data-act="myexdel" data-i="' + i + '">빼기</button></div>').join('') : '<p class="small muted" style="margin:0">기록 화면 종목 찾기에서 사전에 없는 이름을 만들면 여기에 생겨요.</p>';
    return '<div class="panel">' + h + '</div></div>';
  }
  function dataPage() {
    let h = ui.pageHead('백업과 내보내기');
    h += '<div class="card"><b>기록은 이 폰에만 있어요</b><div class="small muted" style="margin-top:6px">폰을 바꾸거나 앱을 지우기 전에 백업 파일을 내보내 두세요.<br>마지막 백업: ' + (S.lastBackup ? esc(ui.mdLabel(S.lastBackup)) : '아직 없음') + '</div></div>';
    h += '<div class="list">' + li('mybackup', '', 'download', 'blue', '백업 파일 내보내기', '', '운동 ' + S.workouts.length + '일, 루틴, 목표 설정') +
      '<label class="li" role="button">' + lic('upload', 'gray') + '<span class="grow">백업 파일 불러오기<span class="sub">운동멱살 백업 파일(.json)</span></span><span class="lv">' + ICON.right + '</span><input type="file" accept="application/json,.json" data-my="file" hidden></label></div>';
    h += '<div class="list">' + li('mynotioncsv', '', 'notion', 'ink', '노션용 CSV 내보내기', '', S.notionCsvSince ? esc(ui.mdLabel(S.notionCsvSince)) + '까지 내보냈어요. 이번에는 그 뒤 기록만 나가요' : '노션 템플릿 「운동 기록」 표에 「CSV 병합」으로 넣어요') +
      '<a class="li" href="' + NOTION_TPL_URL + '" target="_blank" rel="noopener" data-act="mynotiontpl">' + lic('notion', 'ink') + '<span class="grow">노션 템플릿 받기<span class="sub">복제해서 내 노션에 두기</span></span><span class="lv">' + ICON.right + '</span></a></div>';
    if (S.notionCsvSince) h += '<div class="pnote"><button class="link" style="padding:0" data-act="mynotioncsvall">노션용 CSV 전체 다시 내보내기</button></div>';
    h += '<div class="pnote" style="text-align:center"><button class="link" data-act="mywipe">모든 기록 지우기</button></div>';
    return '<div class="panel">' + h + '</div>';
  }
  function importPage() {
    let h = ui.pageHead('다른 앱 기록 가져오기');
    h += '<div class="list"><label class="li" role="button">' + lic('upload', 'green') + '<span class="grow">기록 파일(CSV) 고르기<span class="sub">Hevy, Strong, FitNotes, 노션 템플릿</span></span><span class="lv">' + ICON.right + '</span>' + CSV_INPUT + '</label>' +
      li('mypaste', '', 'pen', 'purple', '기록 글 붙여넣기', '', '운동 앱에서 복사한 글을 붙여 넣어요') + '</div>';
    h += '<p class="xs muted pnote">CSV 파일을 고르면 지난 기록이 한 번에 들어와요. 날짜, 종목, 무게, 횟수 머리글이 있는 표도 읽어요. 폰에 이미 있는 날은 건너뛰어요.</p>';
    return '<div class="panel">' + h + '</div>';
  }
  // 노션 연결(0.8.0): 「노션으로 연결」을 누르면 노션 허용 화면이 뜨고, 허용하면 표를 찾거나 만들어 바로 이어진다.
  // 연결 키 입력은 운영자 확인용이라 앱 정보에서 버전을 5번 눌렀을 때만 보인다
  const LINK_OPEN = '2026-12-29'; // 서버 OPEN_AT 과 같은 날
  const btnIc = (act, v, label, cls) => '<button class="btn' + (cls || '') + '" data-act="' + act + '"' + (v ? ' data-v="' + v + '"' : '') + '>' + label + '</button>';
  function keyForm() {
    if (!S.devOpen) return '';
    return '<details class="card gd"><summary>' + lic('notion', 'gray') + '<b class="grow">연결 키 직접 넣기</b>' + ICON.down + '</summary><div style="margin-top:16px">' +
      '<form id="cfgForm" autocomplete="on"><input type="text" name="username" autocomplete="username" value="workout-mugsal" hidden readonly>' +
      '<label class="field" style="margin-top:0"><span>연결 키' + (S.linkMode === 'key' ? ' (저장돼 있어요. 바꿀 때만 넣어요)' : '') + '</span><input class="inp" type="password" name="password" id="cfgKey" autocomplete="current-password" value=""></label>' +
      '<label class="field"><span>서버 주소 (보통 비워 둬요)</span><input class="inp" type="url" id="cfgBase" autocomplete="off" placeholder="https://..." value="' + esc(S.apiBase) + '"></label>' +
      '<button class="btn sub" type="submit">저장하고 맞추기</button></form><div style="text-align:center"><button class="link" data-act="nlink" data-v="user">일반 사용자처럼 연결해 보기</button></div></div></details>';
  }
  const waitCard = (title, sub, btns) => '<div class="card nl"><div class="nl-h"><span class="spin">' + ICON.refresh + '</span><b>' + title + '</b></div><p class="small muted">' + sub + '</p>' + (btns ? '<div class="stack">' + btns + '</div>' : '') + '</div>';
  function notionPage() {
    let h = ui.pageHead('노션 연결');
    const U = S.linkUi;
    if (U === 'wait') h += waitCard('노션에서 허용해 주세요', '열린 노션 화면에서 페이지를 하나 고르고 「액세스 허용」을 눌러요. 끝나면 이 화면이 저절로 바뀌어요.', btnIc('nlink', '', '노션 다시 열기', ' sub') + btnIc('nlinkstop', '', '그만두기', ' gray'));
    else if (U === 'setup') h += waitCard('운동 기록 표를 준비하고 있어요', '잠시만 기다려 주세요.');
    else if (U === 'err') h += '<div class="card nl"><div class="nl-h"><b>표를 준비하지 못했어요</b></div><p class="small c-bad">' + esc(S.linkErr || '') + '</p><div class="stack">' + btnIc('nlinkretry', '', '다시 하기') + btnIc('nlink', '', '노션 다시 열기', ' sub') + btnIc('nlinkstop', '', '그만두기', ' gray') + '</div></div>';
    else if (U === 'pick') {
      h += '<div class="card nl"><div class="nl-h"><b>어느 표에 쌓을까요?</b></div><p class="small muted" style="margin-bottom:0">내 노션에서 운동 기록 표를 찾았어요.</p></div><div class="list">' +
        S.linkDbs.map((d, i) => li('nlinkdb', String(i), 'notion', 'ink', esc(d.name))).join('') + li('nlinkdb', 'new', 'plus', 'pri', '새 표 만들기') + '</div>';
    } else if (S.configured) h += linkedHtml();
    else {
      h += '<div class="card nl"><div class="nl-h">' + lic('notion', 'ink') + '<b>내 노션에 운동 기록 쌓기</b></div>' +
        '<ol class="nl-s"><li>아래 버튼을 누르면 노션이 열려요</li><li>페이지를 하나 고르고 「액세스 허용」을 눌러요</li><li>운동 기록 표는 앱이 만들어요</li></ol>' + btnIc('nlink', '', ICON.notion + '노션으로 연결') +
        (core.todayKST() < LINK_OPEN ? '<p class="xs muted" style="margin:12px 0 0">12월 29일부터 누구나 쓸 수 있어요. 그 전에는 운영자 계정만 연결돼요.</p>' : '') +
        '<p class="xs muted" style="margin:12px 0 0">연결하면 저장한 운동이 내 노션으로 가고, 노션에 적은 운동도 앱에 들어와요. 연결 정보는 이 폰에만 저장해요. <a href="' + PRIVACY_URL + '" target="_blank" rel="noopener" data-act="myprivacy">개인정보 처리방침</a></p></div>';
      h += '<div class="sec-title"><span>연결하지 않고 옮기기</span></div><div class="list"><a class="li" href="' + NOTION_TPL_URL + '" target="_blank" rel="noopener" data-act="mynotiontpl">' + lic('notion', 'gray') + '<span class="grow">노션 템플릿 받기<span class="sub">복제해서 내 노션에 두기</span></span><span class="lv">' + ICON.right + '</span></a>' +
        li('mynotioncsv', '', 'download', 'blue', '노션용 CSV 내보내기', '', '템플릿 「운동 기록」 표에 「CSV 병합」으로 넣어요') +
        li('myopen', 'myimport', 'upload', 'green', '노션 기록 가져오기', '', '노션 표를 CSV 로 내보낸 파일을 읽어요') + '</div>' + keyForm();
    }
    return '<div class="panel">' + h + '</div>';
  }
  function linkedHtml() {
    const when = S.lastSync ? new Date(S.lastSync) : null, p2 = (n) => String(n).padStart(2, '0'), L = S.link, own = S.linkMode === 'token';
    let h = '<div class="card nl"><div class="nl-h">' + lic('check', 'green') + '<b>노션과 연결돼 있어요</b></div><p class="small muted"' + (S.syncErr || (own && S.phoneOnly) ? '' : ' style="margin-bottom:0"') + '>' +
      (own ? (L.ws ? esc(L.ws) + ', ' : '') + '「' + esc(L.dbName) + '」 표에 쌓여요. ' : '저장하면 노션 운동기록 표에도 쌓여요. ') + '노션에 적은 기록은 앱을 열 때와 홈의 노션 버튼을 누를 때 들어와요.</p>' +
      (S.syncErr ? '<p class="small c-bad">지난번에 못 했어요: ' + esc(S.syncErr) + '</p>' + btnIc('nlink', '', '노션 다시 연결', ' sub') : '');
    if (own && S.phoneOnly && !S.syncErr) h += btnIc('nsendphone', '', '폰 기록 ' + S.phoneOnly + '일 노션으로 보내기');
    h += '</div><div class="list">' + li('nsync', '', 'refresh', 'blue', S.syncing ? '맞추는 중' : '지금 맞추기', when ? (when.getMonth() + 1) + '월 ' + when.getDate() + '일 ' + p2(when.getHours()) + ':' + p2(when.getMinutes()) : '', '<span id="importOut">' + esc(S.importMsg) + '</span>') +
      (!own && S.phoneOnly ? li('nsendphone', '', 'upload', 'purple', '노션에 없는 폰 기록 보내기', S.phoneOnly + '일', '노션에 이미 있는 날은 덮지 않고 물어봐요') : '') +
      (own && /^https:/.test(L.dbUrl) ? '<a class="li" href="' + esc(L.dbUrl) + '" target="_blank" rel="noopener" data-act="nopen">' + lic('notion', 'ink') + '<span class="grow">노션에서 표 열기</span><span class="lv">' + ICON.right + '</span></a>' : '') +
      (own ? li('nlinkdbs', '', 'list', 'purple', '다른 표 고르기') : '') +
      li('health', '', 'check', 'green', '연결 확인', '', '<span id="healthOut">' + esc(S.healthMsg) + '</span>') +
      li('nlinkoff', '', 'close', 'gray', '연결 끊기', '', '폰과 노션에 있는 기록은 그대로 남아요') + '</div>';
    if (S.outbox.length) h += '<p class="xs muted pnote">못 보낸 기록 ' + S.outbox.length + '건</p>';
    return h + keyForm();
  }

  // ---------- 노션으로 연결 흐름 ----------
  let tok = null; // 표를 고르기 전까지만 들고 있는 연결 정보
  const showLink = (u) => { S.linkUi = u; if (S.sheet === 'mynotion') ui.renderSheet(); else if (u) ui.openSheet('mynotion'); };
  async function startLink(asUser) {
    try { await WM.link.start({ asUser }); showLink('wait'); }
    catch (e) { showLink(''); ui.toast('노션을 열지 못했어요: ' + e.message, 4800); }
  }
  const WHY = { cancel: '연결을 취소했어요', wait: '노션으로 연결은 12월 29일에 열려요', fail: '연결하지 못했어요. 다시 눌러 주세요' };
  async function linkBack(d) {
    const p = await WM.link.take(d);
    if (!p) return;
    if (p.kind === 'none') { showLink(''); ui.toast(WHY[p.why] || WHY.fail, 4800); return; }
    if (p.kind === 'key') {
      const before = await ui.linkId();
      await store.setSetting('appKey', p.key); await store.del('settings', 'notionLink');
      showLink('setup'); S.linkUi = ''; await ui.linked(before, '노션과 연결했어요'); return;
    }
    tok = { token: p.token, refresh: p.refresh, exp: p.exp, ws: p.ws };
    await findTable();
  }
  // 운동 기록 표를 찾는다: 하나면 그 표, 여럿이면 고르게, 없으면 새로 만든다. ask 면 하나라도 고르게 한다
  async function findTable(ask) {
    if (!tok) { showLink(''); return; }
    showLink('setup');
    try {
      const dbs = await WM.link.findDbs(tok), last = await store.getSetting('linkLast', '');
      let same = dbs.find((d) => d.id === last);
      if (!same) { same = await WM.link.getDb(tok, last); if (same) dbs.unshift(same); } // 끊었다 바로 다시 연결해도 표를 또 만들지 않는다
      if (ask || (dbs.length > 1 && !same)) { S.linkDbs = dbs; showLink('pick'); return; }
      await useTable(same || dbs[0] || null);
    } catch (e) { S.linkErr = e.message; showLink('err'); }
  }
  async function useTable(d) {
    showLink('setup');
    try {
      const before = await ui.linkId();
      if (!d) d = await WM.link.makeDb(tok);
      await WM.link.useDb(tok, d); await store.del('settings', 'appKey');
      tok = null; S.linkDbs = null; S.linkUi = '';
      await ui.linked(before, '노션과 연결했어요');
      if (S.sheet !== 'mynotion') ui.openSheet('mynotion');
    } catch (e) { S.linkErr = e.message; showLink('err'); }
  }
  async function linkAct(a, ds) {
    if (a === 'nlinkstop') { tok = null; await WM.link.cancel(); showLink(''); return true; }
    if (a === 'nlinkretry') { await findTable(); return true; }
    if (a === 'nlinkdb') { await useTable(ds.v === 'new' ? null : S.linkDbs[+ds.v]); return true; }
    if (a === 'nlinkdbs') { const l = await WM.link.get(); tok = { token: l.token, refresh: l.refresh, exp: l.exp, ws: l.ws }; await findTable(true); return true; }
    if (a === 'nlinkoff') { ui.openSheet('nlinkoff'); return true; }
    if (a === 'nlinkoffgo') {
      if (S.linkMode === 'token') await WM.link.off(); else await store.del('settings', 'appKey');
      ui.closeSheet(); await ui.linked('', '노션 연결을 끊었어요'); return true;
    }
    if (a === 'nlinkpv') { if (WM.native) WM.native.openUrl(PRIVACY_URL); return true; }
    if (a === 'nopen') { if (WM.native && WM.native.isNative()) { WM.native.openUrl(S.link.dbUrl); return true; } return false; }
    return false;
  }
  function linkOffSheet() {
    return '<div class="panel">' + sheetTop('노션 연결 끊기') + '<div class="card"><p class="small" style="margin-top:0">폰에 있는 기록과 노션에 쌓인 기록은 모두 그대로 남아요. 앞으로 저장하는 운동만 노션으로 가지 않아요.</p>' +
      '<div class="stack"><button class="btn danger" data-act="nlinkoffgo">연결 끊기</button><button class="btn gray" data-act="close">돌아가기</button></div></div></div>';
  }
  function aboutPage() {
    const H = ui.history(), lv = H[H.length - 1].level, A = S.about || {};
    const build = (doc.querySelector('meta[name=app-build]') || {}).content || '';
    let upd;
    if (!A.native) upd = '<div class="xs muted">웹판은 새 버전이 나오면 저절로 바뀌어요</div>';
    else if (A.channel === 'play') upd = '<div class="xs muted">업데이트는 Play 스토어에서 자동으로 받아요</div><button class="link" data-act="myplay">Play 스토어에서 열기</button>';
    else if (A.checking) upd = '<div class="xs muted">새 버전 확인 중</div>';
    else if (S.update) upd = '<button class="btn sm" data-act="update">' + ICON.download + ' 새 버전 ' + esc(S.update.versionName) + ' 받기</button>' + (S.update.notes ? '<div class="xs muted" style="margin-top:8px">' + esc(S.update.notes) + '</div>' : '') + '<div class="xs muted" style="margin-top:8px">받아서 설치해도 기록은 그대로 남아요</div>';
    else upd = '<div class="xs muted">최신 버전이에요</div><button class="link" data-act="myupdcheck">다시 확인</button>';
    let h = ui.pageHead('앱 정보');
    h += '<div class="card about"><img src="' + ui.charSrc(lv) + '" alt="" width="72" height="104"><b class="about-n">운동멱살</b>';
    h += '<div class="small muted" data-act="myver">' + (A.native ? '버전 ' + esc(A.version || '확인 중') : '웹판 ' + esc(core.VERSION)) + '</div><div class="about-upd">' + upd + '</div></div>';
    h += '<div class="card small"><div class="between"><span class="muted">폰에 저장된 운동</span><b class="num">' + S.workouts.length + '일</b></div>' + (S.configured ? '<div class="between" style="margin-top:8px"><span class="muted">노션으로 못 보낸 기록</span><b class="num">' + S.outbox.length + '건</b></div>' : '') + '<div class="between" style="margin-top:8px"><span class="muted">화면 판</span><span class="num" data-act="myver">' + esc(core.VERSION) + ' (' + esc(build) + ')</span></div></div>';
    return '<div class="panel">' + h + '</div>';
  }

  // ---------- 시트 ----------
  function charSheet() {
    const H = ui.history(), lv = H[H.length - 1].level;
    let h = '<div class="panel">' + sheetTop('캐릭터') + '<div class="card"><div class="my-char"><img src="' + ui.charSrc(lv) + '" alt="" width="88" height="128"><div class="grow">';
    h += '<div class="field" style="margin-top:0"><span>성별</span>' + seg('sex', [['m', '남자'], ['f', '여자']]) + '</div>';
    h += '<div class="field" style="margin-bottom:0"><span>옷</span>' + seg('costume', [['t', '기본 티'], ['w', '트레이닝복']]) + '</div></div></div>';
    h += '<p class="xs muted" style="margin:12px 0 0">캐릭터 몸은 지난 두 주 평균 점수로 자라요.</p></div></div>';
    return h;
  }
  function restSheet() {
    return '<div class="panel">' + sheetTop('휴식 타이머') + '<div class="card">' + seg('rest', [[60, '60초'], [90, '90초'], [120, '2분'], [180, '3분']]) +
      '<p class="xs muted" style="margin:12px 0 0">세트를 체크하면 타이머가 돌아요. 앱에서는 화면이 꺼져 있어도 알림으로 알려 줘요.</p></div></div>';
  }
  function unitSheet() {
    return '<div class="panel">' + sheetTop('무게 단위') + '<div class="card">' + seg('lb', [['auto', '자동'], ['kg', '항상 kg']]) +
      '<p class="xs muted" style="margin:12px 0 0">자동이면 기록이 대부분 파운드 핀(80lb 등)인 머신은 lb 로 보이고, 저장은 kg 로 해요. 기록 화면 종목 카드에서 종목마다 바꿀 수도 있어요.</p></div></div>';
  }
  // 화면 색(식단멱살 테마와 같은 방식). 나의 몸 카드, 버튼, 차트가 같이 바뀐다
  function themeSheet() {
    const cur = S.theme in ui.THEMES ? S.theme : 'blue';
    let h = '<div class="panel">' + sheetTop('화면 색') + '<div class="card"><div class="themes">';
    h += Object.entries(ui.THEMES).map(([k, t]) => '<button class="th' + (k === cur ? ' on' : '') + '" data-act="mytheme" data-v="' + k + '" aria-pressed="' + (k === cur ? 'true' : 'false') + '"><i style="background:linear-gradient(135deg,' + t.h[1] + ',' + t.pri + ')">' + (k === cur ? ICON.check : '') + '</i><span>' + esc(t.n) + '</span></button>').join('');
    h += '</div><p class="xs muted" style="margin:12px 0 0">버튼, 이번 주 계획 카드, 차트 색이 같이 바뀌어요. 점수 색(빨강, 노랑, 초록)은 그대로예요.</p></div></div>';
    return h;
  }
  // 사용 가이드(식단멱살 사용 가이드와 같은 자리). 처음 쓰는 사람이 5분 안에 알 것만
  const GUIDE = [
    ['dumbbell', 'pri', '기록하기', ['아래 가운데 + 를 눌러 종목을 고르고, 세트마다 무게와 횟수를 넣고 체크해요.', '체크하면 휴식 타이머가 돌아요. 다 하면 「끝내고 저장」을 눌러요.', '홈 부위 타일이나 자주 하는 종목을 누르면 바로 기록 화면으로 가요.']],
    ['cal', 'green', '요일 계획과 실적', ['지난 8주 기록으로 월요일부터 일요일까지 계획을 짜 둬요. 기록이 없으면 기본 계획으로 시작해요.', '운동을 저장하면 요일이 달라도 같은 종목, 같은 부위 계획에 맞춰 채워요.', '「운동한 날」은 한 세트만 해도 세고, 「계획한 운동」은 그날 계획 세트의 절반부터 1번으로 세요.', '못 한 날은 홈에서 옮길 날을 골라 줘요. 한 번 누르면 옮겨지고, 건너뛰어도 돼요.', '모든 세트에서 횟수를 다 채우면 다음 계획 무게가 올라가요.', '한 달 동안 계획을 잘 지키면 홈에서 다음 단계를 제안해요. 누르기 전에는 바뀌지 않고, 바꾼 뒤에도 되돌릴 수 있어요.', '계획 고치기에서 매주 계획과 이번 주만의 계획을 따로 바꿔요.']],
    ['target', 'orange', '리포트 점수 100점', ['부위 볼륨 60점: 목표 부위 세트를 채운 만큼이에요.', '꾸준함 20점: 운동한 날 수예요. 한 세트만 했거나 유산소, 풋살만 한 날도 세요.', '성장 10점: 자주 하는 종목이 지난 4주 최고를 넘으면 받아요.', '균형 10점: 목표 밖 부위도 3세트씩 했는지 봐요.']],
    ['dumbbell', 'blue', '총볼륨과 목표', ['총볼륨은 무게와 횟수를 곱해 모두 더한 값이에요. 워밍업 세트는 빼요.', '부위마다 목표 볼륨이 있어요. 처음에는 내 기록으로 추천하고, 홈의 「목표 바꾸기」에서 직접 정할 수 있어요.', '체중을 기록하면 풀 업과 딥스도 몸무게만큼 들어가요.', '볼륨이 늘어도 세트가 모자라면 알려 줘요. 근육을 키우는 양은 세트가 더 잘 나타내요.']],
    ['flame', 'orange', '유산소', ['한 주 목표는 150분이에요. 숨찬 운동 1분은 2분으로 세요.', '리포트의 유산소에서 숨찬 정도와 빠진 시간을 고칠 수 있어요.']],
    ['target', 'green', '복근 로드맵', ['체지방률을 넣으면 단계마다 줄일 무게와 기간, 이번 주 복근 운동을 보여 줘요.', '단계는 흔히 쓰는 기준이라 사람마다 달라요. 근거와 출처에서 논문을 볼 수 있어요.']],
    ['my', 'purple', '캐릭터', ['몸은 지난 두 주 평균 점수로 자라요.', '운동한 날은 캐릭터가 펌핑되고, 4일 넘게 쉬면 흐물해져요.', '바쁜 주는 「이번 주 쉼」을 누르면 계획과 평균에서 빠져요(4주에 1번).']],
    ['report', 'blue', '리포트', ['월요일마다 지난주 성적표가 나와요. 점수, 운동한 날, 가장 센 날, 이번 주 한 가지를 알려 줘요.', '나머지 차트는 접혀 있어요. 제목을 누르면 열려요.']],
    ['bell', 'orange', '알림', ['마이 > 알림에서 켜면 계획한 날에 그날 할 운동을 알려 줘요. 요일을 직접 골라도 돼요.', '그날 이미 운동했으면 울리지 않아요. 월요일 아침에는 성적표를 알려 줘요.']],
    ['share', 'pink', '공유', ['홈 이번 주 계획 카드 오른쪽 위, 리포트 성적표의 공유 버튼으로 그림을 만들어요.', '숫자 숨기기를 켜면 캐릭터만 보여요.']],
    ['notion', 'ink', '노션과 맞추기', ['홈 위 노션 버튼을 누르고 「노션으로 연결」을 눌러요. 노션에서 허용만 하면 운동 기록 표가 만들어져요.', '연결하면 저장한 운동이 노션에 쌓이고, 노션에 적은 운동도 앱에 들어와요. 버튼에 마지막으로 맞춘 시각이 보여요.', '연결하지 않아도 노션 템플릿과 CSV 파일로 옮길 수 있어요.']],
    ['download', 'gray', '기록 지키기', ['기록은 이 폰에만 있어요. 폰을 바꾸기 전에 마이 > 백업과 내보내기에서 백업 파일을 만들어 두세요.']],
  ];
  const GUIDE_AI = ['spark', 'purple', '글이나 사진으로 적기', ['자전거나 러닝머신 계기판, 워치나 운동 앱 화면, 운동 노트를 찍어 올리면 AI가 읽어 채워요.', '기록 화면 입력란에 헤비에서 복사한 글을 붙여넣으면 AI가 바로 읽어 종목과 세트를 채워요.', '말하듯 적고 「AI로 채우기」를 눌러도 돼요. 키보드의 음성 입력도 쓸 수 있어요.', '글에 없는 숫자는 체크를 꺼 두고 알려 드려요. 보고 고친 뒤 저장해요.']];
  function guidePage() {
    let h = ui.pageHead('사용 가이드');
    const list = S.ai ? [GUIDE[0], GUIDE_AI].concat(GUIDE.slice(1)) : GUIDE;
    h += list.map(([ic, t, title, lines], i) => '<details class="card gd"' + (i === 0 ? ' open' : '') + '><summary>' + lic(ic, t) + '<b class="grow">' + esc(title) + '</b>' + ICON.down + '</summary><ul>' + lines.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></details>').join('');
    h += '<div class="list"><a class="li" href="' + feedbackUrl() + '" data-act="myfeedback">' + lic('mail', 'green') + '<span class="grow">더 궁금한 게 있어요<span class="sub">의견 보내기로 물어보세요</span></span><span class="lv">' + ICON.right + '</span></a></div>';
    return '<div class="panel">' + h + '</div>';
  }
  const SHEET_HTML = { mychar: charSheet, myrest: restSheet, myunit: unitSheet, mygoal: goalPage, myinj: injuryPage, myrt: routinePage, mydata: dataPage, myimport: importPage, mynotion: notionPage, myabout: aboutPage, mytheme: themeSheet, myguide: guidePage };

  // ---------- 저장과 파일 ----------
  async function saveInjuries() { await store.setSetting('injuries', S.injuries); ui.touch(); ui.render(); }
  async function saveProf() { await store.setSetting('profile', S.prof); ui.touch(); }
  async function exportBackup() {
    const data = { app: 'workout-mugsal', ver: 1, at: new Date().toISOString(), workouts: await store.all('workouts'), settings: {}, parts: await store.dict('parts'), aliases: await store.dict('aliases') };
    for (const k of BACKUP_KEYS) data.settings[k] = await store.getSetting(k, null);
    const fname = '운동멱살_백업_' + core.todayKST() + '.json';
    if (WM.native && WM.native.isNative()) {
      try { await WM.native.saveText(fname, JSON.stringify(data)); } catch (e) { ui.toast('백업 파일을 만들지 못했어요: ' + e.message); return; }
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
    ui.toast('백업 파일을 내보냈어요 (운동 ' + data.workouts.length + '일)');
    ui.render();
  }
  async function importBackup(file) {
    const text = await file.text();
    let d;
    try { d = JSON.parse(text); } catch (e) { ui.toast('백업 파일이 아니에요'); return; }
    if (!d || d.app !== 'workout-mugsal' || !Array.isArray(d.workouts)) { ui.toast('운동멱살 백업 파일이 아니에요'); return; }
    let n = 0;
    for (const w of d.workouts) if (w && /^\d{4}-\d{2}-\d{2}$/.test(w.date) && Array.isArray(w.exercises)) { await store.put('workouts', w); n++; }
    for (const k of BACKUP_KEYS) if (d.settings && d.settings[k] !== null && d.settings[k] !== undefined) await store.setSetting(k, d.settings[k]);
    if (S.bodyLink && d.settings && Array.isArray(d.settings.weights)) await WM.bodylink.markAll(d.settings.weights);
    for (const [k, v] of Object.entries(d.parts || {})) await store.setDict('parts', k, v);
    for (const [k, v] of Object.entries(d.aliases || {})) await store.setDict('aliases', k, v);
    await ui.loadAll();
    ui.render();
    ui.notifyLater();
    ui.toast('백업에서 운동 ' + n + '일을 불러왔어요');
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
    try { text = await file.text(); } catch (e) { ui.toast('파일을 읽지 못했어요'); return; }
    const r = csvRead(text, 'kg');
    if (r.error) { ui.toast('기록 파일로 읽지 못했어요: ' + r.error); return; }
    if (!r.workouts.length) { ui.toast('파일에 세트가 없어요'); return; }
    S.csvText = text;
    ui.openSheet('mycsv', r);
  }
  function csvSheetHtml() {
    const r = S.sheetData || {};
    const dot = (d) => String(d || '').replace(/-/g, '.');
    let h = '<div class="panel">' + sheetTop('다른 앱 기록 가져오기') + '<div class="card">';
    h += '<div class="small muted">' + esc(r.app === '표' ? '표 파일' : r.app + ' 파일') + '로 읽었어요</div>';
    h += '<div class="big num" style="margin-top:4px">' + (r.fresh || []).length + '일</div>';
    h += '<p class="small" style="margin:8px 0 0">파일: 운동 ' + (r.workouts || []).length + '일, 세트 ' + core.fmtInt(r.sets || 0) + '개 (' + esc(dot(r.first) + ' ~ ' + dot(r.last)) + ')</p>';
    h += '<p class="small" style="margin:4px 0 0">' + (r.skip ? '폰에 기록이 있는 ' + r.skip + '일은 건너뛰고 ' : '') + '새로 ' + (r.fresh || []).length + '일을 더해요' + (r.bad ? '. 날짜나 종목이 없는 ' + r.bad + '줄은 뺐어요' : '') + '</p>';
    if (r.renamed || (r.kept || []).length) h += '<p class="xs muted" style="margin:8px 0 0">' + (r.renamed ? '종목 이름 ' + r.renamed + '개를 한국어 이름으로 바꿨어요. ' : '') + ((r.kept || []).length ? '사전에 없는 ' + r.kept.length + '개는 그대로 둬요: ' + esc(r.kept.slice(0, 5).join(', ')) + (r.kept.length > 5 ? ' 외 ' + (r.kept.length - 5) : '') : '') + '</p>';
    if (!r.unitKnown) h += '<div class="field"><span>파일의 무게 단위</span><div class="seg2">' + [['kg', 'kg'], ['lb', '파운드 (lb)']].map(([v, l]) => '<button class="' + (r.unit === v ? 'on' : '') + '" data-act="mycsvunit" data-v="' + v + '">' + l + '</button>').join('') + '</div></div>';
    h += '<div class="stack" style="margin-top:16px">' + ((r.fresh || []).length ? '<button class="btn" data-act="mycsvgo">' + r.fresh.length + '일 가져오기</button>' : '<p class="small muted" style="margin:0;text-align:center">새로 들어올 날이 없어요</p>') + '<button class="btn gray" data-act="close">닫기</button></div></div></div>';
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
    ui.toast('다른 앱 기록 ' + n + '일을 가져왔어요');
  }
  // 노션 템플릿 「운동 기록」 표에 넣을 CSV (하루 한 줄)
  // 처음에는 전부, 그다음부터는 지난번에 내보낸 날 뒤의 새 기록만(노션 「CSV 병합」은 같은 날이 또 들어가면 줄이 겹친다)
  async function exportNotionCsv(all) {
    const since = all ? '' : S.notionCsvSince || '';
    const list = S.workouts.filter((w) => w.date > since);
    const text = core.notionCsv(list, ui.partDict ? ui.partDict() : null);
    const n = text.split('\n').length - 1;
    if (!n) { ui.toast(since ? ui.mdLabel(since) + ' 뒤로 새 기록이 없어요' : '내보낼 운동 기록이 없어요'); return; }
    const fname = '운동멱살_노션용_' + core.todayKST() + '.csv';
    if (WM.native && WM.native.isNative()) {
      try { await WM.native.saveText(fname, text, '노션용 CSV 저장'); } catch (e) { ui.toast('파일을 만들지 못했어요: ' + e.message); return; }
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
    ui.toast('노션용 CSV 를 만들었어요 (' + (since ? '새 기록 ' : '운동 ') + n + '일)');
    ui.render();
  }
  // 앱 정보: 버전과 새 버전 여부를 읽어 다시 그린다
  async function openAbout() {
    const native = !!(WM.native && WM.native.isNative());
    S.about = { native, checking: native };
    ui.openSheet('myabout');
    if (!native) return;
    const [info, channel] = await Promise.all([ui.appInfo(), ui.getChannel()]);
    S.about.version = info ? info.version + ' (' + info.build + ')' : '';
    S.about.channel = channel;
    if (S.sheet === 'myabout') ui.renderSheet();
    await ui.checkUpdate(true);
    S.about.checking = false;
    if (S.sheet === 'myabout') ui.renderSheet();
  }

  async function act(a, el, ds) {
    if (a === 'myopen') { if (ds.v === 'myabout') await openAbout(); else ui.openSheet(ds.v); return true; }
    if (a === 'myset') {
      const k = ds.k, v = ds.v;
      S.prof[k] = ['sets', 'days', 'rest'].includes(k) ? +v : v;
      // 항상 kg 를 고르면 종목마다 고른 단위도 지운다
      if (k === 'lb' && v === 'kg' && Object.keys(S.units || {}).length) { S.units = {}; await store.setSetting('units', {}); }
      await saveProf(); ui.render(); return true;
    }
    if (a === 'mypart') {
      const p = ds.v, P = S.prof;
      if (P.parts.includes(p)) { if (P.parts.length === 1) { ui.toast('목표 부위는 1개 이상 골라 주세요'); return true; } P.parts = P.parts.filter((x) => x !== p); }
      else P.parts = PARTS6.filter((x) => x === p || P.parts.includes(x));
      await saveProf(); ui.render(); return true;
    }
    if (a === 'myinjpart') { S.injDraft.part = ds.v; ui.renderSheet(); return true; }
    if (a === 'myinjwk') { S.injDraft.weeks = +ds.v; ui.renderSheet(); return true; }
    if (a === 'myinjadd') {
      const D = S.injDraft, from = core.todayKST();
      S.injuries = (S.injuries || []).concat([{ part: D.part, from, to: core.addDays(from, D.weeks * 7 - 1), memo: '' }]);
      await saveInjuries(); ui.toast(D.part + ' 부상 모드를 켰어요 (' + D.weeks + '주)'); return true;
    }
    if (a === 'myinjend') { const x = S.injuries[+ds.i]; if (x) { x.to = core.addDays(core.todayKST(), -1) < x.from ? x.from : core.addDays(core.todayKST(), -1); await saveInjuries(); ui.toast(x.part + ' 부상 모드를 끝냈어요'); } return true; }
    if (a === 'myinjdel') { S.injuries.splice(+ds.i, 1); await saveInjuries(); return true; }
    if (a === 'myrtdel') { S.routines = S.routines.filter((r) => r.id !== ds.id); await store.setSetting('routines', S.routines); ui.render(); return true; }
    if (a === 'myexdel') { S.myEx.splice(+ds.i, 1); await store.setSetting('myEx', S.myEx); ui.render(); return true; }
    if (a === 'mybackup') { await exportBackup(); return true; }
    if (a === 'mycsvunit') { const r = csvRead(S.csvText || '', ds.v); if (!r.error) ui.openSheet('mycsv', r); return true; }
    if (a === 'mycsvgo') { await csvImport(); return true; }
    if (a === 'mynotioncsv') { await exportNotionCsv(false); return true; }
    if (a === 'mynotioncsvall') { await exportNotionCsv(true); return true; }
    if (a === 'mytheme') { S.theme = ds.v in ui.THEMES ? ds.v : 'blue'; await store.setSetting('theme', S.theme); ui.applyTheme(); ui.renderSheet(); ui.render(); return true; }
    if (a === 'myfeedback') { el.setAttribute('href', feedbackUrl()); return false; }
    if (a === 'mypaste') { S.sheet = null; S.sheetBack = null; S.sheetData = null; S.mode = 'paste'; ui.goTab('rec'); return true; }
    if (a === 'mywipe') { ui.openSheet('mywipe'); return true; }
    if (a === 'mynotiontpl') { if (WM.native && WM.native.isNative()) { WM.native.openUrl(NOTION_TPL_URL); return true; } return false; }
    if (a === 'myprivacy') { if (WM.native && WM.native.isNative()) { WM.native.openUrl(PRIVACY_URL); return true; } return false; }
    if (a === 'myplay') { if (WM.native) WM.native.openUrl(ui.PLAY_PAGE); return true; }
    if (a === 'myupdcheck') { S.about = { ...(S.about || {}), checking: true }; ui.renderSheet(); await ui.checkUpdate(true); S.about.checking = false; ui.renderSheet(); if (!S.update) ui.toast('최신 버전이에요'); return true; }
    if (a.startsWith('nlink') || a === 'nopen') return linkAct(a, ds);
    if (a === 'mywipego') { await wipeAll(); return true; }
    if (a === 'myver') { S.verTap = (S.verTap || 0) + 1; if (S.verTap >= 5 && !S.devOpen) { S.devOpen = true; ui.render(); ui.toast('마이 > 노션 연결에 연결 키 입력란을 켰어요'); } return true; }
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
    if (S.linkMode === 'token') await WM.link.off(); // 모두 지울 때 노션 허용도 거둔다
    if (S.bodyLink) await WM.bodylink.off(); // 식단멱살 연결도 끊는다(식단멱살에 저장한 체중은 남는다)
    for (const s of STORES) await store.clear(s);
    try { for (const k of Object.keys(localStorage)) if (k.indexOf('wm_') === 0) localStorage.removeItem(k); } catch (e) { /* 없음 */ }
    S.sheetBack = null;
    ui.closeSheet();
    ui.toast('모든 기록을 지웠어요');
    setTimeout(() => location.reload(), 600);
  }
  function wipeSheetHtml() {
    let h = '<div class="panel">' + sheetTop('모든 기록 지우기') + '<div class="card">';
    h += '<p class="small" style="margin-top:0">이 폰에 저장된 운동 ' + S.workouts.length + '일, 루틴, 내 종목, 목표 설정을 모두 지워요. 되돌릴 수 없어요.</p>';
    h += '<p class="small muted">' + (S.lastBackup ? '마지막 백업 파일: ' + esc(ui.mdLabel(S.lastBackup)) + '. ' : '아직 백업 파일을 내보낸 적이 없어요. ') + '남겨 두려면 먼저 백업 파일을 내보내 주세요.' + (S.configured ? ' 노션으로 보낸 기록은 노션에 그대로 남아요.' : '') + (S.bodyLink ? ' 식단멱살과 같이 보던 체중은 식단멱살에 남아요.' : '') + '</p>';
    h += '<div class="stack"><button class="btn danger" data-act="mywipego">모두 지우기</button><button class="btn sub" data-act="mybackup">먼저 백업 파일 내보내기</button><button class="btn gray" data-act="close">돌아가기</button></div></div></div>';
    return h;
  }
  WM.mods.my = { html, act, change, init, startLink, linkBack, sheets: { nlinkoff: linkOffSheet, mywipe: wipeSheetHtml, mycsv: csvSheetHtml, ...SHEET_HTML }, CSV_INPUT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
