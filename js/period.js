// =============================================================
// period.js — "günde 8 bardak", "haftada 2 arama" gerçekten
// her gün / her hafta sıfırdan başlasın
// -------------------------------------------------------------
// Tarifte reset: "gun" | "hafta" varsa sayaç, takvim yeni döneme
// geçince 0'a (min'e) döner. "period" alanını kod basar; LLM yazmaz.
// Saf fonksiyon: aynı tarif + aynı gün → aynı sonuç.
// =============================================================

const pad = (n) => String(n).padStart(2, '0');

// Dönemin kimliği: gün için o gün, hafta için o haftanın pazartesisi
export function periodKey(reset, today) {
  if (reset === 'gun') return today;
  const [y, m, d] = today.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// Değişiklik yoksa aynı nesneyi döndürür
export function rollCounters(tarif, today) {
  let changed = false;
  const blocks = tarif.blocks.map((b) => {
    if (b.type !== 'counter' || !b.reset) return b;
    const key = periodKey(b.reset, today);
    if (b.period === key) return b;
    changed = true;
    return b.period ? { ...b, period: key, value: b.min ?? 0 } : { ...b, period: key };
  });
  return changed ? { ...tarif, blocks } : tarif;
}
