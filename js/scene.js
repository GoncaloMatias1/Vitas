// Liga o cenário (stage.js) à página: onde fica a foto, o painel de vidro que se
// arrasta, a barra de separadores, os menus de vidro e os toques na foto.
import { createStage } from './stage.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAB_H = 62, ROW = 54;

export function createScene({ tabs, onTab, onStageTap }) {
  const stage = createStage($('#gl')), { S, calm } = stage;
  const root = document.body, panel = $('#panel'), scroller = $('#scroller'), main = $('#main'), bar = $('#tabbar'), touch = $('#touch'), menuEl = $('#menu'), bigEl = $('#big');
  let W = 390, H = 844, V = 390, top = 14, sb = 0, dock = false;
  // raised: topo do painel logo por baixo do cabeçalho; rest: onde fica parado
  let P = { x: 0, w: 390, raised: 170, rest: 340, bottom: 740 }, T = { x: 14, y: 750, w: 362 };
  let st = { tab: 'car', app: false, dark: false, wall: [.9, .03, .09], ink: false, big: false, photo: null, lights: null };
  let open = false, menu = null, dragging = false, onStage = false, aspect = .75;

  // ---------- Medidas ----------
  const probe = document.createElement('i');
  probe.className = 'safe-probe';
  root.appendChild(probe);
  let bub = null;
  const tabGap = () => Math.max(sb ? sb - 8 : 0, H > 800 ? 18 : 12);
  function measure() {
    W = root.clientWidth; H = root.clientHeight;
    const cs = getComputedStyle(probe), pt = parseFloat(cs.paddingTop) || 0;
    sb = parseFloat(cs.paddingBottom) || 0;
    top = pt > 24 ? pt + 2 : pt + 12;
    dock = st.app && W > H && W >= 640;
    const w = dock ? clamp(W * .42, 330, 560) : W;
    V = W - (dock ? w : 0);
    // o texto do cabeçalho pode ter várias linhas: o painel começa sempre abaixo dele
    const raised = Math.round(top + Math.max(st.big ? 108 : 62, 34 + (st.app ? bigEl.offsetHeight : 0) + 10));
    P = dock ? { x: V, w, raised: 0, rest: 0, bottom: H }
      : { x: 0, w: W, raised, rest: raised, bottom: H };
    // a foto só aparece no separador Carro: o painel desce para a deixar ver
    if (!dock && st.app && st.photo) P.rest = Math.round(Math.max(H * .40, raised + 110));
    const tw = Math.min(V - 28, 470);
    T = { x: (V - tw) / 2, y: H - tabGap() - TAB_H, w: tw };
    root.style.setProperty('--top', top + 'px');
    root.style.setProperty('--vw', V + 'px');
    root.style.setProperty('--gap', tabGap() + 'px'); // espaço por baixo da barra
    root.classList.toggle('dock', dock);
    Object.assign(panel.style, { left: P.x + 'px', width: P.w + 'px', top: P.raised + 'px', height: P.bottom - P.raised + 'px' });
    Object.assign(bar.style, { left: T.x + 'px', width: T.w + 'px', top: T.y + 'px' });
    if (!st.app) { // ecrãs iniciais: o painel tem a altura do que lá está
      P.raised = P.rest = Math.round(Math.max(H * .26, H - main.scrollHeight));
      panel.style.top = P.raised + 'px'; panel.style.height = H - P.raised + 'px';
    }
    stage.resize(W, H, V);
  }
  const bubX = (i) => T.x + 4 + ((T.w - 8) / tabs.length) * (i + .5);
  const index = () => Math.max(0, tabs.indexOf(st.tab));
  const slides = () => P.rest > P.raised + 1;
  const openness = () => (slides() ? clamp((P.rest - S.panel.x) / (P.rest - P.raised), 0, 1) : 0);

  // ---------- Foto ----------
  // Encostada ao painel, com a parte de cima a desfazer-se na parede
  function photoFrame() {
    const q = openness(), z = dock ? H : P.rest + 34, y0 = dock ? top + 60 : top + 10;
    let w = V;
    if (dock) w = Math.max(V, (H * .74) / aspect);
    const h = w * aspect, tall = h > z - y0;
    const y = (tall ? (y0 + z) / 2 - h / 2 : z - h) - q * 36;
    const from = Math.max(y, top + (dock ? 96 : 34));
    return { box: [(V - w) / 2, Math.max(y, z - h - q * 36), w, h], band: [from, from + 110], dim: q };
  }

  // ---------- Painel ----------
  function settle(jump = false) {
    if (dragging) return;
    S.panel.t = open || !slides() ? P.raised : P.rest;
    if (jump || calm) { S.panel.x = S.panel.t; S.panel.v = 0; }
    root.classList.toggle('open', open || !slides());
    root.classList.toggle('slides', slides());
    panel.querySelector('.grab').setAttribute('aria-expanded', open);
    stage.wake();
  }
  function setOpen(o) {
    if (!slides()) { if (!o) scroller.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); return; }
    open = o;
    if (!o) scroller.scrollTop = 0;
    settle();
  }

  stage.onFrame = () => {
    const y = dock ? 0 : S.panel.x - P.raised, d = S.dk.x, m = Math.max(0, S.menu.x);
    panel.style.transform = `translate3d(0,${y}px,0)`;
    panel.style.clipPath = dock ? '' : `inset(0 0 ${Math.max(0, y)}px 0 round 36px 36px 0 0)`;
    const base = .95 - .39 * d;
    stage.setFrame(photoFrame());
    // A pílula do separador escolhido estica com a velocidade, como uma gota
    if (st.app && bar.firstChild) {
      const v = Math.min(18, Math.abs(S.bub.v) * .028), hw = (T.w - 8) / tabs.length / 2;
      (bub ||= bar.querySelector('.bub')).style.transform = `translate3d(${S.bub.x - T.x - hw}px,0,0) scale(${1 + v / hw},${1 - v * .015})`;
    }
    // o menu passa por cima do texto do painel, por isso o vidro dele é da página
    if (menu) {
      const { x, y: my, w, h } = menu.to, a = menu.from, g = (p, q) => p + (q - p) * m, s = menuEl.style;
      s.transform = `translate3d(${g(a.x, x)}px,${g(a.y, my)}px,0)`;
      s.width = Math.max(0, g(a.w, w)) + 'px'; s.height = Math.max(0, g(a.h, h)) + 'px';
      s.borderRadius = Math.max(0, g(a.h / 2, 30)) + 'px';
      s.visibility = m > .02 ? 'visible' : 'hidden';
      s.opacity = m > .33 ? '' : m * 3;
    }
    stage.setGlass([
      null,
      dock ? { x: P.x, y: -2, w: P.w + 60, h: H + 4, r: 36, side: 1, tint: base + .16 * d } : { x: -2, y: S.panel.x, w: W + 4, h: Math.max(4, H + 60 - S.panel.x), r: 36, tint: base + .14 * d },
      st.app ? { x: V - 116, y: top, w: 46, h: 46, r: 23, shadow: .5 } : null
    ]);
  };

  // ---------- Arrastar ----------
  // O dedo move uma só coisa: primeiro o painel sobe e, quando chega ao topo, o
  // mesmo gesto continua a deslizar o conteúdo. Funciona a partir do painel, do
  // cabeçalho ou da foto.
  let fling = 0;
  function throwScroll(v) {
    cancelAnimationFrame(fling);
    let last = performance.now(), pos = scroller.scrollTop;
    const max = scroller.scrollHeight - scroller.clientHeight;
    const go = (now) => {
      const dt = Math.min(34, now - last); last = now;
      pos = clamp(pos - v * dt, 0, max);
      scroller.scrollTop = pos;
      v *= .998 ** dt;
      if (Math.abs(v) > .015 && pos > 0 && pos < max) fling = requestAnimationFrame(go);
    };
    if (Math.abs(v) > .05 && !calm) fling = requestAnimationFrame(go);
  }
  const drag = (() => {
    let y0 = 0, x0 = 0, u0 = 0, ly = 0, lt = 0, vy = 0, dr = 0, moved = false;
    return {
      get moved() { return moved; }, set moved(v) { moved = v; },
      start(x, y, t) { cancelAnimationFrame(fling); if (!st.app) return; y0 = ly = y; x0 = x; lt = t; vy = 0; dr = 1; moved = false; },
      move(x, y, t, e, free = false) {
        if (!dr) return false;
        const d = y - y0;
        if (dr === 1) {
          if (Math.abs(d) < 7 && Math.abs(x - x0) < 7) return false;
          const atTop = open || !slides();
          // dentro do painel já aberto o deslizar é o normal do telemóvel
          if (Math.abs(x - x0) > Math.abs(d) || (!free && atTop && (!slides() || (!e.target.closest?.('.grab') && (d < 0 || scroller.scrollTop > 0))))) { dr = 0; return false; }
          dr = 2; y0 = y; dragging = moved = true;
          u0 = (dock ? 0 : S.panel.x - P.raised) - scroller.scrollTop;
        }
        vy = .7 * vy + .3 * ((y - ly) / Math.max(1, t - lt));
        ly = y; lt = t;
        const b = P.rest - P.raised;
        let u = u0 + y - y0;
        scroller.scrollTop = Math.max(0, -u);
        if (u > b) u = b + (u - b) * .25;
        if (!dock) { S.panel.x = S.panel.t = P.raised + Math.max(0, u); S.panel.v = 0; }
        stage.wake();
        return true;
      },
      end() {
        if (dr === 2) {
          dragging = false;
          if (dock || S.panel.x <= P.raised) { open = slides(); settle(); throwScroll(vy); }
          else {
            S.panel.v = clamp(vy * 1000, -4000, 4000);
            open = slides() && S.panel.x + vy * 170 < (P.raised + P.rest) / 2;
            if (!open) scroller.scrollTop = 0;
            settle();
          }
        }
        dr = 0;
      }
    };
  })();
  (() => {
    for (const el of [panel, $('.top')]) {
      el.addEventListener('touchstart', (e) => { if (e.touches.length === 1) drag.start(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp); }, { passive: true });
      el.addEventListener('touchmove', (e) => { if (drag.move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp, e, el !== panel) && e.cancelable) e.preventDefault(); }, { passive: false });
      el.addEventListener('touchend', drag.end);
      el.addEventListener('touchcancel', drag.end);
    }
    // rato (computador)
    panel.addEventListener('mousedown', (e) => { if (!e.button && !e.target.closest('input,select,textarea')) drag.start(e.clientX, e.clientY, e.timeStamp); });
    window.addEventListener('mousemove', (e) => { if (!onStage && drag.move(e.clientX, e.clientY, e.timeStamp, e)) e.preventDefault(); });
    window.addEventListener('mouseup', () => { if (!onStage) drag.end(); });
    panel.addEventListener('click', (e) => { if (drag.moved) { e.stopPropagation(); e.preventDefault(); drag.moved = false; } }, true);
    panel.querySelector('.grab').addEventListener('click', () => setOpen(!open));
    // roda do rato: também sobre a foto
    for (const el of [panel, touch]) el.addEventListener('wheel', (e) => {
      if (!st.app) return;
      const atTop = open || !slides();
      if (el === touch && atTop) scroller.scrollTop += e.deltaY;
      if (!atTop && e.deltaY > 8) setOpen(true);
      else if (open && scroller.scrollTop <= 0 && e.deltaY < -12) setOpen(false);
    }, { passive: true });
    // Com o painel em baixo, o conteúdo fica sempre no início
    scroller.addEventListener('scroll', () => { if (slides() && !open && !dragging && scroller.scrollTop) scroller.scrollTop = 0; }, { passive: true });
    // Teclado: ao entrar num elemento escondido, o painel sobe
    panel.addEventListener('focusin', (e) => { if (slides() && !open && e.target.matches(':focus-visible') && e.target.getBoundingClientRect().bottom > T.y) setOpen(true); });
  })();

  // ---------- Barra de separadores ----------
  (() => {
    let d = 0, x0 = 0, last = -1;
    const near = (x) => clamp(Math.floor((x - T.x - 4) / ((T.w - 8) / tabs.length)), 0, tabs.length - 1);
    const mark = (i) => { if (i !== last) { last = i; bar.querySelectorAll('.tab').forEach((b, k) => b.classList.toggle('over', k === i)); } };
    bar.addEventListener('pointerdown', (e) => { d = 1; x0 = e.clientX; last = -1; try { bar.setPointerCapture(e.pointerId); } catch { /* rato já largado */ } });
    bar.addEventListener('pointermove', (e) => {
      if (!d || (d === 1 && Math.abs(e.clientX - x0) < 8)) return;
      if (d === 1) bar.classList.add('lift');
      d = 2;
      S.bub.t = clamp(e.clientX, bubX(0), bubX(tabs.length - 1));
      mark(near(e.clientX));
      stage.wake();
    });
    bar.addEventListener('pointerup', (e) => { if (!d) return; d = 0; bar.classList.remove('lift'); mark(-1); onTab(tabs[near(e.clientX)]); S.bub.t = bubX(index()); stage.wake(); });
    bar.addEventListener('pointercancel', () => { d = 0; bar.classList.remove('lift'); mark(-1); S.bub.t = bubX(index()); stage.wake(); });
    bar.addEventListener('click', (e) => { if (e.detail === 0) { const b = e.target.closest('.tab'); if (b) onTab(b.dataset.tab); } });
  })();

  // ---------- Tocar na foto ----------
  (() => {
    let sx = 0, sy = 0, mv = 0, on = false, axis = '';
    touch.addEventListener('pointerdown', (e) => {
      if (S.menu.t) { setMenu(null); return; }
      on = onStage = true; sx = e.clientX; sy = e.clientY; mv = 0; axis = '';
      drag.start(sx, sy, e.timeStamp);
      try { touch.setPointerCapture(e.pointerId); } catch { /* idem */ }
      stage.touch(sx, sy, true);
    });
    touch.addEventListener('pointermove', (e) => {
      if (!on) return;
      mv = Math.max(mv, Math.abs(e.clientX - sx), Math.abs(e.clientY - sy));
      // para cima ou para baixo mexe no painel; para os lados balança a foto
      if (axis !== 'x' && drag.move(e.clientX, e.clientY, e.timeStamp, e, true)) { if (!axis) { axis = 'y'; stage.touch(sx, sy, false); } return; }
      if (axis === 'y' || mv < 7) return;
      axis = 'x';
      S.turn.t = clamp((e.clientX - sx) / (Math.min(V, 640) * .32), -1.1, 1.1);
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
      if (S.photo.t && !onStageTap()) stage.flash();
    };
    touch.addEventListener('pointerup', up);
    touch.addEventListener('pointercancel', up);
  })();

  // ---------- Menus de vidro ----------
  // O vidro cresce a partir do botão. at: 'add' (à direita) ou 'who' (à esquerda)
  function setMenu(html, { rows = 0, at = 'add', w = 240 } = {}) {
    if (html) {
      menuEl.innerHTML = `<div style="width:${w}px">${html}</div>`;
      const to = { x: at === 'add' ? V - 14 - w : 14, y: top + (at === 'add' ? 56 : 42), w, h: 16 + rows * ROW };
      to.h = Math.min(to.h, H - to.y - 20);
      menu = { at, to, from: at === 'add' ? { x: V - 60, y: top, w: 46, h: 46 } : { x: 14, y: top - 4, w: 120, h: 36 } };
      if (S.menu.t === 0) { S.menu.x = 0; S.menu.v = 0; }
    }
    const on = !!html;
    menuEl.classList.toggle('on', on);
    menuEl.inert = !on;
    $('#addBtn').setAttribute('aria-expanded', on && menu.at === 'add');
    $('#carChip').setAttribute('aria-expanded', on && menu.at === 'who');
    S.menu.t = on ? 1 : 0;
    if (calm) S.menu.x = S.menu.t;
    if (!on) { const old = menu; setTimeout(() => { if (menu === old && !S.menu.t) { menu = null; menuEl.style.visibility = 'hidden'; } }, 600); }
    stage.wake();
  }

  // ---------- Foto do carro ----------
  let photoKey = '', seq = 0;
  async function setPhoto(p) {
    const key = p.length + p.slice(-40);
    if (key === photoKey) return;
    photoKey = key;
    const n = ++seq, img = new Image();
    try { await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = p; }); } catch { photoKey = ''; return; }
    if (n !== seq) return;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    aspect = c.height / c.width;
    stage.setPhoto(c);
    S.photo.x = 0;
    S.photo.t = st.photo ? 1 : 0;
    if (!stage.ok) { root.style.setProperty('--photo', `url("${p}")`); }
    stage.sweep();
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
   * mexe o que mudou. o: { tab, app, dark, wall, ink, big, photo, lights }
   */
  let started = false;
  function show(o) {
    const prev = st, tabChanged = o.tab !== prev.tab || o.app !== prev.app;
    st = { ...st, ...o };
    if (tabChanged) { open = false; scroller.scrollTop = 0; }
    if (!!st.photo !== !!prev.photo) open = false;
    measure();
    root.classList.toggle('dark', st.dark);
    S.dk.t = st.dark ? 1 : 0;
    S.ink.t = st.ink && !st.dark ? 1 : 0;
    S.photo.t = st.photo && photoKey ? 1 : 0;
    if (st.photo) setPhoto(st.photo);
    stage.setLights(st.photo ? st.lights : null);
    if (!started) { S.dk.x = S.dk.t; S.ink.x = S.ink.t; S.on.x = 0; if (st.dark) lampOn(700); }
    else if (st.dark !== prev.dark) { if (st.dark) lampOn(); else { clearTimeout(lampT); S.on.t = 0; stage.sweep(); } }
    stage.setWall(st.wall, st.app ? bubX(index()) : V / 2, st.app ? T.y + 31 : H, !started);
    S.bub.t = bubX(index());
    if (!started) S.bub.x = S.bub.t;
    if (started && tabChanged && st.photo) { stage.sweep(); S.turn.v += 6; }
    settle(!started || o.app !== prev.app);
    if (!stage.ok) { root.classList.add('nogl'); root.style.setProperty('--wall', `rgb(${st.wall.map((v) => Math.round((st.dark ? v * .3 : v) * 255)).join()})`); stage.onFrameNow(); }
    started = true;
    stage.wake();
  }
  new ResizeObserver(() => {
    if (!started || (W === root.clientWidth && H === root.clientHeight)) return;
    measure();
    S.bub.t = S.bub.x = bubX(index());
    settle(true);
    if (!stage.ok) stage.onFrameNow();
  }).observe(root);

  return { stage, show, setMenu, setOpen, flash: () => stage.flash(), get menuOpen() { return !!S.menu.t; }, get isOpen() { return open; } };
}
