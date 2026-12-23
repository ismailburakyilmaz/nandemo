// =============================================================
// store.js — Giriş (yerel oturum) ve kalıcılık (localStorage)
// -------------------------------------------------------------
// Z1: Her kullanıcı adı kendi tuvalini görür (anahtar: nt:canvas:<ad>).
// Z7: Kutuların yeri, boyutu ve tarifi sayfa yenilense de durur.
// Not: Bu gerçek bir kimlik doğrulama değil; veri bu tarayıcıda
// saklanır. Ödev metni "kullanıcı adı ile yerel oturum"u kabul ediyor.
// =============================================================

import { validateTarif, validateTheme } from './schema.js';

const P = 'nt:';
const USER_RE = /^[a-z0-9çğıöşü._-]{2,24}$/;

// localStorage bazı tarayıcı modlarında hata fırlatır; çökmeyelim.
function lsGet(k) {
  try { return localStorage.getItem(k); } catch { return null; }
}
function lsSet(k, v) {
  try { localStorage.setItem(k, v); return true; } catch { return false; }
}
function lsDel(k) {
  try { localStorage.removeItem(k); } catch { /* yoksay */ }
}

export function normalizeUser(name) {
  const u = String(name ?? '').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g, '.');
  return USER_RE.test(u) ? u : null;
}

export const getSession = () => lsGet(`${P}session`);
export const setSession = (u) => lsSet(`${P}session`, u);
export const clearSession = () => lsDel(`${P}session`);

// Tuval verisi: { items: [{ id, x, y, w, h, tarif }], dismissed: { [itemId]: [anahtar...] }, theme: null | { hue, mood, pattern } }
export function loadCanvas(user) {
  const raw = lsGet(`${P}canvas:${user}`);
  if (!raw) return { items: [], dismissed: {}, theme: null, problems: [] };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    // Bozuk veriyi silmek yerine yedekleriz, kullanıcıya haber veririz (Z9).
    lsSet(`${P}backup:${user}:${Date.now()}`, raw);
    return { items: [], dismissed: {}, theme: null, problems: ['Kayıtlı tuval okunamadı; yedeklendi ve boş tuvalle başlandı.'] };
  }
  const problems = [];
  const items = Array.isArray(data?.items) ? data.items : [];
  const good = items.filter((it) => {
    const ok = it && typeof it.id === 'string' && validateTarif(it.tarif).ok &&
      [it.x, it.y, it.w, it.h].every(Number.isInteger);
    if (!ok) problems.push('Bozuk bir kutu yüklenmedi.');
    return ok;
  });
  const dismissed = data?.dismissed && typeof data.dismissed === 'object' ? data.dismissed : {};
  const theme = data?.theme && validateTheme(data.theme).ok && !data.theme.auto ? data.theme : null;
  return { items: good, dismissed, theme, problems };
}

export function saveCanvas(user, data) {
  const ok = lsSet(`${P}canvas:${user}`, JSON.stringify({ items: data.items, dismissed: data.dismissed, theme: data.theme ?? null }));
  return ok;
}

// ---------- LLM yanıt önbelleği ----------
// Aynı (normalize) niyet + aynı gün + aynı kutu → aynı yanıt.
// Hem determinizm hem de ücretsiz kotayı korumak için.
const CACHE_KEY = `${P}cache`;
const CACHE_MAX = 60;

export function cacheGet(key) {
  try {
    const all = JSON.parse(lsGet(CACHE_KEY) || '{}');
    return all[key]?.v ?? null;
  } catch {
    return null;
  }
}

export function cacheSet(key, value) {
  let all = {};
  try { all = JSON.parse(lsGet(CACHE_KEY) || '{}'); } catch { all = {}; }
  all[key] = { v: value, t: Date.now() };
  const keys = Object.keys(all);
  if (keys.length > CACHE_MAX) {
    keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - CACHE_MAX).forEach((k) => delete all[k]);
  }
  lsSet(CACHE_KEY, JSON.stringify(all));
}
