// =============================================================
// schema.js — Kutu TARİFİ'nin kuralları (projenin kalbi)
// -------------------------------------------------------------
// LLM bize HTML ya da kod üretmez; sadece bir "tarif" (JSON) yazar.
// Tarif, aşağıdaki YAPI TAŞLARI'ndan birkaçını birleştirir.
// Bu dosya hem tarayıcıda, hem sunucuda (api/intent.js), hem de
// testlerde aynen kullanılır. Böylece "doğru tarif" tanımı tek yerde.
// =============================================================

import { sceneErrors, artErrors } from './scene.js';
import { MOODS, SURFACES, SHAPES, FONTS, DECORS, PATTERNS } from './style.js';

export const SCHEMA_VERSION = 6;

// Yapı taşları: kullanıcı bunları hiç görmez, LLM bunlarla kutu kurar.
export const BLOCK_TYPES = [
  'text',      // düz metin
  'counter',   // + / - ile artan sayaç
  'countdown', // bir tarihe geri sayım
  'progress',  // ilerleme çubuğu (bir sayaca, listeye ya da zaman aralığına bağlı)
  'checklist', // işaretlenebilir liste
  'link',      // bağlantı
  'clock',     // saat (saat dilimi ile)
  'weather',   // hava durumu (şehir adı ile)
  'daily',     // her gün bir kart açan deste (soru → cevap)
];

export const COLORS = ['gri', 'mavi', 'yesil', 'sari', 'turuncu', 'kirmizi', 'mor'];

export const LIMITS = {
  titleMax: 40,
  textMax: 280,
  labelMax: 60,
  blocksMin: 1,
  blocksMax: 6,
  itemsMax: 20,
  stickersMax: 5,
  cardsMin: 3, cardsMax: 10, cardQMax: 120, cardAMax: 260,
  wMin: 2, wMax: 12, // tuval 12 sütun
  hMin: 1, hMax: 6,
};

const ID_RE = /^[a-z0-9_-]{1,20}$/;
// "2027-01-15T09:00" ya da "2027-01-15T09:00:00" (saat dilimi yok: kullanıcının yerel saati)
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

// ---------- küçük yardımcılar ----------
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isInt = (v) => Number.isInteger(v);

export function isValidDateTime(s) {
  if (typeof s !== 'string' || !DATETIME_RE.test(s)) return false;
  const d = new Date(s);
  return !Number.isNaN(d.getTime());
}

export function isSafeUrl(s) {
  if (typeof s !== 'string' || s.length > 500) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:'; // javascript:, data: vb. reddedilir (XSS)
  } catch {
    return false;
  }
}

