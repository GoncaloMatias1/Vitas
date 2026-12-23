// O cenário da Vitas: a parede colorida, a foto do carro e o vidro.
//
// Tudo é desenhado num só <canvas> com WebGL, em três passagens leves:
//   1. a cena (parede, foto e faróis)
//   2. a mesma cena desfocada, em tamanho pequeno
//   3. o vidro: dentro de cada painel, a cena aparece dobrada como numa lente
// O texto é HTML normal, por cima. Só se desenha enquanto alguma coisa mexe:
// com a app parada, o gasto é zero.

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const GLASS = 4;        // painéis de vidro no máximo

const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const HP = 'precision highp float;varying vec2 v;';

const FS_SCENE = HP + `
uniform sampler2D car;
uniform vec2 R, fin, L1, L2, band;
uniform vec4 box;                 // onde está a foto: x, y, largura, altura
uniform vec3 wA, wB, wO;          // cor antiga, cor nova e o círculo que a espalha
uniform float V, dk, on, turn, lit, sweep, photo, hasL, lk, power, dim;
void main() {
  vec2 s = vec2(v.x, 1. - v.y) * R;
  float we = mix(3., 60., dk);
  vec3 wall = mix(wA, wB, smoothstep(we, -we, length(s - wO.xy) - wO.z * (length(R) + 80.)));
  float vg = length((s - vec2(V * .5, R.y * .2)) / max(R.y, 1.));
  vec3 W3 = mix(wall * (1.07 - .50 * min(vg * vg, .9)), vec3(.012, .012, .016) + wall * .34 * exp(-vg * vg * 7.) * (.7 + .3 * on), dk);
  vec3 col = W3;
  float A = box.w / box.z;
  vec2 e0 = (s - box.xy) / box.zw, u = .5 + (e0 - .5) / 1.06;
  u.x -= turn * .022;             // folga para a foto poder balançar
  if (photo > .002 && e0.x > 0. && e0.x < 1. && e0.y > 0. && e0.y < 1. && s.x < V + 1.) {
    vec3 a = texture2D(car, vec2(u.x, 1. - u.y)).rgb;
    vec3 b = mix(a, pow(a, vec3(1.15)) * .62, dk);
    float bd = u.x * .8 + u.y * .35 - sweep;
    b += a * exp(-bd * bd * 90.) * .45;
    vec2 f = (u - fin) * vec2(1., A);
    b += a * exp(-dot(f, f) * 13.) * lit * mix(.2, 1.2, dk);
    vec2 d1 = (u - L1) * vec2(1., A), d2 = (u - L2) * vec2(1., A);
    float m = max(smoothstep(1., .4, length(d1) / (.034 * lk)), smoothstep(1., .4, length(d2) / (.028 * lk)));
    b = mix(b, vec3(1.3, 1.22, 1.05) * (.6 + .5 * dot(a, vec3(.33))), m * .8 * on * hasL);
    float e = smoothstep(band.x, band.y, s.y) * smoothstep(1., .94, e0.y);
    if (R.x - V > 1.) e *= smoothstep(1., .95, e0.x);
    col = mix(W3, b, e * photo);
    col = mix(col, W3, dim * .75);
    vec2 h1 = (s - box.xy) / box.z - ((L1 - .5 + vec2(turn * .022, 0.)) * 1.06 + .5) * vec2(1., A);
    vec2 h2 = (s - box.xy) / box.z - ((L2 - .5 + vec2(turn * .022, 0.)) * 1.06 + .5) * vec2(1., A);
    h1 /= lk; h2 /= lk;           // faróis pequenos na foto têm um brilho pequeno
    float g = exp(-dot(h1, h1) * 300.) * .55 + exp(-length(h1) * 9.) * .42 + exp(-abs(h1.y) * 110.) * exp(-abs(h1.x) * 5.5) * .38;
    g += exp(-dot(h2, h2) * 420.) * .5 + exp(-length(h2) * 10.) * .36 + exp(-abs(h2.y) * 120.) * exp(-abs(h2.x) * 6.5) * .30;
    col += vec3(1., .95, .84) * g * on * mix(.4, .75, dk) * photo * hasL * (1. - dim);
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
//   0 menu   1 barra de separadores   2 painel   3 botão dos faróis
const FS_GLASS = HP + `
uniform sampler2D sc, bl; uniform vec2 R; uniform vec4 r[4]; uniform vec3 q[4]; uniform vec4 bub; uniform float dk, yl, side; uniform vec3 wl;
float rr(vec2 p, vec2 b, float k) { vec2 a = abs(p) - b + k; return length(max(a, 0.)) + min(max(a.x, a.y), 0.) - k; }
vec2 uv(vec2 s) { return vec2(s.x, R.y - s.y) / R; }
void main() {
  vec2 s = vec2(v.x, 1. - v.y) * R;
  vec3 col = texture2D(sc, v).rgb, tint = mix(vec3(1.), vec3(.055, .055, .065), dk);
  float shd = 0.;
  for (int i = 0; i < 4; i++) {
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
  let W = 0, H = 0, V = 0, maxD = Math.min(window.devicePixelRatio || 1, 2.5);
  let P = null, car = null, fb = {}, lost = false, ready = false;
  let src = null, lights = null, frame = { box: [0, 0, 1, 1], band: [0, 1], dim: 0 };
  let cA = [.89, 0, .12], cB = cA, cX = 60, cY = 0;
  let sweep = -1, flashT = 0, finger = [.5, .4], onFrame = null, glass = [], bub = { hw: 30, y: 0 };

  sp('panel', 600, 230, 26, .05); sp('bub', 60, 330, 25, .05); sp('menu', 0, 300, 23);
  sp('dk', 0, 60, 15); sp('on', 0, 260, 20); sp('turn', 0, 75, 9); sp('lit', 0, 90, 16);
  sp('ink', 0, 120, 20); sp('wp', 1, 42, 13.5, .002); sp('pw', 0, 16, 8); sp('photo', 0, 70, 17);

  function step(dt) {
    let on = false;
    for (const k in S) {
      const s = S[k];
      if (s.x === s.t && !s.v) continue;
      on = true;
      if (calm) { s.x = s.t; s.v = 0; continue; }
      const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
      for (let i = 0; i < n; i++) { s.v += ((s.t - s.x) * s.st - s.v * s.da) * h; s.x += s.v * h; }
      if (Math.abs(s.t - s.x) < s.e && Math.abs(s.v) < s.e * 12) { s.x = s.t; s.v = 0; }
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
  function initGL() {
    P = { scene: prog(FS_SCENE), blur: prog(FS_BLUR), glass: prog(FS_GLASS) };
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    car = mkTex(4, 4);
    fb = {};
  }
  function buffers() {
    if (!gl || !W) return;
    cv.width = Math.round(W * maxD); cv.height = Math.round(H * maxD);
    mkFb('s', cv.width, cv.height);
    const bw = Math.max(2, Math.round(W * .5)), bh = Math.max(2, Math.round(H * .5));
    mkFb('a', bw, bh); mkFb('b', bw, bh);
  }

  // Se o sistema tirar a placa gráfica à app (acontece em segundo plano), refaz tudo
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  cv.addEventListener('webglcontextrestored', () => {
    lost = false;
    try { initGL(); buffers(); if (src) putPhoto(); wake(); } catch { /* fica o fundo liso */ }
  });

  // ---------- Foto ----------
  function putPhoto() {
    const tile = document.createElement('canvas'), t = tile.getContext('2d');
    tile.width = 2048; tile.height = src.height > 1100 ? 2048 : 1024;
    t.imageSmoothingQuality = 'high';
    t.drawImage(src, 0, 0, tile.width, tile.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, car);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    tile.width = tile.height = 1;
    ready = true;
  }
  // Tamanho dos faróis, pela distância entre os dois
  function lampSize() {
    if (!lights) return 1;
    const [a, b] = lights;
    if (b[0] < 0) return .4;
    return Math.max(.22, Math.min(1.1, Math.hypot(a[0] - b[0], ((a[1] - b[1]) * frame.box[3]) / frame.box[2]) / .295));
  }

  // ---------- Desenhar ----------
  const bind = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
  const pass = (p, f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.useProgram(p.p); };
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  const c01 = (v) => Math.min(1, Math.max(0, v));
  function draw(now) {
    if (onFrame) onFrame();
    if (!gl || !P || lost || !W || !fb.s) return;
    let p = P.scene, u = p.u;
    pass(p, fb.s.f, fb.s.w, fb.s.h);
    bind(0, car);
    gl.uniform1i(u.car, 0);
    gl.uniform2f(u.R, W, H);
    gl.uniform4f(u.box, ...frame.box); gl.uniform2f(u.band, ...frame.band);
    gl.uniform3f(u.wA, ...cA); gl.uniform3f(u.wB, ...cB); gl.uniform3f(u.wO, cX, cY, Math.max(0, S.wp.x));
    let on = S.on.x;
    if (flashT) {
      const t = now - flashT;
      if (t < 760) on = Math.max(on * .25, (t % 380) < 190 ? 1.15 : .04); else flashT = 0;
    }
    const L = lights || [[.5, .5], [.5, .5]];
    gl.uniform2f(u.L1, ...L[0]); gl.uniform2f(u.L2, ...L[1]); gl.uniform2f(u.fin, ...finger);
    const f1 = { V, dk: S.dk.x, on, turn: S.turn.x, lit: S.lit.x, sweep, photo: ready ? c01(S.photo.x) : 0, hasL: lights ? 1 : 0, lk: lampSize(), power: c01(S.pw.x), dim: frame.dim };
    for (const k in f1) gl.uniform1f(u[k], f1[k]);
    tri();
    p = P.blur;
    let from = fb.s.t;
    for (const [to, dx, dy] of [['a', 1, 0], ['b', 0, 1], ['a', 2.1, 0], ['b', 0, 2.1], ['a', 3.4, 0], ['b', 0, 3.4]]) {
      pass(p, fb[to].f, fb[to].w, fb[to].h);
      bind(0, from);
      gl.uniform1i(p.u.t, 0);
      gl.uniform2f(p.u.d, dx / fb.a.w, dy / fb.a.h);
      tri();
      from = fb[to].t;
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
    if (raw < 200) {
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
    // w, h: ecrã; v: largura da zona da foto (no iPad deitado o painel fica ao lado)
    resize(w, h, v) {
      const same = w === W && h === H;
      W = w; H = h; V = v;
      if (!same && ok && !lost) buffers();
      wake();
    },
    setPhoto(canvas) { src = canvas; if (gl && P && !lost) putPhoto(); wake(); },
    setLights(l) { lights = l; wake(); },
    setFrame(f) { frame = f; },
    setGlass(list) { glass = list; },
    setBubble(o) { bub = o; },
    // Cor nova: espalha-se a partir de (x, y)
    setWall(c, x, y, now = false) {
      if (c.join() === cB.join()) return;
      cA = now ? c : cB; cB = c; cX = x; cY = y;
      S.wp.x = now || calm ? 1 : 0; S.wp.v = 1.2; S.wp.t = 1;
      wake();
    },
    sweep() { if (!calm && S.photo.t) sweep = -.4; wake(); },
    flash() { if (!lights) { this.sweep(); return; } flashT = performance.now(); wake(); },
    get hasLights() { return !!lights; },
    // Dedo no ecrã -> luz na foto
    touch(x, y, down) { const [bx, by, bw, bh] = frame.box; finger = [(x - bx) / bw, (y - by) / bh]; S.lit.t = down ? 1 : 0; wake(); },
    // Só para testes e gravações: avança o relógio à mão
    manual(on = true) { manual = on; },
    frame(dt, now) { advance(dt); draw(now); }
  };
}
