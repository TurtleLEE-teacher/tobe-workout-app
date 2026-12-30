/* 운동멱살 시험. node tests/run.js (바깥 패키지 없음, node 내장만)
 * 공개 시험은 가짜 자료로 돌고, 비공개 시험은 tests/fixtures/private 가 있을 때만 돈다(없으면 건너뜀으로 센다). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.resolve(__dirname, '..');
const core = require(path.join(root, 'www', 'js', 'core.js'));
const NT = require(path.join(root, 'www', 'js', 'nt.js'));
const { createFakeNotion } = require('./fake_notion.js');
const { build } = require(path.join(root, 'tools', 'build.js'));

const PRIVATE = path.join(__dirname, 'fixtures', 'private');
const hasPrivate = fs.existsSync(path.join(PRIVATE, 'notion_rows.json')) && fs.existsSync(path.join(PRIVATE, 'expected.json')) && fs.existsSync(path.join(PRIVATE, 'goals.json'));

const queue = [];
function test(name, fn, opts) { queue.push({ name, fn, skip: opts && opts.skip }); }
const eq = assert.deepEqual;
const set = (kg, reps, type) => ({ kg, reps, sec: null, km: null, type: type || 'n' });
const mkEx = (name, sets) => ({ name, note: '', sets });

// ============ 1. parseHevy ============
test('parseHevy: 한국어 모양', () => {
  const r = core.parseHevy('하체 운동 🔥\n2026년 12월 15일 월요일 19:02\n\n스쿼트 (바벨)\n세트 1: 60 kg x 5\n세트 2: 80kg × 5\n\n벤치 프레스 (바벨)\n"어깨 불편"\n세트 1: 40 kg x 10\n\nhttps://hevy.com/workout/abc-123\n@hevyapp');
  assert.equal(r.title, '하체 운동 🔥');
  assert.equal(r.date, '2026-12-15'); assert.equal(r.time, '19:02');
  assert.equal(r.hevyUrl, 'https://hevy.com/workout/abc-123');
  assert.equal(r.exercises.length, 2);
  assert.equal(r.exercises[0].name, '스쿼트 (바벨)');
  eq(r.exercises[0].sets.map((s) => [s.kg, s.reps]), [[60, 5], [80, 5]]);
  assert.equal(r.exercises[1].note, '어깨 불편');
  eq(r.bad, []);
});
test('parseHevy: 한국어 오전 오후', () => {
  assert.equal(core.parseHevy('t\n2026년 12월 15일 월요일 오후 7:02\n\n스쿼트\n세트 1: 60 kg x 5').time, '19:02');
  assert.equal(core.parseHevy('t\n2026년 12월 15일 월요일 오전 6:15\n\n스쿼트\n세트 1: 60 kg x 5').time, '06:15');
});
test('parseHevy: 영어 모양과 날짜', () => {
  const r = core.parseHevy('Evening Workout\nMonday, Dec 15, 2026 at 7:02pm\n\nSquat (Barbell)\nSet 1: 60kg × 5\nSet 2: 62.5 kg x 4\n\nBench Press\nSet 1: 6 reps');
  assert.equal(r.date, '2026-12-15'); assert.equal(r.time, '19:02');
  eq(r.exercises[0].sets.map((s) => [s.kg, s.reps]), [[60, 5], [62.5, 4]]);
  eq(r.exercises[1].sets.map((s) => [s.kg, s.reps]), [[null, 6]]);
  eq(r.bad, []);
});
test('parseHevy: 프랑스어 꼴', () => {
  const r = core.parseHevy('Séance du soir\nLe lundi 16 nov. 2026 à 16:17\n\nDéveloppé couché (Barre)\nSérie 1: 5 kg x 4\nSérie 2: 7,5 kg x 6');
  assert.equal(r.date, '2026-11-16'); assert.equal(r.time, '16:17');
  eq(r.exercises[0].sets.map((s) => [s.kg, s.reps]), [[5, 4], [7.5, 6]]);
  eq(r.bad, []);
});
test('parseHevy: 여러 달 이름', () => {
  const t = (line, d) => assert.equal(core.parseHevy('x\n' + line + '\n\nA\nSet 1: 1 kg x 1').date, d);
  t('Sunday, Jan 3, 2027 at 6:00am', '2027-01-03');
  t('Le mardi 1 déc. 2026 à 08:05', '2026-12-01');
  t('Montag, 2. März 2026 um 18:30', '2026-03-02');
  t('lunes, 14 de septiembre de 2026, 7:15', '2026-09-14');
  t('2026-10-03 20:11', '2026-10-03');
});
test('parseHevy: lb 는 kg 로, 소수 첫째 자리', () => {
  const r = core.parseHevy('t\nMonday, Dec 15, 2026 at 7:02pm\n\nBench\nSet 1: 135 lbs x 5\nSet 2: 225 lb × 3');
  eq(r.exercises[0].sets.map((s) => [s.kg, s.reps]), [[61.2, 5], [102.1, 3]]);
});
test('parseHevy: 워밍업 W, 드롭 D, 실패 F 표시', () => {
  const r = core.parseHevy('t\n2026년 12월 15일 월요일 19:02\n\n스쿼트\n세트 W: 20 kg x 10\n세트 1: 60 kg x 5\nSet D: 40kg x 8\nSet 3 [F]: 60 kg x 3\nSet 4 (Warm up): 30 kg x 8\n세트 5: 70 kg x 2 [D]\nSet 6: 50 kg x 6 F');
  eq(r.exercises[0].sets.map((s) => s.type), ['w', 'n', 'd', 'f', 'w', 'd', 'f']);
  eq(r.exercises[0].sets.map((s) => s.reps), [10, 5, 8, 3, 8, 2, 6]);
  eq(r.bad, []);
});
test('parseHevy: 맨몸 횟수만', () => {
  const r = core.parseHevy('t\n2026년 12월 15일 월요일 19:02\n\n턱걸이\n세트 1: 12회\n세트 2: 8 reps\nSet 3: BW x 6\n세트 4: 10');
  eq(r.exercises[0].sets.map((s) => [s.kg, s.reps]), [[null, 12], [null, 8], [0, 6], [null, 10]]);
});
test('parseHevy: 시간과 거리', () => {
  const r = core.parseHevy('t\nMonday, Dec 15, 2026 at 7:02pm\n\nPlank\nSet 1: 6min 49s\nSet 2: 45s\n\nRunning\nSet 1: 1.2 km | 10:00\nSet 2: 3 mi\nSet 3: 1h 5min');
  eq(r.exercises[0].sets.map((s) => s.sec), [409, 45]);
  assert.equal(r.exercises[1].sets[0].km, 1.2); assert.equal(r.exercises[1].sets[0].sec, 600);
  assert.equal(r.exercises[1].sets[1].km, 4.828);
  assert.equal(r.exercises[1].sets[2].sec, 3900);
  eq(r.bad, []);
});
test('parseHevy: 못 읽는 줄은 bad 로', () => {
  const r = core.parseHevy('t\n2026년 12월 15일 월요일 19:02\n\n스쿼트\n세트 1: 60 kg x 5\n세트 2: 60 kg x\n세트 3: ???\n\n플랭크\n\n레그 프레스\n세트 1: 100 kg x 10');
  assert.equal(r.exercises.length, 2);
  eq(r.exercises[0].sets.length, 1);
  eq(r.bad.map((b) => b.line), ['세트 2: 60 kg x', '세트 3: ???', '플랭크']);
  assert.ok(r.bad[0].idx >= 0);
  assert.equal(r.bad[2].why, '세트가 없어요');
});
test('parseHevy: 날짜를 못 읽으면 bad', () => {
  const r = core.parseHevy('제목\n날짜 없음\n\n스쿼트\n세트 1: 60 kg x 5');
  assert.equal(r.date, ''); assert.ok(r.bad.some((b) => b.idx === -1));
});
test('parseHevy: 이름 줄이 세트처럼 보이면 안 된다', () => {
  const r = core.parseHevy('t\n2026년 12월 15일 월요일 19:02\n\nNote: 좋음\n세트 1: 10 kg x 10');
  assert.equal(r.exercises[0].name, 'Note: 좋음');
});

// ============ 2. parseDetail (헬스 코치 동작 그대로) ============
test('parseDetail: 옛 형식과 새 형식', () => {
  eq(core.parseDetail('• 벤치프레스(바벨): 60×8 / 80×5 → 총 1,000 vol'), { '벤치프레스(바벨)': [[60, 8], [80, 5]] });
  eq(core.parseDetail('• 벤치 프레스 (바벨): 60kg×5 / 85kg×5 / 85kg×5 → 총 Volume 1,150kg (3세트, 총 15회, 평균 76.7kg → 3세트×5회)'), { '벤치 프레스 (바벨)': [[60, 5], [85, 5], [85, 5]] });
  eq(core.parseDetail('• 스쿼트: 85kg×5×4세트'), { '스쿼트': [[85, 5], [85, 5], [85, 5], [85, 5]] });
  eq(core.parseDetail('• 레그컬: 13.6kg×15\u00b713\u00b711\u00b710회'), { '레그컬': [[13.6, 15], [13.6, 13], [13.6, 11], [13.6, 10]] });
  eq(core.parseDetail('• 턱걸이: 12 / 8 / 2 → 총 22회'), { '턱걸이': [[0, 12], [0, 8], [0, 2]] });
  eq(core.parseDetail('◦ 메모: 5x5 좋았다\n• 출처: Hevy https://hevy.com/workout/x'), {});
});
test('parseDetail: 경고(요약 세트 수와 다르면)', () => {
  assert.equal(core.parseDetailWarn('• A: 60×5 / 60×5 → 총 600 (3세트\u00b7총15회)').length, 1);
});

// ============ 3. partOf ============
test('partOf: 헬스 코치 순서와 팔, 사전, 기타', () => {
  const p = (n, d) => core.partOf(n, d);
  assert.equal(p('리버스 펙덱 플라이(머신)'), '후면어깨');
  assert.equal(p('케이블 크런치'), '복근');
  assert.equal(p('행잉 레그 레이즈'), '복근');
  assert.equal(p('레터럴 레이즈'), '어깨');
  assert.equal(p('벤치프레스(바벨)'), '가슴');
  assert.equal(p('버터플라이(펙덱 플라이)'), '가슴');
  assert.equal(p('랫풀다운(머신)'), '등');
  assert.equal(p('스쿼트'), '하체');
  assert.equal(p('라잉 레그 컬'), '하체'); // 팔은 하체 뒤에만 본다
  assert.equal(p('바벨 컬'), '팔');
  assert.equal(p('케이블 푸시다운'), '팔');
  assert.equal(p('오버헤드 트라이셉 익스텐션'), '팔');
  eq(['풀 업', '친 업', '푸쉬 업', '페이스 풀', '데드 버그', 'T 바 로우', '체스트 서포티드 인클라인 로우 (덤벨)', '시티드 인클라인 컬 (덤벨)', '트라이셉스 딥스', '업라이트 로우 (바벨)'].map((x) => p(x)), ['등', '등', '가슴', '후면어깨', '복근', '등', '등', '팔', '팔', '어깨']); // 0.6.0 헤비 표기
  assert.equal(p('오버헤드 프레스'), '기타');
  assert.equal(p('오버헤드 프레스', { '오버헤드 프레스': '어깨' }), '어깨');
  assert.equal(p('바벨 컬', { '바벨 컬': '등' }), '등'); // 디렉터가 고른 부위가 맨 먼저
  assert.equal(p('오버헤드 프레스 (바벨)', { '오버헤드프레스(덤벨)': '어깨' }), '기타');
});

// ============ 4. workSets ============
test('workSets: 90% 미만 앞쪽 세트를 뺀다', () => {
  assert.equal(core.workSets([[60, 5], [80, 5], [85, 5], [85, 5]]), 3);
  assert.equal(core.workSets([[60, 5], [60, 5]]), 2);
  assert.equal(core.workSets([[0, 12], [0, 10]]), 2);
  assert.equal(core.workSets([]), 0);
  assert.equal(core.workSets([[85, 5], [60, 5], [85, 5]]), 3); // 앞쪽만 뺀다
  assert.equal(core.workSets([set(60, 5), set(80, 5)]), 1); // 객체 모양도 된다
});

// ============ 5. weekGauge ============
test('weekGauge: 월~일 경계와 부위 합', () => {
  const ws = [
    { date: '2026-12-13', exercises: [mkEx('스쿼트', [set(100, 5)])] }, // 앞 주 일요일
    { date: '2026-12-14', exercises: [mkEx('스쿼트', [set(60, 5), set(100, 5), set(100, 5)]), mkEx('벤치프레스(바벨)', [set(60, 5), set(60, 5)])] }, // 월요일
    { date: '2026-12-20', exercises: [mkEx('랫풀다운(머신)', [set(50, 10), set(50, 10)]), mkEx('스쿼트', [set(100, 5)])] }, // 일요일
    { date: '2026-12-21', exercises: [mkEx('스쿼트', [set(100, 5)])] }, // 다음 주 월요일
  ];
  eq(core.weekGauge(ws, '2026-12-14'), { '하체': 3, '가슴': 2, '등': 2 });
});
test('weekGauge: 같은 종목이 두 번 나오면 합쳐서 센다(헬스 코치와 같다)', () => {
  const ws = [{ date: '2026-12-14', exercises: [mkEx('스쿼트', [set(60, 5), set(100, 5)]), mkEx('스쿼트', [set(60, 5), set(100, 5)])] }];
  eq(core.weekGauge(ws, '2026-12-14'), { '하체': 3 }); // 따로 세면 1 + 1
});
test('weekGauge: 유산소 종목과 횟수 없는 세트는 세지 않는다', () => {
  const ws = [{ date: '2026-12-14', exercises: [mkEx('트레드밀', [{ kg: null, reps: null, sec: 600, km: 1.2, type: 'n' }]), mkEx('플랭크', [{ kg: null, reps: null, sec: 60, km: null, type: 'n' }])] }];
  eq(core.weekGauge(ws, '2026-12-14'), {});
});
test('날짜 도구', () => {
  assert.equal(core.mondayOf('2026-12-20'), '2026-12-14');
  assert.equal(core.mondayOf('2026-12-14'), '2026-12-14');
  assert.equal(core.mondayOf('2026-12-21'), '2026-12-21');
  assert.equal(core.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(core.kstDate('2026-12-14T15:30:00.000Z'), '2026-12-15');
  assert.equal(core.kstDate('2026-09-28T17:24:00.000+09:00'), '2026-09-28');
});

// ============ 6. volumePreserve ============
test('volumePreserve: 벤치 예', () => {
  const v = core.volumePreserve([[60, 3], [80, 4], [75, 5], [75, 4], [72.5, 2], [70, 4], [60, 5]]);
  assert.equal(v.volume, 1900); assert.equal(v.avgKg, 70.4); assert.equal(v.sets, 7); assert.equal(v.reps, 4); assert.equal(v.errPct, 3.7);
});
test('volumePreserve: 레터럴 체스트 프레스 예', () => {
  const v = core.volumePreserve([[30, 7], [30, 5], [25, 7], [25, 5], [25, 5]]);
  assert.equal(v.volume, 785); assert.equal(v.avgKg, 27.1); assert.equal(v.sets, 5); assert.equal(v.reps, 6); assert.equal(v.errPct, 3.6);
});
test('volumePreserve: 맨몸은 무게 없이 세트와 횟수', () => {
  const v = core.volumePreserve([[0, 12], [0, 8], [0, 2]]);
  assert.equal(v.bodyweight, true); assert.equal(v.avgKg, null); assert.equal(v.sets, 3); assert.equal(v.reps, 7); assert.equal(v.totalReps, 22);
  assert.equal(core.volumePreserve([set(null, 10), set(null, 12)]).bodyweight, true);
});

// ============ 7. pickMains ============
test('pickMains: 1, 2번은 서로 다른 부위의 대표', () => {
  const exs = [
    mkEx('벤치프레스(바벨)', [set(80, 5), set(80, 5), set(80, 5)]), // 1200 가슴
    mkEx('인클라인 덤벨 프레스', [set(30, 10), set(30, 10), set(30, 10)]), // 900 가슴
    mkEx('체스트 프레스(머신)', [set(50, 10), set(50, 10)]), // 1000 가슴
    mkEx('랫풀다운(머신)', [set(40, 10), set(40, 10)]), // 800 등
    mkEx('케이블 크런치', [set(50, 15), set(50, 15)]), // 복근
  ];
  const r = core.pickMains(exs, (n) => core.partOf(n));
  eq(r.mains.map((m) => m.name), ['케이블 크런치', '벤치프레스(바벨)', '체스트 프레스(머신)', '인클라인 덤벨 프레스', '랫풀다운(머신)']); // 복근도 볼륨 순으로 메인
  const r5 = core.pickMains(exs.concat([mkEx('스쿼트', [set(60, 5)])]), (n) => core.partOf(n));
  eq(r5.mains.map((m) => m.name), ['벤치프레스(바벨)', '랫풀다운(머신)', '체스트 프레스(머신)', '인클라인 덤벨 프레스', '스쿼트']); // 근력 5개면 복근은 뒤로
  assert.equal(r5.absTotal, 30);
  assert.equal(r.absTotal, 30);
  assert.equal(r.mains[1].sets, 3); assert.equal(r.mains[1].kg, 80);
});
test('pickMains: 한 부위뿐이면 볼륨 순, 6번째부터는 메인 밖', () => {
  const exs = [];
  for (let i = 1; i <= 7; i++) exs.push(mkEx('체스트 프레스 ' + i, [set(10 * i, 10)]));
  const r = core.pickMains(exs, () => '가슴');
  eq(r.mains.map((m) => m.name), ['체스트 프레스 7', '체스트 프레스 6', '체스트 프레스 5', '체스트 프레스 4', '체스트 프레스 3']);
  assert.equal(r.rest.length, 2);
});
test('pickMains: 맨몸은 횟수 합, 유산소 종목은 제외', () => {
  const exs = [mkEx('턱걸이', [set(null, 10), set(null, 10), set(null, 8)]), mkEx('트레드밀', [{ kg: null, reps: null, sec: 600, km: 1, type: 'n' }])];
  const r = core.pickMains(exs, () => '등');
  eq(r.mains.map((m) => m.name), ['턱걸이']);
  assert.equal(r.mains[0].kg, null); assert.equal(r.mains[0].sets, 3); assert.equal(r.mains[0].reps, 9);
});
test('pickMains: 복근만 한 날은 메인이 비지 않는다', () => {
  const r = core.pickMains([mkEx('케이블 크런치', [set(50, 15), set(50, 15)])], (n) => core.partOf(n));
  assert.equal(r.mains.length, 1); assert.equal(r.absTotal, 30);
});

// ============ 8. detailText ============
const sampleWorkout = () => ({
  date: '2026-12-15', time: '19:02', title: '하체', note: '컨디션 좋음 5x5', hevyUrl: 'https://hevy.com/workout/abc',
  exercises: [
    mkEx('스쿼트 (바벨)', [set(60, 5), set(85, 5), set(85, 5)]),
    mkEx('턱걸이', [set(null, 12), set(null, 8), set(null, 2)]),
    mkEx('딥스', [set(null, 12)]),
    mkEx('레터럴 체스트 프레스 (머신, ISO)', [set(25, 10), set(25, 7), set(30, 5)]),
    mkEx('케이블 크런치', [set(60, 15), set(55, 14)]),
    mkEx('런지', [set(20.5, 10), set(0, 8)]),
    mkEx('트레드밀', [{ kg: null, reps: null, sec: 600, km: 1.2, type: 'n' }]),
    mkEx('플랭크', [{ kg: null, reps: null, sec: 60, km: null, type: 'n' }]),
  ],
  cardio: { min: 20, sec: 30, km: 3.1, steps: 0 }, futsal: false,
});
test('detailText: 모양과 가운뎃점 없음', () => {
  const t = core.detailText(sampleWorkout());
  assert.ok(t.includes('• 스쿼트 (바벨): 60kg×5 / 85kg×5 / 85kg×5 → 총 Volume 1,150kg (3세트, 총 15회, 평균 76.7kg → 3세트×5회)'), t);
  assert.ok(t.startsWith('◦ 메모: 컨디션 좋음 5x5'));
  assert.ok(t.endsWith('• Hevy: https://hevy.com/workout/abc'));
  assert.ok(!t.includes('\u00b7'));
});
test('noteFromDetail: 유산소, 풋살 날은 글 그대로, 기록 규칙 말은 뺀다', () => {
  eq(core.noteFromDetail('• 풋살 5,500보\n• 거리 약 4.0km (보폭 0.72m 기준 추정)\n• 발가락 통증으로 쉼', false), '풋살 5,500보\n거리 약 4.0km (보폭 0.72m 기준 추정)\n발가락 통증으로 쉼');
  eq(core.noteFromDetail('풋살 7km (디렉터 명시 수치, 추정 아님)', false), '풋살 7km');
  eq(core.noteFromDetail('', false), '');
});
test('noteFromDetail: 근력 날은 세트 줄, 출처, 볼륨 줄을 빼고 메모만, 앱이 쓴 글은 ◦ 줄만', () => {
  eq(core.noteFromDetail('• 벤치프레스(바벨): 60kg × 5 / 5회 → 총 600 vol\n컨디션: 좋음\n• 원본: https://hevy.com/workout/abc', true), '컨디션: 좋음');
  eq(core.noteFromDetail('[스쿼트]\n70×5, 70×5\n세션 총 Volume: 700\n출처: Hevy 2026-09-22', true), '');
  const app = core.detailText({ note: '허리 조심', exercises: [mkEx('벤치프레스(바벨)', [set(60, 5), set(60, 5)])] });
  eq(core.noteFromDetail(app, true), '허리 조심');
});
test('csvWorkouts: Hevy 파일(워밍업, 유산소, 날짜 모양, 같은 날 묶기)', () => {
  const csv = 'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe\n' +
    '"Push","5 Jan 2026, 17:00","5 Jan 2026, 18:00","좋음","Bench Press (Barbell)",,"",0,"warmup",40,10,,,\n' +
    '"Push","5 Jan 2026, 17:00","5 Jan 2026, 18:00","좋음","Bench Press (Barbell)",,"",1,"normal",80,5,,,8\n' +
    '"Run","5 Jan 2026, 19:30","5 Jan 2026, 20:00","","Treadmill",,"",0,"normal",,,2.5,900,\n' +
    '"Pull","7 Jan 2026, 07:00","7 Jan 2026, 08:00","","Pull Up",,"",0,"failure",,12,,,\n';
  const r = core.csvWorkouts(csv);
  eq([r.app, r.unitKnown, r.sets, r.bad, r.first, r.last], ['Hevy', true, 4, 0, '2026-01-05', '2026-01-07']);
  eq(r.workouts[0].time, '17:00');
  eq(r.workouts[0].exercises.map((e) => e.name), ['Bench Press (Barbell)', 'Treadmill']);
  eq(r.workouts[0].exercises[0].sets.map((s) => [s.kg, s.reps, s.type]), [[40, 10, 'w'], [80, 5, 'n']]);
  eq(r.workouts[0].exercises[1].sets[0], { kg: null, reps: null, sec: 900, km: 2.5, type: 'n' });
  eq(r.workouts[1].exercises[0].sets[0], { kg: null, reps: 12, sec: null, km: null, type: 'f' });
});
test('csvWorkouts: Strong 파일(쌍반점, W, 쉬는 시간 줄, 파운드), 한글 표, 머리글 없음', () => {
  const s = 'Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE\n2026-01-06 07:10:00;"Legs";1h;"Squat (Barbell)";W;135;5;0;0;"";"";\n2026-01-06 07:10:00;"Legs";1h;"Squat (Barbell)";Rest Timer;0;0;0;90;"";"";\n2026-01-06 07:10:00;"Legs";1h;"Squat (Barbell)";1;225;5;0;0;"";"";\n';
  const kg = core.csvWorkouts(s), lb = core.csvWorkouts(s, { unit: 'lb' });
  eq([kg.app, kg.unitKnown, kg.sets], ['Strong', false, 2]);
  eq(kg.workouts[0].exercises[0].sets.map((x) => [x.kg, x.type]), [[135, 'w'], [225, 'n']]);
  eq(lb.workouts[0].exercises[0].sets.map((x) => x.kg), [61.2, 102.1]);
  const k = core.csvWorkouts('날짜,종목,무게,횟수\n2026-02-01,벤치 프레스 (바벨),"60",10\n2026-02-01,벤치 프레스 (바벨),60,8\n,빈 날짜,10,1\n');
  eq([k.app, k.sets, k.bad, k.workouts[0].exercises[0].sets.length], ['표', 2, 1, 2]);
  eq(core.csvWorkouts('a,b\n1,2\n').error, '날짜와 종목 머리글을 찾지 못했어요');
});
test('notionCsv: 노션 템플릿 CSV 로 내보내고 다시 읽으면 세트가 같다', () => {
  const ws = [
    { date: '2026-12-01', note: '허리 조심', exercises: [mkEx('벤치 프레스 (바벨)', [set(60, 5), set(80, 4), set(75, 5)]), mkEx('턱걸이', [set(0, 10), set(0, 8)])], cardio: { min: 20, sec: 0, km: 3, steps: 0 } },
    { date: '2026-12-03', exercises: [], futsal: true, cardio: { min: 90, sec: 0, km: 6.2, steps: 0 } },
    { date: '2026-12-04', exercises: [] },
  ];
  const csv = core.notionCsv(ws);
  const lines = core.parseCsv(csv);
  eq(lines[0], core.NOTION_CSV_HEAD);
  eq(lines.length, 3);
  eq(lines[1].slice(0, 4), ['12월 1일 운동', '2026-12-01', '근력, 유산소', '가슴, 등']);
  const back = core.csvWorkouts(csv);
  eq(back.app, '노션');
  eq(back.workouts[0].exercises.map((e) => [e.name, e.sets.map((s) => [s.kg || 0, s.reps])]), [['벤치 프레스 (바벨)', [[60, 5], [80, 4], [75, 5]]], ['턱걸이', [[0, 10], [0, 8]]]]);
  eq(back.workouts[0].note, '허리 조심');
  eq([back.workouts[1].futsal, back.workouts[1].cardio.km], [true, 6.2]);
});
test('csvWorkouts: 노션 운동 기록 DB 내보내기(영어 날짜, 세부 기록 옛 모양)', () => {
  const csv = '운동명,Work out date,운동유형,세부 기록,유산소 시간(분),유산소 거리(km)\n"WO 1","December 9, 2026 5:45 PM",근력,"• 벤치프레스(바벨): 60kg × 5 / 80kg × 4회",,\n"WO 2","December 12, 2026",풋살,"• 풋살 5,500보",,4\n';
  const r = core.csvWorkouts(csv);
  eq([r.app, r.workouts.length, r.first, r.last], ['노션', 2, '2026-12-09', '2026-12-12']);
  eq(r.workouts[0].exercises[0].sets.map((s) => [s.kg, s.reps]), [[60, 5], [80, 4]]);
  eq([r.workouts[1].futsal, r.workouts[1].cardio.km, r.workouts[1].note], [true, 4, '풋살 5,500보']);
});
test('exdb.fromEnglish: 다른 앱 영어 이름을 사전 이름으로', () => {
  const f = require(path.join(root, 'www', 'js', 'exdb.js')).fromEnglish;
  eq(f('Bench Press (Barbell)'), '벤치 프레스 (바벨)');
  eq(f('Bench Press (Dumbbell)'), '벤치 프레스 (덤벨)');
  eq(f('Incline Bench Press (Dumbbell)'), '인클라인 벤치 프레스 (덤벨)');
  eq(f('Romanian Deadlift (Barbell)'), '루마니안 데드리프트 (바벨)');
  eq(f('Lat Pulldown (Cable)'), '랫 풀다운 (케이블)');
  eq(f('Rear Delt Reverse Fly (Machine)'), '리버스 펙덱 플라이 (머신)');
  eq(f('Pull Up'), '풀 업');
  eq(f('벤치 프레스 (바벨)'), null);
  eq(f('Zercher Good Morning'), '굿 모닝 (바벨)');
  // 0.6.0: 헤비 영어 이름과 똑같으면 정확히 그 종목
  eq([f('Iso-Lateral Low Row'), f('Iso-Lateral Row (Machine)'), f('Pull Up (Assisted)'), f('Seated Shoulder Press (Machine)'), f('Triceps Rope Pushdown')], ['아이소 레터럴 로우 로우', '아이소 레터럴 로우 (머신)', '풀 업 (어시스트)', '시티드 숄더 프레스 (머신)', '로프 푸쉬 다운']);
  eq(f('Turkish Get Up'), null);
});
test('detailText 와 parseDetail 왕복', () => {
  const w = sampleWorkout();
  const got = core.parseDetail(core.detailText(w));
  const want = {};
  for (const [name, sets] of core.mergeByName(w.exercises)) {
    if (core.isCardioExercise(name, sets)) continue;
    const key = name.replace(/,\s+/g, ',');
    want[key] = sets.map((s) => [s.kg || 0, s.reps]);
  }
  eq(got, want);
  assert.ok(Object.keys(got).length >= 6);
});
test('detailText: 풋살 줄과 유산소 줄', () => {
  const t = core.detailText({ date: '2026-12-15', exercises: [], futsal: true, cardio: { min: 74, sec: 32, km: 6, steps: 8507 } });
  assert.ok(t.includes('• 풋살 74.53분, 6km, 걸음 8,507보'), t);
  eq(core.parseDetail(t), {});
});

// ============ 8-2. 0.3.0: 이름 고치기, 파운드, 다음 무게, 부상 모드 ============
test('tidyName, isJunkName: 노션 AI 꼬리와 엉터리 이름', () => {
  assert.equal(core.tidyName('[메인1] 스쿼트(바벨) 5세트'), '스쿼트(바벨)');
  assert.equal(core.tidyName('랫풀다운(머신) 세트별'), '랫풀다운(머신)');
  assert.equal(core.tidyName('【벤치프레스(바벨)】'), '벤치프레스(바벨)');
  assert.equal(core.tidyName('레그 익스텐션 (머신) 60kg'), '레그 익스텐션 (머신)');
  for (const s of ['세트1', '세트별', '60kg', '평균(절삭)', '']) assert.ok(core.isJunkName(core.tidyName(s)), s);
  assert.ok(!core.isJunkName('턱걸이'));
});
test('repairSets: 「세트별」, 「세트1」 이름은 줄 맥락으로 다시 읽는다', () => {
  const detail = '스쿼트(바벨)\n세트별: 60kg×5 / 80kg×5 / 80kg×5\n→ 평균 73.3kg\n숄더머신(머신)\n세트1: 30kg×10\n세트2: 30kg×8';
  const sets = { '세트별': [[60, 5], [80, 5], [80, 5]], '세트1': [[30, 10]], '세트2': [[30, 8]], '평균': [[73.3, 5]] };
  const r = core.repairSets(sets, detail, [{ name: '스쿼트(바벨)' }]);
  assert.equal(r.fixed, true);
  assert.ok(Object.keys(r.sets).every((k) => !core.isJunkName(k)), JSON.stringify(r.sets));
  const total = Object.values(r.sets).reduce((a, x) => a + x.length, 0);
  assert.equal(total, 5, JSON.stringify(r.sets)); // 평균 줄은 세트가 아니다
  eq(r.sets['스쿼트(바벨)'], [[60, 5], [80, 5], [80, 5]]);
});
test('repairSets: 멀쩡한 이름은 그대로, 꼬리만 뗀다', () => {
  const r = core.repairSets({ '벤치프레스(바벨) 5세트': [[60, 5]] }, '', []);
  eq(Object.keys(r.sets), ['벤치프레스(바벨)']);
});
test('exdb.canon: 여러 이름을 사전 이름 하나로', () => {
  const canon = require(path.join(root, 'www', 'js', 'exdb.js')).canon;
  assert.equal(canon('랫풀다운(케이블)'), '랫 풀다운 (케이블)');
  assert.equal(canon('렛풀다운(케이블)'), '랫 풀다운 (케이블)');
  assert.equal(canon('Lat Pulldown (Cable)'), '랫 풀다운 (케이블)');
  assert.equal(canon('벤치프레스(바벨)'), '벤치 프레스 (바벨)');
  assert.equal(canon('ISO Lateral Low Row'), '아이소 레터럴 로우 (머신)');
  assert.equal(canon('숄더머신(머신)'), '시티드 숄더 프레스 (머신)');
  // 0.6.0: 0.5.0 까지 쓰던 이름과 흔히 부르는 이름이 모두 헤비 이름 하나로
  const ex6 = require(path.join(root, 'www', 'js', 'exdb.js'));
  eq(ex6.OLD.filter(([o, n]) => canon(o) !== n), []);
  eq(['턱걸이', '풀업', '딥스', '99. 암풀다운', 'T바 로우', '페이스풀', '데드버그', '숄더 프레스 (머신)', '시티드 케이블 로우(V그립)'].map(canon), ['풀 업', '풀 업', '체스트 딥스', '스트레이트 암 풀다운 (케이블)', 'T 바 로우', '페이스 풀', '데드 버그', '시티드 숄더 프레스 (머신)', '시티드 케이블 로우 - V 그립 (케이블)']);
  const ks = ex6.LIST.map((e) => core.exKey(e.n));
  eq(ks.filter((k, i) => ks.indexOf(k) !== i), []); // 지난번 값, 최고 기록이 다른 종목과 섞이지 않는다
  assert.equal(canon('처음 보는 운동'), '처음 보는 운동');
});
test('파운드 머신: 36.4kg 는 80lb, 원판 무게는 파운드가 아니다', () => {
  assert.equal(core.toLb(36.4), 80); assert.equal(core.fromLb(80), 36.4);
  assert.ok(core.lbLike(36.4) && core.lbLike(40.9) && core.lbLike(27.3));
  assert.ok(!core.lbLike(60) && !core.lbLike(62.5) && !core.lbLike(20));
  const ws = [1, 2, 3].map((d) => ({ date: '2026-12-0' + d, exercises: [mkEx('랫 풀다운 (머신)', [set(36.4, 10), set(40.9, 8), set(36.4, 8)]), mkEx('벤치 프레스 (바벨)', [set(60, 5), set(80, 5)])] }));
  assert.equal(core.unitOf('랫 풀다운 (머신)', ws), 'lb');
  assert.equal(core.unitOf('벤치 프레스 (바벨)', ws), 'kg');
});
test('nextTarget: 다 채우면 올리고, 못 채우면 횟수, 3번 제자리면 내린다', () => {
  const ss = (kg, reps) => reps.map((r) => set(kg, r));
  const up = core.nextTarget('벤치 프레스 (바벨)', [{ date: 'd', sets: ss(80, [8, 8, 8]) }], 'kg');
  assert.equal(up.kind, 'up'); assert.equal(up.kg, 82.5); assert.equal(up.reps, 5);
  const rp = core.nextTarget('벤치 프레스 (바벨)', [{ date: 'd', sets: [set(60, 5), ...ss(80, [6, 5, 4])] }], 'kg');
  assert.equal(rp.kind, 'reps'); assert.equal(rp.kg, 80); assert.equal(rp.reps, 5);
  const lb = core.nextTarget('랫 풀다운 (머신)', [{ date: 'd', sets: ss(36.4, [12, 12, 12]) }], 'lb');
  assert.equal(lb.kind, 'up'); assert.equal(core.toLb(lb.kg), 85); assert.ok(lb.text.includes('85lb'), lb.text);
  const flat = [0, 1, 2].map(() => ({ date: 'd', sets: ss(80, [6, 5, 5]) }));
  const dl = core.nextTarget('벤치 프레스 (바벨)', flat, 'kg');
  assert.equal(dl.kind, 'deload'); assert.equal(dl.kg, 72.5);
  const bw = core.nextTarget('턱걸이', [{ date: 'd', sets: [{ kg: null, reps: 10 }, { kg: null, reps: 8 }] }], 'kg');
  assert.equal(bw.kind, 'bw'); assert.equal(bw.reps, 11);
  assert.equal(core.nextTarget('턱걸이', [], 'kg'), null);
});
test('weekScore100: 부상 부위는 목표에서 빠지고 60점을 남은 부위로 나눈다', () => {
  const mon = '2026-12-14';
  const ws = [{ date: '2026-12-15', exercises: [mkEx('벤치프레스(바벨)', Array.from({ length: 10 }, () => set(60, 5))), mkEx('랫풀다운(머신)', Array.from({ length: 10 }, () => set(40, 10)))] }];
  const opt = { parts: ['하체', '가슴', '등'], sets: 10, days: 1 };
  const a = core.weekScore100(ws, mon, opt);
  const b = core.weekScore100(ws, mon, { ...opt, injuries: [{ part: '하체', from: '2026-12-12', to: '2027-01-10' }] });
  assert.equal(a.vol, 40); assert.equal(b.vol, 60);
  eq(b.injured, ['하체']); eq(b.parts, ['가슴', '등']);
  assert.ok(!b.others.includes('하체'));
  const c = core.weekScore100(ws, mon, { ...opt, injuries: [{ part: '하체', from: '2026-11-01', to: '2026-11-30' }] });
  eq(c.injured, []); // 지난 부상은 상관없다
  const d = core.weekScore100(ws, mon, { ...opt, parts: ['하체'], injuries: [{ part: '하체', from: '2026-12-12' }] });
  assert.equal(d.vol, 60); // 목표 부위가 모두 쉬면 나온 날로
});
test('toDayRecord: 앱이 바꾼 이름(src)은 노션에 원래 이름으로 간다', () => {
  const w = { date: '2026-12-15', exercises: [{ name: '랫 풀다운 (머신)', src: '랫풀다운(머신)', note: '', sets: [set(40, 10), set(40, 10)] }] };
  const rec = core.toDayRecord(w, { goalNames: ['랫풀다운(머신)'] });
  assert.equal(rec.mains[0].name, '랫풀다운(머신)');
  assert.ok(rec.detail.includes('랫풀다운(머신)') && !rec.detail.includes('랫 풀다운 (머신)'), rec.detail);
  assert.ok(rec.goalNames.includes('랫풀다운(머신)'));
});

// ============ 9. toDayRecord ============
test('toDayRecord: 근력 하루', () => {
  const rec = core.toDayRecord(sampleWorkout(), { goalNames: ['스쿼트', '벤치프레스'], aliasDict: { '스쿼트 (바벨)': '스쿼트' } });
  assert.equal(rec.date, '2026-12-15'); assert.equal(rec.time, '19:02');
  assert.equal(rec.mains[0].name, '스쿼트'); // 별칭
  assert.equal(rec.mains[0].kg, 76.7); assert.equal(rec.mains[0].sets, 3); assert.equal(rec.mains[0].reps, 5);
  assert.ok(rec.mains.length <= 5);
  assert.ok(rec.parts.includes('하체') && rec.parts.includes('복근'));
  assert.equal(rec.absTotal, 29);
  eq(rec.types, ['근력', '유산소']);
  assert.equal(rec.cardio.min, 30.5); assert.equal(rec.cardio.km, 4.3);
  assert.equal(rec.futsal, false);
  assert.ok(rec.goalNames.includes('스쿼트'));
  assert.equal(rec.detail, core.detailText({ ...sampleWorkout(), futsal: false }));
});
test('toDayRecord: 풋살이면 메인 1 은 풋살, 부위 전신, 보행수로 거리', () => {
  const rec = core.toDayRecord({ date: '2026-12-12', time: '', exercises: [], futsal: true, cardio: { min: 74, sec: 30, km: 0, steps: 8507 } }, { goalNames: ['풋살'] });
  assert.equal(rec.mains[0].name, '풋살'); assert.equal(rec.mains[0].kg, null); assert.equal(rec.mains[0].sets, null); assert.equal(rec.mains[0].reps, null);
  eq(rec.parts, ['전신']); eq(rec.types, ['풋살', '유산소']);
  assert.equal(rec.cardio.min, 74.5); assert.equal(rec.cardio.km, 6.1); assert.equal(rec.cardio.steps, 8507);
  assert.equal(rec.futsal, true);
});
test('toDayRecord: 풋살과 근력을 같이 한 날', () => {
  const rec = core.toDayRecord({ date: '2026-12-12', exercises: [mkEx('벤치프레스(바벨)', [set(60, 5)])], futsal: true, cardio: { min: 60, km: 4 } }, {});
  eq(rec.types, ['근력', '풋살', '유산소']); eq(rec.parts, ['전신', '가슴']);
  assert.equal(rec.mains[0].name, '풋살'); assert.equal(rec.mains[1].name, '벤치프레스(바벨)');
});
test('toDayRecord: 팔만 있으면 상체', () => {
  const rec = core.toDayRecord({ date: '2026-12-12', exercises: [mkEx('바벨 컬', [set(20, 10), set(20, 8)])] }, {});
  eq(rec.parts, ['상체']); eq(rec.types, ['근력']);
});
test('toDayRecord: 부위 사전', () => {
  const rec = core.toDayRecord({ date: '2026-12-12', exercises: [mkEx('오버헤드 프레스', [set(40, 8)])] }, { userDict: { '오버헤드 프레스': '어깨' } });
  eq(rec.parts, ['어깨']);
});

test('toDayRecord: 같은 목표로 이어지는 종목은 메인 하나로 합친다', () => {
  const w = { date: '2026-12-12', exercises: [mkEx('벤치 프레스 (바벨)', [set(60, 5), set(70, 5)]), mkEx('벤치 프레스 (스미스 머신)', [set(50, 10)]), mkEx('랫풀다운(머신)', [set(40, 10)])] };
  const rec = core.toDayRecord(w, { goalNames: ['벤치프레스', '랫풀다운(머신)'] });
  eq(rec.mains.map((m) => m.name), ['벤치프레스', '랫풀다운(머신)']);
  assert.equal(rec.mains[0].sets, 3); assert.equal(rec.mains[0].kg, 57.5); assert.equal(rec.mains[0].reps, 7);
  eq(rec.goalNames, ['벤치프레스', '랫풀다운(머신)']); eq(rec.newGoals, []);
});

// ============ 10. canonicalName ============
test('canonicalName: 가짜 목록', () => {
  const goals = ['랫풀다운(머신)', '랫풀다운', '벤치프레스', '벤치프레스(덤벨)', '인클라인벤치프레스', '스쿼트', '시티드 로우', '케이블 플라이 크로스오버'];
  const c = (n, a) => core.canonicalName(n, goals, a);
  assert.equal(c('랫풀다운 (머신)'), '랫풀다운(머신)'); // 띄어쓰기
  assert.equal(c('랫풀다운 (케이블)'), '랫풀다운'); // 기구가 다르면 기구 없는 목표
  assert.equal(c('벤치 프레스 (바벨)'), '벤치프레스');
  assert.equal(c('벤치 프레스 (덤벨)'), '벤치프레스(덤벨)');
  assert.equal(c('인클라인 벤치 프레스 (스미스 머신)'), '인클라인벤치프레스');
  assert.equal(c('스쿼트'), '스쿼트'); // 글자 그대로
  assert.equal(c('새 운동 (바벨)'), null);
  assert.equal(c('벤치 프레스 (바벨)', { '벤치 프레스 (바벨)': '스쿼트' }), '스쿼트'); // 별칭이 먼저
  assert.equal(c('시티드 케이블 로우', { '시티드 케이블 로우': '' }), null); // 새 목표로 고정
  assert.equal(core.canonicalName('스쿼트', [], {}), null);
  assert.equal(core.matchGoal('랫풀다운 (머신)', goals, {}).how, 'nospace');
});
test('canonicalName: 기구가 다른 목표에는 잇지 않는다', () => {
  assert.equal(core.canonicalName('랫풀다운 (케이블)', ['랫풀다운(머신)'], {}), null);
  assert.equal(core.canonicalName('벤치 프레스 (바벨)', ['벤치프레스(덤벨)'], {}), null);
});

// ============ 11. e1rm ============
test('e1rm 과 성장 종목', () => {
  assert.equal(core.e1rm(60, 5), 70);
  assert.equal(core.e1rm(60, 2), null); assert.equal(core.e1rm(60, 13), null); assert.equal(core.e1rm(0, 5), null);
  const ws = [{ date: '2026-12-14', exercises: [
    mkEx('벤치 프레스 (바벨)', [set(60, 5), set(80, 3)]), mkEx('인클라인 벤치 프레스 (바벨)', [set(100, 5)]), mkEx('벤치프레스(덤벨)', [set(100, 5)]), mkEx('스미스 벤치', [set(100, 5)]),
    mkEx('스쿼트', [set(100, 5)]), mkEx('루마니안 데드리프트', [set(100, 12)]), mkEx('랫풀다운', [set(100, 5)]),
  ] }];
  const b = core.weekBest(ws, '2026-12-14');
  assert.equal(Math.round(b['벤치'] * 10) / 10, 88); // 80 x 3
  assert.equal(Math.round(b['스쿼트'] * 10) / 10, 116.7); assert.equal(b['루마니안'], 140);
  eq(Object.keys(b).sort(), ['루마니안', '벤치', '스쿼트']);
});

// ============ 12. weekScores ============
const W = (monday, g, best, extra) => ({ monday, gauge: g, best: best || {}, ...(extra || {}) });
test('weekScores: 달성률 80% 이상 +1, 50% 미만 -1, 사이는 그대로', () => {
  const s = core.weekScores([
    W('2026-01-05', { '하체': 8, '가슴': 8, '등': 8 }), // 24/30 = 80% +1
    W('2026-01-12', { '하체': 6, '가슴': 6, '등': 6 }), // 60% 0
    W('2026-01-19', { '하체': 4, '가슴': 5, '등': 5 }), // 14/30 < 50% -1
  ]);
  eq(s.map((x) => x.score), [1, 1, 0]); eq(s.map((x) => x.delta), [1, 0, -1]);
});
test('weekScores: 한 부위라도 3 미만이면 -1, 가점 없음, 바닥 0', () => {
  const s = core.weekScores([
    W('2026-01-05', { '하체': 10, '가슴': 10, '등': 10 }),
    W('2026-01-12', { '하체': 10, '가슴': 10, '등': 2 }, { '벤치': 100 }),
    W('2026-01-19', { '하체': 0, '가슴': 10, '등': 10 }),
    W('2026-01-26', { '하체': 0, '가슴': 10, '등': 10 }),
  ]);
  eq(s.map((x) => x.score), [1, 0, 0, 0]); eq(s.map((x) => x.low), [false, true, true, true]);
});
test('weekScores: 성장 보너스(앞 4주 최고보다 크고, 앞 기록이 있을 때만)', () => {
  const full = { '하체': 10, '가슴': 10, '등': 10 };
  const s = core.weekScores([
    W('2026-01-05', full, { '벤치': 100 }), // 앞 기록 없음 +1
    W('2026-01-12', full, { '벤치': 101 }), // 성장 +2
    W('2026-01-19', full, { '벤치': 101 }), // 같다 +1
    W('2026-01-26', full, { '스쿼트': 120 }), // 스쿼트는 앞 기록 없음 +1
    W('2026-02-02', full, { '벤치': 102 }), // 벤치 앞 4주 최고 101 보다 큼 +2
  ]);
  eq(s.map((x) => x.growth), [false, true, false, false, true]);
  eq(s.map((x) => x.score), [1, 3, 4, 5, 7]);
});
test('weekScores: 쉼 주는 그대로, 안 한 주는 과락, 단계 문턱', () => {
  const full = { '하체': 10, '가슴': 10, '등': 10 };
  const s = core.weekScores([W('a', full), W('b', {}, {}, { rest: true }), W('c', {}), W('d', full), W('e', full), W('f', full)]);
  eq(s.map((x) => x.score), [1, 1, 0, 1, 2, 3]);
  eq(s.map((x) => x.level), [2, 2, 1, 2, 2, 3]);
  eq(core.THRESHOLDS, [0, 1, 3, 6, 10, 15]);
  assert.equal(s[5].nextAt, 6);
});

test('volumePreserve: 재계산 오차 5% 초과면 W = V ÷ (S × r) 로 보정(v2.8 자가검증)', () => {
  const v = core.volumePreserve([[60, 12], [90, 3], [80, 7], [80, 5], [70, 6], [70, 6]].map(([kg, reps]) => ({ kg, reps })));
  assert.equal(v.volume, 2790); assert.equal(v.sets, 6); assert.equal(v.reps, 7);
  assert.equal(v.avgKg, 66.4);
  assert.ok(Math.abs(v.errPct) <= 5);
});

test('learnAliases: 괄호만 다른 이름, 남은 짝(같은 부위)만 배우고 없는 종목은 잇지 않는다', () => {
  const goals = ['리버스 펩덱 플라이', '리버스 펩덱 플라이(머신)', 'ISO Lateral Low Row', '랫풀다운', '턱걸이', '딥스'];
  const recs = [
    { date: '2026-11-01', mains: [{ name: '리버스 펩덱 플라이' }, { name: 'ISO Lateral Low Row' }], sets: { '리버스 펩덱 플라이(머신)': [[20, 10]], '아이소 레터럴 로우(머신)': [[30, 10]] } },
    { date: '2026-11-02', mains: [{ name: '랫풀다운' }, { name: '턱걸이' }], sets: { '랫풀다운': [[40, 10]], '딥스': [[0, 10]] } },
  ];
  const a = core.learnAliases(recs, goals);
  assert.equal(a['리버스 펩덱 플라이(머신)'], '리버스 펩덱 플라이');
  assert.equal(a['아이소 레터럴 로우(머신)'], 'ISO Lateral Low Row');
  assert.equal(a['딥스'], undefined);
  assert.equal(a['랫풀다운'], undefined);
});

// ============ 13. 이름, 표기 점검 ============
function listFiles(dir, out) {
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n);
    const st = fs.statSync(f);
    if (st.isDirectory()) { if (['node_modules', 'dist', 'tmp', '.git', 'secrets', 'fixtures'].includes(n)) continue; listFiles(f, out); }
    else out.push(f);
  }
  return out;
}
const repoFiles = () => listFiles(root, []).filter((f) => !/DEV_BRIEF/.test(path.basename(f)) && (/\.(js|html|css|md|json)$/.test(f) || path.basename(f) === '.gitignore'));
test('공개 파일에 금지 글자 없음(가운뎃점, 엠대시, 금지 낱말, 일본어)', () => {
  const kan = String.fromCharCode(0xce78);
  const bad = [];
  for (const f of repoFiles()) {
    const s = fs.readFileSync(f, 'utf8');
    const rel = path.relative(root, f);
    if (s.includes('\u00b7')) bad.push(rel + ': 가운뎃점');
    if (s.includes('\u2014')) bad.push(rel + ': 엠대시');
    if (s.includes(kan)) bad.push(rel + ': 금지 낱말');
    if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)) bad.push(rel + ': 일본어 글자');
  }
  eq(bad, []);
});
test('공개 파일에 실제 DB ID 와 토큰 없음', () => {
  const pre = [['37b1', '085c'], ['c3aa', '4395'], ['5e7b', '88b5']].map((a) => a.join(''));
  const re = new RegExp('(' + pre.join('|') + ')', 'i');
  const tok = /(secret_[A-Za-z0-9]{20,}|ntn_[A-Za-z0-9]{20,}|Bearer [A-Za-z0-9_-]{30,})/;
  // 웹에 게시한 노션 템플릿 페이지 ID 는 공개가 목적이라 허용한다
  const PUBLIC_IDS = ['a22e6a3263da4504b768d5a08cf7daa2'];
  const hex32 = /\b[0-9a-f]{32}\b|\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
  const bad = [];
  for (const f of repoFiles()) {
    const s = fs.readFileSync(f, 'utf8');
    const rel = path.relative(root, f);
    if (re.test(s)) bad.push(rel + ': 실제 DB ID 앞자리');
    if (tok.test(s)) bad.push(rel + ': 토큰 모양');
    for (const m of s.match(hex32) || []) if (!/^0{20}/.test(m) && !PUBLIC_IDS.includes(m.toLowerCase().replace(/-/g, ''))) bad.push(rel + ': ID 모양 ' + m.slice(0, 6));
  }
  eq(bad, []);
});
test('글자 크기는 정한 단계만 쓴다(디자인 규칙)', () => {
  const css = fs.readFileSync(path.join(root, 'www', 'css', 'app.css'), 'utf8');
  const ok = new Set([12, 13, 15, 16, 17, 20, 28]);
  const bad = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => +m[1]).filter((n) => !ok.has(n));
  eq(bad, []);
  assert.ok(!/transition:\s*all/.test(css));
});

// ============ 14. Worker (가짜 노션) ============
const map = JSON.parse(fs.readFileSync(path.join(root, 'server', 'notion_map.example.json'), 'utf8'));
const WP = map.props.workouts, GP = map.props.goals, DP = map.props.daily;
const text = (s) => ({ title: [{ type: 'text', text: { content: s } }] });
let worker = null;
function newEnv(extra) { return { APP_KEY: 'test-key-1', NOTION_TOKEN: 'test-token-1', NOTION_MAP: JSON.stringify(map), RETRY_MS: 1, ...(extra || {}) }; }
async function loadWorker() {
  if (worker) return worker;
  globalThis.WM_CORE = core; globalThis.WM_NT = NT;
  worker = (await import(pathToFileURL(path.join(root, 'server', 'worker.js')).href)).default;
  return worker;
}
async function call(w, env, p, o) {
  o = o || {};
  const headers = { ...(o.key === false ? {} : { 'x-app-key': o.key || env.APP_KEY }), ...(o.body ? { 'Content-Type': 'application/json' } : {}) };
  const res = await w.fetch(new Request('https://wm.test' + p, { method: o.method || 'GET', headers, body: o.body ? JSON.stringify(o.body) : undefined }), env);
  let json = null; try { json = await res.clone().json(); } catch (e) { /* 화면 파일 */ }
  return { status: res.status, json, res };
}
function seedFake() {
  const fake = createFakeNotion(map.dbs);
  for (const g of ['스쿼트', '벤치프레스', '랫풀다운(머신)', '풋살', '케이블 크런치']) fake.addPage(map.dbs.goals, { [GP.title]: text(g) });
  fake.addPage(map.dbs.daily, { [DP.date]: { date: { start: '2026-12-15' } } });
  globalThis.fetch = fake.fetch;
  return fake;
}
const realFetch = globalThis.fetch;
const sampleRec = (over) => {
  const w = { date: '2026-12-15', time: '19:02', title: 't', note: '', hevyUrl: 'https://hevy.com/workout/abc', exercises: [
    mkEx('스쿼트', [set(60, 5), set(100, 5), set(100, 5)]), mkEx('벤치 프레스 (바벨)', [set(60, 5), set(60, 5)]), mkEx('케이블 크런치', [set(10, 15), set(10, 15)]),
  ], cardio: null, futsal: false };
  return { ...core.toDayRecord(w, { goalNames: ['스쿼트', '벤치프레스', '랫풀다운(머신)', '풋살', '케이블 크런치'] }), ...(over || {}) };
};

