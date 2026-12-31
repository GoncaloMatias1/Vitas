// Carro de família: um carro partilhado COM edição entre o dono e amigos.
//
// Tabelas no Supabase (ver supabase/schema.sql, secção 8):
//   family_cars    -> uma linha por carro: o carro e todos os registos dele (JSON)
//   family_members -> quem, além do dono, pode ver e editar esse carro
//
// Cada telemóvel guarda o carro localmente (funciona offline) e, de vez em
// quando, junta o que tem com a linha da cloud, registo a registo (pelo id).
// O que é apagado fica em "tomb" para não voltar a aparecer.
import { sb, merge } from './sync.js';

export const REC_KEYS = ['fuel', 'maint', 'reminders', 'expenses', 'odo'];
const KEYS = [...REC_KEYS, 'tomb'];

const byId = (a, b) => String(a.id).localeCompare(String(b.id));
const norm = (d) => {
  const o = { car: d.car || null };
  for (const k of KEYS) o[k] = [...(d[k] || [])].sort(byId);
  return o;
};
// A cópia do carro que vai para a cloud não leva o que é só deste telemóvel
const cleanCar = (c) => { const { family, ...rest } = c; return rest; };

// Fatia de S só com um carro
export function sliceOf(S, carId) {
  const c = S.cars.find((x) => x.id === carId);
  const ids = new Set();
  const out = { car: c ? cleanCar(c) : null };
  for (const k of REC_KEYS) {
    out[k] = S[k].filter((x) => x.carId === carId);
    out[k].forEach((x) => ids.add(x.id));
  }
  // marcas de apagado deste carro: as que já vinham da cloud + as novas locais
  out.tomb = S.tomb.filter((t) => t.car === carId || ids.has(t.id));
  return out;
}

// Junta a versão da cloud com a local (o carro em si: ganha o mais recente)
function combine(remote, local) {
  const m = merge(remote, local, KEYS);
  const rc = remote.car, lc = local.car;
  m.car = !rc ? lc : !lc ? rc : (+(lc.updatedAt || 0) >= +(rc.updatedAt || 0) ? lc : rc);
  return norm(m);
}

export async function listRows() {
  const { data, error } = await sb().from('family_cars').select('car_id, owner_id, data, updated_at');
  if (error) throw error;
  return data || [];
}

export async function members(carId) {
  const { data, error } = await sb().from('family_members').select('user_id').eq('car_id', carId);
  if (error) throw error;
  return (data || []).map((r) => r.user_id);
}

// O que vem da cloud foi escrito por outras pessoas: só entram registos deste
// carro, com ids normais. Assim ninguém mexe nos teus outros carros.
const okId = (id) => /^[\w-]{1,64}$/.test(String(id ?? ''));
export function cleanRow(data, carId, S) {
  const d = data || {}, out = { car: d.car && d.car.id === carId ? d.car : null };
  const others = new Set(REC_KEYS.flatMap((k) => S[k].filter((x) => x.carId !== carId).map((x) => x.id)));
  for (const k of KEYS) out[k] = (Array.isArray(d[k]) ? d[k] : []).filter((x) => x && okId(x.id) && !others.has(x.id) && (k === 'tomb' || x.carId === carId));
  return out;
}

/**
 * Sincroniza todos os carros de família. Devolve true se mudou alguma coisa local.
 *  S     -> estado da app (é alterado aqui)
 *  uid   -> utilizador com sessão
 */
export async function syncAll(S, uid) {
  const rows = await listRows();
  let changed = false;
  const seen = new Set();
  for (const row of rows) {
    seen.add(row.car_id);
    const role = row.owner_id === uid ? 'owner' : 'member';
    // Um carro que é meu nunca se junta à linha de outra pessoa
    const mine = S.cars.find((c) => c.id === row.car_id);
    if (mine && role === 'member' && !(mine.family?.role === 'member' && mine.family.owner === row.owner_id)) continue;
    const local = sliceOf(S, row.car_id);
    const merged = combine(cleanRow(row.data, row.car_id, S), local);
    if (!merged.car) continue;
    // aplica localmente
    const before = JSON.stringify(norm(local));
    const prev = S.cars.find((c) => c.id === row.car_id);
    const car = { ...merged.car, family: { role, owner: row.owner_id } };
    if (prev) Object.keys(prev).forEach((k) => delete prev[k]), Object.assign(prev, car);
    else S.cars.push(car);
    for (const k of REC_KEYS) S[k] = [...S[k].filter((x) => x.carId !== row.car_id), ...merged[k]];
    const gone = new Set(merged.tomb.map((t) => t.id));
    for (const k of REC_KEYS) S[k] = S[k].filter((x) => !gone.has(x.id));
    const known = new Set(S.tomb.map((t) => t.id));
    merged.tomb.forEach((t) => { if (!known.has(t.id)) S.tomb.push(t); });
    if (before !== JSON.stringify(norm(sliceOf(S, row.car_id))) || !prev?.family || prev.family.role !== role) changed = true;
    // envia se a cloud estiver desatualizada
    if (JSON.stringify(norm(row.data || {})) !== JSON.stringify(merged)) {
      const { error } = await sb().from('family_cars')
        .update({ data: merged, updated_at: new Date().toISOString() }).eq('car_id', row.car_id);
      if (error) throw error;
    }
  }
  // Carros que deixaram de ser de família (o dono parou de partilhar ou tirou-te)
  for (const c of [...S.cars]) {
    if (!c.family || seen.has(c.id)) continue;
    if (c.family.role === 'member') {
      S.cars = S.cars.filter((x) => x.id !== c.id);
      for (const k of REC_KEYS) S[k] = S[k].filter((x) => x.carId !== c.id);
    } else delete c.family;
    changed = true;
  }
  return changed;
}

// O dono começa a partilhar (ou atualiza quem pode editar)
export async function share(S, uid, carId, memberIds) {
  const data = norm(sliceOf(S, carId));
  data.car.updatedAt = data.car.updatedAt || Date.now();
  // (sem "upsert": por segurança só se pode alterar os dados, nunca o dono)
  const now = new Date().toISOString();
  const { data: ex, error: e0 } = await sb().from('family_cars').select('car_id').eq('car_id', carId).maybeSingle();
  if (e0) throw e0;
  const { error } = ex
    ? await sb().from('family_cars').update({ data, updated_at: now }).eq('car_id', carId)
    : await sb().from('family_cars').insert({ car_id: carId, owner_id: uid, data, updated_at: now });
  if (error) throw error;
  const cur = await members(carId);
  const add = memberIds.filter((id) => !cur.includes(id));
  const del = cur.filter((id) => !memberIds.includes(id));
  if (add.length) {
    const r = await sb().from('family_members').insert(add.map((user_id) => ({ car_id: carId, user_id })));
    if (r.error) throw r.error;
  }
  if (del.length) {
    const r = await sb().from('family_members').delete().eq('car_id', carId).in('user_id', del);
    if (r.error) throw r.error;
  }
}

export async function unshare(carId) {
  const { error } = await sb().from('family_cars').delete().eq('car_id', carId);
  if (error) throw error;
}

export async function leave(carId, uid) {
  const { error } = await sb().from('family_members').delete().eq('car_id', carId).eq('user_id', uid);
  if (error) throw error;
}
