import { load, save, uid, normalize, requestPersist, empty } from './store.js';
import { createSync, authError, sb } from './sync.js';
import * as social from './social.js';
import * as family from './family.js';
import { icon, tabIcon } from './icons.js';
import * as U from './utils.js';

// Proteção contra "clickjacking": a app recusa-se a funcionar dentro de um
// frame de outro site (onde alguém podia esconder a app e enganar os toques).
if (window.top !== window.self) {
  document.documentElement.innerHTML = '';
  try { window.top.location.replace(window.self.location.href); } catch { /* bloqueado pelo site de fora */ }
  throw new Error('A Vitas não pode abrir dentro de outro site.');
}

// ------------------------------------------------------------------
// Estado
// ------------------------------------------------------------------
let S = load();
const ui = {
  tab: 'car', // a app abre sempre no resumo do carro
  showDone: false,
  authMode: 'signup',
  rendered: ''
};
const $ = (s, r = document) => r.querySelector(s);

const TABS = {
  car: { title: 'Carro', label: 'Carro', icon: 'car' },
  fuel: { title: 'Consumos', label: 'Consumos', icon: 'fuel' },
  maint: { title: 'Manutenção', label: 'Manutenção', icon: 'wrench' },
  rem: { title: 'Lembretes', label: 'Lembretes', icon: 'bell' },
  profile: { title: 'Perfil', label: 'Perfil', icon: 'user' }
};

// Combustível de cada abastecimento (inclui as versões aditivadas)
const FUEL_TYPES = [
  'Gasóleo', 'Gasóleo aditivado',
  'Gasolina 95', 'Gasolina 95 aditivada',
  'Gasolina 98', 'Gasolina 98 aditivada',
  'GPL'
];
// Energia do carro: combustível, híbrido plug-in (combustível + eletricidade) ou elétrico
const CAR_FUELS = ['Gasóleo', 'Gasolina 95', 'Gasolina 98', 'GPL'];
const CAR_ENERGY = [...CAR_FUELS, 'Híbrido plug-in', 'Elétrico'];
const CHARGE_TYPES = { casa: 'Casa', ac: 'Posto público (AC)', dc: 'Carregamento rápido (DC)', trabalho: 'Trabalho', outro: 'Outro' };

const MAINT_CATS = {
  revisao: { label: 'Revisão', icon: 'engine', color: '#EE8F52' },
  oleo: { label: 'Óleo e filtros', icon: 'oilcan', color: '#E2B25E' },
  pneus: { label: 'Pneus', icon: 'tyre', color: '#74B6E6' },
  travoes: { label: 'Travões', icon: 'brake', color: '#EF5552' },
  bateria: { label: 'Bateria', icon: 'battery', color: '#35C08E' },
  reparacao: { label: 'Reparação', icon: 'wrench', color: '#A9B2C0' },
  outro: { label: 'Outro', icon: 'dots', color: '#B8ADA2' }
};

// Outras despesas do carro (para o custo real por km)
const EXP_CATS = {
  portagens: { label: 'Portagens', icon: 'road', color: '#3DBACB' },
  estacionamento: { label: 'Estacionamento', icon: 'parking', color: '#5B9BF8' },
  lavagem: { label: 'Lavagem', icon: 'wash', color: '#74B6E6' },
  seguro: { label: 'Seguro', icon: 'shield', color: '#3DBACB' },
  iuc: { label: 'IUC', icon: 'doc', color: '#5B9BF8' },
  inspecao: { label: 'Inspeção', icon: 'clipboard', color: '#35C08E' },
  multa: { label: 'Multa', icon: 'alert', color: '#EF5552' },
  outro: { label: 'Outra despesa', icon: 'euro', color: '#B8ADA2' }
};
const EXP_COLOR = 'var(--other)';

const REM_TYPES = {
  inspecao: { label: 'Inspeção', icon: 'clipboard', color: '#35C08E' },
  iuc: { label: 'IUC', icon: 'doc', color: '#5B9BF8' },
  seguro: { label: 'Seguro', icon: 'shield', color: '#3DBACB' },
  revisao: { label: 'Revisão', icon: 'engine', color: '#EE8F52' },
  oleo: { label: 'Mudança de óleo', icon: 'oilcan', color: '#E2B25E' },
  pneus: { label: 'Pneus', icon: 'tyre', color: '#74B6E6' },
  pressao: { label: 'Pressão dos pneus', icon: 'tpms', color: '#3DBACB' },
  correia: { label: 'Correia de distribuição', icon: 'belt', color: '#A9B2C0' },
  outro: { label: 'Outro', icon: 'bell', color: '#D98BA2' }
};
// Intervalos habituais: o que vier primeiro (km ou tempo)
const KM_DEFAULTS = { oleo: 15000, revisao: 20000, pneus: 40000, correia: 60000 };
const TIME_DEFAULTS = { oleo: 'yearly', revisao: 'yearly', pneus: 'y5', correia: 'y5' };

const REPEATS = {
  none: 'Não repete',
  monthly: 'Todos os meses',
  quarterly: 'De 3 em 3 meses',
  semiannual: 'De 6 em 6 meses',
  yearly: 'Todos os anos',
  biennial: 'De 2 em 2 anos',
  y3: 'De 3 em 3 anos',
  y4: 'De 4 em 4 anos',
  y5: 'De 5 em 5 anos',
  y10: 'De 10 em 10 anos'
};
const REPEAT_MONTHS = { monthly: 1, quarterly: 3, semiannual: 6, yearly: 12, biennial: 24, y3: 36, y4: 48, y5: 60, y10: 120 };
const CATEGORIES = { passageiros: 'Ligeiro de passageiros', mercadorias: 'Ligeiro de mercadorias' };
const GEARBOX = { '': '—', manual: 'Manual', auto: 'Automática' };
const DRIVE = { '': '—', fwd: 'Dianteira', rwd: 'Traseira', awd: '4x4 / integral' };
const INS_PAY = { yearly: 'Anual', semiannual: 'Semestral', quarterly: 'Trimestral', monthly: 'Mensal' };

// ------------------------------------------------------------------
// Helpers de dados
// ------------------------------------------------------------------
const car = () => S.cars.find((c) => c.id === S.activeCarId) || S.cars[0] || null;
const carById = (id) => S.cars.find((c) => c.id === id) || null;
// O nome do carro é a marca e o modelo; o campo "nome" antigo só serve de recurso para carros que não os têm
const carName = (c) => (c ? [c.brand, c.model].filter(Boolean).join(' ') || c.name || 'Carro' : '');
const remTitle = (r) => r.title || REM_TYPES[r.type]?.label || 'Lembrete';
const fuelOf = (id) => S.fuel.filter((f) => f.carId === id); // abastecimentos + carregamentos
const liquidOf = (id) => fuelOf(id).filter((f) => f.kind !== 'elec');
const elecOf = (id) => fuelOf(id).filter((f) => f.kind === 'elec');
const isEV = (c) => c?.fuel === 'Elétrico';
const isPHEV = (c) => c?.fuel === 'Híbrido plug-in';
const usesFuel = (c) => !isEV(c);
const usesElec = (c) => isEV(c) || isPHEV(c);
// Combustível sugerido: o último que meteste neste carro, senão o do carro
const liquidType = (c) => {
  const last = c ? liquidOf(c.id).filter((f) => f.fuelType).sort(byDateDesc)[0] : null;
  if (last && FUEL_TYPES.includes(last.fuelType)) return last.fuelType;
  return CAR_FUELS.includes(c?.fuel) ? c.fuel : 'Gasolina 95';
};
const maintOf = (id) => S.maint.filter((m) => m.carId === id);
const expOf = (id) => S.expenses.filter((e) => e.carId === id);
const sum = (arr, k) => arr.reduce((a, x) => a + (+x[k] || 0), 0);
const activeReminders = () => S.reminders.filter((r) => !r.done && S.cars.some((c) => c.id === r.carId));
// Lembretes por quilómetros: a data é só uma estimativa, pelos km que fazes por dia
function kmPerDay(c) {
  const pts = [...fuelOf(c.id), ...maintOf(c.id), ...odoOf(c.id)].filter((x) => +x.km > 0 && x.date)
    .map((x) => ({ d: U.fromISO(x.date).getTime(), km: +x.km }))
    .filter((p) => p.d > Date.now() - 400 * 86400000);
  if (pts.length < 2) return null;
  const d0 = Math.min(...pts.map((p) => p.d)), d1 = Math.max(...pts.map((p) => p.d));
  const k0 = Math.min(...pts.map((p) => p.km)), k1 = Math.max(...pts.map((p) => p.km));
  const days = (d1 - d0) / 86400000;
  return days >= 20 && k1 > k0 ? (k1 - k0) / days : null;
}
// 'date' (numa data), 'km' (aos quilómetros) ou 'both' (o que vier primeiro)
const remMode = (r) => r.mode || (r.dueKm ? 'km' : 'date');
// Data efetiva (para ordenar): no "o que vier primeiro", a mais cedo das duas
function effDate(r) {
  if (remMode(r) !== 'both') return r.dueDate || '9999';
  const k = kmEstimate(r);
  return k && k < r.dueDate ? k : r.dueDate;
}
const kmLeft = (r) => { const c = carById(r.carId); return c ? r.dueKm - currentKm(c) : null; };
function kmEstimate(r) {
  const c = carById(r.carId);
  const kpd = c && kmPerDay(c);
  const left = kmLeft(r);
  if (left == null) return null;
  if (left <= 0) return U.todayISO();
  return kpd ? U.toISO(new Date(Date.now() + Math.ceil(left / kpd) * 86400000)) : null;
}
// Mantém a data estimada dos lembretes por km (serve para ordenar e avisar)
function refreshKmReminders() {
  for (const r of S.reminders) {
    if (!r.dueKm || r.done || remMode(r) !== 'km') continue;
    r.dueDate = kmEstimate(r) || U.addMonths(U.todayISO(), 12);
  }
}
// Texto e cor do estado de um lembrete (por data ou por km)
function remStatus(r) {
  if (remMode(r) === 'both') {
    const left = kmLeft(r);
    const n = U.daysUntil(r.dueDate);
    const est = kmEstimate(r);
    const byKm = left <= 0 || (n >= 0 && est && est < r.dueDate);
    return {
      sub: `Aos ${U.km(r.dueKm)} ou a ${U.dateShort(r.dueDate)}`,
      pill: byKm ? (left < 0 ? `Passou ${U.km(-left)}` : `Faltam ${U.km(left)}`) : U.relDays(n),
      cls: left < 0 || n < 0 ? 'red' : left <= 1000 || n <= 30 ? 'orange' : 'green',
      soon: left <= 1000 || n <= 7
    };
  }
  if (r.dueKm) {
    const left = kmLeft(r);
    const est = kmEstimate(r);
    return {
      sub: `Aos ${U.km(r.dueKm)}${est && left > 0 ? ` · ≈ ${U.dateShort(est)}` : ''}`,
      pill: left < 0 ? `Passou ${U.km(-left)}` : `Faltam ${U.km(left)}`,
      cls: left < 0 ? 'red' : left <= 1000 ? 'orange' : 'green',
      soon: left <= 1000
    };
  }
  const n = U.daysUntil(r.dueDate);
  return { sub: U.dateLong(r.dueDate), pill: U.relDays(n), cls: n < 0 ? 'red' : n <= 30 ? 'orange' : 'green', soon: n <= 7 };
}
// Quilómetros do carro: um só valor, que sobe sozinho com cada registo
const bumpKm = (c, km) => { if (c && km != null && km > (+c.initialKm || 0)) c.initialKm = km; };
// Leituras do conta-km registadas à parte (sem abastecimento nem manutenção)
const odoOf = (id) => S.odo.filter((o) => o.carId === id);
const recordsKm = (c) => Math.max(0, ...fuelOf(c.id).map((f) => +f.km || 0), ...maintOf(c.id).map((m) => +m.km || 0), ...odoOf(c.id).map((o) => +o.km || 0));
const currentKm = (c) => Math.max(+c.initialKm || 0, recordsKm(c));
// Último preço pago, de preferência pelo mesmo combustível (o aditivado é mais caro)
const lastPrice = (id, type) => {
  const sorted = liquidOf(id).sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km);
  const l = (type && sorted.find((x) => x.fuelType === type)) || sorted[0];
  return l ? l.pricePerL : null;
};
const lastElecPrice = (id, type) => {
  const l = elecOf(id).filter((x) => x.chargeType === type && x.total).sort((a, b) => b.date.localeCompare(a.date))[0];
  return l ? l.pricePerL : null;
};
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (+b.km || 0) - (+a.km || 0);
const guest = () => localStorage.getItem('vitas:guest') === '1';

// Sincronização com a conta (Supabase)
const sync = createSync({
  getData: () => accountData(S),
  applyData: (d) => {
    const arr = (x) => (Array.isArray(x) ? x : []);
    // os carros de família de outras pessoas não vêm da tua conta: mantêm-se
    const theirs = S.cars.filter(isMemberCar);
    const ids = new Set(theirs.map((c) => c.id));
    const keep = (k) => S[k].filter((x) => ids.has(x.carId));
    S = { ...S, cars: [...arr(d.cars).filter((c) => !ids.has(c.id)), ...theirs], fuel: [...arr(d.fuel), ...keep('fuel')], maint: [...arr(d.maint), ...keep('maint')],
      reminders: [...arr(d.reminders), ...keep('reminders')], expenses: [...arr(d.expenses), ...keep('expenses')], odo: [...arr(d.odo), ...keep('odo')], tomb: arr(d.tomb) };
    scheduleFamily(500);
    if (!S.cars.some((c) => c.id === S.activeCarId)) S.activeCarId = S.cars[0]?.id || null;
    save(S);
    sharesDirty = true;
    render();
  },
  onChange: () => {
    if (ui.mfaUser !== sync.state.user?.id) { ui.mfaUser = sync.state.user?.id; ui.mfa = null; }
    render();
    if (sync.state.status === 'mfa') { askCode(); return; }
    schedulePublish(); refreshFriendCount(); scheduleFamily(800);
  },
  onRecovery: () => newPasswordSheet()
});
const loggedIn = () => !!sync.state.user;

// Apaga registos e deixa uma marca, para não voltarem a aparecer ao juntar
// com os dados de outro aparelho (ou do carro de família)
function drop(kind, ids) {
  const set = new Set([].concat(ids));
  if (!set.size) return;
  const t = Date.now();
  S[kind].filter((x) => set.has(x.id)).forEach((x) => S.tomb.push({ id: x.id, t, car: kind === 'cars' ? x.id : x.carId }));
  S[kind] = S[kind].filter((x) => !set.has(x.id));
}
// Carros de família de outra pessoa: vivem só na tabela do carro, não na tua conta
const isMemberCar = (c) => c?.family?.role === 'member';
function accountData(st) {
  const mine = new Set(st.cars.filter((c) => !isMemberCar(c)).map((c) => c.id));
  const theirs = new Set(st.cars.filter(isMemberCar).map((c) => c.id));
  const rec = (k) => st[k].filter((x) => !theirs.has(x.carId));
  return { cars: st.cars.filter((c) => mine.has(c.id)), fuel: rec('fuel'), maint: rec('maint'), reminders: rec('reminders'), expenses: rec('expenses'), odo: rec('odo'), tomb: st.tomb.filter((t) => !theirs.has(t.car)) };
}

// Sincroniza os carros de família (de vez em quando e depois de cada alteração)
let famTimer = null, famBusy = false;
function scheduleFamily(delay = 2500) {
  if (!loggedIn()) return;
  clearTimeout(famTimer);
  famTimer = setTimeout(runFamily, delay);
}
async function runFamily() {
  if (!loggedIn() || famBusy) return;
  famBusy = true;
  try {
    if (await family.syncAll(S, sync.state.user.id)) {
      if (!S.cars.some((c) => c.id === S.activeCarId)) S.activeCarId = S.cars[0]?.id || null;
      save(S);
      sync.markDirty();
      sharesDirty = true;
      render();
    }
  } catch { /* sem rede: tenta mais tarde */ }
  finally { famBusy = false; }
}

function commit() {
  save(S);
  sync.markDirty();
  sharesDirty = true;
  render();
  schedulePublish();
  if (S.cars.some((c) => c.family)) scheduleFamily();
}

// ------------------------------------------------------------------
// Componentes
// ------------------------------------------------------------------
const tile = (ic, color) => `<span class="tile" style="--c:${color}">${icon(ic)}</span>`;
// Ícones de menus: cada um tem sempre a mesma cor em toda a app
const ICON_COLOR = { cloud: '#5B9BF8', key: '#EE8F52', shield: '#35C08E', user: '#5B9BF8', users: '#35C08E', info: '#9FB3CC', share: '#35C08E', download: '#5B9BF8', table: '#3DBACB', calendar: '#E2B25E', phone: '#74B6E6', print: '#EE8F52', logout: '#9FB3CC', trash: '#EF5552', bell: '#E2B25E', camera: '#74B6E6' };
const menuTile = (ic) => tile(ic, ICON_COLOR[ic] || 'var(--lamp)');
// Matrícula portuguesa. As chapas dos formatos 00-00-AA e 00-AA-00 têm à
// direita uma faixa amarela com o ano (em cima) e o mês da 1.ª matrícula.
// As da série nova (AA 00 AA, desde 2020) não têm faixa nem traços.
// A matrícula é do período com faixa amarela, mas falta a data para a preencher?
function plateNeedsDate(c) {
  if (!c?.plate || c.firstReg) return false;
  const raw = String(c.plate).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[0-9]{4}[A-Z]{2}$/.test(raw) || /^[0-9]{2}[A-Z]{2}[0-9]{2}$/.test(raw);
}

// Ficha rápida do carro: só entra o que o dono preencheu, pela ordem de interesse.
// iPhone: faixa ao estilo da App Store (rótulo, valor grande, unidade) que desliza
// se houver mais de 3. iPad: grelha ao lado da foto.
const FUEL_SHORT = { 'Gasolina 95': ['Gasolina', '95'], 'Gasolina 98': ['Gasolina', '98'], 'Híbrido plug-in': ['Plug-in', 'híbrido'], 'Elétrico': ['Eletricidade', ''] };
const FACT_KEYS = { hp: 'Potência', torque: 'Binário', fuel: 'Combustível', cc: 'Cilindrada', gearbox: 'Caixa', drive: 'Tração', battery: 'Bateria', range: 'Autonomia', weight: 'Peso', seats: 'Lugares', doors: 'Portas', euro: 'Norma Euro', color: 'Cor' };
const FACT_ICON = { hp: ['gauge', '#EE8F52'], torque: ['tire', '#74B6E6'], fuel: ['fuel', '#5B9BF8'], cc: ['engine', '#E2B25E'], gearbox: ['wrench', '#3DBACB'], drive: ['tyre', '#35C08E'], battery: ['battery', '#35C08E'], range: ['road', '#3DBACB'], weight: ['disc', '#9FB3CC'], seats: ['user', '#5B9BF8'], doors: ['car', '#E2B25E'], euro: ['cloud', '#35C08E'], color: ['drop', 'var(--lamp)'] };
const FACTS_PHONE = 4;
function factsOf(c) {
  const num = (v, d = 0) => U.num(v, d);
  const fuel = FUEL_SHORT[c.fuel] || [c.fuel, ''];
  const drive = { fwd: ['Dianteira', ''], rwd: ['Traseira', ''], awd: ['4x4', 'integral'] }[c.drive];
  const v = {
    hp: [c.hp && num(c.hp), 'cv'],
    torque: [c.torque && num(c.torque), 'Nm'],
    fuel: [c.fuel && fuel[0], fuel[1]],
    cc: [c.cc && num(c.cc), 'cm³'],
    gearbox: [c.gearbox && GEARBOX[c.gearbox], ''],
    drive: [drive && drive[0], drive?.[1] || ''],
    battery: [c.battery && usesElec(c) && num(c.battery, 1), 'kWh'],
    range: [c.range && usesElec(c) && num(c.range), 'km'],
    weight: [c.weight && num(c.weight), 'kg'],
    seats: [c.seats && num(c.seats), ''],
    doors: [c.doors && num(c.doors), ''],
    euro: [c.euro && c.euro, ''],
    color: [c.color && c.color, '']
  };
  const lab = (k) => (k === 'euro' ? 'Norma' : k === 'fuel' && usesElec(c) ? 'Energia' : FACT_KEYS[k]);
  return Object.keys(FACT_KEYS).filter((k) => v[k][0]).map((k) => ({ k, label: lab(k), v: v[k][0], u: v[k][1] }));
}
// O que aparece no iPhone: o que o dono escolheu (até 4) ou, por omissão, os 4 primeiros
function chosenFacts(c) {
  const keys = Object.keys(FACT_KEYS);
  return Array.isArray(c.facts) ? c.facts.filter((k) => keys.includes(k)).slice(0, FACTS_PHONE) : null;
}
function heroFacts(c) {
  const all = factsOf(c);
  if (!all.length) return '';
  const chosen = chosenFacts(c);
  const phone = chosen ? all.filter((f) => chosen.includes(f.k)) : all.slice(0, FACTS_PHONE);
  const pk = new Set(phone.map((f) => f.k));
  // iPad: os escolhidos primeiro e depois os outros (até 9)
  const ordered = [...phone, ...all.filter((f) => !pk.has(f.k))];
  return `<div class="facts ${phone.length ? '' : 'none'}" style="--n:${Math.max(phone.length, 1)};--m:${Math.min(ordered.length, 6)}">${ordered.map((f, i) =>
    `<div class="${pk.has(f.k) ? 'on' : ''} ${i >= 6 ? 'extra' : ''}"><i style="--c:${FACT_ICON[f.k][1]}">${icon(FACT_ICON[f.k][0])}</i><b>${U.esc(f.v)}</b><small>${U.esc(f.u) || f.label}</small></div>`).join('')}</div>`;
}

function plate(p, firstReg) {
  if (!p) return '';
  const raw = String(p).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const isNew = /^[A-Z]{2}[0-9]{2}[A-Z]{2}$/.test(raw);
  const bandFormat = /^[0-9]{4}[A-Z]{2}$/.test(raw) || /^[0-9]{2}[A-Z]{2}[0-9]{2}$/.test(raw);
  const txt = raw.length === 6 ? raw.match(/.{2}/g).join(isNew ? ' ' : '-') : String(p);
  let band = '';
  // Inclui carros de antes de 1998: as chapas feitas a partir daí (novas ou
  // substituídas) também levam a faixa com a data da 1.ª matrícula.
  if (bandFormat && firstReg) {
    const d = U.fromISO(firstReg);
    band = `<i class="plate-date"><b>${String(d.getFullYear()).slice(2)}</b><b>${String(d.getMonth() + 1).padStart(2, '0')}</b></i>`;
  }
  return `<span class="plate${isNew ? ' new' : ''}"><b>P</b><span>${U.esc(txt)}</span>${band}</span>`;
}
// Duas colunas lado a lado em ecrãs largos (iPad na horizontal); uma por baixo da outra no telemóvel.
// Só aceita fotos guardadas pela própria app (imagem em base64). Assim, dados
// vindos de outra pessoa (amigos) nunca conseguem injetar código na página.
const safePhoto = (p) => (typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) ? p : null);
const carImg = (c, cls) => {
  const p = safePhoto(c?.photo);
  // Sem foto: um desenho neutro de um carro
  if (!p) return `<span class="${cls} nopic">${icon('car')}</span>`;
  return `<img src="${p}" alt="" class="${cls} photo">`;
};

// ------------------------------------------------------------------
// Cor do carro -> luz do fundo da app
// ------------------------------------------------------------------
// Lê a cor escrita na ficha ("azul escuro", "Vermelho"…). Sem cor: luz neutra.
// [palavras, cor dos ícones e linhas, brilho do fundo, cor dos botões, texto dos botões]
const PAINTS = [
  [/bord[oôe]|gren[aá]|vinho/, '#EC7280', '#5E1526', '#A62B42', '#fff'],
  [/vermelh|encarnad/, '#F4676B', '#7A1A24', '#C9323D', '#fff'],
  [/laranj/, '#F29A5E', '#74380F', '#C75F1C', '#fff'],
  [/amarel|dourad/, '#E9C15E', '#66500F', '#E2B544', '#14181F'],
  [/verde/, '#5CC79A', '#0F4D39', '#1D7F5C', '#fff'],
  [/turques|petr[oó]leo/, '#5DC2CC', '#0C4A54', '#167682', '#fff'],
  [/azul/, '#7FAEF5', '#173C77', '#2C64C8', '#fff'],
  [/rox|lil[aá]s|violet/, '#B49BE8', '#43306F', '#6D4FB8', '#fff'],
  [/rosa/, '#E88FB0', '#6E2A48', '#B8416F', '#fff'],
  [/castanh|bege|bronze|cobre/, '#D9AD86', '#573923', '#8F6240', '#fff'],
  [/pret|cinz|cinc|prat|antracit|grafit|branc/, '#C3CFDF', '#37445A', '#DDE4EE', '#14181F']
];
function paintOf(c) {
  const t = String(c?.color || '').toLowerCase();
  const hit = t && PAINTS.find(([re]) => re.test(t));
  const [, lamp, glow, btn, on] = hit || [null, '#C9D3E2', '#2F3A4E', '#DDE4EE', '#14181F'];
  return { lamp, glow, btn, on };
}
function applyPaint(c) {
  Object.entries(paintOf(c)).forEach(([k, v]) => document.body.style.setProperty('--' + k, v));
}

