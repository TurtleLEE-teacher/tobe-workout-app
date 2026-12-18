/* 안드로이드 앱용 화면 준비 (CI에서 npx cap add android 앞에 실행): node tools/prep-app.js
 * 웹판은 Pretendard 글꼴을 jsDelivr 에서 받는다. 앱은 바깥 서버에 접속하지 않도록 글꼴 파일을 앱 안에 넣는다.
 * 1) PretendardVariable.woff2 와 라이선스(SIL OFL 1.1)를 www/css 에 받는다
 * 2) www/css/font.css 를 만들고 index.html 의 CDN 링크를 font.css 로 바꾼다
 * 3) 앱 판 표시(www/channel.json)를 남긴다 */
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', 'www');
const VER = '1.3.9';
const BASE = 'https://cdn.jsdelivr.net/npm/pretendard@' + VER;
const CDN_LINK = /<link rel="stylesheet" href="https:\/\/cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard@[^"]+">/;

async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' 받기 실패 ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

(async () => {
  const font = await get(BASE + '/dist/web/variable/woff2/PretendardVariable.woff2');
  if (font.length < 500000 || font.slice(0, 4).toString('latin1') !== 'wOF2') throw new Error('글꼴 파일이 이상하다: ' + font.length + '바이트');
  fs.writeFileSync(path.join(WWW, 'css', 'PretendardVariable.woff2'), font);
  const lic = await get(BASE + '/dist/LICENSE.txt');
  fs.writeFileSync(path.join(WWW, 'css', 'OFL-Pretendard.txt'), lic);
  fs.writeFileSync(path.join(WWW, 'css', 'font.css'),
    '/* Pretendard ' + VER + ' (SIL OFL 1.1, css/OFL-Pretendard.txt): 앱 안에 넣은 가변 글꼴 */\n' +
    '@font-face { font-family: "Pretendard Variable"; src: url("PretendardVariable.woff2") format("woff2-variations"), url("PretendardVariable.woff2") format("woff2"); font-weight: 45 920; font-style: normal; font-display: swap; }\n');
  const idxF = path.join(WWW, 'index.html');
  let idx = fs.readFileSync(idxF, 'utf8');
  if (!CDN_LINK.test(idx)) throw new Error('index.html 에서 글꼴 CDN 링크를 못 찾았다');
  idx = idx.replace(CDN_LINK, '<link rel="stylesheet" href="css/font.css">');
  if (/https?:\/\//.test(idx.replace(/<!--[\s\S]*?-->/g, ''))) throw new Error('index.html 에 바깥 주소가 남았다');
  fs.writeFileSync(idxF, idx);
  fs.writeFileSync(path.join(WWW, 'channel.json'), JSON.stringify({ channel: 'app', built: new Date().toISOString().slice(0, 10) }) + '\n');
  console.log('앱 화면 준비 완료: 글꼴 ' + font.length.toLocaleString('en-US') + '바이트, index.html 바깥 주소 0개');
})().catch((e) => { console.error(e.message || e); process.exit(1); });