test('Worker: 앱 사전 이름(src) 기록을 보내고 다시 읽으면 노션 이름 그대로(가짜 노션)', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    const day = { date: '2026-12-16', time: '20:00', title: 't', note: '', hevyUrl: '', cardio: null, futsal: false, exercises: [
      { name: '랫 풀다운 (머신)', src: '랫풀다운(머신)', note: '', sets: [set(36.4, 12), set(40.9, 8)] }, mkEx('케이블 크런치', [set(60, 15)]),
    ] };
    const rec = core.toDayRecord(day, { goalNames: ['스쿼트', '벤치프레스', '랫풀다운(머신)', '풋살', '케이블 크런치'] });
    const r = await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec } });
    assert.equal(r.status, 200); eq(r.json.newGoals, []);
    const post = fake.calls.find((c) => c.method === 'POST' && c.path === '/pages' && c.body.parent.database_id === map.dbs.workouts).body.properties;
    const mainNames = WP.main.map((m) => post[m.name] && post[m.name].select && post[m.name].select.name).filter(Boolean);
    assert.ok(mainNames.includes('랫풀다운(머신)') && !mainNames.includes('랫 풀다운 (머신)'), mainNames.join(','));
    const back = (await call(w, env, '/api/records?from=2026-12-16')).json.records || [];
    const got = back.find((x) => x.date === '2026-12-16');
    assert.ok(got && got.sets['랫풀다운(머신)'], JSON.stringify(back).slice(0, 300));
    const fixed = core.repairSets(got.sets, got.detail, got.mains).sets;
    eq(fixed['랫풀다운(머신)'], [[36.4, 12], [40.9, 8]]);
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 앱 키 없거나 틀리면 401, 설정이 없으면 500', async () => {
  const w = await loadWorker(); const env = newEnv();
  assert.equal((await call(w, env, '/api/health', { key: false })).status, 401);
  assert.equal((await call(w, env, '/api/health', { key: 'wrong' })).status, 401);
  assert.equal((await call(w, env, '/api/goals', { key: 'test-key-1x' })).status, 401);
  assert.equal((await call(w, newEnv({ APP_KEY: '' }), '/api/health', { key: '' })).status, 500);
  const pre = await w.fetch(new Request('https://wm.test/api/save', { method: 'OPTIONS' }), env);
  assert.equal(pre.status, 204);
});
test('Worker: health, goals, 길 없음', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    eq((await call(w, env, '/api/health')).json, { ok: true, notion: true, ai: false });
    eq((await call(w, env, '/api/goals')).json.goals, ['스쿼트', '벤치프레스', '랫풀다운(머신)', '풋살', '케이블 크런치']);
    assert.equal((await call(w, env, '/api/nothing')).status, 404);
    assert.ok(fake.calls.every((c) => c.headers.Authorization === 'Bearer test-token-1' && c.headers['Notion-Version']));
    globalThis.fetch = async () => new Response('{}', { status: 500 });
    eq((await call(w, env, '/api/health')).json, { ok: true, notion: false, ai: false });
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: commit 새 날짜는 POST, 속성 이름표대로', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    const rec = sampleRec();
    const pv = await call(w, env, '/api/save', { method: 'POST', body: { mode: 'preview', record: rec } });
    eq(pv.json, { ok: true, exists: false, pageUrl: '', diffs: [] });
    const r = await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec } });
    assert.equal(r.status, 200); assert.equal(r.json.created, true); eq(r.json.newGoals, []);
    const post = fake.calls.filter((c) => c.method === 'POST' && c.path === '/pages' && c.body.parent.database_id === map.dbs.workouts);
    assert.equal(post.length, 1);
    const p = post[0].body.properties;
    assert.equal(p[WP.title].title[0].text.content, 'WO 2026-12-15');
    assert.equal(p[WP.date].date.start, '2026-12-15T19:02:00+09:00');
    eq(p[WP.status], { status: { name: 'Done' } });
    assert.equal(p[WP.main[0].name].select.name, '스쿼트');
    assert.equal(p[WP.main[0].kg].number, rec.mains[0].kg); assert.equal(p[WP.main[0].sets].number, 3); assert.equal(p[WP.main[0].reps].number, 5);
    assert.equal(p[WP.main[1].name].select.name, rec.mains[1].name);
    assert.ok(!(WP.main[4].name in p)); // 없는 메인은 만들 때 넣지 않는다
    eq(p[WP.parts].multi_select.map((x) => x.name), rec.parts);
    eq(p[WP.types].multi_select.map((x) => x.name), ['근력']);
    assert.equal(p[WP.abs].number, 30);
    assert.equal(p[WP.detail].rich_text.map((x) => x.text.content).join(''), rec.detail);
    assert.equal(p[WP.goals].relation.length, rec.mains.filter((m) => ['스쿼트', '벤치프레스', '케이블 크런치'].includes(m.name)).length);
    assert.equal(p[WP.daily].relation.length, 1); // 그날 Daily Task 행
    assert.ok(!(WP.cardioMin in p));
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 있는 날은 PATCH, 쓰지 않는 메인은 비운다', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    const rec = sampleRec();
    assert.equal(rec.mains.length, 3); // 스쿼트, 벤치프레스, 케이블 크런치(복근도 메인)
    await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec } });
    const rec2 = { ...rec, mains: rec.mains.slice(0, 1) };
    const r = await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec2 } });
    assert.equal(r.json.created, false);
    const patch = fake.calls.filter((c) => c.method === 'PATCH');
    assert.equal(patch.length, 1);
    const p = patch[0].body.properties;
    eq(p[WP.main[1].name], { select: null }); eq(p[WP.main[1].kg], { number: null }); eq(p[WP.main[4].name], { select: null });
    assert.equal(p[WP.main[0].name].select.name, '스쿼트');
    assert.equal(fake.calls.filter((c) => c.method === 'POST' && c.path === '/pages' && c.body.parent.database_id === map.dbs.workouts).length, 1); // 두 번째는 새 행이 아니다
    const rows = [...fake.pages.values()].filter((x) => x.parent.database_id === map.dbs.workouts);
    assert.equal(rows.length, 1);
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 세부 기록이 2,000자를 넘으면 조각으로', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    const rec = sampleRec({ detail: '가'.repeat(4500) });
    await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec } });
    const body = fake.calls.find((c) => c.method === 'POST' && c.body.parent && c.body.parent.database_id === map.dbs.workouts).body;
    const parts = body.properties[WP.detail].rich_text;
    eq(parts.map((x) => x.text.content.length), [2000, 2000, 500]);
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 없는 운동 목표는 새로 만들고 잇는다(목표 중량 규칙)', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    const rec = sampleRec({ mains: [
      { name: '체스트 프레스(머신)', kg: 40, sets: 4, reps: 10 }, { name: '불가리안 스플릿 스쿼트', kg: 20, sets: 3, reps: 8 }, { name: '턱걸이', kg: null, sets: 3, reps: 9 }, { name: '풋살', kg: null, sets: null, reps: null }, { name: '스쿼트', kg: 80, sets: 3, reps: 5 },
    ] });
    const r = await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec } });
    eq(r.json.newGoals, ['체스트 프레스(머신)', '불가리안 스플릿 스쿼트', '턱걸이']);
    const goalPosts = fake.calls.filter((c) => c.method === 'POST' && c.path === '/pages' && c.body.parent.database_id === map.dbs.goals).map((c) => c.body.properties);
    assert.equal(goalPosts.length, 3);
    const [a, b, c] = goalPosts;
    assert.equal(a[GP.title].title[0].text.content, '체스트 프레스(머신)'); assert.equal(a[GP.weight].number, 42.5); assert.equal(a[GP.sets].number, 4); assert.equal(a[GP.reps].number, 10);
    assert.equal(b[GP.weight].number, 25); // 하체 복합 +5
    assert.ok(!(GP.weight in c)); assert.equal(c[GP.reps].number, 11); // 맨몸은 무게 없이 횟수 +2
    eq(a[GP.unit], { select: { name: 'volume' } }); eq(a[GP.session], { select: { name: 'Unassigned' } });
    const today = core.todayKST();
    assert.equal(a[GP.date].date.start, today); assert.equal(a[GP.memo].rich_text[0].text.content, '운동멱살 자동 등록 ' + today);
    const row = [...fake.pages.values()].find((x) => x.parent.database_id === map.dbs.workouts);
    assert.equal(row.properties[WP.goals].relation.length, 5); // 새 3개 + 풋살 + 스쿼트
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: preview 차이 표, 고친 뒤에는 차이 없음', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    const rec = sampleRec();
    await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: rec } });
    const same = await call(w, env, '/api/save', { method: 'POST', body: { mode: 'preview', record: rec } });
    assert.equal(same.json.exists, true); eq(same.json.diffs, []); assert.ok(same.json.pageUrl.startsWith('https://'));
    const changed = { ...rec, detail: rec.detail.replace('100kg×5 / 100kg×5', '100kg×5 / 105kg×5'), mains: rec.mains.map((m, i) => (i === 0 ? { ...m, kg: 80 } : m)), parts: ['하체'] };
    const d = (await call(w, env, '/api/save', { method: 'POST', body: { mode: 'preview', record: changed } })).json.diffs;
    const fields = d.map((x) => x.field);
    assert.ok(fields.includes('메인 1 무게'), fields.join('|'));
    assert.ok(fields.includes('부위'));
    const sd = d.find((x) => x.field.startsWith('세트: 스쿼트'));
    assert.ok(sd && sd.notion.includes('100kg×5') && sd.app.includes('105kg×5'));
    assert.ok(d.every((x) => 'notion' in x && 'app' in x));
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: records 는 세부 기록을 세트로 풀어 준다, 날짜 범위', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: sampleRec() } });
    await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: sampleRec({ date: '2026-12-10', time: '07:00' }) } });
    const all = (await call(w, env, '/api/records?from=2026-01-01')).json.records;
    eq(all.map((r) => r.date), ['2026-12-10', '2026-12-15']);
    const r = all[1];
    assert.equal(r.time, '19:02');
    eq(r.sets['스쿼트'], [[60, 5], [100, 5], [100, 5]]);
    assert.equal(r.mains[0].name, '스쿼트'); eq(r.types, ['근력']); assert.equal(r.abs, 30);
    eq((await call(w, env, '/api/records?from=2026-12-11&to=2026-12-15')).json.records.map((x) => x.date), ['2026-12-15']);
    assert.equal((await call(w, env, '/api/records?from=bad')).status, 400);
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 하루 경계는 한국 시각 00:00', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    await call(w, env, '/api/save', { method: 'POST', body: { mode: 'commit', record: sampleRec({ date: '2026-12-15', time: '00:00' }) } });
    assert.equal((await call(w, env, '/api/save', { method: 'POST', body: { mode: 'preview', record: sampleRec({ date: '2026-12-15', time: '23:59' }) } })).json.exists, true);
    assert.equal((await call(w, env, '/api/save', { method: 'POST', body: { mode: 'preview', record: sampleRec({ date: '2026-12-14', time: '23:59' }) } })).json.exists, false);
    const q = fake.calls.find((c) => c.path.endsWith('/query') && c.body.filter && c.body.filter.and && c.body.filter.and[0].date.on_or_after.startsWith('2026-12-14'));
    assert.equal(q.body.filter.and[0].date.on_or_after, '2026-12-14T00:00:00+09:00');
    assert.equal(q.body.filter.and[1].date.before, '2026-12-15T00:00:00+09:00');
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 노션 429 는 1초 쉬고 2번까지 다시', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = seedFake();
  try {
    fake.state.rateLimit = 2;
    assert.equal((await call(w, env, '/api/goals')).status, 200);
    fake.state.rateLimit = 3;
    assert.equal((await call(w, env, '/api/goals')).status, 502);
    fake.state.rateLimit = 0; fake.state.failAll = 1;
    const r = await call(w, env, '/api/goals');
    assert.equal(r.status, 502); assert.ok(!JSON.stringify(r.json).includes('test-token'));
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 잘못된 save 요청', async () => {
  const w = await loadWorker(); const env = newEnv(); seedFake();
  try {
    const s = (body) => call(w, env, '/api/save', { method: 'POST', body }).then((r) => r.status);
    assert.equal(await s({ mode: 'x', record: sampleRec() }), 400);
    assert.equal(await s({ mode: 'commit' }), 400);
    assert.equal(await s({ mode: 'commit', record: sampleRec({ date: '12/15' }) }), 400);
    assert.equal(await s({ mode: 'commit', record: sampleRec({ mains: new Array(6).fill({ name: 'a' }) }) }), 400);
    assert.equal((await call(w, newEnv({ NOTION_MAP: '{}' }), '/api/goals')).status, 500);
  } finally { globalThis.fetch = realFetch; }
});

