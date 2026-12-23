// =============================================================
// style.js — Görünüm dili: kutunun ve tuvalin KİŞİLİĞİ
// -------------------------------------------------------------
// İlham:
//  • Material You: tek bir "tohum renk"ten (seed) bütün renk ailesi
//    türetilir. Burada LLM her kutu için bir ton (hue 0-359) ve bir
//    ruh hali (mood) seçer; renkleri biz hesaplarız.
//  • Material 3 Expressive: şekil bir ifade aracıdır (35 şekillik
//    kütüphane). Burada kutunun kenar şekli ve köşedeki süs şekli.
//  • Tuval, duvar kâğıdından renk çıkaran Material You gibi,
//    kullanıcının sabitlediği kutulardan renk alarak gelişir.
// LLM serbest CSS YAZMAZ: sadece aşağıdaki listelerden seçer.
// Böylece görünüm hem kişisel hem güvenli hem test edilebilir.
// =============================================================

export const MOODS = ['sakin', 'canli', 'pastel', 'koyu'];
export const SURFACES = ['duz', 'gradyan', 'nokta', 'cizgi', 'izgara', 'dalga', 'kagit', 'cam'];
export const SHAPES = ['yumusak', 'hap', 'keskin', 'kesik', 'bilet', 'yaprak'];
export const FONTS = ['sans', 'serif', 'mono', 'yuvarlak'];
export const DECORS = ['yok', 'kurabiye', 'cicek', 'patlama', 'yonca', 'kemer', 'emoji'];
export const PATTERNS = ['yok', 'nokta', 'izgara', 'dalga', 'kagit', 'yildiz'];

// Eski tariflerdeki "color" alanından ton (geriye dönük uyum)
export const COLOR_HUE = { gri: 250, mavi: 255, yesil: 145, sari: 90, turuncu: 55, kirmizi: 25, mor: 300 };

export const DEFAULT_STYLE = { hue: 250, mood: 'sakin', surface: 'duz', shape: 'yumusak', font: 'sans', decor: 'yok' };

export function resolveStyle(tarif) {
  const hue = tarif.style?.hue ?? COLOR_HUE[tarif.color] ?? DEFAULT_STYLE.hue;
  return { ...DEFAULT_STYLE, ...(tarif.style ?? {}), hue };
}

const H = (h) => ((Math.round(h) % 360) + 360) % 360;
const ok = (l, c, h) => `oklch(${l} ${c} ${H(h)})`;

// Tohum ton + ruh hali → kutunun renk ailesi (Material You'daki tonal palet fikri)
export function tones(hue, mood) {
  const h = hue;
  switch (mood) {
    case 'canli':
      return { bg: ok(0.87, 0.105, h), bg2: ok(0.81, 0.13, h + 32), ink: ok(0.22, 0.06, h), muted: ok(0.36, 0.07, h), accent: ok(0.42, 0.17, h), soft: ok(0.94, 0.06, h), line: ok(0.76, 0.1, h), dark: false };
    case 'pastel':
      return { bg: ok(0.95, 0.05, h), bg2: ok(0.92, 0.07, h + 70), ink: ok(0.3, 0.05, h), muted: ok(0.5, 0.05, h), accent: ok(0.6, 0.14, h), soft: ok(0.98, 0.02, h), line: ok(0.87, 0.05, h), dark: false };
    case 'koyu':
      return { bg: ok(0.25, 0.045, h), bg2: ok(0.32, 0.08, h + 30), ink: ok(0.96, 0.02, h), muted: ok(0.78, 0.04, h), accent: ok(0.8, 0.15, h), soft: ok(0.33, 0.05, h), line: ok(0.38, 0.05, h), dark: true };
    case 'sakin':
    default:
      return { bg: ok(0.975, 0.018, h), bg2: ok(0.94, 0.04, h + 25), ink: ok(0.25, 0.03, h), muted: ok(0.5, 0.03, h), accent: ok(0.56, 0.15, h), soft: ok(0.92, 0.04, h), line: ok(0.9, 0.025, h), dark: false };
  }
}

const mix = (c, pct) => `color-mix(in oklch, ${c} ${pct}%, transparent)`;

