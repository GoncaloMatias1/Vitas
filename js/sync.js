// Login e sincronização com o Supabase.
//
// A app é "local-first": os dados vivem sempre no telemóvel (funciona offline)
// e, com sessão iniciada, uma cópia é guardada na tabela `user_data`
// (uma linha por utilizador, com tudo em JSON). Ao entrar noutro telemóvel
// ou depois de reinstalar, os dados vêm da cloud.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const META_KEY = 'vitas:sync';
const DATA_KEYS = ['cars', 'fuel', 'maint', 'reminders', 'expenses', 'odo', 'tomb'];

let client = null;
export function sb() {
  if (client) return client;
  if (!window.supabase || !SUPABASE_KEY || SUPABASE_KEY.startsWith('COLA')) return null;
  client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'vitas:auth' }
  });
  return client;
}

const getMeta = () => {
  try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch { return {}; }
};
const setMeta = (patch) => localStorage.setItem(META_KEY, JSON.stringify({ ...getMeta(), ...patch }));
const t = (s) => (s ? Date.parse(s) : 0);

export const pickData = (s) => Object.fromEntries(DATA_KEYS.map((k) => [k, Array.isArray(s[k]) ? s[k] : []]));
const isEmpty = (d) => DATA_KEYS.every((k) => !d[k] || !d[k].length);

// Junta dois conjuntos de dados pelo id. Em caso de conflito, ganha `b`.
// O que foi apagado num dos lados fica em `tomb` e não volta a aparecer.
export function merge(a, b, keys = DATA_KEYS) {
  const out = {};
  for (const k of keys) {
    const m = new Map();
    (a[k] || []).forEach((x) => x && m.set(x.id, x));
    (b[k] || []).forEach((x) => x && m.set(x.id, x));
    out[k] = [...m.values()];
  }
  const gone = new Set((out.tomb || []).map((x) => x.id));
  if (gone.size) for (const k of keys) if (k !== 'tomb') out[k] = out[k].filter((x) => !gone.has(x.id));
  if (out.tomb && out.tomb.length > 3000) out.tomb = out.tomb.sort((x, y) => y.t - x.t).slice(0, 3000);
  return out;
}

// Traduz os erros mais comuns do Supabase.
export function authError(e) {
  const m = String(e?.message || e || '').toLowerCase();
  if (m.includes('invalid login')) return 'Email ou password errados';
  if (m.includes('not confirmed')) return 'Confirma primeiro o teu email (vê a caixa de entrada)';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Já existe uma conta com este email';
  if (m.includes('password should') || m.includes('weak')) return 'Password demasiado fraca: usa 8+ caracteres com maiúsculas, minúsculas, um número e um símbolo';
  if (m.includes('invalid totp') || m.includes('invalid code') || (m.includes('code') && m.includes('expired'))) return 'Código errado ou expirado';
  if (m.includes('aal2') || m.includes('dois passos')) return 'Põe primeiro o código da verificação em dois passos';
  if (m.includes('rate limit') || m.includes('too many')) return 'Demasiadas tentativas. Espera um pouco e tenta de novo';
  if (m.includes('valid email') || m.includes('invalid email')) return 'Email inválido';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Sem ligação à internet';
  return e?.message || 'Ocorreu um erro';
}

/**
 * Cria o gestor de sincronização.
 *  getData()   -> estado local atual
 *  applyData() -> substitui os dados locais (sem os marcar como alterados)
 *  onChange()  -> o estado da sessão/sincronização mudou (para redesenhar)
 *  onRecovery()-> o utilizador abriu o link de recuperação de password
 */
