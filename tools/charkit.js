// 캐릭터 그림 손질 도구(Aside REPL 전용). 불러오기: (0, eval)(await fs.readFile(<이 파일>, 'utf8'))
// charCutout(srcPng, outWebp, opts): 흰 바탕을 가장자리에서부터 지우고(flood fill), 그림만 남게 자른 뒤 높이 440 webp(알파)로 저장한다.
// opts: { h: 440, white: 236, soft: 222, q: 0.86 }. 돌려주는 값: { w, h, bytes }
globalThis.charCutout = async (srcPng, outWebp, opts = {}) => {
  const buf = await fs.readFile(srcPng);
  const mime = /\.webp$/i.test(srcPng) ? 'image/webp' : /\.jpe?g$/i.test(srcPng) ? 'image/jpeg' : 'image/png';
  const t = await openTab('about:blank');
  try {
    const r = await t.evaluate(async ({ url, H, WHITE, SOFT, Q }) => {
      const im = new Image(); im.src = url; await im.decode();
      const W0 = im.naturalWidth, H0 = im.naturalHeight;
      const c = document.createElement('canvas'); c.width = W0; c.height = H0;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, W0, H0), p = d.data;
      const isBg = (i) => { const r = p[i], g = p[i + 1], b = p[i + 2]; const mn = Math.min(r, g, b), mx = Math.max(r, g, b); return mn >= SOFT && mx - mn <= 18; };
      const seen = new Uint8Array(W0 * H0); const st = [];
      for (let xx = 0; xx < W0; xx++) { st.push(xx, (H0 - 1) * W0 + xx); }
      for (let yy = 0; yy < H0; yy++) { st.push(yy * W0, yy * W0 + W0 - 1); }
      while (st.length) {
        const k = st.pop(); if (seen[k]) continue; const i = k * 4; if (!isBg(i)) continue; seen[k] = 1;
        const mn = Math.min(p[i], p[i + 1], p[i + 2]);
        p[i + 3] = mn >= WHITE ? 0 : Math.round(255 * (WHITE - mn) / (WHITE - SOFT + 1));
        const xx = k % W0, yy = (k / W0) | 0;
        if (xx > 0) st.push(k - 1); if (xx < W0 - 1) st.push(k + 1); if (yy > 0) st.push(k - W0); if (yy < H0 - 1) st.push(k + W0);
      }
      // 남은 그림의 테두리 상자
      let x0 = W0, y0 = H0, x1 = 0, y1 = 0;
      for (let yy = 0; yy < H0; yy++) for (let xx = 0; xx < W0; xx++) { if (p[(yy * W0 + xx) * 4 + 3] > 24) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; } }
      x.putImageData(d, 0, 0);
      const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W0 - 1, x1 + pad); y1 = Math.min(H0 - 1, y1 + pad);
      const cw = x1 - x0 + 1, chh = y1 - y0 + 1; const sc = H / chh;
      const o = document.createElement('canvas'); o.width = Math.round(cw * sc); o.height = H;
      const ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(c, x0, y0, cw, chh, 0, 0, o.width, o.height);
      return { b64: o.toDataURL('image/webp', Q).split(',')[1], w: o.width, h: o.height, src: W0 + 'x' + H0 };
    }, { url: 'data:' + mime + ';base64,' + buf.toString('base64'), H: opts.h || 440, WHITE: opts.white || 236, SOFT: opts.soft || 222, Q: opts.q || 0.86 });
    const out = Buffer.from(r.b64, 'base64');
    await fs.writeFile(outWebp, out);
    return { w: r.w, h: r.h, src: r.src, bytes: out.length };
  } finally { await closeTab(t); }
};
// charGrid(files, cols): 여러 그림을 체크무늬 바탕 한 장으로 보여 줄 data 를 만든다(display 로 본다). 투명 배경 확인용.
globalThis.charGrid = async (files, cols = 6, cell = 150) => {
  const t = await openTab('about:blank');
  try {
    const srcs = [];
    for (const f of files) { const b = await fs.readFile(f); srcs.push('data:image/' + (/\.webp$/i.test(f) ? 'webp' : 'png') + ';base64,' + b.toString('base64')); }
    const b64 = await t.evaluate(async ({ srcs, cols, cell }) => {
      const rows = Math.ceil(srcs.length / cols); const c = document.createElement('canvas'); c.width = cols * cell; c.height = rows * cell * 1.4;
      const x = c.getContext('2d'); const ch = cell * 1.4;
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { for (let a = 0; a < cell; a += 10) for (let b = 0; b < ch; b += 10) { x.fillStyle = ((a + b) / 10) % 2 ? '#e6e6e6' : '#ffffff'; x.fillRect(q * cell + a, r * ch + b, 10, 10); } }
      for (let i = 0; i < srcs.length; i++) { const im = new Image(); im.src = srcs[i]; await im.decode(); const s = Math.min((cell - 8) / im.naturalWidth, (ch - 8) / im.naturalHeight); const w = im.naturalWidth * s, h = im.naturalHeight * s; const q = i % cols, r = (i / cols) | 0; x.drawImage(im, q * cell + (cell - w) / 2, r * ch + (ch - h) - 4, w, h); }
      return c.toDataURL('image/jpeg', 0.85).split(',')[1];
    }, { srcs, cols, cell });
    return Buffer.from(b64, 'base64');
  } finally { await closeTab(t); }
};
