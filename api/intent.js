// =============================================================
// api/intent.js — Vercel sunucu fonksiyonu (POST /api/intent)
// -------------------------------------------------------------
// Neden var? GitHub Pages gibi statik sitelerde koddaki API
// anahtarını herkes görür. Anahtar burada, Vercel'in ortam
// değişkeninde (GEMINI_API_KEY) durur; tarayıcıya hiç gitmez.
// =============================================================

import { answerIntent, LlmError, modelsFor } from '../js/gemini.js';
import { validateTarif, validateTheme, isValidTimeZone } from '../js/schema.js';
import { SURFACES, SHAPES } from '../js/style.js';
import { PROMPT_VERSION } from '../js/prompt.js';

const STATUS = { timeout: 504, busy: 503, quota: 429, upstream: 502, bad_output: 502, config: 500 };

function fail(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'method', 'Sadece POST kabul edilir.');

  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body;
  if (!body || typeof body !== 'object') return fail(res, 400, 'input', 'Geçersiz istek gövdesi.');

  const { intent, today, timezone, widget, canvas, theme } = body;
  if (typeof intent !== 'string' || !intent.trim() || intent.length > 500) {
    return fail(res, 400, 'input', 'İstek 1-500 karakter arası olmalı.');
  }
  if (typeof today !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return fail(res, 400, 'input', 'Geçersiz tarih.');
  if (!isValidTimeZone(timezone)) return fail(res, 400, 'input', 'Geçersiz saat dilimi.');
  if (widget !== undefined && widget !== null && !validateTarif(widget).ok) {
    return fail(res, 400, 'input', 'Düzenlenecek kutunun tarifi bozuk.');
  }

  if (canvas !== undefined && !validCanvas(canvas)) return fail(res, 400, 'input', 'Tuval özeti bozuk.');
  if (theme !== undefined && !validateTheme(theme).ok) return fail(res, 400, 'input', 'Arkaplan bilgisi bozuk.');

  const models = modelsFor(intent, process.env.GEMINI_MODEL || undefined, widget);
  try {
    const { envelope, usage, model, tried, audited } = await answerIntent({
      apiKey: process.env.GEMINI_API_KEY,
      models,
      intent,
      today,
      timezone,
      widget: widget || undefined,
      canvas,
      theme,
    });
    res.setHeader('cache-control', 'no-store');
    return res.status(200).json({ ...envelope, meta: { model, prompt: PROMPT_VERSION, usage, tried, audited } });
  } catch (e) {
    if (e instanceof LlmError) {
      console.error('[intent]', e.code, e.message, e.details ?? '', e.tried ?? '');
      return fail(res, STATUS[e.code] ?? 500, e.code, e.message);
    }
    console.error('[intent] beklenmeyen hata', e);
    return fail(res, 500, 'internal', 'Beklenmeyen bir sunucu hatası oldu.');
  }
}

// Tuvaldeki kutuların kısa görünüm özeti: [{ title, hue, surface, shape }]
function validCanvas(c) {
  return Array.isArray(c) && c.length <= 30 && c.every((x) => x && typeof x.title === 'string' && x.title.length <= 40 &&
    Number.isInteger(x.hue) && x.hue >= 0 && x.hue <= 359 && SURFACES.includes(x.surface) && SHAPES.includes(x.shape) &&
    (x.art === undefined || (typeof x.art === 'string' && /^[a-z,]{1,120}$/.test(x.art))));
}

function safeParse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
