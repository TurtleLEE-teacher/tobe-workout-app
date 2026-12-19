# 운동멱살 (v2)

종목을 골라 세트를 체크하면 주간 100점 점수와 몸 등급(비실이에서 몸짱까지)이 바뀌는 운동 기록 앱이다. 웹판(Cloudflare Worker)과 안드로이드 앱(Capacitor, 패키지 `kr.turtlelee.tobeworkout`)이 같은 `www/` 를 쓴다.
다른 앱의 기록 글을 붙여 넣어 가져올 수도 있고, 개인 연결을 켜면 노션 운동기록 DB 에 지금과 같은 형식으로 저장한다.
정본 설계서: 노션 「[PRD] 운동 앱 (안드로이드) 설계서 v2.1」(8장 기술 설계, 12장 v2 공개 앱 설계).
배포와 실제 노션 쓰기는 이 저장소 밖에서 한다. 여기에는 코드와 시험만 있다.

## 폴더

| 길 | 하는 일 |
|---|---|
| `www/` | 화면. `index.html`, `css/app.css`, `js/core.js`(순수 함수, 점수), `js/exdb.js`(종목 사전 120개), `js/store.js`(IndexedDB), `js/api.js`, `js/app.js`(셸, 홈, 리포트, 점수 시트, 저장), `js/rec.js`(기록 화면, 휴식 타이머, 루틴), `js/cal.js`(캘린더), `js/my.js`(마이: 목록과 하위 화면, 백업, 앱 정보), `js/fresh.js`(웹판 새 배포 감지) |
| `www/img/char/` | 캐릭터. `{성별 m,f}{등급 1~6}{옷 t,w}.webp` |
| `server/worker.js` | Worker 원본(ES module). `/api/*`, 새 버전 확인 `/app/latest`, 설치 파일 `/app/apk`, 화면 파일 서빙 |
| `server/notion_map.example.json` | 노션 DB ID 와 속성 이름표의 모양(가짜 값) |
| `tools/build.js` | www 파일과 core.js 를 문자열로 넣은 `dist/worker.js` 를 만든다 |
| `www/privacy.html` | 개인정보 처리방침(`/privacy`). 계정 없음, 기록은 폰에만 |
| `tools/serve.js` | `dist/worker.js` 를 내 컴퓨터에서 띄운다(개발용). `--fake` 는 가짜 노션 |
| `tests/run.js` | 시험. `tests/fake_notion.js` 는 가짜 노션 |
| `docs/DESIGN.md` | 디자인 규칙(식단멱살에서 가져와 이름, 대표 색만 바꿈) |
| `www/js/native.js` | 안드로이드 앱에서만 쓰는 도우미(백업 파일 저장, 뒤로 가기, 바깥 주소 열기, 앱 버전, 다시 열림). 웹판에서는 아무것도 하지 않는다 |
| `capacitor.config.json`, `package.json` | 안드로이드 앱 설정과 플러그인(앱, 브라우저, 파일, 공유, 로컬 알림) |
| `tools/prep-app.js` | 앱 빌드 때 Pretendard 글꼴을 앱 안에 넣고 index.html 의 CDN 링크를 바꾼다(앱은 바깥 서버에 접속하지 않는다) |
| `tools/patch-android.js`, `tools/make-icons.js` | 권한(알림, 정확한 시각, 진동), 버전 번호, 아이콘(반반 얼굴), 알림 아이콘(흰 덤벨), 시작 화면 |
| `.github/workflows/android.yml` | GitHub Actions 로 AAB(Play 업로드용)와 APK(폰 확인용)를 만들어 릴리스 `app-latest` 에 올린다 |

## 0.4.0 (2026-12-19)

- 새 버전 안내(식단멱살과 같은 방식): APK 로 설치한 앱은 열 때와 다시 돌아올 때(6시간에 한 번) `/app/latest` 를 묻고, 릴리스 번호가 내 빌드보다 크면 홈 맨 위에 「새 버전 1.0.N이 나왔어요」 카드와 마이 > 앱 정보에 받기 버튼을 띄운다. 누르면 `/app/apk` 로 설치 파일을 받는다.
- Play 설치본은 묻지 않는다: Actions 가 APK 를 먼저 만들고, 그다음 `channel.json` 에 `{"channel":"play"}` 를 써서 AAB 를 만든다. Play 판은 Play 스토어가 업데이트를 맡는다(서명이 달라 APK 를 덮어 설치할 수 없다).
- 릴리스 본문 첫 줄은 마지막 커밋 첫 줄을 「새 소식: …」으로 쓴다. 앱 정보 화면에 그 줄이 보인다.
- 마이 화면을 식단멱살 마이 틀로: 캐릭터 카드, 주간 목표 카드, 아이콘 목록(지금 값 + 꺾쇠). 목표와 부위, 부상 모드, 루틴과 내 종목, 백업과 내보내기, 다른 앱 기록 가져오기, 노션 연결, 앱 정보는 왼쪽 위 뒤로 버튼이 있는 하위 화면이다. 캐릭터, 휴식 타이머, 무게 단위는 시트다.
- 화면 글을 식단멱살처럼 해요체로 바꿨다(시험이 다체 문장 끝을 막는다). 개인정보 처리방침은 식단멱살처럼 합니다체(v1.3).
- 웹판은 새로 배포되면 저절로 새로고침한다(`fresh.js`, 입력 중이면 아래 띠로 묻는다).

