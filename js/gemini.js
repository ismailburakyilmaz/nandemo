// =============================================================
// gemini.js — Gemini'ye tek bir çağrı (sunucuda ve canlı testlerde)
// -------------------------------------------------------------
// Determinizm sözleşmesi: sabit model + temperature 0 + sabit istem
// + sabit "bugün" + normalize edilmiş niyet.
// Bu dosya tarayıcıda ÇALIŞMAZ; API anahtarı sadece sunucuda durur.
// =============================================================

import { cleanScene, cleanArt } from './scene.js';
import { SYSTEM_PROMPT, buildUserMessage } from './prompt.js';
import { validateEnvelope, normalizeIntent, LIMITS } from './schema.js';

// Ücretsiz katmanda günlük sınır MODEL BAŞINA sayılıyor (Lite ~500, Flash ~20) ve
// modeller yoğun saatlerde "503" dönebiliyor. Bu yüzden tek modele güvenmiyoruz:
// farklı modellerden oluşan bir sıra var, biri olmazsa öbürü deniyor.
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const LITE_2 = 'gemini-3.1-flash-lite';

// Adım: { model, thinking?, plain?, weak?, delayMs?, timeoutMs?, hedgeMs? }
//  plain: model JSON modunu desteklemeyebilir (Gemma); istemle yetinilir
//  hedgeMs: cevap gelmezse sıradakini kaç ms sonra yanına başlatalım (0 = birlikte)
//  weak:  bilgi destesini bu model yazdıysa kartlar bir kez daha denetlenir
const everyday = (primary) => [
  { model: primary, hedgeMs: 0 }, // iki hızlı model aynı anda başlar, ilk cevap kazanır
  { model: LITE_2 },
  { model: 'gemma-4-26b-a4b-it', plain: true, timeoutMs: 20000 },
  { model: 'gemini-3.6-flash', thinking: 'low' },
  { model: 'gemini-3.8-flash', thinking: 'low' },
  { model: primary, delayMs: 2000 }, // ikinci tur: yoğunluk çoğu zaman birkaç saniye sürüyor
  { model: LITE_2, delayMs: 1500 },
];

// Bilgi destesi (daily): canlı denemede Lite, kelime kökenlerinde yanlış cevap yazdı.
// Deste haftada bir kurulduğu için güçlü modellerin düşük günlük kotası yetiyor.
const knowledge = (primary) => [
  { model: 'gemini-4-hydrogen', thinking: 'low', timeoutMs: 25000, hedgeMs: 0 },
  { model: 'gemini-3.8-flash', thinking: 'low', timeoutMs: 25000, hedgeMs: 5000 },
  { model: LITE_2, weak: true, hedgeMs: 0 },
  { model: primary, thinking: 'low', weak: true },
  { model: 'gemini-3.6-flash', thinking: 'low', timeoutMs: 25000 },
  { model: 'gemma-4-31b-it', plain: true, timeoutMs: 25000, weak: true },
  { model: primary, delayMs: 2000, weak: true },
];

export function isKnowledgeIntent(intent, widget) {
  const t = normalizeIntent(intent);
  // Destenin içeriği değişecekse de (örn. "sorular daha zor olsun") güçlü model
  if (widget?.blocks?.some((b) => b.type === 'daily') && /soru|kart|bilgi|konu|kolay|zor|kelime|cevap/.test(t)) return true;
  return /destesi bitti/.test(t) || (/her gün|günlük|her sabah|her akşam/.test(t) && /öğret|bilgi|öğren|sor(?![a-zçğıöşü])|soru|anlat|kelime/.test(t));
}

export function modelsFor(intent, primary = DEFAULT_MODEL, widget) {
  return isKnowledgeIntent(intent, widget) ? knowledge(primary) : everyday(primary);
}

export class LlmError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;       // 'timeout' | 'busy' | 'quota' | 'upstream' | 'bad_output' | 'config'
    this.details = details; // hata ayıklamak için (kullanıcıya gösterilmez)
  }
}

// LLM bazen JSON'u ```json ... ``` içine sarar; onu soyarız.
export function extractJson(text) {
  if (typeof text !== 'string') throw new LlmError('bad_output', 'Model boş yanıt döndü.');
  let t = text.trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fence) t = fence[1];
  // Bazı modeller JSON'un önüne/arkasına cümle ekliyor
  if (!t.startsWith('{') && t.includes('{')) t = t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  try {
    return JSON.parse(t);
  } catch {
    throw new LlmError('bad_output', 'Model geçerli JSON döndürmedi.', t.slice(0, 300));
  }
}