// ============ 14-2. 노션으로 연결 (0.8.0) ============
const linkEnv = (extra) => newEnv({ NOTION_CLIENT_ID: 'cid', NOTION_CLIENT_SECRET: 'csec', NOTION_STATE_KEY: 'state-key-for-test', OWNER_NOTION_ID: '1111-owner', NOTION_OPEN_AT: '2026-01-01T00:00:00+09:00', ...(extra || {}) });
// 노션 OAuth 흉내: token, revoke
function fakeOauth(userId, over) {
  const calls = [];
  globalThis.fetch = async (u, init) => {
    const what = String(u).split('/oauth/')[1]; calls.push({ what, body: JSON.parse(init.body), auth: init.headers.Authorization });
    if (what === 'token') return new Response(JSON.stringify({ access_token: 'tok_'.padEnd(30, 'a'), refresh_token: 'ref_'.padEnd(30, 'b'), workspace_name: '내 노션', owner: { type: 'user', user: { object: 'user', id: userId } }, ...(over || {}) }), { status: over && over.error ? 400 : 200 });
    return new Response('{}', { status: 200 });
  };
  return calls;
}
const get = (w, env, p) => w.fetch(new Request('https://wm.test' + p), env);
async function login(w, env, m, user, q) {
  const kp = await NT.box.pair(crypto.subtle);
  const s = await get(w, env, '/notion/start?k=' + kp.pub + '&m=' + m + (q || ''));
  const loc = new URL(s.headers.get('location')), calls = fakeOauth(user);
  const r = await get(w, env, '/notion/callback?code=c1&state=' + encodeURIComponent(loc.searchParams.get('state')));
  const text = r.status === 200 ? await r.text() : '', back = r.headers.get('location') || '';
  const blob = (/[?&]d=([A-Za-z0-9_.-]+)/.exec(back) || /var d="([A-Za-z0-9_.-]+)"/.exec(text) || [])[1] || '';
  return { kp, start: s, loc, calls, r, text, back, blob, open: () => NT.box.open(crypto.subtle, kp.jwk, blob) };
}
test('노션 연결: 잠근 값은 짝 열쇠로만 풀린다', async () => {
  const a = await NT.box.pair(crypto.subtle), b = await NT.box.pair(crypto.subtle);
  assert.match(a.pub, /^[A-Za-z0-9_-]{87}$/);
  const blob = await NT.box.seal(crypto, a.pub, { token: '값', n: 1 });
  assert.match(blob, /^[A-Za-z0-9_.-]+$/);
  eq(await NT.box.open(crypto.subtle, a.jwk, blob), { token: '값', n: 1 });
  await assert.rejects(NT.box.open(crypto.subtle, b.jwk, blob));
});
test('노션 연결: start 는 노션 허용 화면으로 보내고, 틀린 요청은 막는다', async () => {
  const w = await loadWorker();
  try {
    const x = await login(w, linkEnv(), 'web', 'someone');
    assert.equal(x.start.status, 302); assert.equal(x.loc.origin + x.loc.pathname, 'https://api.notion.com/v1/oauth/authorize');
    assert.equal(x.loc.searchParams.get('redirect_uri'), 'https://wm.test/notion/callback'); assert.equal(x.loc.searchParams.get('owner'), 'user');
    assert.equal((await get(w, linkEnv(), '/notion/start?k=short&m=web')).status, 400);
    assert.equal((await get(w, linkEnv(), '/notion/start?k=' + x.kp.pub + '&m=evil')).status, 400);
    assert.equal((await get(w, newEnv(), '/notion/start?k=' + x.kp.pub + '&m=web')).status, 503);
  } finally { globalThis.fetch = realFetch; }
});
test('노션 연결: 다른 사람은 자기 토큰을, 운영자는 연결 키를 받는다', async () => {
  const w = await loadWorker(), env = linkEnv();
  try {
    const u = await login(w, env, 'web', 'someone'), p = await u.open();
    assert.equal(p.kind, 'token'); assert.match(p.token, /^tok_/); assert.equal(p.ws, '내 노션'); assert.equal(p.key, undefined);
    assert.ok(!u.text.includes('tok_') && !u.text.includes('ref_')); // 화면에 토큰이 그대로 나오지 않는다
    eq(u.calls.map((c) => c.what), ['token']); assert.equal(u.calls[0].body.redirect_uri, 'https://wm.test/notion/callback');
    const o = await login(w, env, 'app', '1111owner'), q = await o.open(); // 대시가 있든 없든 같은 사람
    eq(q, { kind: 'key', key: env.APP_KEY }); eq(o.calls.map((c) => c.what), ['token', 'revoke']);
    assert.ok(o.back.startsWith('kr.turtlelee.tobeworkout://notion?d=')); assert.ok(!o.back.includes(env.APP_KEY));
    assert.equal((await (await login(w, env, 'web', '1111-owner', '&as=me')).open()).kind, 'token');
    const g = await login(w, linkEnv({ OWNER_NOTION_ID: undefined }), 'web', 'someone');
    assert.equal((await g.open()).kind, 'token'); // 운영자 id 설정이 없으면 아무도 운영자가 아니다
    const n = await login(w, linkEnv({ OWNER_NOTION_ID: undefined }), 'web', undefined);
    assert.equal((await n.open()).kind, 'token'); // 사용자 id 를 못 받아도 운영자로 보지 않는다
  } finally { globalThis.fetch = realFetch; }
});
test('노션 연결: 여는 날 전에는 운영자만, 받은 토큰은 바로 없앤다', async () => {
  const w = await loadWorker(), env = linkEnv({ NOTION_OPEN_AT: '2099-01-01T00:00:00+09:00' });
  try {
    const u = await login(w, env, 'app', 'someone');
    assert.equal(u.back, 'kr.turtlelee.tobeworkout://notion?e=wait'); eq(u.calls.map((c) => c.what), ['token', 'revoke']);
    const v = await login(w, env, 'web', 'someone'); assert.equal(v.blob, ''); assert.match(v.text, /12월 29일에 열려요/);
    assert.equal((await (await login(w, env, 'web', '1111-owner')).open()).kind, 'key');
  } finally { globalThis.fetch = realFetch; }
});
test('노션 연결: 고친 state, 지난 state, 취소, 실패', async () => {
  const w = await loadWorker(), env = linkEnv();
  try {
    const x = await login(w, env, 'app', 'someone'), st = x.loc.searchParams.get('state');
    const [p, sig] = st.split('.'), o = JSON.parse(Buffer.from(p, 'base64url').toString());
    const forged = Buffer.from(JSON.stringify({ ...o, m: 'web' })).toString('base64url') + '.' + sig;
    assert.equal((await get(w, env, '/notion/callback?code=c&state=' + forged)).status, 400);
    assert.equal((await get(w, linkEnv({ NOTION_STATE_KEY: 'other' }), '/notion/callback?code=c&state=' + st)).status, 400);
    const now = Date.now; Date.now = () => now() + 30 * 60e3;
    try { assert.equal((await get(w, env, '/notion/callback?code=c&state=' + st)).status, 400); } finally { Date.now = now; }
    assert.equal((await get(w, env, '/notion/callback?error=access_denied&state=' + st)).headers.get('location'), 'kr.turtlelee.tobeworkout://notion?e=cancel');
    fakeOauth('someone', { access_token: undefined, error: 'invalid_grant' });
    assert.equal((await get(w, env, '/notion/callback?code=bad&state=' + st)).headers.get('location'), 'kr.turtlelee.tobeworkout://notion?e=fail');
  } finally { globalThis.fetch = realFetch; }
});
test('노션 연결: 웹 중계는 우리 화면에서 온 정한 길만 넘긴다', async () => {
  const w = await loadWorker(), env = linkEnv(), seen = [];
  globalThis.fetch = async (u, init) => { seen.push([init.method, u, init.headers.Authorization]); return new Response('{"ok":1}', { status: 200 }); };
  const px = (b, h) => w.fetch(new Request('https://wm.test/notion/proxy', { method: 'POST', headers: { origin: 'https://wm.test', 'x-notion-token': 'tok_'.padEnd(30, 'a'), ...(h || {}) }, body: JSON.stringify(b) }), env).then((r) => r.status);
  const id = '0'.repeat(32);
  try {
    assert.equal(await px({ method: 'POST', path: '/databases/' + id + '/query', body: {} }), 200);
    assert.equal(await px({ method: 'PATCH', path: '/pages/' + id, body: {} }), 200);
    assert.equal(seen.length, 2); assert.equal(seen[0][1], 'https://api.notion.com/v1/databases/' + id + '/query');
    assert.equal(await px({ method: 'POST', path: '/search', body: {} }, { origin: 'https://evil.test' }), 403);
    for (const b of [{ method: 'DELETE', path: '/blocks/' + id }, { method: 'GET', path: '/users' }, { method: 'POST', path: '/search/../users' }, { method: 'GET', path: '@evil.test/' }]) assert.equal(await px(b), 400, b.path);
    assert.equal(await px({ method: 'POST', path: '/search' }, { 'x-notion-token': 'x' }), 400);
    assert.equal(seen.length, 2);
  } finally { globalThis.fetch = realFetch; }
});
// 사용자 표: 앱이 만든 표에 쓰고 다시 읽는다
const goNotion = (fake) => async (env, method, p, body) => { const r = await fake.fetch('https://api.notion.com/v1' + p, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: {} }); const j = await r.json(); if (!r.ok) throw new Error(r.status + ' ' + j.message); return j; };
test('사용자 표: 만들고, 알아보고, 쓰고, 다시 읽으면 같다', async () => {
  const fake = createFakeNotion({}), call2 = goNotion(fake), nt = NT.create(core, call2, (s, m) => new Error(m));
  const d = NT.mapDb(await call2(null, 'POST', '/databases', NT.newDb('top-1'))), w = d.map.props.workouts;
  assert.equal(d.name, '운동 기록'); assert.equal(d.score, 10); assert.equal(w.title, '이름'); assert.equal(w.detail, '세부 기록');
  eq(Object.keys(NT.newDb('x').properties).sort(), core.NOTION_CSV_HEAD.slice().sort()); // 템플릿, CSV 와 같은 속성
  const day = { date: '2026-12-22', time: '', title: '', note: '허리 조심\n컨디션 좋음', hevyUrl: '', futsal: false, cardio: { min: 20, sec: 0, km: 3.2, steps: 0 }, exercises: [mkEx('스쿼트 (바벨)', [set(60, 5), set(100, 5)]), mkEx('풀 업', [set(null, 10), set(null, 8)])] };
  const rec = { ...core.toDayRecord(day, { goalNames: [] }), exercises: day.exercises };
  assert.equal((await nt.save({}, d.map, { mode: 'preview', record: rec })).exists, false);
  const c = await nt.save({}, d.map, { mode: 'commit', record: rec }); assert.equal(c.created, true); eq(c.newGoals, []);
  const page = [...fake.pages.values()][0], p = page.properties, txt = (k) => p[k].rich_text.map((t) => t.plain_text).join('');
  assert.equal(p['이름'].title[0].plain_text, '12월 22일 운동'); assert.equal(p['날짜'].date.start, '2026-12-22');
  assert.equal(p['세트 수'].number, 4); assert.equal(p['볼륨(kg)'].number, 800); assert.equal(p['유산소(km)'].number, 3.2);
  assert.equal(txt('메모'), '허리 조심\n컨디션 좋음'); assert.ok(!/◦|허리/.test(txt('세부 기록'))); assert.match(txt('종목'), /스쿼트/);
  eq((await nt.save({}, d.map, { mode: 'preview', record: rec })).diffs, []);
  const back = (await nt.records({}, d.map, '2026-12-01', ''))[0];
  assert.equal(back.memo, '허리 조심\n컨디션 좋음'); eq(Object.values(back.sets).map((s) => s.map(([k, r]) => [k || 0, r])), [[[60, 5], [100, 5]], [[0, 10], [0, 8]]]); eq(back.cardio, { min: 20, km: 3.2 });
  // 노션에서 바꾼 제목은 지킨다
  p['이름'] = { type: 'title', title: [{ plain_text: '내 제목' }] };
  await nt.save({}, d.map, { mode: 'commit', record: { ...rec, note: '' } });
  assert.equal(p['이름'].title[0].plain_text, '내 제목'); assert.equal(p['메모'].rich_text.length, 0);
  // 지우기, 되살리기
  const gone = await nt.remove({}, d.map, '2026-12-22'); assert.equal(gone.length, 1); eq(await nt.records({}, d.map, '', ''), []);
  await nt.restore({}, gone); assert.equal((await nt.records({}, d.map, '', '')).length, 1);
});
test('사용자 표: 끊었다 다시 연결하면 전에 쓰던 표를 번호로 먼저 찾는다', () => {
  const s = fs.readFileSync(path.join(root, 'www', 'js', 'my.js'), 'utf8'), l = fs.readFileSync(path.join(root, 'www', 'js', 'link.js'), 'utf8');
  assert.ok(s.indexOf('WM.link.getDb(tok, last)') > 0 && s.indexOf('WM.link.getDb(tok, last)') < s.indexOf('WM.link.makeDb(tok)'));
  assert.match(l, /findDbs, getDb, makeDb/);
});
test('사용자 표: 다른 표(식단, 할 일)는 운동 기록 표로 보지 않는다', () => {
  const db = (o) => ({ id: 'x', title: [], properties: Object.fromEntries(Object.entries(o).map(([k, type]) => [k, { type }])) });
  assert.equal(NT.mapDb(db({ 이름: 'title', 날짜: 'date', 칼로리: 'number', 메모: 'rich_text' })), null);
  assert.equal(NT.mapDb(db({ 이름: 'title', 날짜: 'date', '세부 기록': 'rich_text' })), null);
  const m = NT.mapDb(db({ 제목: 'title', 날짜: 'date', '세부 기록': 'rich_text', 부위: 'multi_select' }));
  assert.equal(m.map.props.workouts.title, '제목'); assert.equal(m.map.props.workouts.memo, undefined);
});

