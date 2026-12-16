# 운동멱살 (1단계)

Hevy 「텍스트 복사」 글을 폰 브라우저에 붙여 넣으면, 노션 운동기록_DB 에 지금과 같은 형식으로 저장하고, 홈에 이번 주 부위별 본세트 막대를 보여 주는 웹앱과 Cloudflare Worker 다.
정본 설계서: 노션 「[PRD] 운동 앱 (안드로이드) 설계서 v1.0」(8장 기술 설계, 11-C 결정 사항).
배포와 실제 노션 쓰기는 이 저장소 밖에서 한다. 여기에는 코드와 시험만 있다.

## 폴더

| 길 | 하는 일 |
|---|---|
| `www/` | 화면. `index.html`, `css/app.css`, `js/core.js`(순수 함수), `js/store.js`(IndexedDB), `js/api.js`, `js/app.js` |
| `server/worker.js` | Worker 원본(ES module). `/api/*` 와 화면 파일 서빙 |
| `server/notion_map.example.json` | 노션 DB ID 와 속성 이름표의 모양(가짜 값) |
| `tools/build.js` | www 파일과 core.js 를 문자열로 넣은 `dist/worker.js` 를 만든다 |
| `tools/serve.js` | `dist/worker.js` 를 내 컴퓨터에서 띄운다(개발용). `--fake` 는 가짜 노션 |
| `tests/run.js` | 시험. `tests/fake_notion.js` 는 가짜 노션 |
| `docs/DESIGN.md` | 디자인 규칙(식단멱살에서 가져와 이름, 대표 색만 바꿈) |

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
- 주간 점수: 달성률 80% 이상 +1, 50% 미만 -1, 한 부위라도 3세트 미만이면 -1(가점 없음), 성장 보너스 +1, 바닥 0. 쉼 주(`rest: true`, 또는 그 주 본세트가 하나도 없음)는 점수 그대로. 단계 문턱은 0, 1, 3, 6, 10, 15.
- 유산소 종목(km 가 있거나, 무게와 횟수 없이 시간만 있는 세트, 이름이 러닝 계열)은 메인과 본세트에서 뺀다. 플랭크처럼 시간만 있는 복근 종목은 세트로 세지 않는다.
- 세부 기록에서 종목 이름의 쉼표 뒤 공백은 지운다(옛 파서가 그 자리에서 이름을 자르기 때문).
- 맨몸 세트는 2세트 이상이면 「맨몸 12 / 8 / 2」, 1세트면 「맨몸 0kg×12」로 쓴다(옛 파서가 읽는 모양).
- 같은 날 두 번 운동하면 폰에는 하루 1개만 남는다(날짜 키).

## 알려진 한계

- 화면 시험은 REPL 브라우저(file 로 열기 + 가짜 노션)로만 했다. 안드로이드 Chrome 과 Bitwarden 자동 채움은 실제 폰에서 확인이 필요하다.
- 실제 노션의 속성 종류(메인 운동 이름이 select 인지 rich_text 인지 등)는 `NOTION_MAP.types` 로 맞춰야 한다. 틀리면 노션이 400 을 돌려준다.
- 캐릭터, 차트, 점수 화면은 2단계다(점수 함수와 시험은 지금 들어 있다).