// Tek bir model çağrısı: metin girer, metin çıkar
async function callModel({ apiKey, model, system, user, thinking, plain, timeoutMs = 15000, fetchImpl = fetch }) {
  if (!apiKey) throw new LlmError('config', 'Sunucuda API anahtarı tanımlı değil.');

  const generationConfig = { temperature: 0 };
  if (!plain) generationConfig.responseMimeType = 'application/json';
  if (thinking) generationConfig.thinkingConfig = { thinkingLevel: thinking };
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (res.status === 429) throw new LlmError('quota', 'Ücretsiz kota doldu, biraz sonra tekrar dene.');
    if (res.status === 503) throw new LlmError('busy', 'Yapay zekâ şu an çok yoğun. Birkaç saniye sonra tekrar dene.');
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new LlmError('upstream', `Model hata döndürdü (${res.status}).`, detail.slice(0, 500));
    }
    const data = await res.json().catch((e) => { if (e.name === 'AbortError') throw e; return null; });
    // Düşünme özetleri (thought) cevabın parçası değil
    const text = data?.candidates?.[0]?.content?.parts?.filter((p) => !p.thought).map((p) => p.text || '').join('') ?? '';
    return { text, usage: data?.usageMetadata ?? null };
  } catch (e) {
    if (e instanceof LlmError) throw e;
    if (e.name === 'AbortError') throw new LlmError('timeout', 'Model zamanında yanıt vermedi.');
    throw new LlmError('upstream', 'Modele ulaşılamadı.', String(e));
  } finally {
    clearTimeout(timer);
  }
}

export async function askGemini({ model = DEFAULT_MODEL, intent, today, timezone, widget, canvas, theme, ...rest }) {
  const { text, usage } = await callModel({
    ...rest, model, system: SYSTEM_PROMPT,
    user: buildUserMessage({ intent: normalizeIntent(intent), today, timezone, widget, canvas, theme }),
  });
  const env = extractJson(text);
  // Çizimde tek bozuk parça bütün resmi düşürmesin
  if (env?.theme?.scene !== undefined) { const sc = cleanScene(env.theme.scene); if (sc) env.theme.scene = sc; else delete env.theme.scene; }

  const st = env?.widget?.style;
  if (st?.art !== undefined) { const art = cleanArt(st.art); if (art) st.art = art; else delete st.art; }
  // Yazı ya da renk değişirken model resmi unutmasın
  if (widget?.style?.art && st && !st.art && !/resim|resmi|çizim|çizgi|figür|süs|sade/.test(normalizeIntent(intent))) st.art = widget.style.art;

  // Mevcut kutu verildiyse her zaman "update" kabul ederiz.
  if (widget && env?.action === 'create') env.action = 'update';

  const check = validateEnvelope(env);
  if (!check.ok) throw new LlmError('bad_output', 'Model kurallara uymayan bir kutu tarif etti.', check.errors.slice(0, 5));

  return { envelope: env, usage };
}

const RETRYABLE = ['busy', 'quota', 'upstream', 'bad_output', 'timeout'];
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

// Adımları sırayla dener. Bir adım hata verirse HEMEN, hedgeMs içinde cevap
// vermezse onu bekleyerek YANINA sıradakini başlatır; ilk geçerli cevap kazanır.
// Hepsi başarısızsa kullanıcıya en çok yardımı olan hatayı fırlatır.
export function askWithFallback({ models, budgetMs = 38000, hedgeMs = 4000, ...opts }) {
  const steps = models.map((m) => (typeof m === 'string' ? { model: m } : m));
  const t0 = performance.now();
  const errors = [];
  const tried = () => errors.map((x) => `${x.model}: ${x.error.code}`);
  return new Promise((resolve, reject) => {
    let next = 0, active = 0, done = false, timer = null;
    const end = (fn, v) => { done = true; clearTimeout(timer); fn(v); };

    const launch = () => {
      clearTimeout(timer);
      if (done) return;
      const left = budgetMs - (performance.now() - t0);
      if (next >= steps.length || left < 3000) {
        if (!active) {
          const pick = errors.find((x) => x.error.code === 'busy') ?? errors.find((x) => x.error.code === 'quota') ?? errors[0];
          end(reject, Object.assign(pick.error, { tried: tried() }));
        }
        return;
      }
      const { delayMs = 0, weak = false, timeoutMs = 15000, hedgeMs: wait = hedgeMs, ...step } = steps[next++];
      active += 1;
      (delayMs ? sleep(delayMs) : Promise.resolve())
        .then(() => askGemini({ ...opts, ...step, timeoutMs: Math.min(timeoutMs, left - delayMs) }))
        .then((r) => { if (!done) end(resolve, { ...r, model: step.model, weak, tried: tried() }); }, (e) => {
          active -= 1;
          if (done) return;
          if (!(e instanceof LlmError) || !RETRYABLE.includes(e.code)) { end(reject, e); return; }
          errors.push({ model: step.model, error: e });
          launch();
        });
      timer = setTimeout(launch, wait + delayMs);
    };
    launch();
  });
}