const split = (a, b) => `<div class="split"><div class="pane">${a}</div><div class="pane">${b}</div></div>`;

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
    if (showValues && totals[i] > 0) out += `<text x="${x + w / 2}" y="${y - 5}" class="cv">${fmt(totals[i])}</text>`;
    out += `<text x="${x + w / 2}" y="${H - 5}" class="cl">${U.esc(d.label)}</text>`;
  });
  if (avg) {
    const y = H - bottom - h(avg);
    out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" class="avg"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" preserveAspectRatio="none">${out}</svg>`;
}

// ---------- Gráficos com scroll horizontal ----------
// Os gráficos são desenhados depois de a página aparecer, já com a largura
// real do cartão. Se houver mais dados do que cabem, desliza-se para o lado;
// abrem sempre no fim (os dados mais recentes).
const chartSpecs = new Map();
let chartSeq = 0;
function chartSlot(build, n, minCol = 46) {
  const id = `c${++chartSeq}`;
  chartSpecs.set(id, { build, n, minCol });
  return `<div class="hscroll" data-chart="${id}"></div>`;
}
function hydrateCharts() {
  document.querySelectorAll('.hscroll[data-chart]').forEach((el) => {
    const spec = chartSpecs.get(el.dataset.chart);
    if (!spec || !el.clientWidth) return;
    const W = Math.max(el.clientWidth, spec.n * spec.minCol);
    el.innerHTML = spec.build(W);
    el.classList.toggle('scrolls', W > el.clientWidth + 1);
    el.scrollLeft = el.scrollWidth;
  });
}
let resizeT;
window.addEventListener('resize', () => {
  hydrateCharts();
  clearTimeout(resizeT);
  resizeT = setTimeout(balanceSplit, 120);
});

// ---------- Duas colunas equilibradas (iPad na horizontal e computador) ----------
// Os blocos da página (título de secção + cartão) são repartidos pelas duas
// colunas mantendo a ordem de leitura: a coluna da esquerda fica com os
// primeiros, a da direita com os restantes, escolhendo o corte que deixa as
// duas com alturas mais parecidas.
const SPLIT_GAP = 12;
function balanceSplit() {
  const split = document.querySelector('#main .split');
  if (!split) return;
  const panes = split.querySelectorAll(':scope > .pane');
  if (panes.length !== 2) return;
  const [L, R] = panes;
  // Junta tudo pela ordem original (esquerda e depois direita)
  const nodes = [...L.children, ...R.children];
  const blocks = [];
  for (const el of nodes) {
    const last = blocks[blocks.length - 1];
    if (last && last.open) { last.els.push(el); last.open = false; continue; }
    const isHead = el.matches('h4.section, button.section');
    blocks.push({ els: [el], open: isHead });
  }
  // Uma coluna: a ordem já é a original (esquerda e depois direita), não se mexe
  if (getComputedStyle(split).display !== 'grid') return;
  const h = blocks.map((b) => {
    const a = b.els[0].getBoundingClientRect();
    const z = b.els[b.els.length - 1].getBoundingClientRect();
    return Math.max(0, z.bottom - a.top);
  });
  const total = h.reduce((x, y) => x + y, 0) + SPLIT_GAP * Math.max(0, h.length - 1);
  let best = 1, bestDiff = Infinity, acc = 0;
  for (let k = 1; k < blocks.length; k++) {
    acc += h[k - 1] + (k > 1 ? SPLIT_GAP : 0);
    const right = total - acc - SPLIT_GAP;
    const diff = Math.max(acc, right);
    if (diff < bestDiff - 1) { bestDiff = diff; best = k; }
  }
  blocks.forEach((b, i) => b.els.forEach((el) => (i < best ? L : R).appendChild(el)));
  // Mudar um elemento de sítio repõe o scroll: os gráficos voltam aos meses mais recentes
  split.querySelectorAll('.hscroll.scrolls').forEach((el) => (el.scrollLeft = el.scrollWidth));
}

// Barras (uma por mês ou por atesto). data: [{label, parts:[{v,color}]}]
// Cada parte com valor tem sempre altura mínima, para nunca desaparecer ao
// lado de um valor muito maior. Com várias partes, cada valor aparece por cima
// da barra, na cor da sua parte (ex.: manutenção a azul e combustível a vermelho).
let barSeq = 0;
// Mudança de ano: uma linha vertical entre os dois pontos, com os dois anos em
// cima. years: o ano de cada coluna; step: a largura de cada uma.
const YEAR_H = 20;
const hasYears = (years) => years.some((y, i) => i && y && years[i - 1] && y !== years[i - 1]);
function yearMarks(years, step, bottomY) {
  let out = '', prev = -9;
  years.forEach((y, i) => {
    if (!i || !y || !years[i - 1] || y === years[i - 1]) return;
    const x = i * step;
    out += `<line x1="${x}" x2="${x}" y1="0" y2="${bottomY}" class="yl"/><text x="${x + 7}" y="12" class="yt">${y}</text>`;
    if (i - prev > 1 && x > 40) out += `<text x="${x - 7}" y="12" class="yt old">${years[i - 1]}</text>`;
    prev = i;
  });
  return out;
}
function barsSvg(data, W, { fmt = (v) => U.num(v, 1), avg = null } = {}) {
  const multi = data.some((d) => d.parts.filter((p) => p.v > 0).length > 1);
  const years = data.map((d) => d.year), yh = hasYears(years) ? YEAR_H : 0;
  const H = (multi ? 186 : 160) + yh, bottom = 24, top = (multi ? 48 : 22) + yh, MIN = 7;
  const n = data.length || 1;
  const totals = data.map((d) => d.parts.reduce((a, p) => a + p.v, 0));
  const max = Math.max(...totals, avg || 0) * 1.08 || 1;
  const bw = W / n;
  const room = H - bottom - top;
  const h = (v) => (v / max) * room;
  let out = yh ? yearMarks(years, bw, H - bottom) : '';
  data.forEach((d, i) => {
    const w = Math.min(bw * 0.52, 30);
    const x = i * bw + (bw - w) / 2;
    const parts = d.parts.filter((p) => p.v > 0);
    // alturas com mínimo, encolhendo as maiores se for preciso para caber
    let hs = parts.map((p) => Math.max(h(p.v), MIN));
    const sumH = hs.reduce((a, b) => a + b, 0);
    if (sumH > room) {
      const extra = sumH - room;
      const big = hs.reduce((a, b) => (b > MIN ? a + b - MIN : a), 0) || 1;
      hs = hs.map((v) => (v > MIN ? v - extra * ((v - MIN) / big) : v));
    }
    // A barra inteira (todas as partes juntas) tem os mesmos cantos arredondados
    const total = hs.reduce((a, b) => a + b, 0);
    const clip = `bar${++barSeq}`;
    let y = H - bottom;
    if (parts.length) {
      out += `<clipPath id="${clip}"><rect x="${x}" y="${y - total}" width="${w}" height="${total}" rx="${Math.min(6, w / 2)}"/></clipPath><g class="grow" style="--i:${Math.max(0, n - 1 - i)}" clip-path="url(#${clip})">`;
      parts.forEach((p, k) => {
        y -= hs[k];
        out += `<rect x="${x}" y="${y}" width="${w}" height="${hs[k] + 0.5}" fill="${p.color}"/>`;
      });
      out += '</g>';
    }
    if (parts.length > 1) {
      [...parts].reverse().forEach((p, k) => {
        out += `<text x="${x + w / 2}" y="${y - 6 - k * 13}" class="cv" style="fill:${p.color}">${fmt(p.v)}</text>`;
      });
    } else if (totals[i] > 0) {
      out += `<text x="${x + w / 2}" y="${y - 6}" class="cv">${fmt(totals[i])}</text>`;
    }
    out += `<text x="${x + w / 2}" y="${H - 6}" class="cl">${U.esc(d.label)}</text>`;
  });
  if (avg) {
    const y = H - bottom - h(avg);
    out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" class="avg"/>`;
  }
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="chart">${out}</svg>`;
}

// Linhas (evolução do preço). points: [{label, key, v}] por ordem de data
const LINE_COLORS = ['var(--fuel)', '#E2B25E', '#3DBACB', '#EE8F52', '#A9CF5C', '#EF5552', '#A9B2C0'];
function linesSvg(points, keys, W, { dec = 3, colorOf = null } = {}) {
  const years = points.map((p) => p.year), yh = hasYears(years) ? YEAR_H : 0;
  const H = 170 + yh, bottom = 22, top = 24 + yh;
  const n = points.length || 1;
  const step = W / n;
  const vals = points.map((p) => p.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 0.02) { lo -= 0.05; hi += 0.05; }
  const padV = (hi - lo) * 0.15;
  lo -= padV; hi += padV;
  const x = (i) => i * step + step / 2;
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
  let out = yh ? yearMarks(years, step, H - bottom) : '';
  keys.forEach((k, ki) => {
    const color = colorOf ? colorOf(k) : LINE_COLORS[ki % LINE_COLORS.length];
    const idx = points.map((p, i) => (p.key === k ? i : -1)).filter((i) => i >= 0);
    if (idx.length > 1) out += `<polyline points="${idx.map((i) => `${x(i)},${y(points[i].v)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    idx.forEach((i) => {
      out += `<circle cx="${x(i)}" cy="${y(points[i].v)}" r="4" fill="${color}" stroke="var(--bg)" stroke-width="1.5"/>`;
      out += `<text x="${x(i)}" y="${y(points[i].v) - 9}" class="cv">${U.num(points[i].v, dec)}</text>`;
    });
  });
  points.forEach((p, i) => { out += `<text x="${x(i)}" y="${H - 6}" class="cl">${U.esc(p.label)}</text>`; });
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="chart">${out}</svg>`;
}

// Atualizar só os quilómetros (uma leitura do conta-km com data).
// Conta para os km atuais, para o gráfico por mês e para os lembretes por km.
function odoForm(c) {
  if (!c) return;
  const last = [...odoOf(c.id)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  openSheet({
    title: 'Atualizar quilómetros',
    submit: 'Guardar',
    body:
      group(
        row('Quilómetros', intIn('km', '', currentKm(c) ? String(currentKm(c)) : '0')) +
        row('Data', date('date', U.todayISO())),
        `Último valor conhecido: ${currentKm(c) ? U.km(currentKm(c)) : '—'}. Atualizar no fim de cada mês deixa o gráfico de km por mês exato. Não precisas de o fazer quando abasteces: os km do abastecimento já contam.`
      ) +
      (last.length ? `<p class="group-head">Últimas leituras</p><div class="group">${last.map((o) => `<div class="row"><span>${U.dateLong(o.date)}</span><span class="odo-r"><b>${U.km(o.km)}</b><button type="button" class="inv-x odo-x" data-odo-del="${o.id}" aria-label="Apagar">×</button></span></div>`).join('')}</div>` : ''),
    onMount: (form) => form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-odo-del]');
      if (!b || !confirm('Apagar esta leitura?')) return;
      drop('odo', b.dataset.odoDel);
      b.closest('.row').remove();
      save(S); sync.markDirty(); sharesDirty = true; render();
      if (c.family) scheduleFamily();
    }),
    onSubmit: (d, form) => {
      const km = U.parseNum(d.km);
      if (!km || km <= 0) return invalid(form, 'km', 'Indica os km do conta-quilómetros');
      if (!d.date) return invalid(form, 'date', 'Indica a data');
      // tem de bater certo com os registos antes e depois desta data
      const reads = [...fuelOf(c.id), ...maintOf(c.id), ...odoOf(c.id)].filter((x) => +x.km > 0 && x.date);
      const before = Math.max(0, ...reads.filter((x) => x.date <= d.date).map((x) => +x.km));
      const after = Math.min(Infinity, ...reads.filter((x) => x.date > d.date).map((x) => +x.km));
      if (km < before && !confirm(`Nessa data já tinhas registado ${U.km(before)}. Guardar ${U.km(km)} na mesma?`)) return false;
      if (km > after && !confirm(`Depois dessa data tens um registo com ${U.km(after)}, que é menos. Guardar na mesma?`)) return false;
      // uma leitura por dia: substitui a do mesmo dia
      const same = odoOf(c.id).find((o) => o.date === d.date);
      if (same) same.km = km;
      else S.odo.push({ id: uid(), carId: c.id, date: d.date, km });
      bumpKm(c, km);
      toast('Quilómetros atualizados');
      commit();
    }
  });
}

// ------------------------------------------------------------------
// Quilómetros por mês (separador Carro)
// ------------------------------------------------------------------
// A partir das leituras do conta-km (abastecimentos e manutenções), calcula os
// km feitos em cada mês. Entre duas leituras assume-se um ritmo constante.
function kmByMonth(c) {
  const byDay = new Map();
  for (const x of [...fuelOf(c.id), ...maintOf(c.id), ...odoOf(c.id)]) {
    if (!x.date || !(+x.km > 0)) continue;
    byDay.set(x.date, Math.max(byDay.get(x.date) || 0, +x.km));
  }
  // leituras ordenadas e sempre a subir (ignora enganos para trás)
  const pts = [];
  [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([d, km]) => {
    if (!pts.length || km >= pts[pts.length - 1].km) pts.push({ t: U.fromISO(d).getTime(), km });
  });
  if (pts.length < 2 || pts[pts.length - 1].km === pts[0].km) return [];
  const odo = (t) => {
    if (t <= pts[0].t) return pts[0].km;
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i].t) {
        const a = pts[i - 1], b = pts[i];
        return a.km + ((b.km - a.km) * (t - a.t)) / (b.t - a.t || 1);
      }
    }
    return pts[pts.length - 1].km;
  };
  const first = new Date(pts[0].t), last = new Date(pts[pts.length - 1].t);
  const out = [];
  for (let m = new Date(first.getFullYear(), first.getMonth(), 1); m <= last; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const next = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    const from = Math.max(m.getTime(), pts[0].t), to = Math.min(next.getTime(), pts[pts.length - 1].t);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    out.push({ key, km: Math.max(0, Math.round(odo(to) - odo(from))), partial: from > m.getTime() || to < next.getTime() });
  }
  return out;
}

function kmSvg(data, W) {
  const years = data.map((d) => d.key.slice(0, 4)), yh = hasYears(years) ? YEAR_H : 0;
  const H = 180 + yh, top = 28 + yh, bottom = 22;
  const n = data.length || 1;
  const step = W / n;
  const hi = Math.max(...data.map((d) => d.km), 1) * 1.12;
  const x = (i) => i * step + step / 2;
  const y = (v) => top + (1 - v / hi) * (H - top - bottom);
  const best = data.reduce((b, d, i) => (d.km > data[b].km ? i : b), 0);
  const gid = `kmg${++barSeq}`;
  // curva suave (Catmull-Rom) e área por baixo
  const P = data.map((d, i) => [x(i), y(d.km)]);
  let path = `M${P[0][0]},${P[0][1]}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, Math.min(H - bottom, p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, Math.min(H - bottom, p2[1] - (p3[1] - p1[1]) / 6)];
    path += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  const area = `${path} L${P[P.length - 1][0]},${H - bottom} L${P[0][0]},${H - bottom} Z`;
  // o mês atual ainda não acabou: o último troço fica tracejado
  const lastPartial = data.length > 1 && data[data.length - 1].partial;
  const tail = lastPartial ? `M${P[P.length - 2][0]},${P[P.length - 2][1]} L${P[P.length - 1][0]},${P[P.length - 1][1]}` : '';
  let out = `${yh ? yearMarks(years, step, H - bottom) : ''}<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="var(--lamp)" stop-opacity="0.28"/><stop offset="1" stop-color="var(--lamp)" stop-opacity="0"/></linearGradient></defs>
    <path d="${area}" fill="url(#${gid})"/>
    <path d="${lastPartial ? path.slice(0, path.lastIndexOf(' C')) : path}" fill="none" stroke="var(--lamp)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${tail ? `<path d="${tail}" fill="none" stroke="var(--lamp)" stroke-width="2" stroke-dasharray="3 5" stroke-linecap="round" opacity="0.7"/>` : ''}`;
  data.forEach((d, i) => {
    const top1 = i === best;
    out += `<circle cx="${x(i)}" cy="${y(d.km)}" r="${top1 ? 5.5 : 3.5}" fill="${top1 ? 'var(--lamp)' : 'var(--bg)'}" stroke="var(--lamp)" stroke-width="2"/>`;
    out += `<text x="${x(i)}" y="${y(d.km) - 10}" class="cv${top1 ? ' best' : ''}">${d.km >= 1000 ? U.num(d.km / 1000, 1) + 'k' : U.num(d.km, 0)}</text>`;
    const now = lastPartial && i === data.length - 1;
    out += `<text x="${x(i)}" y="${H - 6}" class="cl">${now ? 'até agora' : U.monthShort(d.key) + (i === 0 && !yh ? ' ' + d.key.slice(2, 4) : '')}</text>`;
  });
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="chart">${out}</svg>`;
}

function kmCard(c) {
  const data = kmByMonth(c);
  if (data.length < 2) return '';
  // (as leituras de km também contam: atualizar no fim do mês deixa esse mês exato)
  const full = data.filter((d) => !d.partial);
  const ref = full.length ? full : data;
  const best = ref.reduce((b, d) => (d.km > b.km ? d : b), ref[0]);
  const avg = ref.reduce((a, d) => a + d.km, 0) / ref.length;
  const y = String(new Date().getFullYear());
  const thisYear = data.filter((d) => d.key.startsWith(y)).reduce((a, d) => a + d.km, 0);
  return `<div class="card chart-card km-card" style="--tint:var(--lamp)"><h4>Quilómetros por mês<span class="legend">km</span></h4>
    ${chartSlot((W) => kmSvg(data, W), data.length)}
    <div class="km-sum">
      <div><small>Mês com mais km</small><b class="cap">${U.monthLabel(best.key)}</b><em>${U.km(best.km)}</em></div>
      <div><small>Média por mês</small><b>${U.km(Math.round(avg))}</b></div>
      <div><small>Em ${y}</small><b>${U.km(thisYear)}</b></div>
    </div>
    <button class="btn small km-upd" data-action="odo" data-id="${c.id}">${icon('gauge')}Atualizar km</button>
  </div>`;
}

function backupBanner() {
  if (loggedIn()) return '';
  const hasData = S.fuel.length + S.maint.length >= 3;
  const last = S.settings.lastBackup;
  const old = !last || (Date.now() - new Date(last).getTime()) / 86400000 > 30;
  if (!hasData || !old) return '';
  return `<button class="card banner" data-action="goto" data-tab="profile">
    ${menuTile('share')}
    <span><b>Protege os teus dados</b><small>Cria conta ou exporta uma cópia de segurança.</small></span>
    ${icon('chevronRight', 'sm muted')}
  </button>`;
}

// Instalação no ecrã principal (iPhone/iPad e Android)
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  render();
});
window.addEventListener('appinstalled', () => { installPrompt = null; render(); });

function installBanner() {
  if (U.isStandalone()) return '';
  if (!U.isIOS() && !U.isAndroid() && !installPrompt) return '';
  return `<button class="card banner" data-action="install">
    ${menuTile('phone')}
    <span><b>Instala a Vitas</b><small>Adiciona ao ecrã principal para a usares como uma app.</small></span>
    ${icon('chevronRight', 'sm muted')}
  </button>`;
}

// ------------------------------------------------------------------
// Ecrãs iniciais (sem barra de separadores)
// ------------------------------------------------------------------
function authFields(login) {
  return `<div class="seg">
      <button type="button" data-mode="signup" class="${login ? '' : 'on'}">Criar conta</button>
      <button type="button" data-mode="login" class="${login ? 'on' : ''}">Entrar</button>
    </div>` +
    group(
      row('Email', `<input type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="nome@email.com">`) +
      row('Password', `<input type="password" name="password" autocomplete="${login ? 'current-password' : 'new-password'}" placeholder="${login ? 'A tua password' : 'Aa, 1 e símbolo, 8+ caracteres'}">`)
    );
}

function viewAuth() {
  const login = ui.authMode === 'login';
  return `<div class="welcome auth">
    <p class="welcome-text">Regista os abastecimentos, as manutenções e os prazos do teu carro. Com conta, os dados ficam guardados e nunca se perdem.</p>
    <form class="card auth-card" id="authForm" novalidate>
      ${authFields(login)}
      <button type="submit" class="btn primary wide">${login ? 'Entrar' : 'Criar conta'}</button>
      ${login ? `<button type="button" class="btn ghost wide" data-forgot>Esqueci-me da password</button>` : ''}
    </form>
    <button class="btn ghost wide" data-action="guest">Continuar sem conta</button>
    <p class="foot">Sem conta, os dados ficam só neste aparelho.<br>Ao criar conta aceitas a <a href="privacidade.html" target="_blank" rel="noopener">política de privacidade</a>.</p>
  </div>`;
}

function viewLoading() {
  return `<div class="welcome"><div class="spinner"></div><p class="welcome-text">A carregar os teus dados…</p></div>`;
}

function viewFirstCar() {
  return `<div class="welcome">
    <img src="icons/icon-192.png" alt="" class="welcome-img">
    <h2 class="welcome-h">Vamos começar</h2>
    <p class="welcome-text">Adiciona o teu carro para começares a registar consumos, manutenções e prazos.</p>
    <button class="btn primary wide" data-action="add-car">${icon('plus')}Adicionar carro</button>
    ${loggedIn()
      ? `<p class="foot">Sessão iniciada como ${U.esc(sync.state.user.email)}<br><button class="btn ghost small" data-action="logout">Terminar sessão</button></p>`
      : `<button class="btn plain wide" data-action="import">${icon('download')}Restaurar cópia de segurança</button>
         <button class="btn ghost wide" data-action="unguest">Prefiro criar conta</button>`}
  </div>`;
}

// ------------------------------------------------------------------
// Separador: Carro
// ------------------------------------------------------------------
// Imagem do carro: a foto da pessoa, ou um convite para escolher uma
function carStage(c) {
  const p = safePhoto(c.photo);
  if (p) return `<div class="stage is-photo"><button class="stage-photo" data-action="car-photo" data-id="${c.id}" aria-label="Mudar foto do carro"><img src="${p}" alt=""></button>
      <button class="cam" data-action="car-photo" data-id="${c.id}" aria-label="Mudar foto do carro">${icon('camera')}</button></div>`;
  return `<button class="stage is-empty card" data-action="car-photo" data-id="${c.id}">${icon('car')}<b>Põe o teu carro aqui</b><small>Toca para escolher uma foto</small></button>`;
}

// ---------- Mostrador do consumo ----------
// Verde, amarelo e vermelho usam os mesmos limites da avaliação do consumo
// (consRating): até +12% do esperado é normal, até +30% um pouco alto.
function consScale(c, elec) {
  const e = expectedCons(c, elec);
  return { lo: Math.floor(e * 0.6), hi: Math.ceil(e * 1.6), good: e * 1.12, warn: e * 1.3 };
}
function gaugeSvg(c, st, elec, { r, w, from, to, knob, ends = false }) {
  const sc = consScale(c, elec);
  const pad = w / 2 + knob + 3;
  const cx = r + pad, cy = r + pad;
  const pt = (a, q = r) => [cx + q * Math.cos((a * Math.PI) / 180), cy + q * Math.sin((a * Math.PI) / 180)].map((v) => v.toFixed(1)).join(' ');
  const ang = (v) => from + (to - from) * Math.max(0, Math.min(1, (v - sc.lo) / (sc.hi - sc.lo)));
  const arc = (a, b, color) => `<path d="M${pt(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pt(b)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
  const gap = ((w * 0.62) / r) * (180 / Math.PI);
  const known = st.avg != null;
  const rated = known && !st.estimated;
  const body = rated
    ? arc(from, ang(sc.good) - gap, 'var(--good)') + arc(ang(sc.good) + gap, ang(sc.warn) - gap, 'var(--warn)') + arc(ang(sc.warn) + gap, to, 'var(--bad)')
    : arc(from, to, 'rgba(255,255,255,.2)');
  const dot = known ? `<g class="needle" style="--turn:${(from - ang(st.avg)).toFixed(1)}deg;transform-origin:${cx}px ${cy}px"><circle cx="${pt(ang(st.avg)).split(' ')[0]}" cy="${pt(ang(st.avg)).split(' ')[1]}" r="${knob}" fill="#fff" stroke="var(--ink)" stroke-width="${Math.max(3, knob / 3)}"/></g>` : '';
  const low = cy + r * Math.sin((from * Math.PI) / 180);
  const H = low + pad + (ends ? 18 : 0);
  const lab = (a, t) => `<text x="${pt(a).split(' ')[0]}" y="${(low + w / 2 + 20).toFixed(1)}" class="gl">${t}</text>`;
  return `<svg class="gauge" viewBox="0 0 ${(2 * cx).toFixed(1)} ${H.toFixed(1)}" aria-hidden="true">${body}${dot}${ends && rated ? lab(from, sc.lo) + lab(to, sc.hi) : ''}</svg>`;
}
// Cor de um valor face à média do próprio carro
const vsAvg = (v, avg) => (v <= avg * 1.03 ? 'var(--good)' : v <= avg * 1.1 ? 'var(--warn)' : 'var(--bad)');

function consTile(c, stF, stE) {
  const go = 'data-action="goto" data-tab="fuel"';
  if (usesFuel(c) && usesElec(c)) {
    const line = (st, u, col) => `<span class="cons-line" style="--c:${col}"><b>${st.avg == null ? '—' : (st.estimated ? '≈ ' : '') + U.num(st.avg, 1)}</b>${u}</span>`;
    return `<button class="card stat tap" ${go}><small>Consumo médio</small>${line(stF, 'L/100 km', 'var(--fuel)')}${line(stE, 'kWh/100 km', 'var(--elec)')}</button>`;
  }
  const elec = usesElec(c);
  const st = elec ? stE : stF;
  let txt = 'Consumo médio', cls = '';
  if (st.avg != null && st.estimated) txt = 'Estimativa';
  else if (st.avg != null) {
    const sc = consScale(c, elec), e = expectedCons(c, elec);
    [txt, cls] = st.avg <= e * 0.9 ? ['Bom consumo', 'good'] : st.avg <= sc.good ? ['Consumo normal', 'good'] : st.avg <= sc.warn ? ['Um pouco alto', 'warn'] : ['Consumo alto', 'bad'];
  }
  return `<button class="card stat tap cons-tile" style="--tint:var(--${cls || 'fuel'})" ${go} aria-label="Consumo médio: ${st.avg == null ? 'ainda sem valor' : `${U.num(st.avg, 1)} ${elec ? 'kWh' : 'L'} aos 100, ${txt.toLowerCase()}`}">
      <span class="dial">${gaugeSvg(c, st, elec, { r: 48, w: 8, from: 150, to: 390, knob: 8 })}<span><b>${st.avg == null ? '—' : (st.estimated ? '<i>≈</i>' : '') + U.num(st.avg, 1)}</b><small>${elec ? 'kWh' : 'L'}/100 km</small></span></span>
      <em class="${cls}">${txt}</em></button>`;
}
// O prazo mais próximo, na cor do estado
function nextRemTile(c) {
  const r = activeReminders().filter((x) => x.carId === c.id).sort((a, b) => effDate(a).localeCompare(effDate(b)))[0];
  if (!r) return `<button class="card stat tap" data-action="goto" data-tab="rem"><small>Prazos<i>${icon('bell')}</i></small><b>—</b><em>Sem lembretes</em></button>`;
  const st = remStatus(r);
  const t = REM_TYPES[r.type] || REM_TYPES.outro;
  return `<button class="card stat tap solid ${st.cls}" data-action="edit-rem" data-id="${r.id}"><small>${U.esc(remTitle(r))}<i>${icon(t.icon)}</i></small><b>${st.pill.replace(/^Falta(m)? /, '')}</b><em>${st.sub}</em></button>`;
}
// De que é feito o custo do carro
function costParts(c) {
  return [
    { label: 'Combustível', v: sum(liquidOf(c.id), 'total'), color: 'var(--fuel)' },
    { label: 'Eletricidade', v: sum(elecOf(c.id), 'total'), color: 'var(--elec)' },
    { label: 'Manutenção', v: sum(maintOf(c.id), 'cost'), color: 'var(--maint)' },
    { label: 'Outras', v: sum(expOf(c.id), 'amount'), color: 'var(--other)' }
  ].filter((x) => x.v > 0);
}
const splitBar = (parts) => (parts.length ? `<span class="split-bar" aria-hidden="true">${parts.map((x) => `<i style="flex:${x.v};background:${x.color}"></i>`).join('')}</span>` : '');

function viewCar(c) {
  const fuel = fuelOf(c.id);
  const maint = maintOf(c.id);
  const stF = U.fuelStats(liquidOf(c.id));
  const stE = U.elecStats(elecOf(c.id), c.battery);
  const fuelT = sum(fuel, 'total');
  const maintT = sum(maint, 'cost') + sum(expOf(c.id), 'amount');
  const kmNow = currentKm(c);
  const kms = [...fuel.map((f) => +f.km), ...maint.map((m) => +m.km)].filter(Boolean);
  const dist = kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0;
  const perKm = dist > 0 ? (fuelT + maintT) / dist : null;

  const extraTypes = ['oleo', 'pneus', 'correia'].filter((t) => activeReminders().some((x) => x.carId === c.id && x.type === t));
  const deadlines = ['inspecao', ...(isEV(c) ? [] : ['iuc']), 'seguro', 'revisao', ...extraTypes].map((type) => { // elétricos: isentos de IUC
    const t = REM_TYPES[type];
    const r = activeReminders().filter((x) => x.carId === c.id && x.type === type).sort((a, b) => effDate(a).localeCompare(effDate(b)))[0];
    if (!r)
      return `<button class="item" data-action="add-rem" data-type="${type}">${tile(t.icon, t.color)}
        <span class="item-main"><b>${t.label}</b><small>Sem data definida</small></span><em class="pill">Definir</em></button>`;
    const st = remStatus(r);
    return `<button class="item" data-action="edit-rem" data-id="${r.id}">${tile(t.icon, t.color)}
      <span class="item-main"><b>${U.esc(remTitle(r))}</b><small>${st.sub}</small></span>
      <em class="pill ${st.cls}">${st.pill}</em></button>`;
  }).join('');

  const kv = (label, value) => (value == null || value === '' ? '' : `<div class="kv"><span>${label}</span><b>${value}</b></div>`);
  const details = [
    kv('Marca', U.esc(c.brand)),
    kv('Modelo', U.esc(c.model)),
    kv('Versão', U.esc(c.version)),
    kv('Ano', c.year ? U.esc(c.year) : ''),
    kv('1.ª matrícula', c.firstReg ? (c.firstRegNoDay ? `${MESES_NOME[+c.firstReg.slice(5, 7) - 1]} de ${c.firstReg.slice(0, 4)}` : U.dateLong(c.firstReg)) : ''),
    kv(usesElec(c) ? 'Energia' : 'Combustível', U.esc(isEV(c) ? 'Eletricidade' : c.fuel)),
    kv('Depósito', c.tank && usesFuel(c) ? `${U.num(c.tank, 0)} L` : ''),
    kv('Bateria', c.battery && usesElec(c) ? `${U.num(c.battery, 1)} kWh` : ''),
    kv('Autonomia', c.range && usesElec(c) ? `${U.num(c.range, 0)} km` : ''),
    kv('Cilindrada', c.cc ? `${U.num(c.cc, 0)} cm³` : ''),
    kv('Potência', c.hp ? `${U.num(c.hp, 0)} cv` : ''),
    kv('Binário', c.torque ? `${U.num(c.torque, 0)} Nm` : ''),
    kv('Caixa', GEARBOX[c.gearbox] && c.gearbox ? GEARBOX[c.gearbox] : ''),
    kv('Tração', DRIVE[c.drive] && c.drive ? DRIVE[c.drive] : ''),
    kv('Portas', c.doors),
    kv('Lugares', c.seats),
    kv('Peso', c.weight ? `${U.num(c.weight, 0)} kg` : ''),
    kv('Pneus', U.esc(c.tyres)),
    kv('Óleo do motor', U.esc(c.oil)),
    kv('Emissões CO₂', c.co2 ? `${U.num(c.co2, 0)} g/km` : ''),
    kv('Norma Euro', U.esc(c.euro)),
    kv('Categoria', c.category === 'mercadorias' ? CATEGORIES.mercadorias : ''),
    kv('Cor', U.esc(c.color)),
    kv('N.º de quadro', c.vin ? `<span class="mono">${U.esc(c.vin)}</span>` : '')
  ].join('');

  const insR = activeReminders().find((x) => x.carId === c.id && x.auto === 'seguro');
  const insDate = insR?.dueDate || c.insuranceDate;
  const hasIns = c.insurer || c.policy || insDate || c.insuranceCost != null;
  const insurance = hasIns
    ? `<div class="card kvs"><h4>Seguro</h4>
        ${kv('Seguradora', U.esc(c.insurer))}
        ${kv('N.º de apólice', c.policy ? `<span class="mono">${U.esc(c.policy)}</span>` : '')}
        ${kv('Próximo pagamento', insDate ? U.dateLong(insDate) : '')}
        ${kv('Pagamento', [INS_PAY[c.insurancePay], c.insuranceCost != null ? U.eur(c.insuranceCost) : ''].filter(Boolean).join(' · '))}
      </div>`
    : ''; // sem dados: o seguro já aparece nos Prazos, com o botão Definir

  const lastFuel = [...fuel].sort(byDateDesc)[0];
  const lastMaint = [...maint].sort(byDateDesc)[0];
  const activity = (lastFuel || lastMaint) ? `<h4 class="section">Última atividade</h4>
    <div class="card list">
      ${lastFuel ? energyRow(lastFuel, lastFuel.kind === 'elec' ? stE : stF) : ''}
      ${lastMaint ? `<button class="item" data-action="edit-maint" data-id="${lastMaint.id}">${tile((MAINT_CATS[lastMaint.category] || MAINT_CATS.outro).icon, (MAINT_CATS[lastMaint.category] || MAINT_CATS.outro).color)}
        <span class="item-main"><b>${U.esc(lastMaint.desc || MAINT_CATS[lastMaint.category]?.label || 'Manutenção')}</b><small>${U.dateShort(lastMaint.date)}</small></span>
        <span class="item-side"><b>${U.eur(lastMaint.cost)}</b></span></button>` : ''}
    </div>` : '';

  const a = `${newsBanner()}${recapBanner()}${installBanner()}${backupBanner()}
    <div class="car-top">
      <div class="car-left">
        <div class="car-id"><span>${U.esc([c.version, c.year].filter(Boolean).join(', '))}</span>${plate(c.plate, c.firstReg)}</div>
        ${plateNeedsDate(c) ? `<button class="plate-hint" data-action="edit-car" data-id="${c.id}">Põe o mês da 1.ª matrícula para veres o ano e o mês na matrícula</button>` : ''}
        ${safePhoto(c.photo) && !c.photoThumb && !isMemberCar(c) ? `<button class="plate-hint" data-action="car-photo" data-id="${c.id}">A foto foi guardada em baixa qualidade numa versão antiga: toca aqui para a escolher de novo</button>` : ''}
        ${carStage(c)}
        ${heroFacts(c)}
      </div>
      <div class="car-right">
        <div class="grid tiles">
          ${consTile(c, stF, stE)}
          ${nextRemTile(c)}
          <button class="card stat tap" style="--tint:var(--lamp)" data-action="odo" data-id="${c.id}"><small>Quilómetros<i class="km">${icon('gauge')}</i></small><b>${kmNow ? U.km(kmNow) : '—'}</b><em class="km">Atualizar</em></button>
          <div class="card stat" style="--tint:var(--fuel)"><small>Gastos<i style="--c:var(--fuel)">${icon('euro')}</i></small><b>${U.eur(fuelT + maintT)}</b><em>${perKm == null ? 'Sem custo por km ainda' : `${U.num(perKm, 2)} € por km`}</em>${splitBar(costParts(c))}</div>
        </div>
        ${monthlyCard(c, ['fuel', 'elec', 'maint', 'exp'], 'Quanto o carro custa por mês')}
      </div>
    </div>
    ${kmCard(c)}
    <h4 class="section">Prazos</h4>
    <div class="card list">${deadlines}</div>
    ${shareRow(c)}
    <div class="card list"><button class="item" data-action="report" data-id="${c.id}">${menuTile('print')}
      <span class="item-main"><b>Relatório para venda</b><small class="wrap">PDF com o histórico do carro, para mostrar a quem o compra.</small></span>${icon('chevronRight', 'sm muted')}</button></div>`;

  const b = `<h4 class="section first">Detalhes</h4>
    <div class="card kvs">${details || '<p class="muted small">Ainda sem detalhes.</p>'}
      <button class="btn small ghost" data-action="edit-car" data-id="${c.id}">Editar detalhes</button>
    </div>
    ${insurance}
    ${activity}`;

  return split(a, b);
}

