import { load, save, uid, normalize, requestPersist, empty } from './store.js';
import { createSync, authError } from './sync.js';
import { icon } from './icons.js';
import * as U from './utils.js';

// ------------------------------------------------------------------
// Estado
// ------------------------------------------------------------------
let S = load();
const ui = { tab: localStorage.getItem('vitas:tab') || 'fuel', showDone: false };
const $ = (s, r = document) => r.querySelector(s);

const TABS = {
  fuel: { title: 'Consumos', label: 'Consumos', icon: 'fuel' },
  maint: { title: 'Manutenção', label: 'Manutenção', icon: 'wrench' },
  rem: { title: 'Lembretes', label: 'Lembretes', icon: 'bell' },
  garage: { title: 'Garagem', label: 'Garagem', icon: 'car' }
};
if (!TABS[ui.tab]) ui.tab = 'fuel';

const FUEL_TYPES = ['Gasóleo', 'Gasolina 95', 'Gasolina 98', 'GPL'];

const MAINT_CATS = {
  revisao: { label: 'Revisão', icon: 'gear', color: '#007AFF' },
  oleo: { label: 'Óleo e filtros', icon: 'drop', color: '#FF9500' },
  pneus: { label: 'Pneus', icon: 'tire', color: '#5856D6' },
  travoes: { label: 'Travões', icon: 'disc', color: '#FF3B30' },
  bateria: { label: 'Bateria', icon: 'battery', color: '#34C759' },
  reparacao: { label: 'Reparação', icon: 'wrench', color: '#8E8E93' },
  outro: { label: 'Outro', icon: 'dots', color: '#AF52DE' }
};

const REM_TYPES = {
  inspecao: { label: 'Inspeção', icon: 'clipboard', color: '#34C759' },
  iuc: { label: 'IUC', icon: 'doc', color: '#007AFF' },
  seguro: { label: 'Seguro', icon: 'shield', color: '#5856D6' },
  revisao: { label: 'Revisão', icon: 'gear', color: '#FF9500' },
  outro: { label: 'Outro', icon: 'bell', color: '#FF2D55' }
};

const REPEATS = { none: 'Não repete', yearly: 'Todos os anos', biennial: 'De 2 em 2 anos' };

// ------------------------------------------------------------------
// Helpers de dados
// ------------------------------------------------------------------
const car = () => S.cars.find((c) => c.id === S.activeCarId) || S.cars[0] || null;
const carById = (id) => S.cars.find((c) => c.id === id) || null;
const carName = (c) => (c ? c.name || [c.brand, c.model].filter(Boolean).join(' ') || 'Carro' : '');
const remTitle = (r) => r.title || REM_TYPES[r.type]?.label || 'Lembrete';
const fuelOf = (id) => S.fuel.filter((f) => f.carId === id);
const maintOf = (id) => S.maint.filter((m) => m.carId === id);
const activeReminders = () => S.reminders.filter((r) => !r.done && S.cars.some((c) => c.id === r.carId));
const currentKm = (c) =>
  Math.max(+c.initialKm || 0, ...fuelOf(c.id).map((f) => +f.km || 0), ...maintOf(c.id).map((m) => +m.km || 0));
const lastPrice = (id) => {
  const l = fuelOf(id).sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km)[0];
  return l ? l.pricePerL : null;
};
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (+b.km || 0) - (+a.km || 0);

function commit() {
  save(S);
  sync.markDirty();
  render();
}

// Sincronização com a conta (Supabase)
const sync = createSync({
  getData: () => S,
  applyData: (d) => {
    const arr = (x) => (Array.isArray(x) ? x : []);
    S = { ...S, cars: arr(d.cars), fuel: arr(d.fuel), maint: arr(d.maint), reminders: arr(d.reminders) };
    if (!S.cars.some((c) => c.id === S.activeCarId)) S.activeCarId = S.cars[0]?.id || null;
    save(S);
    render();
  },
  onChange: () => render(),
  onRecovery: () => newPasswordSheet()
});
const loggedIn = () => !!sync.state.user;

// ------------------------------------------------------------------
// Componentes
// ------------------------------------------------------------------
const tile = (ic, color) => `<span class="tile" style="--c:${color}">${icon(ic)}</span>`;
const plate = (p) => (p ? `<span class="plate"><b>P</b><span>${U.esc(p)}</span></span>` : '');

function emptyState(ic, title, text, action, btn) {
  return `<div class="card empty">
    <div class="empty-ico">${icon(ic)}</div>
    <h3>${title}</h3><p>${text}</p>
    ${action ? `<button class="btn primary" data-action="${action}">${icon('plus')}${btn}</button>` : ''}
  </div>`;
}