// ============ 15. build 와 dist/worker.js ============
test('build: dist/worker.js 를 만들고 GET / 이 index.html 을 준다', async () => {
  const r = build(root);
  assert.ok(fs.existsSync(r.file)); assert.ok(r.assets.includes('/index.html') && r.assets.includes('/js/core.js') && r.assets.includes('/js/app.js') && r.assets.includes('/css/app.css'));
  for (const f of ['exdb', 'nt', 'link', 'rec', 'cal', 'my', 'native']) assert.ok(r.assets.includes('/js/' + f + '.js'), f);
  const mod = (await import(pathToFileURL(r.file).href + '?t=' + Date.now())).default;
  const env = newEnv();
  const home = await mod.fetch(new Request('https://wm.test/'), env);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/); assert.equal(home.headers.get('cache-control'), 'no-store');
  const html = await home.text();
  assert.equal(html, fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8'));
  const js = await mod.fetch(new Request('https://wm.test/js/core.js'), env);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal(await js.text(), fs.readFileSync(path.join(root, 'www', 'js', 'core.js'), 'utf8'));
  assert.match((await mod.fetch(new Request('https://wm.test/css/app.css'), env)).headers.get('content-type'), /text\/css/);
  assert.equal((await mod.fetch(new Request('https://wm.test/nope.js'), env)).status, 404);
  assert.equal((await mod.fetch(new Request('https://wm.test/api/health'), env)).status, 401);
  // dist 안의 core 로 세부 기록을 푼다
  const fake = seedFake();
  try {
    await mod.fetch(new Request('https://wm.test/api/save', { method: 'POST', headers: { 'x-app-key': 'test-key-1', 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'commit', record: sampleRec() }) }), env);
    const rec = await (await mod.fetch(new Request('https://wm.test/api/records?from=2026-12-01', { headers: { 'x-app-key': 'test-key-1' } }), env)).json();
    eq(rec.records[0].sets['스쿼트'], [[60, 5], [100, 5], [100, 5]]);
  } finally { globalThis.fetch = realFetch; }
});
test('build: dist/worker.js 에 실제 DB ID, 토큰이 없다', () => {
  const s = fs.readFileSync(path.join(root, 'dist', 'worker.js'), 'utf8');
  assert.ok(!/secret_[A-Za-z0-9]{20,}|ntn_[A-Za-z0-9]{20,}/.test(s));
  const re = new RegExp([['37b1', '085c'], ['c3aa', '4395'], ['5e7b', '88b5']].map((a) => a.join('')).join('|'), 'i');
  assert.ok(!re.test(s));
});

// ============ 16. 비공개 시험 (실제 자료) ============
const priv = (name, fn) => test('비공개: ' + name, fn, { skip: !hasPrivate });
let rowsCache = null;
const priv_load = () => {
  if (rowsCache) return rowsCache;
  rowsCache = {
    rows: JSON.parse(fs.readFileSync(path.join(PRIVATE, 'notion_rows.json'), 'utf8')),
    expected: JSON.parse(fs.readFileSync(path.join(PRIVATE, 'expected.json'), 'utf8')),
    goals: JSON.parse(fs.readFileSync(path.join(PRIVATE, 'goals.json'), 'utf8')),
  };
  return rowsCache;
};
const privInfo = { weeks: '', scores: '' };
// 비공개 행의 속성 이름은 비공개 이름표(secrets/notion_map.json)에서 읽는다. 공개 파일에 실제 속성 이름을 적지 않는다
const privKeys = (() => {
  try { const m = JSON.parse(fs.readFileSync(path.join(root, 'secrets', 'notion_map.json'), 'utf8')).props.workouts; return { date: m.date, detail: m.detail }; }
  catch (e) { return { date: 'date', detail: 'detail' }; }
})();
priv('세부 기록 81행이 expected.parsed 와 같다', () => {
  const { rows, expected } = priv_load();
  assert.equal(rows.length, 81); assert.equal(expected.parsed.length, 81);
  const bad = [];
  rows.forEach((r, i) => {
    const got = core.parseDetail(r[privKeys.detail] || '');
    if (JSON.stringify(got) !== JSON.stringify(expected.parsed[i].sets) || core.kstDate(r[privKeys.date]) !== expected.parsed[i].date) bad.push(expected.parsed[i].date);
  });
  eq(bad, []);
});
const privWorkouts = () => priv_load().rows.map((r) => ({ date: core.kstDate(r[privKeys.date]), exercises: Object.entries(core.parseDetail(r[privKeys.detail] || '')).map(([name, sets]) => ({ name, sets })) }));
priv('주별 weekGauge 가 expected.weeks 와 같다(모든 부위)', () => {
  const { expected } = priv_load();
  const ws = privWorkouts();
  let ok = 0; const bad = [];
  for (const w of expected.weeks) {
    const g = core.weekGauge(ws, w.monday);
    const keys = new Set([...Object.keys(g), ...Object.keys(w.gauge)]);
    let same = true;
    for (const k of keys) if ((g[k] || 0) !== (w.gauge[k] || 0)) { same = false; bad.push(w.monday + ' ' + k + ' ' + (g[k] || 0) + ' != ' + (w.gauge[k] || 0)); }
    if (same) ok++;
  }
  privInfo.weeks = ok + '/' + expected.weeks.length;
  eq(bad, []);
});
priv('9/28~12/7 11주 점수 1,0,0,1,2,4,6,5,4,3,5', () => {
  const { expected } = priv_load();
  const mondays = expected.weeks.slice(0, 11).map((w) => w.monday);
  assert.equal(mondays[0], '2026-09-28'); assert.equal(mondays[10], '2026-12-07');
  const sc = core.weekScores(core.buildWeeks(privWorkouts(), mondays)).map((x) => x.score);
  privInfo.scores = sc.join(',');
  eq(sc, [1, 0, 0, 1, 2, 4, 6, 5, 4, 3, 5]);
  eq(sc, expected.scores_0928_1207);
});
priv('goals.json 으로 canonicalName 실제 예', () => {
  const { goals } = priv_load();
  const names = goals.map((g) => g['운동명']);
  const c = (n) => core.canonicalName(n, names, {});
  const expectIf = (hevy, want) => { if (names.includes(want)) assert.equal(c(hevy), want, hevy); };
  expectIf('랫풀다운 (머신)', '랫풀다운(머신)');
  expectIf('벤치 프레스 (바벨)', '벤치프레스');
  expectIf('인클라인 벤치 프레스 (스미스 머신)', '인클라인벤치프레스');
  expectIf('스쿼트 (바벨)', '스쿼트');
  expectIf('벤치 프레스 (덤벨)', '벤치프레스(덤벨)');
  expectIf('루마니안 데드리프트 (바벨)', '루마니안 데드리프트');
  expectIf('레그 프레스 (머신)', '레그 프레스');
  assert.equal(c('존재하지 않는 운동 (바벨)'), null);
  assert.ok(names.includes(c('랫풀다운 (머신)')));
});
priv('notion_rows 의 메인 운동 이름이 goals 와 글자 그대로 맞는 비율', () => {
  const { rows, goals } = priv_load();
  const names = new Set(goals.map((g) => g['운동명']));
  let n = 0, hit = 0;
  for (const r of rows) for (let i = 1; i <= 5; i++) { const m = r['메인 운동 ' + i]; if (m) { n++; if (names.has(m)) hit++; } }
  assert.ok(n > 50); assert.ok(hit / n > 0.8, hit + '/' + n);
});

// ============ 옛 세부 기록, 메인 숫자, 같은 날 합치기 (2026-12-17) ============
test('parseLegacyDetail: 옛 모양 여러 가지', () => {
  const L = core.parseLegacyDetail;
  eq(L('[벤치프레스] 60×10, 60×9\n[인클라인(스미스)] 70×3, 60×10'), { '벤치프레스': [[60, 10], [60, 9]], '인클라인(스미스)': [[70, 3], [60, 10]] });
  eq(L('벤치프레스 50kg: 10/10/6 (3세트)\n유산소(러닝) 6분40초, 1km'), { '벤치프레스': [[50, 10], [50, 10], [50, 6]] });
  eq(L('벤치프레스 70kg 7/6/3, 65kg 3/4(보조 세트). 인클라인 체스트 25kg 10/5, 22.5kg 6(보조 세트). 컨디션 좋음'), { '벤치프레스': [[70, 7], [70, 6], [70, 3], [65, 3], [65, 4]], '인클라인 체스트': [[25, 10], [25, 5], [22.5, 6]] });
  eq(L('러닝 1km 5분 45초 / 벤치프레스 70kg×3세트 (5,5,4)'), { '벤치프레스': [[70, 5], [70, 5], [70, 4]] });
  eq(L('Pull Up: 13/6/4회 (0kg) | Lat Pulldown(Cable): 10/6/7회 (50kg), 세트간 휴식 약 1분'), { 'Pull Up': [[0, 13], [0, 6], [0, 4]], 'Lat Pulldown(Cable)': [[50, 10], [50, 6], [50, 7]] });
  eq(L('턱걸이(메인1): 13회, 5회, 4회 (3세트, 평균 7회)\n딥스: 11회, 8회 (2세트)'), { '턱걸이': [[0, 13], [0, 5], [0, 4]], '딥스': [[0, 11], [0, 8]] });
  eq(L('[메인1 스쿼트\u00b7하체] 60×8 / 60×7 → 총Vol 900 (2세트\u00b715회 → 2세트×8회)'), { '스쿼트': [[60, 8], [60, 7]] });
  eq(L('[벤치프레스(바벨)] 워밍업 빈봉×15 → 60×5, 80×4 (2세트, 볼륨 620)'), { '벤치프레스(바벨)': [[60, 5], [80, 4]] });
  eq(L('[스쿼트(바벨) 2세트] 60×3 / 90×5 (총볼륨 630kg, 평균 75kg×4회). [유산소] 1km. 출처: hevy.com/workout/x'), { '스쿼트(바벨)': [[60, 3], [90, 5]] });
  eq(L('[벤치 프레스(바벨)]\n- 70kg×5 / 70kg×4\n\n- 원본 링크: https://hevy.com/workout/x'), { '벤치 프레스(바벨)': [[70, 5], [70, 4]] });
  eq(L('75×5, 70×4', '벤치프레스'), { '벤치프레스': [[75, 5], [70, 4]] });
});
test('parseLegacyDetail: 풋살, 걸음, 날짜 줄은 세트로 읽지 않는다', () => {
  const L = core.parseLegacyDetail;
  eq(L('• 풋살 5,500보\n• 거리 약 4.0km (보폭 0.72m 기준 추정)\n• 발가락 다침(12/12 진단) 이후 운동 중단'), {});
  eq(L('• 걸음수 합계: 11월 18일 10,115보 + 19일 1,269보\n• 거리 약 8.2km: 11,384보 × 보폭 0.72m'), {});
  eq(L('천국의 계단 3분 25초 100m'), {});
  eq(L('워밍업 빈봉 12번'), {});
});
test('parseDetailAll: 지금 모양 먼저, 없으면 옛 모양, 그다음 메인 숫자', () => {
  const A = core.parseDetailAll;
  assert.equal(A('• 레그컴: 13.6kg × 15 / 13 / 11회', []).from, 'detail');
  assert.equal(A('[벤치프레스] 60×10, 60×9', []).from, 'legacy');
  const m = A('', [{ name: '스쿼트', kg: 80, sets: 3, reps: 4.6 }, { name: '풋살', kg: null, sets: null, reps: null }, { name: '턱걸이', kg: 1, sets: 2, reps: 6 }]);
  assert.equal(m.from, 'mains');
  eq(m.sets, { '스쿼트': [[80, 5], [80, 5], [80, 5]], '턱걸이': [[0, 6], [0, 6]] });
  eq(A('풋살 7km', [{ name: '풋살' }]), { sets: {}, from: '' });
});
test('mergeDayRecords: 같은 날 헬스장 + 풋살, 완료 + 휴식을 하나로', () => {
  const r = core.mergeDayRecords([
    { date: '2026-06-03', status: '완료', sets: { '턱걸이': [[0, 12]] }, parts: ['등'], types: ['근력'], cardio: { min: null, km: null }, detail: 'a', from: 'legacy', pageUrl: 'p1' },
    { date: '2026-06-03', status: '완료', sets: {}, parts: [], types: ['풋살'], cardio: { min: 87, km: 7.5 }, detail: 'b', from: '', pageUrl: 'p2' },
    { date: '2026-06-01', status: '휴식', sets: {}, parts: [], types: [], cardio: {}, detail: '', from: '', pageUrl: 'p3' },
    { date: '2026-06-01', status: '완료', sets: { '스쿼트': [[60, 8]] }, parts: ['하체'], types: ['근력'], cardio: {}, detail: 'c', from: 'detail', pageUrl: 'p4' },
  ]);
  assert.equal(r.length, 2);
  assert.equal(r[0].date, '2026-06-01'); assert.equal(r[0].status, '완료'); assert.equal(r[0].pageUrl, 'p4'); eq(r[0].sets, { '스쿼트': [[60, 8]] });
  eq(r[1].types, ['근력', '풋살']); assert.equal(r[1].cardio.km, 7.5); eq(r[1].sets, { '턱걸이': [[0, 12]] }); assert.equal(r[1].rows, 2);
});
test('build: 캐릭터 그림(webp)을 바이트 그대로 보낸다', async () => {
  const r = build(root);
  for (const s of ['m', 'f']) for (const c of ['t', 'w']) for (let i = 1; i <= 6; i++) assert.ok(r.assets.includes('/img/char/' + s + i + c + '.webp'), s + i + c);
  assert.ok(r.assets.includes('/privacy.html'), '처리방침');
  const src = fs.readFileSync(r.file, 'utf8');
  const tmp = path.join(root, 'dist', 'worker_test_img.mjs');
  fs.writeFileSync(tmp, src);
  const mod = (await import(pathToFileURL(tmp).href + '?t=' + Date.now())).default;
  const res = await mod.fetch(new Request('https://wm.test/img/char/m3t.webp'), {});
  assert.equal(res.status, 200); assert.equal(res.headers.get('content-type'), 'image/webp');
  const got = Buffer.from(await res.arrayBuffer());
  assert.ok(got.equals(fs.readFileSync(path.join(root, 'www', 'img', 'char', 'm3t.webp'))));
  const pv = await mod.fetch(new Request('https://wm.test/privacy'), {});
  assert.equal(pv.status, 200); assert.ok((await pv.text()).includes('운동멱살 개인정보 처리방침'));
  fs.unlinkSync(tmp);
});

test('native: 웹판에서는 안드로이드 도우미가 아무것도 하지 않는다', async () => {
  const g = { WM: {} };
  new Function('globalThis', fs.readFileSync(path.join(root, 'www', 'js', 'native.js'), 'utf8'))(g);
  const n = g.WM.native;
  assert.equal(n.isNative(), false);
  assert.equal(await n.saveText('a.json', '{}'), false);
  n.onBack(() => { throw new Error('불리면 안 된다'); }); n.exit();
  g.Capacitor = { isNativePlatform: () => true, Plugins: {} };
  assert.equal(n.isNative(), true);
  assert.equal(await n.saveText('a.json', '{}'), false);
  const idx = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
  assert.ok(idx.indexOf('js/native.js') > 0 && idx.indexOf('js/native.js') < idx.indexOf('js/app.js'), 'native.js 가 app.js 앞에 온다');
});