// ------------------------------------------------------------------
// Separador: Consumos
// ------------------------------------------------------------------
// Postos: quantas vezes, quanto gastaste e preço médio face à média geral
function stationsCard(list) {
  const byS = {};
  for (const f of list) {
    const name = (f.station || '').trim();
    if (!name || !f.liters) continue;
    const k = name.toLowerCase();
    (byS[k] ||= { name, n: 0, liters: 0, total: 0 });
    byS[k].n++; byS[k].liters += +f.liters; byS[k].total += +f.total || 0;
  }
  const rows = Object.values(byS).filter((x) => x.liters > 0);
  if (rows.length < 2) return '';
  const allL = sum(rows, 'liters'), allT = sum(rows, 'total');
  const avg = allT / allL;
  rows.sort((a, b) => b.n - a.n || b.total - a.total);
  return `<div class="card stations" style="--tint:var(--other)"><h4>Postos <span>preço médio</span></h4>
    ${rows.slice(0, 6).map((x) => {
      const p = x.total / x.liters;
      const d = p - avg;
      const cls = Math.abs(d) < 0.005 ? 'gray' : d < 0 ? 'green' : 'red';
      return `<div class="st-row"><span><b>${U.esc(x.name)}</b><small>${x.n} ${x.n === 1 ? 'vez' : 'vezes'} · ${U.eur(x.total)}</small></span>
        <span class="st-side"><b>${U.num(p, 3)} €/L</b><em class="pill ${cls}">${d >= 0 ? '+' : '−'}${U.num(Math.abs(d), 3)}</em></span></div>`;
    }).join('')}
    <p class="hint wide">Comparado com o teu preço médio (${U.num(avg, 3)} €/L). Verde = mais barato.</p>
  </div>`;
}

// Previsão: ao ritmo dos últimos 3 meses, quanto vais gastar este mês e este ano
function forecastCard(c) {
  const items = [...fuelOf(c.id).map((f) => ({ d: f.date, v: +f.total || 0 })), ...maintOf(c.id).map((m) => ({ d: m.date, v: +m.cost || 0 })), ...expOf(c.id).map((e) => ({ d: e.date, v: +e.amount || 0 }))];
  const fuelItems = fuelOf(c.id).map((f) => ({ d: f.date, v: +f.total || 0 }));
  if (fuelItems.length < 3) return '';
  const now = new Date();
  const from = U.toISO(new Date(now.getTime() - 90 * 86400000));
  const first = fuelItems.map((x) => x.d).sort()[0];
  const span = Math.max(30, Math.min(90, (now - U.fromISO(first)) / 86400000));
  const perDay = sum(fuelItems.filter((x) => x.d >= from), 'v') / span;
  if (!perDay) return '';
  const y = now.getFullYear(), m = now.getMonth();
  const dim = new Date(y, m + 1, 0).getDate();
  const month = U.todayISO().slice(0, 7);
  const spentM = sum(fuelItems.filter((x) => x.d.startsWith(month)), 'v');
  const leftM = dim - now.getDate();
  const spentY = sum(items.filter((x) => x.d.startsWith(String(y))), 'v');
  const leftY = (new Date(y, 11, 31) - now) / 86400000;
  return `<div class="card forecast" style="--tint:#E2B25E"><h4>Previsão <span>ao ritmo dos últimos meses</span></h4>
    <div class="fc"><div><small>Combustível este mês</small><b>≈ ${U.eur(spentM + perDay * leftM)}</b></div>
    <div><small>Por mês</small><b>≈ ${U.eur(perDay * 30.4)}</b></div>
    <div><small>Carro em ${y}</small><b>≈ ${U.eur(spentY + perDay * leftY)}</b></div></div>
  </div>`;
}

// Gastos por mês, em barras empilhadas. kinds: que tipos de gasto entram.
//  Consumos -> só combustível/eletricidade; Manutenção -> manutenção + outras;
//  Carro -> tudo (o custo total do carro, mês a mês)
function monthlyCard(c, kinds, title) {
  const srcs = {
    fuel: usesFuel(c) && { arr: liquidOf(c.id), f: 'total', color: 'var(--fuel)', label: 'Combustível' },
    elec: usesElec(c) && { arr: elecOf(c.id), f: 'total', color: 'var(--elec)', label: 'Eletricidade' },
    maint: { arr: maintOf(c.id), f: 'cost', color: 'var(--maint)', label: 'Manutenção' },
    exp: { arr: expOf(c.id), f: 'amount', color: EXP_COLOR, label: 'Outras' }
  };
  const used = kinds.map((k) => srcs[k]).filter((x) => x && x.arr.length);
  if (!used.length) return '';
  // Todos os meses desde o primeiro registo (mínimo 6), para deslizar para trás
  const firstDate = used.flatMap((x) => x.arr.map((r) => r.date)).sort()[0] || U.todayISO();
  const months = [];
  const now = new Date();
  const f0 = U.fromISO(firstDate);
  let mStart = new Date(f0.getFullYear(), f0.getMonth(), 1);
  const minStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  if (mStart > minStart) mStart = minStart;
  for (let m = mStart; m <= now; m = new Date(m.getFullYear(), m.getMonth() + 1, 1))
    months.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`);
  const sumMonth = (arr, key, field) => sum(arr.filter((x) => x.date.startsWith(key)), field);
  const monthly = months.map((k) => ({
    label: U.monthShort(k),
    year: k.slice(0, 4),
    parts: used.map((x) => ({ v: sumMonth(x.arr, k, x.f), color: x.color }))
  }));
  const legend = used.length > 1 ? used.map((x) => `<i style="background:${x.color}"></i>${x.label}`).join(' ') : '';
  return `<div class="card chart-card" style="--tint:var(--${kinds.includes('fuel') || kinds.includes('elec') ? (usesFuel(c) ? 'fuel' : 'elec') : 'maint'})"><h4>${title}
    <span class="legend">${legend}</span></h4>
    ${chartSlot((W) => barsSvg(monthly, W, { fmt: (v) => U.num(v, 0) }), monthly.length)}
  </div>`;
}

// É um bom consumo? Compara com o que é normal para um carro assim
// (cilindrada, combustível, idade, tração e caixa). É uma referência aproximada.
function expectedCons(c, elec) {
  if (elec) return 14 + Math.max(-2, Math.min(6, ((+c.weight || 1700) - 1600) / 250));
  const L = +c.cc > 0 ? c.cc / 1000 : null;
  const fuel = c.fuel || '';
  const diesel = /gasóleo/i.test(fuel);
  let e = L ? (diesel ? 2.6 + 1.6 * L : 3.0 + 2.2 * L) : (diesel ? 5.5 : 6.8);
  if (/gpl/i.test(fuel)) e *= 1.2;
  if (/plug-in/i.test(fuel)) e *= 0.75;
  const y = +c.year;
  if (y && y < 2000) e *= 1.25; else if (y && y < 2010) e *= 1.1; else if (y && y < 2016) e *= 1.04;
  if (c.drive === 'awd') e *= 1.08;
  if (c.gearbox === 'auto' && (!y || y < 2015)) e *= 1.05;
  return e;
}
function consRating(c, avg, elec) {
  if (!avg) return '';
  const exp = expectedCons(c, elec);
  const r = avg / exp;
  const [txt, cls] = r <= 0.9 ? ['Bom consumo', 'green'] : r <= 1.12 ? ['Consumo normal', 'green'] : r <= 1.3 ? ['Um pouco alto', 'orange'] : ['Consumo alto', 'red'];
  const what = elec ? 'para um elétrico' : `para ${/gasóleo/i.test(c.fuel || '') ? 'um gasóleo' : /gpl/i.test(c.fuel || '') ? 'um GPL' : 'um gasolina'}${+c.cc ? ' ' + U.num(c.cc / 1000, 1) : ''}${+c.year ? ' de ' + c.year : ''}`;
  return `<div class="cons-rate"><em class="pill ${cls}">${txt}</em><small>Normal ${what}: ≈ ${U.num(exp, 1)}</small></div>`;
}

function viewFuel(c) {
  const modes = [];
  if (usesFuel(c)) modes.push('fuel');
  if (usesElec(c)) modes.push('elec');
  const mode = modes.includes(ui.energy) ? ui.energy : modes[0];
  const all = fuelOf(c.id);
  if (!all.length) {
    if (isEV(c))
      return backupBanner() + emptyState('bolt', 'Ainda sem carregamentos',
        'Toca em + para registar o primeiro. Com a percentagem da bateria (de X% a Y%) o consumo fica mais exato.',
        'add-charge', 'Registar carregamento');
    return backupBanner() + emptyState('fuel', 'Ainda sem abastecimentos',
      'Toca em + para registar o primeiro. Sempre que encheres até cima, ativa “Atestei”: é assim que o consumo fica certo.',
      'add-fuel', 'Registar abastecimento');
  }

  const elec = mode === 'elec';
  const list = elec ? elecOf(c.id) : liquidOf(c.id);
  const st = elec ? U.elecStats(list, c.battery) : U.fuelStats(list);
  const fuelSt = U.fuelStats(liquidOf(c.id));
  const elecSt = U.elecStats(elecOf(c.id), c.battery);
  const unit = elec ? 'kWh' : 'L';
  const month = U.todayISO().slice(0, 7);
  const monthSpent = sum(list.filter((f) => f.date.startsWith(month)), 'total');
  // Autonomia com um depósito cheio (ou bateria cheia), pelo consumo médio
  const cap = elec ? +c.battery : +c.tank;
  const autonomy = st.avg && cap ? (cap / st.avg) * 100 : null;

  const color = elec ? 'var(--elec)' : 'var(--fuel)';
  const series = st.series.map((p) => ({
    label: `${U.fromISO(p.date).getDate()}/${U.fromISO(p.date).getMonth() + 1}`,
    year: p.date.slice(0, 4),
    parts: [{ v: p.v, color: st.avg && !st.estimated ? vsAvg(p.v, st.avg) : color }]
  }));

  // Lista: todos os registos do carro (abastecimentos e carregamentos)
  const groups = {};
  [...all].sort(byDateDesc).forEach((f) => (groups[f.date.slice(0, 7)] ||= []).push(f));
  const rows = Object.entries(groups).map(([k, items], gi) => `
    <h4 class="section ${gi === 0 ? 'first' : ''}">${U.monthLabel(k)}<span>${U.eur(sum(items, 'total'))}</span></h4>
    <div class="card list">${items.map((f) => energyRow(f, f.kind === 'elec' ? elecSt : fuelSt)).join('')}</div>`).join('');

  const hint = st.avg == null && st.waitFull && !elec
    ? `<p class="hint">Primeiro atesto feito a ${U.dateShort(st.waitFull)}. O consumo real aparece no próximo atesto (enche até o bocal disparar e marca “Atestei”).</p>`
    : st.avg == null
    ? `<p class="hint">${elec ? 'Regista mais um carregamento para ver o consumo.' : 'Regista mais um abastecimento para ver o consumo.'}</p>`
    : st.estimated ? `<p class="hint">Estimativa desde ${U.dateShort(st.estFrom)}. Só é fiável se registaste todos os ${elec ? 'carregamentos' : 'abastecimentos'} desde aí. Fica exata a partir de dois ${elec ? 'carregamentos até ao nível habitual' : 'atestos'}.</p>`
    : st.method === 'soc' ? '<p class="hint">Calculado pela percentagem da bateria.</p>' : '';

  const segCtl = modes.length > 1 ? `<div class="seg seg-top">
      <button type="button" data-action="energy" data-mode="fuel" class="${mode === 'fuel' ? 'on' : ''}">${icon('fuel', 'sm')} Combustível</button>
      <button type="button" data-action="energy" data-mode="elec" class="${mode === 'elec' ? 'on' : ''}">${icon('bolt', 'sm')} Eletricidade</button>
    </div>` : '';

  const a = `${backupBanner()}${segCtl}
  <div class="cons-hero">
    <div class="dial big">${gaugeSvg(c, st, elec, { r: 146, w: 13, from: 200, to: 340, knob: 13, ends: true })}
      <span><b>${st.estimated ? '<i>≈</i>' : ''}${U.num(st.avg, 1)}</b><small>${unit}/100 km em média</small></span></div>
    ${st.estimated ? '' : consRating(c, st.avg, elec)}
    ${hint}
    <div class="cons-side">
      <span style="--c:${st.last && st.avg && !st.estimated ? vsAvg(st.last, st.avg) : color}">${icon('drop')}<b>${U.num(st.last, 1)}</b>último</span>
      <span style="--c:#E2B25E">${icon('euro')}<b>${U.num(st.avgCost, 2)}</b>aos 100 km</span>
      ${autonomy ? `<span style="--c:var(--other)">${icon('road')}<b>≈ ${U.num(autonomy, 0)} km</b>autonomia</span>` : ''}
    </div>
  </div>
  <div class="grid">
    <div class="card stat" style="--tint:#E2B25E"><small>Este mês<i style="--c:#E2B25E">${icon('calendar')}</i></small><b>${U.eur(monthSpent)}</b></div>
    <div class="card stat" style="--tint:var(--good)"><small>Total gasto<i style="--c:var(--good)">${icon('euro')}</i></small><b>${U.eur(st.totalSpent)}</b></div>
    <div class="card stat" style="--tint:${color}"><small>Preço médio<i style="--c:${color}">${icon(elec ? 'bolt' : 'fuel')}</i></small><b>${U.num(st.avgPrice, elec ? 3 : 3)} €/${unit}</b></div>
    <div class="card stat" style="--tint:var(--other)"><small>${elec ? 'Energia carregada' : 'Km registados'}<i style="--c:var(--other)">${icon(elec ? 'battery' : 'road')}</i></small><b>${elec ? U.num(st.totalLiters, 0) + ' kWh' : U.km(st.distance)}</b></div>
  </div>
  ${series.length >= 2 ? `<div class="card chart-card" style="--tint:var(--good)"><h4>Consumo por ${elec ? 'carregamento' : 'atesto'} <span>${unit}/100 km</span></h4>
    ${chartSlot((W) => barsSvg(series, W, { avg: st.estimated ? null : st.avg }), series.length)}</div>` : ''}
  ${priceCard(list, elec)}
  ${forecastCard(c)}
  ${elec ? '' : stationsCard(list)}
  ${monthlyCard(c, ['fuel', 'elec'], `Gasto mensal em ${isEV(c) ? 'eletricidade' : usesElec(c) ? 'combustível e eletricidade' : 'combustível'}`)}`;
  return split(a, rows);
}

// Evolução do preço por litro (ou por kWh)
// Cada tipo (ex.: Gasóleo e Gasóleo aditivado) tem a sua linha, porque são
// produtos diferentes. Os botões por cima deixam ver um tipo de cada vez,
// e por baixo mostra-se quanto mais custa, em média, o aditivado.
function priceCard(list, elec) {
  const pts = [...list].filter((f) => f.pricePerL > 0).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km);
  if (pts.length < 2) return '';
  const keyOf = (f) => (elec ? CHARGE_TYPES[f.chargeType] || 'Outro' : f.fuelType || 'Combustível');
  const keys = [...new Set(pts.map(keyOf))];
  const colorOf = (k) => LINE_COLORS[keys.indexOf(k) % LINE_COLORS.length];
  const fKey = elec ? 'priceElec' : 'priceFuel';
  const sel = keys.includes(ui[fKey]) ? ui[fKey] : 'all';
  const shown = sel === 'all' ? pts : pts.filter((f) => keyOf(f) === sel);
  const points = shown.map((f) => ({
    label: `${U.fromISO(f.date).getDate()}/${U.fromISO(f.date).getMonth() + 1}`,
    year: f.date.slice(0, 4),
    key: keyOf(f),
    v: +f.pricePerL
  }));
  const chips = keys.length > 1 ? `<div class="chips">
      <button type="button" class="chip-btn ${sel === 'all' ? 'on' : ''}" data-action="price-key" data-mode="${fKey}" data-key="all">Todos</button>
      ${keys.map((k) => `<button type="button" class="chip-btn ${sel === k ? 'on' : ''}" data-action="price-key" data-mode="${fKey}" data-key="${U.esc(k)}"><i style="background:${colorOf(k)}"></i>${U.esc(k)}</button>`).join('')}
    </div>` : '';

  // Diferença média entre a versão aditivada e a normal do mesmo combustível
  let note = '';
  if (!elec) {
    const avgOf = (k) => { const a = pts.filter((f) => keyOf(f) === k); return a.length ? a.reduce((s2, f) => s2 + +f.pricePerL, 0) / a.length : null; };
    const pairs = keys.filter((k) => /aditivad/i.test(k)).map((k) => [k, k.replace(/ aditivad[oa]/i, '')]).filter(([, base]) => keys.includes(base));
    note = pairs.map(([k, base]) => {
      const a = avgOf(k), b = avgOf(base);
      const diff = a - b;
      return `<p class="chart-note"><i style="background:${colorOf(k)}"></i>${U.esc(k)}: <b>${diff >= 0 ? '+' : '−'}${U.num(Math.abs(diff), 3)} €/L</b> em média face ao ${U.esc(base.toLowerCase())} (${diff >= 0 ? '+' : '−'}${U.num(Math.abs(diff / b) * 100, 0)}%)</p>`;
    }).join('');
  }
  const unit = `<span>€/${elec ? 'kWh' : 'L'}</span>`;
  return `<div class="card chart-card" style="--tint:var(--${elec ? 'elec' : 'fuel'})"><h4>Preço ${elec ? 'da eletricidade' : 'do combustível'} ${unit}</h4>
    ${chips}
    ${points.length ? chartSlot((W) => linesSvg(points, sel === 'all' ? keys : [sel], W, { colorOf }), points.length, 54) : ''}
    ${note}</div>`;
}

// Linha da lista de consumos (abastecimento ou carregamento)
function energyRow(f, st) {
  const seg = st.seg.get(f.id);
  if (f.kind === 'elec') {
    const soc = f.socFrom != null && f.socTo != null ? ` · ${U.num(f.socFrom, 0)}% → ${U.num(f.socTo, 0)}%` : '';
    return `<button class="item" data-action="edit-fuel" data-id="${f.id}">
      ${tile('bolt', 'var(--elec)')}
      <span class="item-main">
        <b>${U.esc(f.station || CHARGE_TYPES[f.chargeType] || 'Carregamento')}</b>
        <small>${U.dateShort(f.date)} · ${U.km(f.km)}${soc}</small>
        <small>${U.num(f.liters, 1)} kWh${f.total ? ` × ${U.num(f.pricePerL, 3)} €/kWh` : ''}</small>
      </span>
      <span class="item-side">
        <b>${f.total ? U.eur(f.total) : 'Grátis'}</b>
        ${seg ? `<em class="pill">${U.num(seg.l100, 1)} kWh/100</em>` : ''}
      </span>
    </button>`;
  }
  return `<button class="item" data-action="edit-fuel" data-id="${f.id}">
    ${tile('fuel', 'var(--fuel)')}
    <span class="item-main">
      <b>${U.esc(f.station || 'Abastecimento')}</b>
      <small>${U.dateShort(f.date)} · ${U.km(f.km)}${f.full ? ' · atesto' : ''}${f.missed ? ' · anterior em falta' : ''}</small>
      <small>${U.num(f.liters, 2)} L × ${U.num(f.pricePerL, 3)} €/L${/aditivad/i.test(f.fuelType || '') ? ' · aditivado' : ''}</small>
      ${f.discount ? `<small class="disc">−${U.eur(f.discount)} ${f.discWhere === 'cartao' ? 'em cartão' : 'de desconto'}</small>` : ''}
    </span>
    <span class="item-side">
      <b>${U.eur(f.total)}</b>
      ${seg ? `<em class="pill">${U.num(seg.l100, 1)} L/100</em>` : f.full ? '' : '<em class="pill gray" title="Os litros contam no próximo atesto">parcial</em>'}
    </span>
  </button>`;
}

// ------------------------------------------------------------------
// Separador: Manutenção
// ------------------------------------------------------------------
function viewMaint(c) {
  const list = maintOf(c.id);
  const exps = expOf(c.id);
  if (!list.length && !exps.length)
    return emptyState('wrench', 'Sem manutenções registadas',
      'Regista revisões, pneus, reparações e outros custos para saberes quanto o carro te custa.',
      'add-maint', 'Registar manutenção');

  const year = String(new Date().getFullYear());
  const total = sum(list, 'cost');
  const expT = sum(exps, 'amount');
  const thisYear = sum(list.filter((m) => m.date.startsWith(year)), 'cost') + sum(exps.filter((e) => e.date.startsWith(year)), 'amount');
  const fuelTotal = sum(fuelOf(c.id), 'total');
  const byCat = [
    ...Object.entries(MAINT_CATS).map(([k, v]) => ({ k, ...v, sum: sum(list.filter((m) => m.category === k), 'cost') })),
    ...Object.entries(EXP_CATS).map(([k, v]) => ({ k, ...v, sum: sum(exps.filter((e) => e.category === k), 'amount') }))
  ]
    .filter((x) => x.sum > 0)
    .sort((a, b) => b.sum - a.sum);
  const maxCat = Math.max(...byCat.map((x) => x.sum), 1);

  const groups = {};
  const all = [...list, ...exps.map((e) => ({ ...e, isExp: true, cost: e.amount }))];
  all.sort(byDateDesc).forEach((m) => (groups[m.date.slice(0, 4)] ||= []).push(m));
  const rows = Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0])).map(([y, items], gi) => `
    <h4 class="section ${gi === 0 ? 'first' : ''}">${y}<span>${U.eur(sum(items, 'cost'))}</span></h4>
    <div class="card list">${items.map((m) => {
      if (m.isExp) {
        const ec = EXP_CATS[m.category] || EXP_CATS.outro;
        return `<button class="item" data-action="edit-exp" data-id="${m.id}">
          ${tile(ec.icon, ec.color)}
          <span class="item-main"><b>${U.esc(m.desc || ec.label)}</b><small>${U.dateShort(m.date)} · ${ec.label}</small></span>
          <span class="item-side"><b>${U.eur(m.amount)}</b></span>
        </button>`;
      }
      const cat = MAINT_CATS[m.category] || MAINT_CATS.outro;
      return `<button class="item" data-action="edit-maint" data-id="${m.id}">
        ${tile(cat.icon, cat.color)}
        <span class="item-main">
          <b>${U.esc(m.desc || cat.label)}</b>
          <small>${U.dateShort(m.date)}${m.km ? ' · ' + U.km(m.km) : ''}${m.shop ? ' · ' + U.esc(m.shop) : ''}${m.invoices?.length ? ` · ${icon('receipt', 'xs')} ${m.invoices.length}` : ''}</small>
        </span>
        <span class="item-side"><b>${U.eur(m.cost)}</b></span>
      </button>`;
    }).join('')}</div>`).join('');

  const parts = costParts(c);
  const next = activeReminders().filter((x) => x.carId === c.id && ['revisao', 'oleo', 'correia', 'pneus'].includes(x.type)).sort((x, y2) => effDate(x).localeCompare(effDate(y2)))[0];
  const nSt = next && remStatus(next);
  const a = `<div class="card total" style="--tint:var(--maint)">
    <h4>Custo total do carro<b>${U.eur(total + expT + fuelTotal)}</b></h4>
    ${splitBar(parts)}
    <div class="total-leg">${parts.map((x) => `<span><i style="background:${x.color}"></i>${x.label}<b>${U.eur(x.v)}</b></span>`).join('')}</div>
  </div>
  <div class="grid two">
    <div class="card stat" style="--tint:#E2B25E"><small>Em ${year}<i style="--c:#E2B25E">${icon('calendar')}</i></small><b>${U.eur(thisYear)}</b><em>sem ${isEV(c) ? 'eletricidade' : 'combustível'}</em></div>
    ${next ? `<button class="card stat tap solid ${nSt.cls}" data-action="edit-rem" data-id="${next.id}"><small>${U.esc(remTitle(next))}<i>${icon((REM_TYPES[next.type] || REM_TYPES.outro).icon)}</i></small><b>${nSt.pill.replace(/^Falta(m)? /, '')}</b><em>${nSt.sub}</em></button>`
      : `<button class="card stat tap" data-action="add-rem" data-type="revisao"><small>Próxima revisão<i>${icon('oilcan')}</i></small><b>—</b><em>Definir</em></button>`}
  </div>
  <div class="card cats">
    <h4>Por categoria</h4>
    ${byCat.map((x) => `<div class="cat-row">
      ${tile(x.icon, x.color)}
      <span class="cat-main"><span><b>${x.label}</b><em>${U.eur(x.sum)}</em></span>
        <i class="meter"><i style="width:${(x.sum / maxCat) * 100}%;background:${x.color}"></i></i></span>
    </div>`).join('')}
  </div>
  ${monthlyCard(c, ['maint', 'exp'], 'Gasto mensal em manutenção')}`;
  return split(a, rows);
}

// ------------------------------------------------------------------
// Separador: Lembretes
// ------------------------------------------------------------------
// Anel à volta do ícone: quanto do intervalo já passou (em tempo ou em km)
function remRing(r, t, st) {
  const days = { monthly: 30, quarterly: 91, semiannual: 182, yearly: 365, biennial: 730 }[r.repeat] || (/^y\d+$/.test(r.repeat || '') ? +r.repeat.slice(1) * 365 : 365);
  const byDate = r.dueDate && !(r.dueKm && remMode(r) === 'km') ? 1 - U.daysUntil(r.dueDate) / days : 0;
  const byKm = r.dueKm ? 1 - kmLeft(r) / (+r.everyKm || 10000) : 0;
  const p = r.done ? 1 : Math.max(0.04, Math.min(1, Math.max(byDate, byKm)));
  const L = 2 * Math.PI * 21;
  return `<span class="ring">${`<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle cx="24" cy="24" r="21" class="on" stroke-dasharray="${(L * p).toFixed(1)} ${L.toFixed(1)}"/></svg>`}${icon(t.icon)}</span>`;
}
function remCard(r) {
  const t = REM_TYPES[r.type] || REM_TYPES.outro;
  const st = remStatus(r);
  return `<div class="card rem ${r.done ? 'done' : `st-${st.cls}`}">
    <button class="item" data-action="edit-rem" data-id="${r.id}">
      ${remRing(r, t, st)}
      <span class="item-main">
        <b>${U.esc(remTitle(r))}</b>
        <small>${r.done && r.dueKm ? `Aos ${U.km(r.dueKm)}` : st.sub}</small>
        ${remMode(r) === 'both' ? `<small>${[r.everyKm ? `A cada ${U.km(r.everyKm)}` : '', REPEATS[r.repeat] && r.repeat !== 'none' ? REPEATS[r.repeat].toLowerCase() : ''].filter(Boolean).join(' ou ')}${r.everyKm || r.repeat !== 'none' ? ', o que vier primeiro' : ''}</small>`
          : r.dueKm && r.everyKm ? `<small>A cada ${U.km(r.everyKm)}</small>` : r.repeat && r.repeat !== 'none' && !r.dueKm ? `<small>${REPEATS[r.repeat] || ''}</small>` : ''}
      </span>
      ${r.done ? `<em class="pill gray">Feito</em>` : `<em class="left ${st.cls}">${st.pill}</em>`}
    </button>
    ${r.done ? '' : `<div class="rem-actions">
      <button class="btn small" data-action="done-rem" data-id="${r.id}">${icon('check')}Feito</button>
      ${remMode(r) === 'km' ? '' : `<button class="btn small" data-action="cal-rem" data-id="${r.id}">${icon('calendar')}Calendário</button>`}
    </div>`}
  </div>`;
}

function viewRem() {
  // Só os lembretes do carro escolhido em cima
  const cid = car().id;
  const active = activeReminders().filter((r) => r.carId === cid).sort((a, b) => effDate(a).localeCompare(effDate(b)));
  const done = S.reminders.filter((r) => r.done && r.carId === cid).sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  let notif = '';
  if (!('Notification' in window)) {
    notif = U.isIOS() && !U.isStandalone()
      ? `<div class="card note">${icon('info', 'muted')}<p>Para receber notificações no iPhone, instala primeiro a Vitas no ecrã principal. Entretanto, usa o botão <b>Calendário</b>: o telemóvel avisa-te 7 dias antes e na véspera.</p></div>`
      : '';
  } else if (Notification.permission === 'default') {
    notif = `<button class="card banner" data-action="notif">${menuTile('bell')}
      <span><b>Ativar notificações</b><small>Avisos quando abrires a app e um prazo estiver perto.</small></span>${icon('chevronRight', 'sm muted')}</button>`;
  }

  if (!active.length && !done.length)
    return notif + emptyState('bell', 'Sem lembretes',
      'Cria lembretes para a inspeção, o IUC, o seguro ou a próxima revisão.', 'add-rem', 'Criar lembrete');

  return `${notif}
  ${active.length ? `<div class="stack cols">${active.map(remCard).join('')}</div>
    <button class="btn plain wide" data-action="cal-all">${icon('calendar')}Adicionar todos ao Calendário</button>`
    : `<div class="card note">${icon('check', 'green')}<p>Nada pendente. Está tudo em dia!</p></div>`}
  ${done.length ? `<button class="section toggle" data-action="toggle-done">Concluídos (${done.length}) ${icon(ui.showDone ? 'chevronDown' : 'chevronRight', 'sm')}</button>
    ${ui.showDone ? `<div class="stack cols">${done.map(remCard).join('')}</div>` : ''}` : ''}`;
}

// ------------------------------------------------------------------
// Separador: Perfil
// ------------------------------------------------------------------
function syncLabel() {
  const st = sync.state;
  if (st.status === 'syncing') return 'A sincronizar…';
  if (st.status === 'mfa') return 'À espera do código de verificação';
  if (st.status === 'error') return `Não sincronizado: ${U.esc(st.error)}`;
  if (!st.lastSyncedAt) return 'Ainda não sincronizado';
  const d = new Date(st.lastSyncedAt);
  const hm = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  return U.toISO(d) === U.todayISO() ? `Sincronizado hoje às ${hm}` : `Sincronizado a ${U.dateShort(U.toISO(d))}, ${hm}`;
}

function accountSection() {
  if (!sync.configured()) return '';
  if (!loggedIn())
    return `<h4 class="section first">Conta</h4>
    <div class="card list"><button class="item" data-action="login">${menuTile('cloud')}
      <span class="item-main"><b>Entrar ou criar conta</b><small class="wrap">Guarda os dados na cloud e recupera-os noutro telemóvel ou depois de reinstalar a app.</small></span>
      ${icon('chevronRight', 'sm muted')}</button></div>`;
  const st = sync.state;
  return `<h4 class="section first">Conta</h4>
  <div class="card list">
    <button class="item" data-action="sync-now">${menuTile('cloud')}<span class="item-main"><b>Sincronizar agora</b></span></button>
    <button class="item" data-action="change-pass">${menuTile('key')}<span class="item-main"><b>Mudar password</b></span>${icon('chevronRight', 'sm muted')}</button>
    <button class="item" data-action="mfa">${menuTile('shield')}<span class="item-main"><b>Verificação em dois passos</b><small class="wrap">Pede um código da app de autenticação quando entras.</small></span>
      ${ui.mfa == null ? icon('chevronRight', 'sm muted') : `<em class="pill ${ui.mfa ? '' : 'gray'}">${ui.mfa ? 'Ligada' : 'Desligada'}</em>`}</button>
  </div>`;
}

function viewProfile() {
  if (loggedIn() && ui.mfa == null) refreshMfa();
  const last = S.settings.lastBackup;
  const cars = S.cars.map((c) => {
    const active = c.id === car()?.id;
    return `<button class="item" data-action="select-car" data-id="${c.id}">
        ${carImg(c, 'car-thumb')}
        <span class="item-main"><b>${U.esc(carName(c))}</b>
          <small>${U.esc([c.version, c.plate, c.year].filter(Boolean).join(' · ') || '—')}</small></span>
        ${active ? `<span class="check">${icon('check')}</span>` : ''}
      </button>`;
  }).join('');

  const me = loggedIn() ? sync.state.user.email : '';
  const top = loggedIn() ? `<div class="me"><span class="avatar">${U.esc(me[0]).toUpperCase()}</span><span class="item-main"><b>${U.esc(me)}</b><small class="${sync.state.status === 'error' ? 'red' : ''}">${syncLabel()}</small></span></div>
  <div class="grid two">
    <button class="card stat tap link-tile" style="--tint:var(--good)" data-action="friends"><i style="--c:var(--good)">${icon('users')}</i><b>Amigos</b><em>${ui.pendingFriends ? `${ui.pendingFriends} ${ui.pendingFriends === 1 ? 'pedido' : 'pedidos'} por aceitar` : 'Ver e comparar carros'}</em></button>
    ${recapYear() ? `<button class="card stat tap link-tile solid car" data-action="recap"><i>${icon('calendar')}</i><b>Recap ${recapYear()}</b><em>O teu ano na Vitas</em></button>`
      : `<button class="card stat tap link-tile" data-action="report" data-id="${car().id}"><i style="--c:var(--maint)">${icon('print')}</i><b>Relatório</b><em>PDF para venda</em></button>`}
  </div>` : '';
  const a = `${installBanner()}${top}
  ${accountSection()}
  <h4 class="section">Os teus carros</h4>
  <div class="card list">${cars}
    <button class="item" data-action="add-car">${menuTile('plus')}<span class="item-main"><b class="accent">Adicionar carro</b></span></button>
  </div>`;

  const b = `<h4 class="section first">Cópia de segurança</h4>
  <div class="card list">
    <div class="item static">${menuTile('info')}
      <span class="item-main"><small class="wrap">${loggedIn()
        ? 'Os teus dados estão guardados na tua conta. Também podes exportar um ficheiro para guardar onde quiseres.'
        : 'Sem conta, os dados ficam só neste aparelho e perdem-se se apagares a app. Exporta uma cópia ou cria uma conta.'}</small>
      <small><b>Última cópia:</b> ${last ? U.dateLong(U.toISO(new Date(last))) : 'nunca'}</small></span>
    </div>
    <button class="item" data-action="export">${menuTile('share')}<span class="item-main"><b>Exportar cópia</b></span>${icon('chevronRight', 'sm muted')}</button>
    <button class="item" data-action="import">${menuTile('download')}<span class="item-main"><b>Restaurar cópia</b></span>${icon('chevronRight', 'sm muted')}</button>
    <button class="item" data-action="export-csv">${menuTile('table')}<span class="item-main"><b>Exportar para Excel</b><small>Todos os registos numa tabela (CSV)</small></span>${icon('chevronRight', 'sm muted')}</button>
  </div>

  <h4 class="section">Mais</h4>
  <div class="card list">
    ${recapYear() ? `<button class="item" data-action="recap">${menuTile('calendar')}<span class="item-main"><b>Recap ${recapYear()}</b><small>O teu ano na Vitas</small></span>${icon('chevronRight', 'sm muted')}</button>` : ''}
    <button class="item" data-action="install-help">${menuTile('phone')}<span class="item-main"><b>Instalar no telemóvel</b></span>${icon('chevronRight', 'sm muted')}</button>
    ${canVibrate ? `<button class="item" data-action="haptics">${menuTile('phone')}<span class="item-main"><b>Vibração ao tocar</b></span><em class="pill ${S.settings.haptics === false ? 'gray' : ''}">${S.settings.haptics === false ? 'Desligada' : 'Ligada'}</em></button>` : ''}
    <a class="item" href="privacidade.html" target="_blank" rel="noopener">${menuTile('shield')}<span class="item-main"><b>Política de privacidade</b></span>${icon('chevronRight', 'sm muted')}</a>
  </div>

  <h4 class="section">${loggedIn() ? 'Sessão' : 'Dados'}</h4>
  <div class="card list">
    ${loggedIn() ? `<button class="item" data-action="logout">${menuTile('logout')}<span class="item-main"><b>Terminar sessão</b></span></button>
    <button class="item" data-action="delete-account">${menuTile('trash')}<span class="item-main"><b class="red">Apagar conta</b></span>${icon('chevronRight', 'sm muted')}</button>` : ''}
    <button class="item" data-action="wipe">${menuTile('trash')}<span class="item-main"><b class="red">Apagar todos os dados</b></span></button>
  </div>
  <p class="foot">Vitas 4.1.1<br>made by Gonçalo Abreu 🇵🇹</p>`;
  return split(a, b);
}

// ------------------------------------------------------------------
// Render
// ------------------------------------------------------------------
function screenMode() {
  if (!sync.state.ready) return 'loading';
  if (S.cars.length) return 'app';
  if (sync.configured() && !loggedIn() && !guest()) return 'auth';
  if (loggedIn() && !sync.state.synced) return 'loading';
  return 'firstcar';
}

// A barra é construída uma vez; ao mudar de separador só se move a "bolha"
// de vidro, com uma animação elástica ao estilo liquid glass.
let tabbarBuilt = false;
function renderTabbar() {
  const bar = $('#tabbar');
  if (!tabbarBuilt) {
    bar.innerHTML = `<span class="tab-ind" aria-hidden="true"></span>` +
      Object.entries(TABS).map(([k, t]) => `
        <button class="tab" data-action="goto" data-tab="${k}">
          ${tabIcon(k)}<span>${t.label}</span>${k === 'rem' || k === 'profile' ? '<i class="badge" hidden></i>' : ''}
        </button>`).join('');
    bar.classList.add('no-anim');
    tabbarBuilt = true;
  }
  bar.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === ui.tab));
  const due = activeReminders().filter((r) => r.carId === S.activeCarId).filter((r) => (r.dueKm ? remStatus(r).soon : U.daysUntil(r.dueDate) <= 30)).length;
  const badge = bar.querySelector('[data-tab="rem"] .badge');
  badge.hidden = !due;
  badge.textContent = due || '';
  const fb = bar.querySelector('[data-tab="profile"] .badge');
  fb.hidden = true;
  moveIndicator();
  if (bar.classList.contains('no-anim')) requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.remove('no-anim')));
}

let indTab = null;
function moveIndicator() {
  const bar = $('#tabbar');
  const btn = bar.querySelector('.tab.on');
  const ind = bar.querySelector('.tab-ind');
  if (!btn || !ind || !bar.offsetWidth) return;
  ind.style.width = `${btn.offsetWidth}px`;
  ind.style.transform = `translateX(${btn.offsetLeft}px)`;
  if (indTab && indTab !== ui.tab) {
    ind.classList.remove('go');
    void ind.offsetWidth;
    ind.classList.add('go');
  }
  indTab = ui.tab;
}
window.addEventListener('resize', () => moveIndicator());

function render() {
  const mode = screenMode();
  document.body.classList.toggle('onboarding', mode !== 'app');
  const main = $('#main');

  if (mode !== 'app') {
    const key = mode === 'auth' ? `auth:${ui.authMode}` : mode;
    $('#title').textContent = mode === 'loading' ? '' : mode === 'auth' ? 'Vitas' : 'Bem-vind@';
    applyPaint(null);
    if (ui.rendered === key) return; // não apagar o que está a ser escrito
    ui.rendered = key;
    main.innerHTML = mode === 'auth' ? viewAuth() : mode === 'loading' ? viewLoading() : viewFirstCar();
    if (mode === 'auth') bindAuthForm($('#authForm'));
    return;
  }

  ui.rendered = 'app';
  chartSpecs.clear();
  refreshKmReminders();
  const c = car();
  if (S.activeCarId !== c.id) S.activeCarId = c.id;
  applyPaint(c);
  $('#title').textContent = ui.tab === 'car' ? carName(c) : TABS[ui.tab].title;

  const chip = $('#carChip');
  chip.hidden = ui.tab === 'profile' || (ui.tab === 'car' && S.cars.length < 2);
  chip.innerHTML = `${icon('car')}<span>${ui.tab === 'car' ? 'Os meus carros' : U.esc(carName(c))}</span>${S.cars.length > 1 ? icon('chevronDown', 'sm') : ''}`;
  $('#addBtn').innerHTML = icon('plus');
  // Amigos: botão ao lado do + no separador Carro (com os pedidos pendentes)
  const fbtn = $('#friendsBtn');
  fbtn.hidden = ui.tab !== 'car' || !sync.configured();
  fbtn.innerHTML = `${icon('users')}${ui.pendingFriends ? `<i class="badge">${ui.pendingFriends}</i>` : ''}`;

  document.body.dataset.tab = ui.tab;
  if (!ui.entered) { ui.entered = true; enterMotion(); }
  if (ui.tab === 'car') main.innerHTML = viewCar(c);
  else if (ui.tab === 'fuel') main.innerHTML = viewFuel(c);
  else if (ui.tab === 'maint') main.innerHTML = viewMaint(c);
  else if (ui.tab === 'rem') main.innerHTML = viewRem();
  else main.innerHTML = viewProfile();
  renderTabbar();
  hydrateCharts();
  balanceSplit();
}

// ------------------------------------------------------------------
// Folha (bottom sheet; janela ao centro em ecrãs largos)
// ------------------------------------------------------------------
let sheetSubmit = null;
let sheetDelete = null;

let sheetSeq = 0; // muda sempre que o conteúdo da folha muda (para não sobrepor ecrãs)
function openSheet({ title, body, submit = 'Guardar', onSubmit = null, onDelete = null, onMount = null, back = false, still = false }) {
  const sheet = $('#sheet');
  sheetSeq++;
  // Se a folha já está aberta, o conteúdo novo entra a deslizar (como navegar entre ecrãs)
  const swapping = sheet.classList.contains('open');
  sheetSubmit = onSubmit;
  sheetDelete = onDelete;
  sheet.innerHTML = `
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
  sheet.scrollTop = 0;
  if (swapping && !still) sheet.querySelector('.sheet-form').classList.add(back ? 'swap-back' : 'swap');
  $('#backdrop').classList.add('open');
  requestAnimationFrame(() => sheet.classList.add('open'));
  const form = $('form', sheet);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!sheetSubmit) return;
    const data = Object.fromEntries(new FormData(form));
    if (sheetSubmit(data, form) !== false) { haptic('success'); closeSheet(); }
  });
  if (onMount) onMount(form);
}