// Yüzey (kutunun arkaplanı) → CSS background değeri
export function surfaceCss(surface, t) {
  switch (surface) {
    case 'gradyan': return `linear-gradient(140deg, ${t.bg} 10%, ${t.bg2})`;
    case 'nokta': return `radial-gradient(${mix(t.ink, 16)} 1.1px, transparent 1.5px) 0 0 / 14px 14px, ${t.bg}`;
    case 'cizgi': return `repeating-linear-gradient(-45deg, transparent 0 11px, ${mix(t.ink, 6)} 11px 13px), ${t.bg}`;
    case 'izgara': return `linear-gradient(${t.line} 1px, transparent 1px) 0 0 / 100% 20px, linear-gradient(90deg, ${t.line} 1px, transparent 1px) 0 0 / 20px 100%, ${t.bg}`;
    case 'dalga': return `radial-gradient(130% 55% at 0% 105%, ${t.bg2} 0 42%, transparent 43%), radial-gradient(90% 45% at 100% 112%, ${mix(t.accent, 28)} 0 46%, transparent 47%), ${t.bg}`;
    case 'kagit': return `linear-gradient(90deg, transparent 22px, ${mix(t.accent, 35)} 22px 23px, transparent 23px), repeating-linear-gradient(transparent 0 25px, ${t.line} 25px 26px), ${t.bg}`;
    case 'cam': return mix(t.bg, 62);
    case 'duz':
    default: return t.bg;
  }
}

export const FONT_STACK = {
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
  yuvarlak: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif',
};

// Kutunun kökü için CSS değişkenleri
export function cardVars(style) {
  const t = tones(style.hue, style.mood);
  return {
    '--bg': t.bg, '--bg2': t.bg2, '--ink': t.ink, '--muted': t.muted, '--accent': t.accent,
    '--soft': t.soft, '--line': t.line, '--surface': surfaceCss(style.surface, t), '--font': FONT_STACK[style.font] ?? FONT_STACK.sans,
  };
}