// ============ v2: 종목 사전, 100점 점수 (2026-12-18) ============
const exdb = require(path.join(root, 'www', 'js', 'exdb.js'));
test('exdb: 110개 넘고 이름이 겹치지 않는다', () => {
  assert.ok(exdb.LIST.length >= 110, String(exdb.LIST.length));
  const names = exdb.LIST.map((e) => e.n);
  eq(names.filter((n, i) => names.indexOf(n) !== i), []);
  eq(exdb.LIST.filter((e) => !['w', 'b', 't', 'c'].includes(e.m)).map((e) => e.n), []);
  eq(exdb.LIST.filter((e) => ![...core.PART_LIST, '유산소'].includes(e.p)).map((e) => e.n), []);
});
test('exdb: 사전 부위가 partOf(헬스 코치 규칙)와 어긋나지 않는다', () => {
  const bad = exdb.LIST.filter((e) => e.p !== '유산소').filter((e) => { const q = core.partOf(e.n); return q !== '기타' && q !== e.p; }).map((e) => e.n);
  eq(bad, []);
  for (const e of exdb.LIST) if (e.p !== '유산소') assert.equal(core.partOf(e.n, exdb.PARTS), e.p, e.n);
});
test('exdb: 유산소 종목은 분, km 세트면 유산소로 가려진다', () => {
  for (const e of exdb.LIST.filter((x) => x.p === '유산소')) assert.ok(core.isCardioExercise(e.n, [{ kg: null, reps: null, sec: 1200, km: 3 }]), e.n);
});
test('exdb: 찾기(한글, 영어, 띄어쓰기)', () => {
  assert.ok(exdb.search('벤치').some((e) => e.n === '벤치 프레스 (바벨)'));
  assert.ok(exdb.search('lat pull').some((e) => e.n === '랫 풀다운 (케이블)'));
  assert.ok(exdb.search('랫풀다운').length >= 2);
  for (const [q, n] of [['턱걸이', '풀 업'], ['푸시업', '푸쉬 업'], ['암풀다운', '스트레이트 암 풀다운 (케이블)'], ['pull up', '풀 업'], ['딥스', '체스트 딥스'], ['숄더머신', '시티드 숄더 프레스 (머신)']]) assert.ok(exdb.search(q).some((e) => e.n === n), q);
  assert.equal(exdb.find('벤치프레스(바벨)').n, '벤치 프레스 (바벨)');
});
const W2 = (date, exs, extra) => ({ date, exercises: exs.map(([name, sets]) => ({ name, sets: sets.map(([kg, reps, type]) => ({ kg, reps, sec: null, km: null, type: type || 'n' })) })), ...(extra || {}) });
const rep2 = (n, kg, reps) => Array.from({ length: n }, () => [kg, reps]);
test('weekScore100: 볼륨 60, 꾸준함 20, 성장 10, 균형 10', () => {
  const ws = [
    W2('2026-12-14', [['스쿼트 (바벨)', rep2(5, 80, 5)]]),
    W2('2026-12-16', [['벤치 프레스 (바벨)', rep2(10, 60, 8)]]),
    W2('2026-12-18', [['랫 풀다운 (케이블)', rep2(10, 50, 10)], ['바벨 컬', rep2(3, 20, 10)], ['레터럴 레이즈 (덤벨)', rep2(3, 8, 12)], ['케이블 크런치', rep2(3, 30, 15)], ['리버스 펙덱 플라이 (머신)', rep2(3, 30, 12)]]),
  ];
  const s = core.weekScore100(ws, '2026-12-14');
  assert.equal(s.vol, 50); assert.equal(s.cons, 20); assert.equal(s.growth, 0); assert.equal(s.bal, 10); assert.equal(s.total, 80);
  eq(s.partPts, { '하체': 10, '가슴': 20, '등': 20 });
  // 목표를 바꾸면: 하체, 가슴 2부위, 목표 6세트, 주 4일
  const t = core.weekScore100(ws, '2026-12-14', { parts: ['하체', '가슴'], sets: 6, days: 4 });
  assert.equal(t.vol, 55); assert.equal(t.cons, 15); assert.equal(t.bal, 10); assert.equal(t.total, 80);
  // 운동 없는 주는 0점
  assert.equal(core.weekScore100(ws, '2026-12-07').total, 0);
});
test('weekScore100: 유산소, 풋살만 한 날도 꾸준함에 들어간다', () => {
  const ws = [W2('2026-12-14', [], { futsal: true }), W2('2026-12-15', [], { cardio: { min: 30, km: 5 } }), W2('2026-12-16', [['러닝 (트레드밀)', []]])];
  ws[2].exercises[0].sets = [{ kg: null, reps: null, sec: 1200, km: 3, type: 'n' }];
  const s = core.weekScore100(ws, '2026-12-14');
  assert.equal(s.days, 3); assert.equal(s.cons, 20); assert.equal(s.vol, 0);
});
test('weekScore100: 성장은 자주 하는 종목의 1RM 기록 10, 같은 무게 횟수 기록 5', () => {
  const base = [W2('2026-11-24', [['벤치 프레스 (바벨)', rep2(3, 60, 8)], ['턱걸이', [[0, 10], [0, 8]]]]), W2('2026-12-01', [['벤치 프레스 (바벨)', rep2(3, 60, 8)], ['턱걸이', [[0, 10]]]])];
  const pr = core.weekScore100([...base, W2('2026-12-08', [['벤치 프레스 (바벨)', [[62.5, 8]]]])], '2026-12-08');
  assert.equal(pr.growth, 10); assert.equal(pr.prs[0].name, '벤치 프레스 (바벨)');
  const rp = core.weekScore100([...base, W2('2026-12-08', [['턱걸이', [[0, 12]]]])], '2026-12-08');
  assert.equal(rp.growth, 5); eq(rp.repPrs[0], { name: '턱걸이', kg: 0, from: 10, to: 12 });
  const same = core.weekScore100([...base, W2('2026-12-08', [['벤치 프레스 (바벨)', [[60, 8]]]])], '2026-12-08');
  assert.equal(same.growth, 0);
  // 워밍업 세트는 기록으로 치지 않는다
  const wu = core.weekScore100([...base, W2('2026-12-08', [['벤치 프레스 (바벨)', [[70, 8, 'w']]]])], '2026-12-08');
  assert.equal(wu.growth, 0);
  // 한 번만 한 종목(자주 하는 4개 밖)은 성장에 안 들어간다
  const many = [W2('2026-11-24', [['A 프레스', [[10, 8]]], ['B 프레스', [[10, 8]]], ['C 프레스', [[10, 8]]], ['D 프레스', [[10, 8]]]]), W2('2026-11-25', [['A 프레스', [[10, 8]]], ['B 프레스', [[10, 8]]], ['C 프레스', [[10, 8]]], ['D 프레스', [[10, 8]]], ['E 프레스', [[10, 8]]]])];
  assert.equal(core.weekScore100([...many, W2('2026-12-08', [['E 프레스', [[20, 8]]]])], '2026-12-08').growth, 0);
  assert.equal(core.weekScore100([...many, W2('2026-12-08', [['A 프레스', [[20, 8]]]])], '2026-12-08').growth, 10);
});
test('level100, needThisWeek, scoreHistory(두 주 평균, 쉼 주 빼기)', () => {
  eq([0, 29, 30, 44, 45, 59, 60, 74, 75, 89, 90, 100].map(core.level100), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  assert.equal(core.needThisWeek(60, 50), 70); assert.equal(core.needThisWeek(60, null), 60); assert.equal(core.needThisWeek(30, 90), 0);
  const full = (d) => W2(d, [['스쿼트 (바벨)', rep2(10, 60, 8)], ['벤치 프레스 (바벨)', rep2(10, 60, 8)], ['랫 풀다운 (케이블)', rep2(10, 50, 10)]]);
  const ws = [full('2026-11-30'), full('2026-12-01'), full('2026-12-02'), full('2026-12-07')];
  const h = core.scoreHistory(ws, ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'], {}, ['2026-12-14']);
  eq(h.map((x) => x.total), [80, 67, 0, 0]);
  eq(h.map((x) => x.basis), [null, 80, 74, 74]); // 12/14 쉼 주는 평균에서 빠진다
  eq(h.map((x) => x.level), [1, 5, 4, 4]);
  assert.equal(h[3].lastTotal, 67);
});
test('prTimeline, topLifts, e1rmSeries', () => {
  const ws = [W2('2026-12-01', [['벤치 프레스 (바벨)', [[60, 8]]]]), W2('2026-12-03', [['벤치프레스(바벨)', [[60, 10]]]]), W2('2026-12-05', [['벤치 프레스 (바벨)', [[55, 8]]], ['턱걸이', [[0, 10]]]])];
  const ev = core.prTimeline(ws);
  assert.equal(ev.length, 1); assert.equal(ev[0].date, '2026-12-03'); assert.equal(ev[0].e1, 80); assert.equal(ev[0].prev, 76);
  const tl = core.topLifts(ws, '2026-11-01', 3);
  assert.equal(tl.length, 1); assert.equal(tl[0].n, 3);
  eq(core.e1rmSeries(ws, tl[0].key, ['2026-11-24', '2026-11-30']), [null, 80]);
});

// ============ 17. 0.4.0: 앱 업데이트 안내, 화면 글 해요체 ============
test('Worker: /app/latest 는 릴리스 번호와 새 소식을 돌려주고, /app/apk 는 APK 로 보낸다', async () => {
  const w = await loadWorker();
  const seen = [];
  globalThis.fetch = async (u, o) => { seen.push({ u: String(u), ua: o && o.headers && o.headers['User-Agent'] }); return new Response(JSON.stringify({ name: '운동멱살 최신 빌드 13 (1.0.13)', body: '새 소식: 마이 화면을 식단멱살처럼\n\n커밋 abc1234.', published_at: '2026-12-19T12:00:00Z', assets: [{ name: 'workout-mugsal.aab', size: 1 }, { name: 'workout-mugsal.apk', size: 7233024 }] }), { status: 200 }); };
  try {
    const r = await call(w, {}, '/app/latest', { key: false });
    assert.equal(r.status, 200);
    eq(r.json, { ok: true, versionCode: 13, versionName: '1.0.13', size: 7233024, notes: '마이 화면을 식단멱살처럼', at: '2026-12-19T12:00:00Z' });
    assert.equal(r.res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.ok(/releases\/tags\/app-latest$/.test(seen[0].u) && seen[0].ua, '깃허브 API 와 User-Agent');
    const a = await call(w, {}, '/app/apk', { key: false });
    assert.equal(a.status, 302);
    assert.ok(/releases\/download\/app-latest\/workout-mugsal\.apk$/.test(a.res.headers.get('Location')));
    assert.equal((await call(w, {}, '/app/nothing', { key: false })).status, 404);
  } finally { globalThis.fetch = realFetch; }
});
test('안드로이드 빌드: AAB 에만 play 표시, 릴리스 본문 첫 줄은 새 소식', () => {
  const y = fs.readFileSync(path.join(root, '.github', 'workflows', 'android.yml'), 'utf8');
  const iA = y.indexOf('assembleRelease'), iP = y.indexOf('{"channel":"play"}'), iB = y.indexOf('bundleRelease');
  assert.ok(iA > 0 && iP > iA && iB > iP, 'APK 다음에 play 표시, 그다음 AAB');
  assert.ok(/새 소식: %s/.test(y) && /--notes-file notes\.txt/.test(y));
  const prep = fs.readFileSync(path.join(root, 'tools', 'prep-app.js'), 'utf8');
  assert.ok(prep.includes("channel: 'app'"));
});
test('화면 글은 해요체(식단멱살과 같은 말투): 다체 문장 끝이 없다', () => {
  // 문자열만 골라 본다(주석은 개발 문서라 다체 그대로)
  function literals(src) {
    const out = []; let i = 0, last = '';
    while (i < src.length) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (c === "'" || c === '"' || c === '`') { const q = c, s = ++i; while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; } out.push(src.slice(s, i)); i++; last = q; continue; }
      if (c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]|^$/.test(last) || /\breturn\s*$/.test(src.slice(Math.max(0, i - 12), i)))) { i++; let k = false; while (i < src.length) { const h = src[i]; if (h === '\\') { i += 2; continue; } if (h === '[') k = true; else if (h === ']') k = false; else if ((h === '/' && !k) || h === '\n') break; i++; } i++; last = 'r'; continue; }
      if (!/\s/.test(c)) last = /[\w$]/.test(c) ? 'w' : c;
      i++;
    }
    return out;
  }
  const END = /(한다|된다|있다|없다|했다|였다|이다|않다|진다|린다|른다|는다|었다|았다|뒤다|왔다|났다|켰다|냈다|썼다|웠다|렸다|다르다|틀리다|아니다|센다|본다|둔다|보자)(?=$|[\s.,)!?<:(])/;
  const bad = [];
  for (const f of ['app.js', 'rec.js', 'cal.js', 'my.js', 'core.js', 'api.js', 'native.js', 'fresh.js', 'notify.js', 'share.js', 'body.js', 'vol.js', 'evid.js']) {
    for (const s of literals(fs.readFileSync(path.join(root, 'www', 'js', f), 'utf8'))) { const t = s.replace(/<[^>]*>/g, ' '); if (/[가-힣]/.test(t) && END.test(t)) bad.push(f + ': ' + t.slice(0, 40)); }
  }
  eq(bad, []);
});

// ============ 18. 0.5.0: 식단멱살 틀 이식(성적표, 알림, 공유, 체중, 화면 색) (2026-12-22) ============
test('daysBetween, dowNum, josa', () => {
  assert.equal(core.daysBetween('2026-12-28', '2027-01-04'), 7);
  assert.equal(core.daysBetween('2026-12-22', '2026-12-22'), 0);
  assert.equal(core.dowNum('2026-12-22'), 2);
  assert.equal(core.dowNum('2026-12-27'), 0);
  assert.equal(core.josa('등', '은', '는'), '은');
  assert.equal(core.josa('하체', '은', '는'), '는');
  assert.equal(core.josa('팔', '이', '가'), '이');
  assert.equal(core.josa('ABC', '은', '는'), '는');
});
test('noteView: 노션 AI 계산 줄(총 N세트, 볼륨 보존 환산, 실제 평균 중량)은 보이지 않는다', () => {
  assert.equal(core.noteView('컨디션 좋음\n총 18세트\n볼륨 보존 환산: 벤치 60kg\n실제 평균 중량 57.5kg'), '컨디션 좋음');
  assert.equal(core.noteView('어깨 무거움 / 총 12세트 / 다음엔 가볍게'), '어깨 무거움\n다음엔 가볍게');
  assert.equal(core.noteView(''), '');
  const calc = ['실제 총 24회, 5세트, 1,820kg, 속성 중량 72.8kg은 볼륨 보존용 역산값', '실제 총 33회, 3세트, 1,049.4kg', '메인 운동 중량은 볼륨 보존을 위한 환산값이며 실제 세트 중량은 위 기록 참조', '총 2,000kg, 5세트, 25회', '총 7세트, 31회, 볼륨 2,225kg'];
  assert.equal(core.noteView(['허리 조심'].concat(calc).join('\n')), '허리 조심');
  assert.equal(core.noteView('총 461kcal\n러닝 5km'), '총 461kcal\n러닝 5km');
  assert.equal(core.noteView('풋살 2시간, 골 2개'), '풋살 2시간, 골 2개');
});
test('goalStreak: 주 목표를 채운 주가 몇 주 이어졌나(쉼 주 건너뜀, 이번 주는 채웠을 때만)', () => {
  const G = (days, rest) => ({ days, goalDays: 3, rest: !!rest });
  assert.equal(core.goalStreak([G(3), G(1), G(3), G(0, true), G(4), G(0)]), 2);
  assert.equal(core.goalStreak([G(3), G(3), G(3)]), 3);
  assert.equal(core.goalStreak([G(1), G(2)]), 0);
  assert.equal(core.goalStreak([]), 0);
});
test('weekReport: 지난주 성적표(운동한 날, 본세트, 볼륨, 가장 센 날, 결론, 이번 주 한 가지)', () => {
  const S5 = (kg, reps, n) => Array.from({ length: n }, () => ({ kg, reps, type: 'n' }));
  const ws = [
    { date: '2026-12-14', exercises: [{ name: '벤치프레스', sets: S5(60, 10, 5) }] },
    { date: '2026-12-16', exercises: [{ name: '스쿼트', sets: S5(80, 8, 4) }] },
    { date: '2026-12-22', exercises: [{ name: '벤치프레스', sets: S5(60, 10, 3) }] },
  ];
  const r = core.weekReport(ws, '2026-12-14', { parts: ['가슴', '등', '하체'], sets: 10, days: 3 }, 10);
  assert.equal(r.sunday, '2026-12-20');
  assert.equal(r.n, 2); assert.equal(r.days, 2); assert.equal(r.sets, 9); assert.equal(r.vol, 5560);
  assert.equal(r.best.date, '2026-12-14'); assert.equal(r.best.sets, 5);
  assert.equal(r.weak, '등');
  assert.ok(r.line.includes('등은 0세트'), r.line);
  assert.equal(r.todo, '이번 주 등 10세트 채우기');
  assert.equal(r.delta, r.total - 10);
  const e = core.weekReport(ws, '2026-11-30', { parts: ['가슴'], sets: 10, days: 3 }, null);
  assert.equal(e.n, 0); assert.equal(e.delta, null); assert.equal(e.best, null);
});
test('buildNotifs: 운동하는 요일(그날 운동했으면 빠짐), 쉰 날 4일째, 월요일 8시 30분 성적표', () => {
  const cfg = { on: true, days: [1, 3, 5], time: '19:00', weekly: true, idle: true };
  const L = core.buildNotifs(cfg, { today: '2026-12-22', now: '10:00', trained: ['2026-12-22'], lastActive: '2026-12-21', weekly: { title: 'T', body: 'B' } });
  eq(L.map((n) => [n.kind, n.date, n.time, n.id]), [['remind', '2026-12-23', '19:00', 8101], ['idle', '2026-12-25', '19:00', 8200], ['weekly', '2026-12-28', '08:30', 8300], ['remind', '2026-12-28', '19:00', 8106]]);
  assert.equal(L[2].title, 'T');
  // 오늘이 운동하는 요일이어도 이미 운동했거나 시각이 지나면 울리지 않는다
  const L2 = core.buildNotifs({ ...cfg, idle: false, weekly: false }, { today: '2026-12-23', now: '10:00', trained: ['2026-12-23'], lastActive: '2026-12-23' });
  assert.ok(!L2.some((n) => n.date === '2026-12-23'));
  const L3 = core.buildNotifs({ ...cfg, idle: false, weekly: false }, { today: '2026-12-23', now: '20:00', trained: [], lastActive: null });
  assert.ok(!L3.some((n) => n.date === '2026-12-23'));
  // 꺼 두면 아무것도, id 는 격치지 않는다
  eq(core.buildNotifs({ ...cfg, on: false }, { today: '2026-12-22' }), []);
  assert.equal(new Set(L.map((n) => n.id)).size, L.length);
  assert.ok(L.every((n) => !/[\u00b7\u2014]/.test(n.title + n.body)));
});
test('화면 파일: 모두 문법이 맞고, index 순서(motion → app → 모듈 → my)', () => {
  const dir = path.join(root, 'www', 'js');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) new Function(fs.readFileSync(path.join(dir, f), 'utf8'));
  const idx = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');
  const at = (n) => idx.indexOf('js/' + n + '.js');
  for (const n of ['motion', 'notify', 'share', 'body']) assert.ok(at(n) > 0, n + '.js 가 index 에 있다');
  assert.ok(at('motion') < at('app'), 'motion.js 가 app.js 앞');
  for (const n of ['notify', 'share', 'body']) assert.ok(at('app') < at(n) && at(n) < at('my'), n + '.js 는 app.js 뒤, my.js 앞');
  const my = fs.readFileSync(path.join(dir, 'my.js'), 'utf8');
  for (const k of ['weights', 'notify', 'theme', 'shareHide']) assert.ok(new RegExp("BACKUP_KEYS = \\[[^\\]]*'" + k + "'").test(my), '백업에 ' + k);
});
test('native: 웹판에서는 공유 그림도 false', async () => {
  const g = { WM: {} };
  new Function('globalThis', fs.readFileSync(path.join(root, 'www', 'js', 'native.js'), 'utf8'))(g);
  assert.equal(await g.WM.native.shareImage('a.png', 'data:image/png;base64,AAAA'), false);
});
test('처리방침: 체중, 알림, 공유 그림, 의견 메일을 적고 서버로 보내지 않는다고 밝힌다', () => {
  const p = fs.readFileSync(path.join(root, 'www', 'privacy.html'), 'utf8');
  for (const w of ['체중', '알림', '공유 그림', '의견 보내기', '버전 v1.9', 'Version 1.9', '시행일 2026-12-29', 'effective 2026-12-29', '누르지 않으면 아무것도 보내지 않습니다', 'This is off until you tap', '체중과 체성분은 보내지 않습니다', 'Body weight and body composition are never sent']) assert.ok(p.includes(w), w);
});

