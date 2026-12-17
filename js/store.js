// Armazenamento local. Tudo fica no próprio telemóvel (localStorage).
const KEY = 'vitas:data:v1';

export const empty = () => ({
  version: 1,
  cars: [],
  activeCarId: null,
  fuel: [],
  maint: [],
  reminders: [],
  expenses: [],
  odo: [],
  tomb: [],
  settings: { lastBackup: null, lastNotify: null }
});

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    return normalize(JSON.parse(raw));
  } catch {
    return empty();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function normalize(d) {
  const base = empty();
  if (!d || typeof d !== 'object' || !Array.isArray(d.cars)) throw new Error('Ficheiro inválido');
  return {
    ...base,
    ...d,
    fuel: Array.isArray(d.fuel) ? d.fuel : [],
    maint: Array.isArray(d.maint) ? d.maint : [],
    reminders: Array.isArray(d.reminders) ? d.reminders : [],
    expenses: Array.isArray(d.expenses) ? d.expenses : [],
    odo: Array.isArray(d.odo) ? d.odo : [],
    tomb: Array.isArray(d.tomb) ? d.tomb : [],
    settings: { ...base.settings, ...(d.settings || {}) }
  };
}

export const uid = () =>
  (self.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);

// Pede ao browser para não apagar os dados quando há pouco espaço.
export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch { /* ignorar */ }
  return false;
}