// Gráfico de barras em SVG. data: [{label, parts:[{v,color}]}]
function bars(data, { fmt = (v) => U.num(v, 1), avg = null, showValues = true } = {}) {
  const W = 320, H = 150, padX = 6, bottom = 20, top = 18;
  const n = data.length;
  const totals = data.map((d) => d.parts.reduce((a, p) => a + p.v, 0));
  const max = Math.max(...totals, avg || 0) * 1.12 || 1;
  const bw = (W - padX * 2) / n;
  const h = (v) => (v / max) * (H - bottom - top);
  let out = '';
  data.forEach((d, i) => {
    const w = Math.min(bw * 0.62, 34);
    const x = padX + i * bw + (bw - w) / 2;
    let y = H - bottom;
    d.parts.forEach((p, k) => {
      const ph = h(p.v);
      if (ph <= 0) return;
      y -= ph;
      const last = k === d.parts.length - 1 || d.parts.slice(k + 1).every((q) => q.v <= 0);
      out += `<rect x="${x}" y="${y}" width="${w}" height="${ph}" rx="${last ? Math.min(6, w / 2) : 0}" fill="${p.color}"/>`;
      if (!last) out += `<rect x="${x}" y="${y}" width="${w}" height="${Math.min(ph, 6)}" fill="${p.color}"/>`;
    });
    if (showValues && totals[i] > 0)
      out += `<text x="${x + w / 2}" y="${y - 5}" class="cv">${fmt(totals[i])}</text>`;
    out += `<text x="${x + w / 2}" y="${H - 5}" class="cl">${U.esc(d.label)}</text>`;
  });
  if (avg) {
    const y = H - bottom - h(avg);
    out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" class="avg"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="none">${out}</svg>`;
}

function backupBanner() {
  if (loggedIn()) return '';
  const hasData = S.fuel.length + S.maint.length >= 3;
  const last = S.settings.lastBackup;
  const old = !last || (Date.now() - new Date(last).getTime()) / 86400000 > 30;
  if (!hasData || !old) return '';
  return `<button class="card banner" data-action="goto" data-tab="garage">
    ${tile('share', '#34C759')}
    <span><b>Faz uma cópia de segurança</b><small>${last ? 'A última foi há mais de 30 dias.' : 'Ainda não guardaste os teus dados fora da app.'}</small></span>
    ${icon('chevronRight', 'sm muted')}
  </button>`;
}

function installBanner() {
  if (!U.isIOS() || U.isStandalone()) return '';
  return `<button class="card banner" data-action="install-help">
    ${tile('phone', '#007AFF')}
    <span><b>Instala a Vitas no iPhone</b><small>Adiciona ao ecrã principal para usar como uma app.</small></span>
    ${icon('chevronRight', 'sm muted')}
  </button>`;
}

// ------------------------------------------------------------------
// Vistas
// ------------------------------------------------------------------
function viewNoCar() {
  if (loggedIn() && sync.state.status === 'syncing')
    return `<div class="card empty"><div class="empty-ico">${icon('cloud')}</div><h3>A carregar os teus dados…</h3><p>Só demora um instante.</p></div>`;
  const canLogin = sync.configured() && !loggedIn();
  return `${installBanner()}
  <div class="card empty hero-empty">
    <img src="icons/icon-192.png" alt="" class="empty-img">
    <h3>Bem-vindo à Vitas</h3>
    <p>Regista abastecimentos, manutenções e prazos do teu carro. Os dados ficam no telemóvel e, se criares conta, também na cloud.</p>
    <button class="btn primary" data-action="add-car">${icon('plus')}Adicionar carro</button>
    ${canLogin ? `<button class="btn plain" data-action="login">${icon('user')}Já tenho conta · Entrar</button>` : ''}
    <button class="btn plain" data-action="import">${icon('download')}Restaurar cópia de segurança</button>
  </div>`;
}

function viewFuel(c) {
  const list = fuelOf(c.id);
  if (!list.length)
    return backupBanner() + emptyState('fuel', 'Ainda sem abastecimentos',
      'Toca em + para registar o primeiro. Ativa “Depósito cheio” sempre que atestares: é assim que se calcula o consumo.',
      'add-fuel', 'Registar abastecimento');

  const st = U.fuelStats(list);
  const month = U.todayISO().slice(0, 7);
  const monthSpent = list.filter((f) => f.date.startsWith(month)).reduce((a, f) => a + (+f.total || 0), 0);

  // Gastos dos últimos 6 meses (combustível + manutenção)
  const months = [];
  const d = new Date();
  for (let i = 5; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    months.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`);
  }
  const sumMonth = (arr, key, field) => arr.filter((x) => x.date.startsWith(key)).reduce((a, x) => a + (+x[field] || 0), 0);
  const monthly = months.map((k) => ({
    label: U.monthShort(k),
    parts: [
      { v: sumMonth(list, k, 'total'), color: 'var(--accent)' },
      { v: sumMonth(maintOf(c.id), k, 'cost'), color: 'var(--blue)' }
    ]
  }));

  const series = st.series.slice(-10).map((p) => ({
    label: `${U.fromISO(p.date).getDate()}/${U.fromISO(p.date).getMonth() + 1}`,
    parts: [{ v: p.v, color: 'var(--accent)' }]
  }));

  // Lista agrupada por mês
  const groups = {};
  [...list].sort(byDateDesc).forEach((f) => (groups[f.date.slice(0, 7)] ||= []).push(f));
  const rows = Object.entries(groups).map(([k, items]) => `
    <h4 class="section">${U.monthLabel(k)}<span>${U.eur(items.reduce((a, f) => a + (+f.total || 0), 0))}</span></h4>
    <div class="card list">${items.map((f) => {
      const seg = st.seg.get(f.id);
      return `<button class="item" data-action="edit-fuel" data-id="${f.id}">
        ${tile('fuel', '#FF9500')}
        <span class="item-main">
          <b>${U.esc(f.station || 'Abastecimento')}</b>
          <small>${U.dateShort(f.date)} · ${U.km(f.km)}${f.full ? '' : ' · parcial'}</small>
          <small>${U.num(f.liters, 2)} L × ${U.num(f.pricePerL, 3)} €/L</small>
        </span>
        <span class="item-side">
          <b>${U.eur(f.total)}</b>
          ${seg ? `<em class="pill">${U.num(seg.l100, 1)} L/100</em>` : ''}
        </span>
      </button>`;
    }).join('')}</div>`).join('');

  return `${backupBanner()}
  <div class="card hero">
    <div class="hero-main">
      <small>Consumo médio</small>
      <div class="big">${U.num(st.avg, 1)}<span>L/100 km</span></div>
      ${st.avg == null ? '<p class="hint">Precisas de pelo menos dois atestos (depósito cheio) para calcular.</p>' : ''}
    </div>
    <div class="hero-side">
      <div><small>Último</small><b>${U.num(st.last, 1)}</b></div>
      <div><small>€/100 km</small><b>${U.num(st.avgCost, 2)}</b></div>
    </div>
  </div>
  <div class="grid">
    <div class="card stat"><small>Este mês</small><b>${U.eur(monthSpent)}</b></div>
    <div class="card stat"><small>Total gasto</small><b>${U.eur(st.totalSpent)}</b></div>
    <div class="card stat"><small>Preço médio</small><b>${U.num(st.avgPrice, 3)} €/L</b></div>
    <div class="card stat"><small>Km registados</small><b>${U.km(st.distance)}</b></div>
  </div>
  ${series.length >= 2 ? `<div class="card chart-card"><h4>Consumo por atesto <span>L/100 km</span></h4>${bars(series, { avg: st.avg })}</div>` : ''}
  <div class="card chart-card"><h4>Gastos mensais
    <span class="legend"><i style="background:var(--accent)"></i>Combustível <i style="background:var(--blue)"></i>Manutenção</span></h4>
    ${bars(monthly, { fmt: (v) => U.num(v, 0) })}
  </div>
  ${rows}`;
}

function viewMaint(c) {
  const list = maintOf(c.id);
  if (!list.length)
    return emptyState('wrench', 'Sem manutenções registadas',
      'Regista revisões, pneus, reparações e outros custos para saberes quanto o carro te custa.',
      'add-maint', 'Registar manutenção');

  const year = String(new Date().getFullYear());
  const total = list.reduce((a, m) => a + (+m.cost || 0), 0);
  const thisYear = list.filter((m) => m.date.startsWith(year)).reduce((a, m) => a + (+m.cost || 0), 0);
  const fuelTotal = fuelOf(c.id).reduce((a, f) => a + (+f.total || 0), 0);
  const byCat = Object.entries(MAINT_CATS)
    .map(([k, v]) => ({ k, ...v, sum: list.filter((m) => m.category === k).reduce((a, m) => a + (+m.cost || 0), 0) }))
    .filter((x) => x.sum > 0)
    .sort((a, b) => b.sum - a.sum);
  const maxCat = Math.max(...byCat.map((x) => x.sum), 1);

  const groups = {};
  [...list].sort(byDateDesc).forEach((m) => (groups[m.date.slice(0, 4)] ||= []).push(m));
  const rows = Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0])).map(([y, items]) => `
    <h4 class="section">${y}<span>${U.eur(items.reduce((a, m) => a + (+m.cost || 0), 0))}</span></h4>
    <div class="card list">${items.map((m) => {
      const cat = MAINT_CATS[m.category] || MAINT_CATS.outro;
      return `<button class="item" data-action="edit-maint" data-id="${m.id}">
        ${tile(cat.icon, cat.color)}
        <span class="item-main">
          <b>${U.esc(m.desc || cat.label)}</b>
          <small>${U.dateShort(m.date)}${m.km ? ' · ' + U.km(m.km) : ''}${m.shop ? ' · ' + U.esc(m.shop) : ''}</small>
        </span>
        <span class="item-side"><b>${U.eur(m.cost)}</b></span>
      </button>`;
    }).join('')}</div>`).join('');

  return `<div class="grid">
    <div class="card stat"><small>Total em manutenção</small><b>${U.eur(total)}</b></div>
    <div class="card stat"><small>Em ${year}</small><b>${U.eur(thisYear)}</b></div>
    <div class="card stat wide"><small>Custo total do carro (combustível + manutenção)</small><b>${U.eur(total + fuelTotal)}</b></div>
  </div>
  <div class="card cats">
    <h4>Por categoria</h4>
    ${byCat.map((x) => `<div class="cat-row">
      ${tile(x.icon, x.color)}
      <span class="cat-main"><span><b>${x.label}</b><em>${U.eur(x.sum)}</em></span>
        <i class="meter"><i style="width:${(x.sum / maxCat) * 100}%;background:${x.color}"></i></i></span>
    </div>`).join('')}
  </div>
  ${rows}`;
}

function remCard(r) {
  const t = REM_TYPES[r.type] || REM_TYPES.outro;
  const n = U.daysUntil(r.dueDate);
  const cls = n < 0 ? 'red' : n <= 30 ? 'orange' : 'gray';
  const c = carById(r.carId);
  return `<div class="card rem ${r.done ? 'done' : ''}">
    <button class="item" data-action="edit-rem" data-id="${r.id}">
      ${tile(t.icon, t.color)}
      <span class="item-main">
        <b>${U.esc(remTitle(r))}</b>
        <small>${U.dateLong(r.dueDate)}${S.cars.length > 1 && c ? ' · ' + U.esc(carName(c)) : ''}</small>
        ${r.repeat && r.repeat !== 'none' ? `<small>${REPEATS[r.repeat]}</small>` : ''}
      </span>
      ${r.done ? `<em class="pill gray">Feito</em>` : `<em class="pill ${cls}">${U.relDays(n)}</em>`}
    </button>
    ${r.done ? '' : `<div class="rem-actions">
      <button class="btn small" data-action="done-rem" data-id="${r.id}">${icon('check')}Feito</button>
      <button class="btn small" data-action="cal-rem" data-id="${r.id}">${icon('calendar')}Calendário</button>
    </div>`}
  </div>`;
}

function viewRem() {
  const active = activeReminders().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = S.reminders.filter((r) => r.done).sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  let notif = '';
  if (!('Notification' in window)) {
    notif = U.isIOS() && !U.isStandalone()
      ? `<div class="card note">${icon('info', 'muted')}<p>Para receber notificações, instala primeiro a Vitas no ecrã principal. Entretanto, usa o botão <b>Calendário</b>: o iPhone avisa-te 7 dias antes e na véspera.</p></div>`
      : '';
  } else if (Notification.permission === 'default') {
    notif = `<button class="card banner" data-action="notif">${tile('bell', '#FF3B30')}
      <span><b>Ativar notificações</b><small>Avisos quando abrires a app e um prazo estiver perto.</small></span>${icon('chevronRight', 'sm muted')}</button>`;
  }

  if (!active.length && !done.length)
    return notif + emptyState('bell', 'Sem lembretes',
      'Cria lembretes para a inspeção, o IUC, o seguro ou a próxima revisão.', 'add-rem', 'Criar lembrete');

  return `${notif}
  ${active.length ? `<div class="stack">${active.map(remCard).join('')}</div>
    <button class="btn plain wide" data-action="cal-all">${icon('calendar')}Adicionar todos ao Calendário</button>`
    : `<div class="card note">${icon('check', 'green')}<p>Nada pendente. Está tudo em dia!</p></div>`}
  ${done.length ? `<button class="section toggle" data-action="toggle-done">Concluídos (${done.length}) ${icon(ui.showDone ? 'chevronDown' : 'chevronRight', 'sm')}</button>
    ${ui.showDone ? `<div class="stack">${done.map(remCard).join('')}</div>` : ''}` : ''}`;
}

function viewGarage() {
  const last = S.settings.lastBackup;
  const cars = S.cars.map((c) => {
    const spent = fuelOf(c.id).reduce((a, f) => a + (+f.total || 0), 0) + maintOf(c.id).reduce((a, m) => a + (+m.cost || 0), 0);
    const active = c.id === car()?.id;
    return `<div class="card car-card ${active ? 'active' : ''}">
      <button class="car-main" data-action="select-car" data-id="${c.id}">
        <img src="icons/icon-192.png" alt="" class="car-img">
        <span class="item-main">
          <b>${U.esc(carName(c))}</b>
          <small>${U.esc([c.brand, c.model, c.year].filter(Boolean).join(' · ') || '—')}</small>
          ${plate(c.plate)}
        </span>
        ${active ? `<span class="check">${icon('check')}</span>` : ''}
      </button>
      <div class="car-stats">
        <div><small>Quilómetros</small><b>${currentKm(c) ? U.km(currentKm(c)) : '—'}</b></div>
        <div><small>Combustível</small><b>${U.esc(c.fuel || '—')}</b></div>
        <div><small>Gasto total</small><b>${U.eur(spent)}</b></div>
      </div>
      <button class="btn small ghost" data-action="edit-car" data-id="${c.id}">Editar</button>
    </div>`;
  }).join('');

  return `${installBanner()}
  ${accountSection()}
  <h4 class="section">Os teus carros</h4>
  <div class="stack">${cars}</div>
  <button class="btn plain wide" data-action="add-car">${icon('plus')}Adicionar carro</button>

  <h4 class="section">Cópia de segurança</h4>
  <div class="card list">
    <div class="item static">${tile('info', '#8E8E93')}
      <span class="item-main"><small class="wrap">${loggedIn()
        ? 'Os teus dados já estão guardados na tua conta. Também podes exportar um ficheiro para o iCloud Drive ou Ficheiros.'
        : 'Sem conta, os dados ficam só neste telemóvel e perdem-se se apagares a app. Exporta uma cópia para o iCloud Drive ou Ficheiros, ou cria uma conta.'}</small>
      <small><b>Última cópia:</b> ${last ? U.dateLong(U.toISO(new Date(last))) : 'nunca'}</small></span>
    </div>
    <button class="item" data-action="export">${tile('share', '#34C759')}<span class="item-main"><b>Exportar cópia</b></span>${icon('chevronRight', 'sm muted')}</button>
    <button class="item" data-action="import">${tile('download', '#007AFF')}<span class="item-main"><b>Restaurar cópia</b></span>${icon('chevronRight', 'sm muted')}</button>
  </div>

  <h4 class="section">Mais</h4>
  <div class="card list">
    <button class="item" data-action="install-help">${tile('phone', '#5856D6')}<span class="item-main"><b>Como instalar no iPhone</b></span>${icon('chevronRight', 'sm muted')}</button>
    <button class="item" data-action="wipe">${tile('trash', '#FF3B30')}<span class="item-main"><b class="red">Apagar todos os dados</b></span></button>
  </div>
  <p class="foot">Vitas 1.0 · feito em Portugal</p>`;
}

function syncLabel() {
  const st = sync.state;
  if (st.status === 'syncing') return 'A sincronizar…';
  if (st.status === 'error') return `Não sincronizado: ${U.esc(st.error)}`;
  if (!st.lastSyncedAt) return 'Ainda não sincronizado';
  const d = new Date(st.lastSyncedAt);
  const hm = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  return U.toISO(d) === U.todayISO() ? `Sincronizado hoje às ${hm}` : `Sincronizado a ${U.dateShort(U.toISO(d))}, ${hm}`;
}

function accountSection() {
  if (!sync.configured()) return '';
  if (!loggedIn())
    return `<h4 class="section">Conta</h4>
    <div class="card list"><button class="item" data-action="login">${tile('cloud', '#007AFF')}
      <span class="item-main"><b>Entrar ou criar conta</b><small class="wrap">Guarda os dados na cloud e recupera-os noutro telemóvel ou depois de reinstalar a app.</small></span>
      ${icon('chevronRight', 'sm muted')}</button></div>`;
  const st = sync.state;
  return `<h4 class="section">Conta</h4>
  <div class="card list">
    <div class="item static">${tile('user', '#007AFF')}
      <span class="item-main"><b>${U.esc(st.user.email)}</b><small class="${st.status === 'error' ? 'red' : ''}">${syncLabel()}</small></span></div>
    <button class="item" data-action="sync-now">${tile('cloud', '#34C759')}<span class="item-main"><b>Sincronizar agora</b></span></button>
    <button class="item" data-action="change-pass">${tile('key', '#FF9500')}<span class="item-main"><b>Mudar password</b></span>${icon('chevronRight', 'sm muted')}</button>
    <button class="item" data-action="logout">${tile('logout', '#8E8E93')}<span class="item-main"><b>Terminar sessão</b></span></button>
  </div>`;
}

// ------------------------------------------------------------------
// Render
// ------------------------------------------------------------------
function renderTabbar() {
  const due = activeReminders().filter((r) => U.daysUntil(r.dueDate) <= 30).length;
  $('#tabbar').innerHTML = Object.entries(TABS).map(([k, t]) => `
    <button class="tab ${ui.tab === k ? 'on' : ''}" data-action="goto" data-tab="${k}">
      ${icon(t.icon)}<span>${t.label}</span>
      ${k === 'rem' && due ? `<i class="badge">${due}</i>` : ''}
    </button>`).join('');
}

function render() {
  const c = car();
  if (c && S.activeCarId !== c.id) S.activeCarId = c.id;
  $('#title').textContent = TABS[ui.tab].title;

  const chip = $('#carChip');
  chip.hidden = !c || ui.tab === 'garage' || ui.tab === 'rem';
  if (c) chip.innerHTML = `${icon('car')}<span>${U.esc(carName(c))}</span>${S.cars.length > 1 ? icon('chevronDown', 'sm') : ''}`;
  $('#addBtn').innerHTML = icon('plus');
  $('#addBtn').hidden = !c && ui.tab !== 'garage';

  let html;
  if (!c && ui.tab !== 'garage') html = viewNoCar();
  else if (ui.tab === 'fuel') html = viewFuel(c);
  else if (ui.tab === 'maint') html = viewMaint(c);
  else if (ui.tab === 'rem') html = viewRem();
  else html = viewGarage();

  const main = $('#main');
  main.innerHTML = html;
  renderTabbar();
}

// ------------------------------------------------------------------
// Folha (bottom sheet) genérica
// ------------------------------------------------------------------
let sheetSubmit = null;
let sheetDelete = null;

function openSheet({ title, body, submit = 'Guardar', onSubmit = null, onDelete = null, onMount = null }) {
  const sheet = $('#sheet');
  sheetSubmit = onSubmit;
  sheetDelete = onDelete;
  sheet.innerHTML = `<div class="grabber"></div>
    <form class="sheet-form" novalidate>
      <div class="sheet-head">
        <button type="button" class="link" data-close>${onSubmit ? 'Cancelar' : 'Fechar'}</button>
        <h2>${title}</h2>
        ${onSubmit ? `<button type="submit" class="link strong">${submit}</button>` : '<span></span>'}
      </div>
      <div class="sheet-body">${body}
        ${onDelete ? `<button type="button" class="btn danger wide" data-delete>${icon('trash')}Apagar</button>` : ''}
      </div>
    </form>`;
  document.body.classList.add('sheet-open');
  $('#backdrop').classList.add('open');
  requestAnimationFrame(() => sheet.classList.add('open'));
  const form = $('form', sheet);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!sheetSubmit) return;
    const data = Object.fromEntries(new FormData(form));
    if (sheetSubmit(data, form) !== false) closeSheet();
  });
  if (onMount) onMount(form);
}

function closeSheet() {
  $('#sheet').classList.remove('open');
  $('#backdrop').classList.remove('open');
  document.body.classList.remove('sheet-open');
  sheetSubmit = sheetDelete = null;
}

// Campos de formulário (estilo lista agrupada do iOS)
const row = (label, control) => `<label class="row"><span>${label}</span>${control}</label>`;
const text = (name, v = '', ph = '', extra = '') =>
  `<input type="text" name="${name}" value="${U.esc(v ?? '')}" placeholder="${U.esc(ph)}" ${extra}>`;
const dec = (name, v = '', ph = '0', extra = '') =>
  `<input type="text" inputmode="decimal" name="${name}" value="${v == null || v === '' ? '' : String(v).replace('.', ',')}" placeholder="${ph}" ${extra}>`;
const intIn = (name, v = '', ph = '0') =>
  `<input type="text" inputmode="numeric" name="${name}" value="${v ?? ''}" placeholder="${ph}">`;
const date = (name, v = '') => `<input type="date" name="${name}" value="${v || ''}">`;
const select = (name, opts, v) =>
  `<select name="${name}">${Object.entries(opts).map(([k, l]) => `<option value="${U.esc(k)}" ${k === v ? 'selected' : ''}>${U.esc(l)}</option>`).join('')}</select>`;
const toggle = (name, on) => `<input type="checkbox" class="switch" name="${name}" ${on ? 'checked' : ''}>`;
const area = (name, v = '', ph = 'Notas') => `<textarea name="${name}" rows="2" placeholder="${ph}">${U.esc(v || '')}</textarea>`;
const group = (inner, foot = '') => `<div class="group">${inner}</div>${foot ? `<p class="group-foot">${foot}</p>` : ''}`;
const objFrom = (arr) => Object.fromEntries(arr.map((x) => [x, x]));
const invalid = (form, name, msg) => {
  const el = form.elements[name];
  if (el) { el.closest('.row')?.classList.add('err'); el.focus(); }
  toast(msg);
  return false;
};

// ------------------------------------------------------------------
// Formulários
// ------------------------------------------------------------------
function carForm(existing) {
  const c = existing || {};
  const isNew = !existing;
  openSheet({
    title: isNew ? 'Novo carro' : 'Editar carro',
    body:
      group(
        row('Nome', text('name', c.name, 'Ex.: O Vitara')) +
        row('Marca', text('brand', c.brand, 'Suzuki')) +
        row('Modelo', text('model', c.model, 'Vitara')) +
        row('Matrícula', text('plate', c.plate, 'AA-00-AA', 'autocapitalize="characters"')) +
        row('Ano', intIn('year', c.year, '1995'))
      ) +
      group(
        row('Combustível', select('fuel', objFrom(FUEL_TYPES), c.fuel || 'Gasóleo')) +
        row('Depósito (L)', dec('tank', c.tank, '60')) +
        row('Km atuais', intIn('initialKm', c.initialKm, '150000')) +
        row('1.ª matrícula', date('firstReg', c.firstReg)),
        'A data da 1.ª matrícula serve para calcular a inspeção e o mês do IUC.'
      ) +
      (isNew ? group(row('Criar lembretes de inspeção e IUC', toggle('autoRem', true))) : ''),
    onSubmit: (d, form) => {
      if (!d.name && !d.brand && !d.model) return invalid(form, 'name', 'Dá um nome ou modelo ao carro');
      const data = {
        name: d.name.trim(), brand: d.brand.trim(), model: d.model.trim(),
        plate: U.fmtPlate(d.plate), year: d.year ? parseInt(d.year, 10) : null,
        fuel: d.fuel, tank: U.parseNum(d.tank), initialKm: U.parseNum(d.initialKm), firstReg: d.firstReg || null
      };
      if (isNew) {
        const nc = { id: uid(), createdAt: new Date().toISOString(), ...data };
        S.cars.push(nc);
        S.activeCarId = nc.id;
        if (form.elements.autoRem?.checked && nc.firstReg) {
          const insp = U.nextInspection(nc.firstReg);
          const age = (U.fromISO(insp) - U.fromISO(nc.firstReg)) / (365.25 * 86400000);
          if (insp) S.reminders.push({ id: uid(), carId: nc.id, type: 'inspecao', title: '', dueDate: insp, repeat: age >= 8 ? 'yearly' : 'biennial', notes: 'Data estimada pela regra dos ligeiros de passageiros. Confirma no último certificado de inspeção.', done: false });
          const iuc = U.nextIUC(nc.firstReg);
          if (iuc) S.reminders.push({ id: uid(), carId: nc.id, type: 'iuc', title: '', dueDate: iuc, repeat: 'yearly', notes: 'O IUC paga-se durante o mês de aniversário da matrícula (Portal das Finanças).', done: false });
        }
        toast('Carro adicionado');
      } else {
        Object.assign(existing, data);
        toast('Guardado');
      }
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm(`Apagar “${carName(existing)}” e todos os registos dele?`)) return;
      S.cars = S.cars.filter((x) => x.id !== existing.id);
      S.fuel = S.fuel.filter((x) => x.carId !== existing.id);
      S.maint = S.maint.filter((x) => x.carId !== existing.id);
      S.reminders = S.reminders.filter((x) => x.carId !== existing.id);
      if (S.activeCarId === existing.id) S.activeCarId = S.cars[0]?.id || null;
      closeSheet();
      commit();
    }
  });
}

function fuelForm(existing) {
  const c = car();
  const f = existing || {};
  const isNew = !existing;
  const prevKm = Math.max(0, ...fuelOf(c.id).filter((x) => x.id !== f.id).map((x) => +x.km || 0));
  const stations = [...new Set(S.fuel.map((x) => x.station).filter(Boolean))];
  const price = isNew ? lastPrice(c.id) : f.pricePerL;
  openSheet({
    title: isNew ? 'Abastecimento' : 'Editar abastecimento',
    body:
      group(
        row('Data', date('date', f.date || U.todayISO())) +
        row('Quilómetros', intIn('km', f.km, prevKm ? String(prevKm) : '0')) +
        row('Posto', text('station', f.station, 'Ex.: Galp Gaia', 'list="stations"')) +
        `<datalist id="stations">${stations.map((s) => `<option value="${U.esc(s)}">`).join('')}</datalist>`,
        prevKm ? `Último registo: ${U.km(prevKm)}` : ''
      ) +
      group(
        row('Litros', dec('liters', f.liters, '0,00')) +
        row('Preço/litro (€)', dec('pricePerL', price, '0,000')) +
        row('Total (€)', dec('total', f.total, '0,00')),
        'Preenche dois valores e o terceiro é calculado sozinho.'
      ) +
      group(
        row('Depósito cheio', toggle('full', isNew ? true : f.full)) +
        row('Combustível', select('fuelType', objFrom(FUEL_TYPES), f.fuelType || c.fuel || 'Gasóleo')),
        'Para o consumo ser exato, ativa “Depósito cheio” só quando atestares.'
      ) +
      group(`<div class="row block">${area('notes', f.notes)}</div>`),
    onMount: (form) => {
      // Cálculo automático entre litros, preço e total
      const F = ['liters', 'pricePerL', 'total'];
      let order = price != null && isNew ? ['pricePerL'] : existing ? ['liters', 'pricePerL'] : [];
      const get = (n) => U.parseNum(form.elements[n].value);
      const set = (n, v, d) => { form.elements[n].value = v == null || !isFinite(v) ? '' : v.toFixed(d).replace('.', ','); };
      F.forEach((n) => form.elements[n].addEventListener('input', () => {
        order = [n, ...order.filter((x) => x !== n)].slice(0, 2);
        if (order.length < 2) return;
        const target = F.find((x) => !order.includes(x));
        const l = get('liters'), p = get('pricePerL'), t = get('total');
        if (target === 'total' && l != null && p != null) set('total', l * p, 2);
        if (target === 'liters' && t != null && p) set('liters', t / p, 2);
        if (target === 'pricePerL' && t != null && l) set('pricePerL', t / l, 3);
      }));
    },
    onSubmit: (d, form) => {
      const kmv = U.parseNum(d.km), l = U.parseNum(d.liters), p = U.parseNum(d.pricePerL);
      let t = U.parseNum(d.total);
      if (!d.date) return invalid(form, 'date', 'Indica a data');
      if (kmv == null) return invalid(form, 'km', 'Indica os quilómetros do conta-quilómetros');
      if (!l || l <= 0) return invalid(form, 'liters', 'Indica os litros');
      if (t == null && p != null) t = +(l * p).toFixed(2);
      if (t == null) return invalid(form, 'total', 'Indica o total pago');
      const data = {
        date: d.date, km: kmv, liters: l, pricePerL: p ?? +(t / l).toFixed(3), total: t,
        station: d.station.trim(), full: form.elements.full.checked, fuelType: d.fuelType, notes: d.notes.trim()
      };
      if (isNew) S.fuel.push({ id: uid(), carId: c.id, ...data });
      else Object.assign(existing, data);
      toast(isNew ? 'Abastecimento registado' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar este abastecimento?')) return;
      S.fuel = S.fuel.filter((x) => x.id !== existing.id);
      closeSheet();
      commit();
    }
  });
}

function maintForm(existing) {
  const c = car();
  const m = existing || {};
  const isNew = !existing;
  const cats = Object.fromEntries(Object.entries(MAINT_CATS).map(([k, v]) => [k, v.label]));
  openSheet({
    title: isNew ? 'Manutenção' : 'Editar manutenção',
    body:
      group(
        row('Categoria', select('category', cats, m.category || 'revisao')) +
        row('Descrição', text('desc', m.desc, 'Ex.: Revisão dos 150 mil')) +
        row('Custo (€)', dec('cost', m.cost, '0,00'))
      ) +
      group(
        row('Data', date('date', m.date || U.todayISO())) +
        row('Quilómetros', intIn('km', m.km, String(currentKm(c) || 0))) +
        row('Oficina', text('shop', m.shop, 'Opcional'))
      ) +
      group(`<div class="row block">${area('notes', m.notes, 'Peças trocadas, garantia, etc.')}</div>`),
    onSubmit: (d, form) => {
      const cost = U.parseNum(d.cost);
      if (cost == null) return invalid(form, 'cost', 'Indica o custo (pode ser 0)');
      if (!d.date) return invalid(form, 'date', 'Indica a data');
      const data = { category: d.category, desc: d.desc.trim(), cost, date: d.date, km: U.parseNum(d.km), shop: d.shop.trim(), notes: d.notes.trim() };
      if (isNew) S.maint.push({ id: uid(), carId: c.id, ...data });
      else Object.assign(existing, data);
      toast(isNew ? 'Manutenção registada' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar esta manutenção?')) return;
      S.maint = S.maint.filter((x) => x.id !== existing.id);
      closeSheet();
      commit();
    }
  });
}

function suggestDue(type, carId) {
  const c = carById(carId);
  if (!c?.firstReg) return '';
  if (type === 'inspecao') return U.nextInspection(c.firstReg) || '';
  if (type === 'iuc') return U.nextIUC(c.firstReg) || '';
  return '';
}

function remForm(existing) {
  const r = existing || {};
  const isNew = !existing;
  const types = Object.fromEntries(Object.entries(REM_TYPES).map(([k, v]) => [k, v.label]));
  const cars = Object.fromEntries(S.cars.map((c) => [c.id, carName(c)]));
  const carId = r.carId || car()?.id;
  openSheet({
    title: isNew ? 'Novo lembrete' : 'Editar lembrete',
    body:
      group(
        row('Tipo', select('type', types, r.type || 'inspecao')) +
        row('Título', text('title', r.title, 'Opcional')) +
        (S.cars.length > 1 ? row('Carro', select('carId', cars, carId)) : `<input type="hidden" name="carId" value="${carId}">`)
      ) +
      group(
        row('Data limite', date('dueDate', r.dueDate || (isNew ? suggestDue('inspecao', carId) : ''))) +
        row('Repetir', select('repeat', REPEATS, r.repeat || 'yearly')),
        'Para inspeção e IUC, a data é sugerida a partir da 1.ª matrícula do carro.'
      ) +
      group(`<div class="row block">${area('notes', r.notes)}</div>`),
    onMount: (form) => {
      const upd = () => {
        const s = suggestDue(form.elements.type.value, form.elements.carId.value);
        if (s && isNew) form.elements.dueDate.value = s;
      };
      form.elements.type.addEventListener('change', upd);
      form.elements.carId.addEventListener?.('change', upd);
    },
    onSubmit: (d, form) => {
      if (!d.dueDate) return invalid(form, 'dueDate', 'Indica a data limite');
      const data = { type: d.type, title: d.title.trim(), carId: d.carId, dueDate: d.dueDate, repeat: d.repeat, notes: d.notes.trim() };
      if (isNew) S.reminders.push({ id: uid(), done: false, ...data });
      else Object.assign(existing, data, { done: false });
      toast(isNew ? 'Lembrete criado' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar este lembrete?')) return;
      S.reminders = S.reminders.filter((x) => x.id !== existing.id);
      closeSheet();
      commit();
    }
  });
}

function markDone(r) {
  const c = carById(r.carId);
  let next = null;
  if (r.type === 'inspecao' && c?.firstReg) next = U.nextInspection(c.firstReg, U.toISO(new Date(U.fromISO(r.dueDate).getTime() + 86400000)));
  else if (r.repeat === 'yearly') next = U.addYears(r.dueDate, 1);
  else if (r.repeat === 'biennial') next = U.addYears(r.dueDate, 2);

  if (next && r.repeat !== 'none') {
    S.reminders.push({ ...r, id: uid(), done: true, doneAt: U.todayISO() });
    r.dueDate = next;
    toast(`Feito! Próximo: ${U.dateShort(next)}`);
  } else {
    r.done = true;
    r.doneAt = U.todayISO();
    toast('Marcado como feito');
  }
  commit();
}

function carPicker() {
  openSheet({
    title: 'Escolher carro',
    body: `<div class="group">${S.cars.map((c) => `
      <button type="button" class="row pick" data-pick="${c.id}">
        <span><b>${U.esc(carName(c))}</b> ${plate(c.plate)}</span>
        ${c.id === car()?.id ? icon('check', 'accent') : ''}
      </button>`).join('')}</div>
      <button type="button" class="btn plain wide" data-goto-garage>${icon('car')}Gerir carros</button>`,
    onMount: (form) => {
      form.addEventListener('click', (e) => {
        const p = e.target.closest('[data-pick]');
        if (p) { S.activeCarId = p.dataset.pick; closeSheet(); commit(); }
        if (e.target.closest('[data-goto-garage]')) { closeSheet(); goto('garage'); }
      });
    }
  });
}

const setBusy = (form, on) => {
  const b = form.querySelector('[type="submit"]');
  if (!b) return;
  if (on) { b.dataset.label = b.textContent; b.textContent = 'Aguarda…'; b.disabled = true; }
  else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
};
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function authSheet(mode = 'login') {
  const login = mode === 'login';
  openSheet({
    title: login ? 'Entrar' : 'Criar conta',
    submit: login ? 'Entrar' : 'Criar',
    body: `<div class="seg">
        <button type="button" data-mode="login" class="${login ? 'on' : ''}">Entrar</button>
        <button type="button" data-mode="signup" class="${login ? '' : 'on'}">Criar conta</button>
      </div>` +
      group(
        row('Email', `<input type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="nome@email.com">`) +
        row('Password', `<input type="password" name="password" autocomplete="${login ? 'current-password' : 'new-password'}" placeholder="${login ? 'A tua password' : 'Mínimo 6 caracteres'}">`),
        login
          ? 'Os dados deste telemóvel juntam-se aos da tua conta.'
          : 'Os dados ficam no telemóvel e também na tua conta. Se apagares a app, basta entrares para os recuperar.'
      ) +
      (login ? `<button type="button" class="btn plain wide" data-forgot>Esqueci-me da password</button>` : ''),
    onMount: (form) => {
      form.addEventListener('click', async (e) => {
        const m = e.target.closest('[data-mode]');
        if (m && m.dataset.mode !== mode) authSheet(m.dataset.mode);
        if (e.target.closest('[data-forgot]')) {
          const email = form.elements.email.value.trim();
          if (!validEmail(email)) return invalid(form, 'email', 'Escreve primeiro o teu email');
          try { await sync.resetPassword(email); toast('Enviámos um email para recuperares a password'); }
          catch (err) { toast(authError(err)); }
        }
      });
    },
    onSubmit: (d, form) => {
      const email = d.email.trim();
      if (!validEmail(email)) return invalid(form, 'email', 'Email inválido');
      if ((d.password || '').length < 6) return invalid(form, 'password', 'A password precisa de pelo menos 6 caracteres');
      setBusy(form, true);
      (async () => {
        try {
          if (login) {
            await sync.signIn(email, d.password);
            closeSheet();
            toast('Sessão iniciada');
          } else {
            const active = await sync.signUp(email, d.password);
            closeSheet();
            if (active) toast('Conta criada');
            else openSheet({
              title: 'Confirma o email',
              body: `<div class="card empty"><div class="empty-ico">${icon('cloud')}</div>
                <h3>Quase pronto!</h3>
                <p>Enviámos um link para <b>${U.esc(email)}</b>. Abre-o para ativar a conta e depois volta aqui e entra.</p></div>`
            });
          }
        } catch (err) {
          toast(authError(err));
          setBusy(form, false);
        }
      })();
      return false;
    }
  });
}

function newPasswordSheet() {
  openSheet({
    title: 'Nova password',
    body: group(row('Nova password', `<input type="password" name="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres">`)),
    onSubmit: (d, form) => {
      if ((d.password || '').length < 6) return invalid(form, 'password', 'A password precisa de pelo menos 6 caracteres');
      setBusy(form, true);
      sync.updatePassword(d.password)
        .then(() => { closeSheet(); toast('Password alterada'); })
        .catch((err) => { toast(authError(err)); setBusy(form, false); });
      return false;
    }
  });
}

async function logout() {
  if (!confirm('Terminar sessão? Os dados ficam guardados na tua conta e saem deste telemóvel.')) return;
  try {
    await sync.signOut();
  } catch (err) {
    toast(authError(err));
    return;
  }
  S = { ...empty(), settings: S.settings };
  save(S);
  render();
  toast('Sessão terminada');
}

function installHelp() {
  openSheet({
    title: 'Instalar no iPhone',
    body: `<ol class="steps">
      <li><b>Abre o link no Safari</b><small>Tem de ser o Safari (no iOS recente também funciona no Chrome).</small></li>
      <li><b>Toca em Partilhar</b> ${icon('share', 'inline accent')}<small>O botão com a seta para cima, na barra do browser.</small></li>
      <li><b>“Adicionar ao ecrã principal”</b><small>Desliza a lista para baixo se não aparecer logo.</small></li>
      <li><b>Abre a Vitas pelo ícone</b><small>Fica em ecrã inteiro, funciona offline e pode enviar notificações.</small></li>
    </ol>`
  });
}

// ------------------------------------------------------------------
// Calendário, notificações e cópias de segurança
// ------------------------------------------------------------------
function remEvent(r) {
  const c = carById(r.carId);
  return {
    id: r.id,
    date: r.dueDate,
    title: `${remTitle(r)} · ${carName(c)}${c?.plate ? ` (${c.plate})` : ''}`,
    description: r.notes || 'Lembrete criado na app Vitas.',
    rrule: r.repeat === 'yearly' ? 'FREQ=YEARLY' : r.repeat === 'biennial' ? 'FREQ=YEARLY;INTERVAL=2' : null
  };
}

function openICS(events, filename) {
  const blob = new Blob([U.buildICS(events)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  if (U.isIOS()) {
    // No iPhone, abrir o .ics mostra logo o ecrã "Adicionar ao Calendário".
    window.location.href = url;
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function enableNotifs() {
  if (!('Notification' in window)) {
    toast('Instala a app no ecrã principal para ativar notificações');
    return;
  }
  const p = await Notification.requestPermission();
  if (p === 'granted') {
    toast('Notificações ativadas');
    S.settings.lastNotify = null;
    save(S);
    checkNotify();
  } else toast('Notificações não autorizadas');
  render();
}

// Sem servidor não há push "a frio": avisamos quando a app é aberta
// (uma vez por dia) sobre prazos nos próximos 7 dias.
async function checkNotify() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const today = U.todayISO();
  if (S.settings.lastNotify === today) return;
  const due = activeReminders().filter((r) => U.daysUntil(r.dueDate) <= 7);
  if (!due.length) return;
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.ready.catch(() => null) : null;
  for (const r of due) {
    const body = `${carName(carById(r.carId))} · ${U.relDays(U.daysUntil(r.dueDate))}`;
    try {
      if (reg) await reg.showNotification(remTitle(r), { body, icon: 'icons/icon-192.png', tag: r.id });
      else new Notification(remTitle(r), { body });
    } catch { /* ignorar */ }
  }
  S.settings.lastNotify = today;
  save(S);
}

async function exportBackup() {
  const data = JSON.stringify({ app: 'vitas', exportedAt: new Date().toISOString(), ...S }, null, 2);
  const name = `vitas-backup-${U.todayISO()}.json`;
  const file = new File([data], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Cópia de segurança Vitas' });
    } else {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    S.settings.lastBackup = new Date().toISOString();
    commit();
    toast('Cópia criada');
  } catch (e) {
    if (e.name !== 'AbortError') toast('Não foi possível exportar');
  }
}

$('#importInput').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = normalize(JSON.parse(await f.text()));
    if (!confirm(`Restaurar cópia com ${d.cars.length} carro(s)? Os dados atuais serão substituídos.`)) return;
    delete d.app;
    delete d.exportedAt;
    S = d;
    commit();
    toast('Dados restaurados');
  } catch {
    toast('Ficheiro inválido');
  } finally {
    e.target.value = '';
  }
});

// ------------------------------------------------------------------
// Navegação e eventos
// ------------------------------------------------------------------
function goto(tab) {
  if (!TABS[tab]) return;
  ui.tab = tab;
  localStorage.setItem('vitas:tab', tab);
  render();
  window.scrollTo({ top: 0 });
  const main = $('#main');
  main.classList.remove('fade');
  void main.offsetWidth;
  main.classList.add('fade');
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

const actions = {
  goto: (el) => goto(el.dataset.tab),
  'add-car': () => carForm(),
  'edit-car': (el) => carForm(carById(el.dataset.id)),
  'select-car': (el) => { S.activeCarId = el.dataset.id; commit(); toast(`${carName(car())} selecionado`); },
  'add-fuel': () => fuelForm(),
  'edit-fuel': (el) => fuelForm(S.fuel.find((x) => x.id === el.dataset.id)),
  'add-maint': () => maintForm(),
  'edit-maint': (el) => maintForm(S.maint.find((x) => x.id === el.dataset.id)),
  'add-rem': () => remForm(),
  'edit-rem': (el) => remForm(S.reminders.find((x) => x.id === el.dataset.id)),
  'done-rem': (el) => markDone(S.reminders.find((x) => x.id === el.dataset.id)),
  'cal-rem': (el) => { const r = S.reminders.find((x) => x.id === el.dataset.id); openICS([remEvent(r)], `vitas-${r.type}.ics`); },
  'cal-all': () => openICS(activeReminders().map(remEvent), 'vitas-lembretes.ics'),
  'toggle-done': () => { ui.showDone = !ui.showDone; render(); },
  notif: () => enableNotifs(),
  export: () => exportBackup(),
  import: () => $('#importInput').click(),
  'install-help': () => installHelp(),
  login: () => authSheet('login'),
  logout: () => logout(),
  'sync-now': () => sync.syncNow(),
  'change-pass': () => newPasswordSheet(),
  wipe: () => {
    if (!confirm(loggedIn()
      ? 'Apagar TODOS os dados da Vitas, neste telemóvel E na tua conta? Isto não se pode desfazer.'
      : 'Apagar TODOS os dados da Vitas neste telemóvel? Isto não se pode desfazer.')) return;
    if (!confirm('Tens a certeza? Exporta uma cópia antes, se quiseres guardar os dados.')) return;
    const settings = S.settings;
    S = { ...load(), cars: [], fuel: [], maint: [], reminders: [], activeCarId: null, settings };
    commit();
    toast('Dados apagados');
  }
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) {
    e.preventDefault();
    actions[el.dataset.action](el);
    return;
  }
  if (e.target.closest('[data-close]')) closeSheet();
  if (e.target.closest('[data-delete]') && sheetDelete) sheetDelete();
});

$('#backdrop').addEventListener('click', closeSheet);
$('#carChip').addEventListener('click', () => { if (S.cars.length > 1) carPicker(); else goto('garage'); });
$('#addBtn').addEventListener('click', () => {
  if (!car()) return carForm();
  ({ fuel: fuelForm, maint: maintForm, rem: remForm, garage: carForm })[ui.tab]();
});
document.addEventListener('input', (e) => e.target.closest('.row')?.classList.remove('err'));

// Arrastar a folha para baixo para fechar
(() => {
  const sheet = $('#sheet');
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (!e.target.closest('.grabber, .sheet-head')) return;
    y0 = e.touches[0].clientY;
    sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    sheet.style.transition = '';
    sheet.style.transform = '';
    if (dy > 120) closeSheet();
    y0 = null;
    dy = 0;
  });
})();

// ------------------------------------------------------------------
// Arranque
// ------------------------------------------------------------------
render();
sync.init();
requestPersist();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
checkNotify();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { render(); checkNotify(); sync.syncNow(); }
});
