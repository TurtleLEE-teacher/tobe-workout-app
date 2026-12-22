/* 운동멱살 native.js: 안드로이드 앱(Capacitor)에서만 쓰는 도우미. 웹판에서는 모두 그냥 넘어간다.
 * 백업 파일 저장(파일 쓰기 + 공유 창), 공유 그림, 뒤로 가기 버튼, 바깥 주소 열기, 앱 버전(업데이트 확인용), 앱으로 돌아왔을 때 */
(function (root) {
  const WM = root.WM = root.WM || {};
  const cap = () => root.Capacitor;
  const isNative = () => { const C = cap(); return !!(C && C.isNativePlatform && C.isNativePlatform()); };
  const plugin = (n) => (isNative() && cap().Plugins ? cap().Plugins[n] || null : null);

  // 백업 파일: 앱 캐시에 쓰고 공유 창을 띄운다(드라이브, 내 파일, 메일 등으로 저장)
  async function saveText(name, text, title) {
    const FS = plugin('Filesystem'), SH = plugin('Share');
    if (!FS || !SH) return false;
    const r = await FS.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    try { await SH.share({ title: name, dialogTitle: title || '백업 파일 저장', files: [r.uri] }); } catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
    return true;
  }
  // 공유 그림(0.5.0): data:image/png;base64 를 앱 캐시에 쓰고 공유 창을 띄운다. 플러그인이 없으면 false
  async function shareImage(name, dataUrl) {
    const FS = plugin('Filesystem'), SH = plugin('Share');
    if (!FS || !SH) return false;
    const r = await FS.writeFile({ path: name, data: String(dataUrl).replace(/^data:[^,]*,/, ''), directory: 'CACHE' });
    try { await SH.share({ title: '운동멱살', dialogTitle: '그림 공유', files: [r.uri] }); } catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
    return true;
  }
  // 「사진 찍기」(0.9.2)로 찍은 임시 파일을 지운다. 캐퍼시터가 앱 전용 폴더 Pictures 에 JPEG_….jpg 로 남긴다
  async function dropShots() {
    const FS = plugin('Filesystem');
    if (!FS) return 0;
    let n = 0;
    try {
      const r = await FS.readdir({ path: 'Pictures', directory: 'EXTERNAL' });
      for (const f of (r && r.files) || []) if (/^JPEG_.*\.jpg$/i.test(f.name || '')) { await FS.deleteFile({ path: 'Pictures/' + f.name, directory: 'EXTERNAL' }); n++; }
    } catch (e) { /* 찍은 적 없음 */ }
    return n;
  }
  function onBack(fn) { const A = plugin('App'); if (A) A.addListener('backButton', fn); }
  function exit() { const A = plugin('App'); if (A) A.exitApp(); }
  function openUrl(u) { const B = plugin('Browser'); if (B) return B.open({ url: u }); root.open(u, '_blank', 'noopener'); return null; }
  function closeUrl() { const B = plugin('Browser'); if (B && B.close) { try { Promise.resolve(B.close()).catch(() => {}); } catch (e) { /* 이미 닫힘 */ } } }
  // 앱 주소(kr.turtlelee.tobeworkout://…)로 돌아왔을 때. 앱이 꺼져 있다가 그 주소로 켜진 때도 부른다
  function onUrl(fn) {
    const A = plugin('App');
    if (!A) return;
    A.addListener('appUrlOpen', (e) => fn(e && e.url));
    if (A.getLaunchUrl) Promise.resolve(A.getLaunchUrl()).then((r) => { if (r && r.url) fn(r.url); }).catch(() => {});
  }
  // 앱 버전: build 는 versionCode(빌드 번호), version 은 versionName(1.0.N). 웹판은 null
  async function appInfo() { const A = plugin('App'); if (!A || !A.getInfo) return null; try { const i = await A.getInfo(); return { build: +i.build || 0, version: String(i.version || '') }; } catch (e) { return null; } }
  // 앱을 다시 열었을 때(백그라운드에서 돌아옴)
  function onResume(fn) { const A = plugin('App'); if (A) A.addListener('resume', fn); }

  WM.native = { isNative, saveText, shareImage, dropShots, onBack, exit, openUrl, closeUrl, onUrl, appInfo, onResume };
})(typeof globalThis !== 'undefined' ? globalThis : this);
