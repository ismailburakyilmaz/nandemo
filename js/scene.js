// =============================================================
// scene.js — Yapay zekânın ÇİZDİĞİ arkaplan (dağ, ev, yağmur...)
// -------------------------------------------------------------
// LLM SVG ya da kod yazmaz; 160×90'lık bir kâğıda neyi, nereye, hangi
// boyda ve renkte koyacağını JSON olarak söyler:
//   { "effects": ["yagmur"], "items": [ {"k":"dag","x":10,"y":30,"w":70,"h":60,"hue":250,"l":45} ] }
// İki tür parça var:
//  • hazır figürler: dağ, tepe, deniz + figures.js'teki 48 çizim
//  • serbest çizim:  kutu, daire, cokgen, cizgi → listede olmayan her şey
//    (gemi, köprü, kedi...) bunlardan kurulur
// Sayılar doğrulanır, SVG'yi biz createElementNS ile kurarız: içeri
// metin, adres ya da betik girmesinin yolu yok. Aynı sahne → aynı resim.
// =============================================================

import { LIB, col } from './figures.js';

export const FIGURES = ['dag', 'fuji', 'tepe', 'deniz', ...Object.keys(LIB)];
export const FREE = ['kutu', 'daire', 'cokgen', 'cizgi'];
export const EFFECTS = ['yagmur', 'kar', 'yildiz', 'yaprak', 'kabarcik', 'atesbocegi'];
export const SCENE_LIMITS = { items: 40, effects: 2, points: 24, art: 12 };