function closeSheet() {
  $('#sheet').classList.remove('open');
  $('#backdrop').classList.remove('open');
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
const group = (inner, foot = '', head = '') =>
  `${head ? `<p class="group-head">${head}</p>` : ''}<div class="group">${inner}</div>${foot ? `<p class="group-foot">${foot}</p>` : ''}`;
const objFrom = (arr) => Object.fromEntries(arr.map((x) => [x, x]));
const invalid = (form, name, msg) => {
  haptic('error');
  const el = form.elements[name];
  if (el) { el.closest('.row')?.classList.add('err'); el.focus(); }
  toast(msg);
  return false;
};

// ------------------------------------------------------------------
// Formulários
// ------------------------------------------------------------------
// Mantém um lembrete "Pagar seguro" ligado aos dados do seguro do carro.
function syncInsuranceReminder(c) {
  if (!c.insuranceDate) return;
  const notes = [
    c.insurer && `Seguradora: ${c.insurer}`,
    c.policy && `Apólice: ${c.policy}`,
    c.insuranceCost != null && `Valor: ${U.eur(c.insuranceCost)}`
  ].filter(Boolean).join('\n');
  const data = { type: 'seguro', title: 'Pagar seguro', dueDate: c.insuranceDate, repeat: c.insurancePay || 'yearly', notes };
  const r = S.reminders.find((x) => x.carId === c.id && x.auto === 'seguro' && !x.done);
  if (r) Object.assign(r, data);
  else S.reminders.push({ id: uid(), carId: c.id, auto: 'seguro', done: false, ...data });
}

// Foto do carro: escolhida da galeria. Ficam duas versões:
//  photo      -> a foto inteira, até 1400 px (para a capa do cartão, nítida)
//  photoThumb -> um quadrado pequeno (listas e o que os amigos veem)
function pickImage() {
  return new Promise((resolve) => {
    // No iPhone, um <input> criado só em memória pode nunca avisar que a foto
    // foi escolhida. Por isso fica (escondido) dentro da página até ao fim.
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(input);
    const done = (v) => { input.remove(); resolve(v); };
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return done(null);
      toast('A preparar a foto…');
      try { done({ photo: await fitDataUrl(file, 1400), thumb: await squareJpeg(file, 360) }); }
      catch { toast('Não foi possível ler esta imagem'); done(null); }
    }, { once: true });
    input.click();
  });
}

// Abre a imagem (com alternativa para browsers sem img.decode) e recorta em quadrado
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

// Reduz sem cortar (lado maior até `max`), como data URL JPEG; se ficar pesada, baixa a qualidade
async function fitDataUrl(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    if (!w || !h) throw new Error('imagem vazia');
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(img, 0, 0, w, h);
    let q = 0.82, data = cv.toDataURL('image/jpeg', q);
    while (data.length > 420000 && q > 0.5) { q -= 0.08; data = cv.toDataURL('image/jpeg', q); }
    if (!data.startsWith('data:image/jpeg')) throw new Error('falhou a conversão');
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function squareJpeg(file, size) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(w, h);
    if (!s) throw new Error('imagem vazia');
    const out = Math.min(size, s);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = out;
    canvas.getContext('2d').drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, out, out);
    const data = canvas.toDataURL('image/jpeg', 0.8);
    if (!data.startsWith('data:image/jpeg')) throw new Error('falhou a conversão');
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ------------------------------------------------------------------
// Fotos das faturas (Supabase Storage, pasta privada de cada conta)
// ------------------------------------------------------------------
const BUCKET = 'faturas';
const invUrls = new Map();
// Reduz a foto (lado maior até 1600 px) sem cortar
async function fitJpeg(file, max = 1600, q = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    if (!w || !h) throw new Error('imagem vazia');
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(img, 0, 0, w, h);
    return await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('falhou'))), 'image/jpeg', q));
  } finally { URL.revokeObjectURL(url); }
}
function pickFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(input);
    input.addEventListener('change', () => { const f = input.files && input.files[0]; input.remove(); resolve(f || null); }, { once: true });
    input.click();
  });
}
async function invoiceUrl(path) {
  if (invUrls.has(path)) return invUrls.get(path);
  const { data, error } = await sb().storage.from(BUCKET).download(path);
  if (error) throw error;
  const u = URL.createObjectURL(data);
  invUrls.set(path, u);
  return u;
}
const myPath = (p) => loggedIn() && p.startsWith(sync.state.user.id + '/');
async function removeInvoices(paths) {
  const mine = paths.filter(myPath);
  if (mine.length) await sb().storage.from(BUCKET).remove(mine);
}
async function deleteMyInvoices() {
  const uid = sync.state.user.id;
  const st = sb().storage.from(BUCKET);
  const { data: dirs } = await st.list(uid, { limit: 1000 });
  for (const d of dirs || []) {
    const { data: files } = await st.list(`${uid}/${d.name}`, { limit: 1000 });
    const paths = (files || []).map((f) => `${uid}/${d.name}/${f.name}`);
    if (paths.length) await st.remove(paths);
  }
}
function viewInvoice(path) {
  const ov = document.createElement('div');
  ov.className = 'inv-view';
  ov.innerHTML = '<div class="spinner"></div>';
  ov.addEventListener('click', () => ov.remove());
  document.body.appendChild(ov);
  invoiceUrl(path).then((u) => { ov.innerHTML = `<img src="${u}" alt="Fatura">`; })
    .catch(() => { ov.remove(); toast('Não foi possível abrir a fatura'); });
}

async function changeCarPhoto(c) {
  const data = await pickImage();
  if (!data) return;
  c.photo = data.photo;
  c.photoThumb = data.thumb;
  c.updatedAt = Date.now();
  commit();
  toast('Foto atualizada');
  return true;
}

