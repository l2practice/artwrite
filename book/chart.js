/* Animated charts for the writing book. One SVG per chart, drawn by a single function of progress 0 → 1.
   <figure class="ch" data-c='{"t":"line|bar|hbar|pie","title":…,"x":[…],"s":[[name,[values]]],"max":…,"step":…,"u":"%","y":"axis title"}'>
   Pie: {"t":"pie","l":[labels],"p":[[title,[values]]]}  */
(() => {
const NS = 'http://www.w3.org/2000/svg', COL = ['#c9410f', '#1f78a8', '#d99a00', '#6a4a9c', '#2f9462'];
const INK = '#14292a', SOFT = '#4a5a56', GRID = '#e6ddca', SURF = '#fffdf8';
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const mk = (n, a, p, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; p && p.append(e); return e; };
const el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
const dec = v => (String(v).split('.')[1] || '').length;
const num = (v, d = dec(v)) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const ease = x => 1 - (1 - x) ** 3, span = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
const wid = (s, f = 13) => String(s).length * f * .56;

function draw(c, W, tip) {                          // → {svg, set(progress)}
  return c.t === 'pie' ? pies(c, W, tip) : c.t === 'line' ? lines(c, W, tip) : bars(c, W, tip);
}
const ticks = c => { const a = []; for (let v = 0; v <= c.max + 1e-9; v += c.step) a.push(+v.toFixed(4)); return a; };
const unit = c => c.u === '%' ? '%' : '';
const svgOf = (W, H, c) => mk('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': c.title });
function wrap(text, max, f) { const out = ['']; for (const w of String(text).split(' ')) { const l = out.at(-1); if (l && wid(l + ' ' + w, f) > max) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } return out; }
function yAxis(c, s, L, R, T, B) {
  const y = v => B - (B - T) * v / c.max;
  for (const v of ticks(c)) { mk('line', { x1: L, x2: R, y1: y(v), y2: y(v), stroke: v ? GRID : SOFT, 'stroke-width': 1 }, s); mk('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 12.5, fill: SOFT }, s, num(v, 0) + unit(c)); }
  if (c.y) mk('text', { x: 0, y: 12, 'font-size': 12.5, fill: SOFT }, s, c.y);
  return y;
}

function lines(c, W, tip) {
  const H = W < 520 ? 300 : 340, s = svgOf(W, H, c), L = 12 + wid(num(c.max, 0) + unit(c), 12.5), R = W - 14, T = c.y ? 30 : 14, B = H - 30, y = yAxis(c, s, L, R, T, B);
  const n = c.x.length, pad = Math.min(26, (R - L) / n / 2), x = i => L + pad + (R - L - 2 * pad) * i / (n - 1);
  let last = -1e9; c.x.forEach((t, i) => { const w = wid(t, 12.5); if (x(i) - w / 2 < last + 6) return; last = x(i) + w / 2; mk('text', { x: x(i), y: B + 20, 'text-anchor': 'middle', 'font-size': 12.5, fill: SOFT }, s, t); });
  const cross = mk('line', { y1: T, y2: B, stroke: SOFT, 'stroke-width': 1, opacity: 0 }, s);
  const S = c.s.map(([name, v], k) => { const g = mk('g', {}, s), col = COL[k];
    return { v, path: mk('path', { fill: 'none', stroke: col, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, g),
      dots: v.map((d, i) => mk('circle', { cx: x(i), cy: y(d), r: 4.5, fill: col, stroke: SURF, 'stroke-width': 2, opacity: 0 }, g)), head: mk('circle', { r: 6, fill: col, stroke: SURF, 'stroke-width': 2 }, g) }; });
  const hit = mk('rect', { x: L, y: T, width: R - L, height: B - T, fill: 'transparent' }, s);
  const at = e => { const r = s.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width; let i = Math.round((px - L - pad) / ((R - L - 2 * pad) / (n - 1))); i = Math.max(0, Math.min(n - 1, i)); cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', .5); tip(e, c.x[i], c.s.map(([name, v], k) => [name, num(v[i]) + unit(c), COL[k]])); };
  hit.addEventListener('pointermove', at); hit.addEventListener('pointerdown', at); hit.addEventListener('pointerleave', () => { cross.setAttribute('opacity', 0); tip(); });
  return { svg: s, ms: 2600, set(p) { const q = p * (n - 1), i = Math.min(n - 2, Math.floor(q)), f = q - i;
    for (const l of S) { let d = '';
      for (let j = 0; j <= i; j++) d += (j ? 'L' : 'M') + x(j) + ' ' + y(l.v[j]);
      const hx = x(i) + (x(i + 1) - x(i)) * f, hy = y(l.v[i] + (l.v[i + 1] - l.v[i]) * f);
      l.path.setAttribute('d', d + 'L' + hx + ' ' + hy); l.head.setAttribute('cx', hx); l.head.setAttribute('cy', hy); l.head.setAttribute('opacity', p < 1 ? 1 : 0);
      l.dots.forEach((o, j) => o.setAttribute('opacity', j <= q + .001 ? 1 : 0)); } } };
}

function bars(c, W, tip) {
  const G = c.x.length, K = c.s.length, lab = Math.max(...c.x.map(t => wid(t, 12.5)));
  const slot = (W - 56) / G, flat = c.t === 'hbar' || slot < K * 13 + 14 || Math.max(...c.x.flatMap(t => t.split(' ')).map(w => wid(w, 12.5))) > slot - 4;
  return flat ? flatBars(c, W, tip, lab) : tallBars(c, W, tip, slot);
}
const over = (r, c, g, k, tip) => { const f = e => tip(e, c.x[g], [[c.s[k][0], num(c.s[k][1][g]) + unit(c), COL[k]]]); r.addEventListener('pointermove', f); r.addEventListener('pointerdown', f); r.addEventListener('pointerleave', () => tip()); };
const places = c => Math.max(...c.s.flatMap(s => s[1].map(dec)));
function tallBars(c, W, tip) {
  const L = 12 + wid(num(c.max, 0) + unit(c), 12.5), G = c.x.length, K = c.s.length, R = W - 4, gw = (R - L) / G, rows = Math.max(...c.x.map(t => wrap(t, gw - 6, 12.5).length));
  const H = (W < 520 ? 290 : 330) + rows * 15, s = svgOf(W, H, c), T = c.y ? 34 : 20, B = H - 12 - rows * 15, y = yAxis(c, s, L, R, T, B), d = places(c);
  const bw = Math.min(46, (gw * .76 - (K - 1) * 2) / K), all = [], showV = bw >= wid(num(c.max, d), 11.5) - 4;
  c.x.forEach((t, g) => { const mid = L + gw * (g + .5), x0 = mid - (K * bw + (K - 1) * 2) / 2;
    wrap(t, gw - 6, 12.5).forEach((w, i) => mk('text', { x: mid, y: B + 18 + i * 15, 'text-anchor': 'middle', 'font-size': 12.5, fill: INK }, s, w));
    c.s.forEach(([name, v], k) => { const x = x0 + k * (bw + 2), b = mk('path', { fill: COL[k] }, s), l = showV && mk('text', { x: x + bw / 2, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 600, fill: INK }, s), h = mk('rect', { x: x - 1, y: T, width: bw + 2, height: B - T, fill: 'transparent' }, s);
      over(h, c, g, k, tip); all.push({ x, v: v[g], b, l, a: (g * K + k) / (G * K) * .5 }); }); });
  return { svg: s, ms: 1900, set(p) { for (const o of all) { const v = o.v * ease(span(p, o.a, o.a + .5)), t = y(v), r = Math.min(4, B - t, bw / 2);
    o.b.setAttribute('d', `M${o.x} ${B}V${t + r}Q${o.x} ${t} ${o.x + r} ${t}H${o.x + bw - r}Q${o.x + bw} ${t} ${o.x + bw} ${t + r}V${B}Z`);
    if (o.l) { o.l.setAttribute('y', t - 5); o.l.textContent = v ? num(v, dec(o.v)) : ''; } } } };
}
function flatBars(c, W, tip, lab) {
  const K = c.s.length, G = c.x.length, bh = K > 3 ? 13 : 16, gh = K * (bh + 2) + 14, L = Math.min(lab + 12, W * .34), d = places(c), R = W - wid(num(c.max, d) + unit(c), 12) - 10, H = G * gh + (c.y ? 24 : 4), T = c.y ? 22 : 2;
  const s = svgOf(W, H, c), x = v => L + (R - L) * v / c.max, all = [];
  if (c.y) mk('text', { x: L, y: 12, 'font-size': 12.5, fill: SOFT }, s, c.y);
  for (const v of ticks(c)) mk('line', { x1: x(v), x2: x(v), y1: T, y2: H, stroke: v ? GRID : SOFT }, s);
  c.x.forEach((t, g) => { const y0 = T + g * gh + 6, ls = wrap(t, L - 10, 12.5); ls.forEach((w, i) => mk('text', { x: L - 8, y: y0 + K * (bh + 2) / 2 + 4 + (i - (ls.length - 1) / 2) * 14, 'text-anchor': 'end', 'font-size': 12.5, fill: INK }, s, w));
    c.s.forEach(([name, v], k) => { const y = y0 + k * (bh + 2), b = mk('path', { fill: COL[k] }, s), l = mk('text', { y: y + bh - 3.5, 'font-size': 12, 'font-weight': 600, fill: INK }, s), h = mk('rect', { x: L, y: y - 1, width: R - L, height: bh + 2, fill: 'transparent' }, s); over(h, c, g, k, tip); all.push({ y, v: v[g], b, l, a: (g * K + k) / (G * K) * .5 }); }); });
  return { svg: s, ms: 1900, set(p) { for (const o of all) { const v = o.v * ease(span(p, o.a, o.a + .5)), e = x(v), r = Math.min(4, e - L, bh / 2);
    o.b.setAttribute('d', `M${L} ${o.y}H${e - r}Q${e} ${o.y} ${e} ${o.y + r}V${o.y + bh - r}Q${e} ${o.y + bh} ${e - r} ${o.y + bh}H${L}Z`); o.l.setAttribute('x', e + 5); o.l.textContent = v ? num(v, dec(o.v)) + unit(c) : ''; } } };
}

function pies(c, W, tip) {
  const P = c.p.length, per = W >= P * 190 ? P : W >= 340 ? 2 : 1, cw = W / per, r = Math.min(104, cw / 2 - 30), ch = 2 * r + 74, H = Math.ceil(P / per) * ch, s = svgOf(W, H, c), all = [], pd = Math.max(...c.p.flatMap(x => x[1].map(dec)));
  c.p.forEach(([title, v], k) => { const cx = cw * (k % per + .5), cy = Math.floor(k / per) * ch + r + 46, sum = v.reduce((a, b) => a + b, 0); let acc = 0;
    mk('text', { x: cx, y: cy - r - 26, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: INK }, s, title);
    v.forEach((d, i) => { const a = acc / sum, b = (acc += d) / sum, m = (a + b) / 2 * Math.PI * 2, small = d / sum < .11, q = small ? r + 10 : r * .66, side = small ? Math.sin(m) : 0;
      const e = mk('path', { fill: COL[i], stroke: SURF, 'stroke-width': 2 }, s), l = mk('text', { x: cx + q * Math.sin(m), y: cy - q * Math.cos(m) + 5, 'text-anchor': side > .35 ? 'start' : side < -.35 ? 'end' : 'middle', 'font-size': 13, 'font-weight': 700, fill: small || i === 2 ? INK : '#fff', 'pointer-events': 'none' }, s);
      const f = ev => tip(ev, title, [[c.l[i], num(d, pd) + '%', COL[i]]]); e.addEventListener('pointermove', f); e.addEventListener('pointerdown', f); e.addEventListener('pointerleave', () => tip()); all.push({ cx, cy, a, b, d, e, l }); }); });
  return { svg: s, ms: 1900, set(p) { const q = ease(p); for (const o of all) { const a = o.a * Math.PI * 2 * q, b = Math.min(o.b * Math.PI * 2 * q, 6.2831), pt = t => `${o.cx + r * Math.sin(t)} ${o.cy - r * Math.cos(t)}`;
    o.e.setAttribute('d', `M${o.cx} ${o.cy}L${pt(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${pt(b)}Z`); o.l.textContent = num(o.d * q, pd) + '%'; o.l.setAttribute('opacity', span(p, .25, .6)); } } };
}

function table(c) {
  const t = el('table'), row = (cells, tag) => { const r = el('tr'); cells.forEach((v, i) => r.append(el(i ? tag : 'th', '', v))); return r; }, h = el('thead'), b = el('tbody');
  const names = c.t === 'pie' ? c.p.map(p => p[0]) : c.s.map(s => s[0]), rows = c.t === 'pie' ? c.l.map((l, i) => [l, ...c.p.map(p => num(p[1][i], Math.max(...p[1].map(dec))) + '%')]) : c.x.map((x, i) => [x, ...c.s.map(s => num(s[1][i]) + unit(c))]);
  h.append(row(['', ...names], 'th')); rows.forEach(r => b.append(row(r, 'td'))); t.append(h, b); const w = el('div', 'tw'); w.append(t); w.hidden = true; return w;
}
const seen = 'IntersectionObserver' in window && new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.unobserve(e.target); e.target._play(); } }), { threshold: .45 });
const size = 'ResizeObserver' in window && new ResizeObserver(es => es.forEach(e => e.target._size && e.target._size()));

function mount(f) {
  if (f._play) return; const c = JSON.parse(f.dataset.c), plot = el('div', 'plot'), tipE = el('div', 'tip'), cap = el('figcaption', '', c.title), data = table(c), bar = el('p', 'cb');
  const names = c.t === 'pie' ? c.l : c.s.map(s => s[0]), lg = el('ul', 'lg'); if (names.length > 1) names.forEach((n, i) => { const li = el('li', '', n), k = el('i'); k.style.background = COL[i]; li.prepend(k); lg.append(li); });
  const rb = el('button', '', 'Replay'), tb = el('button', '', 'Show data'); rb.type = tb.type = 'button'; bar.append(rb, tb); tipE.hidden = true; f.append(cap, lg, plot, data, bar);
  let g, W = 0, p = 0, raf = 0;
  const tip = (e, head, rows) => { if (!e || p < 1) { tipE.hidden = true; return; } tipE.replaceChildren(el('b', '', head), ...rows.map(([n, v, col]) => { const d = el('span', '', `${n}: ${v}`), k = el('i'); k.style.background = col; d.prepend(k); return d; })); tipE.hidden = false; const r = plot.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; tipE.style.left = Math.max(0, Math.min(x + 14, r.width - tipE.offsetWidth)) + 'px'; tipE.style.top = Math.max(0, y - tipE.offsetHeight - 12) + 'px'; };
  const build = () => { const w = Math.min(760, Math.floor(plot.clientWidth)); if (!w || w === W) return; W = w; g = draw(c, W, tip); plot.replaceChildren(g.svg, tipE); g.set(p); };
  const run = () => { if (!g) build(); cancelAnimationFrame(raf); if (!g) return; if (still) { p = 1; g.set(1); return; } const t0 = performance.now(); (function step(t) { p = Math.min(1, Math.max(0, (t - t0) / g.ms)); g.set(p); if (p < 1) raf = requestAnimationFrame(step); })(t0); };
  f._size = build; f._play = run; f._done = () => { cancelAnimationFrame(raf); build(); p = 1; g && g.set(1); seen && seen.unobserve(f); };
  rb.onclick = run; tb.onclick = () => { data.hidden = !data.hidden; tb.textContent = data.hidden ? 'Show data' : 'Hide data'; }; build(); size && size.observe(f); seen ? seen.observe(f) : run();
}
window.BookCharts = { mount: root => root.querySelectorAll('.ch').forEach(mount), finish: root => root.querySelectorAll('.ch').forEach(f => f._done && f._done()) };
})();