const NUM = { x: [-80, 240], y: [-80, 170], w: [1, 320], h: [1, 200], hue: [0, 359], l: [0, 100], s: [0, 100], t: [0.2, 12] };
const KEYS = { cokgen: ['k', 'pts', 'hue', 'l', 's'], cizgi: ['k', 'pts', 't', 'hue', 'l', 's'] };
const BOX_KEYS = ['k', 'x', 'y', 'w', 'h', 'hue', 'l', 's'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const inRange = (v, [lo, hi]) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const keysOf = (k) => KEYS[k] ?? BOX_KEYS;

function itemError(it) {
  if (!isObj(it) || ![...FIGURES, ...FREE].includes(it.k)) return 'bilinmeyen parça';
  const allowed = keysOf(it.k);
  const extra = Object.keys(it).filter((k) => !allowed.includes(k));
  if (extra.length) return `izin verilmeyen alan(lar): ${extra.join(', ')}`;
  for (const k of ['hue', 'l', 's', 't']) if (it[k] !== undefined && !inRange(it[k], NUM[k])) return `${k} aralık dışında`;
  if (allowed === BOX_KEYS) {
    for (const k of ['x', 'y', 'w', 'h']) if (!inRange(it[k], NUM[k])) return `${k} aralık dışında`;
  } else if (!Array.isArray(it.pts) || it.pts.length < (it.k === 'cizgi' ? 2 : 3) || it.pts.length > SCENE_LIMITS.points ||
    !it.pts.every((p) => Array.isArray(p) && p.length === 2 && inRange(p[0], NUM.x) && inRange(p[1], NUM.y))) {
    return 'pts: [[x,y],...] olmalı';
  }
  return null;
}

export function sceneErrors(sc) {
  if (!isObj(sc)) return ['scene: nesne olmalı'];
  const errors = [];
  const extra = Object.keys(sc).filter((k) => !['effects', 'items'].includes(k));
  if (extra.length) errors.push(`scene: izin verilmeyen alan(lar): ${extra.join(', ')}`);
  const fx = sc.effects ?? [];
  if (!Array.isArray(fx) || fx.length > SCENE_LIMITS.effects || !fx.every((e) => EFFECTS.includes(e))) errors.push(`scene.effects: en çok ${SCENE_LIMITS.effects}, ${EFFECTS.join(', ')}`);
  const items = sc.items ?? [];
  if (!Array.isArray(items) || items.length > SCENE_LIMITS.items) errors.push(`scene.items: en çok ${SCENE_LIMITS.items} parça`);
  else items.forEach((it, i) => { const e = itemError(it); if (e) errors.push(`scene.items[${i}]: ${e}`); });
  return errors;
}

// Tek bozuk parça yüzünden bütün resmi çöpe atmayalım: sayıları aralığa çek,
// tanımadığımız alan ve parçaları at. Sonuç yine sceneErrors'tan geçer.
function cleanItems(list, max) {
  const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
  return (Array.isArray(list) ? list : []).map((it) => {
    if (!isObj(it)) return null;
    const out = {};
    for (const k of keysOf(it.k)) {
      const v = it[k];
      if (v === undefined) continue;
      if (k === 'k') out.k = v;
      else if (k === 'pts') out.pts = Array.isArray(v) ? v.slice(0, SCENE_LIMITS.points).map((p) => (Array.isArray(p) ? [clamp(Number(p[0]), NUM.x), clamp(Number(p[1]), NUM.y)] : p)) : v;
      else if (Number.isFinite(Number(v))) out[k] = k === 'hue' ? ((Math.round(Number(v)) % 360) + 360) % 360 : clamp(Number(v), NUM[k]);
    }
    return itemError(out) ? null : out;
  }).filter(Boolean).slice(0, max);
}

// Kutunun resmi: 100×100'lük küçük kâğıt, aynı parçalar
export function artErrors(art) {
  if (!Array.isArray(art) || !art.length || art.length > SCENE_LIMITS.art) return [`art: 1-${SCENE_LIMITS.art} parça`];
  return art.map(itemError).map((e, i) => e && `art[${i}]: ${e}`).filter(Boolean);
}
export const cleanArt = (raw) => { const a = cleanItems(raw, SCENE_LIMITS.art); return a.length ? a : null; };

export function cleanScene(raw) {
  if (!isObj(raw)) return null;
  const items = cleanItems(raw.items, SCENE_LIMITS.items);
  const effects = [...new Set((Array.isArray(raw.effects) ? raw.effects : [raw.effects]).filter((e) => EFFECTS.includes(e)))].slice(0, SCENE_LIMITS.effects);
  return items.length || effects.length ? { effects, items } : null;
}

// ---------- parça → şekiller (saf: testte de kullanılır) ----------
// Her şekil: { d | c:[cx,cy,rx,ry], fill, stroke?, sw?, o? }
const TERRAIN = { dag: [255, 45, 25], fuji: [255, 52, 32], tepe: [145, 55, 45], deniz: [230, 55, 50], kutu: [250, 60, 30], daire: [250, 60, 30], cokgen: [250, 60, 30], cizgi: [250, 30, 15] };
const n = (v) => Number(v.toFixed(2));
const PAIR = /-?\d*\.?\d+(?:e-?\d+)?/g;

// Kütüphane figürünü verilen kutuya oranını bozmadan yerleştir
function libShapes(it, dark) {
  const f = LIB[it.k];
  let { x, y, w, h } = it;
  if (f.r) {
    const fw = Math.min(w, h * f.r), fh = fw / f.r;
    x += (w - fw) / 2;
    y += f.up ? h - fh : (h - fh) / 2;
    w = fw; h = fh;
  }
  const [hue, l, s] = [it.hue ?? f.c[0], it.l ?? f.c[1], it.s ?? f.c[2]];
  const m = (dl = 0, dh = 0, ds = 0) => col(hue + dh, l + dl, s + ds);
  return f.d(m, dark, { w, h }).map((a) => {
    const out = { fill: a.fill, stroke: a.stroke, sw: a.sw && n(a.sw * w), o: a.o };
    if (a.c) out.c = [n(x + a.c[0] * w), n(y + a.c[1] * h), n(a.c[2] * w), n(a.c[3] * h)];
    else { let i = 0; out.d = a.d.replace(PAIR, (v) => ` ${n(i++ % 2 ? y + Number(v) * h : x + Number(v) * w)}`); }
    return out;
  });
}

export function itemShapes(it, dark = false) {
  if (LIB[it.k]) return libShapes(it, dark);
  const [dh, dl, ds] = TERRAIN[it.k];
  const hue = it.hue ?? dh, l = it.l ?? dl, s = it.s ?? ds;
  const main = col(hue, l, s);
  const { x = 0, y = 0, w = 0, h = 0 } = it;
  const X = (u) => n(x + u * w), Y = (v) => n(y + v * h);
  const poly = (pts) => `M${pts.map(([u, v]) => `${X(u)} ${Y(v)}`).join('L')}Z`;
  const free = (pts) => pts.map(([a, b]) => `${n(a)} ${n(b)}`).join('L');

  switch (it.k) {
    case 'dag': return [
      // etek: öndeki tepelerin arasından gökyüzü görünmesin
      { d: `M${X(0)} ${Y(1)}H${X(1)}V${n(y + h + Math.max(0, Math.min(14, 95 - y - h)))}H${X(0)}Z`, fill: main },
      { d: poly([[0, 1], [0.18, 0.62], [0.28, 0.7], [0.5, 0], [0.66, 0.42], [0.74, 0.34], [1, 1]]), fill: main },
      { d: poly([[0.5, 0], [0.66, 0.42], [0.74, 0.34], [1, 1], [0.6, 1], [0.52, 0.45]]), fill: col(hue, l - 9, s) },
      ...(h >= 22 ? [{ d: poly([[0.5, 0], [0.595, 0.25], [0.555, 0.2], [0.525, 0.3], [0.485, 0.2], [0.455, 0.29], [0.421, 0.25]]), fill: col(hue, 96, 5) }] : []),
    ];
    case 'fuji': return [
      { d: `M${X(0)} ${Y(1)}C${X(0.25)} ${Y(0.8)} ${X(0.34)} ${Y(0.3)} ${X(0.42)} ${Y(0)}L${X(0.58)} ${Y(0)}C${X(0.66)} ${Y(0.3)} ${X(0.75)} ${Y(0.8)} ${X(1)} ${Y(1)}Z`, fill: main },
      { d: `M${X(0.42)} ${Y(0)}L${X(0.58)} ${Y(0)}C${X(0.605)} ${Y(0.12)} ${X(0.63)} ${Y(0.24)} ${X(0.665)} ${Y(0.38)}L${X(0.6)} ${Y(0.3)}L${X(0.55)} ${Y(0.44)}L${X(0.49)} ${Y(0.29)}L${X(0.43)} ${Y(0.42)}L${X(0.385)} ${Y(0.29)}L${X(0.335)} ${Y(0.38)}C${X(0.37)} ${Y(0.24)} ${X(0.395)} ${Y(0.12)} ${X(0.42)} ${Y(0)}Z`, fill: col(hue, 97, 4) },
    ];
    case 'tepe': return [{ d: `M${X(0)} ${Y(1)}C${X(0.25)} ${Y(-0.33)} ${X(0.75)} ${Y(-0.33)} ${X(1)} ${Y(1)}Z`, fill: main }];
    case 'deniz': {
      const wave = (top, amp) => {
        const c = Math.max(2, Math.round(w / 14)), step = w / c;
        let d = `M${n(x)} ${n(top)}`;
        for (let i = 0; i < c; i++) d += `q${n(step / 4)} ${n(-amp)} ${n(step / 2)} 0t${n(step / 2)} 0`;
        return `${d}V${n(y + h)}H${n(x)}Z`;
      };
      const amp = Math.min(3, h * 0.12);
      return [{ d: wave(y + amp / 2, amp), fill: main }, { d: wave(y + h * 0.35, amp), fill: col(hue, l - 6, s) }, { d: wave(y + h * 0.68, amp), fill: col(hue, l - 12, s) }];
    }
    case 'kutu': return [{ d: poly([[0, 0], [1, 0], [1, 1], [0, 1]]), fill: main }];
    case 'daire': return [{ c: [X(0.5), Y(0.5), n(w / 2), n(h / 2)], fill: main }];
    case 'cokgen': return [{ d: `M${free(it.pts)}Z`, fill: main }];
    case 'cizgi': return [{ d: `M${free(it.pts)}`, fill: 'none', stroke: main, sw: it.t ?? 1 }];
    default: return [];
  }
}

// ---------- yerçekimi ----------
// LLM boyu, eni iyi seçiyor ama tepenin eğrisini hesaplayamıyor; ev havada
// kalabiliyor. Ev ve ağaçları altlarındaki en yüksek tepenin yüzeyine indiririz.
// (Zaten yere değen ya da daha önde duran figüre dokunulmaz.)
function hillTop(hill, px) {
  const u = (px - hill.x) / hill.w;
  if (u <= 0 || u >= 1) return Infinity;
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; (0.75 * (1 - t) ** 2 * t + 2.25 * (1 - t) * t * t + t ** 3 < u) ? lo = t : hi = t; }
  return hill.y + hill.h * ((1 - lo) ** 3 + lo ** 3 - 0.99 * lo * (1 - lo));
}