// ============ 19. 0.7.0: 글로 적기 (클로드 AI) (2026-12-22) ============
const exdbA = require(path.join(root, 'www', 'js', 'exdb.js'));
const aiSet = (o) => ({ times: 1, warmup: false, weight: null, unit: '', reps: null, km: null, min: null, sec: null, ...o });
const aiEx = (raw, name, sets, o) => ({ raw, name, listed: true, part: '가슴', kind: 'w', note: '', sets, ...(o || {}) });
const aiOut = (o) => ({ date: '', time: '', note: '', exercises: [], futsal: false, extra: { km: null, min: null, steps: null }, unread: [], ...o });
const aiOpt = (t, o) => ({ text: t, today: '2026-12-22', canon: exdbA.canon, known: (n) => !!exdbA.find(n), unitOf: () => 'kg', ...(o || {}) });
test('textNumbers: 숫자, 쉼표, 한글 숫자를 읽는다', () => {
  const n = core.textNumbers('45 12,10,8 / 40.9kg 삼십오 킬로 열두 개 네 세트, 걸음 13,200, 백이십 파운드 스무 번');
  for (const v of [45, 12, 10, 8, 40.9, 35, 4, 13200, 120, 20]) assert.ok(n.has(v), String(v));
  assert.equal(core.textNumbers('이번 주는 오전에 일이 많아서 쉬었어요').size, 0);
});
test('fromAi: 말로 쓴 글은 세트를 펴고 사전 이름으로 맞춘다', () => {
  const t = '어제 벤치 60에 10개 3세트 렛풀 45로 12 10 8 런닝머신 20분 3키로 풋살 2시간 13200보';
  const r = core.fromAi(aiOut({ date: '2026-12-21', futsal: true, extra: { km: null, min: 120, steps: 13200 }, exercises: [
    aiEx('벤치', '벤치 프레스 (바벨)', [aiSet({ times: 3, weight: 60, reps: 10 })]),
    aiEx('렛풀', '랫 풀다운 (머신)', [aiSet({ weight: 45, reps: 12 }), aiSet({ weight: 45, reps: 10 }), aiSet({ weight: 45, reps: 8 })], { part: '등' }),
    aiEx('런닝머신', '트레드밀 (러닝머신)', [aiSet({ km: 3, min: 20 })], { part: '유산소', kind: 'c' }),
  ] }), aiOpt(t));
  assert.equal(r.date, '2026-12-21'); assert.equal(r.futsal, true); assert.equal(r.min, 120); assert.equal(r.steps, 13200); assert.equal(r.hevy, false);
  eq(r.exercises.map((e) => [e.name, e.known, e.sets.length]), [['벤치 프레스 (바벨)', true, 3], ['랫 풀다운 (머신)', true, 3], ['트레드밀 (러닝머신)', true, 1]]);
  assert.ok(r.exercises.every((e) => e.sets.every((s) => s.ok)));
  assert.equal(r.exercises[2].sets[0].sec, 1200);
});
test('fromAi: 글에 없는 숫자는 ok 가 꺼진다, 앞날 날짜는 버린다', () => {
  const r = core.fromAi(aiOut({ date: '2026-12-25', exercises: [aiEx('벤치', '벤치 프레스 (바벨)', [aiSet({ weight: 60, reps: 10 }), aiSet({ weight: 65, reps: 10 })])] }), aiOpt('벤치 60 10개, 조금 올려서 10개'));
  eq(r.exercises[0].sets.map((s) => s.ok), [true, false]); assert.equal(r.date, '');
});
test('fromAi: 파운드는 kg 로 바꾸고, 단위가 없으면 그 종목이 쓰던 단위로 본다', () => {
  const e = [aiEx('암풀다운', '스트레이트 암 풀다운 (케이블)', [aiSet({ times: 2, weight: 50, unit: 'lb', reps: 15 })]), aiEx('랫풀다운 머신', '랫 풀다운 (머신)', [aiSet({ weight: 90, reps: 8 })])];
  const r = core.fromAi(aiOut({ exercises: e }), aiOpt('암풀다운 50파운드 15개 2세트, 랫풀다운 머신 90 8', { unitOf: (n) => (/랫/.test(n) ? 'lb' : 'kg') }));
  eq(r.exercises.map((x) => [x.sets[0].kg, x.u, x.guess]), [[core.fromLb(50), 'lb', ''], [core.fromLb(90), 'lb', 'lb']]);
  // 지난번 90lb(40.9kg)인 종목에 「45」는 45kg, 「90」은 90lb
  const g = (w) => core.fromAi(aiOut({ exercises: [aiEx('랫풀다운 머신', '랫 풀다운 (머신)', [aiSet({ weight: w, reps: 8 })])] }), aiOpt('랫풀다운 머신 ' + w + ' 8', { unitOf: () => 'lb', lastKg: () => 40.9 })).exercises[0];
  eq([g(45), g(90)].map((x) => [x.u, x.sets[0].kg]), [['kg', 45], ['lb', core.fromLb(90)]]);
  assert.equal(core.toLb(r.exercises[0].sets[0].kg), 50);
});
test('fromAi: 헤비 공유 글은 AI 가 틀려도 코드가 읽은 세트를 쓴다', () => {
  const t = '등 운동\n2026년 12월 22일 화요일 오후 7:02\n\n랫 풀다운 (케이블)\n세트 1: 40.9 kg x 12\n세트 2: 45.5 kg x 8\n\n풀 업\n세트 W: 10회\n세트 1: 8회\n\n@hevyapp\nhttps://hevy.com/workout/abc';
  const hv = core.parseHevy(t); assert.equal(hv.date, '2026-12-22'); eq(hv.bad, []);
  const r = core.fromAi(aiOut({ date: '2026-12-20', exercises: [aiEx('랫 풀다운 (케이블)', '랫 풀다운 (머신)', [aiSet({ times: 2, weight: 45.5, reps: 12 })])] }), aiOpt(t));
  assert.equal(r.hevy, true); assert.equal(r.date, '2026-12-22'); assert.equal(r.time, '19:02'); assert.equal(r.hevyUrl, 'https://hevy.com/workout/abc');
  eq(r.exercises.map((e) => [e.name, e.sets.map((s) => [s.kg || 0, s.reps])]), [['랫 풀다운 (케이블)', [[40.9, 12], [45.5, 8]]], ['풀 업', [[0, 10], [0, 8]]]]);
});
test('fromAi: AI 답이 비거나 모양이 이상해도 멈추지 않는다', () => {
  for (const a of [null, {}, { exercises: [null, {}, { raw: '벤치' }], unread: 'x', extra: null }]) { const r = core.fromAi(a, aiOpt('아무 글')); assert.ok(Array.isArray(r.exercises)); assert.equal(r.futsal, false); }
});
test('Worker: /api/parse 는 앱 키와 AI 키가 있어야 하고, 앞 모델이 막히면 다음 모델로 읽는다', async () => {
  const w = await loadWorker(); const seen = [];
  globalThis.fetch = async (u, o) => {
    const b = JSON.parse(o.body); seen.push({ u: String(u), key: o.headers['x-api-key'], b });
    if (seen.length === 1) return new Response(JSON.stringify({ error: { message: 'overloaded' } }), { status: 529 });
    return new Response(JSON.stringify({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'report', input: aiOut({ note: 'ok' }) }] }), { status: 200 });
  };
  const body = { text: '벤치 60 10 3세트', today: '2026-12-22', names: ['벤치 프레스 (바벨)', 3, ''], recent: ['풀 업'] };
  try {
    const env = newEnv({ CLAUDE_API_KEY: 'test-claude' });
    assert.equal((await call(w, env, '/api/parse', { method: 'POST', body, key: 'wrong' })).status, 401);
    assert.equal((await call(w, newEnv(), '/api/parse', { method: 'POST', body })).status, 503);
    assert.equal((await call(w, env, '/api/parse', { method: 'POST', body: { ...body, text: 'ㄱ'.repeat(6001) } })).status, 400);
    assert.equal(seen.length, 0, '막힌 요청은 AI 를 부르지 않는다');
    const r = await call(w, env, '/api/parse', { method: 'POST', body });
    assert.equal(r.status, 200); assert.equal(r.json.result.note, 'ok');
    assert.equal(seen.length, 2); assert.ok(seen.every((x) => x.u === 'https://api.anthropic.com/v1/messages' && x.key === 'test-claude'));
    assert.notEqual(seen[0].b.model, seen[1].b.model);
    assert.ok(/\[오늘\] 2026-12-22 \(화\)/.test(seen[0].b.messages[0].content) && /벤치 60 10 3세트/.test(seen[0].b.messages[0].content));
    assert.ok(/\[종목 목록\] 벤치 프레스 \(바벨\)$/.test(seen[0].b.system[0].text));
    assert.ok(!JSON.stringify(r.json).includes('test-claude'));
    const lim = newEnv({ CLAUDE_API_KEY: 'k', AI_DAY_MAX: 1 }), n = seen.length;
    assert.equal((await call(w, lim, '/api/parse', { method: 'POST', body })).status, 429); assert.equal(seen.length, n);
  } finally { globalThis.fetch = realFetch; }
});
test('처리방침: 글로 적기는 연결 키가 있는 폰에서만 AI 로 보낸다고 밝힌다', () => {
  const s = fs.readFileSync(path.join(root, 'www', 'privacy.html'), 'utf8');
  assert.ok(/글이나 사진으로 적기/.test(s) && /Anthropic, PBC/.test(s) && /키가 없으면\(「노션으로 연결」을 쓴 폰도\) 이 기능이 보이지 않고/.test(s) && /AI text and photo entry above/.test(s) && /찍은 곳 같은 사진 속 정보는 빠집니다/.test(s));
});

// ============ 사진으로 적기 (0.9.2) ============
const picEx = (name, sets, o) => aiEx(name, name, sets, { part: '유산소', kind: 'c', ...(o || {}) });
const picRead = (seen, exercises, o, more) => core.fromAi({ ...aiOut({ exercises, ...(more || {}) }), seen }, { ...aiOpt(''), photo: true, ...(o || {}) });
test('사진: 계기판 시간은 읽은 글과 맞춰 보고, 실내 자전거 거리는 메모로 옮긴다', () => {
  const seen = 'TIME 30:15\nDISTANCE KM 9.25\nCALORIES 296\nODO 746';
  const r = picRead(seen, [picEx('스피닝 (실내 자전거)', [aiSet({ min: 30, sec: 15, km: 9.25 })], { note: '296kcal' })]);
  const e = r.exercises[0]; eq([e.sets[0].sec, e.sets[0].km, e.sets[0].ok, e.note], [1815, null, true, '296kcal, 계기판 거리 9.25km']); assert.equal(r.seen, seen);
  assert.equal(picRead(seen, [picEx('스피닝 (실내 자전거)', [aiSet({ min: 45 })])]).exercises[0].sets[0].ok, false, '사진에 없는 시간');
  const run = picRead(seen, [picEx('트레드밀 (러닝머신)', [aiSet({ min: 30, sec: 15, km: 9.25 })])]).exercises[0]; eq([run.sets[0].km, run.note], [9.25, '']);
  assert.equal(core.fromAi(aiOut({ exercises: [picEx('스피닝 (실내 자전거)', [aiSet({ min: 40, km: 15 })])] }), aiOpt('실내 자전거 40분 15km')).exercises[0].sets[0].km, 15, '글로 적은 거리는 그대로');
});
test('사진: 1:05:30, 1시간 5분, 40 min 을 시간으로 읽는다', () => {
  assert.ok(core.textSecs('1:05:30').includes(3930)); assert.ok(core.textSecs('총 1시간 5분').includes(3900)); assert.ok(core.textSecs('40 min').includes(2400)); assert.ok(core.textSecs('00:40:38').includes(2438));
  assert.equal(picRead('운동 시간 1:05:30', [picEx('로잉 머신', [aiSet({ min: 65, sec: 30 })])]).exercises[0].sets[0].ok, true);
});
test('사진: 운동 앱 화면의 무게와 횟수도 읽은 글에 없으면 체크를 끈다', () => {
  const r = picRead('벤치 프레스 (바벨)\n1 77.5 5\n2 77.5 4', [aiEx('벤치 프레스 (바벨)', '벤치 프레스 (바벨)', [aiSet({ weight: 77.5, reps: 5 }), aiSet({ weight: 77.5, reps: 4 }), aiSet({ weight: 80, reps: 3 })])]);
  eq(r.exercises[0].sets.map((s) => s.ok), [true, true, false]);
});
test('사진: 긴 화면은 겹쳐 나누고, 보통 사진은 한 장으로 줄인다', () => {
  eq(core.photoCuts(3024, 4032, 6), [{ y: 0, h: 4032, dw: 1176, dh: 1568 }]);
  eq(core.photoCuts(1080, 2340, 6).length, 1); eq(core.photoCuts(400, 300, 6), [{ y: 0, h: 300, dw: 400, dh: 300 }]);
  const c = core.photoCuts(1080, 6000, 6); assert.ok(c.length >= 3 && c.length <= 6);
  assert.equal(c[0].y, 0); assert.ok(Math.abs(c[c.length - 1].y + c[c.length - 1].h - 6000) <= 2, '끝까지'); assert.ok(c.every((x, i) => !i || x.y < c[i - 1].y + c[i - 1].h), '겹친다'); assert.ok(c.every((x) => x.dw <= 1568 && x.dh <= 1568));
  eq(core.photoCuts(1080, 20000, 1).length, 1);
});
test('사진: 찍은 날은 파일 이름이나 촬영 시각에서 읽고 앞날과 없는 날은 버린다', () => {
  const d = (n, h) => core.photoDay(n, h, '2026-12-22');
  eq([d('20261221_190201.jpg'), d('Screenshot_20261220-183100_Hevy.png'), d('IMG-2026-12-19.jpg'), d('1000012345.jpg'), d('20261225_1.jpg'), d('20261332.jpg'), d('x.jpg', 'Exif 2026:12:18 20:11:05'), d('', '')], ['2026-12-21', '2026-12-20', '2026-12-19', '', '', '', '2026-12-18', '']);
});
test('안드로이드: 사진 찍기는 카메라 권한 없이 카메라 앱을 부르고, 찍은 임시 파일만 지운다', async () => {
  const s = fs.readFileSync(path.join(root, 'tools', 'patch-android.js'), 'utf8');
  assert.ok(/<queries>/.test(s) && /android\.media\.action\.IMAGE_CAPTURE/.test(s) && !/permission\.CAMERA/.test(s));
  const gone = [], g = { Capacitor: { isNativePlatform: () => true, Plugins: { Filesystem: { readdir: async (o) => { eq(o, { path: 'Pictures', directory: 'EXTERNAL' }); return { files: [{ name: 'JPEG_20261222_190102_1.jpg' }, { name: '내사진.jpg' }] }; }, deleteFile: async (o) => { gone.push(o.path); } } } } };
  new Function('globalThis', fs.readFileSync(path.join(root, 'www', 'js', 'native.js'), 'utf8'))(g);
  assert.equal(await g.WM.native.dropShots(), 1); eq(gone, ['Pictures/JPEG_20261222_190102_1.jpg']);
  g.Capacitor.Plugins.Filesystem.readdir = async () => { throw new Error('없음'); }; assert.equal(await g.WM.native.dropShots(), 0);
});
test('Worker: 사진은 JPEG 만, 장 수와 크기 안에서만 받고 읽는 순서대로 보낸다', async () => {
  const w = await loadWorker(); const seen = [];
  globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); seen.push(b); return new Response(JSON.stringify({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'report', input: { ...aiOut({}), seen: 'TIME 40:12' } }] }), { status: 200 }); };
  const env = newEnv({ CLAUDE_API_KEY: 'test-claude', AI_DAY_MAX: 1000 }), jpg = '/9j/' + 'A'.repeat(100), post = (b) => call(w, env, '/api/parse', { method: 'POST', body: { today: '2026-12-22', names: [], recent: [], ...b } });
  try {
    for (const [photos, st] of [['x', 400], [['iVBORw0KGgo'], 400], [[1], 400], [Array(7).fill(jpg), 400], [['/9j/' + 'A'.repeat(1500000)], 413], [[], 400]]) assert.equal((await post({ photos })).status, st);
    assert.equal(seen.length, 0, '막힌 사진은 AI 를 부르지 않는다');
    const r = await post({ photos: [jpg, jpg] }); assert.equal(r.status, 200); assert.equal(r.json.result.seen, 'TIME 40:12');
    const b = seen[0], c = b.messages[0].content; eq(c.map((x) => x.type), ['image', 'image', 'text']); eq(c[0].source, { type: 'base64', media_type: 'image/jpeg', data: jpg });
    assert.ok(/사진만 올렸다/.test(c[2].text)); assert.equal(b.system.length, 2); assert.equal(b.tools[0].input_schema.required[0], 'seen');
    await post({ text: '벤치 60 10' }); assert.equal(typeof seen[1].messages[0].content, 'string'); assert.equal(seen[1].system.length, 1); assert.ok(!seen[1].tools[0].input_schema.required.includes('seen'));
  } finally { globalThis.fetch = realFetch; }
});

// ============ 요일별 계획과 실적 (0.9.0) ============
const PMON = '2026-12-21';
const pe = (n, s, r, kg) => ({ n, s, r: r || null, kg: kg || null, lo: 8, hi: 12 });
const PPLAN = { v: 1, src: 'my', at: PMON, days: {
  1: { k: 'lift', opt: false, x: [pe('스쿼트 (바벨)', 3), pe('라잉 레그 컬 (머신)', 4), pe('레그 익스텐션 (머신)', 3)] },
  2: { k: 'lift', opt: false, x: [pe('벤치 프레스 (바벨)', 3), pe('인클라인 벤치 프레스 (바벨)', 3), pe('버터플라이 (펙덱)', 3)] },
  3: { k: 'cardio', t: '풋살', fut: true, opt: false, x: [] },
  4: { k: 'lift', opt: false, x: [pe('랫 풀다운 (머신)', 4), pe('시티드 로우 (머신)', 4)] },
  5: { k: 'lift', opt: true, x: [pe('체스트 프레스 (머신)', 3), pe('케이블 크런치', 3)] },
  6: { k: 'cardio', t: '풋살', fut: true, opt: true, x: [] },
} };
const reps = (n, kg, r) => Array.from({ length: n }, () => set(kg, r));
const pday = (date, exercises, over) => ({ date, time: '19:00', title: 't', note: '', exercises, cardio: null, futsal: false, ...(over || {}) });
const CHEST = [mkEx('벤치 프레스 (바벨)', reps(3, 70, 5)), mkEx('인클라인 벤치 프레스 (바벨)', reps(3, 50, 10)), mkEx('버터플라이 (펙덱)', reps(3, 18, 10))];
const LEGS = [mkEx('스쿼트 (바벨)', reps(3, 80, 5)), mkEx('라잉 레그 컬 (머신)', reps(4, 18, 10)), mkEx('레그 익스텐션 (머신)', reps(3, 30, 12))];
const sesOf = (v, id) => v.ses.find((s) => s.id === id);

test('계획: 월요일 하체를 빠뜨리면 밀린 것으로 드러나고 부위 목표 합이 계획 세트와 같다', () => {
  const v = core.planWeek(PPLAN, {}, [pday('2026-12-22', CHEST)], PMON, '2026-12-22', {});
  eq([sesOf(v, 1).st, sesOf(v, 1).owe, sesOf(v, 2).st, sesOf(v, 4).st, sesOf(v, 5).st], ['miss', true, 'good', 'plan', 'plan']);
  eq([v.p, v.d, v.left, v.n, v.need], [27, 9, 18, 1, 4]);
  assert.equal(Object.values(v.parts).reduce((a, x) => a + x.p, 0), v.p, '타일 목표의 합 = 이번 주 계획 세트');
  eq([v.parts['하체'].owe, v.parts['가슴'].p, v.parts['가슴'].opt], [10, 9, 3]);
});
test('계획: 오늘 할 것과 빠져도 되는 날은 밀린 것으로 세지 않는다', () => {
  const v = core.planWeek(PPLAN, {}, [], PMON, '2026-12-27', {});
  eq([sesOf(v, 5).st, sesOf(v, 6).st], ['off', 'off']);
  eq(v.owe.map((s) => s.id).sort(), [1, 2, 3, 4]);
  eq(core.planWeek(PPLAN, {}, [], PMON, PMON, {}).owe, []);
});
test('계획: 밀린 하체는 풋살 앞뒤와 운동하는 날을 피해 토요일을 권한다', () => {
  const v = core.planWeek(PPLAN, {}, [pday('2026-12-22', CHEST)], PMON, '2026-12-22', {});
  eq(core.planMoves(v, 1).map((m) => [m.dow, m.bad]), [[2, 3], [3, 3], [4, 3], [5, 2], [6, 1], [0, 2]]);
  assert.equal(core.planBest(v, 1).dow, 6);
});
test('계획: 옮기면 그날 계획이 되고 한 주 합은 그대로다', () => {
  const v = core.planWeek(PPLAN, { mv: { 1: 6 } }, [pday('2026-12-22', CHEST)], PMON, '2026-12-22', {});
  eq([sesOf(v, 1).date, sesOf(v, 1).moved, sesOf(v, 1).st, v.owe.length, v.p], ['2026-12-26', true, 'plan', 0, 27]);
  const done = core.planWeek(PPLAN, { mv: { 1: 6 } }, [pday('2026-12-22', CHEST), pday('2026-12-26', LEGS)], PMON, '2026-12-26', {});
  eq([sesOf(done, 1).st, done.d], ['good', 19]);
});
test('계획: 다른 요일에 해도 밀린 계획이 채워지고, 조금 더 한 세트로 앞날 계획이 채워지지 않는다', () => {
  const more = CHEST.concat(mkEx('덤벨 플라이', reps(2, 12, 10)));
  const v = core.planWeek(PPLAN, {}, [pday('2026-12-22', more), pday('2026-12-24', LEGS)], PMON, '2026-12-24', {});
  eq([sesOf(v, 1).at, sesOf(v, 1).owe], ['2026-12-24', false]);
  assert.equal(sesOf(v, 1).st, 'good');
  eq([sesOf(v, 5).d, v.extra], [0, 2]);
  const skip = core.planWeek(PPLAN, { skip: [1] }, [], PMON, '2026-12-22', {});
  eq([sesOf(skip, 1).st, skip.p, skip.owe.length], ['skip', 17, 0]);
});
test('계획: 풋살 날에 자전거를 20분 넘게 타면 대신 한 것으로 보고, 앞날 풋살은 채우지 않는다', () => {
  const bike = (date, min) => pday(date, [{ name: '스피닝 (실내 자전거)', note: '', sets: [{ kg: null, reps: null, sec: min * 60, km: null, type: 'n' }] }]);
  const v = core.planWeek(PPLAN, {}, [bike('2026-12-23', 40)], PMON, '2026-12-23', {});
  eq([sesOf(v, 3).st, sesOf(v, 3).bySub, sesOf(v, 6).d], ['good', true, 0]);
  assert.equal(sesOf(core.planWeek(PPLAN, {}, [bike('2026-12-23', 10)], PMON, '2026-12-23', {}), 3).d, 0, '10분은 대체로 보지 않는다');
  assert.equal(sesOf(core.planWeek(PPLAN, {}, [bike('2026-12-22', 40)], PMON, '2026-12-22', {}), 3).d, 0, '전날 탄 것은 풋살을 채우지 않는다');
  assert.equal(sesOf(core.planWeek(PPLAN, {}, [bike('2026-12-25', 40)], PMON, '2026-12-25', {}), 3).doneDate, '2026-12-25');
});
// 0.14.1: 한 세트만 하고 저장하면 홈의 번수가 0 이라 헷갈린다는 의견(드림보트, 2026-12-30)
test('계획: 계획 세트의 절반부터 1번으로 세고, 덜 채운 날은 몇 세트 남았는지 알려 준다', () => {
  const one = [mkEx('벤치 프레스 (바벨)', reps(1, 60, 8))], half = [mkEx('벤치 프레스 (바벨)', reps(3, 60, 8)), mkEx('버터플라이 (펙덱)', reps(2, 18, 10))];
  const a = core.planWeek(PPLAN, {}, [pday('2026-12-22', one)], PMON, '2026-12-22', {});
  eq([a.n, a.d, sesOf(a, 2).st], [0, 1, 'low']);
  eq(core.sesShort(a), { id: 2, t: '가슴', dow: 2, now: true, min: 5, more: 4 }, '9세트의 절반은 올림해서 5세트');
  const b = core.planWeek(PPLAN, {}, [pday('2026-12-22', half)], PMON, '2026-12-22', {});
  eq([b.n, core.sesShort(b)], [1, null], '5세트를 하면 1번');
  const c = core.planWeek(PPLAN, {}, [pday('2026-12-22', one)], PMON, '2026-12-23', {});
  eq([core.sesShort(c).now, core.sesShort(c).dow], [false, 2], '지난날 덜 채운 것도 알려 준다');
  assert.equal(core.sesShort(core.planWeek(PPLAN, {}, [], PMON, PMON, {})), null, '아직 안 한 날은 말하지 않는다');
  assert.equal(core.sesShort(core.planWeek(PPLAN, {}, [pday('2026-12-22', one)], PMON, '2026-12-22', { rest: true })), null, '쉼 주에는 말하지 않는다');
  assert.equal(core.weekScore100([pday('2026-12-22', one)], PMON, {}).days, 1, '리포트의 운동한 날은 한 세트만 해도 1일이다');
});
test('홈과 리포트가 같은 이름으로 센다: 운동한 날, 계획한 운동', () => {
  const rd = (n) => fs.readFileSync(path.join(__dirname, '..', 'www', 'js', n), 'utf8'), app = rd('app.js'), plan = rd('plan.js'), share = rd('share.js');
  assert.ok(app.includes("운동한 날 ' + w.days + '/' + w.goalDays + '일"), '홈 위 숫자는 리포트와 같은 운동한 날이다');
  assert.ok(plan.includes("계획한 운동 ' + v.n + '/' + v.need + '번'"));
  assert.ok(app.includes('계획한 운동 <b class="num">') && share.includes("'계획한 운동'"));
  assert.ok(!/[^한] 운동 ' \+ (v|pv)\.n/.test(app + plan), '이름 없는 「운동 n/n번」이 남지 않았다');
});
test('계획: 노션 표 계획은 표의 무게, 앱 계획은 지난 실적으로 무게가 오른다', () => {
  const e = pe('벤치 프레스 (바벨)', 3, 5, 77.5), past = [{ date: '2026-12-15', sets: reps(3, 80, 12) }];
  eq([core.planTarget(e, past, 'kg', true).kg, core.planTarget(e, past, 'kg', true).src], [77.5, 'plan']);
  assert.ok(core.planTarget(e, past, 'kg', false).kg > 80, '모든 세트에서 횟수를 채웠으니 무게가 오른다');
  assert.equal(core.planTarget(e, [], 'kg', false).kg, 77.5, '실적이 없으면 계획에 적힌 값');
});
test('계획 제안: 기록이 적으면 기본 틀, 쌓이면 늘 하던 요일로 짠다', () => {
  assert.equal(core.planPropose([], '2026-12-22', { parts: ['하체', '가슴', '등'], sets: 10, days: 3 }).src, 'tpl');
  const BACK = [mkEx('랫 풀다운 (머신)', reps(4, 50, 10)), mkEx('시티드 로우 (머신)', reps(4, 40, 10))], ws = [];
  for (let i = 1; i <= 6; i++) { const m = core.addDays(PMON, -7 * i); ws.push(pday(m, LEGS), pday(core.addDays(m, 2), CHEST), pday(core.addDays(m, 4), BACK)); }
  ws.sort((a, b) => (a.date < b.date ? -1 : 1));
  const p = core.planPropose(ws, '2026-12-22', { parts: ['하체', '가슴', '등'], sets: 10, days: 3 });
  assert.equal(p.src, 'auto');
  eq(Object.keys(p.days).map(Number).sort(), [1, 3, 5]);
  eq([1, 3, 5].map((d) => core.dayTitle(p.days[d])), ['하체', '가슴', '등']);
});
test('Worker: /api/goals 가 운동 목표 표의 요일과 세션을 계획으로 준다(가짜 노션)', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = createFakeNotion(map.dbs); globalThis.fetch = fake.fetch;
  try {
    const row = (n, s, days, o, kg, sets, r) => fake.addPage(map.dbs.goals, { [GP.title]: text(n), [GP.session]: { select: { name: s } }, [GP.day]: { multi_select: days.map((name) => ({ name })) }, [GP.order]: { number: o }, [GP.unit]: { select: { name: map.values.unit } }, [GP.weight]: { number: kg }, [GP.sets]: { number: sets }, [GP.reps]: { number: r } });
    row('레그 익스텐션', 'Lower A', ['월'], 2, 30, 3, 12); row('스쿼트', 'Lower A', ['월'], 1, 85, 3, 5);
    row('풋살', 'Futsal', ['수', '토'], null, null, null, null); row('케이블 크런치', 'Upper C', ['금'], 1, 60, 3, 15);
    row('턱걸이', 'Bodyweight', ['토'], 1, 1, 3, 8); row('플랭크', 'Unassigned', [], null, null, 3, 60);
    const r = await call(w, env, '/api/goals'); assert.equal(r.status, 200); assert.equal(r.json.goals.length, 6);
    const p = core.planFromGoals(r.json.plan, '2026-12-22', null, {});
    eq(p.days[1].x.map((e) => [e.n, e.s, e.r, e.kg]), [['스쿼트', 3, 5, 85], ['레그 익스텐션', 3, 12, 30]]);
    eq([p.days[3].k, p.days[3].opt, p.days[6].opt, p.days[6].alt.length, p.days[5].opt, p.days[0]], ['cardio', false, true, 1, true, undefined]);
    const old = JSON.parse(JSON.stringify(map)); delete old.props.goals.day;
    assert.equal((await call(w, newEnv({ NOTION_MAP: JSON.stringify(old) }), '/api/goals')).json.plan, null, '이름표에 요일이 없으면 계획 없음');
  } finally { globalThis.fetch = realFetch; }
});

