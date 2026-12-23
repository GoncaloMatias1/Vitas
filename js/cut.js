// Recortar o carro da foto, no próprio telemóvel (a foto nunca sai daqui).
//
// Usa o modelo U²-Net pequeno (4,6 MB) com o ONNX Runtime. Estes ficheiros só
// são descarregados quando alguém recorta uma foto pela primeira vez; depois
// ficam guardados para funcionar sem internet.
//   1. o modelo diz, de forma grosseira, onde está o carro
//   2. repete só na zona do carro, para ganhar detalhe
//   3. um filtro guiado pela própria foto afina as margens
const BASE = new URL('./vendor/recorte/', import.meta.url).href;
const N = 320;

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const ctx = (c) => c.getContext('2d', { willReadFrequently: true });

let session = null;
function engine() {
  session ||= (async () => {
    if (!window.ort) await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = BASE + 'ort.wasm.min.js';
      s.onload = ok;
      s.onerror = () => no(new Error('rede'));
      document.head.appendChild(s);
    });
    const { ort } = window;
    ort.env.wasm.wasmPaths = BASE;
    ort.env.wasm.numThreads = 1;
    const r = await fetch(BASE + 'u2netp.onnx');
    if (!r.ok) throw new Error('rede');
    return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
  })();
  session.catch(() => { session = null; }); // sem rede: pode tentar outra vez
  return session;
}

async function infer(src, x, y, w, h) {
  const s = await engine();
  const c = mk(N, N), cx = ctx(c);
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(src, x, y, w, h, 0, 0, N, N);
  const p = cx.getImageData(0, 0, N, N).data, t = new Float32Array(3 * N * N);
  let mx = 1;
  for (let i = 0; i < p.length; i += 4) mx = Math.max(mx, p[i], p[i + 1], p[i + 2]);
  const M = [.485, .456, .406], D = [.229, .224, .225];
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) t[k * N * N + i] = (p[i * 4 + k] / mx - M[k]) / D[k];
  const out = await s.run({ [s.inputNames[0]]: new window.ort.Tensor('float32', t, [1, 3, N, N]) });
  const o = out[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < N * N; i++) { if (o[i] < lo) lo = o[i]; if (o[i] > hi) hi = o[i]; }
  const r = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) r[i] = (o[i] - lo) / (hi - lo || 1);
  return r;
}

// Só o maior objeto, com preferência pelo que está mais ao centro
function mainBlob(m, w, h) {
  const lab = new Int32Array(w * h), st = [];
  let best = 0, bestV = 0, n = 0;
  for (let i = 0; i < m.length; i++) {
    if (m[i] < .5 || lab[i]) continue;
    n++;
    let area = 0, sx = 0;
    lab[i] = n; st.push(i);
    while (st.length) {
      const q = st.pop(), x = q % w;
      area++; sx += x;
      for (const k of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (k >= 0 && k < m.length && !lab[k] && m[k] >= .5) { lab[k] = n; st.push(k); }
    }
    const v = area * (1 - Math.abs(sx / area / w - .5));
    if (v > bestV) { bestV = v; best = n; }
  }
  return { lab, best };
}

// Média numa janela quadrada (muito rápida, com somas acumuladas)
function box(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x < w; x++) {
      if (x + r < w) s += a[y * w + x + r];
      if (x - r - 1 >= 0) s -= a[y * w + x - r - 1];
      if (x >= 0) t[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) s += t[(y + r) * w + x];
      if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x];
      if (y >= 0) o[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
  return o;
}

// Filtro guiado a cores: a margem da máscara passa a seguir a margem do carro na foto
function guided(I, p, w, h, r, eps) {
  const n = w * h, mul = (a, b) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * b[i]; return o; }, B = (a) => box(a, w, h, r);
  const m = I.map(B), mp = B(p), cov = I.map((c, k) => { const o = B(mul(c, p)); for (let i = 0; i < n; i++) o[i] -= m[k][i] * mp[i]; return o; });
  const s = {};
  for (const [a, b] of [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]]) {
    const o = B(mul(I[a], I[b]));
    for (let i = 0; i < n; i++) o[i] -= m[a][i] * m[b][i];
    s[a + '' + b] = o;
  }
  const A = [0, 1, 2].map(() => new Float32Array(n)), bb = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = s['00'][i] + eps, b = s['01'][i], c = s['02'][i], d = s['11'][i] + eps, e = s['12'][i], f = s['22'][i] + eps;
    const x = d * f - e * e, y = c * e - b * f, z = b * e - c * d, det = a * x + b * y + c * z || 1e-12;
    const c0 = cov[0][i], c1 = cov[1][i], c2 = cov[2][i];
    A[0][i] = (x * c0 + y * c1 + z * c2) / det;
    A[1][i] = (y * c0 + (a * f - c * c) * c1 + (b * c - a * e) * c2) / det;
    A[2][i] = (z * c0 + (b * c - a * e) * c1 + (a * d - b * b) * c2) / det;
    bb[i] = mp[i] - A[0][i] * m[0][i] - A[1][i] * m[1][i] - A[2][i] * m[2][i];
  }
  const mA = A.map(B), mb = B(bb), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = mA[0][i] * I[0][i] + mA[1][i] * I[1][i] + mA[2][i] * I[2][i] + mb[i];
  return o;
}

