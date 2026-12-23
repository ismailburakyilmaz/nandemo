// =============================================================
// daily.js — "Her gün bana bir şey öğret" yapı taşının mantığı
// -------------------------------------------------------------
// LLM her gün yeniden çağrılmaz. Bir kerede küçük bir DESTE yazar
// (örn. 7 soru-cevap); hangi kartın açık olduğunu TAKVİM belirler.
//  • Aynı gün → aynı kart (deterministik, kota harcamaz)
//  • Önce soru, sonra cevap: hatırlamaya çalışmak öğrenmeyi güçlendirir
//  • "Biliyordum" / "Yeni öğrendim" işaretleri tarifte saklanır;
//    deste bitince yeni deste bunlara göre kurulur (The Primer:
//    okuruyla birlikte olgunlaşan kitap)
// Hepsi saf fonksiyon; "bugün" parametre olarak gelir.
// =============================================================

const DAY_MS = 86400000;
const utc = (d) => Date.UTC(...d.split('-').map((n, i) => (i === 1 ? n - 1 : Number(n))));

// Takvim günü farkı (yaz saati geçişinden etkilenmesin diye UTC üzerinden)
export function daysBetween(from, to) {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

// Destenin bugünkü durumu
export function deckState(b, today) {
  const n = b.cards.length;
  const passed = b.start ? Math.max(0, daysBetween(b.start, today)) : 0;
  return {
    index: Math.min(passed, n - 1), // bugün açılan kart
    total: n,
    finished: passed >= n,          // son kartın günü de geçti
    known: b.cards.filter((c) => c.mark === 'biliyordum').length,
    fresh: b.cards.filter((c) => c.mark === 'yeni').length,
  };
}

// Başlangıç gününü ve işaretleri LLM'e bırakmayız, kodla biz basarız:
//  • yeni deste → bugün başlar, işaretsizdir
//  • aynı deste (sadece görünüm değişti) → günü ve işaretleri korunur
export function stampDaily(tarif, oldTarif, today) {
  if (!tarif.blocks.some((b) => b.type === 'daily')) return tarif;
  const blocks = tarif.blocks.map((b) => {
    if (b.type !== 'daily') return b;
    const old = oldTarif?.blocks.find((o) => o.type === 'daily' && o.id === b.id);
    const same = old && old.cards.length === b.cards.length && old.cards.every((c, i) => c.q === b.cards[i].q);
    if (same) return { ...b, start: old.start ?? today, cards: old.cards };
    return { ...b, start: today, cards: b.cards.map(({ q, a }) => ({ q, a })) };
  });
  return { ...tarif, blocks };
}

// "Kim doğrulayacak?" → kullanıcı tek dokunuşla kendisi kontrol edebilsin
export function verifyUrl(card) {
  return `https://www.google.com/search?q=${encodeURIComponent(card.q)}`;
}
