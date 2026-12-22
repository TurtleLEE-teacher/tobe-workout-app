/* 운동멱살 exdb.js: 기본 종목 사전. 이름은 Hevy 한국어판 표기를 따른다(2026-12-22 0.6.0, 헤비에 없는 2개만 같은 모양으로 지었다).
 * p 부위: 하체, 가슴, 등, 어깨, 후면어깨, 팔, 복근, 유산소
 * q 기구: 바벨, 덤벨, 머신, 케이블, 스미스, 맨몸, 밴드, 기타
 * m 입력: w 무게와 횟수, b 맨몸 횟수(무게는 더할 때만), t 시간(초), c 유산소(분, km)
 * k 찾기 낱말(영어 이름 등), en 헤비 영어 이름(다른 앱 CSV 를 정확히 잇는다), old 0.5.0 까지 쓰던 이름과 흔히 부르는 이름(; 로 나눈다. 옛 기록을 새 이름으로 잇고 찾기에도 쓴다)
 * 부위는 core.partOf 와 어긋나면 안 된다(시험이 본다). partOf 가 모르는 이름만 사전 부위로 정해진다. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WM = root.WM || {}; root.WM.exdb = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const L = [
    // 가슴
    ['벤치 프레스 (바벨)', '가슴', '바벨', 'w', 'bench press', 'Bench Press (Barbell)'],
    ['벤치 프레스 (덤벨)', '가슴', '덤벨', 'w', 'dumbbell bench press', 'Bench Press (Dumbbell)', '덤벨 프레스'],
    ['벤치 프레스 (스미스 머신)', '가슴', '스미스', 'w', 'smith machine bench press', 'Bench Press (Smith Machine)'],
    ['벤치 프레스 - 좁은 그립 (바벨)', '가슴', '바벨', 'w', '', 'Bench Press - Close Grip (Barbell)', '클로즈 그립 벤치 프레스'],
    ['인클라인 벤치 프레스 (바벨)', '가슴', '바벨', 'w', 'incline bench press', 'Incline Bench Press (Barbell)'],
    ['인클라인 벤치 프레스 (덤벨)', '가슴', '덤벨', 'w', 'incline dumbbell bench press', 'Incline Bench Press (Dumbbell)', '인클라인 덤벨 프레스'],
    ['인클라인 벤치 프레스 (스미스 머신)', '가슴', '스미스', 'w', 'incline smith bench press', 'Incline Bench Press (Smith Machine)'],
    ['디클라인 벤치 프레스 (바벨)', '가슴', '바벨', 'w', 'decline bench press', 'Decline Bench Press (Barbell)'],
    ['디클라인 벤치 프레스 (덤벨)', '가슴', '덤벨', 'w', '', 'Decline Bench Press (Dumbbell)'],
    ['디클라인 벤치 프레스 (머신)', '가슴', '머신', 'w', '', 'Decline Bench Press (Machine)'],
    ['체스트 프레스 (머신)', '가슴', '머신', 'w', 'chest press', 'Chest Press (Machine)'],
    ['인클라인 체스트 프레스 (머신)', '가슴', '머신', 'w', 'incline chest press', 'Incline Chest Press (Machine)'],
    ['아이소 레터럴 디클라인 프레스 (머신)', '가슴', '머신', 'w', 'iso lateral decline press', '', '아이소 래터럴 디클라인 프레스 (머신)'],
    ['아이소 레터럴 체스트 프레스 (머신)', '가슴', '머신', 'w', 'iso lateral chest press', 'Iso-Lateral Chest Press (Machine)', '아이소 래터럴 체스트 프레스 (머신);레터럴 체스트 프레스 (머신)'],
    ['버터플라이 (펙덱)', '가슴', '머신', 'w', 'pec deck butterfly', 'Butterfly (Pec Deck)', '펙덱 플라이'],
    ['체스트 플라이 (머신)', '가슴', '머신', 'w', '', 'Chest Fly (Machine)'],
    ['케이블 플라이 크로스오버', '가슴', '케이블', 'w', 'cable crossover fly', 'Cable Fly Crossovers', '케이블 크로스오버'],
    ['로우 케이블 플라이 크로스오버', '가슴', '케이블', 'w', '', 'Low Cable Fly Crossovers'],
    ['체스트 플라이 (덤벨)', '가슴', '덤벨', 'w', 'dumbbell fly', 'Chest Fly (Dumbbell)', '플라이 (덤벨);덤벨 플라이'],
    ['인클라인 체스트 플라이 (덤벨)', '가슴', '덤벨', 'w', 'incline fly', 'Incline Chest Fly (Dumbbell)', '인클라인 플라이 (덤벨)'],
    ['체스트 딥스', '가슴', '맨몸', 'b', 'dips chest dip', 'Chest Dip', '딥스'],
    ['체스트 딥스 (어시스트)', '가슴', '머신', 'w', 'assisted dip', 'Chest Dip (Assisted)', '어시스트 딥스 (머신)'],
    ['푸쉬 업', '가슴', '맨몸', 'b', 'push up pushup', 'Push Up', '푸시업;팔굽혀펴기'],
    ['인클라인 푸쉬 업', '가슴', '맨몸', 'b', 'incline push up', 'Incline Push Ups', '인클라인 푸시업'],
    ['디클라인 푸쉬 업', '가슴', '맨몸', 'b', '', 'Decline Push Up', '디클라인 푸시업'],
    ['체스트 프레스 (밴드)', '가슴', '밴드', 'w', 'band chest press', 'Chest Press (Band)'],
    // 등
    ['풀 업', '등', '맨몸', 'b', 'pull up pullup', 'Pull Up', '턱걸이;풀업'],
    ['친 업', '등', '맨몸', 'b', 'chin up', 'Chin Up', '친업'],
    ['풀 업 (어시스트)', '등', '머신', 'w', 'assisted pull up', 'Pull Up (Assisted)', '어시스트 풀업 (머신)'],
    ['랫 풀다운 (케이블)', '등', '케이블', 'w', 'lat pulldown', 'Lat Pulldown (Cable)'],
    ['랫 풀다운 (머신)', '등', '머신', 'w', 'lat pulldown machine', 'Lat Pulldown (Machine)'],
    ['랫 풀다운 - 좁은 그립 (케이블)', '등', '케이블', 'w', '', 'Lat Pulldown - Close Grip (Cable)'],
    ['리버스 그립 랫 풀다운 (케이블)', '등', '케이블', 'w', '', 'Reverse Grip Lat Pulldown (Cable)', '언더그립 랫 풀다운'],
    ['싱글 암 랫 풀다운', '등', '케이블', 'w', 'single arm lat pulldown', 'Single Arm Lat Pulldown', '원암 랫 풀다운 (케이블)'],
    ['시티드 로우 (머신)', '등', '머신', 'w', 'seated row', 'Seated Row (Machine)'],
    ['시티드 케이블 로우 - V 그립 (케이블)', '등', '케이블', 'w', 'seated cable row', 'Seated Cable Row - V Grip (Cable)', '시티드 케이블 로우;시티드 케이블 로우 (V그립)'],
    ['시티드 케이블 로우 - 바 그립', '등', '케이블', 'w', '', 'Seated Cable Row - Bar Grip'],
    ['싱글 암 케이블 로우', '등', '케이블', 'w', '', 'Single Arm Cable Row', '원암 케이블 로우'],
    ['벤트 오버 로우 (바벨)', '등', '바벨', 'w', 'barbell bent over row', 'Bent Over Row (Barbell)', '벤트오버 로우 (바벨);바벨 로우'],
    ['벤트 오버 로우 (덤벨)', '등', '덤벨', 'w', '', 'Bent Over Row (Dumbbell)'],
    ['덤벨 로우', '등', '덤벨', 'w', 'dumbbell row', 'Dumbbell Row', '원암 로우 (덤벨);원암 덤벨 로우'],
    ['체스트 서포티드 인클라인 로우 (덤벨)', '등', '덤벨', 'w', '', 'Chest Supported Incline Row (Dumbbell)'],
    ['펜들레이 로우 (바벨)', '등', '바벨', 'w', '', 'Pendlay Row (Barbell)'],
    ['T 바 로우', '등', '바벨', 'w', 't bar row', 'T Bar Row', 'T바 로우;티바 로우'],
    ['아이소 레터럴 로우 (머신)', '등', '머신', 'w', 'iso lateral row', 'Iso-Lateral Row (Machine)', '아이소 래터럴 로우 (머신)'],
    ['아이소 레터럴 하이 로우 (머신)', '등', '머신', 'w', 'iso lateral high row', 'Iso-Lateral High Row (Machine)', '아이소 래터럴 하이 로우 (머신)'],
    ['아이소 레터럴 로우 로우', '등', '머신', 'w', 'low row', 'Iso-Lateral Low Row', '로우 로우 (머신)'],
    ['스트레이트 암 풀다운 (케이블)', '등', '케이블', 'w', 'straight arm pulldown', 'Straight Arm Lat Pulldown (Cable)', '암 풀다운 (케이블);암풀다운'],
    ['로프 스트레이트 암 풀 다운', '등', '케이블', 'w', '', 'Rope Straight Arm Pulldown', '로프 암풀다운'],
    ['인버티드 로우', '등', '맨몸', 'b', 'inverted row', 'Inverted Row'],
    ['백 익스텐션 (하이퍼익스텐션)', '등', '맨몸', 'b', 'back extension hyperextension', 'Back Extension (Hyperextension)', '백 익스텐션'],
    ['백 익스텐션 (머신)', '등', '머신', 'w', '', 'Back Extension (Machine)'],
    ['풀오버 (덤벨)', '등', '덤벨', 'w', 'pullover', 'Pullover (Dumbbell)'],
    ['풀오버 (머신)', '등', '머신', 'w', '', 'Pullover (Machine)'],
    ['랙 풀', '등', '바벨', 'w', '', 'Rack Pull'],
    ['슈러그 (덤벨)', '등', '덤벨', 'w', 'shrug', 'Shrug (Dumbbell)'],
    ['슈러그 (바벨)', '등', '바벨', 'w', 'barbell shrug', 'Shrug (Barbell)'],
    // 하체
    ['스쿼트 (바벨)', '하체', '바벨', 'w', 'squat', 'Squat (Barbell)'],
    ['프론트 스쿼트', '하체', '바벨', 'w', 'front squat', 'Front Squat', '프론트 스쿼트 (바벨)'],
    ['스쿼트 (스미스 머신)', '하체', '스미스', 'w', 'smith squat', 'Squat (Smith Machine)'],
    ['스쿼트 (덤벨)', '하체', '덤벨', 'w', '', 'Squat (Dumbbell)'],
    ['핵 스쿼트 (머신)', '하체', '머신', 'w', 'hack squat', 'Hack Squat (Machine)'],
    ['펜듈럼 스쿼트 (머신)', '하체', '머신', 'w', 'pendulum squat', 'Pendulum Squat (Machine)'],
    ['벨트 스쿼트 (머신)', '하체', '머신', 'w', 'belt squat', 'Belt Squat (Machine)'],
    ['고블릿 스쿼트', '하체', '덤벨', 'w', 'goblet squat', 'Goblet Squat', '고블릿 스쿼트 (덤벨)'],
    ['불가리안 스플릿 스쿼트 (덤벨)', '하체', '덤벨', 'w', 'bulgarian split squat', 'Bulgarian Split Squat (Dumbbell)'],
    ['스모 스쿼트 (덤벨)', '하체', '덤벨', 'w', '', 'Sumo Squat (Dumbbell)', '와이드 스쿼트'],
    ['스쿼트 (맨몸)', '하체', '맨몸', 'b', 'air squat bodyweight', 'Squat (Bodyweight)', '맨몸 스쿼트'],
    ['레그 프레스 (머신)', '하체', '머신', 'w', 'leg press', 'Leg Press (Machine)'],
    ['수평 레그 프레스 (머신)', '하체', '머신', 'w', '', 'Leg Press Horizontal (Machine)'],
    ['레그 익스텐션 (머신)', '하체', '머신', 'w', 'leg extension', 'Leg Extension (Machine)'],
    ['라잉 레그 컬 (머신)', '하체', '머신', 'w', 'lying leg curl', 'Lying Leg Curl (Machine)'],
    ['시티드 레그 컬 (머신)', '하체', '머신', 'w', 'seated leg curl', 'Seated Leg Curl (Machine)'],
    ['루마니안 데드리프트 (바벨)', '하체', '바벨', 'w', 'romanian deadlift rdl', 'Romanian Deadlift (Barbell)'],
    ['루마니안 데드리프트 (덤벨)', '하체', '덤벨', 'w', 'dumbbell rdl', 'Romanian Deadlift (Dumbbell)'],
    ['데드리프트 (바벨)', '하체', '바벨', 'w', 'deadlift', 'Deadlift (Barbell)'],
    ['데드리프트 (트랩바)', '하체', '바벨', 'w', '', 'Deadlift (Trap bar)'],
    ['스모 데드리프트', '하체', '바벨', 'w', 'sumo deadlift', 'Sumo Deadlift', '스모 데드리프트 (바벨)'],
    ['런지 (덤벨)', '하체', '덤벨', 'w', 'lunge', 'Lunge (Dumbbell)'],
    ['워킹 런지 (덤벨)', '하체', '덤벨', 'w', 'walking lunge', 'Walking Lunge (Dumbbell)'],
    ['리버스 런지 (덤벨)', '하체', '덤벨', 'w', '', 'Reverse Lunge (Dumbbell)'],
    ['힙 쓰러스트 (바벨)', '하체', '바벨', 'w', 'hip thrust', 'Hip Thrust (Barbell)', '힙 스러스트'],
    ['힙 쓰러스트 (머신)', '하체', '머신', 'w', 'hip thrust machine', 'Hip Thrust (Machine)'],
    ['글루트 브릿지', '하체', '맨몸', 'b', '', 'Glute Bridge'],
    ['힙 어브덕션 (머신)', '하체', '머신', 'w', 'hip abduction', 'Hip Abduction (Machine)', '아웃 타이'],
    ['힙 어덕션 (머신)', '하체', '머신', 'w', 'hip adduction', 'Hip Adduction (Machine)', '이너 타이'],
    ['스탠딩 카프 레이즈 (머신)', '하체', '머신', 'w', 'calf raise', 'Standing Calf Raise (Machine)', '카프 레이즈 (머신)'],
    ['시티드 카프 레이즈', '하체', '머신', 'w', '', 'Seated Calf Raise'],
    ['카프 프레스 (머신)', '하체', '머신', 'w', 'calf press', 'Calf Press (Machine)'],
    ['글루트 킥 백 (머신)', '하체', '머신', 'w', 'glute kickback', 'Glute Kickback (Machine)', '글루트 킥백 (머신)'],
    ['스탠딩 케이블 글루트 킥 백', '하체', '케이블', 'w', '', 'Standing Cable Glute Kickbacks', '케이블 킥백'],
    ['케이블 풀 쓰루', '하체', '케이블', 'w', '', 'Cable Pull Through'],
    ['덤벨 스텝 업', '하체', '덤벨', 'w', 'step up', 'Dumbbell Step Up', '스텝업 (덤벨)'],
    ['굿 모닝 (바벨)', '하체', '바벨', 'w', 'good morning', 'Good Morning (Barbell)', '굿모닝 (바벨)'],
    // 어깨
    ['오버헤드 프레스 (바벨)', '어깨', '바벨', 'w', 'overhead press ohp', 'Overhead Press (Barbell)', '밀리터리 프레스'],
    ['오버헤드 프레스 (덤벨)', '어깨', '덤벨', 'w', '', 'Overhead Press (Dumbbell)'],
    ['오버헤드 프레스 (스미스 머신)', '어깨', '스미스', 'w', 'smith shoulder press', 'Overhead Press (Smith Machine)', '숄더 프레스 (스미스 머신)'],
    ['숄더 프레스 (덤벨)', '어깨', '덤벨', 'w', 'shoulder press', 'Shoulder Press (Dumbbell)'],
    ['시티드 숄더 프레스 (머신)', '어깨', '머신', 'w', 'shoulder press machine', 'Seated Shoulder Press (Machine)', '숄더 프레스 (머신);숄더머신'],
    ['숄더 프레스 (플레이트 머신)', '어깨', '머신', 'w', '', 'Shoulder Press (Machine Plates)'],
    ['아놀드 프레스 (덤벨)', '어깨', '덤벨', 'w', 'arnold press', 'Arnold Press (Dumbbell)'],
    ['레터럴 레이즈 (덤벨)', '어깨', '덤벨', 'w', 'lateral raise', 'Lateral Raise (Dumbbell)', '사이드 레터럴 레이즈;사레레'],
    ['레터럴 레이즈 (머신)', '어깨', '머신', 'w', 'lateral raise machine', 'Lateral Raise (Machine)'],
    ['레터럴 레이즈 (케이블)', '어깨', '케이블', 'w', 'cable lateral raise', 'Lateral Raise (Cable)'],
    ['프론트 레이즈 (덤벨)', '어깨', '덤벨', 'w', 'front raise', 'Front Raise (Dumbbell)'],
    ['프론트 레이즈 (케이블)', '어깨', '케이블', 'w', '', 'Front Raise (Cable)'],
    ['플레이트 프론트 레이즈', '어깨', '기타', 'w', '', 'Plate Front Raise'],
    ['스탠딩 Y 레이즈 (케이블)', '어깨', '케이블', 'w', 'y raise', 'Standing Y Raise (Cable)', '케이블 Y 레이즈'],
    ['업라이트 로우 (바벨)', '어깨', '바벨', 'w', '', 'Upright Row (Barbell)'],
    ['리버스 펙덱 플라이 (머신)', '후면어깨', '머신', 'w', 'reverse pec deck rear delt fly', 'Rear Delt Reverse Fly (Machine)'],
    ['페이스 풀', '후면어깨', '케이블', 'w', 'face pull', 'Face Pull', '페이스풀 (케이블);페이스풀'],
    ['리어 델트 리버스 플라이 (덤벨)', '후면어깨', '덤벨', 'w', 'rear delt raise', 'Rear Delt Reverse Fly (Dumbbell)', '리어 델트 레이즈 (덤벨);벤트 오버 레터럴 레이즈'],
    ['리어 델트 리버스 플라이 (케이블)', '후면어깨', '케이블', 'w', 'rear delt fly cable', 'Rear Delt Reverse Fly (Cable)', '리어 델트 플라이 (케이블)'],
    // 팔
    ['바이셉스 컬 (바벨)', '팔', '바벨', 'w', 'barbell curl biceps', 'Bicep Curl (Barbell)', '바벨 컬'],
    ['바이셉스 컬 (덤벨)', '팔', '덤벨', 'w', 'dumbbell curl bicep', 'Bicep Curl (Dumbbell)', '덤벨 컬;이두 컬'],
    ['바이셉스 컬 (케이블)', '팔', '케이블', 'w', 'cable curl', 'Bicep Curl (Cable)', '케이블 컬'],
    ['바이셉스 컬 (머신)', '팔', '머신', 'w', '', 'Bicep Curl (Machine)', '암 컬 (머신)'],
    ['이지바 바이셉스 컬', '팔', '바벨', 'w', 'ez bar curl', 'EZ Bar Biceps Curl', 'EZ바 컬;이지바 컬'],
    ['해머 컬 (덤벨)', '팔', '덤벨', 'w', 'hammer curl', 'Hammer Curl (Dumbbell)'],
    ['해머 컬 (케이블)', '팔', '케이블', 'w', 'cable hammer curl', 'Hammer Curl (Cable)', '케이블 해머 컬'],
    ['로프 케이블 컬', '팔', '케이블', 'w', '', 'Rope Cable Curl'],
    ['프리처 컬 (머신)', '팔', '머신', 'w', 'preacher curl', 'Preacher Curl (Machine)'],
    ['프리처 컬 (바벨)', '팔', '바벨', 'w', '', 'Preacher Curl (Barbell)'],
    ['시티드 인클라인 컬 (덤벨)', '팔', '덤벨', 'w', '', 'Seated Incline Curl (Dumbbell)', '인클라인 덤벨 컬'],
    ['컨센트레이션 컬', '팔', '덤벨', 'w', 'concentration curl', 'Concentration Curl', '컨센트레이션 컬 (덤벨)'],
    ['리버스 컬 (바벨)', '팔', '바벨', 'w', '', 'Reverse Curl (Barbell)'],
    ['시티드 팜 업 리스트 컬', '팔', '덤벨', 'w', 'wrist curl', 'Seated Palms Up Wrist Curl', '리스트 컬 (덤벨);손목 컬'],
    ['트라이셉스 푸쉬 다운', '팔', '케이블', 'w', 'triceps pushdown', 'Triceps Pushdown', '트라이셉스 푸시다운 (케이블);케이블 푸시다운'],
    ['로프 푸쉬 다운', '팔', '케이블', 'w', 'rope pushdown', 'Triceps Rope Pushdown', '로프 푸시다운 (케이블)'],
    ['싱글 암 트라이셉스 푸쉬 다운 (케이블)', '팔', '케이블', 'w', '', 'Single Arm Triceps Pushdown (Cable)'],
    ['오버헤드 트라이셉스 익스텐션 (케이블)', '팔', '케이블', 'w', 'overhead triceps extension', 'Overhead Triceps Extension (Cable)'],
    ['트라이셉스 익스텐션 (덤벨)', '팔', '덤벨', 'w', 'dumbbell triceps extension', 'Triceps Extension (Dumbbell)', '오버헤드 트라이셉스 익스텐션 (덤벨)'],
    ['스컬 크러셔 (바벨)', '팔', '바벨', 'w', 'skull crusher lying triceps', 'Skullcrusher (Barbell)', '라잉 트라이셉스 익스텐션 (바벨);스컬 크러셔 (EZ바)'],
    ['트라이셉스 킥 백 (덤벨)', '팔', '덤벨', 'w', 'triceps kickback', 'Triceps Kickback (Dumbbell)', '트라이셉스 킥백 (덤벨)'],
    ['트라이셉스 딥스', '팔', '맨몸', 'b', '', 'Triceps Dip'],
    ['벤치 딥', '팔', '맨몸', 'b', '', 'Bench Dip', '벤치 딥스'],
    // 복근
    ['케이블 크런치', '복근', '케이블', 'w', 'cable crunch', 'Cable Crunch'],
    ['크런치', '복근', '맨몸', 'b', 'crunch', 'Crunch'],
    ['크런치 (머신)', '복근', '머신', 'w', 'crunch machine', 'Crunch (Machine)'],
    ['디클라인 크런치', '복근', '맨몸', 'b', '', 'Decline Crunch'],
    ['리버스 크런치', '복근', '맨몸', 'b', '', 'Reverse Crunch'],
    ['바이시클 크런치', '복근', '맨몸', 'b', 'bicycle crunch', 'Bicycle Crunch'],
    ['행잉 레그 레이즈', '복근', '맨몸', 'b', 'hanging leg raise', 'Hanging Leg Raise'],
    ['행잉 니 레이즈', '복근', '맨몸', 'b', '', 'Hanging Knee Raise'],
    ['라잉 레그 레이즈', '복근', '맨몸', 'b', 'leg raise', 'Lying Leg Raise', '레그 레이즈'],
    ['데드 버그', '복근', '맨몸', 'b', 'dead bug', 'Dead Bug', '데드버그'],
    ['AB 휠', '복근', '기타', 'b', 'ab rollout wheel', 'Ab Wheel', '앱 롤아웃;AB 슬라이드'],
    ['러시안 트위스트 (맨몸)', '복근', '맨몸', 'b', 'russian twist', 'Russian Twist (Bodyweight)', '러시안 트위스트'],
    ['토르소 로테이션', '복근', '머신', 'w', '', 'Torso Rotation'],
    ['싯 업', '복근', '맨몸', 'b', 'sit up situp', 'Sit Up', '싯업;윗몸일으키기'],
    ['플랭크', '복근', '맨몸', 't', 'plank', 'Plank'],
    ['사이드 플랭크', '복근', '맨몸', 't', 'side plank', 'Side Plank'],
    // 유산소
    ['트레드밀 (러닝머신)', '유산소', '기타', 'c', 'treadmill run running', 'Treadmill', '러닝 (트레드밀);러닝머신'],
    ['달리기 (실외)', '유산소', '기타', 'c', 'outdoor run', 'Running', '야외 러닝'],
    ['걷기', '유산소', '기타', 'c', 'walk walking', 'Walking'],
    ['인클라인 걷기 (트레드밀)', '유산소', '기타', 'c', 'incline walk', '', '경사 유산소'],
    ['스피닝 (실내 자전거)', '유산소', '기타', 'c', 'bike cycle cycling', 'Spinning', '사이클 (실내);실내 사이클'],
    ['자전거 (실외)', '유산소', '기타', 'c', '', 'Cycling'],
    ['천국의 계단', '유산소', '기타', 'c', 'stair climber stairmaster stair machine', 'Stair Machine'],
    ['로잉 머신', '유산소', '기타', 'c', 'rowing machine erg', 'Rowing Machine'],
    ['일립티컬 트레이너', '유산소', '기타', 'c', 'elliptical trainer', 'Elliptical Trainer', '일립티컬'],
    ['하이킹', '유산소', '기타', 'c', '', 'Hiking', '등산'],
    ['줄넘기', '유산소', '기타', 'c', 'jump rope', 'Jump Rope'],
    ['수영', '유산소', '기타', 'c', 'swim', 'Swimming'],
  ];
  const LIST = L.map(([n, p, q, m, k, en, old]) => ({ n, p, q, m, k: k || '', en: en || '', old: old || '' }));
  // 부위 사전: 유산소는 빼고(유산소는 세트 모양으로 가린다) 이름 > 부위
  const PARTS = {};
  for (const e of LIST) if (e.p !== '유산소') PARTS[e.n] = e.p;
  const TABS = ['가슴', '등', '하체', '어깨', '팔', '복근', '유산소'];
  const tabOf = (p) => (p === '후면어깨' ? '어깨' : p);
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s()]/g, '');
  function find(name) { const k = norm(name); return LIST.find((e) => norm(e.n) === k) || null; }
  // 찾기: 턱걸이, 풀업, pull up 어느 것으로 찾아도 「풀 업」이 나온다(푸시와 푸쉬, 렛과 랫도 같게 본다)
  const sk = (s) => norm(s).replace(/푸쉬/g, '푸시').replace(/렛/g, '랫').replace(/래터럴|레터랄/g, '레터럴').replace(/-/g, '');
  function search(q, list) {
    const k = sk(q);
    if (!k) return (list || LIST).slice();
    return (list || LIST).filter((e) => [e.n, e.k, e.en, e.old].some((v) => v && sk(v).includes(k)) || norm(e.q) === k);
  }
  // 다른 앱의 영어 이름(예: Bench Press (Dumbbell))을 사전의 한국어 이름으로 바꾼다. 못 찾으면 null
  const EQ_EN = [[/smith/i, '스미스'], [/barbell|ez ?bar|trap bar/i, '바벨'], [/dumbbell|kettlebell/i, '덤벨'], [/cable/i, '케이블'], [/machine|lever|plate|hammer strength/i, '머신'], [/band/i, '밴드'], [/bodyweight|weighted|assisted/i, '맨몸']];
  const en = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const BY_EN = new Map(LIST.filter((e) => e.en).map((e) => [en(e.en), e.n]));
  // 앞에 붙는 말이 한쪽에만 있으면 다른 종목이다(Incline Bench Press 와 벤치 프레스)
  const MODS = [['incline', /인클라인/], ['decline', /디클라인/], ['seated', /시티드/], ['lying', /라잉/], ['romanian', /루마니안/], ['front', /프론트/], ['reverse', /리버스/], ['sumo', /스모/], ['hack', /핵/], ['bulgarian', /불가리안/], ['rear', /리어|리버스/], ['hammer', /해머/], ['high', /하이/], ['assisted', /어시스트/], ['walk', /걷기/]];
  function fromEnglish(name) {
    const s = String(name || '').trim();
    if (!/[a-z]/i.test(s) || /[가-힣]/.test(s)) return null;
    if (BY_EN.has(en(s))) return BY_EN.get(en(s)); // 헤비 영어 이름과 똑같으면 그대로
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
  const ck = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').replace(/렛/g, '랫').replace(/래터럴|레터랄|레토럴/g, '레터럴').replace(/^iso/, '아이소').replace(/밴치/g, '벤치').replace(/푸쉬/g, '푸시').replace(/컴$/, '컬');
  const split = (s) => { const m = /^(.*?)\s*\((.*)\)\s*$/.exec(String(s || '').trim()); return m ? [m[1], m[2]] : [String(s || '').trim(), '']; };
  const BY_BASE = new Map();
  for (const e of LIST) { const k = ck(split(e.n)[0]); if (!BY_BASE.has(k)) BY_BASE.set(k, []); BY_BASE.get(k).push(e); }
  // 옛 이름(0.5.0 까지)과 흔히 부르는 이름: 괄호째 같으면 바로, 괄호 밖만 같으면 기구를 보고 잇는다
  const full = (s) => ck(s).replace(/[()\-/]/g, '');
  const BY_FULL = new Map(), OLD = [];
  for (const e of LIST) BY_FULL.set(full(e.n), e.n);
  for (const e of LIST) for (const o of e.old.split(';').filter(Boolean)) {
    OLD.push([o, e.n]);
    if (!BY_FULL.has(full(o))) BY_FULL.set(full(o), e.n);
    const k = ck(split(o)[0]);
    if (!BY_BASE.has(k)) BY_BASE.set(k, []);
    if (!BY_BASE.get(k).includes(e)) BY_BASE.get(k).push(e);
  }
  // 사전과 이름이 달라 기계가 못 잇는 것(괄호 밖 이름 기준)
  const MANUAL = {
    '숄더머신': '시티드 숄더 프레스 (머신)', '숄더프레스': '시티드 숄더 프레스 (머신)', '아이소숄더프레스': '시티드 숄더 프레스 (머신)',
    '암풀다운': '스트레이트 암 풀다운 (케이블)', '스트레이트암풀다운': '스트레이트 암 풀다운 (케이블)',
    '펙덱': '버터플라이 (펙덱)', '펙덱플라이': '버터플라이 (펙덱)', '버터플라이펙덱': '버터플라이 (펙덱)', '버터플라이펙덱플라이': '버터플라이 (펙덱)',
    '레터럴체스트프레스': '아이소 레터럴 체스트 프레스 (머신)',
    '인클라인체스트': '인클라인 체스트 프레스 (머신)',
    '덤벨프레스': '벤치 프레스 (덤벨)', '덤벨벤치프레스': '벤치 프레스 (덤벨)',
    '랫풀다운머신': '랫 풀다운 (머신)',
  };
  // 옛 노션 기록의 「ISO Lateral Low Row」(붙임표 없음)는 헤비의 아이소 레터럴 로우 (머신) 이다. 붙임표가 있는 헤비 영어 이름은 로우 로우 그대로
  const ISO_LOW = /^iso\s+lateral\s+low\s*row/i;
  const memo = new Map();
  function canon(name) {
    const raw = String(name || '').trim();
    if (!raw) return raw;
    if (memo.has(raw)) return memo.get(raw);
    const done = (v) => { memo.set(raw, v); return v; };
    const txt = raw.replace(/^\d{1,3}\s*[.)]\s*/, '') || raw; // 헤비에 직접 만든 종목의 앞 번호(99. 암풀다운)
    const hit = find(txt);
    if (hit) return done(hit.n);
    if (ISO_LOW.test(txt)) return done('아이소 레터럴 로우 (머신)');
    if (BY_FULL.has(full(txt))) return done(BY_FULL.get(full(txt)));
    const [base, inner] = split(txt);
    // 영어 이름(괄호 안에 한글 설명이 있으면 괄호 밖 이름)
    const enName = fromEnglish(txt) || (inner && /[가-힣]/.test(inner) ? fromEnglish(base) : null);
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
  return { LIST, PARTS, TABS, OLD, tabOf, find, search, norm, fromEnglish, canon };
});
