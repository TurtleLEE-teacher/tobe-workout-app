/* 안드로이드 설정 (CI에서 npx cap add android 뒤에 실행): node tools/patch-android.js
 * 1) 휴식 타이머 알림에 필요한 권한(알림 표시, 정확한 시각 알림, 진동)을 넣는다
 * 2) 쓰지 않는 광고 ID 권한은 혹시 라이브러리가 넣더라도 지운다(Play 광고 ID 선언 「아니요」와 맞춤)
 * 3) 앱 주소 kr.turtlelee.tobeworkout:// 를 연다(노션 허용 화면에서 앱으로 돌아오는 길)
 * 4) 폰의 카메라 앱을 부를 수 있게 한다(「사진 찍기」). 카메라 권한은 넣지 않는다. 넣으면 허용 창이 뜬다
 * 5) 버전 번호: node tools/patch-android.js <빌드 번호> 이면 versionCode = 번호, versionName = 1.0.번호 */
const fs = require('fs');
const path = require('path');

const A = path.join(__dirname, '..', 'android');
const M = path.join(A, 'app', 'src', 'main', 'AndroidManifest.xml');
const ADD = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.VIBRATE',
];
const REMOVE = [
  'com.google.android.gms.permission.AD_ID',
  'android.permission.ACCESS_ADSERVICES_AD_ID',
  'android.permission.ACCESS_ADSERVICES_ATTRIBUTION',
  'android.permission.ACCESS_ADSERVICES_TOPICS',
];

let m = fs.readFileSync(M, 'utf8');
if (!m.includes('xmlns:tools=')) m = m.replace('<manifest xmlns:android="http://schemas.android.com/apk/res/android"', '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools"');
if (!m.includes('xmlns:tools=')) { console.error('manifest 머리를 못 찾았다'); process.exit(1); }
const lines = [];
for (const p of ADD) if (!m.includes('"' + p + '"')) lines.push('    <uses-permission android:name="' + p + '" />');
for (const p of REMOVE) if (!m.includes('"' + p + '"')) lines.push('    <uses-permission android:name="' + p + '" tools:node="remove" />');
if (lines.length) m = m.replace('</manifest>', lines.join('\n') + '\n</manifest>');
const SCHEME = 'kr.turtlelee.tobeworkout';
if (!m.includes('android:scheme="' + SCHEME + '"')) {
  if (!m.includes('</activity>')) { console.error('manifest 에서 activity 를 못 찾았다'); process.exit(1); }
  m = m.replace('</activity>', ['    <intent-filter>', '        <action android:name="android.intent.action.VIEW" />', '        <category android:name="android.intent.category.DEFAULT" />', '        <category android:name="android.intent.category.BROWSABLE" />', '        <data android:scheme="' + SCHEME + '" android:host="notion" />', '        <data android:scheme="' + SCHEME + '" android:host="body" />', '    </intent-filter>', '</activity>'].map((l, i) => (i ? '        ' : '    ') + l).join('\n'));
}
// 안드로이드 11부터 이 줄이 없으면 카메라 앱이 안 보여 「사진 찍기」가 앨범만 연다
if (!m.includes('android.media.action.IMAGE_CAPTURE')) m = m.replace('</manifest>', ['    <queries>', '        <intent>', '            <action android:name="android.media.action.IMAGE_CAPTURE" />', '        </intent>', '    </queries>', '</manifest>'].join('\n'));
fs.writeFileSync(M, m);
console.log('권한 정리 완료: 더함 ' + ADD.length + '개, 지움 ' + REMOVE.length + '개');

const run = process.argv[2];
if (run) {
  const G = path.join(A, 'app', 'build.gradle');
  let g = fs.readFileSync(G, 'utf8');
  const before = g;
  g = g.replace(/versionCode \d+/, 'versionCode ' + Number(run)).replace(/versionName "[^"]*"/, 'versionName "1.0.' + Number(run) + '"');
  if (g === before) { console.error('build.gradle 에서 버전 줄을 못 찾았다'); process.exit(1); }
  fs.writeFileSync(G, g);
  console.log('버전: versionCode ' + run + ', versionName 1.0.' + run);
}
