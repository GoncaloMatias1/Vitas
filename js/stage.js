// O cenário da Vitas: o carro, a parede colorida, os números gigantes e o vidro.
//
// Tudo é desenhado num só <canvas> com WebGL, em três passagens leves:
//   1. a cena (parede, número, sombra, carro e faróis)
//   2. a mesma cena desfocada, em tamanho pequeno
//   3. o vidro: dentro de cada painel, a cena aparece dobrada como numa lente
// O texto dos painéis é HTML normal, por cima. Só se desenha enquanto alguma
// coisa mexe: com a app parada, o gasto é zero.

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FONT = (s) => `800 ${s}px -apple-system, BlinkMacSystemFont, "SF Pro Display", Inter, "Segoe UI", Roboto, sans-serif`;
const SLOTS = 9;        // algarismos no máximo
const GLASS = 5;        // painéis de vidro no máximo

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const HP = 'precision highp float;varying vec2 v;';

const FS_SCENE = HP + `
uniform sampler2D car, num, shd;
uniform vec2 R, fin, L1, L2;
uniform vec4 cam;                 // foco no carro (0-1) e o sítio do ecrã onde fica
uniform vec3 wA, wB, wO;          // cor antiga, cor nova e o círculo que a espalha
uniform float w, A, V, dk, on, turn, lit, sweep, fade, numA, front, ink, numH, numY, mode, carA, hasL, lk, power;
void main() {
  vec2 s = vec2(v.x, 1. - v.y) * R;
  float we = mix(3., 60., dk);
  vec3 wall = mix(wA, wB, smoothstep(we, -we, length(s - wO.xy) - wO.z * (length(R) + 80.)));
  vec2 c = (s - cam.zw) / w + vec2(cam.x, cam.y * A);
  float vg = length((s - vec2(V * .5, R.y * .42)) / max(R.y, 1.));
  vec3 lightW = wall * (1.07 - .54 * min(vg * vg, .9));
  vec3 darkW = vec3(.012, .012, .016) + wall * .34 * exp(-vg * vg * 9.) * (.55 + .45 * on);
  vec3 W3 = mix(lightW, darkW, dk);
  // números à noite: a cor da parede, viva; em paredes cinzentas, brancos
  float mx = max(wall.r, max(wall.g, wall.b)), mn = min(wall.r, min(wall.g, wall.b));
  vec3 glow = mx - mn < .15 ? vec3(.94) : wall * min(1. / mx, 1.4) + .05;
  vec3 nCol = mix(mix(vec3(1.), vec3(.09, .06, 0.), ink), glow, dk);
  float n = 0.;
  vec2 nu = vec2(s.x + turn * V * .05, s.y - numY) / vec2(V, numH);
  if (nu.x > 0. && nu.x < 1. && nu.y > 0. && nu.y < 1.) n = texture2D(num, vec2(nu.x, 1. - nu.y)).a * numA;
  vec3 col = mix(W3, nCol, n * (1. - front));
  if (mode < .5) {
    // ---- carro recortado, pousado no chão ----
    vec2 q = vec2(c.x, c.y / A);
    vec2 su = (q + .15) / 1.3;
    if (su.x > 0. && su.x < 1. && su.y > 0. && su.y < 1.) col *= 1. - texture2D(shd, vec2(su.x, 1. - su.y)).a * .78 * carA;
    vec2 fl = (c - vec2(mix(.5, .86, hasL), 1.02 * A)) * vec2(1., 2.6);
    col += vec3(1., .93, .78) * on * dk * .20 * hasL * exp(-dot(fl, fl) * 4.5);
    vec2 u = q;
    float dep = 1. - abs(u.x - .47) * 1.15 - (1. - u.y) * .18;
    u.x -= turn * .05 * dep;
    u.x = .5 + (u.x - .5) * (1. + turn * turn * .03);
    if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) {
      vec4 k = texture2D(car, vec2(u.x, 1. - u.y));
      vec3 a = k.rgb;
      float L = dot(a, vec3(.3, .59, .11));
      vec3 night = pow(a, vec3(1.18)) * (vec3(.24, .25, .29) + wall * .16) * (1. + .6 * on);
      vec3 b = mix(a * 1.05, night, dk);
      float bd = u.x * .8 + u.y * .35 - sweep, sw = exp(-bd * bd * 160.);
      b += a * sw * mix(.9, 2.2, dk) + sw * .10 * smoothstep(.1, .6, L);
      vec2 f = (u - fin) * vec2(1., A);
      b += a * exp(-dot(f, f) * 13.) * lit * mix(.55, 2.4, dk);
      vec2 d1 = (u - L1) * vec2(1., A), d2 = (u - L2) * vec2(1., A);
      float m = max(smoothstep(1., .55, length(d1 / vec2(.066, .036)) / lk), smoothstep(1., .5, length(d2 / vec2(.036, .036)) / lk));
      b = mix(b, vec3(1.35, 1.28, 1.12) * (.55 + .6 * L), m * smoothstep(.16, .42, L) * on * hasL);
      float side = L1.x > .5 ? u.x : 1. - u.x;
      b += a * exp(-max(0., .52 - side) * 9.) * smoothstep(.35, .75, u.y) * on * dk * .5 * hasL;
      col = mix(col, b, k.a * carA);
    }
    col = mix(col, W3, fade * smoothstep(.50, .17, s.y / R.y));
  } else if (mode < 1.5) {
    // ---- foto inteira (sem recorte): as margens desfazem-se na parede ----
    vec2 u = vec2(c.x, c.y / A), e0 = u;
    u = .5 + (u - .5) / 1.06; u.x -= turn * .022; // folga para a foto poder balançar
    if (e0.x > 0. && e0.x < 1. && e0.y > 0. && e0.y < 1. && u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) {
      vec3 a = texture2D(car, vec2(u.x, 1. - u.y)).rgb;
      vec3 b = mix(a, pow(a, vec3(1.15)) * .55, dk);
      vec2 f = (u - fin) * vec2(1., A);
      b += a * exp(-dot(f, f) * 13.) * lit * mix(.2, 1.4, dk);
      vec2 d1 = (u - L1) * vec2(1., A), d2 = (u - L2) * vec2(1., A);
      float m = max(smoothstep(1., .4, length(d1) / (.034 * lk)), smoothstep(1., .4, length(d2) / (.028 * lk)));
      b = mix(b, vec3(1.3, 1.22, 1.05) * (.6 + .5 * dot(a, vec3(.33))), m * .8 * on * hasL);
      float e = smoothstep(0., .26, e0.y) * smoothstep(1., .90, e0.y);
      if (w < V - 4. || R.x - V > 1.) e *= smoothstep(0., .07, e0.x) * smoothstep(1., .93, e0.x);
      col = mix(W3, b, e * carA);
    }
    col = mix(col, W3, fade * .75 * smoothstep(.50, .12, s.y / R.y));
  } else {
    // ---- desenho de um carro (ainda sem foto) ----
    vec2 q = vec2(c.x + turn * .02, c.y / A);
    if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 k = texture2D(car, vec2(q.x, 1. - q.y)); col = mix(col, mix(k.rgb, k.rgb * (.45 + .3 * lit), dk), k.a * carA); }
  }
  col = mix(col, nCol, n * front);
  if (mode < 1.5 && hasL > .5) {
    vec2 h1 = c - vec2(L1.x + turn * .045, L1.y * A), h2 = c - vec2(L2.x + turn * .028, L2.y * A);
    if (mode > .5) { h1 = c - ((L1 - .5 + vec2(turn * .022, 0.)) * 1.06 + .5) * vec2(1., A); h2 = c - ((L2 - .5 + vec2(turn * .022, 0.)) * 1.06 + .5) * vec2(1., A); }
    h1 /= lk; h2 /= lk; // faróis pequenos na foto têm um brilho pequeno
    float g = exp(-dot(h1, h1) * 300.) * .55 + exp(-length(h1) * 9.) * .42 + exp(-abs(h1.y) * 110.) * exp(-abs(h1.x) * 5.5) * .38;
    g += exp(-dot(h2, h2) * 420.) * .5 + exp(-length(h2) * 10.) * .36 + exp(-abs(h2.y) * 120.) * exp(-abs(h2.x) * 6.5) * .30;
    col += vec3(1., .95, .84) * g * on * mix(.55, 1., dk) * carA * (mode < .5 ? 1. : .7);
  }
  gl_FragColor = vec4(min(col, 1.) * power, 1.);
}`;

