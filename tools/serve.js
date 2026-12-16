/* tools/serve.js: dist/worker.js 를 내 컴퓨터에서 띄워 본다(개발용). 배포가 아니다.
 *   node tools/serve.js --fake    가짜 노션과 함께(앱 키 dev-key, 포트 8787). 화면 시험용
 *   APP_KEY=... NOTION_TOKEN=... NOTION_MAP='{...}' node tools/serve.js    진짜 설정으로(노션에 실제로 쓴다. 비서실장 검수 때만)
 * 바깥 패키지 없이 node 내장 http 만 쓴다. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { build } = require('./build.js');

async function main() {
  const root = path.resolve(__dirname, '..');
  const args = process.argv.slice(2);
  const fake = args.includes('--fake');
  const portArg = args.find((a) => /^--port=\d+$/.test(a));
  const port = portArg ? +portArg.split('=')[1] : 8787;
  const r = build(root);
  const mod = (await import(pathToFileURL(r.file).href)).default;
  let env = { APP_KEY: process.env.APP_KEY, NOTION_TOKEN: process.env.NOTION_TOKEN, NOTION_MAP: process.env.NOTION_MAP };
  if (fake) {
    const { createFakeNotion } = require('../tests/fake_notion.js');
    const map = JSON.parse(fs.readFileSync(path.join(root, 'server', 'notion_map.example.json'), 'utf8'));
    const fn = createFakeNotion(map.dbs);
    const t = (s) => ({ title: [{ type: 'text', text: { content: s } }] });
    for (const g of ['스쿼트', '벤치프레스', '랫풀다운(머신)', '시티드 로우', '케이블 크런치', '풋살']) fn.addPage(map.dbs.goals, { [map.props.goals.title]: t(g) });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (u, i) => (String(u).startsWith('https://api.notion.com') ? fn.fetch(u, i) : realFetch(u, i));
    env = { APP_KEY: 'dev-key', NOTION_TOKEN: 'fake-token', NOTION_MAP: JSON.stringify(map), RETRY_MS: 1 };
    console.log('가짜 노션으로 띄운다. 앱 키: dev-key');
  } else if (!env.APP_KEY) throw new Error('APP_KEY 가 없다. 시험은 --fake');
  http.createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(',') : v;
      const request = new Request('http://' + (req.headers.host || 'localhost') + req.url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
      const out = await mod.fetch(request, env);
      const h = {};
      out.headers.forEach((v, k) => { h[k] = v; });
      res.writeHead(out.status, h);
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('서버 오류'); }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/ 에서 열린다'));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