// Data da 1.ª matrícula a partir do mês (obrigatório se houver data) e do dia (opcional).
// Sem dia, guarda-se o dia 1 e marca-se que o dia não é conhecido.
function firstRegFrom(d) {
  const m = String(d.firstRegMonth || '').trim().replace(/\//g, '-');
  const day = U.parseNum(d.firstRegDay);
  if (!m) return day ? { error: ['firstRegMonth', 'Indica também o mês e o ano'] } : { firstReg: null, firstRegNoDay: false };
  let y, mo, r;
  if ((r = m.match(/^(\d{4})-(\d{1,2})$/))) { y = +r[1]; mo = +r[2]; }
  else if ((r = m.match(/^(\d{1,2})-(\d{4})$/))) { y = +r[2]; mo = +r[1]; }
  else return { error: ['firstRegMonth', 'Mês inválido (ex.: 1997-05)'] };
  if (y < 1900 || mo < 1 || mo > 12) return { error: ['firstRegMonth', 'Mês inválido (ex.: 1997-05)'] };
  const last = new Date(y, mo, 0).getDate();
  if (day != null && (day < 1 || day > last || day % 1)) return { error: ['firstRegDay', `O dia tem de estar entre 1 e ${last}`] };
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(day || 1).padStart(2, '0')}`;
  return { firstReg: iso, firstRegNoDay: day == null };
}

function carForm(existing) {
  const c = existing || {};
  const isNew = !existing;
  let photo = c.photo || null;
  let thumb = c.photoThumb || null;
  const photoBlock = () => `<div class="photo-pick">
      ${carImg({ photo }, 'photo-prev')}
      <div class="photo-btns">
        <button type="button" class="btn small" data-photo>${icon('camera')}${photo ? 'Mudar foto' : 'Escolher foto'}</button>
        ${photo ? '<button type="button" class="btn small ghost" data-photo-remove>Remover</button>' : ''}
      </div>
    </div>`;
  openSheet({
    title: isNew ? 'Novo carro' : 'Editar carro',
    onMount: (form) => {
      // Mostra os campos do depósito e/ou da bateria conforme a energia
      const energy = () => {
        const v = form.elements.fuel.value;
        form.dataset.energy = v === 'Elétrico' ? 'elec' : v === 'Híbrido plug-in' ? 'both' : 'fuel';
      };
      form.elements.fuel.addEventListener('change', energy);
      energy();
      // Ficha no cartão do carro: no máximo 4
      form.addEventListener('change', (e) => {
        if (!e.target.name?.startsWith('fact_') || !e.target.checked) return;
        if (form.querySelectorAll('input[name^="fact_"]:checked').length > FACTS_PHONE) {
          e.target.checked = false;
          toast(`Escolhe no máximo ${FACTS_PHONE}`);
        }
      });
      form.elements.share_on?.addEventListener('change', (e) => {
        form.querySelector('.share-box').dataset.share = e.target.checked ? 'on' : 'off';
        if (e.target.checked && !loggedIn()) toast('Precisas de conta para partilhar com amigos');
      });
      form.addEventListener('click', async (e) => {
        const box = form.querySelector('.photo-pick');
        const redraw = () => { box.outerHTML = photoBlock(); };
        if (e.target.closest('[data-photo]')) {
          const data = await pickImage();
          if (data) { photo = data.photo; thumb = data.thumb; redraw(); }
        }
        if (e.target.closest('[data-photo-remove]')) { photo = null; thumb = null; redraw(); }
      });
    },
    body:
      photoBlock() +
      group(
        row('Marca', text('brand', c.brand, 'Ex.: Suzuki')) +
        row('Modelo', text('model', c.model, 'Ex.: Vitara')) +
        row('Versão', text('version', c.version, 'Opcional')) +
        row('Matrícula', text('plate', c.plate, 'Opcional', 'autocapitalize="characters"')) +
        row('Ano', intIn('year', c.year, 'Opcional')) +
        row('Cor', text('color', c.color, 'Opcional')) +
        row('1.ª matrícula (mês e ano)', `<input type="month" name="firstRegMonth" value="${c.firstReg ? c.firstReg.slice(0, 7) : ''}" placeholder="AAAA-MM">`) +
        row('Dia (se souberes)', intIn('firstRegDay', c.firstReg && !c.firstRegNoDay ? +c.firstReg.slice(8, 10) : '', 'Opcional')) +
        row('Categoria', select('category', CATEGORIES, c.category || 'passageiros')) +
        row('Quilómetros atuais', intIn('initialKm', existing ? currentKm(c) || '' : '', 'Opcional')),
        'Os quilómetros atualizam-se sozinhos sempre que registas um abastecimento, carregamento ou manutenção. A 1.ª matrícula (está no DUA) serve para calcular a inspeção e o mês do IUC, e para mostrar o ano e o mês na faixa amarela da matrícula. Se não souberes o dia, basta o mês.', 'Identificação'
      ) +
      group(
        row('Combustível', select('fuel', objFrom(CAR_ENERGY), c.fuel || 'Gasóleo')) +
        `<div class="only-fuel">${row('Depósito (L)', dec('tank', c.tank, 'Opcional'))}</div>` +
        `<div class="only-elec">${row('Bateria (kWh)', dec('battery', c.battery, 'Opcional'))}${row('Autonomia (km)', intIn('range', c.range, 'Opcional'))}</div>` +
        row('Potência (cavalos)', intIn('hp', c.hp, 'Opcional')) +
        row('Binário (Nm)', intIn('torque', c.torque, 'Opcional')) +
        row('Cilindrada (cm³)', intIn('cc', c.cc, 'Opcional')) +
        row('Caixa', select('gearbox', GEARBOX, c.gearbox || '')) +
        row('Tração', select('drive', DRIVE, c.drive || '')) +
        row('Portas', intIn('doors', c.doors, 'Opcional')) +
        row('Lugares', intIn('seats', c.seats, 'Opcional')) +
        row('Peso (kg)', intIn('weight', c.weight, 'Opcional')) +
        row('Pneus', text('tyres', c.tyres, 'Opcional')) +
        row('Óleo do motor', text('oil', c.oil, 'Opcional')) +
        row('Emissões CO₂ (g/km)', intIn('co2', c.co2, 'Opcional')) +
        row('Norma Euro', text('euro', c.euro, 'Opcional')) +
        row('N.º de quadro', text('vin', c.vin, 'Opcional', 'autocapitalize="characters"')),
        'Tudo opcional: o que não souberes fica em branco.', 'Ficha técnica'
      ) +
      (() => {
        const on = chosenFacts(c) || (factsOf(c).length ? factsOf(c) : Object.keys(FACT_KEYS).map((k) => ({ k }))).slice(0, FACTS_PHONE).map((f) => f.k);
        return group(Object.entries(FACT_KEYS).map(([k, l]) => row(l, toggle(`fact_${k}`, on.includes(k)))).join(''),
          `Escolhe até ${FACTS_PHONE} para o cartão do carro no iPhone. Só aparecem os que tiverem valor na ficha técnica. No iPad aparecem também os outros.`, 'No cartão do carro');
      })() +
      group(
        row('Seguradora', text('insurer', c.insurer, 'Opcional')) +
        row('N.º de apólice', text('policy', c.policy, 'Opcional')) +
        row('Próximo pagamento', date('insuranceDate', c.insuranceDate)) +
        row('Pagamento', select('insurancePay', INS_PAY, c.insurancePay || 'yearly')) +
        row('Valor (€)', dec('insuranceCost', c.insuranceCost, 'Opcional')),
        'Com a data do próximo pagamento, é criado um lembrete “Pagar seguro” que se repete sozinho.', 'Seguro'
      ) +
      (sync.configured() ? (() => {
        const sh = shareOf(c);
        return `<div class="share-box" data-share="${sh.on ? 'on' : 'off'}">` + group(
          row('Partilhar com amigos', toggle('share_on', sh.on)) +
          `<div class="share-opts">` +
          row('Foto', toggle('share_photo', sh.photo)) +
          row('Matrícula', toggle('share_plate', sh.plate)) +
          row('Ficha técnica', toggle('share_specs', sh.specs)) +
          row('Quilómetros', toggle('share_km', sh.km)) +
          row('Consumo médio', toggle('share_consumption', sh.consumption)) +
          row('Gastos', toggle('share_costs', sh.costs)) +
          `</div>`,
          'Os teus amigos só veem o que estiver ligado aqui. Abastecimentos, manutenções, lembretes e seguro nunca são partilhados.', 'Amigos'
        ) + '</div>';
      })() : '') +
      (isNew ? group(row('Criar lembretes de inspeção e IUC', toggle('autoRem', true)), 'Os carros 100% elétricos estão isentos de IUC, por isso só é criado o lembrete da inspeção.') : ''),
    onSubmit: (d, form) => {
      if (!d.brand.trim() && !d.model.trim()) return invalid(form, 'brand', 'Indica a marca ou o modelo do carro');
      const n = (v) => U.parseNum(v);
      const fr = firstRegFrom(d);
      if (fr.error) return invalid(form, fr.error[0], fr.error[1]);
      const lastKm = existing ? recordsKm(existing) : 0;
      if (n(d.initialKm) != null && n(d.initialKm) < lastKm)
        return invalid(form, 'initialKm', `O último registo já tem ${U.km(lastKm)}. Os quilómetros não podem ser menos do que isso.`);
      const data = {
        name: existing?.name || '', brand: d.brand.trim(), model: d.model.trim(), version: d.version.trim(),
        plate: U.fmtPlate(d.plate), year: d.year ? parseInt(d.year, 10) : null, color: d.color.trim(),
        fuel: d.fuel, tank: n(d.tank), battery: n(d.battery), range: n(d.range), cc: n(d.cc), hp: n(d.hp), torque: n(d.torque),
        facts: Object.keys(FACT_KEYS).filter((k) => d[`fact_${k}`]).slice(0, FACTS_PHONE), initialKm: n(d.initialKm),
        ...firstRegFrom(d), vin: d.vin.trim().toUpperCase(), category: d.category,
        gearbox: d.gearbox, drive: d.drive, doors: n(d.doors), seats: n(d.seats), weight: n(d.weight),
        tyres: d.tyres.trim(), oil: d.oil.trim().toUpperCase(), co2: n(d.co2), euro: d.euro.trim(),
        insurer: d.insurer.trim(), policy: d.policy.trim(), insuranceDate: d.insuranceDate || null,
        insurancePay: d.insurancePay, insuranceCost: n(d.insuranceCost),
        share: form.elements.share_on ? { ...(c.share || {}), ...Object.fromEntries(['on', 'photo', 'plate', 'specs', 'km', 'consumption', 'costs']
          .map((k) => [k, form.elements['share_' + k].checked])) } : c.share
      };
      data.photo = photo;
      data.photoThumb = thumb;
      let target;
      if (isNew) {
        target = { id: uid(), createdAt: new Date().toISOString(), ...data };
        S.cars.push(target);
        S.activeCarId = target.id;
        if (form.elements.autoRem?.checked && target.firstReg) {
          const insp = U.nextInspection(target.firstReg, undefined, target.category);
          if (insp) {
            const age = (U.fromISO(insp) - U.fromISO(target.firstReg)) / (365.25 * 86400000);
            const yearlyFrom = target.category === 'mercadorias' ? 2 : 8;
            S.reminders.push({ id: uid(), carId: target.id, type: 'inspecao', title: '', dueDate: insp, repeat: age >= yearlyFrom ? 'yearly' : 'biennial', notes: 'Data estimada pela regra dos ligeiros' + (target.firstRegNoDay ? ' (sem o dia da matrícula, foi usado o dia 1)' : '') + '. Confirma no último certificado de inspeção.', done: false });
          }
          const iuc = isEV(target) ? null : U.nextIUC(target.firstReg); // 100% elétricos estão isentos de IUC
          if (iuc) S.reminders.push({ id: uid(), carId: target.id, type: 'iuc', title: '', dueDate: iuc, repeat: 'yearly', notes: 'O IUC paga-se durante o mês de aniversário da matrícula (Portal das Finanças).', done: false });
        }
        if (!ui.tabChosen) ui.tab = 'car';
        toast('Carro adicionado');
      } else {
        target = existing;
        Object.assign(existing, data, { updatedAt: Date.now() });
        toast('Guardado');
      }
      // Mudaste os km atuais à mão: fica também uma leitura de hoje (conta para o gráfico de km)
      if (data.initialKm && data.initialKm > recordsKm(target)) {
        const today = U.todayISO();
        const same = S.odo.find((o) => o.carId === target.id && o.date === today);
        if (same) same.km = data.initialKm;
        else S.odo.push({ id: uid(), carId: target.id, date: today, km: data.initialKm });
      }
      syncInsuranceReminder(target);
      commit();
    },
    onDelete: isNew ? null : () => {
      if (isMemberCar(existing)) {
        // não é teu: só sais do carro de família (os registos continuam para os outros)
        if (!confirm(`Sair do carro de família “${carName(existing)}”? Deixas de o ver e de registar nele.`)) return;
        family.leave(existing.id, sync.state.user.id).catch(() => toast('Sem ligação: tenta mais tarde'));
        for (const k of family.REC_KEYS) S[k] = S[k].filter((x) => x.carId !== existing.id);
        S.cars = S.cars.filter((x) => x.id !== existing.id);
      } else {
        if (!confirm(`Apagar “${carName(existing)}” e todos os registos dele?`)) return;
        if (existing.family) family.unshare(existing.id).catch(() => {});
        removeInvoices(maintOf(existing.id).flatMap((m) => (m.invoices || []).map((x) => x.path))).catch(() => {});
        for (const k of family.REC_KEYS) drop(k, S[k].filter((x) => x.carId === existing.id).map((x) => x.id));
        drop('cars', existing.id);
      }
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
  const stations = [...new Set(S.fuel.filter((x) => x.kind !== 'elec').map((x) => x.station).filter(Boolean))];
  const fuelType = f.fuelType || liquidType(c);
  const price = isNew ? lastPrice(c.id, fuelType) : f.pricePerL;
  openSheet({
    title: isNew ? 'Abastecimento' : 'Editar abastecimento',
    body: `<div class="live-total"><b data-live>0,00 €</b><small data-live-sub></small></div><div class="duo">` +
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
        row('Total (€)', dec('total', f.paid ?? f.total, '0,00')),
        'Preenche dois valores e o terceiro é calculado sozinho. O total é o da bomba, antes de descontos.'
      ) + '</div>' +
      `<div data-disc="${f.discType || 'none'}">${group(
        `<div class="seg disc-seg">${[['none', 'Sem desconto'], ['perL', '€ por litro'], ['fixed', 'Valor fixo']].map(([k, l]) => `<button type="button" data-disc-set="${k}">${l}</button>`).join('')}</div><div hidden>${select('discType', { none: 'Sem desconto', perL: 'Por litro (€/L)', fixed: 'Valor (€)' }, f.discType || 'none')}</div>` +
        `<div class="only-disc">${row('Valor', dec('discValue', f.discValue, '0,00'))}${row('Onde', select('discWhere', { talao: 'No preço a pagar', cartao: 'Em cartão (ex.: Continente)' }, f.discWhere || 'cartao'))}</div>`,
        'Ex.: Galp + Continente, 0,25 €/L para o cartão. O desconto entra no custo real do carro.', 'Desconto / parceria'
      )}</div>` +
      group(
        row('Atestei (encheu até cima)', toggle('full', isNew ? true : f.full)) +
        row('Combustível', select('fuelType', objFrom(FUEL_TYPES), fuelType)),
        'Não importa se o depósito estava na reserva ou a meio: se encheste até cima, ativa. Os litros que entram são o que o carro gastou desde o último atesto. Se só meteste um valor (ex.: 20 €), desativa.'
      ) +
      group(
        row('Falta registar o anterior', toggle('missed', f.missed)),
        'Ativa se te esqueceste de registar o abastecimento anterior. Assim esse troço não estraga a média.'
      ) +
      group(`<div class="row block">${area('notes', f.notes)}</div>`),
    onMount: (form) => {
      // Cálculo automático entre litros, preço e total
      const F = ['liters', 'pricePerL', 'total'];
      let order = price != null && isNew ? ['pricePerL'] : existing ? ['liters', 'pricePerL'] : [];
      const get = (n) => U.parseNum(form.elements[n].value);
      const set = (n, v, d) => { form.elements[n].value = v == null || !isFinite(v) ? '' : v.toFixed(d).replace('.', ','); };
      // Ao mudar de combustível (ex.: para aditivado), sugere o último preço desse tipo
      form.elements.pricePerL.addEventListener('input', () => { form.elements.pricePerL.dataset.touched = '1'; });
      // Preço sugerido: o último pago neste posto (com este combustível), senão o último pago
      const suggest = () => {
        if (!isNew || form.elements.pricePerL.dataset.touched || document.activeElement === form.elements.pricePerL) return;
        const st = form.elements.station.value.trim().toLowerCase();
        const ft = form.elements.fuelType.value;
        const here = st && S.fuel.filter((x) => x.kind !== 'elec' && x.pricePerL && (x.station || '').trim().toLowerCase() === st)
          .sort((a, b) => b.date.localeCompare(a.date));
        const hit = here && (here.find((x) => x.fuelType === ft) || here[0]);
        const p = hit ? hit.pricePerL : lastPrice(c.id, ft);
        if (p == null) return;
        form.elements.pricePerL.value = p.toFixed(3).replace('.', ',');
        form.elements.pricePerL.dispatchEvent(new Event('input'));
        delete form.elements.pricePerL.dataset.touched;
      };
      form.elements.fuelType.addEventListener('change', suggest);
      // (depois do foco mudar: se já estás a escrever o preço, não mexe)
      form.elements.station.addEventListener('change', () => setTimeout(suggest, 0));
      // Desconto: mostra o valor só quando há desconto e repete o último usado neste posto
      const discBox = form.querySelector('[data-disc]');
      const disc = () => {
        discBox.dataset.disc = form.elements.discType.value;
        discBox.querySelectorAll('[data-disc-set]').forEach((b) => b.classList.toggle('on', b.dataset.discSet === form.elements.discType.value));
      };
      disc();
      discBox.addEventListener('click', (e) => {
        const b = e.target.closest('[data-disc-set]');
        if (!b) return;
        form.elements.discType.dataset.touched = '1';
        form.elements.discType.value = b.dataset.discSet;
        form.elements.discType.dispatchEvent(new Event('change', { bubbles: true }));
      });
      // Total em grande, no topo: só mostra o que está nos campos
      const live = () => {
        const t = U.parseNum(form.elements.total.value), l = U.parseNum(form.elements.liters.value), pl = U.parseNum(form.elements.pricePerL.value);
        form.querySelector('[data-live]').textContent = U.eur(t || 0);
        form.querySelector('[data-live-sub]').textContent = l && pl ? `${U.num(l, 2)} L a ${U.num(pl, 3)} €` : 'Escreve os litros ou o total';
      };
      form.addEventListener('input', () => setTimeout(live, 0));
      form.addEventListener('change', () => setTimeout(live, 30));
      setTimeout(live, 0);
      form.elements.discType.addEventListener('change', disc);
      form.elements.station.addEventListener('change', () => {
        if (!isNew || form.elements.discType.dataset.touched) return;
        const st = form.elements.station.value.trim().toLowerCase();
        const last = st && S.fuel.filter((x) => x.kind !== 'elec' && (x.station || '').trim().toLowerCase() === st).sort((a, b) => b.date.localeCompare(a.date))[0];
        if (!last) return;
        form.elements.discType.value = last.discType || 'none';
        if (last.discType && last.discType !== 'none') { form.elements.discValue.value = String(last.discValue).replace('.', ','); form.elements.discWhere.value = last.discWhere || 'cartao'; }
        disc();
      });
      form.elements.discType.addEventListener('input', () => { form.elements.discType.dataset.touched = '1'; });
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
      if (c.tank && l > c.tank * 1.05 && !confirm(`Meteste ${U.num(l, 2)} L, mas o depósito leva ${U.num(c.tank, 0)} L. Guardar na mesma?`)) return false;
      // Desconto: o "total" guardado é o custo real (bomba − desconto); "paid" é o da bomba
      const dv = U.parseNum(d.discValue);
      const discount = d.discType === 'perL' && dv ? +(dv * l).toFixed(2) : d.discType === 'fixed' && dv ? dv : 0;
      if (discount >= t && discount > 0) return invalid(form, 'discValue', 'O desconto não pode ser maior do que o total');
      const data = {
        date: d.date, km: kmv, liters: l, pricePerL: p ?? +(t / l).toFixed(3), total: +(t - discount).toFixed(2), paid: discount ? t : null,
        discount: discount || null, discType: discount ? d.discType : null, discValue: discount ? dv : null, discWhere: discount ? d.discWhere : null,
        station: d.station.trim(), full: form.elements.full.checked, missed: form.elements.missed.checked,
        fuelType: d.fuelType, notes: d.notes.trim()
      };
      if (isNew) S.fuel.push({ id: uid(), carId: c.id, ...data });
      else Object.assign(existing, data);
      bumpKm(c, data.km);
      toast(isNew ? 'Abastecimento registado' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar este abastecimento?')) return;
      drop('fuel', existing.id);
      closeSheet();
      commit();
    }
  });
}

function chargeForm(existing) {
  const c = existing ? carById(existing.carId) || car() : car();
  const f = existing || {};
  const isNew = !existing;
  const prevKm = Math.max(0, ...fuelOf(c.id).filter((x) => x.id !== f.id).map((x) => +x.km || 0));
  const places = [...new Set(S.fuel.filter((x) => x.kind === 'elec').map((x) => x.station).filter(Boolean))];
  const type = f.chargeType || 'casa';
  const price = isNew ? lastElecPrice(c.id, type) : f.pricePerL;
  openSheet({
    title: isNew ? 'Carregamento' : 'Editar carregamento',
    body:
      group(
        row('Data', date('date', f.date || U.todayISO())) +
        row('Quilómetros', intIn('km', f.km, prevKm ? String(prevKm) : '0')) +
        row('Tipo', select('chargeType', CHARGE_TYPES, type)) +
        row('Local', text('station', f.station, 'Opcional', 'list="places"')) +
        `<datalist id="places">${places.map((s) => `<option value="${U.esc(s)}">`).join('')}</datalist>`,
        prevKm ? `Último registo: ${U.km(prevKm)}` : ''
      ) +
      group(
        row('Bateria antes (%)', intIn('socFrom', f.socFrom, 'Opcional')) +
        row('Bateria depois (%)', intIn('socTo', f.socTo, 'Opcional')),
        c.battery
          ? `Com a capacidade da bateria (${U.num(c.battery, 1)} kWh), as percentagens dão um consumo mais exato e preenchem os kWh se não os souberes.`
          : 'Preenche a capacidade da bateria na ficha do carro para usar as percentagens no cálculo.'
      ) +
      group(
        row('Energia (kWh)', dec('liters', f.liters, '0,0')) +
        row('Preço/kWh (€)', dec('pricePerL', price, '0,000')) +
        row('Total (€)', dec('total', f.total, '0,00')),
        'Preenche dois valores e o terceiro é calculado sozinho. Se foi grátis, põe 0 no total.'
      ) +
      group(
        row('Carreguei até ao nível habitual', toggle('full', isNew ? true : f.full)) +
        row('Falta registar o anterior', toggle('missed', f.missed)),
        'Se carregas sempre até ao mesmo nível (ex.: 80% ou 100%), a energia que entra é o que o carro gastou desde o último carregamento. Desativa se ficaste a meio.'
      ) +
      group(`<div class="row block">${area('notes', f.notes)}</div>`),
    onMount: (form) => {
      const F = ['liters', 'pricePerL', 'total'];
      let order = price != null && isNew ? ['pricePerL'] : existing ? ['liters', 'pricePerL'] : [];
      const get = (n) => U.parseNum(form.elements[n].value);
      const set = (n, v, d) => { form.elements[n].value = v == null || !isFinite(v) ? '' : v.toFixed(d).replace('.', ','); };
      const recalc = (n) => {
        order = [n, ...order.filter((x) => x !== n)].slice(0, 2);
        if (order.length < 2) return;
        const target = F.find((x) => !order.includes(x));
        const l = get('liters'), p = get('pricePerL'), t = get('total');
        if (target === 'total' && l != null && p != null) set('total', l * p, 2);
        if (target === 'liters' && t != null && p) set('liters', t / p, 1);
        if (target === 'pricePerL' && t != null && l) set('pricePerL', t / l, 3);
      };
      F.forEach((n) => form.elements[n].addEventListener('input', () => recalc(n)));
      // kWh a partir das percentagens, se o campo estiver vazio
      const fromSoc = () => {
        const a = get('socFrom'), b = get('socTo');
        if (!c.battery || a == null || b == null || b <= a || form.elements.liters.dataset.manual) return;
        set('liters', (c.battery * (b - a)) / 100, 1);
        recalc('liters');
      };
      form.elements.liters.addEventListener('input', () => { form.elements.liters.dataset.manual = '1'; });
      if (existing) form.elements.liters.dataset.manual = '1';
      ['socFrom', 'socTo'].forEach((n) => form.elements[n].addEventListener('input', fromSoc));
      form.elements.chargeType.addEventListener('change', () => {
        if (!isNew || order.includes('pricePerL') && order[0] === 'pricePerL' && form.elements.pricePerL.dataset.touched) return;
        const p = lastElecPrice(c.id, form.elements.chargeType.value);
        if (p != null) { set('pricePerL', p, 3); recalc('pricePerL'); }
      });
      form.elements.pricePerL.addEventListener('input', () => { form.elements.pricePerL.dataset.touched = '1'; });
    },
    onSubmit: (d, form) => {
      const kmv = U.parseNum(d.km), l = U.parseNum(d.liters), p = U.parseNum(d.pricePerL);
      const a = U.parseNum(d.socFrom), b = U.parseNum(d.socTo);
      let t = U.parseNum(d.total);
      if (!d.date) return invalid(form, 'date', 'Indica a data');
      if (kmv == null) return invalid(form, 'km', 'Indica os quilómetros do conta-quilómetros');
      if ((a != null && (a < 0 || a > 100)) || (b != null && (b < 0 || b > 100))) return invalid(form, 'socTo', 'A percentagem tem de estar entre 0 e 100');
      if (!l || l <= 0) return invalid(form, 'liters', 'Indica os kWh carregados');
      if (t == null && p != null) t = +(l * p).toFixed(2);
      if (t == null) return invalid(form, 'total', 'Indica o total pago (0 se foi grátis)');
      if (c.battery && l > c.battery * 1.3 && !confirm(`Carregaste ${U.num(l, 1)} kWh, mas a bateria tem ${U.num(c.battery, 1)} kWh. Guardar na mesma?`)) return false;
      const data = {
        kind: 'elec', date: d.date, km: kmv, liters: l, pricePerL: p ?? (l ? +(t / l).toFixed(3) : 0), total: t,
        chargeType: d.chargeType, station: d.station.trim(), socFrom: a, socTo: b,
        full: form.elements.full.checked, missed: form.elements.missed.checked, notes: d.notes.trim()
      };
      if (isNew) S.fuel.push({ id: uid(), carId: c.id, ...data });
      else Object.assign(existing, data);
      bumpKm(c, data.km);
      toast(isNew ? 'Carregamento registado' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar este carregamento?')) return;
      drop('fuel', existing.id);
      closeSheet();
      commit();
    }
  });
}

// Escolha entre abastecimento e carregamento (híbridos plug-in)
function energyChooser() {
  openSheet({
    title: 'Registar',
    body: `<div class="group">
      <button type="button" class="row pick" data-q="fuel"><span>${tile('fuel', 'var(--fuel)')} Abastecimento</span>${icon('chevronRight', 'sm muted')}</button>
      <button type="button" class="row pick" data-q="elec"><span>${tile('bolt', 'var(--elec)')} Carregamento</span>${icon('chevronRight', 'sm muted')}</button>
    </div>`,
    onMount: (form) => form.addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]')?.dataset.q;
      if (q) (q === 'elec' ? chargeForm : fuelForm)();
    })
  });
}

function maintForm(existing) {
  const c = car();
  const m = existing || {};
  const isNew = !existing;
  const mid = m.id || uid();
  let inv = [...(m.invoices || [])];
  const added = [];
  const cats = Object.fromEntries(Object.entries(MAINT_CATS).map(([k, v]) => [k, v.label]));
  const invBlock = () => `<div class="group inv-group" data-inv>
      ${inv.length ? `<div class="inv">${inv.map((x) => `<div class="inv-th" data-path="${U.esc(x.path)}"><img alt=""><button type="button" class="inv-x" data-inv-del="${U.esc(x.path)}" aria-label="Apagar fatura">×</button></div>`).join('')}</div>` : ''}
      <button type="button" class="row inv-row" data-inv-add>${menuTile('camera')}<span>${inv.length ? 'Adicionar outra fatura' : 'Adicionar foto da fatura'}</span>${icon('plus', 'sm accent-ico')}</button>
    </div>`;
  const loadThumbs = (form) => form.querySelectorAll('.inv-th').forEach((el) => {
    invoiceUrl(el.dataset.path).then((u) => { const im = el.querySelector('img'); if (im) im.src = u; }).catch(() => el.classList.add('err'));
  });
  openSheet({
    onMount: (form) => {
      loadThumbs(form);
      form.addEventListener('click', async (e) => {
        const del = e.target.closest('[data-inv-del]');
        if (del) {
          if (!confirm('Apagar esta foto da fatura?')) return;
          const p = del.dataset.invDel;
          inv = inv.filter((x) => x.path !== p);
          if (added.includes(p)) removeInvoices([p]).catch(() => {});
          form.querySelector('[data-inv]').outerHTML = invBlock();
          loadThumbs(form);
          return;
        }
        if (e.target.closest('[data-inv-th]') || e.target.closest('.inv-th img')) { viewInvoice(e.target.closest('.inv-th').dataset.path); return; }
        if (!e.target.closest('[data-inv-add]')) return;
        if (!loggedIn()) { toast('Cria conta ou entra para guardares fotos das faturas'); return; }
        const f = await pickFile();
        if (!f) return;
        toast('A enviar a fatura…');
        try {
          const blob = await fitJpeg(f);
          const path = `${sync.state.user.id}/${c.id}/${mid}-${Date.now().toString(36)}.jpg`;
          const { error } = await sb().storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
          if (error) throw error;
          invUrls.set(path, URL.createObjectURL(blob));
          inv.push({ path, t: Date.now() });
          added.push(path);
          form.querySelector('[data-inv]').outerHTML = invBlock();
          loadThumbs(form);
          toast('Fatura guardada');
        } catch (err) { toast(authError(err)); }
      });
    },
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
      group(`<div class="row block">${area('notes', m.notes, 'Peças trocadas, garantia, etc.')}</div>`) +
      `<p class="group-head">Faturas</p>${invBlock()}<p class="group-foot">Guardadas na tua conta, só tu (e a família, no carro de família) as vês.</p>`,
    onSubmit: (d, form) => {
      const cost = U.parseNum(d.cost);
      if (cost == null) return invalid(form, 'cost', 'Indica o custo (pode ser 0)');
      if (!d.date) return invalid(form, 'date', 'Indica a data');
      const removed = (m.invoices || []).filter((x) => !inv.some((y) => y.path === x.path)).map((x) => x.path);
      if (removed.length) removeInvoices(removed).catch(() => {});
      const data = { category: d.category, desc: d.desc.trim(), cost, date: d.date, km: U.parseNum(d.km), shop: d.shop.trim(), notes: d.notes.trim(), invoices: inv };
      if (isNew) {
        S.maint.push({ id: mid, carId: c.id, ...data });
        // Registaste a mudança de óleo / pneus / revisão: o lembrete por km avança sozinho
        const r = activeReminders().find((x) => x.carId === c.id && x.type === data.category && x.dueKm);
        if (r) {
          const at = data.km || currentKm(c);
          const months = remMode(r) === 'both' && REPEAT_MONTHS[r.repeat];
          if (r.everyKm || months) {
            S.reminders.push({ ...r, id: uid(), done: true, doneAt: data.date });
            if (r.everyKm) r.dueKm = at + r.everyKm;
            if (months) r.dueDate = U.addMonths(data.date, months);
          } else { r.done = true; r.doneAt = data.date; }
        }
      }
      else Object.assign(existing, data);
      bumpKm(c, data.km);
      toast(isNew ? 'Manutenção registada' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar esta manutenção?')) return;
      removeInvoices([...(existing.invoices || []).map((x) => x.path), ...added]).catch(() => {});
      drop('maint', existing.id);
      closeSheet();
      commit();
    }
  });
}

function suggestDue(type, carId) {
  const c = carById(carId);
  if (!c) return '';
  if (type === 'seguro' && c.insuranceDate) return c.insuranceDate;
  if (!c.firstReg) return '';
  if (type === 'inspecao') return U.nextInspection(c.firstReg, undefined, c.category) || '';
  if (type === 'iuc') return U.nextIUC(c.firstReg) || '';
  return '';
}

function remForm(existing, presetType) {
  const r = existing || {};
  const isNew = !existing;
  const types = Object.fromEntries(Object.entries(REM_TYPES).map(([k, v]) => [k, v.label]));
  const cars = Object.fromEntries(S.cars.map((c) => [c.id, carName(c)]));
  const carId = r.carId || car()?.id;
  const type = r.type || presetType || 'inspecao';
  openSheet({
    title: isNew ? 'Novo lembrete' : 'Editar lembrete',
    body:
      group(
        row('Tipo', select('type', types, type)) +
        row('Título', text('title', r.title, 'Opcional')) +
        (S.cars.length > 1 ? row('Carro', select('carId', cars, carId)) : `<input type="hidden" name="carId" value="${carId}">`)
      ) +
      group(row('Quando', select('mode', { date: 'Numa data', km: 'Aos quilómetros', both: 'O que vier primeiro' }, isNew ? (KM_DEFAULTS[type] ? 'both' : 'date') : remMode(r)))) +
      `<div class="only-date">${group(
        row('Data limite', date('dueDate', remMode(r) === 'km' ? '' : r.dueDate || (isNew ? suggestDue(type, carId) : ''))) +
        row('Repetir', select('repeat', REPEATS, r.repeat || 'yearly')),
        'Para inspeção, IUC e seguro, a data é sugerida a partir dos dados do carro.'
      )}</div>` +
      `<div class="only-km">${group(
        row('Aos km', intIn('dueKm', r.dueKm || '', 'Ex.: 190000')) +
        row('Repetir a cada (km)', intIn('everyKm', r.everyKm || '', 'Opcional')),
        'Ex.: correia a cada 60 000 km ou 5 anos: escolhe “O que vier primeiro”. A app avisa quando faltarem 1000 km (pelos km dos teus registos) ou quando a data estiver perto.'
      )}</div>` +
      group(`<div class="row block">${area('notes', r.notes)}</div>`),
    onMount: (form) => {
      const upd = () => {
        const s = suggestDue(form.elements.type.value, form.elements.carId.value);
        if (s && isNew) form.elements.dueDate.value = s;
        if (isNew && form.elements.type.value === 'pressao') {
          form.elements.mode.value = 'date';
          form.elements.repeat.value = 'monthly';
          form.elements.dueDate.value = U.addMonths(U.todayISO(), 1);
          form.dataset.mode = 'date';
        }
        if (isNew && form.elements.type.value === 'seguro') {
          const c = carById(form.elements.carId.value);
          if (c?.insurancePay) form.elements.repeat.value = c.insurancePay;
        }
      };
      const mode = () => { form.dataset.mode = form.elements.mode.value; };
      // Sugestão de km para óleo, pneus, correia e revisão
      const kmSug = () => {
        const t = form.elements.type.value;
        const every = KM_DEFAULTS[t];
        const c = carById(form.elements.carId.value);
        if (!isNew || !every || !c) return;
        form.elements.mode.value = 'both';
        form.elements.everyKm.value = every;
        form.elements.dueKm.value = (currentKm(c) || 0) + every;
        form.elements.repeat.value = TIME_DEFAULTS[t] || 'yearly';
        form.elements.dueDate.value = U.addMonths(U.todayISO(), REPEAT_MONTHS[TIME_DEFAULTS[t] || 'yearly']);
        mode();
      };
      form.elements.mode.addEventListener('change', mode);
      form.elements.type.addEventListener('change', () => { upd(); kmSug(); });
      form.elements.carId.addEventListener('change', upd);
      mode();
      if (isNew) kmSug();
    },
    onSubmit: (d, form) => {
      let data;
      if (d.mode === 'both') {
        const dueKm = U.parseNum(d.dueKm);
        if (!dueKm) return invalid(form, 'dueKm', 'Indica aos quantos km');
        if (!d.dueDate) return invalid(form, 'dueDate', 'Indica a data limite');
        data = { mode: 'both', type: d.type, title: d.title.trim(), carId: d.carId, dueKm, everyKm: U.parseNum(d.everyKm) || null, dueDate: d.dueDate, repeat: d.repeat, notes: d.notes.trim() };
      } else if (d.mode === 'km') {
        const dueKm = U.parseNum(d.dueKm);
        if (!dueKm) return invalid(form, 'dueKm', 'Indica aos quantos km');
        data = { mode: 'km', type: d.type, title: d.title.trim(), carId: d.carId, dueKm, everyKm: U.parseNum(d.everyKm) || null, repeat: 'none', notes: d.notes.trim() };
        data.dueDate = kmEstimate(data) || U.addMonths(U.todayISO(), 12);
      } else {
        if (!d.dueDate) return invalid(form, 'dueDate', 'Indica a data limite');
        data = { mode: 'date', type: d.type, title: d.title.trim(), carId: d.carId, dueDate: d.dueDate, repeat: d.repeat, notes: d.notes.trim(), dueKm: null, everyKm: null };
      }
      if (isNew) S.reminders.push({ id: uid(), done: false, ...data });
      else Object.assign(existing, data, { done: false });
      // Mantém os dados do seguro do carro alinhados com o lembrete
      if (existing?.auto === 'seguro') {
        const c = carById(existing.carId);
        if (c) { c.insuranceDate = existing.dueDate; if (REPEAT_MONTHS[existing.repeat] && INS_PAY[existing.repeat]) c.insurancePay = existing.repeat; }
      }
      toast(isNew ? 'Lembrete criado' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar este lembrete?')) return;
      drop('reminders', existing.id);
      closeSheet();
      commit();
    }
  });
}

function markDone(r) {
  const c = carById(r.carId);
  if (remMode(r) === 'both') {
    const months = REPEAT_MONTHS[r.repeat];
    if (r.everyKm || months) {
      S.reminders.push({ ...r, id: uid(), done: true, doneAt: U.todayISO() });
      if (r.everyKm) r.dueKm = (c ? currentKm(c) : r.dueKm) + r.everyKm;
      if (months) r.dueDate = U.addMonths(U.todayISO(), months);
      toast(`Feito! Próximo aos ${U.km(r.dueKm)} ou a ${U.dateShort(r.dueDate)}`);
    } else { r.done = true; r.doneAt = U.todayISO(); toast('Marcado como feito'); }
    commit();
    return;
  }
  if (r.dueKm) {
    if (r.everyKm) {
      S.reminders.push({ ...r, id: uid(), done: true, doneAt: U.todayISO() });
      r.dueKm = (c ? currentKm(c) : r.dueKm) + r.everyKm;
      toast(`Feito! Próximo aos ${U.km(r.dueKm)}`);
    } else { r.done = true; r.doneAt = U.todayISO(); toast('Marcado como feito'); }
    commit();
    return;
  }
  let next = null;
  if (r.type === 'inspecao' && c?.firstReg && r.repeat !== 'none')
    next = U.nextInspection(c.firstReg, U.toISO(new Date(U.fromISO(r.dueDate).getTime() + 86400000)), c.category);
  else if (REPEAT_MONTHS[r.repeat]) next = U.addMonths(r.dueDate, REPEAT_MONTHS[r.repeat]);

  if (next) {
    S.reminders.push({ ...r, id: uid(), auto: undefined, done: true, doneAt: U.todayISO() });
    r.dueDate = next;
    if (r.auto === 'seguro' && c) c.insuranceDate = next;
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
        <span><b>${U.esc(carName(c))}</b> ${plate(c.plate, c.firstReg)}</span>
        ${c.id === car()?.id ? icon('check', 'accent') : ''}
      </button>`).join('')}</div>
      <button type="button" class="btn plain wide" data-goto-profile>${icon('car')}Gerir carros</button>`,
    onMount: (form) => {
      form.addEventListener('click', (e) => {
        const p = e.target.closest('[data-pick]');
        if (p) { S.activeCarId = p.dataset.pick; closeSheet(); commit(); }
        if (e.target.closest('[data-goto-profile]')) { closeSheet(); goto('profile'); }
      });
    }
  });
}

// No separador Manutenção, o + pergunta se é uma manutenção ou outra despesa
function maintChooser() {
  openSheet({
    title: 'Adicionar',
    body: `<div class="group">
      <button type="button" class="row pick" data-q="maint"><span>${tile('wrench', 'var(--maint)')} Manutenção</span>${icon('chevronRight', 'sm muted')}</button>
      <button type="button" class="row pick" data-q="exp"><span>${tile('euro', EXP_COLOR)} Outra despesa</span>${icon('chevronRight', 'sm muted')}</button>
    </div>
    <p class="group-foot">Outras despesas: portagens, estacionamento, lavagens, seguro, IUC, multas… Entram no custo total e no custo por km.</p>`,
    onMount: (form) => form.addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]')?.dataset.q;
      if (q) (q === 'exp' ? expenseForm : maintForm)();
    })
  });
}

function expenseForm(existing) {
  const c = existing ? carById(existing.carId) || car() : car();
  const x = existing || {};
  const isNew = !existing;
  const cats = Object.fromEntries(Object.entries(EXP_CATS).map(([k, v]) => [k, v.label]));
  openSheet({
    title: isNew ? 'Outra despesa' : 'Editar despesa',
    body:
      group(
        row('Tipo', select('category', cats, x.category || 'portagens')) +
        row('Descrição', text('desc', x.desc, 'Opcional')) +
        row('Valor (€)', dec('amount', x.amount, '0,00'))
      ) +
      group(row('Data', date('date', x.date || U.todayISO()))) +
      group(`<div class="row block">${area('notes', x.notes)}</div>`),
    onSubmit: (d, form) => {
      const amount = U.parseNum(d.amount);
      if (amount == null) return invalid(form, 'amount', 'Indica o valor');
      if (!d.date) return invalid(form, 'date', 'Indica a data');
      const data = { category: d.category, desc: d.desc.trim(), amount, date: d.date, notes: d.notes.trim() };
      if (isNew) S.expenses.push({ id: uid(), carId: c.id, ...data });
      else Object.assign(existing, data);
      toast(isNew ? 'Despesa registada' : 'Guardado');
      commit();
    },
    onDelete: isNew ? null : () => {
      if (!confirm('Apagar esta despesa?')) return;
      drop('expenses', existing.id);
      closeSheet();
      commit();
    }
  });
}

function quickAdd() {
  openSheet({
    title: 'Adicionar',
    body: `<div class="group">
      ${usesFuel(car()) ? `<button type="button" class="row pick" data-q="fuel"><span>${tile('fuel', 'var(--fuel)')} Abastecimento</span>${icon('chevronRight', 'sm muted')}</button>` : ''}
      ${usesElec(car()) ? `<button type="button" class="row pick" data-q="elec"><span>${tile('bolt', 'var(--elec)')} Carregamento</span>${icon('chevronRight', 'sm muted')}</button>` : ''}
      <button type="button" class="row pick" data-q="maint"><span>${tile('wrench', 'var(--maint)')} Manutenção</span>${icon('chevronRight', 'sm muted')}</button>
      <button type="button" class="row pick" data-q="exp"><span>${tile('euro', EXP_COLOR)} Outra despesa</span>${icon('chevronRight', 'sm muted')}</button>
      <button type="button" class="row pick" data-q="rem"><span>${menuTile('bell')} Lembrete</span>${icon('chevronRight', 'sm muted')}</button>
    </div>`,
    onMount: (form) => form.addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]')?.dataset.q;
      if (q) ({ fuel: fuelForm, elec: chargeForm, maint: maintForm, exp: expenseForm, rem: remForm })[q]();
    })
  });
}

// ------------------------------------------------------------------
// Conta
// ------------------------------------------------------------------
const setBusy = (form, on) => {
  const b = form.querySelector('[type="submit"]');
  if (!b) return;
  if (on) { b.dataset.label = b.textContent; b.textContent = 'Aguarda…'; b.disabled = true; }
  else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
};
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// Regras para passwords novas
const COMMON_PW = ['password', 'password1', '12345678', '123456789', '1234567890', 'qwerty123', 'qwertyuiop', 'abcd1234', 'aaaaaaaa', '11111111', 'iloveyou', 'benfica1', 'portugal', 'portugal1', 'porto123', 'sporting1', 'vitas123'];
function passwordProblem(pw, email = '') {
  if (pw.length < 8) return 'A password precisa de pelo menos 8 caracteres';
  if (pw.length > 72) return 'Password demasiado comprida (máximo 72 caracteres)';
  // Igual às regras do servidor (Supabase): minúscula, maiúscula, número e símbolo
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) return 'Usa letras maiúsculas e minúsculas na password';
  if (!/\d/.test(pw)) return 'Põe pelo menos um número na password';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Põe pelo menos um símbolo na password (ex.: ! ? # .)';
  const low = pw.toLowerCase();
  if (COMMON_PW.includes(low) || /^(.)\1+$/.test(pw)) return 'Essa password é demasiado fácil de adivinhar';
  const user = email.split('@')[0].toLowerCase();
  if (user.length >= 4 && low.includes(user)) return 'A password não pode ter o teu email';
  return '';
}
let loginFails = 0;
let loginLock = 0;

async function doAuth(form, login, done) {
  const email = form.elements.email.value.trim();
  const pw = form.elements.password.value || '';
  if (!validEmail(email)) return invalid(form, 'email', 'Email inválido');
  // Para entrar aceita as passwords antigas (o Supabase permitia 6 caracteres)
  if (login && pw.length < 6) return invalid(form, 'password', 'Password inválida');
  if (!login) { const bad = passwordProblem(pw, email); if (bad) return invalid(form, 'password', bad); }
  if (login && Date.now() < loginLock) return toast(`Demasiadas tentativas. Espera ${Math.ceil((loginLock - Date.now()) / 1000)} s`);
  setBusy(form, true);
  try {
    if (login) {
      try { await sync.signIn(email, pw); }
      catch (err) {
        // Cada tentativa errada aumenta a espera (o Supabase também limita no servidor)
        loginFails++;
        if (loginFails >= 3) loginLock = Date.now() + Math.min(300, 15 * 2 ** (loginFails - 3)) * 1000;
        throw err;
      }
      loginFails = 0;
      localStorage.removeItem('vitas:guest');
      if (await sync.needsCode().catch(() => false)) { askCode(true); return; }
      done && done();
      toast('Sessão iniciada');
    } else {
      const active = await sync.signUp(email, pw);
      localStorage.removeItem('vitas:guest');
      done && done();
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
}

async function doForgot(form) {
  const email = form.elements.email.value.trim();
  if (!validEmail(email)) return invalid(form, 'email', 'Escreve primeiro o teu email');
  try { await sync.resetPassword(email); toast('Enviámos um email para recuperares a password'); }
  catch (err) { toast(authError(err)); }
}

// Formulário do ecrã de boas-vindas
function bindAuthForm(form) {
  form.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m && m.dataset.mode !== ui.authMode) { ui.authMode = m.dataset.mode; render(); }
    if (e.target.closest('[data-forgot]')) doForgot(form);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    doAuth(form, ui.authMode === 'login');
  });
}

// Formulário de conta dentro de uma folha (a partir do Perfil)
function authSheet(mode = 'login') {
  const login = mode === 'login';
  openSheet({
    title: login ? 'Entrar' : 'Criar conta',
    submit: login ? 'Entrar' : 'Criar',
    body: authFields(login) +
      `<p class="group-foot">${login ? 'Os dados deste aparelho juntam-se aos da tua conta.' : 'Os dados ficam no aparelho e também na tua conta.'}</p>` +
      (login ? `<button type="button" class="btn plain wide" data-forgot>Esqueci-me da password</button>` : ''),
    onMount: (form) => {
      form.addEventListener('click', (e) => {
        const m = e.target.closest('[data-mode]');
        if (m && m.dataset.mode !== mode) authSheet(m.dataset.mode);
        if (e.target.closest('[data-forgot]')) doForgot(form);
      });
    },
    onSubmit: (d, form) => { doAuth(form, login, closeSheet); return false; }
  });
}

function newPasswordSheet() {
  openSheet({
    title: 'Nova password',
    body: group(row('Nova password', `<input type="password" name="password" autocomplete="new-password" placeholder="8+ caracteres">`), 'Pelo menos 8 caracteres, com maiúsculas, minúsculas, um número e um símbolo.'),
    onSubmit: (d, form) => {
      const bad = passwordProblem(d.password || '', sync.state.user?.email || '');
      if (bad) return invalid(form, 'password', bad);
      setBusy(form, true);
      sync.updatePassword(d.password)
        .then(() => { closeSheet(); toast('Password alterada'); })
        .catch((err) => { toast(authError(err)); setBusy(form, false); });
      return false;
    }
  });
}

// ------------------------------------------------------------------
// Verificação em dois passos
// ------------------------------------------------------------------
function refreshMfa() {
  if (!loggedIn()) return;
  sync.mfaEnabled().then((on) => { if (ui.mfa !== on) { ui.mfa = on; if (ui.tab === 'profile') render(); } }).catch(() => {});
}
const codeInput = `<input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="123456">`;

// Pede o código ao entrar (ou ao abrir a app com a sessão a meio)
let askingCode = false;
function askCode(fromLogin = false) {
  if (askingCode && $('#sheet').classList.contains('open')) return;
  if (!fromLogin && $('#sheet').classList.contains('open')) return;
  askingCode = true;
  openSheet({
    title: 'Código de verificação',
    submit: 'Confirmar',
    body: `<div class="card note">${icon('shield', 'green')}<p>Abre a tua app de autenticação e escreve o código de 6 números da Vitas.</p></div>` +
      group(row('Código', codeInput)) +
      `<button type="button" class="btn plain wide" data-logout-code>Terminar sessão</button>`,
    onMount: (form) => {
      form.elements.code.focus();
      form.addEventListener('click', (e) => { if (e.target.closest('[data-logout-code]')) { askingCode = false; closeSheet(); sync.signOut(); } });
    },
    onSubmit: (d, form) => {
      if (!/^\d{6}$/.test((d.code || '').replace(/\s/g, ''))) return invalid(form, 'code', 'O código tem 6 números');
      setBusy(form, true);
      sync.mfaVerify(d.code)
        .then(() => { askingCode = false; ui.mfa = true; closeSheet(); toast('Sessão iniciada'); })
        .catch((err) => { toast(authError(err)); setBusy(form, false); form.elements.code.value = ''; });
      return false;
    }
  });
}

async function mfaSheet() {
  if (!loggedIn()) return;
  openSheet({ title: 'Dois passos', body: loadingBody() });
  const seq = sheetSeq;
  let on;
  try { on = await sync.mfaEnabled(); } catch (err) { if (seq === sheetSeq) toast(authError(err)); return; }
  if (seq !== sheetSeq) return;
  ui.mfa = on;
  if (on) {
    openSheet({
      title: 'Dois passos',
      still: true,
      body: `<div class="card note">${icon('check', 'green')}<p>A verificação em dois passos está <b>ligada</b>. Quando entrares num telemóvel novo, a Vitas pede-te o código da app de autenticação.</p></div>
        <button type="button" class="btn danger wide" data-mfa-off>Desligar</button>`,
      onMount: (form) => form.addEventListener('click', async (e) => {
        if (!e.target.closest('[data-mfa-off]')) return;
        if (!confirm('Desligar a verificação em dois passos? A conta fica protegida só pela password.')) return;
        try { await sync.mfaDisable(); ui.mfa = false; toast('Verificação em dois passos desligada'); closeSheet(); render(); }
        catch (err) { toast(authError(err)); }
      })
    });
    return;
  }
  let f;
  try { f = await sync.mfaStart(); } catch (err) { if (seq === sheetSeq) { toast(authError(err)); closeSheet(); } return; }
  if (seq !== sheetSeq) return;
  // O Supabase dá o QR como SVG num data: URL sem codificar; codifica-o
  const svg = /^data:image\/svg\+xml[^,]*,/.test(f.qr) ? f.qr.slice(f.qr.indexOf(',') + 1) : '';
  const qrOk = svg.trim().startsWith('<svg');
  const qrSrc = qrOk ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : '';
  openSheet({
    title: 'Dois passos',
    submit: 'Ligar',
    still: true,
    body: `<p class="group-foot">1. Instala uma app de autenticação (por exemplo, a app Palavras-passe do iPhone, o Google Authenticator ou o Microsoft Authenticator).</p>
      <p class="group-foot">2. Lê este código QR com essa app, ou toca em “Adicionar à app”.</p>
      ${qrOk ? `<div class="card mfa-qr"><img alt="Código QR" src="${qrSrc}"></div>` : ''}
      <a class="btn plain wide" href="${U.esc(f.uri)}">${icon('key')}Adicionar à app</a>
      <p class="group-foot">Ou escreve esta chave à mão: <b class="mfa-secret">${U.esc(f.secret.replace(/(.{4})/g, '$1 ').trim())}</b></p>
      <p class="group-foot">3. Escreve o código de 6 números que aparece na app.</p>` + group(row('Código', codeInput)),
    onSubmit: (d, form) => {
      if (!/^\d{6}$/.test((d.code || '').replace(/\s/g, ''))) return invalid(form, 'code', 'O código tem 6 números');
      setBusy(form, true);
      sync.mfaVerify(d.code, f.id)
        .then(() => { ui.mfa = true; closeSheet(); toast('Verificação em dois passos ligada'); render(); })
        .catch((err) => { toast(authError(err)); setBusy(form, false); });
      return false;
    }
  });
}

function deleteAccountSheet() {
  openSheet({
    title: 'Apagar conta',
    submit: 'Apagar',
    body: `<div class="card note">${icon('info', 'red')}<p>Isto apaga <b>para sempre</b> a tua conta e tudo o que está guardado na cloud: carros, abastecimentos, manutenções, lembretes, o teu perfil, as amizades e os carros partilhados. Não dá para desfazer.</p></div>
      <button type="button" class="btn plain wide" data-export-first>${icon('share')}Exportar uma cópia antes</button>` +
      group(row('Escreve APAGAR', `<input type="text" name="confirm" autocapitalize="characters" autocomplete="off" placeholder="APAGAR">`),
        `Conta: ${U.esc(sync.state.user?.email || '')}`),
    onMount: (form) => form.addEventListener('click', (e) => { if (e.target.closest('[data-export-first]')) exportBackup(); }),
    onSubmit: (d, form) => {
      if (d.confirm.trim().toUpperCase() !== 'APAGAR') return invalid(form, 'confirm', 'Escreve APAGAR para confirmar');
      setBusy(form, true);
      deleteMyInvoices().catch(() => {}).then(() => sync.deleteAccount())
        .then(() => {
          closeSheet();
          localStorage.removeItem('vitas:guest');
          social.forgetShares();
          ui.pendingFriends = 0;
          S = { ...empty(), settings: S.settings };
          save(S);
          ui.authMode = 'signup';
          render();
          toast('Conta apagada');
        })
        .catch((err) => { toast(authError(err)); setBusy(form, false); });
      return false;
    }
  });
}

async function logout() {
  if (!confirm('Terminar sessão? Os dados ficam guardados na tua conta e saem deste aparelho.')) return;
  try {
    await sync.signOut();
  } catch (err) {
    toast(authError(err));
    return;
  }
  localStorage.removeItem('vitas:guest');
  social.forgetShares();
  ui.pendingFriends = 0;
  S = { ...empty(), settings: S.settings };
  save(S);
  ui.authMode = 'login';
  render();
  toast('Sessão terminada');
}

// ------------------------------------------------------------------
// Amigos
// ------------------------------------------------------------------
const SHARE_DEFAULTS = { on: false, photo: true, plate: false, specs: true, km: true, consumption: true, costs: false };
const shareOf = (c) => ({ ...SHARE_DEFAULTS, ...(c.share || {}) });
// Escolhas próprias para cada amigo: { idDoAmigo: { on, photo, ... } }
const perOf = (c) => (c.share?.per && typeof c.share.per === 'object' ? c.share.per : {});
// O que um amigo concreto vê deste carro
const shareFor = (c, fid) => (perOf(c)[fid] ? { ...SHARE_DEFAULTS, ...perOf(c)[fid] } : shareOf(c));
const friendName = (f) => f.other.display_name || '@' + f.other.username;
const shareLine = (sh) => {
  if (!sh.on) return 'Não vê este carro';
  const on = Object.entries(SHARE_FIELDS).filter(([k]) => sh[k]).map(([, l]) => l.toLowerCase());
  return on.length ? `Vê: ${on.join(', ')}` : 'Vê só o nome e o modelo';
};

// O que os amigos veem de um carro, conforme as escolhas do dono
function buildShared(c, all = false, opts = null) {
  const sh = all ? { on: true, photo: true, plate: true, specs: true, km: true, consumption: true, costs: true } : opts ? { ...SHARE_DEFAULTS, ...opts } : shareOf(c);
  if (!sh.on || (!all && isMemberCar(c))) return null;
  const d = {
    name: carName(c), brand: c.brand || '', model: c.model || '', version: c.version || '',
    year: c.year || null, fuel: c.fuel || ''
  };
  if (sh.photo && c.photo) d.photo = safePhoto(c.photoThumb) || c.photo;
  if (sh.plate && c.plate) {
    d.plate = c.plate;
    // Só o mês e o ano (o que aparece na faixa amarela), nunca o dia
    if (c.firstReg) d.plateDate = c.firstReg.slice(0, 7);
  }
  if (sh.specs) {
    d.specs = Object.fromEntries(Object.entries({
      'Potência': c.hp ? `${U.num(c.hp, 0)} cv` : '',
      'Binário': c.torque ? `${U.num(c.torque, 0)} Nm` : '',
      'Cilindrada': c.cc ? `${U.num(c.cc, 0)} cm³` : '',
      'Caixa': c.gearbox ? GEARBOX[c.gearbox] : '',
      'Tração': c.drive ? DRIVE[c.drive] : '',
      'Depósito': c.tank && usesFuel(c) ? `${U.num(c.tank, 0)} L` : '',
      'Bateria': c.battery && usesElec(c) ? `${U.num(c.battery, 1)} kWh` : '',
      'Autonomia': c.range && usesElec(c) ? `${U.num(c.range, 0)} km` : '',
      'Portas': c.doors || '', 'Lugares': c.seats || '',
      'Peso': c.weight ? `${U.num(c.weight, 0)} kg` : '',
      'Pneus': c.tyres || '', 'Cor': c.color || ''
    }).filter(([, v]) => v !== '' && v != null));
    // valores em número, para comparar carros
    d.nums = Object.fromEntries(Object.entries({ hp: c.hp, torque: c.torque, cc: c.cc, weight: c.weight }).filter(([, v]) => +v > 0).map(([k, v]) => [k, +v]));
  }
  if (sh.km) d.km = currentKm(c) || null;
  if (sh.consumption) {
    const f = U.fuelStats(liquidOf(c.id));
    const e = U.elecStats(elecOf(c.id), c.battery);
    d.consumption = {
      fuel: usesFuel(c) && f.avg != null ? { avg: +f.avg.toFixed(2), estimated: !!f.estimated } : null,
      elec: usesElec(c) && e.avg != null ? { avg: +e.avg.toFixed(2), estimated: !!e.estimated } : null
    };
  }
  if (sh.costs) {
    const energy = sum(fuelOf(c.id), 'total');
    const maint = sum(maintOf(c.id), 'cost');
    const kms = [...fuelOf(c.id), ...maintOf(c.id)].map((x) => +x.km).filter(Boolean);
    const dist = kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0;
    d.costs = { energy: +energy.toFixed(2), maint: +maint.toFixed(2), perKm: dist ? +((energy + maint) / dist).toFixed(3) : null,
      maintCount: maintOf(c.id).length, repairs: maintOf(c.id).filter((m) => m.category === 'reparacao').length };
  }
  return d;
}

let sharesDirty = true;
let shareTimer = null;
function schedulePublish() {
  if (!loggedIn() || !sharesDirty || sync.state.status === 'syncing') return;
  clearTimeout(shareTimer);
  shareTimer = setTimeout(async () => {
    if (!loggedIn()) return;
    sharesDirty = false;
    const rows = [];
    S.cars.forEach((c) => {
      if (isMemberCar(c)) return;
      const d = buildShared(c);
      if (d) rows.push({ car_id: c.id, audience: 'all', data: d });
      // Partilhas só para um amigo (ou "este amigo não vê")
      Object.entries(perOf(c)).forEach(([fid, o]) => {
        if (!/^[0-9a-f-]{36}$/.test(fid)) return;
        rows.push({ car_id: c.id, audience: fid, data: (o.on && buildShared(c, false, o)) || { hidden: true } });
      });
    });
    try { await social.publishShares(sync.state.user.id, rows); }
    catch { sharesDirty = true; }
  }, 2500);
}

// Pedidos de amizade por responder (para o número na barra)
let friendCountAt = 0;
async function refreshFriendCount(force = false) {
  if (!loggedIn() || !sync.configured()) { ui.pendingFriends = 0; return; }
  if (!force && Date.now() - friendCountAt < 60000) return;
  friendCountAt = Date.now();
  try {
    const { count } = await sb().from('friendships').select('id', { count: 'exact', head: true })
      .eq('addressee', sync.state.user.id).eq('status', 'pending');
    if ((count || 0) !== ui.pendingFriends) { ui.pendingFriends = count || 0; render(); }
  } catch { /* sem rede */ }
}

const loadingBody = (txt = 'A carregar…') => `<div class="welcome"><div class="spinner"></div><p class="welcome-text">${txt}</p></div>`;
const avatar = (p) => `<span class="avatar">${U.esc((p.display_name || p.username || '?').trim()[0] || '?').toUpperCase()}</span>`;
const personLine = (p) => `<b>${U.esc(p.display_name || '@' + p.username)}</b>${p.display_name ? `<small>@${U.esc(p.username)}</small>` : ''}`;

const SHARE_FIELDS = { photo: 'Foto', plate: 'Matrícula', specs: 'Ficha técnica', km: 'Quilómetros', consumption: 'Consumo médio', costs: 'Gastos' };
const shareSummary = (c) => {
  const sh = shareOf(c);
  const per = Object.values(perOf(c));
  const extra = per.length ? ` · ${per.length} ${per.length === 1 ? 'amigo à parte' : 'amigos à parte'}` : '';
  if (!sh.on) return per.some((o) => o.on) ? 'Só com alguns amigos' : 'Não partilhado';
  const on = Object.entries(SHARE_FIELDS).filter(([k]) => sh[k]).map(([, l]) => l.toLowerCase());
  return (on.length ? `Partilhado: ${on.join(', ')}` : 'Partilhado: só nome e modelo') + extra;
};

// Linha "Partilhar com amigos" no resumo do carro
// ------------------------------------------------------------------
// Relatório para venda (PDF através da janela de impressão do sistema)
// ------------------------------------------------------------------
function reportSheet(c) {
  openSheet({
    title: 'Relatório para venda',
    submit: 'Criar PDF',
    body: group(
      row('Custos das manutenções', toggle('costs', true)) +
      row('Consumo médio', toggle('cons', true)) +
      row('N.º de quadro (VIN)', toggle('vin', !!c.vin)) +
      row('Foto do carro', toggle('photo', !!safePhoto(c.photo))),
      'Abre a janela de impressão: escolhe <b>Guardar como PDF</b> (no iPhone: Partilhar → Imprimir, ou afasta os dedos na pré-visualização e partilha).') ,
    onSubmit: (d) => { printReport(c, { costs: !!d.costs, cons: !!d.cons, vin: !!d.vin, photo: !!d.photo }); }
  });
}

function printReport(c, o) {
  const e = U.esc;
  const dd = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const maint = [...maintOf(c.id)].sort((a, b) => a.date.localeCompare(b.date) || (+a.km || 0) - (+b.km || 0));
  const insp = S.reminders.filter((r) => r.carId === c.id && r.type === 'inspecao' && r.done && r.doneAt).sort((a, b) => a.doneAt.localeCompare(b.doneAt));
  const stF = U.fuelStats(liquidOf(c.id));
  const stE = U.elecStats(elecOf(c.id), c.battery);
  const kms = [...fuelOf(c.id), ...maint, ...odoOf(c.id)].map((x) => +x.km).filter(Boolean);
  const spec = [
    ['Matrícula', c.plate], ['1.ª matrícula', c.firstReg ? `${MESES_NOME[+c.firstReg.slice(5, 7) - 1]} de ${c.firstReg.slice(0, 4)}` : ''],
    ['Ano', c.year], ['Versão', c.version], ['Quilómetros', currentKm(c) ? U.km(currentKm(c)) : ''], [usesElec(c) ? 'Energia' : 'Combustível', isEV(c) ? 'Eletricidade' : c.fuel],
    ['Cilindrada', c.cc ? `${U.num(c.cc, 0)} cm³` : ''], ['Potência', c.hp ? `${U.num(c.hp, 0)} cv` : ''], ['Binário', c.torque ? `${U.num(c.torque, 0)} Nm` : ''],
    ['Caixa', c.gearbox ? GEARBOX[c.gearbox] : ''], ['Tração', c.drive ? DRIVE[c.drive] : ''], ['Cor', c.color], ['Lugares', c.seats],
    ['Norma Euro', c.euro], ['N.º de quadro', o.vin ? c.vin : '']
  ].filter(([, v]) => v);
  const cons = o.cons ? [usesFuel(c) && stF.avg ? `${U.num(stF.avg, 1)} L/100 km` : '', usesElec(c) && stE.avg ? `${U.num(stE.avg, 1)} kWh/100 km` : ''].filter(Boolean).join(' · ') : '';
  const html = `<div class="rp">
    <header class="rp-head"><div><h1>${e(carName(c))}</h1><p>Histórico do veículo</p></div>
      <div class="rp-gen">Gerado a ${U.dateLong(U.todayISO())}<br>com a app Vitas</div></header>
    <section class="rp-car">${o.photo && safePhoto(c.photo) ? `<img src="${safePhoto(c.photo)}" alt="">` : ''}
      <table class="rp-spec">${spec.map(([k, v]) => `<tr><th>${k}</th><td>${e(v)}</td></tr>`).join('')}</table></section>
    <section class="rp-sum">
      <div><small>Manutenções registadas</small><b>${maint.length}</b></div>
      ${maint.length ? `<div><small>Desde</small><b>${dd(maint[0].date)}</b></div>` : ''}
      ${o.costs && maint.length ? `<div><small>Investido em manutenção</small><b>${U.eur(sum(maint, 'cost'))}</b></div>` : ''}
      ${cons ? `<div><small>Consumo médio</small><b>${cons}</b></div>` : ''}
      ${kms.length > 1 ? `<div><small>Km acompanhados na app</small><b>${U.km(Math.max(...kms) - Math.min(...kms))}</b></div>` : ''}
    </section>
    <h2>Manutenções</h2>
    ${maint.length ? `<table class="rp-tab"><thead><tr><th>Data</th><th>Km</th><th>Tipo</th><th>Descrição</th><th>Oficina</th>${o.costs ? '<th class="r">Custo</th>' : ''}</tr></thead>
      <tbody>${maint.map((m) => `<tr><td>${dd(m.date)}</td><td>${m.km ? U.num(m.km, 0) : '—'}</td><td>${MAINT_CATS[m.category]?.label || ''}</td>
        <td>${e(m.desc || MAINT_CATS[m.category]?.label || '')}${m.notes ? `<br><small>${e(m.notes)}</small>` : ''}</td><td>${e(m.shop || '')}</td>${o.costs ? `<td class="r">${U.eur(m.cost)}</td>` : ''}</tr>`).join('')}</tbody></table>`
      : '<p class="rp-none">Sem manutenções registadas.</p>'}
    ${insp.length ? `<h2>Inspeções feitas</h2><p>${insp.map((r) => dd(r.doneAt)).join(' · ')}</p>` : ''}
    <footer class="rp-foot">Dados introduzidos pelo dono do carro na app Vitas.</footer>
  </div>`;
  let box = document.getElementById('print');
  if (!box) { box = document.createElement('div'); box.id = 'print'; document.body.appendChild(box); }
  box.innerHTML = html;
  const clean = () => { document.body.classList.remove('printing'); box.innerHTML = ''; };
  document.body.classList.add('printing');
  window.addEventListener('afterprint', clean, { once: true });
  try { window.print(); } catch { toast('Este browser não deixa imprimir'); clean(); }
}

function shareRow(c) {
  if (!sync.configured()) return '';
  const on = shareOf(c).on;
  const fam = c.family;
  const famSub = !fam ? 'Partilha com edição: tu e a família registam no mesmo carro.'
    : fam.role === 'member' ? 'És membro: o que registares aqui fica para todos.' : 'Partilhado com edição. Toca para gerir quem pode registar.';
  return `<h4 class="section">Amigos e família</h4>
    <div class="card list">
    ${isMemberCar(c) ? '' : `<button class="item" data-action="share-car" data-id="${c.id}">${menuTile('user')}
      <span class="item-main"><b>Partilhar com amigos</b><small class="wrap">${shareSummary(c)}</small></span>
      <em class="pill ${on ? '' : 'gray'}">${on ? 'Ligado' : 'Desligado'}</em></button>`}
    <button class="item" data-action="family-car" data-id="${c.id}">${menuTile('users')}
      <span class="item-main"><b>Carro de família</b><small class="wrap">${famSub}</small></span>
      <em class="pill ${fam ? '' : 'gray'}">${fam ? (fam.role === 'member' ? 'Membro' : 'Ligado') : 'Desligado'}</em></button>
    </div>`;
}

// Carro de família: escolher que amigos podem registar neste carro
async function familySheet(c) {
  if (!loggedIn()) { toast('Cria conta ou entra para partilhares com a família'); return; }
  const uid = sync.state.user.id;
  openSheet({ title: 'Carro de família', body: '<div class="center"><div class="spinner"></div></div>', submit: '' });
  const seq = sheetSeq;
  let friends, current = [];
  try {
    friends = (await social.listFriendships(uid)).filter((f) => f.status === 'accepted');
    if (c.family?.role === 'owner') current = await family.members(c.id);
  } catch (e) {
    if (seq === sheetSeq) openSheet({ title: 'Carro de família', body: `<div class="card note">${icon('info', 'muted')}<p>${U.esc(authError(e))}</p></div>`, still: true, submit: '' });
    return;
  }
  if (seq !== sheetSeq || !$('#sheet').classList.contains('open')) return;
  const nameOf = (id) => { const f = friends.find((x) => x.otherId === id); return f ? (f.other.display_name || '@' + f.other.username) : 'Outra pessoa'; };
  if (isMemberCar(c)) {
    openSheet({
      title: 'Carro de família', still: true, submit: 'Sair deste carro',
      body: `<div class="card note">${icon('users', 'muted')}<p>Este carro é de <b>${U.esc(nameOf(c.family.owner))}</b>. Tu e os outros membros podem registar abastecimentos, manutenções, despesas e lembretes, e todos veem tudo.</p></div>
        <p class="group-foot">Se saíres, deixas de ver o carro neste telemóvel. Os registos continuam para os outros.</p>`,
      onSubmit: () => {
        if (!confirm('Sair deste carro de família?')) return false;
        family.leave(c.id, uid).then(() => scheduleFamily(0)).catch(() => toast('Sem ligação: tenta mais tarde'));
        for (const k of family.REC_KEYS) S[k] = S[k].filter((x) => x.carId !== c.id);
        S.cars = S.cars.filter((x) => x.id !== c.id);
        if (S.activeCarId === c.id) S.activeCarId = S.cars[0]?.id || null;
        commit();
        toast('Saíste do carro');
      }
    });
    return;
  }
  const body = friends.length
    ? group(friends.map((f) => row(U.esc(f.other.display_name || '@' + f.other.username), toggle(`m_${f.otherId}`, current.includes(f.otherId)))).join(''),
      'Quem escolheres vê este carro na app e pode registar nele (abastecimentos, manutenções, despesas e lembretes). Para tirar o acesso, desliga a pessoa.', 'Quem pode registar')
    : `<div class="card note">${icon('info', 'muted')}<p>Ainda não tens amigos na Vitas. Adiciona primeiro a pessoa em <b>Perfil → Amigos</b>, e depois volta aqui.</p></div>`;
  openSheet({
    title: 'Carro de família', still: true, submit: friends.length ? 'Guardar' : '',
    body: `<div class="card note">${icon('users', 'muted')}<p>Com o carro de família, tu e quem escolheres registam no <b>mesmo carro</b>. Ideal para o carro que se usa em casa.</p></div>` + body,
    onSubmit: !friends.length ? null : (d) => {
      const ids = friends.map((f) => f.otherId).filter((id) => d[`m_${id}`]);
      (async () => {
        try {
          if (!ids.length) {
            if (c.family) await family.unshare(c.id);
            delete c.family;
            toast('O carro deixou de ser de família');
          } else {
            c.updatedAt = c.updatedAt || Date.now();
            await family.share(S, uid, c.id, ids);
            c.family = { role: 'owner', owner: uid };
            toast(`Partilhado com ${ids.length} ${ids.length === 1 ? 'pessoa' : 'pessoas'}`);
          }
          commit();
          scheduleFamily(0);
        } catch (e) { toast(authError(e)); }
      })();
    }
  });
}

// Folha só com as opções de partilha de um carro
function shareSheet(c, back, anim = false) {
  if (!loggedIn()) {
    toast('Cria conta ou entra para partilhares com amigos');
    authSheet('signup');
    return;
  }
  const sh = shareOf(c);
  const readGeneral = (form) => Object.fromEntries(['on', ...Object.keys(SHARE_FIELDS)].map((k) => [k, form.elements['share_' + k].checked]));
  const friendRows = (list) => {
    const friends = list.filter((f) => f.status === 'accepted')
      .sort((a, b) => friendName(a).localeCompare(friendName(b)));
    if (!friends.length) return `<p class="group-foot">Ainda não tens amigos.</p>`;
    return `<div class="group">${friends.map((f) => {
      const own = !!perOf(c)[f.otherId];
      return `<button type="button" class="row person" data-share-friend="${f.otherId}">${avatar(f.other)}
        <span class="person-main"><b>${U.esc(friendName(f))}</b><small>${own ? shareLine(shareFor(c, f.otherId)) : 'Igual a todos'}</small></span>
        ${own ? '<em class="pill">À parte</em>' : ''}${icon('chevronRight', 'sm muted')}</button>`;
    }).join('')}</div>
    <p class="group-foot">Toca num amigo para escolher só para ele o que vê (por exemplo, mostrar os gastos só à tua mãe).</p>`;
  };
  let friendList = friendsCache?.uid === sync.state.user.id ? friendsCache.list : null;
  openSheet({
    title: 'Partilhar',
    back: anim || back === true,
    body: `<div class="card car-hero mini">${carImg(c, 'car-thumb')}<div class="car-hero-main"><b>${U.esc(carName(c))}</b>
        ${c.plate ? `<small>${U.esc(c.plate)}</small>` : ''}</div></div>
      <p class="group-head">Todos os amigos</p>
      <div class="share-box" data-share="${sh.on ? 'on' : 'off'}">` +
      group(
        row('Partilhar com todos', toggle('share_on', sh.on)) +
        `<div class="share-opts">${Object.entries(SHARE_FIELDS).map(([k, l]) => row(l, toggle('share_' + k, sh[k]))).join('')}</div>`,
        'Os amigos veem sempre o nome, a marca e o modelo. O resto só se estiver ligado. Abastecimentos, manutenções, lembretes e seguro nunca são partilhados.'
      ) + `</div>
      <p class="group-head">Cada amigo</p>
      <div data-share-friends>${friendList ? friendRows(friendList) : loadingBody()}</div>`,
    onMount: (form) => {
      form.elements.share_on.addEventListener('change', (e) => {
        form.querySelector('.share-box').dataset.share = e.target.checked ? 'on' : 'off';
      });
      const seq = sheetSeq;
      if (!friendList) social.listFriendships(sync.state.user.id).then((list) => {
        friendList = list;
        if (seq === sheetSeq) form.querySelector('[data-share-friends]').innerHTML = friendRows(list);
      }).catch(() => { if (seq === sheetSeq) form.querySelector('[data-share-friends]').innerHTML = `<p class="group-foot">Sem ligação: não deu para carregar os amigos.</p>`; });
      form.addEventListener('click', (e) => {
        const fid = e.target.closest('[data-share-friend]')?.dataset.shareFriend;
        if (!fid) return;
        // guarda o que já mudaste em "todos" antes de abrir o amigo
        c.share = { ...(c.share || {}), ...readGeneral(form) };
        const f = friendList.find((x) => x.otherId === fid);
        friendShareSheet(c, f, () => shareSheet(c, back, true));
      });
    },
    onSubmit: (d, form) => {
      c.share = { ...(c.share || {}), ...readGeneral(form) };
      toast('Partilha guardada');
      commit();
      if (typeof back === 'function') { back(true); return false; }
    }
  });
}

// O que um amigo concreto vê de um carro (à parte dos outros amigos)
function friendShareSheet(c, f, back) {
  const fid = f.otherId;
  const own = perOf(c)[fid];
  const sh = shareFor(c, fid);
  openSheet({
    title: U.esc(friendName(f)),
    body: `<button type="button" class="btn ghost small back" data-back>${icon('chevronRight', 'sm flip')}Voltar</button>
      <div class="card car-hero mini">${carImg(c, 'car-thumb')}<div class="car-hero-main"><b>${U.esc(carName(c))}</b>
        <small>O que ${U.esc(friendName(f))} vê</small></div></div>
      <div data-own="${own ? 'on' : 'off'}" class="own-box">` +
      group(row('Igual aos outros amigos', toggle('same', !own)),
        own ? '' : `Agora vê o mesmo que todos: ${shareLine(shareOf(c)).replace(/^V/, 'v')}.`) +
      `<div class="own-opts"><div class="share-box" data-share="${sh.on ? 'on' : 'off'}">` +
      group(
        row(`Partilhar com ${U.esc(friendName(f))}`, toggle('share_on', sh.on)) +
        `<div class="share-opts">${Object.entries(SHARE_FIELDS).map(([k, l]) => row(l, toggle('share_' + k, sh[k]))).join('')}</div>`,
        'Só esta pessoa vê o que ligares aqui. Os outros amigos continuam a ver o que escolheste para todos.'
      ) + `</div></div></div>`,
    onMount: (form) => {
      form.elements.same.addEventListener('change', (e) => { form.querySelector('.own-box').dataset.own = e.target.checked ? 'off' : 'on'; });
      form.elements.share_on.addEventListener('change', (e) => { form.querySelector('.own-opts .share-box').dataset.share = e.target.checked ? 'on' : 'off'; });
      form.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) back(true); });
    },
    onSubmit: (d, form) => {
      const per = { ...perOf(c) };
      if (form.elements.same.checked) delete per[fid];
      else per[fid] = Object.fromEntries(['on', ...Object.keys(SHARE_FIELDS)].map((k) => [k, form.elements['share_' + k].checked]));
      c.share = { ...(c.share || {}), per };
      commit();
      toast(form.elements.same.checked ? `${friendName(f)} vê o mesmo que todos` : `Guardado só para ${friendName(f)}`);
      back(true);
      return false;
    }
  });
}

// Os dados dos amigos ficam em memória: ao navegar, o ecrã aparece logo
// (com animação) e é atualizado em silêncio quando chegam os dados novos.
let friendsCache = null;
const friendCarsCache = new Map();

async function friendsSheet(back = false, refresh = false) {
  if (!loggedIn()) {
    toast('Cria conta ou entra para adicionares amigos');
    authSheet('signup');
    return;
  }
  const uid = sync.state.user.id;
  if (friendsCache?.uid !== uid) friendsCache = null;
  let seq;
  if (friendsCache && !refresh) { renderFriends(friendsCache, { back }); seq = sheetSeq; }
  else if (!refresh) { openSheet({ title: 'Amigos', body: loadingBody(), back }); seq = sheetSeq; }
  else seq = sheetSeq;
  let me, list;
  try {
    [me, list] = await Promise.all([social.myProfile(uid), social.listFriendships(uid)]);
  } catch (err) {
    if (seq !== sheetSeq) return;
    if (!friendsCache) openSheet({ title: 'Amigos', body: `<div class="card note">${icon('info', 'muted')}<p>${U.esc(authError(err))}</p></div>`, still: true });
    return;
  }
  if (seq !== sheetSeq) return; // o utilizador já foi para outro ecrã
  if (!me) return usernameSheet(null, true);
  const fresh = { uid, me, list };
  const same = friendsCache && JSON.stringify(friendsCache.list) === JSON.stringify(list) && JSON.stringify(friendsCache.me) === JSON.stringify(me);
  friendsCache = fresh;
  if (!same || refresh) renderFriends(fresh, { still: true });
}

function renderFriends({ uid, me, list }, { back = false, still = false } = {}) {
  const incoming = list.filter((f) => f.status === 'pending' && f.incoming);
  const outgoing = list.filter((f) => f.status === 'pending' && !f.incoming);
  const friends = list.filter((f) => f.status === 'accepted')
    .sort((a, b) => (a.other.display_name || a.other.username).localeCompare(b.other.display_name || b.other.username));
  if (ui.pendingFriends !== incoming.length) { ui.pendingFriends = incoming.length; render(); }

  openSheet({
    title: 'Amigos',
    back,
    still,
    body: `
      <div class="card list me-card">
        <button type="button" class="item" data-edit-profile>${avatar(me)}
          <span class="item-main">${personLine(me)}<small class="wrap">Os teus amigos encontram-te por este nome de utilizador.</small></span>
          ${icon('chevronRight', 'sm muted')}</button>
      </div>
      <p class="group-head">Adicionar amigo</p>
      <div class="group add-friend">
        <label class="row"><span>@</span><input type="text" name="friend" placeholder="nome de utilizador" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
      </div>
      <button type="button" class="btn primary wide" data-add-friend>${icon('plus')}Enviar pedido</button>
      ${incoming.length ? `<p class="group-head">Pedidos recebidos</p>
        <div class="group">${incoming.map((f) => `<div class="row person">${avatar(f.other)}<span class="person-main">${personLine(f.other)}</span>
          <button type="button" class="btn small" data-accept="${f.id}">Aceitar</button>
          <button type="button" class="btn small ghost" data-decline="${f.id}">Recusar</button></div>`).join('')}</div>` : ''}
      <p class="group-head">Os teus amigos</p>
      ${friends.length
        ? `<div class="group">${friends.map((f) => `<button type="button" class="row person" data-friend="${f.id}">${avatar(f.other)}
            <span class="person-main">${personLine(f.other)}</span>${icon('chevronRight', 'sm muted')}</button>`).join('')}</div>`
        : `<p class="group-foot">Ainda não tens amigos. Envia um pedido com o nome de utilizador de alguém.</p>`}
      ${outgoing.length ? `<p class="group-head">Pedidos enviados</p>
        <div class="group">${outgoing.map((f) => `<div class="row person">${avatar(f.other)}<span class="person-main">${personLine(f.other)}<small>À espera de resposta</small></span>
          <button type="button" class="btn small ghost" data-decline="${f.id}">Cancelar</button></div>`).join('')}</div>` : ''}
      <p class="group-head">O que partilhas</p>
      <div class="group">${S.cars.map((c) => `<button type="button" class="row person" data-share-car="${c.id}">${carImg(c, 'car-thumb')}
        <span class="person-main"><b>${U.esc(carName(c))}</b><small>${shareSummary(c)}</small></span>${icon('chevronRight', 'sm muted')}</button>`).join('')}</div>
      <p class="group-foot">Os amigos só veem os carros que partilhares, e só o que escolheres mostrar.</p>`,
    onMount: (form) => {
      const add = async () => {
        const name = social.cleanUsername(form.elements.friend.value);
        if (!social.validUsername(name)) return invalid(form, 'friend', 'Nome de utilizador inválido');
        if (name === me.username) return invalid(form, 'friend', 'Esse és tu!');
        try {
          const other = await social.findUser(name);
          if (!other) return invalid(form, 'friend', `Não existe ninguém com o nome @${name}`);
          await social.sendRequest(uid, other.id);
          toast(`Pedido enviado a @${name}`);
          friendsSheet(false, true);
        } catch (err) { toast(authError(err)); }
      };
      form.elements.friend.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
      form.addEventListener('click', async (e) => {
        const t = e.target;
        if (t.closest('[data-add-friend]')) return add();
        if (t.closest('[data-edit-profile]')) return usernameSheet(me);
        const sc = t.closest('[data-share-car]')?.dataset.shareCar;
        if (sc) return shareSheet(carById(sc), friendsSheet);
        const acc = t.closest('[data-accept]')?.dataset.accept;
        const dec = t.closest('[data-decline]')?.dataset.decline;
        const fr = t.closest('[data-friend]')?.dataset.friend;
        try {
          if (acc) { await social.accept(acc); toast('Pedido aceite'); friendsSheet(false, true); }
          if (dec) { await social.remove(dec); friendsSheet(false, true); }
          if (fr) friendCarsSheet(friends.find((x) => x.id === fr));
        } catch (err) { toast(authError(err)); }
      });
    }
  });
}

function usernameSheet(me, first = false) {
  openSheet({
    title: first ? 'Cria o teu perfil' : 'O teu perfil',
    body:
      (first ? `<p class="group-foot">Escolhe um nome de utilizador para os teus amigos te encontrarem.</p>` : '') +
      group(
        row('Utilizador', `<input type="text" name="username" value="${U.esc(me?.username || '')}" placeholder="ex.: goncalo_m" autocapitalize="off" autocomplete="off" spellcheck="false">`) +
        row('Nome', text('display', me?.display_name, 'Opcional')),
        'Entre 3 e 20 caracteres: letras minúsculas, números, ponto ou _.'
      ),
    submit: 'Guardar',
    onSubmit: (d, form) => {
      const u = social.cleanUsername(d.username);
      if (!social.validUsername(u)) return invalid(form, 'username', 'Nome de utilizador inválido');
      setBusy(form, true);
      social.saveProfile(sync.state.user.id, u, d.display.trim())
        .then(() => { toast('Perfil guardado'); friendsSheet(); })
        .catch((err) => { toast(authError(err)); setBusy(form, false); });
      return false;
    }
  });
}

async function friendCarsSheet(f) {
  const p = f.other;
  const cached = friendCarsCache.get(p.id);
  if (cached) renderFriendCars(f, cached);
  else openSheet({ title: U.esc(p.display_name || '@' + p.username), body: loadingBody() });
  const seq = sheetSeq;
  let cars;
  try { cars = await social.friendCars(p.id); }
  catch (err) { if (seq === sheetSeq && !cached) { toast(authError(err)); friendsSheet(true); } return; }
  if (seq !== sheetSeq) return;
  friendCarsCache.set(p.id, cars);
  if (!cached || JSON.stringify(cached) !== JSON.stringify(cars)) renderFriendCars(f, cars, true);
}

// ------------------------------------------------------------------
// Comparar o meu carro com o de um amigo (com o que ele partilha)
// ------------------------------------------------------------------
function compareSheet(f, cars, idx, mineId = S.activeCarId) {
  const p = f.other;
  const them = cars[idx]?.data || {};
  const meCar = carById(mineId) || car();
  const me = buildShared(meCar, true);
  // números da ficha (versões antigas só tinham o texto, ex.: "110 cv")
  const SPEC_KEY = { hp: 'Potência', torque: 'Binário', cc: 'Cilindrada', weight: 'Peso' };
  const n = (d, k) => {
    if (d.nums && +d.nums[k] > 0) return +d.nums[k];
    const t = d.specs?.[SPEC_KEY[k]];
    const v = t ? parseFloat(String(t).replace(/\s/g, '').replace(',', '.')) : NaN;
    return v > 0 ? v : null;
  };
  const cons = (d) => d.consumption?.fuel?.avg ?? d.consumption?.elec?.avg ?? null;
  const consUnit = (d) => (d.consumption?.fuel ? 'L/100' : d.consumption?.elec ? 'kWh/100' : '');
  const pw = (d) => (n(d, 'weight') && n(d, 'hp') ? n(d, 'weight') / n(d, 'hp') : null);
  // [rótulo, valor meu, valor dele, formatação, quem ganha: 'max' | 'min' | null]
  const rows = [
    ['Ano', +me.year || null, +them.year || null, (v) => String(v), 'max'],
    ['Potência', n(me, 'hp'), n(them, 'hp'), (v) => `${U.num(v, 0)} cv`, 'max'],
    ['Binário', n(me, 'torque'), n(them, 'torque'), (v) => `${U.num(v, 0)} Nm`, 'max'],
    ['Cilindrada', n(me, 'cc'), n(them, 'cc'), (v) => `${U.num(v, 0)} cm³`, null],
    ['Peso', n(me, 'weight'), n(them, 'weight'), (v) => `${U.num(v, 0)} kg`, null],
    ['Peso por cavalo', pw(me), pw(them), (v) => `${U.num(v, 1)} kg/cv`, 'min'],
    ['Quilómetros', me.km || null, them.km || null, (v) => U.km(v), 'min'],
    ['Consumo médio', consUnit(me) === consUnit(them) ? cons(me) : null, consUnit(me) === consUnit(them) ? cons(them) : null, (v) => `${U.num(v, 1)} ${consUnit(me)}`, 'min'],
    ['Custo por km', me.costs?.perKm ?? null, them.costs?.perKm ?? null, (v) => `${U.num(v, 2)} €`, 'min'],
    ['Gasto em manutenção', me.costs?.maint ?? null, them.costs?.maint ?? null, (v) => U.eur(v), 'min'],
    ['Manutenções registadas', me.costs?.maintCount ?? null, them.costs?.maintCount ?? null, (v) => String(v), null],
    ['Reparações', me.costs?.repairs ?? null, them.costs?.repairs ?? null, (v) => String(v), 'min'],
    ['Gasto em combustível', me.costs?.energy ?? null, them.costs?.energy ?? null, (v) => U.eur(v), null]
  ].filter(([, a, b]) => a != null || b != null);
  let wins = 0, losses = 0;
  const body = rows.map(([label, a, b, fmt, best]) => {
    let wa = false, wb = false;
    if (best && a != null && b != null && a !== b) {
      wa = best === 'max' ? a > b : a < b;
      wb = !wa;
      if (wa) wins++; else losses++;
    }
    return `<div class="cmp-row"><b class="${wa ? 'win' : ''}">${a == null ? '—' : fmt(a)}</b><span>${label}</span><b class="${wb ? 'win' : ''}">${b == null ? '—' : fmt(b)}</b></div>`;
  }).join('');
  const name = p.display_name || '@' + p.username;
  const pick = S.cars.length > 1
    ? `<div class="group">${row('O meu carro', `<select name="mine">${S.cars.map((c) => `<option value="${c.id}" ${c.id === meCar.id ? 'selected' : ''}>${U.esc(carName(c))}</option>`).join('')}</select>`)}</div>` : '';
  openSheet({
    title: 'Comparar',
    still: true,
    body: `<button type="button" class="btn ghost small back" data-back>${icon('chevronRight', 'sm flip')}${U.esc(name)}</button>
      ${pick}
      <div class="card cmp">
        <div class="cmp-head">
          <div>${carImg(meCar, 'cmp-img')}<b>${U.esc(carName(meCar))}</b><small>Tu</small></div>
          <span class="cmp-vs">vs</span>
          <div>${carImg({ photo: them.photo }, 'cmp-img')}<b>${U.esc(carName(them))}</b><small>${U.esc(name)}</small></div>
        </div>
        ${wins + losses ? `<p class="cmp-score">${wins > losses ? `O teu ganha em <b>${wins}</b> de ${wins + losses}` : wins < losses ? `O de ${U.esc(name)} ganha em <b>${losses}</b> de ${wins + losses}` : `Empate: <b>${wins}</b> para cada um`}</p>` : ''}
        ${body || '<p class="hint wide">Ainda não há dados para comparar.</p>'}
      </div>
      <p class="group-foot">Só aparece o que ${U.esc(name)} partilha contigo (ficha técnica, km, consumos e custos). Verde = melhor. Ano e km: ganha o mais novo e o com menos km.</p>`,
    onMount: (form) => {
      form.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) renderFriendCars(f, cars, true); });
      form.elements.mine?.addEventListener('change', (e) => compareSheet(f, cars, idx, e.target.value));
    }
  });
}

function renderFriendCars(f, cars, still = false) {
  const p = f.other;
  const kv = (label, value) => (value == null || value === '' ? '' : `<div class="kv"><span>${label}</span><b>${value}</b></div>`);
  const carCard = ({ data }, i) => {
    const d = data && typeof data === 'object' ? data : {};
    const cons = d.consumption
      ? [d.consumption.fuel ? `${d.consumption.fuel.estimated ? '≈ ' : ''}${U.num(d.consumption.fuel.avg, 1)} L/100 km` : '',
         d.consumption.elec ? `${d.consumption.elec.estimated ? '≈ ' : ''}${U.num(d.consumption.elec.avg, 1)} kWh/100 km` : '']
          .filter(Boolean).join('<br>')
      : '';
    return `<div class="card friend-car">
      <div class="car-hero">
        ${carImg({ photo: d.photo }, 'car-hero-img')}
        <div class="car-hero-main"><h2>${U.esc(carName(d))}</h2>
          ${d.version || d.year ? `<small>${U.esc([d.version, d.year].filter(Boolean).join(' · '))}</small>` : ''}
          ${plate(d.plate, /^\d{4}-\d{2}$/.test(d.plateDate || '') ? `${d.plateDate}-01` : null)}</div>
      </div>
      <div class="kvs flat">
        ${kv(/Elétrico|plug-in/i.test(d.fuel || '') ? 'Energia' : 'Combustível', U.esc(d.fuel === 'Elétrico' ? 'Eletricidade' : d.fuel))}
        ${d.km ? kv('Quilómetros', U.km(d.km)) : ''}
        ${cons ? kv('Consumo médio', cons) : ''}
        ${d.costs ? kv('Gasto (combustível + manutenção)', U.eur(d.costs.energy + d.costs.maint)) : ''}
        ${d.costs?.perKm ? kv('Custo por km', U.num(d.costs.perKm, 2) + ' €/km') : ''}
        ${d.specs && typeof d.specs === 'object' ? Object.entries(d.specs).slice(0, 20).map(([k, v]) => kv(U.esc(k), U.esc(v))).join('') : ''}
      </div>
      ${S.cars.length ? `<button type="button" class="btn small wide cmp-btn" data-compare="${i}">${icon('table')}Comparar com o meu</button>` : ''}
    </div>`;
  };
  openSheet({
    title: U.esc(p.display_name || '@' + p.username),
    still,
    body: `<button type="button" class="btn ghost small back" data-back>${icon('chevronRight', 'sm flip')}Amigos</button>
      ${cars.length ? `<div class="stack">${cars.map(carCard).join('')}</div>`
        : `<div class="card empty"><div class="empty-ico">${icon('car')}</div><h3>Nada partilhado</h3><p>${U.esc(p.display_name || '@' + p.username)} ainda não partilhou nenhum carro contigo.</p></div>`}
      ${S.cars.some((c) => !isMemberCar(c)) ? `<p class="group-head">O que ${U.esc(friendName(f))} vê dos teus carros</p>
        <div class="group">${S.cars.filter((c) => !isMemberCar(c)).map((c) => `<button type="button" class="row person" data-my-share="${c.id}">${carImg(c, 'car-thumb')}
          <span class="person-main"><b>${U.esc(carName(c))}</b><small>${shareLine(shareFor(c, f.otherId))}${perOf(c)[f.otherId] ? ' · à parte' : ''}</small></span>${icon('chevronRight', 'sm muted')}</button>`).join('')}</div>` : ''}
      <button type="button" class="btn danger wide" data-unfriend>Remover amigo</button>`,
    onMount: (form) => form.addEventListener('click', async (e) => {
      if (e.target.closest('[data-back]')) friendsSheet(true);
      const mine = e.target.closest('[data-my-share]')?.dataset.myShare;
      if (mine) return friendShareSheet(carById(mine), f, () => renderFriendCars(f, cars, false));
      const cmp = e.target.closest('[data-compare]');
      if (cmp) compareSheet(f, cars, +cmp.dataset.compare);
      if (e.target.closest('[data-unfriend]')) {
        if (!confirm(`Remover ${p.display_name || '@' + p.username} dos amigos? Deixam de ver os carros um do outro.`)) return;
        try { await social.remove(f.id); toast('Amigo removido'); friendsSheet(true, false); }
        catch (err) { toast(authError(err)); }
      }
    })
  });
}

// ------------------------------------------------------------------
// Recap do ano (aparece de 1 de dezembro a 31 de janeiro)
// ------------------------------------------------------------------
// Dezembro mostra o ano que está a acabar; janeiro ainda mostra o anterior,
// para quem não abriu a app em dezembro não o perder.
function recapYear(d = new Date()) {
  if (d.getMonth() === 11) return d.getFullYear();
  if (d.getMonth() === 0) return d.getFullYear() - 1;
  return null;
}

function recapData(year) {
  const y = String(year);
  const inY = (x) => x.date && x.date.startsWith(y);
  const fuel = S.fuel.filter((f) => inY(f) && carById(f.carId));
  const maint = S.maint.filter((m) => inY(m) && carById(m.carId));
  const liquid = fuel.filter((f) => f.kind !== 'elec');
  const elec = fuel.filter((f) => f.kind === 'elec');
  if (!fuel.length && !maint.length) return null;

  // Km feitos no ano, por carro: do último registo antes do ano (ou do primeiro do ano) ao último do ano
  const perCar = S.cars.map((c) => {
    const recs = [...fuelOf(c.id), ...maintOf(c.id)].filter((x) => +x.km);
    const yr = recs.filter(inY).map((x) => +x.km);
    const before = recs.filter((x) => x.date < `${y}-01-01`).map((x) => +x.km);
    const km = yr.length ? Math.max(...yr) - (before.length ? Math.max(...before) : Math.min(...yr)) : 0;
    const st = U.fuelStats(liquidOf(c.id).filter(inY));
    const stE = U.elecStats(elecOf(c.id).filter(inY), c.battery);
    const spent = sum(fuelOf(c.id).filter(inY), 'total') + sum(maintOf(c.id).filter(inY), 'cost');
    return { c, km: Math.max(0, km), avg: st.avg, est: st.estimated, avgE: stE.avg, spent };
  }).filter((x) => x.spent > 0 || x.km > 0);

  const priced = liquid.filter((f) => f.pricePerL > 0);
  const cheapest = priced.reduce((a, f) => (!a || f.pricePerL < a.pricePerL ? f : a), null);
  const priciest = priced.reduce((a, f) => (!a || f.pricePerL > a.pricePerL ? f : a), null);
  const stations = {};
  fuel.forEach((f) => { if (f.station) stations[f.station] = (stations[f.station] || 0) + 1; });
  const fav = Object.entries(stations).sort((a, b) => b[1] - a[1])[0] || null;
  const months = {};
  fuel.forEach((f) => { const k = f.date.slice(5, 7); months[k] = (months[k] || 0) + (+f.total || 0); });
  maint.forEach((m) => { const k = m.date.slice(5, 7); months[k] = (months[k] || 0) + (+m.cost || 0); });
  const topMonth = Object.entries(months).sort((a, b) => b[1] - a[1])[0] || null;
  const biggest = maint.reduce((a, m) => (!a || +m.cost > +a.cost ? m : a), null);

  const fuelSpent = sum(liquid, 'total');
  const elecSpent = sum(elec, 'total');
  const maintSpent = sum(maint, 'cost');
  const total = fuelSpent + elecSpent + maintSpent;
  const km = perCar.reduce((a, x) => a + x.km, 0);
  return {
    year, total, fuelSpent, elecSpent, maintSpent, km,
    liters: sum(liquid, 'liters'), kwh: sum(elec, 'liters'),
    fills: liquid.length, charges: elec.length, maintCount: maint.length,
    cheapest, priciest, fav, topMonth, biggest, perCar,
    perKm: km > 0 ? total / km : null
  };
}

// Novidades da versão: aparece uma vez; depois de aberto ou fechado não volta
const NEWS_VER = '3.0';
const NEWS = [
  ['euro', EXP_COLOR, 'Outras despesas', 'Portagens, estacionamento, lavagens, seguro, IUC, multas… Entram no custo total e no custo por km. Toca em + na Manutenção.'],
  ['receipt', '#A9B2C0', 'Fotos das faturas', 'Em cada manutenção podes guardar fotos das faturas, na tua conta.'],
  ['oilcan', '#E2B25E', 'Lembretes por quilómetros', 'Óleo, pneus, correia ou revisão “aos X km”. A app avisa quando faltarem 1000 km e avança sozinha quando registas a manutenção.'],
  ['gauge', '#3DBACB', 'Autonomia, previsão e postos', 'Em Consumos: quantos km dá um depósito, quanto vais gastar este mês e qual o posto mais barato para ti.'],
  ['users', '#EE8F52', 'Carro de família', 'Partilha um carro com edição: tu e a família registam no mesmo carro. No separador Carro → Amigos e família.'],
  ['print', '#35C08E', 'Relatório para venda', 'Um PDF com o histórico do carro para mostrar a quem o compra.'],
  ['table', '#5B9BF8', 'Exportar para Excel', 'Todos os registos numa tabela, em Perfil → Cópia de segurança.']
];
function newsBanner() {
  if (!S.cars.length || S.settings.newsSeen === NEWS_VER) return '';
  return `<div class="card recap-banner news-banner">
    <button class="recap-open" data-action="news">
      <span class="recap-badge">${NEWS_VER}</span>
      <span><b>Novidades da Vitas ${NEWS_VER}</b><small>Despesas, faturas, lembretes por km, carro de família e mais.</small></span>
      ${icon('chevronRight', 'sm')}
    </button>
    <button class="recap-x" data-action="news-hide" aria-label="Fechar">×</button>
  </div>`;
}
function newsSheet() {
  S.settings.newsSeen = NEWS_VER;
  save(S);
  render();
  openSheet({
    title: `Novidades ${NEWS_VER}`,
    body: `<div class="group">${NEWS.map(([ic, col, t, d]) => `<div class="row news-row">${tile(ic, col)}<span><b>${t}</b><small>${d}</small></span></div>`).join('')}</div>`
  });
}

function recapBanner() {
  const y = recapYear();
  // Some depois de o recap ser visto (ou escondido); continua disponível no Perfil
  if (!y || S.settings.recapHidden === y || S.settings.recapSeen === y || !recapData(y)) return '';
  return `<div class="card recap-banner">
    <button class="recap-open" data-action="recap">
      <span class="recap-badge">${y}</span>
      <span><b>O teu ${y} na Vitas</b><small>Quilómetros, gastos e curiosidades do teu ano.</small></span>
      ${icon('chevronRight', 'sm')}
    </button>
    <button class="recap-x" data-action="recap-hide" aria-label="Esconder">×</button>
  </div>`;
}

const MESES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function recapSheet(year = recapYear() || new Date().getFullYear()) {
  const r = recapData(year);
  if (!r) { toast(`Ainda não tens registos de ${year}`); return; }
  if (S.settings.recapSeen !== year) { S.settings.recapSeen = year; save(S); render(); }
  const slide = (cls, inner) => `<section class="recap-card ${cls}">${inner}</section>`;
  const big = (v, unit = '') => `<div class="recap-big">${v}${unit ? `<span>${unit}</span>` : ''}</div>`;
  const slides = [
    slide('g1', `<small>O teu ano</small><h3>${year} na Vitas</h3>
      ${big(U.eur(r.total))}<p>gastos no total com ${S.cars.length > 1 ? 'os teus carros' : 'o teu carro'}.</p>
      <p class="recap-hint">Desliza para o lado →</p>`),
    r.km ? slide('g2', `<small>Estrada feita</small>${big(U.num(r.km, 0), 'km')}
      <p>${r.km >= 40075 ? 'Mais do que uma volta à Terra!' : `Dava para ir e voltar de Lisboa a Paris ${U.num(r.km / 3480, 1)} vezes.`}</p>
      ${r.perKm ? `<p>Cada km custou-te <b>${U.num(r.perKm, 2)} €</b>.</p>` : ''}`) : '',
    r.fills ? slide('g3', `<small>Combustível</small>${big(U.num(r.liters, 0), 'litros')}
      <p><b>${U.eur(r.fuelSpent)}</b> em ${r.fills} abastecimento${r.fills === 1 ? '' : 's'}.</p>
      ${r.cheapest && r.priciest && r.cheapest !== r.priciest ? `<p>O mais barato: <b>${U.num(r.cheapest.pricePerL, 3)} €/L</b> (${U.dateShort(r.cheapest.date)}).<br>O mais caro: <b>${U.num(r.priciest.pricePerL, 3)} €/L</b> (${U.dateShort(r.priciest.date)}).</p>` : ''}`) : '',
    r.charges ? slide('g4', `<small>Eletricidade</small>${big(U.num(r.kwh, 0), 'kWh')}
      <p><b>${U.eur(r.elecSpent)}</b> em ${r.charges} carregamento${r.charges === 1 ? '' : 's'}.</p>`) : '',
    r.perCar.some((x) => x.avg != null || x.avgE != null) ? slide('g5', `<small>Consumo médio</small>
      ${r.perCar.filter((x) => x.avg != null || x.avgE != null).map((x) => `<div class="recap-row"><b>${U.esc(carName(x.c))}</b>
        <span>${[x.avg != null ? `${x.est ? '≈ ' : ''}${U.num(x.avg, 1)} L/100` : '', x.avgE != null ? `${U.num(x.avgE, 1)} kWh/100` : ''].filter(Boolean).join(' · ')}</span></div>`).join('')}`) : '',
    r.maintCount ? slide('g6', `<small>Manutenção</small>${big(U.eur(r.maintSpent))}
      <p>em ${r.maintCount} intervenç${r.maintCount === 1 ? 'ão' : 'ões'}.</p>
      ${r.biggest ? `<p>A maior: <b>${U.esc(r.biggest.desc || MAINT_CATS[r.biggest.category]?.label || 'Manutenção')}</b>, ${U.eur(r.biggest.cost)}.</p>` : ''}`) : '',
    r.fav || r.topMonth ? slide('g7', `<small>Curiosidades</small>
      ${r.fav ? `<p>O teu posto favorito foi <b>${U.esc(r.fav[0])}</b>, com ${r.fav[1]} visita${r.fav[1] === 1 ? '' : 's'}.</p>` : ''}
      ${r.topMonth ? `<p>O mês mais caro foi <b>${MESES_NOME[+r.topMonth[0] - 1]}</b>, com ${U.eur(r.topMonth[1])}.</p>` : ''}`) : '',
    r.perCar.length > 1 ? slide('g2', `<small>Por carro</small>
      ${r.perCar.map((x) => `<div class="recap-row"><b>${U.esc(carName(x.c))}</b><span>${U.eur(x.spent)}${x.km ? ` · ${U.num(x.km, 0)} km` : ''}</span></div>`).join('')}`) : '',
    slide('g8', `<small>${year} acabou</small><h3>Boa estrada em ${year + 1}!</h3>
      <p>Continua a registar os abastecimentos para o recap do próximo ano ficar ainda melhor.</p>
      <button type="button" class="btn recap-share" data-recap-share>${icon('share')}Partilhar resumo</button>`)
  ].filter(Boolean);

  openSheet({
    title: `Recap ${year}`,
    body: `<div class="recap-track">${slides.join('')}</div>
      <div class="recap-dots">${slides.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>`,
    onMount: (form) => {
      const track = form.querySelector('.recap-track');
      const dots = [...form.querySelectorAll('.recap-dots i')];
      track.addEventListener('scroll', () => {
        const i = Math.round(track.scrollLeft / track.clientWidth);
        dots.forEach((d, k) => d.classList.toggle('on', k === i));
      }, { passive: true });
      form.addEventListener('click', async (e) => {
        if (!e.target.closest('[data-recap-share]')) return;
        const txt = [`O meu ${year} na Vitas 🚙`,
          `💶 ${U.eur(r.total)} gastos`,
          r.km ? `🛣️ ${U.num(r.km, 0)} km` : '',
          r.fills ? `⛽ ${U.num(r.liters, 0)} L de combustível` : '',
          r.charges ? `⚡ ${U.num(r.kwh, 0)} kWh` : '',
          r.maintCount ? `🔧 ${U.eur(r.maintSpent)} em manutenção` : ''].filter(Boolean).join('\n');
        try {
          if (navigator.share) await navigator.share({ text: txt });
          else { await navigator.clipboard.writeText(txt); toast('Resumo copiado'); }
        } catch { /* cancelado */ }
      });
    }
  });
}

// ------------------------------------------------------------------
// Instalar no ecrã principal
// ------------------------------------------------------------------
async function install() {
  if (installPrompt) {
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch { /* ignorar */ }
    installPrompt = null;
    render();
  } else installHelp();
}

function installHelp() {
  const ios = `<ol class="steps">
      <li><b>Abre o link no Safari</b><small>No iOS recente também funciona a partir do Chrome.</small></li>
      <li><b>Toca em Partilhar</b> ${icon('share', 'inline accent')}<small>O botão com a seta para cima.</small></li>
      <li><b>“Adicionar ao ecrã principal”</b><small>Desliza a lista para baixo se não aparecer logo.</small></li>
      <li><b>Abre a Vitas pelo ícone</b><small>Fica em ecrã inteiro e funciona sem internet.</small></li>
    </ol>`;
  const android = `<ol class="steps">
      <li><b>Abre o link no Chrome</b><small>Também funciona no Samsung Internet e no Edge.</small></li>
      <li><b>Toca no menu ⋮</b><small>No canto superior direito.</small></li>
      <li><b>“Instalar app” ou “Adicionar ao ecrã principal”</b><small>Às vezes aparece logo uma barra a sugerir a instalação.</small></li>
      <li><b>Abre a Vitas pelo ícone</b><small>Fica em ecrã inteiro e funciona sem internet.</small></li>
    </ol>`;
  const both = !U.isIOS() && !U.isAndroid();
  openSheet({
    title: 'Instalar a Vitas',
    body: both
      ? `<p class="group-head">iPhone e iPad</p>${ios}<p class="group-head">Android</p>${android}`
      : U.isIOS() ? ios : android
  });
}

// ------------------------------------------------------------------
// Calendário, notificações e cópias de segurança
// ------------------------------------------------------------------
function remEvent(r) {
  const c = carById(r.carId);
  const m = REPEAT_MONTHS[r.repeat];
  return {
    id: r.id,
    date: r.dueDate,
    title: `${remTitle(r)} · ${carName(c)}${c?.plate ? ` (${c.plate})` : ''}`,
    description: r.notes || 'Lembrete criado na app Vitas.',
    rrule: !m ? null : m % 12 === 0 ? `FREQ=YEARLY;INTERVAL=${m / 12}` : `FREQ=MONTHLY;INTERVAL=${m}`
  };
}

function openICS(events, filename) {
  const blob = new Blob([U.buildICS(events)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  if (U.isIOS()) {
    window.location.href = url; // abre logo o ecrã "Adicionar ao Calendário"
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

// Sem servidor de push, o aviso é dado quando a app é aberta
// (uma vez por dia) sobre prazos nos próximos 7 dias.
async function checkNotify() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const today = U.todayISO();
  if (S.settings.lastNotify === today) return;
  const due = activeReminders().filter((r) => remStatus(r).soon);
  if (!due.length) return;
  const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.ready.catch(() => null) : null;
  for (const r of due) {
    const body = `${carName(carById(r.carId))} · ${remStatus(r).pill}`;
    try {
      if (reg) await reg.showNotification(remTitle(r), { body, icon: 'icons/icon-192.png', tag: r.id });
      else new Notification(remTitle(r), { body });
    } catch { /* ignorar */ }
  }
  S.settings.lastNotify = today;
  save(S);
}

// Partilha (iPhone/Android) ou descarrega um ficheiro
async function shareFile(file, title) {
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title });
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

// Todos os registos numa tabela que abre no Excel / Numbers / Google Sheets
async function exportCSV() {
  const n = (v, d = 2) => (v == null || v === '' || isNaN(+v) ? '' : (+v).toFixed(d).replace('.', ','));
  const dt = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const q = (v) => { const t = String(v ?? ''); return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const rows = [['Tipo', 'Carro', 'Matrícula', 'Data', 'Km', 'Categoria', 'Descrição / Posto', 'Quantidade', 'Unidade', 'Preço unitário (€)', 'Total (€)', 'Notas']];
  for (const c of S.cars) {
    const base = [carName(c), c.plate || ''];
    for (const f of fuelOf(c.id)) {
      const el = f.kind === 'elec';
      rows.push([el ? 'Carregamento' : 'Abastecimento', ...base, f.date, f.km ?? '', el ? CHARGE_TYPES[f.chargeType] || '' : f.fuelType || '',
        f.station || '', n(f.liters), el ? 'kWh' : 'L', n(f.pricePerL, 3), n(f.total), [f.full ? 'cheio' : el ? '' : 'parcial', f.discount ? `desconto ${n(f.discount)} € ${f.discWhere === 'cartao' ? 'em cartão' : 'no preço'} (bomba ${n(f.paid)} €)` : '', f.notes].filter(Boolean).join(' · ')]);
    }
    for (const m of maintOf(c.id))
      rows.push(['Manutenção', ...base, m.date, m.km ?? '', MAINT_CATS[m.category]?.label || '', [m.desc, m.shop].filter(Boolean).join(' · '), '', '', '', n(m.cost), m.notes || '']);
    for (const o of odoOf(c.id))
      rows.push(['Leitura de km', ...base, o.date, o.km, '', '', '', '', '', '', '']);
    for (const e of expOf(c.id))
      rows.push(['Outra despesa', ...base, e.date, '', EXP_CATS[e.category]?.label || '', e.desc || '', '', '', '', n(e.amount), e.notes || '']);
  }
  const head = rows.shift();
  rows.sort((a, b) => a[1].localeCompare(b[1]) || String(b[3]).localeCompare(String(a[3])));
  rows.forEach((r) => { r[3] = dt(r[3]); });
  const csv = '\ufeff' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n');
  const file = new File([csv], `vitas-registos-${U.todayISO()}.csv`, { type: 'text/csv' });
  try { await shareFile(file, 'Registos Vitas'); toast('Tabela exportada'); }
  catch (e) { if (e.name !== 'AbortError') toast('Não foi possível exportar'); }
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
// Anima o ícone do separador (rodas do carro, gota da bomba, sino a tocar…)
function animateTab(tab) {
  const b = document.querySelector(`#tabbar .tab[data-tab="${tab}"]`);
  if (!b) return;
  b.classList.remove('anim');
  void b.offsetWidth;
  b.classList.add('anim');
  clearTimeout(b._animT);
  b._animT = setTimeout(() => b.classList.remove('anim'), 1000);
}