const FS_BLUR = HP + `
uniform sampler2D t; uniform vec2 d;
void main() {
  vec3 c = texture2D(t, v).rgb * .227;
  c += (texture2D(t, v + d * 1.385).rgb + texture2D(t, v - d * 1.385).rgb) * .316;
  c += (texture2D(t, v + d * 3.231).rgb + texture2D(t, v - d * 3.231).rgb) * .0705;
  gl_FragColor = vec4(c, 1.);
}`;

// Vidro. r: retângulos (x, y, largura, altura). q: (raio, tinta, sombra).
//   0 menu do +   1 barra de separadores   2 painel   3 e 4 botões redondos
const FS_GLASS = HP + `
uniform sampler2D sc, bl; uniform vec2 R; uniform vec4 r[5]; uniform vec3 q[5]; uniform vec4 bub; uniform float dk, yl, side; uniform vec3 wl;
float rr(vec2 p, vec2 b, float k) { vec2 a = abs(p) - b + k; return length(max(a, 0.)) + min(max(a.x, a.y), 0.) - k; }
vec2 uv(vec2 s) { return vec2(s.x, R.y - s.y) / R; }
void main() {
  vec2 s = vec2(v.x, 1. - v.y) * R;
  vec3 col = texture2D(sc, v).rgb, tint = mix(vec3(1.), vec3(.055, .055, .065), dk);
  float shd = 0.;
  for (int i = 0; i < 5; i++) {
    vec4 b = r[i];
    if (b.z < 2. || b.w < 2.) continue;
    vec2 h = b.zw * .5, p = s - b.xy - h;
    float k = min(q[i].x, min(h.x, h.y)), d = rr(p, h, k);
    if (d > 0.) { shd = max(shd, exp(-max(0., rr(p - vec2(0., 7.), h, k)) / 15.) * .26 * q[i].z); continue; }
    vec2 e = vec2(.7, 0.);
    vec2 n = normalize(vec2(rr(p + e.xy, h, k) - rr(p - e.xy, h, k), rr(p + e.yx, h, k) - rr(p - e.yx, h, k)) + 1e-5);
    float ed = min(24., min(h.x, h.y) * .92), t = clamp(1. + d / ed, 0., 1.);
    // o painel encosta aos lados do ecrã: a lente só se vê na margem que está à vista
    if (i == 2) t *= smoothstep(84., 30., mix(p.y + h.y, p.x + h.x, side));
    float bend = 1. - sqrt(max(0., 1. - t * t));
    vec2 o = -n * bend * ed * 1.55;
    float ca = .10 * bend;
    vec3 S;
    S.r = texture2D(sc, uv(s + o * (1. + ca))).r; S.g = texture2D(sc, uv(s + o)).g; S.b = texture2D(sc, uv(s + o * (1. - ca))).b;
    vec3 g = mix(texture2D(bl, uv(s + o)).rgb, S, smoothstep(.35, 1., t) * .75);
    g = mix(vec3(dot(g, vec3(.3, .59, .11))), g, 1.3);
    float ta = q[i].y * (1. - .80 * smoothstep(.76, 1., t));
    if (i == 1) {
      vec2 bp = s - bub.xy;
      float bd = rr(bp, bub.zw, min(bub.z, bub.w)), m = smoothstep(1., -1., bd), bt = clamp(1. + bd / 14., 0., 1.), b3 = bt * bt * bt;
      vec2 bo = -normalize(bp / bub.zw + 1e-4) * (1. - sqrt(max(0., 1. - bt * bt))) * 13.;
      g = mix(g, mix(texture2D(bl, uv(s + bo)).rgb, texture2D(sc, uv(s + bo)).rgb, .35), m * .6);
      // a barra tem sempre a cor do separador, nunca a do que está por trás
      vec3 wc = mix(wl * mix(.80, .97, yl), vec3(.07, .07, .08) + wl * .12, dk);
      g = mix(g, wc, .90 * (1. - m));
      g = mix(g, vec3(1.), m * mix(.95 - .45 * b3, .17 + .12 * b3, dk));
    } else if (i == 3) g = mix(g, vec3(1.), .14);
    else g = mix(g, tint, ta);
    g += smoothstep(.80, 1., t) * (.16 * max(0., dot(n, vec2(-.55, -.83))) + .07 * max(0., dot(n, vec2(.6, .8))));
    col = mix(col, g, smoothstep(0., -1.2, d));
    shd = i == 2 ? shd * .55 : 0.;
    if (i != 0) break;
  }
  gl_FragColor = vec4(col * (1. - shd), 1.);
}`;

