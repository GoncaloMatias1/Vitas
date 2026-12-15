// Amigos: perfis públicos, pedidos de amizade e carros partilhados.
//
// Tabelas no Supabase (ver supabase/schema.sql):
//   profiles     -> nome de utilizador de cada conta (para ser encontrado)
//   friendships  -> pedidos (pending) e amizades (accepted)
//   shared_cars  -> o que cada pessoa escolheu partilhar de cada carro.
//                   Só o dono e os amigos aceites conseguem ler (regras RLS).
import { sb } from './sync.js';

const HASH_KEY = 'vitas:shared';

const hash = (str) => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return String(h);
};

export const validUsername = (u) => /^[a-z0-9_.]{3,20}$/.test(u);
export const cleanUsername = (u) => String(u || '').trim().replace(/^@/, '').toLowerCase();

export async function myProfile(uid) {
  const { data, error } = await sb().from('profiles').select('id, username, display_name').eq('id', uid).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveProfile(uid, username, displayName) {
  const { error } = await sb().from('profiles')
    .upsert({ id: uid, username, display_name: displayName || null });
  if (error) {
    if (String(error.code) === '23505') throw new Error('Esse nome de utilizador já existe');
    throw error;
  }
}

// Procura só pelo nome de utilizador exato (não dá para listar toda a gente)
// Procura só pelo nome de utilizador exato (não dá para listar toda a gente)
export async function findUser(username) {
  const { data, error } = await sb().rpc('find_profile', { uname: username });
  if (error) throw error;
  return (data && data[0]) || null;
}

export async function sendRequest(uid, otherId) {
  const { error } = await sb().from('friendships').insert({ requester: uid, addressee: otherId });
  if (error) {
    if (String(error.code) === '23505') throw new Error('Já existe um pedido ou amizade com esta pessoa');
    throw error;
  }
}

// Lista os pedidos e amizades do utilizador, já com os perfis da outra pessoa.
export async function listFriendships(uid) {
  const { data, error } = await sb().from('friendships').select('id, requester, addressee, status, created_at');
  if (error) throw error;
  const others = [...new Set(data.map((f) => (f.requester === uid ? f.addressee : f.requester)))];
  let profiles = [];
  if (others.length) {
    const r = await sb().from('profiles').select('id, username, display_name').in('id', others);
    if (r.error) throw r.error;
    profiles = r.data;
  }
  const byId = Object.fromEntries(profiles.map((p) => [p.id, p]));
  return data.map((f) => {
    const otherId = f.requester === uid ? f.addressee : f.requester;
    return {
      ...f,
      otherId,
      other: byId[otherId] || { id: otherId, username: '?', display_name: null },
      incoming: f.addressee === uid
    };
  });
}

export async function accept(id) {
  const { error } = await sb().from('friendships').update({ status: 'accepted' }).eq('id', id);
  if (error) throw error;
}

export async function remove(id) {
  const { error } = await sb().from('friendships').delete().eq('id', id);
  if (error) throw error;
}

export async function friendCars(ownerId) {
  const { data, error } = await sb().from('shared_cars').select('car_id, data, updated_at').eq('owner_id', ownerId);
  if (error) throw error;
  return data;
}

// Publica (ou retira) os carros partilhados. snapshots: { carId: dados }
// Só envia o que mudou desde a última vez neste aparelho.
export async function publishShares(uid, snapshots) {
  let prev = {};
  try { prev = JSON.parse(localStorage.getItem(HASH_KEY)) || {}; } catch { prev = {}; }
  if (prev.uid !== uid) prev = { uid, cars: {} };
  const next = { uid, cars: {} };

  for (const [carId, data] of Object.entries(snapshots)) {
    const h = hash(JSON.stringify(data));
    if (prev.cars[carId] === h) { next.cars[carId] = h; continue; }
    const { error } = await sb().from('shared_cars')
      .upsert({ owner_id: uid, car_id: carId, data, updated_at: new Date().toISOString() });
    if (!error) next.cars[carId] = h;
  }

  // Apaga na base de dados os carros que deixaram de ser partilhados
  const { data: rows } = await sb().from('shared_cars').select('car_id').eq('owner_id', uid);
  for (const r of rows || []) {
    if (!(r.car_id in snapshots)) await sb().from('shared_cars').delete().eq('owner_id', uid).eq('car_id', r.car_id);
  }
  localStorage.setItem(HASH_KEY, JSON.stringify(next));
}

export function forgetShares() {
  localStorage.removeItem(HASH_KEY);
}