export function isValidTimeZone(tz) {
  if (typeof tz !== 'string' || tz.length > 60) return false;
  try {
    new Intl.DateTimeFormat('tr-TR', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Fazladan alan var mı? (LLM uydurma alan eklerse reddederiz)
function extraKeys(obj, allowed) {
  return Object.keys(obj).filter((k) => !allowed.includes(k));
}

// ---------- tek bir yapı taşını doğrula ----------
function validateBlock(b, i, errors) {
  const where = `blocks[${i}]`;
  if (!isObj(b)) return errors.push(`${where}: nesne olmalı`);
  if (!BLOCK_TYPES.includes(b.type)) return errors.push(`${where}: bilinmeyen yapı taşı "${b.type}"`);

  const allowed = {
    text: ['type', 'text', 'size'],
    counter: ['type', 'id', 'label', 'value', 'min', 'max', 'step', 'unit', 'reset', 'period'],
    countdown: ['type', 'label', 'target'],
    progress: ['type', 'label', 'of', 'from', 'to'],
    checklist: ['type', 'id', 'items'],
    link: ['type', 'label', 'url'],
    clock: ['type', 'label', 'timezone'],
    weather: ['type', 'city'],
    daily: ['type', 'id', 'topic', 'start', 'cards'],
  }[b.type];
  const extra = extraKeys(b, allowed);
  if (extra.length) errors.push(`${where}: izin verilmeyen alan(lar): ${extra.join(', ')}`);

  if (b.id !== undefined && !ID_RE.test(String(b.id))) errors.push(`${where}.id: sadece küçük harf, rakam, - ve _ (en çok 20)`);
  if (b.label !== undefined && !isStr(b.label, LIMITS.labelMax)) errors.push(`${where}.label: boş olmayan, en çok ${LIMITS.labelMax} karakter`);

  switch (b.type) {
    case 'text':
      if (!isStr(b.text, LIMITS.textMax)) errors.push(`${where}.text: boş olmayan, en çok ${LIMITS.textMax} karakter`);
      if (b.size !== undefined && !['s', 'm', 'l'].includes(b.size)) errors.push(`${where}.size: s, m ya da l`);
      break;
    case 'counter': {
      if (!b.id) errors.push(`${where}.id: sayaç için zorunlu`);
      if (!isStr(b.label, LIMITS.labelMax)) errors.push(`${where}.label: zorunlu`);
      if (!isInt(b.value)) errors.push(`${where}.value: tam sayı olmalı`);
      if (!isInt(b.step) || b.step <= 0) errors.push(`${where}.step: pozitif tam sayı olmalı`);
      if (b.min !== undefined && !isInt(b.min)) errors.push(`${where}.min: tam sayı olmalı`);
      if (b.max !== undefined && !isInt(b.max)) errors.push(`${where}.max: tam sayı olmalı`);
      if (isInt(b.min) && isInt(b.max) && b.min >= b.max) errors.push(`${where}: min, max'tan küçük olmalı`);
      if (isInt(b.value) && isInt(b.max) && b.value > b.max) errors.push(`${where}.value: max'ı aşamaz`);
      if (isInt(b.value) && isInt(b.min) && b.value < b.min) errors.push(`${where}.value: min'in altına inemez`);
      if (b.unit !== undefined && !isStr(b.unit, 15)) errors.push(`${where}.unit: en çok 15 karakter`);
      if (b.reset !== undefined && !['gun', 'hafta'].includes(b.reset)) errors.push(`${where}.reset: gun ya da hafta`);
      if (b.period !== undefined && !(typeof b.period === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.period))) errors.push(`${where}.period: "YYYY-AA-GG" olmalı`);
      break;
    }
    case 'countdown':
      if (!isStr(b.label, LIMITS.labelMax)) errors.push(`${where}.label: zorunlu`);
      if (!isValidDateTime(b.target)) errors.push(`${where}.target: "YYYY-AA-GGTSS:DD" biçiminde geçerli tarih olmalı`);
      break;
    case 'progress': {
      const hasRef = b.of !== undefined;
      const hasTime = b.from !== undefined || b.to !== undefined;
      if (hasRef === hasTime) errors.push(`${where}: ya "of" (sayaç/liste id) ya da "from"+"to" verilmeli, ikisi birden değil`);
      if (hasRef && !ID_RE.test(String(b.of))) errors.push(`${where}.of: geçerli bir id olmalı`);
      if (hasTime) {
        if (!isValidDateTime(b.from) || !isValidDateTime(b.to)) errors.push(`${where}: from ve to geçerli tarih olmalı`);
        else if (new Date(b.from) >= new Date(b.to)) errors.push(`${where}: from, to'dan önce olmalı`);
      }
      break;
    }
    case 'checklist':
      if (!b.id) errors.push(`${where}.id: liste için zorunlu`);
      if (!Array.isArray(b.items) || b.items.length > LIMITS.itemsMax) {
        errors.push(`${where}.items: en çok ${LIMITS.itemsMax} maddelik dizi olmalı`);
      } else {
        b.items.forEach((it, j) => {
          if (!isObj(it) || !isStr(it.text, 120) || typeof it.done !== 'boolean' || extraKeys(it, ['text', 'done']).length) {
            errors.push(`${where}.items[${j}]: { text, done } olmalı`);
          }
        });
      }
      break;
    case 'link':
      if (!isStr(b.label, LIMITS.labelMax)) errors.push(`${where}.label: zorunlu`);
      if (!isSafeUrl(b.url)) errors.push(`${where}.url: http(s) ile başlayan güvenli bir adres olmalı`);
      break;
    case 'clock':
      if (!isValidTimeZone(b.timezone)) errors.push(`${where}.timezone: geçerli bir saat dilimi olmalı (örn. Europe/Istanbul)`);
      break;
    case 'weather':
      if (!isStr(b.city, 60)) errors.push(`${where}.city: şehir adı zorunlu`);
      break;
    case 'daily': {
      if (!b.id) errors.push(`${where}.id: günlük deste için zorunlu`);
      if (!isStr(b.topic, LIMITS.labelMax)) errors.push(`${where}.topic: konu zorunlu`);
      if (b.start !== undefined && !(typeof b.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.start) && isValidDateTime(`${b.start}T00:00`))) {
        errors.push(`${where}.start: "YYYY-AA-GG" olmalı`);
      }
      if (!Array.isArray(b.cards) || b.cards.length < LIMITS.cardsMin || b.cards.length > LIMITS.cardsMax) {
        errors.push(`${where}.cards: ${LIMITS.cardsMin}-${LIMITS.cardsMax} kart olmalı`);
        break;
      }
      b.cards.forEach((c, j) => {
        if (!isObj(c) || !isStr(c.q, LIMITS.cardQMax) || !isStr(c.a, LIMITS.cardAMax) || extraKeys(c, ['q', 'a', 'mark']).length ||
          (c.mark !== undefined && !['biliyordum', 'yeni'].includes(c.mark))) {
          errors.push(`${where}.cards[${j}]: { q, a } olmalı`);
        }
      });
      const qs = b.cards.map((c) => (isObj(c) ? normalizeIntent(c.q) : ''));
      if (new Set(qs).size !== qs.length) errors.push(`${where}.cards: aynı soru iki kez yazılmış`);
      break;
    }
  }
}

// ---------- görünüm (style) ----------
// Hepsi isteğe bağlı ama sadece listedeki değerler kabul edilir:
// LLM serbest CSS/renk kodu yazamaz, kütüphaneden seçer.
const STYLE_ENUMS = { mood: MOODS, surface: SURFACES, shape: SHAPES, font: FONTS, decor: DECORS };

// Çıkartma: tek bir emoji (metin, HTML ya da adres olamaz)
export const isSticker = (s) => typeof s === 'string' && s.length <= 16 && /^[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u.test(s) && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s);

function validateStyle(st, errors) {
  if (!isObj(st)) return errors.push('style: nesne olmalı');
  const extra = extraKeys(st, ['hue', 'stickers', 'art', ...Object.keys(STYLE_ENUMS)]);
  if (extra.length) errors.push(`style: izin verilmeyen alan(lar): ${extra.join(', ')}`);
  if (st.hue !== undefined && (!isInt(st.hue) || st.hue < 0 || st.hue > 359)) errors.push('style.hue: 0-359 arası tam sayı');
  if (st.art !== undefined) errors.push(...artErrors(st.art).map((e) => `style.${e}`));
  if (st.stickers !== undefined && !(Array.isArray(st.stickers) && st.stickers.length <= LIMITS.stickersMax && st.stickers.every(isSticker))) {
    errors.push(`style.stickers: en çok ${LIMITS.stickersMax} emoji`);
  }
  for (const [k, list] of Object.entries(STYLE_ENUMS)) {
    if (st[k] !== undefined && !list.includes(st[k])) errors.push(`style.${k}: ${list.join(', ')} değerlerinden biri`);
  }
}

// Tuval teması: { hue, mood, pattern, scene? } ya da { auto: true }
export function validateTheme(th) {
  const errors = [];
  if (!isObj(th)) return { ok: false, errors: ['theme: nesne olmalı'] };
  if (th.auto === true) {
    if (Object.keys(th).length !== 1) errors.push('theme: auto ile başka alan verilmez');
  } else {
    const extra = extraKeys(th, ['hue', 'mood', 'pattern', 'scene']);
    if (extra.length) errors.push(`theme: izin verilmeyen alan(lar): ${extra.join(', ')}`);
    if (!isInt(th.hue) || th.hue < 0 || th.hue > 359) errors.push('theme.hue: 0-359 arası tam sayı');
    if (!MOODS.includes(th.mood)) errors.push(`theme.mood: ${MOODS.join(', ')}`);
    if (!PATTERNS.includes(th.pattern)) errors.push(`theme.pattern: ${PATTERNS.join(', ')}`);
    if (th.scene !== undefined) errors.push(...sceneErrors(th.scene).map((e) => `theme.${e}`));
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}

// ---------- bütün tarifi doğrula ----------
// Dönen değer: { ok: true } ya da { ok: false, errors: [...] }
export function validateTarif(t) {
  const errors = [];
  if (!isObj(t)) return { ok: false, errors: ['tarif bir nesne olmalı'] };

  const extra = extraKeys(t, ['title', 'emoji', 'color', 'style', 'w', 'h', 'blocks']);
  if (extra.length) errors.push(`izin verilmeyen alan(lar): ${extra.join(', ')}`);
  if (!isStr(t.title, LIMITS.titleMax)) errors.push(`title: boş olmayan, en çok ${LIMITS.titleMax} karakter`);
  if (t.emoji !== undefined && (typeof t.emoji !== 'string' || [...t.emoji].length > 4)) errors.push('emoji: en çok 1 emoji');
  if (t.color !== undefined && !COLORS.includes(t.color)) errors.push(`color: ${COLORS.join(', ')} değerlerinden biri`);
  if (t.style !== undefined) validateStyle(t.style, errors);
  if (!isInt(t.w) || t.w < LIMITS.wMin || t.w > LIMITS.wMax) errors.push(`w: ${LIMITS.wMin}-${LIMITS.wMax} arası tam sayı`);
  if (!isInt(t.h) || t.h < LIMITS.hMin || t.h > LIMITS.hMax) errors.push(`h: ${LIMITS.hMin}-${LIMITS.hMax} arası tam sayı`);

  if (!Array.isArray(t.blocks) || t.blocks.length < LIMITS.blocksMin || t.blocks.length > LIMITS.blocksMax) {
    errors.push(`blocks: ${LIMITS.blocksMin}-${LIMITS.blocksMax} yapı taşından oluşan dizi`);
    return { ok: false, errors };
  }
  t.blocks.forEach((b, i) => validateBlock(b, i, errors));

  // Tutarlılık: id'ler tekil mi, progress.of gerçekten var olan bir sayaç/listeyi mi gösteriyor?
  const ids = t.blocks.filter((b) => isObj(b) && b.id).map((b) => b.id);
  if (new Set(ids).size !== ids.length) errors.push('aynı id birden fazla yapı taşında kullanılmış');
  t.blocks.forEach((b, i) => {
    if (isObj(b) && b.type === 'progress' && b.of !== undefined) {
      const target = t.blocks.find((x) => isObj(x) && x.id === b.of);
      if (!target || !['counter', 'checklist'].includes(target.type)) {
        errors.push(`blocks[${i}].of: "${b.of}" adında bir sayaç ya da liste yok`);
      } else if (target.type === 'counter' && !isInt(target.max)) {
        errors.push(`blocks[${i}].of: bağlandığı sayacın "max" değeri olmalı`);
      }
    }
  });

  return errors.length ? { ok: false, errors } : { ok: true };
}

// ---------- LLM'in döndürdüğü zarf ----------
// { action: "create"|"update", widget } | { action: "clarify", question } | { action: "reject", message } | { action: "theme", theme }
export function validateEnvelope(env) {
  if (!isObj(env)) return { ok: false, errors: ['yanıt bir nesne olmalı'] };
  switch (env.action) {
    case 'create':
    case 'update': {
      const r = validateTarif(env.widget);
      return r.ok ? { ok: true } : { ok: false, errors: r.errors.map((e) => `widget.${e}`) };
    }
    case 'clarify':
      return isStr(env.question, 200) ? { ok: true } : { ok: false, errors: ['question: kısa bir soru olmalı'] };
    case 'reject':
      return isStr(env.message, 200) ? { ok: true } : { ok: false, errors: ['message: kısa bir açıklama olmalı'] };
    case 'theme': {
      const r = validateTheme(env.theme);
      return r.ok ? { ok: true } : { ok: false, errors: r.errors };
    }
    default:
      return { ok: false, errors: [`bilinmeyen action "${env.action}"`] };
  }
}

// ---------- Niyet normalizasyonu (metamorfik test bunun üzerine kurulu) ----------
// "  FİNAL   sınavıma geri sayım!!! " ile "final sınavıma geri sayım" aynı girdiye dönüşür.
// Türkçe büyük/küçük harf (İ→i, I→ı) için tr-TR kullanılır.
export function normalizeIntent(s) {
  if (typeof s !== 'string') return '';
  return s
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    // Bağlantılar büyük/küçük harfe duyarlıdır (youtu.be/AbC ≠ youtu.be/abc): dokunma
    .map((w) => (/^https?:\/\//i.test(w) ? w : w.toLocaleLowerCase('tr-TR')))
    .join(' ')
    .replace(/[.!?…,;:]+$/u, '')
    .trim();
}

// Sıralı (kararlı) JSON: aynı nesne her zaman aynı metne dönüşür.
// Hash'ten önce kullanılır; anahtar sırası determinizmi bozmasın diye.
export function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (isObj(v)) {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}
