// Funções auxiliares: formatação, datas, cálculos e calendário.

const nf = (d) => new Intl.NumberFormat('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d });
export const num = (n, d = 1) => (n == null || isNaN(n) ? '—' : nf(d).format(n));
export const eur = (n) =>
  n == null || isNaN(n) ? '—' : new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(n);
export const km = (n) => (n == null || isNaN(n) ? '—' : nf(0).format(n) + ' km');

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Lê um número escrito à portuguesa ("1,459") ou à inglesa ("1.459").
export const parseNum = (v) => {
  if (v == null) return null;
  const s = String(v).trim().replace(/\s/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return isNaN(n) ? null : n;
};

// ---------- Datas (sempre ISO "AAAA-MM-DD", hora local) ----------
export const todayISO = () => toISO(new Date());
export const toISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addYears = (iso, n) => {
  const d = fromISO(iso);
  const t = new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
  if (t.getMonth() !== d.getMonth()) t.setDate(0); // 29 fev
  return toISO(t);
};
export const addMonths = (iso, n) => {
  const d = fromISO(iso);
  const t = new Date(d.getFullYear(), d.getMonth() + n, d.getDate());
  if (t.getDate() !== d.getDate()) t.setDate(0); // fim de mês
  return toISO(t);
};
export const endOfMonth = (y, m) => toISO(new Date(y, m + 1, 0));
export const daysUntil = (iso) => Math.round((fromISO(iso) - fromISO(todayISO())) / 86400000);

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const dateShort = (iso) => {
  if (!iso) return '—';
  const d = fromISO(iso);
  const y = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MESES[d.getMonth()]}${y}`;
};
export const dateLong = (iso) => {
  if (!iso) return '—';
  const d = fromISO(iso);
  return `${d.getDate()} de ${MESES_LONGOS[d.getMonth()]} de ${d.getFullYear()}`;
};
export const monthLabel = (key) => {
  const [y, m] = key.split('-').map(Number);
  const now = new Date();
  return `${MESES_LONGOS[m - 1]}${y === now.getFullYear() ? '' : ' ' + y}`;
};
export const monthShort = (key) => MESES[Number(key.split('-')[1]) - 1];

export const relDays = (n) => {
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  if (n < 0) return `Atrasado ${-n} dias`;
  if (n < 60) return `Faltam ${n} dias`;
  const m = Math.round(n / 30.4);
  if (m < 24) return `Faltam ${m} meses`;
  const y = Math.round(n / 365.25);
  return `Faltam ${y} anos`;
};

// ---------- Regras portuguesas ----------
// Inspeção (ligeiros de passageiros): 4 anos após a 1.ª matrícula,
// depois de 2 em 2 anos até aos 8 anos, e a partir daí todos os anos.
// Ligeiros de mercadorias: 2 anos após a matrícula e depois todos os anos.
export function nextInspection(firstReg, after = todayISO(), category = 'passageiros') {
  if (!firstReg) return null;
  const goods = category === 'mercadorias';
  for (let n = goods ? 2 : 4; n < 80; n = !goods && n < 8 ? n + 2 : n + 1) {
    const due = addYears(firstReg, n);
    if (due >= after) return due;
  }
  return null;
}

// IUC (Decreto-Lei n.º 161/2026): até 2026 paga-se no mês de aniversário da
// matrícula; em 2027 em outubro; a partir de 2028 em abril (primeira ou única
// prestação). No ano da matrícula: 30 dias depois do prazo de registo (60 dias).
export function nextIUC(firstReg, after = todayISO()) {
  if (!firstReg) return null;
  const reg = fromISO(firstReg);
  for (let y = fromISO(after).getFullYear(), end = y + 3; y < end; y++) {
    if (y < reg.getFullYear()) continue;
    const due = y <= 2026 ? endOfMonth(y, reg.getMonth())
      : y === reg.getFullYear() ? toISO(new Date(reg.getFullYear(), reg.getMonth(), reg.getDate() + 90))
      : y === 2027 ? '2027-10-31' : `${y}-04-30`;
    if (due >= after) return due;
  }
  return null;
}

// ---------- Consumos (método do atesto) ----------
// Sempre que se enche o depósito até cima ("atesto"), os litros que entram
// são exatamente o que o carro gastou desde o atesto anterior, não importa
// se estava na reserva ou a meio. Por isso o consumo de cada troço é:
//   litros metidos desde o atesto anterior (incluindo parciais) / km x 100
// Se faltar registar um abastecimento ("missed"), a cadeia recomeça.
// Sem dois atestos, mostra-se uma estimativa com todos os registos.
export function fuelStats(entries) {
  const s = [...entries].sort((a, b) => a.km - b.km || a.date.localeCompare(b.date));
  const seg = new Map();
  let lastFull = -1, totL = 0, totD = 0, totC = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i].missed) lastFull = -1;
    if (!s[i].full) continue;
    if (lastFull >= 0) {
      let L = 0, C = 0;
      for (let j = lastFull + 1; j <= i; j++) { L += +s[j].liters || 0; C += +s[j].total || 0; }
      const d = s[i].km - s[lastFull].km;
      if (d > 0 && L > 0) {
        seg.set(s[i].id, { l100: (L / d) * 100, e100: (C / d) * 100, dist: d });
        totL += L; totD += d; totC += C;
      }
    }
    lastFull = i;
  }
  const withSeg = s.filter((e) => seg.has(e.id));
  const last = withSeg.length ? seg.get(withSeg[withSeg.length - 1].id) : null;
  const kms = s.map((e) => e.km).filter((n) => n != null);
  // Estimativa (sem dois atestos). Os registos são divididos em troços
  // seguidos: cada "falta registar o anterior" começa um troço novo, porque
  // antes dele faltam litros. Somam-se os litros e os km de todos os troços
  // com pelo menos dois registos (o primeiro de cada troço só marca o início).
  let est = null, estCost = null, estFrom = null, waitFull = null;
  // Já há um atesto mas ainda não há dois: os litros desse atesto repõem
  // combustível gasto antes de começares a registar, por isso qualquer
  // estimativa dava um consumo falso. Espera-se pelo próximo atesto.
  const firstFull = s.find((e) => e.full);
  if (!totD && firstFull) waitFull = firstFull.date;
  else if (!totD) {
    const runs = [];
    s.forEach((e, i) => { if (i === 0 || e.missed) runs.push([]); runs[runs.length - 1].push(e); });
    let L = 0, C = 0, D = 0;
    runs.filter((r) => r.length >= 2).forEach((r) => {
      const d = r[r.length - 1].km - r[0].km;
      if (d <= 0) return;
      L += r.slice(1).reduce((a, e) => a + (+e.liters || 0), 0);
      C += r.slice(1).reduce((a, e) => a + (+e.total || 0), 0);
      D += d;
      if (!estFrom || r[0].date < estFrom) estFrom = r[0].date;
    });
    if (D > 0 && L > 0) { est = (L / D) * 100; estCost = (C / D) * 100; }
  }
  return {
    seg,
    series: withSeg.map((e) => ({ date: e.date, v: seg.get(e.id).l100 })),
    avg: totD ? (totL / totD) * 100 : est,
    avgCost: totD ? (totC / totD) * 100 : estCost,
    estimated: !totD && est != null,
    estFrom,
    waitFull,
    last: last ? last.l100 : null,
    totalSpent: s.reduce((a, e) => a + (+e.total || 0), 0),
    totalLiters: s.reduce((a, e) => a + (+e.liters || 0), 0),
    distance: kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0,
    avgPrice: (() => {
      const L = s.reduce((a, e) => a + (+e.liters || 0), 0);
      return L ? s.reduce((a, e) => a + (+e.total || 0), 0) / L : null;
    })()
  };
}

// ---------- Consumos de carros elétricos ----------
// Os carregamentos usam a mesma estrutura dos abastecimentos, com kWh no
// campo `liters`. Há dois métodos:
//  1. Igual ao atesto: se carregares sempre até ao mesmo nível (ex.: 80%),
//     os kWh que entram são o que o carro gastou desde o carregamento anterior.
//  2. Pela percentagem da bateria: com a capacidade (kWh) e o "de X% a Y%"
//     de cada carregamento, a energia gasta entre dois carregamentos é
//     capacidade x (Y% do anterior - X% do atual). Este método é usado quando
//     há dados de percentagem suficientes, porque não depende do nível.
export function elecStats(entries, battery) {
  const base = fuelStats(entries);
  if (!battery) return base;
  const s = [...entries].sort((a, b) => a.km - b.km || a.date.localeCompare(b.date));
  const seg = new Map();
  let totE = 0, totD = 0, totC = 0;
  for (let i = 1; i < s.length; i++) {
    const prev = s[i - 1], cur = s[i];
    if (cur.missed || prev.socTo == null || cur.socFrom == null) continue;
    const d = cur.km - prev.km;
    const e = battery * (prev.socTo - cur.socFrom) / 100;
    if (d <= 0 || e <= 0) continue;
    const price = base.avgPrice || 0;
    seg.set(cur.id, { l100: (e / d) * 100, e100: (price * e / d) * 100, dist: d });
    totE += e; totD += d; totC += price * e;
  }
  if (!seg.size) return base;
  const withSeg = s.filter((e) => seg.has(e.id));
  return {
    ...base,
    seg,
    series: withSeg.map((e) => ({ date: e.date, v: seg.get(e.id).l100 })),
    avg: (totE / totD) * 100,
    avgCost: (totC / totD) * 100,
    last: seg.get(withSeg[withSeg.length - 1].id).l100,
    estimated: false,
    method: 'soc'
  };
}

// ---------- Calendário (.ics) ----------
const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const icsDate = (iso) => iso.replace(/-/g, '');

export function buildICS(events) {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vitas//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const ev of events) {
    const end = toISO(new Date(fromISO(ev.date).getTime() + 86400000));
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@vitas`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${icsDate(ev.date)}`,
      `DTEND;VALUE=DATE:${icsDate(end)}`,
      `SUMMARY:${icsEsc(ev.title)}`,
      `DESCRIPTION:${icsEsc(ev.description)}`
    );
    if (ev.rrule) lines.push(`RRULE:${ev.rrule}`);
    // Alertas: 7 dias antes e na véspera, às 9h.
    lines.push(
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, 'TRIGGER:-P6DT15H', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, 'TRIGGER:-PT15H', 'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

// Formata matrícula portuguesa: "aa00aa" -> "AA-00-AA"
export const fmtPlate = (s) => {
  const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === 6 ? c.match(/.{2}/g).join('-') : String(s || '').toUpperCase().trim();
};
