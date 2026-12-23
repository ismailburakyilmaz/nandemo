// =============================================================
// layout.js — Kutunun içeriği sığsın diye boyunu ayarlar
// -------------------------------------------------------------
// LLM w/h önerir ama bazen az tahmin eder (örn. geri sayıma
// ilerleme çubuğu ekleyip boyu büyütmez). Burada her yapı taşının
// yaklaşık yüksekliğinden gereken satır sayısını hesaplayıp
// h'yi en az o kadar yaparız. Saf ve deterministik: test edilebilir.
// (Dersteki "örtük kahin": kutunun içindeki metin taşmamalı.)
// =============================================================

const ROW_PX = 86;    // 80 hücre + 6 boşluk
const HEAD_PX = 50;   // başlık
const PAD_PX = 14;

const BLOCK_PX = {
  text: (b) => (b.size === 'l' ? 34 : 22) * Math.ceil(b.text.length / 38) + 6,
  counter: () => 72,
  countdown: () => 78,
  progress: () => 34,
  checklist: (b) => 30 * b.items.length + 36,
  link: () => 26,
  clock: (b) => (b.label ? 82 : 64),
  weather: () => 60,
  daily: () => 232, // cevap açıkken de sığsın
};

export function neededRows(tarif) {
  const gaps = 10 * (tarif.blocks.length - 1);
  const px = HEAD_PX + PAD_PX + gaps + tarif.blocks.reduce((s, b) => s + (BLOCK_PX[b.type]?.(b) ?? 40), 0);
  // Son parça kutuyu boydan boya kaplıyorsa resme altta yer aç
  const art = tarif.style?.art && ['progress', 'text', 'checklist'].includes(tarif.blocks.at(-1).type) ? 64 : 0;
  return Math.ceil((px + art) / ROW_PX);
}

// Yeni bir tarif nesnesi döndürür; h en fazla 6
export function fitHeight(tarif) {
  const h = Math.min(6, Math.max(tarif.h, neededRows(tarif)));
  const w = tarif.blocks.some((b) => b.type === 'daily') ? Math.max(4, tarif.w) : tarif.w; // kart metni dar kutuda okunmuyor
  return h === tarif.h && w === tarif.w ? tarif : { ...tarif, w, h };
}