export function settle(items) {
  const hills = items.filter((i) => i.k === 'tepe');
  return items.map((it) => {
    if (!LIB[it.k]?.up) return it;
    // Evin iki köşesi de toprağa değsin: orta ve kenarlardaki en alçak yüzey
    const ground = Math.max(...[0.15, 0.5, 0.85].map((u) => Math.min(...hills.map((h) => hillTop(h, it.x + it.w * u)))));
    return Number.isFinite(ground) && it.y + it.h < ground ? { ...it, y: n(ground - it.h + 0.8) } : it;
  });
}

// ---------- ekrana çizim ----------
const NS = 'http://www.w3.org/2000/svg';
const COUNT = { yagmur: 70, kar: 55, yildiz: 70, yaprak: 18, kabarcik: 26, atesbocegi: 22 };

// Tohumlu rastgelelik: damlalar her açılışta aynı yerde (test edilebilir)
function seeded(seed) {
  let a = seed;
  return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; };
}

function drawItems(viewBox, items, dark) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  settle(items).forEach((it) => itemShapes(it, dark).forEach((sh) => {
    const e = document.createElementNS(NS, sh.c ? 'ellipse' : 'path');
    if (sh.c) ['cx', 'cy', 'rx', 'ry'].forEach((k, i) => e.setAttribute(k, String(sh.c[i])));
    else e.setAttribute('d', sh.d);
    e.setAttribute('fill', sh.fill);
    if (sh.stroke) { e.setAttribute('stroke', sh.stroke); e.setAttribute('stroke-width', String(sh.sw)); e.setAttribute('stroke-linecap', 'round'); e.setAttribute('stroke-linejoin', 'round'); }
    if (sh.o) e.setAttribute('opacity', String(sh.o));
    svg.append(e);
  }));
  return svg;
}

export const renderArt = (art, dark) => drawItems('0 0 100 100', art, dark);

export function renderScene(root, scene, dark) {
  root.replaceChildren();
  if (!scene) return;
  root.append(drawItems('0 0 160 90', scene.items ?? [], dark));
  (scene.effects ?? []).forEach((fx, k) => {
    const layer = document.createElement('div');
    layer.className = `fx fx-${fx}`;
    const rnd = seeded(7 + k * 101);
    for (let i = 0; i < COUNT[fx]; i++) {
      const p = document.createElement('i');
      p.style.cssText = `left:${(rnd() * 104 - 2).toFixed(2)}%;--y:${(rnd() * 100).toFixed(1)}%;--d:${(-rnd() * 14).toFixed(2)}s;--z:${(0.5 + rnd() * 0.8).toFixed(2)}`;
      layer.append(p);
    }
    root.append(layer);
  });
}
