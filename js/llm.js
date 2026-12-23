// =============================================================
// llm.js — Tarayıcıdan /api/intent'e istek (ve hata yönetimi)
// -------------------------------------------------------------
// Z9: API hatası, zaman aşımı ya da bozuk çıktı → sayfa çökmez,
// kullanıcı anlaşılır bir mesaj görür (UserFacingError).
// =============================================================

import { validateEnvelope, normalizeIntent, stableStringify } from './schema.js';
import { PROMPT_VERSION } from './prompt.js';
import { todayStr, userTimeZone } from './clock.js';
import { cacheGet, cacheSet } from './store.js';
import { mockAsk } from './mock-llm.js';

export class UserFacingError extends Error {}

const TIMEOUT_MS = 58000;

export function isMockMode(search = location.search) {
  return new URLSearchParams(search).get('mock') === '1';
}

export async function askForBox({ intent, widget, canvas, theme }) {
  const payload = { intent, today: todayStr(), timezone: userTimeZone(), widget: widget || undefined, canvas: canvas?.length ? canvas : undefined, theme: theme || undefined };

  if (isMockMode()) {
    const env = await mockAsk(payload);
    return checked(env);
  }

  // Aynı niyet + aynı gün + aynı kutu → önbellekten (determinizm + kota)
  const cacheKey = stableStringify({ v: PROMPT_VERSION, i: normalizeIntent(intent), d: payload.today, z: payload.timezone, w: widget || null, c: payload.canvas || null, t: payload.theme || null });
  const cached = cacheGet(cacheKey);
  if (cached) return { ...cached, fromCache: true };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch('/api/intent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new UserFacingError('Yapay zekâ zamanında yanıt vermedi. Biraz sonra tekrar dener misin?');
    throw new UserFacingError('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // Gövde JSON değilse (örn. 404 sayfası) aşağıda ele alınır
  }

  if (!res.ok) {
    const msg = data?.error?.message;
    if (res.status === 404) throw new UserFacingError('Yapay zekâ servisi bulunamadı. (Site Vercel üzerinde mi çalışıyor? Denemek için adrese ?mock=1 ekleyebilirsin.)');
    throw new UserFacingError(msg || `Kutu kurulamadı (hata ${res.status}).`);
  }

  const env = checked(data);
  const slim = stripMeta(env);
  cacheSet(cacheKey, slim);
  return slim;
}

// Sunucu doğrulasa bile tarayıcıda da doğrularız (savunma derinliği)
function checked(env) {
  const r = validateEnvelope(env);
  if (!r.ok) {
    console.warn('Şemaya uymayan yanıt:', r.errors, env);
    throw new UserFacingError('Yapay zekâ kurallara uymayan bir kutu tarif etti, gösteremiyorum. İsteğini biraz farklı yazmayı dener misin?');
  }
  return env;
}

function stripMeta(env) {
  const { meta, ...rest } = env;
  return meta?.model ? { ...rest, meta: { model: meta.model, tried: meta.tried, audited: meta.audited } } : rest;
}