function goto(tab) {
  if (!TABS[tab]) return;
  animateTab(tab);
  const keys = Object.keys(TABS);
  const from = keys.indexOf(ui.tab);
  const to = keys.indexOf(tab);
  ui.tab = tab;
  ui.tabChosen = true;
  render();
  $('#scroller').scrollTop = 0;
  // Transição: a página entra do lado para onde se andou na barra
  const main = $('#main');
  main.classList.remove('fade', 'from-right', 'from-left');
  void main.offsetWidth;
  main.classList.add(to > from ? 'from-right' : to < from ? 'from-left' : 'fade');
  enterMotion();
}
// Os gráficos e o ponteiro só se mexem ao entrar numa página, nunca quando ela
// é redesenhada (guardar um registo, sincronizar…)
let enterT;
function enterMotion() {
  const main = $('#main');
  main.classList.add('enter');
  clearTimeout(enterT);
  enterT = setTimeout(() => main.classList.remove('enter', 'fade', 'from-right', 'from-left'), 1300);
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

const actions = {
  goto: (el) => goto(el.dataset.tab),
  'add-car': () => carForm(),
  'edit-car': (el) => carForm(carById(el.dataset.id)),
  'car-photo': (el) => changeCarPhoto(carById(el.dataset.id)),
  friends: () => friendsSheet(),
  'select-car': (el) => { S.activeCarId = el.dataset.id; commit(); goto('car'); },
  'add-fuel': () => fuelForm(),
  'add-charge': () => chargeForm(),
  'edit-fuel': (el) => {
    const f = S.fuel.find((x) => x.id === el.dataset.id);
    (f?.kind === 'elec' ? chargeForm : fuelForm)(f);
  },
  energy: (el) => { ui.energy = el.dataset.mode; render(); },
  'price-key': (el) => { ui[el.dataset.mode] = el.dataset.key; render(); },
  recap: () => recapSheet(),
  news: () => newsSheet(),
  'news-hide': () => { S.settings.newsSeen = NEWS_VER; save(S); render(); },
  'recap-hide': () => { S.settings.recapHidden = recapYear(); save(S); render(); toast('Encontras o recap no Perfil'); },
  'add-maint': () => maintForm(),
  'add-exp': () => expenseForm(),
  'edit-exp': (el) => expenseForm(S.expenses.find((x) => x.id === el.dataset.id)),
  'edit-maint': (el) => maintForm(S.maint.find((x) => x.id === el.dataset.id)),
  'add-rem': (el) => remForm(null, el?.dataset?.type),
  'edit-rem': (el) => remForm(S.reminders.find((x) => x.id === el.dataset.id)),
  'done-rem': (el) => markDone(S.reminders.find((x) => x.id === el.dataset.id)),
  'cal-rem': (el) => { const r = S.reminders.find((x) => x.id === el.dataset.id); openICS([remEvent(r)], `vitas-${r.type}.ics`); },
  'cal-all': () => openICS(activeReminders().filter((r) => r.carId === car().id && remMode(r) !== 'km').map(remEvent), 'vitas-lembretes.ics'),
  'toggle-done': () => { ui.showDone = !ui.showDone; render(); },
  notif: () => enableNotifs(),
  export: () => exportBackup(),
  report: (el) => reportSheet(carById(el.dataset.id)),
  odo: (el) => odoForm(carById(el.dataset.id) || car()),
  haptics: () => { S.settings.haptics = S.settings.haptics === false; save(S); render(); haptic('success'); },
  'export-csv': () => exportCSV(),
  import: () => $('#importInput').click(),
  install: () => install(),
  'install-help': () => installHelp(),
  login: () => authSheet('login'),
  logout: () => logout(),
  guest: () => { localStorage.setItem('vitas:guest', '1'); render(); },
  unguest: () => { localStorage.removeItem('vitas:guest'); ui.authMode = 'signup'; render(); },
  'sync-now': () => sync.syncNow(),
  'change-pass': () => newPasswordSheet(),
  mfa: () => mfaSheet(),
  friends: () => friendsSheet(),
  'family-car': (el) => familySheet(carById(el.dataset.id)),
  'delete-account': () => deleteAccountSheet(),
  'share-car': (el) => shareSheet(carById(el.dataset.id)),
  wipe: () => {
    if (!confirm(loggedIn()
      ? 'Apagar TODOS os dados da Vitas, neste aparelho E na tua conta? Isto não se pode desfazer.'
      : 'Apagar TODOS os dados da Vitas neste aparelho? Isto não se pode desfazer.')) return;
    if (!confirm('Tens a certeza? Exporta uma cópia antes, se quiseres guardar os dados.')) return;
    const settings = S.settings;
    S = { ...empty(), settings };
    commit();
    toast('Dados apagados');
  }
};

// ------------------------------------------------------------------
// Vibração ao tocar (haptics). Só no Android: o iPhone não deixa apps web vibrar.
// ------------------------------------------------------------------
const canVibrate = !U.isIOS() && typeof navigator.vibrate === 'function';
function haptic(kind = 'light') {
  if (!canVibrate || S.settings.haptics === false) return;
  try { navigator.vibrate(kind === 'success' ? [10, 60, 14] : kind === 'error' ? [30, 50, 30] : 8); } catch { /* sem vibração */ }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el && actions[el.dataset.action]) {
    e.preventDefault();
    haptic();
    actions[el.dataset.action](el);
    return;
  }
  if (e.target.closest('[data-close]')) { haptic(); closeSheet(); }
  if (e.target.closest('[data-delete]') && sheetDelete) { haptic('error'); sheetDelete(); }
  // botões dentro das folhas (escolhas, + fatura, etc.) e interruptores
  else if (e.target.closest('.sheet .row.pick, .sheet [data-inv-add], .chip, .seg button, .sheet .btn')) haptic();
});
document.addEventListener('change', (e) => { if (e.isTrusted && e.target.matches?.('input[type=checkbox]')) haptic(); });

