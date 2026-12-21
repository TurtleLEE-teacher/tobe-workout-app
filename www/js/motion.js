/*!
 * motion.js v1.2, 숫자, 차트 움직임 키트 (이선생 홈페이지 공용, 빌드 없이 <script> 한 줄)
 *
 * 움직임 이름과 초는 giting.kr 「모션 메뉴판」 ⑫ 데이터 모션(MIT)을 따른다.
 *   count  카운트업          숫자가 0(또는 옛 값)에서 새 값까지 세어 올라간다
 *   odo    숫자 굴러가기     Odometer Roll. 자릿수 띠가 위로 굴러 왼쪽 자리부터 차례로 멈춘다 (강조 숫자 1곳)
 *   pop    증감 배지         Delta Badge. 숫자가 다 오른 뒤 알약 배지가 톡 붙는다
 *   ring   퍼센트 링         Percent Ring. 12시에서 시계 방향으로 퍼센트만큼 찬다
 *   grow   막대 자라기       Bar Grow, Stacked Build, Waterfall Steps 의 막대. 값이 바뀌면 옛 막대에서 새 막대로 옮겨 간다
 *   line   선 긋기           폭포 차트의 잇는 선
 *   label  값 라벨           막대가 다 자란 뒤 나타나고, 값이 바뀌면 새 자리로 옮겨 간다
 *   rise   줄 올라오기       목록 줄이 처음 보일 때 아래에서 살짝 올라온다
 *   flip   순위 바꾸기       Bar Race. 순서가 바뀐 줄이 새 자리로 미끄러진다
 *   draw   선 그리기         Line Chart Draw. 꺾은선(path, polyline)이 왼쪽부터 그려진다 (v1.1)
 *   fade   나타나기          점선, 면, 눈금처럼 뒤에 깔리는 것이 스르륵 나타난다 (v1.1)
 *
 * 이징은 역할별 셋만 쓴다: 등장 ease-out, 이동 ease-in-out, 강조 한 곳만 back(살짝 넘침). 리니어는 안 쓴다.
 *
 * 쓰는 법
 *   1) 마크업에 최종 값을 그대로 그리고 data-m="종류" data-m-key="고유키" 를 단다.
 *      data-m-v(값), data-m-d(등장 지연 ms), data-m-dur(시간 ms), data-m-ease(out|back), data-m-dir(up|down|x), data-m-fmt(won|man|pct1|int)
 *   2) innerHTML 을 바꾼 뒤 Motion.play(루트) 를 부른다. 카드에 data-m-scope 를 달면 그 카드가 화면에 들어올 때 시작한다.
 *   - 같은 키가 같은 값이면 안 움직인다 (배경 새로고침에 다시 춤추지 않게). 움직이는 중에 다시 그려도 이어서 움직인다.
 *   - 값이 바뀌면 옛 값에서 새 값으로 옮겨 간다 (달, 사람 바꾸기).
 *   - 화면(탭)을 새로 열 때 Motion.reset() 을 부르면 다시 등장부터 한다.
 *   - 같은 화면(같은 요소)에 Motion.play 를 여러 번 불러도 움직이는 중인 요소는 건드리지 않는다 (v1.2).
 *   - 운영체제 「동작 줄이기」 가 켜져 있거나 localStorage 'motion.off' = '1' 이면 움직이지 않는다.
 */