export function createSync({ getData, applyData, onChange, onRecovery }) {
  const st = { user: null, status: 'off', error: null, lastSyncedAt: getMeta().lastSyncedAt || null, ready: false, synced: false };
  let timer = null, busy = false, again = false, rev = 0;

  const emit = () => onChange && onChange();

  async function push(data) {
    const startRev = rev;
    const { data: row, error } = await sb()
      .from('user_data')
      .upsert({ user_id: st.user.id, data, updated_at: new Date().toISOString() })
      .select('updated_at')
      .single();
    if (error) throw error;
    setMeta({ lastSyncedAt: row.updated_at, userId: st.user.id, dirty: rev !== startRev });
  }

  function adopt(row) {
    applyData(row.data);
    setMeta({ lastSyncedAt: row.updated_at, userId: st.user.id, dirty: false });
  }

  async function syncNow() {
    if (!st.user || !sb()) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      // Verificação em dois passos ligada mas código ainda não posto: não sincroniza
      if (await needsCode()) { st.status = 'mfa'; st.error = null; busy = false; again = false; emit(); return; }
    } catch { /* sem rede: segue e falha mais abaixo */ }
    st.status = 'syncing';
    st.error = null;
    emit();
    try {
      const { data: row, error } = await sb()
        .from('user_data').select('data, updated_at').eq('user_id', st.user.id).maybeSingle();
      if (error) throw error;
      const m = getMeta();
      const local = pickData(getData());

      if (!row) {
        await push(local); // primeira vez desta conta: envia o que há no telemóvel
      } else if (m.userId !== st.user.id) {
        // Primeira sincronização desta conta neste telemóvel
        if (isEmpty(local)) adopt(row);
        else { const merged = merge(row.data, local); applyData(merged); await push(merged); }
      } else {
        const remoteChanged = t(row.updated_at) > t(m.lastSyncedAt);
        if (m.dirty && remoteChanged) {
          const merged = merge(row.data, local); // alterado nos dois lados: junta
          applyData(merged);
          await push(merged);
        } else if (m.dirty) {
          await push(local);
        } else if (remoteChanged) {
          adopt(row);
        }
      }
      st.lastSyncedAt = getMeta().lastSyncedAt;
      st.status = 'ok';
    } catch (e) {
      st.status = 'error';
      st.error = authError(e);
    } finally {
      busy = false;
      st.synced = true;
      emit();
      if (again) { again = false; syncNow(); }
    }
  }

  function markDirty() {
    rev++;
    setMeta({ dirty: true });
    if (!st.user) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, 1500);
  }

  async function init() {
    const c = sb();
    if (!c) { st.status = 'unconfigured'; st.ready = true; emit(); return; }
    try {
      const { data } = await c.auth.getSession();
      st.user = data.session?.user || null;
    } catch { st.user = null; }
    st.ready = true;
    c.auth.onAuthStateChange((event, session) => {
      const prev = st.user?.id;
      st.user = session?.user || null;
      if (event === 'PASSWORD_RECOVERY' && onRecovery) setTimeout(onRecovery, 0);
      if (st.user && st.user.id !== prev) setTimeout(syncNow, 0);
      if (!st.user) st.status = 'off';
      emit();
    });
    if (st.user) syncNow(); else emit();
    window.addEventListener('online', () => syncNow());
  }

  const redirect = () => location.origin + location.pathname;

  // ---------- Verificação em dois passos (app de autenticação, TOTP) ----------
  async function needsCode() {
    const { data, error } = await sb().auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    return data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
  }
  async function totpFactors() {
    const { data, error } = await sb().auth.mfa.listFactors();
    if (error) throw error;
    return data.all.filter((f) => f.factor_type === 'totp');
  }

  return {
    state: st,
    init,
    syncNow,
    markDirty,
    configured: () => !!sb(),
    needsCode,
    async mfaEnabled() { return (await totpFactors()).some((f) => f.status === 'verified'); },
    // Começa a ligar: devolve o QR e o segredo para a app de autenticação
    async mfaStart() {
      for (const f of await totpFactors()) if (f.status !== 'verified') await sb().auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await sb().auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Vitas ' + Date.now() });
      if (error) throw error;
      return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
    },
    // Confirma um código (a ligar, ou ao entrar). Sem factorId usa o já ligado.
    async mfaVerify(code, factorId = null) {
      const id = factorId || (await totpFactors()).find((f) => f.status === 'verified')?.id;
      if (!id) throw new Error('Sem verificação em dois passos');
      const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: id, code: String(code).replace(/\s/g, '') });
      if (error) throw error;
      setTimeout(syncNow, 0);
    },
    async mfaDisable() {
      for (const f of await totpFactors()) {
        const { error } = await sb().auth.mfa.unenroll({ factorId: f.id });
        if (error) throw error;
      }
      await sb().auth.refreshSession();
    },
    async signIn(email, password) {
      const { error } = await sb().auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    // Devolve true se a conta ficou logo ativa, false se é preciso confirmar o email.
    async signUp(email, password) {
      const { data, error } = await sb().auth.signUp({ email, password, options: { emailRedirectTo: redirect() } });
      if (error) throw error;
      return !!data.session;
    },
    async resetPassword(email) {
      const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: redirect() });
      if (error) throw error;
    },
    async updatePassword(password) {
      const { error } = await sb().auth.updateUser({ password });
      if (error) throw error;
    },
    async signOut() {
      clearTimeout(timer);
      if (getMeta().dirty) { try { await syncNow(); } catch { /* ignorar */ } }
      await sb().auth.signOut();
      setMeta({ userId: null, lastSyncedAt: null, dirty: false });
      st.user = null;
      st.status = 'off';
      st.synced = false;
      st.lastSyncedAt = null;
    },
    // Apaga a conta e todos os dados na cloud (perfil, amizades, carros partilhados)
    async deleteAccount() {
      clearTimeout(timer);
      const { error } = await sb().rpc('delete_my_account');
      if (error) throw error;
      try { await sb().auth.signOut({ scope: 'local' }); } catch { /* a sessão já não existe */ }
      setMeta({ userId: null, lastSyncedAt: null, dirty: false });
      st.user = null;
      st.status = 'off';
      st.synced = false;
      st.lastSyncedAt = null;
    },
    async deleteCloudData() {
      const { error } = await sb().from('user_data').delete().eq('user_id', st.user.id);
      if (error) throw error;
      setMeta({ lastSyncedAt: null, dirty: true });
    }
  };
}