// ---------- Süs şekilleri (Material 3 Expressive şekillerinden esinli) ----------
// Kutupsal fonksiyon r(θ) örneklenerek 100×100 kutuya çizilir. Deterministik.
function polar(rFn, n = 180) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = rFn(a);
    pts.push(`${(50 + Math.cos(a) * r * 44).toFixed(2)} ${(50 + Math.sin(a) * r * 44).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}

export function decorPath(decor) {
  switch (decor) {
    case 'kurabiye': return polar((a) => 0.92 + 0.08 * Math.cos(9 * a));
    case 'cicek': return polar((a) => 0.82 + 0.18 * Math.cos(8 * a));
    case 'patlama': return polar((a) => 0.8 + 0.2 * Math.sign(Math.cos(12 * a)) * Math.abs(Math.cos(12 * a)) ** 0.6);
    case 'yonca': return polar((a) => 0.72 + 0.28 * Math.abs(Math.cos(2 * a)));
    case 'kemer': return 'M8 96V48A42 42 0 0 1 92 48V96Z';
    default: return null;
  }
}

// =============================================================
// TUVAL TEMASI — kullanıcıyla birlikte gelişir
// -------------------------------------------------------------
//  0 kutu  → sade kâğıt
//  1 kutu  → kutunun renginden hafif bir ışık
//  2-3     → en baskın renklerden yumuşak bir karışım
//  4+      → karışım + baskın renkte desen
//  Akşam (20:00–06:00) → aynı renkler koyu tonda
// Kullanıcı isterse ("tuvali gece gökyüzü gibi yap") temayı kendisi
// belirler; "otomatiğe dön" deyince yine kutulardan türetilir.
// Saf fonksiyon: aynı kutular + aynı "şu an" → aynı tema.
// =============================================================

// Dairesel ortalama: 350° ile 10°'nin ortalaması 0°'dir, 180° değil
export function circularMeanHue(entries) {
  let x = 0, y = 0;
  for (const { hue, weight } of entries) {
    x += Math.cos((hue * Math.PI) / 180) * weight;
    y += Math.sin((hue * Math.PI) / 180) * weight;
  }
  if (Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) return null;
  return H((Math.atan2(y, x) * 180) / Math.PI);
}

function patternCss(pattern, inkMix) {
  switch (pattern) {
    case 'nokta': return `radial-gradient(${inkMix} 1px, transparent 1.4px) 0 0 / 22px 22px`;
    case 'izgara': return `linear-gradient(${inkMix} 1px, transparent 1px) 0 0 / 100% 32px, linear-gradient(90deg, ${inkMix} 1px, transparent 1px) 0 0 / 32px 100%`;
    case 'dalga': return `repeating-radial-gradient(circle at 0 100%, transparent 0 38px, ${inkMix} 38px 39px)`;
    case 'kagit': return `repeating-linear-gradient(transparent 0 31px, ${inkMix} 31px 32px)`;
    case 'yildiz': return `radial-gradient(${inkMix} 1px, transparent 1.6px) 0 0 / 53px 47px, radial-gradient(${inkMix} 1.3px, transparent 1.8px) 19px 23px / 71px 61px`;
    default: return null;
  }
}

export function canvasTheme(items, nowMs, override = null) {
  const hour = new Date(nowMs).getHours();
  const night = hour >= 20 || hour < 6;

  if (override && !override.auto) {
    const t = tones(override.hue, override.mood);
    const dark = t.dark;
    if (override.scene) {
      // Çizilen manzarada zemin gökyüzüdür
      return { background: `linear-gradient(${t.bg2}, ${t.bg} 60%, ${t.soft})`, dark, stage: 'ozel', label: 'Arkaplanı sen çizdirdin' };
    }
    const pat = patternCss(override.pattern, dark ? 'oklch(1 0 0 / .14)' : 'oklch(0 0 0 / .07)');
    return {
      background: [pat, `radial-gradient(80% 70% at 15% 10%, ${t.bg2}, transparent 70%)`, `radial-gradient(70% 60% at 90% 90%, ${t.soft}, transparent 70%)`, t.bg].filter(Boolean).join(', '),
      dark,
      stage: 'ozel',
      label: 'Arkaplanı sen seçtin',
    };
  }

  const styles = items.map((it) => ({ s: resolveStyle(it.tarif), weight: Math.max(1, it.w * it.h) }));
  const n = styles.length;
  const base = night ? 'oklch(0.27 0.02 260)' : 'oklch(0.965 0.008 85)';
  const dotInk = night ? 'oklch(1 0 0 / .10)' : 'oklch(0.55 0.02 85 / .35)';

  if (n === 0) {
    return { background: `radial-gradient(${dotInk} 1px, transparent 1px) 0 0 / 22px 22px, ${base}`, dark: night, stage: 0, label: 'Tuval boş, kutu ekledikçe renklenecek' };
  }

  // En ağır (büyük) kutuların tonları öne çıkar
  const byWeight = [...styles].sort((a, b) => b.weight - a.weight || a.s.hue - b.s.hue);
  const distinct = [];
  for (const { s } of byWeight) {
    if (distinct.every((h) => Math.min(Math.abs(h - s.hue), 360 - Math.abs(h - s.hue)) > 25)) distinct.push(s.hue);
    if (distinct.length === 3) break;
  }
  const dominant = circularMeanHue(styles.map(({ s, weight }) => ({ hue: s.hue, weight }))) ?? distinct[0];
  const L = night ? 0.36 : 0.9;
  const C = night ? 0.07 : 0.07;
  const spots = [['12% 8%', '70% 60%'], ['92% 20%', '60% 55%'], ['55% 100%', '75% 60%']];
  const stage = n === 1 ? 1 : n <= 3 ? 2 : 3;
  const blobs = distinct.slice(0, stage === 1 ? 1 : 3).map((h, i) => `radial-gradient(${spots[i][1]} at ${spots[i][0]}, ${ok(L, C, h)}, transparent 72%)`);
  const patInk = night ? 'oklch(1 0 0 / .12)' : `oklch(0.55 0.07 ${H(dominant)} / .32)`;
  const pattern = stage === 3 ? patternCss('nokta', patInk) : `radial-gradient(${dotInk} 1px, transparent 1px) 0 0 / 22px 22px`;
  const tint = ok(night ? 0.26 : 0.97, night ? 0.025 : 0.012, dominant);

  return {
    background: [pattern, ...blobs, tint].join(', '),
    dark: night,
    stage,
    dominant,
    label: `${n} kutudan renk aldı${night ? ' · akşam tonu' : ''}`,
  };
}
