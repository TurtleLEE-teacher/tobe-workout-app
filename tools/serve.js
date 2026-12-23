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
  let env = { APP_KEY: process.env.APP_KEY, NOTION_TOKEN: process.env.NOTION_TOKEN, NOTION_MAP: process.env.NOTION_MAP, CLAUDE_API_KEY: process.env.CLAUDE_API_KEY };
  if (fake) {
    const { createFakeNotion } = require('../tests/fake_notion.js');
    const map = JSON.parse(fs.readFileSync(path.join(root, 'server', 'notion_map.example.json'), 'utf8'));
    const fn = createFakeNotion(map.dbs);
    const t = (s) => ({ title: [{ type: 'text', text: { content: s } }] });
    // 요일, 세션, 무게가 든 목표 표(다음 단계 화면 시험용)
    const GQ = map.props.goals, sel = (name) => ({ select: { name } }), num = (number) => ({ number });
    for (const [g, s, d, o, kg, st, r, lo] of [['스쿼트', 'Lower A', '월', 1, 80, 3, 5, 4], ['레그 익스텐션 (머신)', 'Lower A', '월', 2, 30, 3, 12, 9], ['벤치프레스', 'Upper A', '화', 1, 60, 3, 5, 4], ['버터플라이 (펙덱)', 'Upper A', '화', 2, 20, 3, 10, 8], ['랫풀다운(머신)', 'Upper B', '목', 1, 50, 4, 10, 8], ['시티드 로우 (머신)', 'Upper B', '목', 2, 40, 4, 10, 8], ['케이블 크런치', 'Upper C', '금', 1, 40, 3, 15, 12], ['풋살', 'Futsal', '수']])
      fn.addPage(map.dbs.goals, { [GQ.title]: t(g), [GQ.session]: sel(s), [GQ.day]: { multi_select: [{ name: d }] }, [GQ.unit]: sel(map.values.unit), ...(kg ? { [GQ.order]: num(o), [GQ.weight]: num(kg), [GQ.sets]: num(st), [GQ.reps]: num(r), [GQ.lo]: num(lo), [GQ.hi]: num(r) } : {}) });
    const realFetch = globalThis.fetch;
    // 가짜 노션 로그인(0.8.0): 허용 화면(/fake-notion)에서 고른 사람이 code 로 온다. owner 면 운영자
    const jr = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const oauth = (u, i) => {
      const b = JSON.parse(i.body || '{}');
      if (/\/oauth\/token$/.test(u)) return jr({ access_token: 'fake_' + 'a'.repeat(40), refresh_token: 'fake_' + 'b'.repeat(40), workspace_name: '시험 노션', owner: { type: 'user', user: { object: 'user', id: b.code || 'user' } } });
      return jr({});
    };
    globalThis.fetch = (u, i) => (/^https:\/\/api\.notion\.com\/v1\/oauth\//.test(String(u)) ? Promise.resolve(oauth(String(u), i)) : String(u).startsWith('https://api.notion.com') ? fn.fetch(u, i) : realFetch(u, i));
    env = { APP_KEY: 'dev-key', NOTION_TOKEN: 'fake-token', NOTION_MAP: JSON.stringify(map), RETRY_MS: 1, NOTION_CLIENT_ID: 'fake-client', NOTION_CLIENT_SECRET: 'fake-secret', NOTION_STATE_KEY: 'fake-state-key', OWNER_NOTION_ID: 'owner', NOTION_OPEN_AT: args.includes('--closed') ? '2099-01-01T00:00:00+09:00' : '2026-01-01T00:00:00+09:00' };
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
      if (fake && req.url.startsWith('/fake-notion')) {
        const q = new URL(request.url).searchParams, st = encodeURIComponent(q.get('state') || ''), a = (c, t) => '<p><a href="/notion/callback?' + c + '&state=' + st + '">' + t + '</a></p>';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><meta charset="utf-8"><title>가짜 노션</title><h1>가짜 노션 허용 화면</h1>' + a('code=user', '액세스 허용(다른 사람)') + a('code=owner', '액세스 허용(운영자)') + a('error=access_denied', '취소'));
        return;
      }
      const out = await mod.fetch(request, env);
      const h = {};
      out.headers.forEach((v, k) => { h[k] = v; });
      if (fake && /^https:\/\/api\.notion\.com\/v1\/oauth\/authorize\?/.test(h.location || '')) h.location = h.location.replace('https://api.notion.com/v1/oauth/authorize', '/fake-notion');
      res.writeHead(out.status, h);
      res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('서버 오류'); }
  }).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/ 에서 열린다'));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
