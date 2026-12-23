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
  let st = { tab: 'car', app: false, dark: false, wall: [.9, .03, .09], ink: false, num: [], spots: {}, tag: null };
  let open = false, peek = 160, menu = false, menuH = 0, dragging = false, intro = true, onStage = false;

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
  // O carro aparece sempre inteiro. Nos outros separadores fica espaço, entre o
  // número e o carro, para a etiqueta que aponta para o depósito, a roda…
  const TAG_H = 56;
  const numBottom = () => { const n = st.num.length; return n ? top + 62 + S.fs.t * (n > 1 ? 1.53 : st.num[0].includes(',') ? .88 : .73) : top + 56; };
  function camera(q) {
    const A = stage.aspect, z = zone(), photo = stage.mode === 1;
    let c;
    if (photo) {
      c = [.5, .5, V / 2, z + (dock ? -10 : 34) - (V * A) / 2, V, st.tab === 'car' ? 0 : .4];
      if (dock) c[3] = Math.max(c[3], top + 40 + (V * A) / 2);
    } else if (st.tab === 'profile') {
      const w = Math.min(V * .82, (z - top - 62) / A);
      c = [.5, .5, V / 2, top + 58 + (z - top - 58) / 2, Math.max(120, w), 0];
    } else {
      // cabe por baixo do número, tapando-o só um pouco
      const from = tagOn() ? numBottom() + TAG_H + 14 : numBottom() - (st.num.length ? S.fs.t * (dock ? .12 : .36) : -4);
      const w = clamp(Math.min(V * (dock ? .96 : 1), (z + 8 - from) / A), 150, 1100);
      c = [.5, .5, V / 2, z + (dock ? -14 : 8) - (w * A) / 2, w, 0];
    }
    if (q && !dock) {
      const room = P.top - top - 52, w = photo ? V : clamp((room + 8) / A, 90, V * .8);
      const y = photo ? P.top + 24 - (w * A) / 2 : top + 50 + room / 2;
      c = mixv(c, [.5, .5, V / 2, y, w, photo ? .5 : 0], q);
    }
    return c;
  }

  // ---------- Etiqueta que aponta para uma parte do carro ----------
  const tagEl = $('#tag'), tagSvg = $('#tagline'), tagPath = tagSvg.querySelector('path'), tagDots = tagSvg.querySelector('g');
  let tagW = 0, tagKey = '', shown = null; // shown: o que está carregado no cenário
  const tagOn = () => !!(st.tag && stage.ok && H > 600);
  // Ponto do carro (0 a 1) -> ecrã, com o balanço incluído. final: onde vai ficar
  function spot([u, v], final = false) {
    const g = (k) => (final ? S[k].t : S[k].x), A = stage.aspect, t = final ? 0 : S.turn.x;
    let x = u, y = v;
    if (stage.mode === 1) { x = .5 + (u + t * .022 - .5) * 1.06; y = .5 + (v - .5) * 1.06; }
    else x += t * .05 * (1 - Math.abs(u - .47) * 1.15 - (1 - v) * .18);
    return [g('px') + (x - g('fx')) * g('w'), g('py') + (y - g('fy')) * g('w') * A];
  }
  function tagSync() {
    const t = tagOn() ? st.tag : null, key = t ? t.title + '|' + t.value : '';
    if (t && key !== tagKey) {
      tagEl.querySelector('b').textContent = t.title;
      tagEl.querySelector('span').textContent = t.value;
      tagEl.style.maxWidth = V - 32 + 'px';
      tagW = Math.ceil(tagEl.offsetWidth);
    }
    tagKey = key;
  }
  function drawTag() {
    const on = tagOn() && shown === carKey && !dragging && openness() < .12;
    if (S.tag.t !== (on ? 1 : 0)) { S.tag.t = on ? 1 : 0; if (on && !calm) S.tag.v = -2; stage.wake(); }
    const k = clamp(S.tag.x, 0, 1.2);
    tagEl.style.opacity = tagSvg.style.opacity = clamp((k - .35) * 2, 0, 1);
    if (k < .02 || !st.tag) return null;
    const end = spot(st.tag.at, true), now = spot(st.tag.at);
    const x = clamp(end[0] - tagW * (end[0] < V * .4 ? .22 : end[0] > V * .6 ? .78 : .5), 16, Math.max(16, V - 16 - tagW));
    // encostada ao carro, mas sem tapar o número
    const h = S.w.t * stage.aspect, roof = S.py.t - h / 2 + (stage.mode === 1 ? h * .14 : 0);
    let y = Math.max(numBottom() + (st.num.length ? 8 : 0), roof - TAG_H - 14);
    if (end[1] < y + TAG_H + 26) y = Math.min(end[1] + 40, zone() - TAG_H - 14);
    const below = y > end[1], ax = clamp(end[0], x + 26, x + tagW - 26), ay = below ? y : y + TAG_H;
    tagEl.style.transform = `translate3d(${x}px,${y}px,0)`;
    const my = ay + (now[1] - ay) * .5, L = Math.hypot(now[0] - ax, now[1] - ay) * 1.3;
    tagPath.setAttribute('d', `M${ax} ${ay}C${ax} ${my} ${now[0]} ${my} ${now[0]} ${now[1] + (below ? 9 : -9)}`);
    tagPath.style.strokeDasharray = `${L * clamp(k, 0, 1)} ${L * 2}`;
    tagDots.setAttribute('transform', `translate(${now[0]} ${now[1]}) scale(${clamp(k * 1.6 - .6, 0, 1.15)})`);
    const s = .8 + .2 * k;
    return { x: x + (tagW * (1 - s)) / 2, y: y + (TAG_H * (1 - s)) / 2, w: tagW * s, h: TAG_H * s, r: 20, tint: (.86 - .24 * S.dk.x) * clamp(k, 0, 1) };
  }
  const openness = () => (dock ? 0 : clamp((low() - S.panel.x) / Math.max(1, low() - P.top), 0, 1));
  function aim(q = open ? 1 : 0) {
    const c = camera(q);
    ['fx', 'fy', 'px', 'py', 'w', 'fade'].forEach((k, i) => (S[k].t = c[i]));
    S.front.t = 0;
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
      st.app ? { x: gx - 102, y: top, w: 46, h: 46, r: 23, shadow: .5 } : null,
      drawTag()
    ]);
    stage.setBubble({ hw: (T.w - 8) / tabs.length / 2, y: T.y + 31 });
  };

  // ---------- Arrastar o painel ----------
  // O dedo move uma só coisa: primeiro o painel sobe e, quando chega ao topo, o
  // mesmo gesto continua a deslizar o conteúdo. Funciona a partir do painel, do
  // número ou do carro.
  let fling = 0;
  function throwScroll(v) {
    cancelAnimationFrame(fling);
    let last = performance.now();
    const go = (now) => {
      const dt = Math.min(34, now - last); last = now;
      const y0 = scroller.scrollTop;
      scroller.scrollTop = y0 - v * dt;
      v *= .9975 ** dt * .985;
      if (Math.abs(v) > .02 && open && scroller.scrollTop !== y0) fling = requestAnimationFrame(go);
    };
    if (Math.abs(v) > .05 && !calm) fling = requestAnimationFrame(go);
  }
  const drag = (() => {
    let y0 = 0, x0 = 0, u0 = 0, ly = 0, lt = 0, vy = 0, dr = 0, moved = false;
    return {
      get moved() { return moved; }, set moved(v) { moved = v; },
      get active() { return dr === 2; },
      start(x, y, t) { cancelAnimationFrame(fling); if (dock || !st.app) return; y0 = ly = y; x0 = x; lt = t; vy = 0; dr = 1; moved = false; },
      move(x, y, t, e, free = false) {
        if (!dr) return false;
        const d = y - y0;
        if (dr === 1) {
          if (Math.abs(d) < 7 && Math.abs(x - x0) < 7) return false;
          if (Math.abs(x - x0) > Math.abs(d) || (!free && open && !e.target.closest?.('.grab') && (d < 0 || scroller.scrollTop > 0))) { dr = 0; return false; }
          dr = 2; y0 = y; dragging = moved = true;
          u0 = S.panel.x - P.top - scroller.scrollTop;
        }
        vy = .7 * vy + .3 * ((y - ly) / Math.max(1, t - lt));
        ly = y; lt = t;
        const b = low() - P.top;
        let u = u0 + y - y0;
        scroller.scrollTop = Math.max(0, -u);
        if (u > b) u = b + (u - b) * .25;
        S.panel.x = S.panel.t = P.top + Math.max(0, u); S.panel.v = 0;
        aim(clamp((b - u) / Math.max(1, b), 0, 1));
        return true;
      },
      end() {
        if (dr === 2) {
          dragging = false;
          const at = S.panel.x - P.top;
          if (at <= 0) { open = true; settle(); throwScroll(vy); }
          else {
            S.panel.v = clamp(vy * 1000, -4000, 4000);
            setOpen(S.panel.x + vy * 170 < (P.top + low()) / 2);
          }
        }
        dr = 0;
      }
    };
  })();
  (() => {
    panel.addEventListener('touchstart', (e) => { if (e.touches.length === 1) drag.start(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp); }, { passive: true });
    panel.addEventListener('touchmove', (e) => { if (drag.move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp, e) && e.cancelable) e.preventDefault(); }, { passive: false });
    panel.addEventListener('touchend', drag.end);
    panel.addEventListener('touchcancel', drag.end);
    // rato (computador)
    panel.addEventListener('mousedown', (e) => { if (!e.button && !e.target.closest('input,select,textarea')) drag.start(e.clientX, e.clientY, e.timeStamp); });
    window.addEventListener('mousemove', (e) => { if (!onStage && drag.move(e.clientX, e.clientY, e.timeStamp, e)) e.preventDefault(); });
    window.addEventListener('mouseup', () => { if (!onStage) drag.end(); });
    panel.addEventListener('click', (e) => { if (drag.moved) { e.stopPropagation(); e.preventDefault(); drag.moved = false; } }, true);
    panel.querySelector('.grab').addEventListener('click', () => setOpen(!open));
    // roda do rato: também sobre o carro
    for (const el of [panel, touch]) el.addEventListener('wheel', (e) => {
      if (!st.app) return;
      if (el === touch && (open || dock)) scroller.scrollTop += e.deltaY;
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
    let sx = 0, sy = 0, mv = 0, on = false, axis = '';
    touch.addEventListener('pointerdown', (e) => {
      if (menu) { setMenu(false); return; }
      on = onStage = true; sx = e.clientX; sy = e.clientY; mv = 0; axis = '';
      drag.start(sx, sy, e.timeStamp);
      try { touch.setPointerCapture(e.pointerId); } catch { /* idem */ }
      stage.touch(sx, sy, true);
    });
    touch.addEventListener('pointermove', (e) => {
      if (!on) return;
      mv = Math.max(mv, Math.abs(e.clientX - sx), Math.abs(e.clientY - sy));
      // para cima ou para baixo mexe no painel; para os lados roda o carro
      if (axis !== 'x' && drag.move(e.clientX, e.clientY, e.timeStamp, e, true)) { if (!axis) { axis = 'y'; stage.touch(sx, sy, false); } return; }
      if (axis === 'y' || mv < 7) return;
      axis = 'x';
      S.turn.t = clamp((e.clientX - sx) / (Math.min(V, 640) * .32), -1.6, 1.6);
      stage.touch(e.clientX, e.clientY, true);
    });
    const up = (e) => {
      if (!on) return;
      on = onStage = false;
      drag.end();
      drag.moved = false;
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
    shown = id;
    if (!stage.ok) flat(src);
    if (c.none) return aim();
    if (intro) {
      intro = false;
      aim();
      if (!calm) { S.fx.x = .60; S.fy.x = .58; S.px.x = V / 2; S.py.x = H * .5; S.w.x = Math.min(V, 640) * 2.3; stage.sweep(); }
      else for (const k of ['fx', 'fy', 'px', 'py', 'w', 'fade']) S[k].x = S[k].t;
      if (st.dark) lampOn(800);
    } else {
      aim();
      // foto nova: aparece já no sítio, sem viajar a partir da anterior
      for (const k of ['fx', 'fy', 'px', 'py', 'w', 'fade']) { S[k].x = S[k].t; S[k].v = 0; }
      stage.sweep();
    }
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
    tagSync();
    root.classList.toggle('dark', st.dark);
    S.dk.t = st.dark ? 1 : 0;
    S.ink.t = st.ink && !st.dark ? 1 : 0;
    if (!started) { S.dk.x = S.dk.t; S.ink.x = S.ink.t; S.on.x = 0; }
    else if (st.dark !== prev.dark) { if (st.dark) lampOn(); else { clearTimeout(lampT); S.on.t = 0; stage.sweep(); } }
    stage.setWall(st.wall, st.app ? bubX(index()) : V / 2, st.app ? T.y + 31 : H, !started);
    stage.setNumber(st.num, !started, st.tab === 'car' ? .29 : tagOn() ? .215 : .27);
    S.bub.t = bubX(index());
    if (!started) S.bub.x = S.bub.t;
    // ao mudar de separador o carro inclina-se para o lado para onde se andou, e assenta
    if (started && tabChanged) {
      stage.sweep();
      if (st.app && prev.app) { S.turn.v += (tabs.indexOf(st.tab) > tabs.indexOf(prev.tab) ? -1 : 1) * 9; S.tag.x = S.tag.t = 0; S.tag.v = 0; }
    }
    settle(!started || o.app !== prev.app);
    if (!stage.ok) { root.style.setProperty('--wall', `rgb(${st.wall.map((v) => Math.round((st.dark ? v * .3 : v) * 255)).join()})`); flat(); stage.onFrameNow(); }
    started = true;
    if (o.car) setCar(o.car);
    stage.wake();
  }

  function relayout() {
    measure(); measurePeek(); tagSync();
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
