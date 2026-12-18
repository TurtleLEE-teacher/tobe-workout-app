/* 앱 아이콘 만들기 (CI에서 npx cap add android 뒤에 실행): node tools/make-icons.js
 * 반반 얼굴(비실이 | 몸짱) 그림 tools/icon_full.png, tools/icon_fg.png 를 mipmap-* 에 넣고,
 * 상태 표시줄 알림 아이콘(흰 덤벨)과 시작 화면을 만든다 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const RES = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const BLUE = '#2f69ff'; // 아이콘 바탕 파랑 (그림 가장자리에서 잰 색)
const CREAM = '#fbf6ea'; // 앱 바탕색과 같은 시작 화면 바탕
const FULL = path.join(__dirname, 'icon_full.png'); // 꽉 찬 정사각형 (파란 바탕 포함)
const FG = path.join(__dirname, 'icon_fg.png'); // 적응형 아이콘 앞면: 78% 로 줄인 그림 (모양 틀에 잘려도 얼굴이 남게)
const roundMask = (w, r) => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + w + '"><rect width="' + w + '" height="' + w + '" rx="' + r + '" fill="#fff"/></svg>');
async function masked(src, w, r) { return sharp(src).resize(w, w).composite([{ input: roundMask(w, r), blend: 'dest-in' }]).png().toBuffer(); }
// 상태 표시줄 알림 아이콘: 흰 덤벨 실루엣 (안드로이드는 작은 아이콘을 흰색 한 가지로만 그림)
const statSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><g fill="#fff"><rect x="30" y="49" width="48" height="10" rx="3"/><rect x="18" y="32" width="12" height="44" rx="4"/><rect x="78" y="32" width="12" height="44" rx="4"/><rect x="8" y="40" width="10" height="28" rx="3"/><rect x="90" y="40" width="10" height="28" rx="3"/></g></svg>';
const D = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

(async () => {
  for (const [k, d] of Object.entries(D)) {
    const dir = path.join(RES, 'mipmap-' + k);
    fs.mkdirSync(dir, { recursive: true });
    const w = Math.round(48 * d), w2 = Math.round(108 * d);
    await sharp(await masked(FULL, w, Math.round(w * 0.22))).toFile(path.join(dir, 'ic_launcher.png'));
    await sharp(await masked(FG, w, Math.round(w / 2))).toFile(path.join(dir, 'ic_launcher_round.png'));
    await sharp(FG).resize(w2, w2).png().toFile(path.join(dir, 'ic_launcher_foreground.png'));
    await sharp({ create: { width: w2, height: w2, channels: 4, background: BLUE } }).png().toFile(path.join(dir, 'ic_launcher_bg.png'));
  }
  fs.mkdirSync(path.join(RES, 'values'), { recursive: true });
  fs.writeFileSync(path.join(RES, 'values', 'ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">' + BLUE + '</color>\n</resources>\n');
  const any = path.join(RES, 'mipmap-anydpi-v26');
  fs.mkdirSync(any, { recursive: true });
  const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_bg"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
  fs.writeFileSync(path.join(any, 'ic_launcher.xml'), adaptive);
  fs.writeFileSync(path.join(any, 'ic_launcher_round.xml'), adaptive);
  for (const [k, d] of Object.entries(D)) {
    const dir = path.join(RES, 'drawable-' + k);
    fs.mkdirSync(dir, { recursive: true });
    await sharp(Buffer.from(statSvg), { density: 72 * d * 4 }).resize(Math.round(24 * d), Math.round(24 * d)).png().toFile(path.join(dir, 'ic_stat_rest.png'));
  }
  // 시작 화면(splash.png): 앱 바탕색 가운데 아이콘 (기본 Capacitor 로고를 바꾼다)
  let n = 0;
  for (const d of fs.readdirSync(RES)) {
    if (!d.startsWith('drawable')) continue;
    const f = path.join(RES, d, 'splash.png');
    if (!fs.existsSync(f)) continue;
    const meta = await sharp(f).metadata();
    const s = Math.round(Math.min(meta.width, meta.height) * 0.24);
    const logo = await masked(FULL, s, Math.round(s * 0.22));
    await sharp({ create: { width: meta.width, height: meta.height, channels: 4, background: CREAM } }).composite([{ input: logo, gravity: 'center' }]).png().toFile(f + '.tmp');
    fs.renameSync(f + '.tmp', f);
    n++;
  }
  console.log('아이콘 완료, 시작 화면 ' + n + '개');
})().catch((e) => { console.error(e); process.exit(1); });