(function (global) {
  'use strict';
  const E = { out: 'cubic-bezier(0.16, 1, 0.3, 1)', inout: 'cubic-bezier(0.65, 0, 0.35, 1)', back: 'cubic-bezier(0.34, 1.56, 0.64, 1)' };
  const F = { // rAF 로 세는 숫자용 같은 결의 곡선
    out: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inout: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  };
  const DUR = { count: 1000, odo: 1300, grow: 550, line: 240, label: 320, ring: 1200, pop: 380, rise: 420, flip: 600, draw: 1200, fade: 400 };
  const MORPH = { count: 650, odo: 700, grow: 600, line: 600, label: 600, ring: 650, pop: 380, flip: 600, draw: 700, fade: 400 };
  const LINE_EM = 1.15; // 굴러가는 숫자 한 줄 높이(em)

  const mem = new Map(); // key -> { sig, st, run }
  const waiting = new Map(); // scope -> [job]
  let io = null;

  const num = (v) => { const n = Number(v); return isFinite(n) ? n : 0; };
  const now = () => performance.now();
  function isOff() {
    try { if (localStorage.getItem('motion.off') === '1') return true; } catch (e) { /* 무시 */ }
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) || typeof Element.prototype.animate !== 'function';
  }

  // ── 숫자 모양 (K, M 없이 원, 만, 억) ──
  function man(n) {
    const a = Math.abs(n);
    if (a >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}억`;
    if (a >= 1e4) return `${Math.round(n / 1e4).toLocaleString('ko-KR')}만`;
    return Math.round(n).toLocaleString('ko-KR');
  }
  const FMT = {
    won: (v) => `${Math.round(v).toLocaleString('ko-KR')}원`,
    man,
    pct0: (v) => `${Math.round(v)}%`,
    pct1: (v) => `${v.toFixed(1)}%`,
    int: (v) => Math.round(v).toLocaleString('ko-KR'),
  };
  function fmtOf(el, text) {
    const f = el.dataset.mFmt;
    if (f && FMT[f]) return FMT[f];
    const t = String(text).trim();
    if (/%$/.test(t)) return /\.\d/.test(t) ? FMT.pct1 : FMT.pct0;
    if (/(만|억)$/.test(t)) return FMT.man;
    if (/원$/.test(t)) return FMT.won;
    return FMT.int;
  }

  // ── 상태 읽기: 지금 그려진 최종 모습 ──
  function readState(el, type) {
    const d = el.dataset;
    switch (type) {
      case 'count': case 'odo': return { v: num(d.mV), text: el.textContent };
      case 'grow':
        if (el instanceof SVGElement) return { y: num(el.getAttribute('y')), h: num(el.getAttribute('height')) };
        return { w: parseFloat(el.style.width) || 0 };
      case 'line': return { y: num(el.getAttribute('y1')) };
      case 'label': return { y: num(el.getAttribute('y')), t: el.textContent };
      case 'ring': return { v: Math.max(0, Math.min(100, num(d.mV))) };
      case 'pop': case 'rise': return { t: d.mV != null ? d.mV : el.textContent };
      case 'flip': return { r: num(d.mV), top: 0 };
      case 'draw': return { d: el.getAttribute('d') || el.getAttribute('points') || '' };
      case 'fade': return { t: d.mV != null ? d.mV : '' };
      default: return null;
    }
  }
  const sigOf = (type, st) => (type === 'flip' ? String(st.r) : type === 'count' || type === 'odo' ? String(st.v) : JSON.stringify(st));
  const dirOf = (el) => el.dataset.mDir || 'up';

  function topIn(el) {
    const sc = el.closest('[data-m-scope]') || el.parentElement;
    return el.getBoundingClientRect().top - (sc ? sc.getBoundingClientRect().top : 0);
  }

  // ── 시작 모습 (화면에 들어오기 전) ──
  function applyStart(job) {
    const { el, type, run } = job;
    const s = el.style;
    if (run.kind !== 'enter') return;
    switch (type) {
      case 'count': el.textContent = job.fmt(0); break;
      case 'odo': buildOdo(job); break;
      case 'grow':
        if (el instanceof SVGElement) { s.transformBox = 'fill-box'; s.transformOrigin = dirOf(el) === 'down' ? '50% 0%' : '50% 100%'; s.transform = 'scaleY(0)'; }
        else s.width = '0%';
        break;
      case 'line': s.transformBox = 'fill-box'; s.transformOrigin = '0% 50%'; s.transform = 'scaleX(0)'; break;
      case 'ring': s.strokeDashoffset = '100'; break;
      case 'label': case 'pop': case 'rise': case 'fade': s.opacity = '0'; break;
      case 'draw': {
        const L = el.getTotalLength ? el.getTotalLength() : 0;
        if (L) { job.len = L; s.strokeDasharray = `${L} ${L}`; s.strokeDashoffset = String(L); }
        break;
      }
      default: break;
    }
  }
  function clearStart(el) {
    const s = el.style;
    s.transform = ''; s.opacity = ''; s.strokeDashoffset = '';
  }

  // ── 실제 움직임 ──
  function wa(el, frames, run, ease, after, owner) {
    const lag = now() - run.start;
    const a = el.animate(frames, { duration: run.dur, delay: run.delay - lag, easing: E[ease] || E.out, fill: 'both' });
    a.onfinish = () => { if (after) after(); a.cancel(); settle(owner === undefined ? el : owner, run); };
    return a;
  }
  // 이 요소의 움직임이 끝났다 (다음 play 에서 다시 읽어도 된다)
  function settle(el, run) { if (el && el.__mRun === run) el.__mBusy = false; }
  function launch(job) {
    const { el, type, run, st } = job;
    if (!el.isConnected) return;
    el.__mRun = run; el.__mBusy = true;
    const from = run.from;
    const ease = run.kind === 'enter' ? run.ease : 'inout';
    switch (type) {
      case 'count': {
        const a = run.kind === 'enter' ? 0 : from.v, b = st.v, f = job.fmt, fin = st.text, curve = F[ease === 'inout' ? 'inout' : 'out'];
        tick((t) => {
          if (!el.isConnected || el.__mRun !== run) return false;
          const p = (t - run.start - run.delay) / run.dur;
          if (p >= 1) { el.textContent = fin; settle(el, run); return false; }
          el.textContent = f(p <= 0 ? a : a + (b - a) * curve(p));
          return true;
        });
        break;
      }
      case 'odo': rollOdo(job); break;
      case 'grow': {
        if (el instanceof SVGElement) {
          const dir = dirOf(el);
          el.style.transformBox = 'fill-box';
          el.style.transformOrigin = dir === 'down' ? '50% 0%' : '50% 100%';
          let f0 = 'scaleY(0)';
          if (run.kind === 'morph' && st.h > 0) {
            const s = Math.min(60, from.h / st.h);
            const dy = dir === 'down' ? from.y - st.y : from.y + from.h - (st.y + st.h);
            f0 = `translateY(${dy}px) scaleY(${s})`;
          }
          wa(el, [{ transform: f0 }, { transform: 'translateY(0px) scaleY(1)' }], run, ease, () => clearStart(el));
        } else {
          const w0 = run.kind === 'morph' ? from.w : 0;
          wa(el, [{ width: `${w0}%` }, { width: `${st.w}%` }], run, ease, () => { el.style.width = `${st.w}%`; });
        }
        break;
      }
      case 'line':
        el.style.transformBox = 'fill-box'; el.style.transformOrigin = '0% 50%';
        wa(el, run.kind === 'morph' ? [{ transform: `translateY(${from.y - st.y}px)` }, { transform: 'translateY(0px)' }]
          : [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], run, ease, () => clearStart(el));
        break;
      case 'label':
        wa(el, run.kind === 'morph' ? [{ transform: `translateY(${from.y - st.y}px)` }, { transform: 'translateY(0px)' }]
          : [{ opacity: 0 }, { opacity: 1 }], run, ease, () => clearStart(el));
        break;
      case 'ring': {
        const a = run.kind === 'morph' ? 100 - from.v : 100;
        wa(el, [{ strokeDashoffset: a }, { strokeDashoffset: 100 - st.v }], run, run.kind === 'enter' ? 'inout' : 'inout', () => clearStart(el));
        break;
      }
      case 'pop':
        if (el instanceof SVGElement) { el.style.transformBox = 'fill-box'; el.style.transformOrigin = '50% 50%'; } // 그래프 점 톡톡 (Point Pop)
        else el.style.transformOrigin = '0% 50%';
        wa(el, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], run, run.ease, () => clearStart(el));
        break;
      case 'rise':
        wa(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0px)' }], run, 'out', () => clearStart(el));
        break;
      case 'flip':
        wa(el, [{ transform: `translateY(${from.top - st.top}px)` }, { transform: 'translateY(0px)' }], run, 'inout', () => clearStart(el));
        break;
      case 'draw': {
        const L = job.len || (el.getTotalLength ? el.getTotalLength() : 0);
        if (!L) { clearStart(el); settle(el, run); break; }
        el.style.strokeDasharray = `${L} ${L}`;
        wa(el, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], run, 'inout', () => { el.style.strokeDasharray = ''; el.style.strokeDashoffset = ''; });
        break;
      }
      case 'fade':
        wa(el, [{ opacity: 0 }, { opacity: 1 }], run, 'out', () => clearStart(el));
        break;
      default: break;
    }
  }

  // ── 숫자 굴러가기 (Odometer Roll) ──
  function buildOdo(job) {
    const { el, run, st } = job;
    if (el.__odo) return el.__odo;
    const text = st.text;
    const prevDigits = run.kind === 'morph' && run.from && run.from.text ? [...run.from.text].filter((c) => /\d/.test(c)) : [];
    const chars = [...text];
    const total = chars.filter((c) => /\d/.test(c)).length;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    const strips = [];
    let di = 0;
    chars.forEach((c) => {
      if (!/\d/.test(c)) { const sp = document.createElement('span'); sp.textContent = c; sp.setAttribute('aria-hidden', 'true'); el.appendChild(sp); return; }
      const i = di++, fromRight = total - 1 - i, target = Number(c);
      const pd = prevDigits.length ? prevDigits[prevDigits.length - 1 - fromRight] : undefined;
      const start = pd != null ? Number(pd) : 0;
      let steps = (target - start + 10) % 10;
      if (run.kind === 'enter') steps += fromRight < 3 ? 20 : 10; // 오른쪽 자리일수록 더 많이 굴러간다
      const box = document.createElement('span'); box.className = 'm-odo-d'; box.setAttribute('aria-hidden', 'true');
      const strip = document.createElement('span'); strip.className = 'm-odo-s';
      let h = '';
      for (let k = 0; k <= steps; k++) h += `<span>${(start + k) % 10}</span>`;
      strip.innerHTML = h;
      box.appendChild(strip); el.appendChild(box);
      if (steps) strips.push({ strip, steps, i });
    });
    el.__odo = strips;
    return strips;
  }
  function rollOdo(job) {
    const { el, run, st } = job;
    const strips = buildOdo(job);
    const enter = run.kind === 'enter';
    const gap = enter ? 70 : 35;
    let last = 0;
    strips.forEach(({ strip, steps, i }) => {
      const r = { start: run.start, delay: run.delay + i * gap, dur: run.dur };
      last = Math.max(last, r.delay + r.dur);
      const endY = `translateY(-${steps * LINE_EM}em)`;
      wa(strip, [{ transform: 'translateY(0)' }, { transform: endY }], r, enter ? 'out' : 'inout', () => { strip.style.transform = endY; }, null); // 먼저 멈춘 자리는 그 숫자에 머문다
    });
    const left = run.start + last - now();
    setTimeout(() => { if (el.isConnected && el.__odo === strips) { el.textContent = st.text; el.__odo = null; } settle(el, run); }, Math.max(0, left) + 40);
  }

  // ── rAF 묶음 ──
  const ticks = new Set();
  let ticking = false;
  function tick(fn) {
    ticks.add(fn);
    if (ticking) return;
    ticking = true;
    const loop = () => {
      const t = now();
      ticks.forEach((f) => { if (!f(t)) ticks.delete(f); });
      if (ticks.size) requestAnimationFrame(loop); else ticking = false;
    };
    requestAnimationFrame(loop);
  }

  // ── 화면에 들어올 때 시작 ──
  function observer() {
    if (io || !('IntersectionObserver' in global)) return io;
    io = new IntersectionObserver((ents) => {
      ents.forEach((en) => {
        if (!en.isIntersecting) return;
        const list = waiting.get(en.target);
        waiting.delete(en.target); io.unobserve(en.target);
        if (!list) return;
        const t = now();
        list.forEach((job) => { if (job.run.start == null) job.run.start = t; launch(job); });
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0 });
    return io;
  }
  function wait(scope, job) {
    const o = observer();
    if (!o || document.hidden) { job.run.start = now(); launch(job); return; }
    let list = waiting.get(scope);
    if (!list) { list = []; waiting.set(scope, list); o.observe(scope); }
    list.push(job);
  }
  function sweep() {
    waiting.forEach((list, sc) => { if (!sc.isConnected) { waiting.delete(sc); if (io) io.unobserve(sc); } });
  }

  // ── 공개 함수 ──
  function play(root) {
    root = root || document.body;
    sweep();
    const quiet = isOff();
    const t0 = now();
    const jobs = [];
    root.querySelectorAll('[data-m][data-m-key]').forEach((el) => {
      const type = el.dataset.m, key = el.dataset.mKey;
      if (el.__mBusy) {
        // 이 요소는 이미 움직이는 중(또는 화면에 들어오길 기다리는 중)이다. 같은 DOM 에 play 를 또 부른 경우라 그대로 둔다
        if (el.getAttribute('data-m-v') === el.__mV) return;
        // 앱이 같은 요소의 값을 바로 바꿨다: 하던 움직임을 멈추고 새 값으로 다시 읽는다
        if (el.getAnimations) el.getAnimations().forEach((a) => a.cancel());
        el.__mBusy = false; el.__mRun = null; el.__odo = null; clearStart(el);
      }
      const st = readState(el, type);
      if (!st) return;
      if (type === 'flip') st.top = topIn(el);
      const sig = sigOf(type, st);
      const prev = mem.get(key);
      const rec = { sig, st, run: null };
      if (quiet) { mem.set(key, rec); return; }
      const job = { el, type, key, st, fmt: type === 'count' ? fmtOf(el, st.text) : null };
      if (prev && prev.sig === sig) {
        // 같은 값: 아직 끝나지 않은 움직임만 새 요소에서 이어 간다
        const r = prev.run;
        if (r && (r.start == null || r.start + r.delay + r.dur > t0)) { rec.run = r; job.run = r; jobs.push(job); }
        mem.set(key, rec);
        return;
      }
      const d = el.dataset;
      if (!prev) {
        if (type === 'flip') { mem.set(key, rec); return; } // 처음 그릴 때는 자리 이동 없음
        rec.run = { kind: 'enter', from: null, delay: num(d.mD), dur: d.mDur ? num(d.mDur) : DUR[type], ease: d.mEase === 'back' ? 'back' : 'out', start: null };
      } else {
        if (type === 'rise') { mem.set(key, rec); return; } // 이미 본 줄은 다시 올리지 않는다
        const popDelay = type === 'pop' ? 380 : 0; // 배지는 숫자가 옮겨 간 뒤에 붙는다
        rec.run = { kind: type === 'pop' ? 'enter' : 'morph', from: prev.st, delay: popDelay, dur: MORPH[type], ease: d.mEase === 'back' ? 'back' : 'out', start: t0 };
      }
      mem.set(key, rec);
      job.run = rec.run;
      jobs.push(job);
    });
    jobs.forEach((job) => {
      job.el.__mBusy = true; job.el.__mRun = job.run; job.el.__mV = job.el.getAttribute('data-m-v');
      if (job.run.start == null) { applyStart(job); wait(job.el.closest('[data-m-scope]') || root, job); }
      else { if (job.run.kind === 'enter') applyStart(job); launch(job); }
    });
    return jobs.length;
  }
  function reset() {
    mem.clear();
    waiting.forEach((l, sc) => { if (io) io.unobserve(sc); });
    waiting.clear();
  }

  // ── 스타일 (파일 하나만 옮기면 되게 여기서 넣는다) ──
  const css = `
[data-m="count"],[data-m="odo"]{font-variant-numeric:tabular-nums}
[data-m="odo"]{display:inline-block;white-space:nowrap;line-height:${LINE_EM}em}
.m-odo-d{display:inline-block;height:${LINE_EM}em;overflow:hidden;vertical-align:top}
.m-odo-s{display:block}
.m-odo-s>span{display:block;height:${LINE_EM}em;line-height:${LINE_EM}em;text-align:center}
[data-m="pop"]{display:inline-flex;will-change:transform}
svg [data-m="grow"],svg [data-m="line"]{transform-box:fill-box}`;
  function injectCSS() {
    if (document.getElementById('motion-kit-css')) return;
    const s = document.createElement('style');
    s.id = 'motion-kit-css';
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectCSS); else injectCSS();

  global.Motion = {
    version: '1.2',
    play,
    reset,
    isOff,
    off(on) { try { localStorage.setItem('motion.off', on ? '1' : '0'); } catch (e) { /* 무시 */ } },
    ease: E,
  };
})(window);
