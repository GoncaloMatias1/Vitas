// Liga o cenário (stage.js) à página: câmara de cada separador, painel de vidro
// que se arrasta, barra de separadores, menu do + e toques no carro.
import { createStage, buildCar } from './stage.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const TAB_H = 62;

export function createScene({ tabs, onTab, onStageTap, onNumber }) {
  const stage = createStage($('#gl')), { S, calm } = stage;
  const root = document.body, panel = $('#panel'), scroller = $('#scroller'), main = $('#main'), bar = $('#tabbar'), touch = $('#touch'), menuEl = $('#menu');
  let W = 390, H = 844, V = 390, top = 14, sb = 0, dock = false;
  let P = { x: 10, w: 370, top: 250, bottom: 740 }, T = { x: 14, y: 750, w: 362 };
  let st = { tab: 'car', app: false, dark: false, wall: [.9, .03, .09], ink: false, num: [], spots: {} };
  let open = false, peek = 160, menu = false, menuH = 0, dragging = false, intro = true;

  // ---------- Medidas ----------
  const probe = document.createElement('i');
  probe.className = 'safe-probe';
  root.appendChild(probe);
  function measure() {
    W = root.clientWidth; H = root.clientHeight;
    const cs = getComputedStyle(probe), pt = parseFloat(cs.paddingTop) || 0;
    sb = parseFloat(cs.paddingBottom) || 0;
    top = pt > 24 ? pt + 2 : pt + 12;
    dock = W > H && W >= 640;
    if (dock) {
      const w = clamp(W * .40, 330, 500);
      P = { x: W - w, w, top: 0, bottom: H }; // encostado à direita
      V = P.x;
    } else {
      // de um lado ao outro do ecrã; o texto acaba por cima da barra, o vidro vai até ao fundo
      P = { x: 0, w: W, top: Math.round(Math.max(H * .30, top + 150)), bottom: H - (st.app ? tabGap() + TAB_H + 6 : 0) };
      V = W;
    }
    const tw = Math.min(V - 28, 470);
    T = { x: (V - tw) / 2, y: H - tabGap() - TAB_H, w: tw };
    const css = root.style;
    css.setProperty('--top', top + 'px');
    css.setProperty('--vw', V + 'px');
    Object.assign(panel.style, { left: P.x + 'px', width: P.w + 'px', top: P.top + 'px', height: P.bottom - P.top + 'px' });
    Object.assign(bar.style, { left: T.x + 'px', width: T.w + 'px', top: T.y + 'px' });
    root.classList.toggle('dock', dock);
    root.classList.toggle('short', H < 620);
    stage.resize(W, H, V, top + 62);
  }
  const tabGap = () => Math.max(sb ? sb - 8 : 0, H > 800 ? 18 : 12);
  const bubX = (i) => T.x + 4 + ((T.w - 8) / tabs.length) * (i + .5);
  const index = () => Math.max(0, tabs.indexOf(st.tab));
  // Topo do painel recolhido
  const low = () => (dock ? P.top : clamp(P.bottom - peek, P.top, P.bottom - 90));
  const zone = () => (dock ? (st.app ? T.y : H) - 10 : low()); // até onde se vê o carro

  // ---------- Câmara ----------
  function camera(q) {
    const A = stage.aspect, z = zone(), sp = st.spots || {}, big = Math.min(V, 640);
    const cut = stage.mode === 0, fs = S.fs.t, rows = st.num.length;
    // largura do carro inteiro: cabe por baixo dos números, tapando-os só um pouco
    const numB = rows ? top + 62 + fs * (rows > 1 ? 1.53 : .73) - fs * (dock ? .12 : .36) : top + 60;
    const whole = clamp(Math.min(V * (dock ? .96 : 1), (z + 8 - numB) / A), 150, 1100);
    const car = [.5, .5, V / 2, z + (dock ? -14 : 8) - (whole * A) / 2, whole, 0];
    let c = car;
    if (stage.mode === 1) {
      // foto inteira: aproxima-se da parte marcada, sem nunca mostrar o fim da foto
      const f = { fuel: sp.tank, maint: sp.wheel, rem: sp.glass }[st.tab], w = V * (f ? 1.9 : st.tab === 'car' || st.tab === 'profile' ? 1 : 1.12);
      if (f) c = [f[0], f[1], clamp(V / 2, V - (1 - f[0]) * w, f[0] * w), clamp(z * .70, z + 34 - (1 - f[1]) * w * A, z), w, .7];
      else c = [.5, .5, V / 2, z + (dock ? -10 : 34) - (w * A) / 2, w, st.tab === 'car' ? 0 : .7];
      if (dock && !f) c[3] = Math.max(c[3], top + 40 + (w * A) / 2);
    } else if (st.tab === 'profile') {
      const w = Math.min(V * .82, (z - top - 62) / A);
      c = [.5, .5, V / 2, top + 58 + (z - top - 58) / 2, Math.max(120, w), 0];
    } else if (st.tab !== 'car') {
      const f = { fuel: sp.tank || [.12, .42], maint: sp.wheel || [.40, .78], rem: sp.glass || [.42, .25] }[st.tab] || [.5, .5];
      const px = { fuel: f[0] > .5 ? .70 : .30, maint: .5, rem: .56 }[st.tab];
      const w = big * (cut ? 1.75 : 1.45) * clamp(.7 / A, .72, 1.1);
      c = [f[0], f[1], V * px, clamp(z * .715, top + 90, z), w, { fuel: .8, maint: .72, rem: .62 }[st.tab]];
    }
    if (q && !dock) {
      const room = P.top - top - 52, w = stage.mode === 1 ? V : clamp((room + 8) / A, 90, V * .8);
      const y = stage.mode === 1 ? P.top + 24 - (w * A) / 2 : top + 50 + room / 2;
      c = mixv(c, [.5, .5, V / 2, y, w, stage.mode === 1 ? .5 : 0], q);
    }
    return c;
  }
  const openness = () => (dock ? 0 : clamp((low() - S.panel.x) / Math.max(1, low() - P.top), 0, 1));
  function aim(q = open ? 1 : 0) {
    const c = camera(q);
    ['fx', 'fy', 'px', 'py', 'w', 'fade'].forEach((k, i) => (S[k].t = c[i]));
    S.front.t = st.tab === 'car' || st.tab === 'profile' ? 0 : 1;
    S.na.t = st.num.length ? 1 - Math.min(1, dock ? 0 : q * 2) : 0;
    stage.wake();
  }

  // ---------- Painel ----------
  function measurePeek() {
    if (dock) { peek = P.bottom - P.top; return; }
    const pk = main.querySelector('.pk'), h = (pk ? pk.offsetTop : main.scrollHeight) + (st.app ? 42 : 0);
    const cap = st.app ? Math.max(H * (st.tab === 'profile' ? .44 : .34), 150) : H * .72;
    peek = clamp(h, 92, Math.min(cap, P.bottom - P.top));
  }
  function settle(jump = false) {
    if (dragging) return;
    S.panel.t = open ? P.top : low();
    if (jump || calm) { S.panel.x = S.panel.t; S.panel.v = 0; }
    root.classList.toggle('open', open || dock);
    panel.querySelector('.grab').setAttribute('aria-expanded', open);
    aim();
  }
  function setOpen(o) {
    if (dock) return;
    open = o;
    if (!o) scroller.scrollTop = 0;
    settle();
  }

  stage.onFrame = () => {
    const y = dock ? 0 : S.panel.x - P.top;
    panel.style.transform = `translate3d(0,${y}px,0)`;
    panel.style.clipPath = dock ? '' : `inset(0 0 ${Math.max(0, y)}px 0 round 36px 36px 0 0)`;
    const m = Math.max(0, S.menu.x), d = S.dk.x, gx = V - 14;
    const base = .95 - .39 * d, e = openness();
    stage.setGlass([
      m > .02 ? { x: gx - 46 - 194 * m, y: top + 56 * Math.min(1, m * 1.4), w: 46 + 194 * m, h: 46 + (menuH - 46) * m, r: 23 + 7 * m, tint: .93 - .27 * d } : null,
      st.app ? { x: T.x, y: T.y, w: T.w, h: TAB_H, r: 31 } : null,
      dock ? { x: P.x, y: -2, w: P.w + 60, h: H + 4, r: 36, side: 1, tint: base + .16 * d } : { x: -2, y: S.panel.x, w: W + 4, h: Math.max(4, H + 60 - S.panel.x), r: 36, tint: base + .16 * e * d },
      st.app ? { x: gx - 102, y: top, w: 46, h: 46, r: 23, shadow: .5 } : null
    ]);
    stage.setBubble({ hw: (T.w - 8) / tabs.length / 2, y: T.y + 31 });
  };

  // ---------- Arrastar o painel ----------
  (() => {
    let y0 = 0, x0 = 0, s0 = 0, ly = 0, lt = 0, vy = 0, dr = 0, moved = false;
    const start = (x, y, t) => { if (dock || !st.app) return; y0 = ly = y; x0 = x; s0 = S.panel.x; lt = t; vy = 0; dr = 1; moved = false; };
    const move = (x, y, t, e) => {
      if (!dr) return false;
      const d = y - y0;
      if (dr === 1) {
        if (Math.abs(d) < 7 && Math.abs(x - x0) < 7) return false;
        const grab = e.target.closest?.('.grab');
        if (Math.abs(x - x0) > Math.abs(d) || (open && !grab && (d < 0 || scroller.scrollTop > 0))) { dr = 0; return false; }
        dr = 2; y0 = y; dragging = moved = true;
      }
      vy = .7 * vy + .3 * ((y - ly) / Math.max(1, t - lt));
      ly = y; lt = t;
      const a = P.top, b = low();
      let p = s0 + y - y0;
      if (p < a) p = a - (a - p) * .25;
      if (p > b) p = b + (p - b) * .25;
      S.panel.x = S.panel.t = p; S.panel.v = 0;
      aim(clamp((b - p) / Math.max(1, b - a), 0, 1));
      return true;
    };
    const end = () => {
      if (dr === 2) {
        dragging = false;
        const o = S.panel.x + vy * 170 < (P.top + low()) / 2;
        S.panel.v = clamp(vy * 1000, -4000, 4000);
        setOpen(o);
      }
      dr = 0;
    };
    panel.addEventListener('touchstart', (e) => { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp); }, { passive: true });
    panel.addEventListener('touchmove', (e) => { if (move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp, e) && e.cancelable) e.preventDefault(); }, { passive: false });
    panel.addEventListener('touchend', end);
    panel.addEventListener('touchcancel', end);
    // rato (computador)
    panel.addEventListener('mousedown', (e) => { if (!e.button && !e.target.closest('input,select,textarea')) start(e.clientX, e.clientY, e.timeStamp); });
    window.addEventListener('mousemove', (e) => { if (dr && move(e.clientX, e.clientY, e.timeStamp, e)) e.preventDefault(); });
    window.addEventListener('mouseup', end);
    panel.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    panel.querySelector('.grab').addEventListener('click', () => setOpen(!open));
    panel.addEventListener('wheel', (e) => {
      if (!st.app) return;
      if (!open && e.deltaY > 8) setOpen(true);
      else if (open && scroller.scrollTop <= 0 && e.deltaY < -12) setOpen(false);
    }, { passive: true });
    // Recolhido, o conteúdo fica sempre no início
    scroller.addEventListener('scroll', () => { if (st.app && !open && !dock && !dragging && scroller.scrollTop) scroller.scrollTop = 0; }, { passive: true });
    // Teclado: ao entrar num elemento escondido, o painel sobe
    panel.addEventListener('focusin', (e) => { if (st.app && !open && !dock && e.target.matches(':focus-visible') && e.target.getBoundingClientRect().bottom > P.bottom) setOpen(true); });
  })();

  // ---------- Barra de separadores ----------
  (() => {
    let d = 0, x0 = 0, last = -1;
    const near = (x) => clamp(Math.floor((x - T.x - 4) / ((T.w - 8) / tabs.length)), 0, tabs.length - 1);
    const mark = (i) => { if (i !== last) { last = i; bar.querySelectorAll('.tab').forEach((b, k) => b.classList.toggle('over', k === i)); } };
    bar.addEventListener('pointerdown', (e) => { d = 1; x0 = e.clientX; last = -1; try { bar.setPointerCapture(e.pointerId); } catch { /* rato já largado */ } });
    bar.addEventListener('pointermove', (e) => {
      if (!d || (d === 1 && Math.abs(e.clientX - x0) < 8)) return;
      d = 2;
      S.bub.t = clamp(e.clientX, bubX(0), bubX(tabs.length - 1));
      mark(near(e.clientX));
      stage.wake();
    });
    bar.addEventListener('pointerup', (e) => { if (!d) return; d = 0; mark(-1); onTab(tabs[near(e.clientX)]); S.bub.t = bubX(index()); stage.wake(); });
    bar.addEventListener('pointercancel', () => { d = 0; mark(-1); S.bub.t = bubX(index()); stage.wake(); });
    bar.addEventListener('click', (e) => { if (e.detail === 0) { const b = e.target.closest('.tab'); if (b) onTab(b.dataset.tab); } });
  })();

  // ---------- Tocar e arrastar o carro ----------
  (() => {
    let sx = 0, sy = 0, mv = 0, on = false;
    touch.addEventListener('pointerdown', (e) => {
      if (menu) { setMenu(false); return; }
      on = true; sx = e.clientX; sy = e.clientY; mv = 0;
      try { touch.setPointerCapture(e.pointerId); } catch { /* idem */ }
      stage.touch(sx, sy, true);
    });
    touch.addEventListener('pointermove', (e) => {
      if (!on) return;
      mv = Math.max(mv, Math.abs(e.clientX - sx), Math.abs(e.clientY - sy));
      S.turn.t = clamp((e.clientX - sx) / (Math.min(V, 640) * .32), -1.6, 1.6);
      stage.touch(e.clientX, e.clientY, true);
    });
    const up = (e) => {
      if (!on) return;
      on = false;
      stage.touch(e.clientX, e.clientY, false);
      S.turn.t = 0;
      if (mv > 7 || e.type !== 'pointerup') return;
      if (open) return setOpen(false);
      const fs = S.fs.t, n = Math.max(0, ...st.num.map((r) => r.length));
      const inNum = st.num.length && sy > top + 56 && sy < top + 66 + fs * (st.num.length > 1 ? 1.53 : .8) && sx < 30 + n * fs * .62;
      const onCar = Math.abs(sy - S.py.x) < (S.w.x * stage.aspect) / 2 * .8 && Math.abs(sx - S.px.x) < S.w.x * .42;
      if (inNum && !(onCar && sy > S.py.x - S.w.x * stage.aspect * .32) && onNumber()) return;
      if (!onStageTap()) stage.flash();
    };
    touch.addEventListener('pointerup', up);
    touch.addEventListener('pointercancel', up);
  })();

  // ---------- Menu do + ----------
  function setMenu(items) {
    menu = !!items;
    if (items) {
      menuEl.innerHTML = items.map((m) => `<button type="button" role="menuitem" data-add="${m.id}">${m.icon}<span>${m.label}</span></button>`).join('');
      menuH = 16 + items.length * 52;
    }
    menuEl.classList.toggle('on', menu);
    menuEl.inert = !menu;
    $('#addBtn').setAttribute('aria-expanded', menu);
    S.menu.t = menu ? 1 : 0;
    if (calm) S.menu.x = S.menu.t;
    stage.wake();
  }

  // ---------- Carro ----------
  let carKey = null, seq = 0;
  async function setCar(c) {
    const lights = c.spots?.lights || null;
    const id = [c.id, c.photo?.length, c.photo?.slice(-24), c.cut?.length, c.cut?.slice(-24), c.none, JSON.stringify(lights)].join('|');
    if (id === carKey) return;
    carKey = id;
    const n = ++seq;
    let src;
    try { src = await buildCar({ id: c.id, photo: c.photo, cut: c.cut, lights, none: c.none }); }
    catch { src = await buildCar({ id: c.id + ':x' }); }
    if (n !== seq) return;
    stage.setCar(src);
    if (!stage.ok) flat(src);
    if (c.none) return aim();
    if (intro) {
      intro = false;
      aim();
      if (!calm) { S.fx.x = .60; S.fy.x = .58; S.px.x = V / 2; S.py.x = H * .5; S.w.x = Math.min(V, 640) * 2.3; stage.sweep(); }
      else for (const k of ['fx', 'fy', 'px', 'py', 'w', 'fade']) S[k].x = S[k].t;
      if (st.dark) lampOn(800);
    } else { stage.sweep(); aim(); }
  }
  // Aparelhos sem WebGL: carro e número em HTML normal
  function flat(src) {
    root.classList.add('nogl');
    let f = $('#flat');
    if (!f) { f = document.createElement('div'); f.id = 'flat'; f.innerHTML = '<b></b><img alt="">'; touch.before(f); }
    if (src) f.querySelector('img').src = src.car.toDataURL('image/png');
    f.querySelector('b').innerHTML = st.num.join('<br>');
  }

  // ---------- Faróis (modo escuro) ----------
  let lampT;
  function lampOn(wait = 330) {
    if (calm) { S.on.x = S.on.t = 1; return; }
    S.on.x = 0; S.on.v = 0; S.on.t = 0;
    clearTimeout(lampT);
    lampT = setTimeout(() => { if (st.dark) { S.on.t = 1; S.on.v = 14; stage.wake(); } }, wait);
  }

  /**
   * Mostra um estado da app. Pode ser chamado as vezes que for preciso: só se
   * mexe o que mudou. o: { tab, app, dark, wall, ink, num, spots, car }
   */
  let started = false;
  function show(o) {
    const prev = st, tabChanged = o.tab !== prev.tab || o.app !== prev.app;
    st = { ...st, ...o };
    if (!started || o.app !== prev.app || W !== root.clientWidth || H !== root.clientHeight) measure();
    if (tabChanged) { open = false; scroller.scrollTop = 0; }
    measurePeek();
    root.classList.toggle('dark', st.dark);
    S.dk.t = st.dark ? 1 : 0;
    S.ink.t = st.ink && !st.dark ? 1 : 0;
    if (!started) { S.dk.x = S.dk.t; S.ink.x = S.ink.t; S.on.x = 0; }
    else if (st.dark !== prev.dark) { if (st.dark) lampOn(); else { clearTimeout(lampT); S.on.t = 0; stage.sweep(); } }
    stage.setWall(st.wall, st.app ? bubX(index()) : V / 2, st.app ? T.y + 31 : H, !started);
    stage.setNumber(st.num, !started);
    S.bub.t = bubX(index());
    if (!started) S.bub.x = S.bub.t;
    if (started && tabChanged) stage.sweep();
    settle(!started || o.app !== prev.app);
    if (!stage.ok) { root.style.setProperty('--wall', `rgb(${st.wall.map((v) => Math.round((st.dark ? v * .3 : v) * 255)).join()})`); flat(); stage.onFrameNow(); }
    started = true;
    if (o.car) setCar(o.car);
    stage.wake();
  }

  function relayout() {
    measure(); measurePeek();
    S.bub.t = S.bub.x = bubX(index());
    settle(true);
    if (!stage.ok) stage.onFrameNow();
  }
  new ResizeObserver(() => { if (started && (W !== root.clientWidth || H !== root.clientHeight)) relayout(); }).observe(root);

  return {
    stage, show, setMenu, setOpen, relayout, flash: () => stage.flash(),
    get menuOpen() { return menu; },
    get isOpen() { return open; },
    get docked() { return dock; }
  };
}