$('#backdrop').addEventListener('click', closeSheet);
$('#carChip').addEventListener('click', () => { haptic(); if (S.cars.length > 1) carPicker(); else goto('car'); });
$('#friendsBtn').addEventListener('click', () => { haptic(); friendsSheet(); });
$('#addBtn').addEventListener('click', () => {
  haptic();
  if (!car()) return carForm();
  const c = car();
  const addEnergy = isEV(c) ? chargeForm : isPHEV(c) ? energyChooser : fuelForm;
  ({ car: quickAdd, fuel: addEnergy, maint: maintChooser, rem: remForm, profile: carForm })[ui.tab]();
});
document.addEventListener('input', (e) => e.target.closest('.row')?.classList.remove('err'));

// Arrastar a folha para baixo para fechar (só no telemóvel)
(() => {
  const sheet = $('#sheet');
  let y0 = null, dy = 0, lastY = 0, lastT = 0, speed = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (window.innerWidth >= 700 || !e.target.closest('.sheet-head')) return;
    y0 = lastY = e.touches[0].clientY;
    lastT = e.timeStamp;
    speed = 0;
    sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const y = e.touches[0].clientY;
    dy = Math.max(0, y - y0);
    if (e.timeStamp > lastT) speed = speed * 0.4 + ((y - lastY) / (e.timeStamp - lastT)) * 0.6; // px por ms
    lastY = y;
    lastT = e.timeStamp;
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    sheet.style.transition = '';
    sheet.style.transform = '';
    if (dy > 120 || (dy > 24 && speed > 0.55)) closeSheet(); // longe, ou um gesto rápido
    y0 = null;
    dy = 0;
  });
})();

