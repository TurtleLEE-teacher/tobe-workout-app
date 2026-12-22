/* tools/build.js: www 파일과 core.js, nt.js 를 문자열로 넣은 dist/worker.js 를 만든다. node tools/build.js
 * 바깥 패키지는 쓰지 않는다. dist/worker.js 는 wrangler 로 올릴 파일이다(git 에는 올리지 않는다). */
const fs = require('fs');
const path = require('path');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png' };
const BINARY = new Set(['.webp', '.png']); // 그림은 base64 로 넣고 Worker 가 풀어서 보낸다

function walk(dir, base, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) walk(full, base, out);
    else {
      const rel = '/' + path.relative(base, full).split(path.sep).join('/');
      const type = TYPES[path.extname(name).toLowerCase()];
      if (!type) throw new Error('모르는 파일 종류: ' + rel);
      if (BINARY.has(path.extname(name).toLowerCase())) out[rel] = { type, b64: fs.readFileSync(full).toString('base64') };
      else out[rel] = { type, body: fs.readFileSync(full, 'utf8') };
    }
  }
  return out;
}

function build(root) {
  root = root || path.resolve(__dirname, '..');
  const www = path.join(root, 'www');
  const assets = walk(www, www, {});
  const core = fs.readFileSync(path.join(www, 'js', 'core.js'), 'utf8');
  const ntjs = fs.readFileSync(path.join(www, 'js', 'nt.js'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'server', 'worker.js'), 'utf8');
  const head = '/* 운동멱살 dist/worker.js: tools/build.js 가 만든 파일이다. 직접 고치지 않는다. */\n';
  const wrap = (name, src) => 'const ' + name + ' = (() => {\n  const module = { exports: {} };\n  const exports = module.exports;\n' + src + '\n  return module.exports;\n})();\n';
  const coreBlock = wrap('WM_CORE', core) + wrap('WM_NT', ntjs);
  const assetBlock = 'const WM_ASSETS = ' + JSON.stringify(assets) + ';\n';
  const out = head + coreBlock + assetBlock + worker;
  const dist = path.join(root, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  const file = path.join(dist, 'worker.js');
  fs.writeFileSync(file, out);
  return { file, bytes: Buffer.byteLength(out), assets: Object.keys(assets) };
}

module.exports = { build };

if (require.main === module) {
  const r = build();
  console.log('dist/worker.js 만들었다: ' + r.bytes.toLocaleString('en-US') + '바이트, 화면 파일 ' + r.assets.length + '개 (' + r.assets.join(', ') + ')');
}