## 0.3.0 (2026-12-19)

- 종목 이름 하나로: 노션 AI 가 쓴 엉터리 이름(세트별, 세트1, 60kg)을 줄 맥락으로 다시 읽고(core.repairSets), 여러 표기(랫풀다운(케이블), Lat Pulldown)를 사전 이름 하나로 묶는다(exdb.canon). 화면과 점수만 바꾸고, 노션에는 원래 이름(src)이 간다.
- 파운드 머신: 기록이 대부분 파운드 핀(36.4kg = 80lb)인 종목은 lb 로 보이고 입력한다. 저장은 kg. 종목 카드에서 단위를 바꾸거나 마이에서 「항상 kg」.
- 오늘 목표: 지난 기록으로 다음 무게와 횟수를 추천하고 「채우기」로 남은 세트에 넣는다(core.nextTarget: 다 채우면 올리기, 아니면 1회 더, 3번 제자리면 10% 내리기).
- 부상 모드: 마이에서 부위와 기간을 넣으면 그 부위가 주간 점수 목표에서 빠지고 60점을 남은 부위로 나눈다. 기록 화면 그 부위 종목에 표시가 뜬다.

## 명령

```
node tests/run.js         # 시험. 바깥 패키지 없음
node tools/build.js       # dist/worker.js 만들기
node tools/serve.js --fake --port=8799    # 가짜 노션으로 화면 띄우기(앱 키 dev-key)
```