// Mapa pequeno (N x N, relativo a um retângulo) -> tamanho de trabalho
function place(m, box4, w, h) {
  const s = mk(N, N), sx = ctx(s), d = sx.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = m[i] * 255; d.data[i * 4 + 3] = 255; }
  sx.putImageData(d, 0, 0);
  const c = mk(w, h), cx = ctx(c);
  cx.imageSmoothingQuality = 'high';
  cx.fillStyle = '#000'; cx.fillRect(0, 0, w, h);
  cx.drawImage(s, ...box4);
  const p = cx.getImageData(0, 0, w, h).data, o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = p[i * 4] / 255;
  return o;
}

/**
 * Recorta o carro. src: canvas com a foto.
 * Devolve um canvas em cinzentos (branco = carro), ou null se não encontrou nada.
 */
export async function autoCut(src) {
  const k = Math.min(1, 900 / Math.max(src.width, src.height)), w = Math.round(src.width * k), h = Math.round(src.height * k);
  const work = mk(w, h), wx = ctx(work);
  wx.imageSmoothingQuality = 'high';
  wx.drawImage(src, 0, 0, w, h);
  const bounds = (m, keep) => {
    let x0 = w, x1 = -1, y0 = h, y1 = -1, n = 0;
    for (let i = 0; i < m.length; i++) if (keep(i)) { const x = i % w, y = (i / w) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, x1, y0, y1, n };
  };
  let m = place(await infer(work, 0, 0, w, h), [0, 0, w, h], w, h);
  let b = mainBlob(m, w, h), z = bounds(m, (i) => b.lab[i] === b.best && b.best);
  if (z.n < w * h * .03) return null;
  // segunda volta, só na zona do carro
  const px = (z.x1 - z.x0) * .06 + 4, py = (z.y1 - z.y0) * .08 + 4;
  const X = Math.max(0, z.x0 - px), Y = Math.max(0, z.y0 - py), W2 = Math.min(w, z.x1 + px) - X, H2 = Math.min(h, z.y1 + py) - Y;
  m = place(await infer(work, X, Y, W2, H2), [X, Y, W2, H2], w, h);
  b = mainBlob(m, w, h);
  z = bounds(m, (i) => b.lab[i] === b.best && b.best);
  if (z.n < w * h * .03 || z.n > w * h * .96) return null;
  // apaga o que não é o carro, mas deixa a margem suave dele
  const near = box(Float32Array.from(b.lab, (v) => (v === b.best ? 1 : 0)), w, h, 6);
  for (let i = 0; i < m.length; i++) if (b.lab[i] !== b.best && near[i] < .02) m[i] = 0;
  const p = wx.getImageData(0, 0, w, h).data, I = [0, 1, 2].map((c) => { const o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = p[i * 4 + c] / 255; return o; });
  const g = guided(I, m, w, h, Math.max(4, Math.round(Math.max(w, h) / 160)), 1e-4);
  const out = mk(w, h), ox = ctx(out), d = ox.createImageData(w, h);
  for (let i = 0; i < g.length; i++) {
    const v = Math.max(0, Math.min(1, (g[i] - .15) / .7)) * 255;
    d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255;
  }
  ox.putImageData(d, 0, 0);
  return out;
}

// A foto já vem recortada (PNG com fundo transparente)? Devolve a máscara, ou null
export function ownAlpha(src) {
  const s = mk(64, 64), sx = ctx(s);
  sx.drawImage(src, 0, 0, 64, 64);
  const q = sx.getImageData(0, 0, 64, 64).data;
  let clear = 0;
  for (let i = 3; i < q.length; i += 4) if (q[i] < 20) clear++;
  if (clear < 64 * 64 * .04) return null;
  const k = Math.min(1, 1100 / Math.max(src.width, src.height)), c = mk(src.width * k, src.height * k), cx = ctx(c);
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(src, 0, 0, c.width, c.height);
  const d = cx.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { p[i] = p[i + 1] = p[i + 2] = p[i + 3]; p[i + 3] = 255; }
  cx.putImageData(d, 0, 0);
  return c;
}

// Retângulo à volta do carro (0 a 1), com uma pequena folga
export function maskBounds(mask) {
  const k = Math.min(1, 400 / Math.max(mask.width, mask.height)), c = mk(mask.width * k, mask.height * k), cx = ctx(c);
  cx.drawImage(mask, 0, 0, c.width, c.height);
  const { width: w, height: h } = c, p = cx.getImageData(0, 0, w, h).data;
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < w * h; i++) if (p[i * 4] > 60) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const f = .004;
  return { x: Math.max(0, x0 / w - f), y: Math.max(0, y0 / h - f), w: Math.min(1, (x1 + 1) / w + f) - Math.max(0, x0 / w - f), h: Math.min(1, (y1 + 1) / h + f) - Math.max(0, y0 / h - f) };
}