// ------------------------------------------------------------------
// Ecrã inteiro no iPhone
// ------------------------------------------------------------------
// Nalgumas versões do iOS, as web apps instaladas calculam mal a altura do
// ecrã e fica uma faixa preta em baixo. No iPhone instalado usamos a altura
// real do ecrã e garantimos espaço para a barra de início.
function fitScreen() {
  const root = document.documentElement.style;
  if (/iPhone|iPod/.test(navigator.userAgent) && U.isStandalone()) {
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    root.setProperty('--app-h', `${Math.max(full, window.innerHeight)}px`);
    root.setProperty('--home-ind', portrait ? '20px' : '12px');
  } else {
    root.removeProperty('--app-h');
    root.removeProperty('--home-ind');
  }
}
fitScreen();
window.addEventListener('resize', fitScreen);
window.addEventListener('orientationchange', () => setTimeout(fitScreen, 300));

// ------------------------------------------------------------------
// Arranque
// ------------------------------------------------------------------

// Alinha os km guardados no carro com os registos (dados antigos)
S.cars.forEach((c) => bumpKm(c, recordsKm(c)));
save(S);

render();
sync.init();
requestPersist();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  // Versão nova instalada: se a app acabou de abrir, recarrega já (ainda com o
  // ecrã de arranque); se não, recarrega da próxima vez que voltares à app.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; } // primeira instalação
    // Recarrega só quando a app sai do ecrã (ao ir para o ecrã principal ou
    // outra app), para nunca se ver a página a piscar à tua frente.
    const onHide = () => { if (document.visibilityState === 'hidden') location.reload(); };
    document.addEventListener('visibilitychange', onHide);
  });
}
checkNotify();
// Enquanto a app está aberta, vê de minuto a minuto se há registos novos no carro de família
setInterval(() => { if (document.visibilityState === 'visible' && S.cars.some((c) => c.family)) scheduleFamily(0); }, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { render(); checkNotify(); sync.syncNow(); refreshFriendCount(); scheduleFamily(300); }
});