`tests/fixtures/private/` 가 있으면 실제 기록 81행으로 비공개 시험이 더 돈다(없으면 건너뜀으로 센다). 이 폴더는 git 에 올리지 않는다.
Aside 샌드박스처럼 `C:\` 를 읽지 못하는 곳에서는 node 에 `--preserve-symlinks --preserve-symlinks-main` 을 붙인다.

## 배포 (비서실장이 한다)

1. `node tools/build.js` 로 `dist/worker.js` 를 만든다.
2. Cloudflare Worker 에 비밀 3개를 넣는다: `APP_KEY`(앱 키), `NOTION_TOKEN`(노션 통합 토큰), `NOTION_MAP`(JSON 한 줄).
3. `NOTION_MAP` 은 `server/notion_map.example.json` 의 모양대로, 실제 DB ID 3개와 실제 속성 이름으로 채운다. `types` 에서 속성 종류(select, multi_select, rich_text, status)를 실제와 맞춘다. 기본값은 메인 운동 이름 select, 부위와 운동유형 multi_select, 상태 status 다.
4. `wrangler deploy dist/worker.js` 처럼 올린다. 앱 키는 폰 Bitwarden 에 넣고 설정 화면에서 자동 채움으로 넣는다.

코드와 공개 저장소에는 실제 DB ID, 실제 속성 이름, 토큰을 쓰지 않는다(시험이 막는다).

## 안드로이드 빌드

`www/`, 앱 설정, 빌드 도구가 바뀐 push 나 Actions 화면의 Run workflow 로 돈다. 버전은 실행 번호를 쓴다(versionCode N, versionName 1.0.N).

- 업로드 키: 저장소에는 암호화한 `keystore/upload.p12.enc` 만 둔다. 암호는 저장소 비밀값 `UPLOAD_KEY_PASS` 에만 있다. 처음 빌드가 키를 만들어 암호화해 올린다.
- Play 는 앱 서명 키로 다시 서명한다. 그래서 릴리스의 APK 는 Play 에서 받은 앱 위에 덮어 설치되지 않는다. 기록은 폰에만 있으니 지우기 전에 마이 > 백업으로 파일을 먼저 받는다.
- 앱은 계정이 없고 기록을 폰(IndexedDB)에만 둔다. 노션 개인 연결은 마이 > 앱 정보의 버전을 5번 눌렀을 때만 보인다.
- 새 버전 안내: APK 설치본은 `/app/latest`(릴리스 `app-latest` 제목의 `(1.0.N)` 과 본문 「새 소식:」 줄)를 읽는다. AAB 에는 `channel.json` 의 play 표시가 들어가 안내를 끈다.

## API (모두 헤더 `x-app-key`, 틀리면 401)

| 요청 | 응답 |
|---|---|
| `GET /api/health` | `{ ok, notion }` |
| `GET /api/goals` | `{ ok, goals: [운동명...] }` |
| `GET /api/records?from=YYYY-MM-DD&to=` | `{ ok, records: [{ date, time, detail, sets, mains, parts, types, abs, cardio, pageUrl }] }` 세부 기록을 `core.parseDetail` 로 세트까지 푼다. 노션 100개씩 넘긴다 |
| `POST /api/save` `{ mode:'preview', record }` | `{ ok, exists, pageUrl, diffs:[{ field, notion, app }] }` |
| `POST /api/save` `{ mode:'commit', record }` | `{ ok, pageUrl, created, newGoals }` |

`record` 는 `core.toDayRecord` 결과에 원본 `exercises` 를 붙인 것이다. 그날은 한국 시각 00:00 이상, 다음날 00:00 미만으로 찾는다. 노션이 429 를 주면 1초 쉬고 2번까지 다시 한다.

## 정한 것과 가정 (설계서 문장을 코드로 옮길 때 고른 해석)

- 부위: 헬스 코치 순서(후면어깨, 복근, 어깨, 가슴, 등, 하체)를 먼저 보고, 안 맞으면 팔, 그래도 없으면 기타. 디렉터가 고른 부위 사전이 있으면 그것이 맨 먼저다.
- 메인: 복근 종목은 메인에 넣지 않고 복근 횟수 합으로만 둔다. 단 복근만 한 날은 메인이 비지 않게 복근 종목을 메인으로 둔다. 같은 운동 목표로 이어지는 종목(바벨 벤치와 스미스 벤치)은 목표 이름으로 합쳐 메인 하나로 센다.
- 성장 보너스 종목: 이름에 벤치가 있고 인클라인, 덤벨, 스미스가 없는 것, 스쿼트가 든 이름(불가리안 스플릿 스쿼트도 들어간다), 루마니안. e1RM 은 3~12회 세트만, 반올림 없이 비교한다.
- 주간 점수(v2): 100점 = 부위 볼륨 60(목표 부위에 똑같이 나눔, 부위마다 본세트 ÷ 목표 세트) + 꾸준함 20(운동한 날 ÷ 목표 일수) + 성장 10(지난 8주 자주 한 종목 4개의 추정 1RM 이 지난 4주 최고를 넘으면 10, 같은 무게 횟수만 늘면 5) + 균형 10(목표 밖 부위 중 3세트 이상 비율). 몸 등급은 지난 두 주 평균(쉼 주 뺌), 문턱 30, 45, 60, 75, 90. 옛 누적 점수(`weekScore`, 문턱 0, 1, 3, 6, 10, 15)는 비교용으로 남겼다.
- 유산소 종목(km 가 있거나, 무게와 횟수 없이 시간만 있는 세트, 이름이 러닝 계열)은 메인과 본세트에서 뺀다. 플랭크처럼 시간만 있는 복근 종목은 세트로 세지 않는다.
- 세부 기록에서 종목 이름의 쉼표 뒤 공백은 지운다(옛 파서가 그 자리에서 이름을 자르기 때문).
- 맨몸 세트는 2세트 이상이면 「맨몸 12 / 8 / 2」, 1세트면 「맨몸 0kg×12」로 쓴다(옛 파서가 읽는 모양).
- 같은 날 두 번 운동하면 하루 기록 하나로 합친다(날짜 키). 기록 화면은 체크한 세트만 저장한다. 워밍업(W) 세트는 본세트와 점수에서 뺀다.

## 알려진 한계

- 화면 시험은 REPL 브라우저(file 로 열기 + 가짜 노션)로만 했다. 안드로이드 Chrome 과 Bitwarden 자동 채움은 실제 폰에서 확인이 필요하다.
- 실제 노션의 속성 종류(메인 운동 이름이 select 인지 rich_text 인지 등)는 `NOTION_MAP.types` 로 맞춰야 한다. 틀리면 노션이 400 을 돌려준다.
- 휴식 타이머는 웹판에서 화면이 켜진 동안만 울린다. 안드로이드판은 로컬 알림(채널 rest)으로 화면이 잠겨도 울린다. 안드로이드 14 이상에서 정확한 시각 알림 권한을 안 켜면 몇 초 늦을 수 있다.
- 캐릭터는 남녀 × 6단계 × 옷 2종(기본 티, 트레이닝복) 24장이다. 그림은 Gemini 웹앱으로 그리고 `tools/charkit.js`(Aside REPL 전용)로 흰 바탕을 지워 높이 440 webp 로 만든다.