// =============================================================
// Kart denetimi: "Kim doğrulayacak?"
// -------------------------------------------------------------
// Desteyi hafif bir model yazdıysa kartlar ikinci bir çağrıda, yazan tarafın
// iddiasına değil sadece kartın kendisine bakılarak denetlenir; şüpheliler elenir.
// Denetim yapılamazsa deste olduğu gibi geçer (kullanıcı "Doğrula ↗" ile bakabilir).
// =============================================================
const DECK_SIZE = 7;
const AUDIT_PROMPT = `Sen titiz bir doğruluk denetçisisin. Sana numaralı soru-cevap kartları verilecek.
Bir kartı SADECE şu üçü de doğruysa tut:
1. Cevap, sorunun sorduğu şeyi gerçekten karşılıyor (soru "altın elma" derken cevap "Portekiz" diyorsa at).
2. Hem sorudaki hem cevaptaki iddia yaygın olarak bilinen, tartışmasız bir gerçek. Halk uydurması, efsane, tartışmalı köken → at.
3. Cevap soruda zaten söylenmiyor ve kendi içinde çelişmiyor.
En küçük şüphede at. Yanıtın yalnızca şu JSON olsun: {"keep":[tutulan kart numaraları]}`;

export async function auditDeck(widget, opts) {
  const deck = widget.blocks.find((b) => b.type === 'daily');
  const user = deck.cards.map((c, i) => `${i + 1}. Soru: ${c.q}\n   Cevap: ${c.a}`).join('\n');
  const ask = async (step) => {
    const { text } = await callModel({ ...opts, ...step, system: AUDIT_PROMPT, user, timeoutMs: 8000 });
    const { keep } = extractJson(text);
    if (!Array.isArray(keep)) throw new LlmError('bad_output', 'Denetim okunamadı.');
    return deck.cards.filter((_, i) => keep.includes(i + 1));
  };
  // Denetçi de yoğun olabilir: iki modele birden sor, ilk cevap yeter
  try {
    return await Promise.any([ask({ model: DEFAULT_MODEL, thinking: 'low' }), ask({ model: LITE_2 })]);
  } catch (e) { throw e.errors[0]; }
}

// Sunucunun kullandığı tek kapı: tarif al, gerekiyorsa kartları denetle
export async function answerIntent({ models, budgetMs, hedgeMs, ...opts }) {
  const r = await askWithFallback({ models, budgetMs, hedgeMs, ...opts });
  const deck = r.envelope.widget?.blocks.find((b) => b.type === 'daily');
  const old = opts.widget?.blocks.find((b) => b.type === 'daily');
  const isNew = deck && !(old && deck.cards.every((c) => old.cards.some((o) => o.q === c.q))); // sadece görünüm değiştiyse dokunma
  if (!isNew) return r;

  let cards = deck.cards;
  let audited = null;
  if (r.weak) {
    try {
      cards = await auditDeck(r.envelope.widget, { apiKey: opts.apiKey, fetchImpl: opts.fetchImpl });
      audited = `${deck.cards.length} karttan ${cards.length} tanesi denetimi geçti`;
    } catch (e) {
      audited = `denetlenemedi (${e.code ?? 'hata'})`;
    }
  }
  if (cards.length < LIMITS.cardsMin) {
    return { ...r, audited, envelope: { action: 'reject', message: 'Bu konuda emin olduğum yeterince bilgi bulamadım. Başka bir konu dener misin? (örn. uzay, hayvanlar)' } };
  }
  deck.cards = cards.slice(0, DECK_SIZE);
  return { ...r, audited };
}