export function createStage(cv) {
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  const S = {};                       // molas: x (valor), v (velocidade), t (alvo)
  const sp = (k, v, st = 170, da = 22, e = .0004) => (S[k] = { x: v, v: 0, t: v, st, da, e });
  let W = 0, H = 0, V = 0, numY = 0, maxD = Math.min(window.devicePixelRatio || 1, 2.5);
  let P = null, tex = {}, fb = {}, ready = false, lost = false;
  let carSrc = null, carA = 1, mode = 2, lights = null;
  let cA = [.89, 0, .12], cB = cA, cX = 60, cY = 0;
  let sweep = -1, flashT = 0, finger = [.5, .4], onFrame = null, lastNum = '', first = true;
  let glass = [], bub = { hw: 30, y: 0 };

  for (const k of ['fx', 'fy']) sp(k, .5, 95, 17.5);
  for (const k of ['px', 'py']) sp(k, .5, 95, 17.5);
  sp('w', 1, 95, 17.5); sp('fade', 0, 95, 17.5);
  sp('panel', 600, 230, 26, .05); sp('bub', 60, 330, 25, .05); sp('menu', 0, 300, 23);
  sp('dk', 0, 60, 15); sp('on', 0, 260, 20); sp('turn', 0, 75, 9); sp('lit', 0, 90, 16);
  sp('ink', 0, 120, 20); sp('na', 0, 120, 20); sp('fs', 100, 110, 19, .02); sp('cm', 0, 130, 21); sp('cmx', 0, 110, 19, .02);
  sp('wp', 1, 42, 13.5, .002); sp('pw', 0, 16, 8); sp('front', 0, 95, 17.5); sp('ca', 1, 90, 18); sp('tag', 0, 150, 17);
  for (let i = 0; i < SLOTS; i++) { sp('d' + i, 0, 38 + i * 3, 10.5); sp('a' + i, 0, 130, 21); sp('x' + i, 0, 110, 19, .02); sp('y' + i, 0, 110, 19, .02); }

  function step(dt) {
    let on = false;
    for (const k in S) {
      const s = S[k];
      if (s.x === s.t && !s.v) continue;
      if (calm) { s.x = s.t; s.v = 0; on = true; continue; }
      const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
      for (let i = 0; i < n; i++) { s.v += ((s.t - s.x) * s.st - s.v * s.da) * h; s.x += s.v * h; }
      if (Math.abs(s.t - s.x) < s.e && Math.abs(s.v) < s.e * 12) { s.x = s.t; s.v = 0; }
      on = true;
    }
    return on;
  }

  // ---------- WebGL ----------
  function prog(fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t);
      gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o) || 'shader');
      gl.attachShader(p, o);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i).name;
      u[a.replace('[0]', '')] = gl.getUniformLocation(p, a);
    }
    return { p, u };
  }
  function mkTex(w, h) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function mkFb(k, w, h) {
    if (fb[k]) { gl.deleteTexture(fb[k].t); gl.deleteFramebuffer(fb[k].f); }
    const t = mkTex(w, h), f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    fb[k] = { t, f, w, h };
  }
  function upload(t, cvs, mip = false) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cvs);
    if (mip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); }
  }
  function initGL() {
    P = { scene: prog(FS_SCENE), blur: prog(FS_BLUR), glass: prog(FS_GLASS) };
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    tex = { num: mkTex(4, 4), car: mkTex(4, 4), shd: mkTex(4, 4) };
    fb = {};
    lastNum = '';
  }
  const nc = document.createElement('canvas'), nx = nc.getContext('2d');
  function buffers() {
    if (!gl || !W) return;
    cv.width = Math.round(W * maxD); cv.height = Math.round(H * maxD);
    mkFb('s', cv.width, cv.height);
    const bw = Math.max(2, Math.round(W * .5)), bh = Math.max(2, Math.round(H * .5));
    mkFb('a', bw, bh); mkFb('b', bw, bh);
    nc.width = Math.round(V * 2); nc.height = Math.round(numHeight() * 2);
    lastNum = '';
  }
  const numHeight = () => Math.min(H * .5, 460);

  // Se o sistema tirar a placa gráfica à app (acontece em segundo plano), refaz tudo
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => {
    lost = false;
    try { initGL(); buffers(); if (carSrc) putCar(); wake(); } catch { /* fica o fundo liso */ }
  });

  // ---------- Número gigante, que roda como um conta-quilómetros ----------
  let numDw = 0;
  function drawNum() {
    let key = '';
    for (const k of ['fs', 'cm', 'cmx']) key += S[k].x.toFixed(2) + ',';
    for (let i = 0; i < SLOTS; i++) if (S['a' + i].x > .005) key += i + ':' + S['d' + i].x.toFixed(3) + S['a' + i].x.toFixed(2) + S['x' + i].x.toFixed(1) + S['y' + i].x.toFixed(2) + ',';
    if (key === lastNum) return;
    lastNum = key;
    const fs = S.fs.x * 2, m = (n) => ((n % 10) + 10) % 10;
    nx.clearRect(0, 0, nc.width, nc.height);
    nx.font = FONT(fs);
    nx.textBaseline = 'alphabetic';
    nx.textAlign = 'center';
    nx.fillStyle = '#fff';
    const dw = fs * numDw, ch = fs * .73, lh = fs * .80;
    for (let i = 0; i < SLOTS; i++) {
      const a = S['a' + i].x;
      if (a < .01) continue;
      const cx = S['x' + i].x * 2 + dw / 2, y = ch + 8 + lh * S['y' + i].x, val = S['d' + i].x, f = Math.floor(val), r = val - f;
      nx.save();
      nx.globalAlpha = Math.min(1, a);
      nx.beginPath(); nx.rect(cx - dw * .56, y - ch - 4, dw * 1.12, ch + 8); nx.clip();
      nx.fillText(m(f), cx, y + r * ch * 1.16);
      if (r > .001) nx.fillText(m(f + 1), cx, y + (r - 1) * ch * 1.16);
      nx.restore();
    }
    if (S.cm.x > .01) { nx.globalAlpha = Math.min(1, S.cm.x); nx.fillText(',', S.cmx.x * 2, ch + 8); nx.globalAlpha = 1; }
    upload(tex.num, nc);
  }

  // rows: linhas de texto só com algarismos e, no máximo, uma vírgula ("175", "393", "8,0")
  let numRows = [], numKey = '';
  let numCap = .29;
  function setNumber(rows, spin = false, cap = numCap) {
    numRows = rows; numCap = cap;
    const n = rows.reduce((a, r) => a + r.replace(',', '').length, 0);
    S.na.t = n ? 1 : 0;
    if (!n || !V) { numKey = ''; return; }
    if (!numDw) { nx.font = FONT(200); numDw = (nx.measureText('0').width / 200) * .93; }
    const cw = numDw * .46, x0 = V >= 600 ? 28 : 16;
    const wide = Math.max(...rows.map((r) => [...r].reduce((a, ch) => a + (ch === ',' ? cw : numDw), 0)));
    const hmax = rows.length > 1 ? H * (H < 620 ? .175 : .205) : H * cap;
    const fs = Math.min((V - x0 * 2) / wide, hmax, V * .62, rows.length > 1 ? 230 : 300);
    S.fs.t = fs;
    let i = 0, comma = false;
    rows.forEach((r, ry) => {
      let x = x0;
      for (const ch of r) {
        if (ch === ',') { comma = true; S.cmx.t = x + cw * fs * .5; if (S.cm.x < .02) S.cmx.x = S.cmx.t; x += cw * fs; continue; }
        const d = S['d' + i], a = S['a' + i], c = ((+ch - d.x) % 10 + 10) % 10;
        a.t = 1;
        d.t = calm ? +ch : d.x + (c < .01 ? 0 : c) + (spin ? 10 * (1 + (i % 3)) : 0);
        if (a.x < .02) { S['x' + i].x = x; S['y' + i].x = ry; }
        S['x' + i].t = x; S['y' + i].t = ry;
        x += numDw * fs;
        i++;
        if (i >= SLOTS) return;
      }
    });
    for (; i < SLOTS; i++) S['a' + i].t = 0;
    S.cm.t = comma ? 1 : 0;
    if (first) { S.fs.x = fs; first = false; }
  }

  // ---------- Carro ----------
  const tile = document.createElement('canvas');
  function putCar() {
    if (!gl || !carSrc) return;
    const th = carSrc.car.height > 1100 ? 2048 : 1024;
    tile.width = 2048; tile.height = th;
    const t = tile.getContext('2d');
    t.clearRect(0, 0, 2048, th);
    t.imageSmoothingQuality = 'high';
    t.drawImage(carSrc.car, 0, 0, 2048, th);
    upload(tex.car, tile, true);
    if (carSrc.shadow) upload(tex.shd, carSrc.shadow);
    tile.width = tile.height = 1;
    ready = true;
  }
  // { car: canvas, shadow: canvas, mode: 'cut' | 'photo' | 'draw', lights: [[u,v],[u,v]] | null }
  function setCar(src) {
    const again = ready;
    carSrc = src;
    carA = src.car.height / src.car.width;
    mode = { cut: 0, photo: 1, draw: 2 }[src.mode];
    lights = src.lights || null;
    if (gl && P && !lost) putCar();
    if (again && !calm) { S.ca.x = 0; S.ca.v = 0; }
    wake();
  }

  // Tamanho dos faróis, pela distância entre os dois
  function lampSize() {
    if (!lights) return 1;
    const [a, b] = lights;
    if (b[0] < 0) return mode === 1 ? .4 : .8;
    return Math.max(.22, Math.min(1.1, Math.hypot(a[0] - b[0], (a[1] - b[1]) * carA) / .295));
  }

  // ---------- Desenhar ----------
  const bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
  const pass = (p, f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p.p); };
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function draw(now) {
    if (onFrame) onFrame();
    if (!gl || !P || lost || !W || !fb.s) return;
    drawNum();
    let p = P.scene, u = p.u;
    pass(p, fb.s.f, fb.s.w, fb.s.h);
    bind(0, tex.car); bind(1, tex.num); bind(2, tex.shd);
    gl.uniform1i(u.car, 0); gl.uniform1i(u.num, 1); gl.uniform1i(u.shd, 2);
    gl.uniform2f(u.R, W, H);
    gl.uniform4f(u.cam, S.fx.x, S.fy.x, S.px.x, S.py.x);
    gl.uniform3f(u.wA, ...cA); gl.uniform3f(u.wB, ...cB); gl.uniform3f(u.wO, cX, cY, Math.max(0, S.wp.x));
    let on = S.on.x;
    if (flashT) {
      const t = now - flashT;
      if (t < 760) on = Math.max(on * .25, (t % 380) < 190 ? 1.15 : .04); else flashT = 0;
    }
    const L = lights || [[.5, .5], [.5, .5]];
    gl.uniform2f(u.L1, ...L[0]); gl.uniform2f(u.L2, ...L[1]);
    const f1 = { w: S.w.x, A: carA, V, dk: S.dk.x, on, turn: S.turn.x, lit: S.lit.x, sweep, fade: S.fade.x, numA: Math.max(0, S.na.x), front: mode === 1 ? 1 : Math.min(1, Math.max(0, S.front.x)),
      ink: S.ink.x, numH: nc.height / 2, numY, mode, carA: ready ? Math.min(1, Math.max(0, S.ca.x)) : 0, hasL: lights ? 1 : 0, lk: lampSize(), power: Math.min(1, Math.max(0, S.pw.x)) };
    for (const k in f1) gl.uniform1f(u[k], f1[k]);
    gl.uniform2f(u.fin, ...finger);
    tri();
    p = P.blur;
    let src = fb.s.t;
    for (const [to, dx, dy] of [['a', 1, 0], ['b', 0, 1], ['a', 2.1, 0], ['b', 0, 2.1], ['a', 3.4, 0], ['b', 0, 3.4]]) {
      pass(p, fb[to].f, fb[to].w, fb[to].h);
      bind(0, src);
      gl.uniform1i(p.u.t, 0);
      gl.uniform2f(p.u.d, dx / fb.a.w, dy / fb.a.h);
      tri();
      src = fb[to].t;
    }
    p = P.glass; u = p.u;
    pass(p, null, cv.width, cv.height);
    bind(0, fb.s.t); bind(1, fb.b.t);
    gl.uniform1i(u.sc, 0); gl.uniform1i(u.bl, 1);
    gl.uniform2f(u.R, W, H);
    const rs = [], qs = [];
    for (let i = 0; i < GLASS; i++) { const g = glass[i]; rs.push(...(g ? [g.x, g.y, g.w, g.h] : [0, 0, 0, 0])); qs.push(...(g ? [g.r, g.tint ?? .9, g.shadow ?? 1] : [0, 0, 0])); }
    gl.uniform4fv(u.r, rs); gl.uniform3fv(u.q, qs);
    const vel = Math.min(18, Math.abs(S.bub.v) * .028);
    gl.uniform4f(u.bub, S.bub.x, bub.y, bub.hw + vel, 27 - vel * .42);
    gl.uniform1f(u.dk, S.dk.x); gl.uniform1f(u.yl, S.ink.x); gl.uniform1f(u.side, glass[2]?.side || 0);
    const wt = Math.min(1, Math.max(0, S.wp.x));
    gl.uniform3f(u.wl, ...cA.map((v, i) => v + (cB[i] - v) * wt));
    tri();
  }

  // ---------- Ciclo ----------
  let run = false, last = 0, idle = 0, slow = 0, cnt = 0, manual = false;
  function wake() { idle = 0; if (!run && !manual) { run = true; last = 0; requestAnimationFrame(tick); } }
  function advance(dt) {
    let on = step(dt);
    if (sweep > -1) { sweep += dt * 1.05; on = true; if (sweep > 1.6) sweep = -1; }
    return on || !!flashT;
  }
  function tick(now) {
    if (manual || document.hidden) { run = false; return; }
    const raw = last ? now - last : 16;
    last = now;
    // Telemóvel com dificuldades: baixa a resolução do cenário em vez de perder fluidez
    if (ready && raw < 200) {
      cnt++;
      if (raw > 24) slow++;
      if (cnt === 50) { if (slow > 22 && maxD > 1) { maxD = Math.max(1, maxD - .5); buffers(); } cnt = slow = 0; }
    }
    const on = advance(Math.min(.034, raw / 1000));
    draw(now);
    if (!on && ++idle > 2) { run = false; return; }
    requestAnimationFrame(tick);
  }

  let ok = false;
  if (gl) { try { initGL(); ok = true; } catch (e) { console.warn('Vitas: sem cenário WebGL', e); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  S.pw.t = 1;
  if (calm) S.pw.x = 1;

  return {
    ok, S, calm, wake,
    set onFrame(f) { onFrame = f; },
    onFrameNow() { for (const k in S) { S[k].x = S[k].t; S[k].v = 0; } if (onFrame) onFrame(); },
    // w, h: ecrã; v: largura da zona do carro (no iPad deitado o painel fica ao lado)
    resize(w, h, v, y) {
      const same = w === W && h === H && v === V;
      W = w; H = h; V = v; numY = y;
      if (!same) { if (ok && !lost) buffers(); setNumber(numRows); }
      wake();
    },
    setCar, setNumber,
    setGlass(list) { glass = list; },
    setBubble(o) { bub = o; },
    // Cor nova: espalha-se a partir de (x, y)
    setWall(c, x, y, now = false) {
      if (c.join() === cB.join()) return;
      cA = now ? c : cB; cB = c; cX = x; cY = y;
      S.wp.x = now || calm ? 1 : 0; S.wp.v = 1.2; S.wp.t = 1;
      wake();
    },
    sweep() { if (!calm) sweep = -.4; wake(); },
    flash() { if (!lights) { this.sweep(); return; } flashT = performance.now(); wake(); },
    get hasLights() { return !!lights; },
    get mode() { return mode; },
    get aspect() { return carA; },
    // Dedo no ecrã -> luz no carro
    touch(x, y, down) {
      finger = [(x - S.px.x) / S.w.x + S.fx.x, ((y - S.py.x) / S.w.x) / carA + S.fy.x];
      S.lit.t = down ? 1 : 0;
      wake();
    },
    // Só para testes e gravações: avança o relógio à mão
    manual(on = true) { manual = on; },
    frame(dt, now) { advance(dt); draw(now); }
  };
}

// ------------------------------------------------------------------
// Preparar as imagens do carro para o cenário
// ------------------------------------------------------------------
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// Máscara (cinzentos) -> canvas com transparência
export function maskToAlpha(img) {
  const c = mk(img.naturalWidth || img.width, img.naturalHeight || img.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { p[i + 3] = p[i]; p[i] = p[i + 1] = p[i + 2] = 255; }
  x.putImageData(d, 0, 0);
  return c;
}

// Foto + máscara -> carro recortado. As cores da margem são esticadas para fora,
// para não ficar uma linha com a cor do fundo da foto à volta do carro.
export function cutCanvas(photo, alpha) {
  const w = photo.naturalWidth || photo.width, h = photo.naturalHeight || photo.height;
  const core = mk(w, h), cx = core.getContext('2d');
  cx.drawImage(photo, 0, 0);
  cx.globalCompositeOperation = 'destination-in';
  cx.drawImage(alpha, 0, 0, w, h);
  cx.drawImage(alpha, 0, 0, w, h); // duas vezes: aperta a margem
  const fill = mk(w, h), fx = fill.getContext('2d');
  fx.drawImage(core, 0, 0);
  fx.globalCompositeOperation = 'destination-over';
  for (const k of [2, 4, 8, 16]) {
    const s = mk(w / k, h / k), sx = s.getContext('2d');
    sx.drawImage(core, 0, 0, s.width, s.height);
    for (let i = 0; i < 6; i++) sx.drawImage(s, 0, 0); // torna opaco o que já tem cor
    fx.drawImage(s, 0, 0, w, h);
  }
  fx.globalCompositeOperation = 'destination-in';
  fx.drawImage(alpha, 0, 0, w, h);
  return fill;
}

// Foto inteira. As que são ao alto mostram só a parte do meio, para o carro não ficar minúsculo
export function wholeCanvas(p) {
  const w = p.naturalWidth, h = Math.min(p.naturalHeight, w * 1.15), c = mk(w, h);
  c.getContext('2d').drawImage(p, 0, (h - p.naturalHeight) / 2);
  return c;
}

// Sombra no chão: o espaço por baixo do carro, entre os pneus, desfocado
function shadowCanvas(alpha) {
  const N = 256, w = 180, h = Math.max(20, Math.round(180 * (alpha.height / alpha.width)));
  const s = mk(w, h), sx = s.getContext('2d', { willReadFrequently: true });
  sx.drawImage(alpha, 0, 0, w, h);
  const p = sx.getImageData(0, 0, w, h).data, pts = [];
  for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (p[(y * w + x) * 4 + 3] > 128) { pts.push([x, y]); break; }
  // envolvente de baixo: é a linha onde os pneus tocam no chão
  const hull = [];
  for (const q of pts) {
    while (hull.length > 1) {
      const a = hull[hull.length - 2], b = hull[hull.length - 1];
      if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0) hull.pop(); else break;
    }
    hull.push(q);
  }
  const out = mk(N, N), ox = out.getContext('2d', { willReadFrequently: true });
  const X = (x) => ((x / w + .15) / 1.3) * N, Y = (y) => ((y / h + .15) / 1.3) * N;
  if (hull.length > 1) {
    const l = hull[0], r = hull[hull.length - 1], y0 = Math.min(l[1], r[1]);
    ox.beginPath();
    ox.moveTo(X(l[0] + w * .03), Y(Math.max(y0, l[1] - h * .06)));
    hull.forEach((q) => ox.lineTo(X(q[0]), Y(q[1] - h * .008)));
    ox.lineTo(X(r[0] - w * .03), Y(Math.max(y0, r[1] - h * .06)));
    ox.closePath();
    ox.fill();
  }
  const d = ox.getImageData(0, 0, N, N), a = new Float32Array(N * N), b = new Float32Array(N * N);
  for (let i = 0; i < a.length; i++) a[i] = d.data[i * 4 + 3];
  const blur = (src, r) => {
    for (const [st, ln] of [[1, N], [N, 1]]) {
      for (let j = 0; j < N; j++) {
        let sum = 0;
        for (let i = -r; i < N; i++) {
          if (i + r < N) sum += src[j * ln + (i + r) * st];
          if (i - r - 1 >= 0) sum -= src[j * ln + (i - r - 1) * st];
          if (i >= 0) b[j * ln + i * st] = sum / (2 * r + 1);
        }
      }
      src.set(b);
    }
  };
  const tight = Float32Array.from(a);
  for (let i = 0; i < 3; i++) blur(a, 9);
  for (let i = 0; i < 2; i++) blur(tight, 3);
  for (let i = 0; i < a.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 0; d.data[i * 4 + 3] = Math.min(255, a[i] * .62 + tight[i] * .42); }
  ox.putImageData(d, 0, 0);
  return out;
}

// Desenho de um carro para quem ainda não pôs foto
function drawing() {
  const c = mk(1024, 600), x = c.getContext('2d');
  x.translate(512, 300); x.scale(44, 44); x.translate(-12, -12.6);
  x.lineWidth = .55; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = 'rgba(255,255,255,.92)';
  x.fillStyle = 'rgba(255,255,255,.16)';
  const body = new Path2D('M1.6 15.8v-3.1c0-.8.5-1.4 1.3-1.6l3-.7 3.3-3.3c.5-.5 1.2-.8 1.9-.8h4.3c.8 0 1.5.3 2 .9l2.7 3.3 1.5.5c.9.3 1.4 1 1.4 1.9v2.9c0 .5-.4.9-.9.9H2.5c-.5 0-.9-.4-.9-.9z');
  x.fill(body); x.stroke(body);
  x.stroke(new Path2D('M6.2 10.5h13M12.8 6.5v4M3 12.9h1.2M21.3 12.7h1'));
  for (const wx of [6.6, 17.6]) {
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.beginPath(); x.arc(wx, 16.4, 2.5, 0, 7); x.fill();
    x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(255,255,255,.16)';
    x.beginPath(); x.arc(wx, 16.4, 1.95, 0, 7); x.fill(); x.stroke();
    x.beginPath(); x.arc(wx, 16.4, .45, 0, 7); x.stroke();
  }
  return c;
}

const cache = new Map(); // o último carro de cada um, já preparado
export async function buildCar({ id, photo, cut, lights, none }) {
  if (none) return { car: mk(2, 2), shadow: null, mode: 'draw', lights: null, key: 'none' };
  const key = `${photo ? photo.length + photo.slice(-24) : ''}|${cut ? cut.length + cut.slice(-24) : ''}`;
  let hit = cache.get(id);
  if (!hit || hit.key !== key) {
    let src;
    if (photo && cut) {
      const [p, m] = await Promise.all([loadImg(photo), loadImg(cut)]);
      const alpha = maskToAlpha(m), car = cutCanvas(p, alpha);
      src = { car, shadow: shadowCanvas(alpha), mode: 'cut' };
    } else if (photo) {
      src = { car: wholeCanvas(await loadImg(photo)), shadow: null, mode: 'photo' };
    } else src = { car: drawing(), shadow: null, mode: 'draw' };
    hit = { key, src };
    cache.set(id, hit);
    if (cache.size > 5) cache.delete(cache.keys().next().value);
  }
  return { ...hit.src, lights: photo ? lights || null : null, key };
}