// ============ 다음 단계 제안 (0.10.0) ============
// 월 스쿼트 3x5 100kg, 목 벤치 3x5 80kg. weeks: 지난주부터 거꾸로, 참이면 다 함, 거짓이면 스쿼트 1세트만
const LVP = (src, over) => ({ v: 1, src, at: '2026-01-01', days: { 1: { k: 'lift', t: '하체', x: [{ ...pe('스쿼트', 3, 5, 100), p: '하체', lo: 3, gn: '스쿼트', gs: 'Lower A' }] }, 4: { k: 'lift', t: '가슴', x: [{ ...pe('벤치 프레스 (바벨)', 3, 5, 80), p: '가슴', gn: '벤치프레스', gs: 'Upper B' }] }, ...(over || {}) } });
const lvWs = (weeks, o) => weeks.flatMap((ok, i) => { const m = core.addDays(PMON, -7 * (i + 1)); return ok ? [pday(m, [mkEx('스쿼트', reps(3, 100, (o && o.r) || 5))]), pday(core.addDays(m, 3), [mkEx('벤치 프레스 (바벨)', reps(3, 80, 4))])] : [pday(m, [mkEx('스쿼트', reps(1, 100, 5))])]; }).sort((a, b) => (a.date < b.date ? -1 : 1));
const lv = (o) => core.levelCheck({ plan: LVP('goals'), planWk: {}, workouts: lvWs([1, 1, 1, 1]), today: '2026-12-23', prof: { parts: ['하체', '가슴'], sets: 3 }, ...o });
test('다음 단계: 4주를 지키고 횟수를 다 채운 종목만 무게를 한 단계 올리자고 한다', () => {
  const r = lv();
  eq([r.status, r.kind, r.n, r.good], ['up', 'kg', 4, 4]);
  eq(r.changes.map((c) => [c.n, c.gs, c.prop, c.from, c.to]), [['스쿼트', 'Lower A', 'kg', 100, 105]], '횟수를 못 채운 벤치는 빠진다');
  const h = lv({ workouts: lvWs([1, 1, 1, 1], { r: 4 }) });
  eq([h.status, h.close.h, h.close.s], ['hold', 0, 3]);
});
test('다음 단계: 못 지킨 주가 많거나 지난주를 못 지켰으면 몇 주 남았는지만 알린다', () => {
  eq([lv({ workouts: lvWs([1, 1, 1, 0]) }).status, lv({ workouts: lvWs([0, 1, 1, 1]) }).status], ['up', 'almost']);
  eq([lv({ workouts: lvWs([0, 1, 1, 1]) }).left, lv({ workouts: lvWs([1, 0, 0, 1]) }).left], [1, 2]);
  eq([lv({ workouts: lvWs([1]) }).status, lv({ workouts: [] }).status, lv({ plan: { days: {} } }).status], ['nolog', 'nolog', 'none']);
  const q = lv({ workouts: lvWs([0, 1, 1, 1, 1]), rest: [core.addDays(PMON, -7)] }); eq([q.n, q.good, q.status], [4, 4, 'hold'], '쉼 주는 세지 않는다. 그 주에 1세트만 한 스쿼트는 아직 올리지 않는다');
});
test('다음 단계: 다친 기록이 있으면 4주 동안 올리지 않고, 다 나았다고 하면 다시 본다', () => {
  const ws = lvWs([1, 1, 1, 1]); ws.push(pday('2026-12-21', [mkEx('스쿼트', reps(3, 100, 5))])); ws[ws.length - 1].note = '발목 부상, 상체만';
  const r = lv({ workouts: ws }); eq([r.status, r.date, r.until], ['hurt', '2026-12-21', '2027-01-19']);
  assert.equal(lv({ workouts: ws, log: { heal: '2026-12-21' } }).status, 'up');
  eq(['발목 통증 있음', '무릎 접질림', '통증 없음', '부상 예방 스트레칭', '컨디션 좋음', ''].map(core.isHurtNote), [true, true, false, false, false, false]);
  assert.notEqual((lv({ injuries: [{ part: '하체', from: '2026-12-01' }] }).changes[0] || {}).g, '하체', '부상 모드인 부위는 올리지 않는다');
});
test('다음 단계: 바꾼 뒤 2주는 기다리고, 버거우면 이전으로 돌아가자고 한다', () => {
  const log = { n: 1, at: '2026-12-15', up: true, kind: 'kg', changes: [{ prop: 'kg', day: 1, n: '스쿼트', from: 95, to: 100, r: 5, lo: 3 }] };
  const w = lv({ log }); eq([w.status, w.until], ['wait', '2027-01-04']);
  const bad = [pday('2026-12-17', [mkEx('스쿼트', reps(3, 100, 2))]), pday('2026-12-21', [mkEx('스쿼트', reps(3, 100, 2))])];
  const b = lv({ log, workouts: bad }); eq([b.status, b.why, b.changes[0].from], ['back', 'heavy', 95]);
  const low = lv({ log: { ...log, at: '2026-12-02', kind: 'sets', changes: [] }, workouts: lvWs([0, 0, 1, 1]) }); eq([low.status, low.why], ['back', 'low']);
  assert.equal(lv({ log: { ack: '2026-12-20' } }).snooze, true); assert.equal(lv({ log: { ack: '2026-12-01' } }).snooze, false);
});
test('다음 단계: 앱 계획은 목표에 모자란 부위에 1세트, 다 차면 다음 목표까지, 체중이 빠지면 늘리지 않는다', () => {
  const A = { plan: LVP('auto'), prof: { parts: ['하체', '가슴'], sets: 6 } };
  const r = lv(A); eq([r.status, r.kind, r.part, r.from, r.to, r.changes.length], ['up', 'sets', '하체', 3, 4, 1]);
  assert.equal(lv({ ...A, weights: [{ date: '2026-12-01', kg: 80 }, { date: '2026-12-22', kg: 78 }] }).status, 'cut');
  assert.equal(lv({ ...A, weights: [{ date: '2026-12-01', kg: 80 }, { date: '2026-12-22', kg: 79.5 }] }).status, 'up');
  eq([lv({ ...A, prof: { parts: ['하체', '가슴'], sets: 3 } }).goalTo, core.SETS_TIER], [6, [6, 10, 14]]);
  const big = { k: 'lift', t: '하체', x: [{ ...pe('스쿼트', 5, 5, 100), p: '하체' }, { ...pe('레그 프레스', 5, 10, 100), p: '하체' }] };
  const ws = [1, 2, 3, 4].map((i) => pday(core.addDays(PMON, -7 * i), [mkEx('스쿼트', reps(5, 100, 5)), mkEx('레그 프레스', reps(5, 100, 10))])).reverse();
  const t = lv({ plan: { v: 1, src: 'auto', at: '', days: { 1: big } }, workouts: ws, prof: { parts: ['하체'], sets: 6 } }); eq([t.status, t.kind, t.from, t.to], ['up', 'tier', 6, 10]);
  assert.equal(lv({ plan: { v: 1, src: 'auto', at: '', days: { 1: big } }, workouts: ws, prof: { parts: ['하체'], sets: 10 } }).status, 'top', '하루에 한 부위 11세트가 끝이다');
});
test('다음 단계: 무게 한 단계와 계획에 넣고 되돌리기', () => {
  eq([core.stepKg('스쿼트', 100), core.stepKg('덤벨 컬', 10), core.stepKg('벤치 프레스 (바벨)', 80), core.toLb(core.stepKg('랫 풀다운 (머신)', core.fromLb(100), 'lb'))], [105, 12, 82.5, 105]);
  const p = LVP('auto'), ch = [{ prop: 's', day: 1, n: '스쿼트', from: 3, to: 4 }];
  const up = core.levelDays(p.days, ch); eq([up[1].x[0].s, p.days[1].x[0].s], [4, 3], '원래 계획은 그대로');
  eq(core.levelDays(up, ch, true), JSON.parse(JSON.stringify(p.days)));
  assert.equal(core.levelDays(up, ch), null, '그사이 바뀐 종목은 건드리지 않는다');
});
test('Worker: /api/goals/step 은 목표 표를 한 단계만 바꾸고, 값이 다르면 아무것도 바꾸지 않는다(가짜 노션)', async () => {
  const w = await loadWorker(); const env = newEnv(); const fake = createFakeNotion(map.dbs); globalThis.fetch = fake.fetch;
  try {
    const row = (n, s, d, kg, sets) => fake.addPage(map.dbs.goals, { [GP.title]: text(n), [GP.session]: { select: { name: s } }, [GP.day]: { multi_select: [{ name: d }] }, [GP.order]: { number: 1 }, [GP.unit]: { select: { name: map.values.unit } }, [GP.weight]: { number: kg }, [GP.sets]: { number: sets }, [GP.reps]: { number: 5 } });
    row('스쿼트', 'Lower A', '월', 100, 3); row('벤치프레스', 'Upper A', '화', 80, 3); row('벤치프레스', 'Upper B', '목', 70, 4);
    const step = (changes, o) => call(w, env, '/api/goals/step', { method: 'POST', body: { changes }, ...(o || {}) });
    const patches = () => fake.calls.filter((c) => c.method === 'PATCH').length;
    const c1 = { n: '스쿼트', s: 'Lower A', prop: 'kg', from: 100, to: 105 }, c2 = { n: '벤치프레스', s: 'Upper B', prop: 's', from: 4, to: 5 };
    assert.equal((await step([c1], { key: 'nope' })).status, 401);
    eq([(await step([])).status, (await step([{ ...c1, to: 120 }])).status, (await step([{ ...c1, prop: 'memo' }])).status, (await step([{ ...c1, n: '없는 것' }])).status], [400, 400, 400, 404]);
    assert.equal((await step([c1, { ...c2, from: 3, to: 4 }])).status, 409); assert.equal(patches(), 0, '하나라도 다르면 아무것도 바꾸지 않는다');
    const r = await step([c1, c2]); assert.equal(r.status, 200);
    eq(r.json.plan.map((x) => [x.n, x.s, x.kg, x.st]), [['스쿼트', 'Lower A', 105, 3], ['벤치프레스', 'Upper A', 80, 3], ['벤치프레스', 'Upper B', 70, 5]]);
    eq(Object.keys(fake.calls.find((c) => c.method === 'PATCH').body.properties).sort(), [GP.date, GP.weight].sort());
    const p = core.planFromGoals(r.json.plan, '2026-12-22', null, {}); eq([p.days[1].x[0].gn, p.days[1].x[0].gs], ['스쿼트', 'Lower A']);
  } finally { globalThis.fetch = realFetch; }
});

// ============ 0.11.0: 유산소 보이기, 노션 바로 고치기, 읽는 단계 ============
const runSet = (sec, km) => ({ kg: null, reps: null, sec, km, type: 'n' });
test('유산소: 종목으로 적은 것, 그날 합계, 풋살을 한 줄씩 준다', () => {
  const t = (w) => core.cardioItems(w).map((x) => x.name + ' ' + x.text);
  eq(t({ exercises: [mkEx('스피닝 (실내 자전거)', [runSet(1200, 2.52)]), mkEx('풀 업', [set(null, 8)])], cardio: null }), ['스피닝 (실내 자전거) 20분, 2.52km']);
  eq(t({ exercises: [], cardio: { min: 20.1, sec: 0, km: 2, steps: 0 } }), ['유산소 20분, 2km']);
  eq(t({ exercises: [mkEx('유산소 기구', [runSet(1206, 2)])] }), ['유산소 20분, 2km']);
  eq(t({ exercises: [], futsal: true, cardio: null }), ['풋살 ']); eq(t({ exercises: [], cardio: { steps: 8507 } }), ['유산소 걸음 8,507보']); eq(t(null), []); eq(t({ exercises: [mkEx('풀 업', [set(null, 8)])] }), []);
});
test('유산소: 노션 세부 기록에서 종목 이름을 되살리고 메모에는 남기지 않는다', () => {
  const w = { note: '무릎 괜찮음', exercises: [mkEx('스피닝 (실내 자전거)', [runSet(1200, 2.52)]), mkEx('트레드밀 (러닝머신)', [runSet(615, 1.5)])], cardio: null };
  const d = core.detailText(w); eq(core.cardioFromDetail(d), [{ name: '스피닝 (실내 자전거)', sec: 1200, km: 2.52 }, { name: '트레드밀 (러닝머신)', sec: 615, km: 1.5 }]);
  assert.equal(core.noteFromDetail(d, false), '무릎 괜찮음'); assert.equal(core.noteFromDetail(core.detailText({ ...w, note: '' }), false), '');
  eq(core.cardioFromDetail('• 유산소: 20분, 2km\n• 풋살 74분, 6km\n• 벤치프레스: 60kg×5\n플랭크: 60초\n러닝머신 오르막'), []); eq(core.parseDetailAll(d, []).sets, {});
});
test('AI 진행: 도중까지 온 답에서 읽은 줄과 나눈 종목만 센다', () => {
  const full = JSON.stringify({ seen: 'TIME 20:00\nDISTANCE 2.52\nCAL "177"', date: '', exercises: [{ raw: 'a', name: '스피닝 (실내 자전거)', sets: [] }, { raw: 'b', name: '풀 업', sets: [] }] });
  const p = (n) => core.peekAi(full.slice(0, n), true), at = (s) => full.indexOf(s) + s.length;
  eq([p(0).s, p(0).lines], ['see', 0]); eq([p(at('20:0')).lines, p(at('2.5')).lines, p(at('2.5')).last], [0, 1, 'TIME 20:00']);
  const a = p(at('177')); eq([a.s, a.lines], ['see', 2]); const b = p(at('"date"')); eq([b.s, b.lines, b.last], ['fill', 3, 'CAL "177"']);
  eq(core.peekAi(full, true).names, ['스피닝 (실내 자전거)', '풀 업']); eq(p(at('풀')).names, ['스피닝 (실내 자전거)']); eq(core.peekAi('{"exercises":[{"name":"벤치', false), { s: 'fill', lines: 0, last: '', names: [] });
});
const sse = (o, stop, size) => {
  const js = JSON.stringify(o), ev = [{ type: 'message_start' }, { type: 'content_block_start', content_block: { type: 'tool_use', name: 'report' } }];
  for (let i = 0; i < js.length; i += size) ev.push({ type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: js.slice(i, i + size) } });
  ev.push({ type: 'message_delta', delta: { stop_reason: stop || 'tool_use' } }, { type: 'message_stop' });
  const all = new TextEncoder().encode(ev.map((e) => 'event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n').join(''));
  return new Response(new ReadableStream({ async start(c) { for (let i = 0; i < all.length; i += 97) { c.enqueue(all.slice(i, i + 97)); if (i % 970 === 0) await new Promise((r) => setTimeout(r, 40)); } c.close(); } }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
};
test('Worker: live 로 부르면 읽는 단계를 한 줄씩 보내고, 막히면 다른 모델로 다시 읽는다', async () => {
  const w = await loadWorker(), seen = [], jpg = '/9j/' + 'A'.repeat(100), env = newEnv({ CLAUDE_API_KEY: 'test-claude', AI_DAY_MAX: 1000 });
  const out = { seen: 'TIME 20:00\nDISTANCE 2.52', ...aiOut({ exercises: [aiEx('자전거', '스피닝 (실내 자전거)', [aiSet({ min: 20, km: 2.52 })], { part: '유산소', kind: 'c' })] }) };
  const go = async (b) => { const r = await w.fetch(new Request('https://wm.test/api/parse', { method: 'POST', headers: { 'x-app-key': env.APP_KEY }, body: JSON.stringify({ today: '2026-12-23', names: [], recent: [], live: 1, ...b }) }), env); return { r, l: (await r.text()).trim().split('\n').map((x) => JSON.parse(x)) }; };
  let plan = [];
  globalThis.fetch = async (u, o) => { seen.push(JSON.parse(o.body)); return plan.shift()(); };
  try {
    plan = [() => sse(out, '', 6)];
    const a = await go({ photos: [jpg] }), k = a.l.map((x) => x.s);
    assert.ok(/ndjson/.test(a.r.headers.get('content-type'))); assert.equal(seen[0].stream, true); assert.equal(k[0], 'got'); assert.equal(k[k.length - 1], 'done');
    assert.ok(k.indexOf('see') > 0 && k.indexOf('fill') > k.indexOf('see'), k.join()); eq(a.l[a.l.length - 1].result, out); assert.ok(!JSON.stringify(a.l).includes('test-claude'));
    plan = [() => new Response('{}', { status: 529 }), () => sse(out, '', 40)];
    const b = await go({ text: '자전거 20분' }); assert.ok(b.l.some((x) => x.s === 'again')); assert.equal(b.l[b.l.length - 1].s, 'done'); assert.notEqual(seen[1].model, seen[2].model);
    plan = [() => sse(out, 'max_tokens', 60), () => sse(out, 'max_tokens', 60)];
    const c = await go({ photos: [jpg] }), f = c.l[c.l.length - 1]; eq([f.s, f.status], ['fail', 502]); assert.ok(/나눠서/.test(f.error));
    const d = await go({ photos: ['x'] }); eq([d.r.status, d.l[0].ok], [400, false]); // 막힌 요청은 흘려 보내지 않는다
  } finally { globalThis.fetch = realFetch; }
});
test('Worker: 있는 날에 덧붙인 기록은 adds, 바뀐 기록은 아니고, 저장 뒤 지문은 다시 읽은 것과 같다', async () => {
  const w = await loadWorker(), env = newEnv(); seedFake();
  const names = ['스쿼트', '벤치프레스', '랫풀다운(머신)', '풋살', '케이블 크런치'], rec = (x) => core.toDayRecord({ date: '2026-12-22', time: '08:00', title: '', note: '컨디션 보통', hevyUrl: '', cardio: null, futsal: false, exercises: [mkEx('벤치프레스', [set(60, 10), set(60, 9)])], ...x }, { goalNames: names });
  const save = async (mode, r) => (await call(w, env, '/api/save', { method: 'POST', body: { mode, record: r } })).json;
  try {
    const r0 = rec({}), c0 = await save('commit', r0); assert.ok(c0.sig);
    const same = await save('preview', r0); eq([same.diffs, same.words, same.sig === c0.sig], [[], false, true]);
    const row = (await call(w, env, '/api/records?from=2026-12-22')).json.records[0]; assert.equal(NT.sigOf(row), c0.sig, '폰에서 센 지문과 같다');
    const bench = mkEx('벤치프레스', [set(60, 10), set(60, 9)]), bike = mkEx('스피닝 (실내 자전거)', [runSet(1200, 2.52)]);
    const add = await save('preview', rec({ exercises: [bench, bike] })); assert.equal(add.adds, true); assert.ok(add.diffs.length > 0);
    assert.equal((await save('preview', rec({ exercises: [bench, mkEx('벤치프레스', [set(60, 8)])] }))).adds, true, '세트를 더함');
    assert.equal((await save('preview', rec({ exercises: [mkEx('벤치프레스', [set(60, 10)]), bike] }))).adds, false, '세트가 빠짐');
    assert.equal((await save('preview', rec({ exercises: [bench, bike], note: '' }))).adds, false, '메모가 빠짐');
    const memo = await save('preview', rec({ note: '컨디션 보통 / 어깨 좋음' })); eq([memo.diffs, memo.words, memo.adds], [[], true, true]);
    const c1 = await save('commit', rec({ exercises: [bench, bike] })); eq([c1.created, c1.sig !== c0.sig], [false, true]);
    assert.equal((await save('preview', r0)).adds, false, '유산소가 빠짐');
  } finally { globalThis.fetch = realFetch; }
});

// ============ 식단멱살과 체중, 체성분 같이 보기 (0.12.0) ============
const loadBL = () => { const g = { WM: {}, crypto: globalThis.crypto }; new Function('globalThis', fs.readFileSync(path.join(root, 'www', 'js', 'bodylink.js'), 'utf8'))(g); return g.WM.bodylink; };
test('체중 같이 보기: 연결하면 보낼 것을 보내고, 온 것을 합치고, 보내는 사이 고친 날은 남긴다', async () => {
  const BL = loadBL(), m = new Map(), store = { getSetting: async (k, d) => (m.has(k) ? structuredClone(m.get(k)) : d), setSetting: async (k, v) => { m.set(k, structuredClone(v)); }, del: async (s, k) => { m.delete(k); } };
  let list = [{ date: '2026-12-01', kg: 74, fat: null, muscle: null }], now = Date.parse('2026-12-20T00:00:00Z'), reply = null; const sent = [];
  const x = BL.create({ store, now: () => now, fetch: async (u, o) => { const p = new URL(u).pathname; if (p === '/auth/poll') return Response.json(reply || { ok: false }); sent.push({ p, h: o.headers.Authorization, b: JSON.parse(o.body) }); return reply(p, sent[sent.length - 1].b); } });
  const io = { get: () => list, set: async (l) => { list = l; } };
  await x.mark('2026-12-01'); assert.equal(m.size, 0, '연결 전에는 아무것도 적지 않는다'); assert.equal(await x.sync(io), 0); assert.equal(sent.length, 0);
  const b = x.begin(true); await b.saved; assert.ok(/^https:\/\/diet-ai-macro\.ahfifa88\.workers\.dev\/auth\/start\?app=workout&m=app&n=[A-Za-z0-9]{24}$/.test(b.url));
  assert.equal(await x.check(b.n, list), null); reply = { ok: true, token: 'full' }; assert.equal(await x.check(b.n, list), null, '체중 열쇠가 아니면 받지 않는다');
  reply = { ok: true, kind: 'body', token: 't1', who: 'ab***@x.com' }; assert.equal((await x.check(b.n, list)).who, 'ab***@x.com');
  reply = async () => { await x.mark('2026-12-01'); return Response.json({ ok: true, next: 7, more: false, diet: 1, items: [{ day: '2026-12-01', updated: 1, kg: 70, by: 'diet' }, { day: '2026-12-10', updated: 1, kg: 75, fat: 17, muscle: 35, score: 80, by: 'diet' }] }); };
  now += 1000; const first = x.sync(io); reply = ((r0) => async (...a) => { const r = await r0(...a); reply = async () => Response.json({ ok: true, next: 9, more: false, diet: 1, items: [] }); return r; })(reply);
  assert.equal(await first, 1); eq([sent[0].p, sent[0].h, sent[0].b.changes[0].day], ['/api/body', 'Bearer t1', '2026-12-01']);
  eq(list, [{ date: '2026-12-01', kg: 74, fat: null, muscle: null }, { date: '2026-12-10', kg: 75, by: 'diet', fat: 17, muscle: 35, score: 80 }]); assert.equal(sent.length, 2, '남은 날을 이어서 보냈다'); eq(m.get('bodyDirty'), {});
  reply = async () => Response.json({ error: 'x', code: 'auth' }, { status: 401 }); await assert.rejects(x.sync(io), (e) => e.code === 'auth'); eq([m.get('bodyLink').token, m.get('bodyLink').lost], ['', true]); assert.equal(await x.sync(io), 0, '끊긴 뒤에는 부르지 않는다');
});
test('체중 같이 보기: 모두에게 열기 전에는 연결 키가 있는 폰에서만 보이고, 열쇠는 백업 파일에 안 들어간다', () => {
  const card = (ai) => { const S = { ai, weights: [] }, g = { WM: { core, store: {}, ui: { S, ICON: {}, esc: (s) => s, mdLabel: (s) => s, dowOf: () => '' }, mods: {}, bodylink: loadBL() } }; new Function('globalThis', fs.readFileSync(path.join(root, 'www', 'js', 'body.js'), 'utf8'))(g); return g.WM.mods.body.sheets.body(); };
  assert.ok(card(true).includes('구글로 연결하기')); assert.ok(!card(false).includes('식단멱살')); assert.ok(!card(false).includes('인바디 사진으로'));
  const keys = /const BACKUP_KEYS = \[([^\]]+)\]/.exec(fs.readFileSync(path.join(root, 'www', 'js', 'my.js'), 'utf8'))[1]; for (const k of ['bodyLink', 'bodyDirty', 'bodyPend']) assert.ok(!keys.includes(k));
  assert.ok(fs.readFileSync(path.join(root, 'tools', 'patch-android.js'), 'utf8').includes('android:host="body"'));
});
test('인바디 사진: 읽은 값을 입력란에 맞추고, 안 맞거나 못 읽은 것을 알려 준다', () => {
  const g = { WM: { core, store: {}, ui: { S: {}, ICON: {}, esc: (s) => s }, mods: {}, bodylink: {} } }; new Function('globalThis', fs.readFileSync(path.join(root, 'www', 'js', 'body.js'), 'utf8'))(g); const f = g.WM.mods.body.fromPhoto, T = '2026-12-23';
  const r = { is_body: true, date: '2026-12-20', weight: 74.1, smm: 35.4, fat_kg: 12.5, fat_pct: 16.9, bmr: 1701, visceral: 5, score: 82 };
  const a = f(r, T); eq([a.draft.date, a.draft.kg, a.draft.fat, a.draft.muscle, a.draft.score, a.bad], ['2026-12-20', '74.1', '16.9', '35.4', 82, false]);
  assert.ok(f({ ...r, fat_pct: 26.9 }, T).bad, '체지방량과 안 맞음'); assert.equal(f({ ...r, fat_pct: null }, T).draft.fat, '16.9', '체지방량으로 채움');
  const b = f({ ...r, date: '2027-01-01', smm: null, bmr: 99999 }, T); assert.equal(b.draft.date, undefined); assert.ok(/골격근량, 날짜/.test(b.msg)); assert.equal(b.draft.bmr, null);
  assert.equal(f({ ...r, is_body: false }, T), null); assert.equal(f({ ...r, weight: null }, T), null);
});
test('Worker: 인바디 사진은 앱 키가 있어야 읽고, 앞 모델이 막히면 다음 모델로', async () => {
  const w = await loadWorker(), env = newEnv({ CLAUDE_API_KEY: 'test-claude' }), jpg = '/9j/' + 'A'.repeat(80), out = { is_body: true, date: null, weight: 74.1, smm: 35.4, fat_kg: null, fat_pct: 16.9, bmr: null, visceral: null, score: null }; let n = 0; const seen = [];
  globalThis.fetch = async (u, o) => { seen.push(JSON.parse(o.body)); return n++ ? Response.json({ content: [{ type: 'tool_use', name: 'report', input: out }] }) : Response.json({}, { status: 529 }); };
  try {
    assert.equal((await call(w, env, '/api/body-photo', { method: 'POST', key: false, body: { photos: [jpg] } })).status, 401); assert.equal((await call(w, env, '/api/body-photo', { method: 'POST', body: {} })).status, 400); assert.equal(seen.length, 0);
    const r = await call(w, env, '/api/body-photo', { method: 'POST', body: { photos: [jpg] } }); eq([r.status, r.json.result], [200, out]); assert.notEqual(seen[0].model, seen[1].model); assert.equal(seen[1].messages[0].content[0].type, 'image'); assert.ok(seen[1].tools[0].input_schema.properties.weight);
  } finally { globalThis.fetch = realFetch; }
});

