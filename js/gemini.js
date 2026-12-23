// =============================================================
// gemini.js — Gemini'ye tek bir çağrı (sunucuda ve canlı testlerde)
// -------------------------------------------------------------
// Determinizm sözleşmesi: sabit model + temperature 0 + sabit istem
// + sabit "bugün" + normalize edilmiş niyet.
// Bu dosya tarayıcıda ÇALIŞMAZ; API anahtarı sadece sunucuda durur.
// =============================================================

import { SYSTEM_PROMPT, buildUserMessage } from './prompt.js';
import { validateEnvelope, normalizeIntent } from './schema.js';

// Ücretsiz katmanda günlük istek sınırı MODEL BAŞINA sayılıyor. Flash günde ~20,
// Flash-Lite ~500 (Ekim 2026 ölçümleri). Bu yüzden Lite ile başlıyoruz; kota
// dolarsa ya da model cevap veremezse sıradakine geçiyoruz.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
export const FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.6-flash'];

// Bilgi destesi (daily) için önce daha güçlü modeller: canlı denemede Lite,
// kelime kökenlerinde yanlış cevaplar yazdı. Deste haftada bir kurulduğu için
// bu modellerin düşük günlük kotası yetiyor; dolarsa yine Lite'a düşeriz.
export const KNOWLEDGE_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash'];

export function isKnowledgeIntent(intent, widget) {
  const t = normalizeIntent(intent);
  // Destenin içeriği değişecekse de (örn. "sorular daha zor olsun") güçlü model
  if (widget?.blocks?.some((b) => b.type === 'daily') && /soru|kart|bilgi|konu|kolay|zor|kelime|cevap/.test(t)) return true;
  return /destesi bitti/.test(t) || (/her gün|günlük|her sabah|her akşam/.test(t) && /öğret|bilgi|öğren|sor(?![a-zçğıöşü])|soru|anlat|kelime/.test(t));
}

export function modelsFor(intent, primary = DEFAULT_MODEL, widget) {
  const base = [primary, ...FALLBACK_MODELS];
  return [...new Set(isKnowledgeIntent(intent, widget) ? [...KNOWLEDGE_MODELS, ...base] : base)];
}

export class LlmError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;       // 'timeout' | 'quota' | 'upstream' | 'bad_output' | 'config'
    this.details = details; // hata ayıklamak için (kullanıcıya gösterilmez)
  }
}

// LLM bazen JSON'u ```json ... ``` içine sarar; onu soyarız.
export function extractJson(text) {
  if (typeof text !== 'string') throw new LlmError('bad_output', 'Model boş yanıt döndü.');
  let t = text.trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fence) t = fence[1];
  try {
    return JSON.parse(t);
  } catch {
    throw new LlmError('bad_output', 'Model geçerli JSON döndürmedi.', t.slice(0, 300));
  }
}

export async function askGemini({ apiKey, model = DEFAULT_MODEL, intent, today, timezone, widget, canvas, timeoutMs = 20000, fetchImpl = fetch }) {
  if (!apiKey) throw new LlmError('config', 'Sunucuda API anahtarı tanımlı değil.');

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: buildUserMessage({ intent: normalizeIntent(intent), today, timezone, widget, canvas }) }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json' },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new LlmError('timeout', 'Model zamanında yanıt vermedi.');
    throw new LlmError('upstream', 'Modele ulaşılamadı.', String(e));
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429) throw new LlmError('quota', 'Ücretsiz kota doldu, biraz sonra tekrar dene.');
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new LlmError('upstream', `Model hata döndürdü (${res.status}).`, detail.slice(0, 500));
  }

  const data = await res.json().catch(() => null);
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ?? '';
  const env = extractJson(text);

  // Mevcut kutu verildiyse her zaman "update" kabul ederiz.
  if (widget && env?.action === 'create') env.action = 'update';

  const check = validateEnvelope(env);
  if (!check.ok) throw new LlmError('bad_output', 'Model kurallara uymayan bir kutu tarif etti.', check.errors.slice(0, 5));

  return { envelope: env, usage: data?.usageMetadata ?? null };
}

// Modelleri sırayla dener. Hepsi başarısızsa ilk hatayı fırlatır.
// Zaman aşımında da süre kaldıysa sıradaki model denenir; anahtar yoksa
// denemenin anlamı yok.
export async function askWithFallback({ models, budgetMs = 38000, ...opts }) {
  const t0 = performance.now();
  let first = null;
  for (const model of models) {
    const left = budgetMs - (performance.now() - t0);
    if (left < 3000) break;
    try {
      const r = await askGemini({ ...opts, model, timeoutMs: Math.min(20000, left) });
      return { ...r, model };
    } catch (e) {
      first ??= e;
      if (!(e instanceof LlmError) || !['quota', 'upstream', 'bad_output', 'timeout'].includes(e.code)) throw e;
    }
  }
  throw first;
}