// ============ 총볼륨, 유산소, 복근 (0.13.0) ============
const evid = require(path.join(root, 'www', 'js', 'evid.js'));
const lift = (date, ...exs) => ({ date, exercises: exs });
test('볼륨: 워밍업을 빼고, 풀 업과 딥스는 몸무게만큼, 어시스트는 도움 무게를 뺀다', () => {
  const W = [{ date: '2026-11-01', kg: 70 }, { date: '2026-12-10', kg: 72 }];
  assert.equal(core.dayVol(lift('2026-12-01', mkEx('벤치 프레스 (바벨)', [set(40, 10, 'w'), set(60, 10), set(60, 8)])), W), 1080);
  assert.equal(core.exLoadVol('풀 업', [set(null, 10)], 70), 700);
  assert.equal(core.exLoadVol('풀 업', [set(10, 5)], 70), 400);
  assert.equal(core.exLoadVol('풀 업 (어시스트)', [set(20, 10)], 70), 500);
  assert.equal(core.exLoadVol('푸시 업', [set(null, 10)], 80), 520);
  assert.equal(core.exLoadVol('풀 업', [set(null, 10)], 0), 0); // 체중을 모르면 0
  eq([core.bwAt(W, '2026-10-01'), core.bwAt(W, '2026-12-01'), core.bwAt(W, '2026-12-20'), core.bwAt([], '2026-12-20')], [70, 70, 72, 0]);
});
test('볼륨: 한 주를 부위로 나누고, 벤치는 팔과 어깨에 간접 0.5세트를 더한다', () => {
  const v = core.weekVol([lift('2026-12-15', mkEx('벤치 프레스 (바벨)', [set(60, 10), set(60, 10)]), mkEx('랫 풀다운 (케이블)', [set(40, 10), set(40, 10)])), lift('2026-12-22', mkEx('스쿼트 (바벨)', [set(100, 5)]))], '2026-12-14', {});
  eq([v.total, v.parts['가슴'], v.parts['등'], v.parts['하체'], v.days], [2000, 1200, 800, 0, 1]);
  eq([v.sets['가슴'], v.ind['팔'], v.ind['어깨']], [2, 2, 1]);
});
test('목표 볼륨: 직접 정한 값이 먼저, 추천은 한 번에 20%까지, 쉬는 부위는 합계에서 뺀다', () => {
  const ws = ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'].map((d) => lift(d, mkEx('스쿼트 (바벨)', [set(100, 5), set(100, 5)]), mkEx('벤치 프레스 (바벨)', Array.from({ length: 12 }, () => set(50, 10)))));
  const o = { parts: ['하체', '가슴', '등'], sets: 10 }, g = core.volGoals(ws, '2026-12-21', o);
  eq([g['하체'].full, g['하체'].rec, g['하체'].avg], [5000, 1200, 1000]); // 10세트 분량은 5,000 이지만 이번에는 1.2배까지
  assert.equal(g['가슴'].rec, 6300); // 이미 12세트를 하고 있으면 5% 위
  eq([g['등'].kg, g['팔'].kg], [null, null]); assert.equal(g.total, 7500);
  const h = core.volGoals(ws, '2026-12-21', { ...o, vg: { 하체: 3000 }, injuries: [{ part: '가슴', from: '2026-12-20', to: '2027-01-10' }] });
  eq([h['하체'].kg, h['하체'].own, h['가슴'].hurt, h.total], [3000, true, true, 3000]);
  eq([core.volVerdict(100, 100, 8, 10), core.volVerdict(120, 100, 3, 10), core.volVerdict(80, 100, 10, 10), core.volVerdict(50, 100, 5, 10), core.volVerdict(0, 100, 0, 10), core.volVerdict(50, null, 2, 6)], ['done', 'fewsets', 'light', 'go', 'none', 'free']);
});
test('유산소: 숨찬 1분은 2분, 시간이 없으면 거리로 어림하고, 고친 값이 먼저다', () => {
  const ws = [{ date: '2026-12-15', exercises: [], futsal: true, cardio: { min: 60, km: 5 } }, { date: '2026-12-16', exercises: [], futsal: false, cardio: { min: 30, km: 2.5 } }, { date: '2026-12-17', exercises: [], futsal: true, cardio: { km: 5 } }];
  const c = core.cardioWeek(ws, '2026-12-14', { weights: [{ date: '2026-12-01', kg: 60 }] });
  eq(c.items.map((x) => [x.lv, x.min, x.guess, x.eq]), [['h', 60, false, 120], ['m', 30, false, 30], ['h', 70, true, 140]]);
  eq([c.eq, c.kcal, c.days, c.guess], [290, c.mm, 3, 1]);
  const f = core.cardioWeek(ws, '2026-12-14', { fix: { '2026-12-15|풋살': { f: 'm' }, '2026-12-17|풋살': { min: 90 } } });
  eq(f.items.map((x) => [x.lv, x.min, x.eq]), [['m', 60, 60], ['m', 30, 30], ['h', 90, 180]]);
});
test('유산소: 달리기만 지난 30일 가장 긴 거리와 견준다', () => {
  const run = (date, km, min) => ({ date, exercises: [], futsal: false, cardio: { km, min } });
  eq(core.runJump([run('2026-12-01', 5, 30), run('2026-12-15', 8, 48)], '2026-12-14'), { date: '2026-12-15', km: 8, prev: 5, times: 1.6, hard: false });
  assert.equal(core.runJump([run('2026-12-01', 5, 30), run('2026-12-15', 5.4, 33)], '2026-12-14'), null);
  assert.equal(core.runJump([run('2026-12-01', 2, 24), run('2026-12-15', 6, 72)], '2026-12-14'), null); // 걷기는 보지 않는다
});
test('복근: 근육을 지킨다고 보고 단계마다 줄일 무게와 기간을 낸다', () => {
  const p = core.absPlan({ kg: 72, fat: 16, sex: 'm', h: 173, goal: 12 });
  eq([p.lean, p.at, p.next.pct, p.goal.pct, p.goal.to, p.goal.lose, p.ffmi], [60.5, 0, 15, 12, 68.7, 3.3, 20.2]);
  assert.ok(p.goal.wkFast < p.goal.wk && p.goal.wk < p.goal.wkSlow); eq([p.protLo, p.protBase], [139, 115]);
  assert.equal(core.absPlan({ kg: 55, fat: 17, sex: 'f' }).next, null); assert.equal(core.absPlan({ kg: 70, fat: 0, sex: 'm' }), null);
  const t = core.bodyTrend([{ date: '2026-11-20', kg: 72, fat: 18, muscle: 33 }, { date: '2026-12-18', kg: 71, fat: 17, muscle: 33.2 }]);
  eq([t.days, t.kg, t.fatKg, t.mus, t.rate], [28, -1, -0.9, 0.2, -0.35]);
  assert.equal(core.bodyTrend([{ date: '2026-12-18', kg: 71, fat: 17 }]), null);
});
test('근거: 기준마다 등급과 https 출처가 있다', () => {
  eq(Object.keys(evid), ['vol', 'cardio', 'abs', 'app', 'tube']);
  for (const [k, e] of Object.entries(evid)) for (const [g, t, b, l] of e.items) {
    assert.ok(['vol', 'cardio', 'abs'].includes(k) ? [1, 2, 3].includes(g) : g === 0, t); assert.ok(t && b.length > 10 && l.length, t);
    for (const [n, u] of l) assert.ok(n && /^https:\/\/[^\s]+$/.test(u), t + ' ' + u);
  }
});
test('볼륨 화면: index 와 백업에 들어 있고, 서버로 보내는 코드가 없다', () => {
  const idx = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8'), at = (n) => idx.indexOf('js/' + n + '.js'), v = fs.readFileSync(path.join(root, 'www', 'js', 'vol.js'), 'utf8');
  assert.ok(at('evid') > 0 && at('app') < at('vol') && at('vol') < at('my'));
  assert.ok(/BACKUP_KEYS = \[[^\]]*'cdFix'/.test(fs.readFileSync(path.join(root, 'www', 'js', 'my.js'), 'utf8')));
  assert.ok(!/fetch\(|WM\.api|api\./.test(v)); assert.ok(/부위별 목표 볼륨/.test(fs.readFileSync(path.join(root, 'www', 'privacy.html'), 'utf8')));
});

// ============ 0.14.0: 캘린더 하루 기록을 세트 표로, 종목 하나만 고치기 (2026-12-23) ============
test('noteTrim: 메모에서 그날 종목과 같은 유산소 줄만 뺀다', () => {
  const exs = [mkEx('벤치 프레스 (바벨)', [set(60, 5)]), mkEx('유산소 기구', [{ kg: null, reps: null, sec: 1206, km: 2, type: 'n' }])];
  assert.equal(core.noteTrim('유산소 기구: 20.1분, 2km', exs), '');
  assert.equal(core.noteTrim('어깨 뻐근함\n유산소 기구: 20.1분, 2km\n다음엔 천천히', exs), '어깨 뻐근함\n다음엔 천천히');
  assert.equal(core.noteTrim('어깨 뻐근함 / 유산소 기구: 20.1분, 2km', exs), '어깨 뻐근함');
  assert.equal(core.noteTrim('스피닝: 20분, 2.5km', exs), '스피닝: 20분, 2.5km'); // 그날 종목에 없으면 남긴다
  assert.equal(core.noteTrim('유산소 기구가 삐걱거림', exs), '유산소 기구가 삐걱거림');
  assert.equal(core.noteTrim('컨디션 좋음', []), '컨디션 좋음');
});
test('noteFromDetail: 노션 메모 줄에 든 유산소 줄은 종목과 겹치면 뺀다. 메모 줄은 종목으로 읽지 않는다', () => {
  const d = '◦ 메모: 유산소 기구: 20.1분, 2km\n◦ 어깨 뻐근함\n• 유산소 기구: 20.1분, 2km';
  assert.equal(core.noteFromDetail(d, true), '어깨 뻐근함');
  assert.equal(core.cardioFromDetail(d).length, 1);
  assert.equal(core.cardioLine('◦ 스피닝: 20분, 2km'), null);
});
test('bestSet: 가장 무거운 본세트, 같으면 횟수가 많은 것', () => {
  assert.equal(core.bestSet([set(60, 5), set(80, 3), set(80, 5), set(75, 4)]), 2);
  assert.equal(core.bestSet([set(100, 1, 'w'), set(60, 5), set(70, 3)]), 2);
  assert.equal(core.bestSet([set(30, 10), set(30, 10)]), -1);
  assert.equal(core.bestSet([set(30, 10)]), -1);
});
// rec.js 와 cal.js 를 가짜 화면으로 띄운다
function dayScreen(workouts, opt) {
  opt = opt || {};
  const S = { workouts, weights: [], myEx: [], parts: {}, units: {}, prof: {}, goals: [], cal: {}, routines: [], configured: false, sheet: null }, saved = [], toasts = [];
  const doc = { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, body: { classList: { toggle() {} } } };
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ui = {
    S, esc, core, toNum: (v) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : null; }, nonEmpty: (s) => !!String(s || '').trim(),
    ICON: {}, partDict: () => ({}), unitFor: () => opt.unit || 'kg', wNum: (kg, u) => (u === 'lb' ? core.toLb(kg) : core.round1(kg)), setsLine: () => '', mdLabel: (d) => d, dowOf: () => '화', dayKind: () => 'lift', isLiftDay: () => true,
    weekOf: () => ({ rest: true, total: 0 }), signal: () => '', extrasCardio: () => null, render() {}, renderSheet() {}, openSheet(n) { S.sheet = n; }, closeSheet() { S.sheet = null; }, goTab(t) { S.tab = t; }, toast: (m, ms, act) => toasts.push({ m, act }),
    saveWorkout: async (w) => { saved.push(JSON.parse(JSON.stringify(w))); const i = S.workouts.findIndex((x) => x.date === w.date); S.workouts[i] = w; return { msg: '저장했어요', openDiff: false }; },
  };
  const WM = { ui, core, store: { setSetting: async () => {}, setDict: async () => {} }, exdb: { find: () => null }, mods: {} };
  const box = { WM, document: doc, console, scrollTo() {}, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} };
  const vm = require('vm'); vm.createContext(box);
  for (const f of ['rec.js', 'cal.js']) vm.runInContext(fs.readFileSync(path.join(root, 'www', 'js', f), 'utf8'), box);
  const cal = box.WM.mods.cal, rec = box.WM.mods.rec;
  return { S, saved, toasts, cal, rec, act: (a, ds) => cal.act(a, null, ds || {}), type: (f, si, value) => cal.input({ dataset: { dx: f, si: String(si) }, value }) };
}
const DAY = '2026-12-22', plain = (x) => JSON.parse(JSON.stringify(x));
const benchDay = () => ({
  date: DAY, time: '19:10', title: '가슴', note: '유산소 기구: 20.1분, 2km', seen: 'sig-1', futsal: false, cardio: null, source: 'notion',
  exercises: [
    { name: '벤치 프레스 (바벨)', src: '바벨 벤치', note: '어깨 조심', sets: [set(60, 5), set(80, 5), set(80, 5), set(80, 3), { ...set(75, 4), type: 'd', rpe: 9 }] },
    { name: '케이블 플라이 크로스오버', note: '', sets: [set(30, 10), set(30, 9)] },
    { name: '유산소 기구', note: '', sets: [{ kg: null, reps: null, sec: 1207, km: 2, type: 'n' }] },
  ],
});
test('캘린더: 종목마다 세트를 한 줄씩 보이고 가장 무거운 세트를 표시한다', () => {
  const p = dayScreen([benchDay()]);
  p.S.cal = { month: '2026-12', sel: DAY };
  const h = p.cal.html();
  assert.equal((h.match(/class="dxr num/g) || []).length, 8); assert.equal((h.match(/dxr num best/g) || []).length, 2);
  assert.ok(/60<small>kg<\/small><\/span><span>5<small>회<\/small><\/span><span>300<small>kg/.test(h));
  assert.ok(/20\.1<small>분/.test(h) && /6<small>km\/h/.test(h)); assert.ok(!/메모: 유산소 기구/.test(h));
  assert.ok(/메모: 어깨 조심/.test(h));
});
test('종목 하나 고치기: 바꾼 세트만 바뀌고 다른 세트, 다른 종목, 원래 이름, 노션 지문은 그대로다', async () => {
  const p = dayScreen([benchDay()]);
  await p.act('exedit', { date: DAY, i: '0', si: '3' });
  assert.equal(p.S.sheet, 'exedit'); assert.equal(p.S.dx.at, 3);
  p.type('reps', 3, '4'); await p.act('exsave');
  assert.equal(p.saved.length, 1);
  const w = p.saved[0], want = benchDay(); want.exercises[0].sets[3].reps = 4;
  eq(w.exercises, want.exercises); // 드롭 세트 표시(d), rpe, src, 1207초도 그대로
  assert.equal(w.seen, 'sig-1'); assert.equal(w.time, '19:10'); assert.equal(w.source, 'manual'); assert.equal(w.note, '');
  assert.equal(p.S.sheet, null);
  await p.toasts[p.toasts.length - 1].act.fn(); // 되돌리기
  eq(p.saved[1].exercises, benchDay().exercises);
});
test('종목 하나 고치기: 세트 더하기, 지우기, 올리기, 워밍업, 처음 값으로, 종목 빼기', async () => {
  const p = dayScreen([benchDay()]), rows = () => plain(p.S.dx.e.sets.map((s) => [s.kg, s.reps, s.type]));
  await p.act('exedit', { date: DAY, i: '1', si: '1' });
  await p.act('exstep', { f: 'kg', d: '2.5' }); await p.act('exaddset'); await p.act('exw', { si: '0' });
  eq(rows(), [['30', '10', 'w'], ['32.5', '9', 'n'], ['32.5', '9', 'n']]);
  await p.act('exreset'); eq(rows(), [['30', '10', 'n'], ['30', '9', 'n']]);
  await p.act('exsave'); assert.equal(p.saved.length, 0); assert.ok(/바뀐 것이 없어요/.test(p.toasts.pop().m));
  await p.act('exedit', { date: DAY, i: '1' }); await p.act('exdelset', { si: '0' }); await p.act('exdelset', { si: '0' }); // 마지막 하나는 안 지운다
  assert.equal(p.S.dx.e.sets.length, 1); await p.act('exsave'); eq(p.saved[0].exercises[1].sets, [set(30, 9)]);
  await p.act('exedit', { date: DAY, i: '1' }); await p.act('exdrop'); eq(p.saved[1].exercises.map((e) => e.name), ['벤치 프레스 (바벨)', '유산소 기구']);
});
test('종목 하나 고치기: 횟수가 비면 저장하지 않고, 그 사이 기록이 바뀌면 덮지 않는다', async () => {
  const p = dayScreen([benchDay()]);
  await p.act('exedit', { date: DAY, i: '0' }); p.type('reps', 1, ''); await p.act('exsave');
  assert.equal(p.saved.length, 0); assert.ok(/2번째 세트에 횟수를/.test(p.toasts.pop().m));
  p.type('reps', 1, '6'); p.S.workouts[0] = { ...benchDay(), exercises: [mkEx('벤치 프레스 (바벨)', [set(90, 1)])] };
  await p.act('exsave'); assert.equal(p.saved.length, 0); assert.ok(/그 사이 기록이 바뀌었어요/.test(p.toasts.pop().m));
});
test('종목 하나 고치기: 유산소는 시간과 거리만, 파운드 종목은 안 건드린 세트의 kg 이 그대로다', async () => {
  const p = dayScreen([benchDay()]);
  await p.act('exedit', { date: DAY, i: '2' }); p.type('min', 0, '25'); await p.act('exsave');
  eq(p.saved[0].exercises[2].sets, [{ kg: null, reps: null, sec: 1500, km: 2, type: 'n' }]);
  const d = benchDay(); d.exercises = [mkEx('레그 프레스', [set(45.3, 10), set(45.3, 8)])];
  const q = dayScreen([d], { unit: 'lb' });
  await q.act('exedit', { date: DAY, i: '0' }); q.type('reps', 1, '9'); await q.act('exsave');
  eq(q.saved[0].exercises[0].sets[0], set(45.3, 10)); assert.equal(q.saved[0].exercises[0].sets[1].reps, 9);
});
test('하루 전체 고치기: 손대지 않은 세트는 드롭 세트 표시와 초까지 그대로 저장한다', async () => {
  const p = dayScreen([benchDay()]);
  p.rec.loadEdit(DAY); assert.equal(p.S.rec.note, '');
  p.S.rec.exs[0].sets[0].kg = '62.5'; await p.rec.act('rfinish', null, {});
  assert.equal(p.saved.length, 1);
  const want = benchDay().exercises.map((e) => e.sets); want[0][0].kg = 62.5;
  eq(p.saved[0].exercises.map((e) => e.sets), want);
});

// ============ 실행 ============
(async () => {
  let pass = 0, fail = 0, skip = 0;
  const failures = [];
  for (const t of queue) {
    if (t.skip) { skip++; console.log('  건너뜀  ' + t.name + ' (tests/fixtures/private 없음)'); continue; }
    try { await t.fn(); pass++; console.log('  통과  ' + t.name); }
    catch (e) { fail++; failures.push({ name: t.name, e }); console.log('  실패  ' + t.name + '\n        ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n        ')); }
  }
  globalThis.fetch = realFetch;
  if (hasPrivate) console.log('\n비공개 결과: 주별 게이지 일치 ' + (privInfo.weeks || '?') + ', 11주 점수 ' + (privInfo.scores || '?'));
  console.log('\n요약: 통과 ' + pass + ', 실패 ' + fail + ', 건너뜀 ' + skip + (hasPrivate ? ' (비공개 시험 포함)' : ' (비공개 시험은 건너뜀)'));
  process.exit(fail ? 1 : 0);
})();
