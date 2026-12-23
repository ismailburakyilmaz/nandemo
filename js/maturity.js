// =============================================================
// maturity.js — Tuvalin "olgunlaşması" (The Primer fikri)
// -------------------------------------------------------------
// Tuval sadece söyleneni yapmaz; bir kutu bir eşiğe gelince
// kendisi bir sonraki adımı ÖNERİR. Kullanıcı yine Evet/Hayır der.
// Kurallar deterministiktir: aynı kutu + aynı "şu an" → aynı öneri.
// "Şu an" parametre olarak gelir (clock.js), test edilebilir.
// =============================================================

import { deckState } from './daily.js';
import { todayStr } from './clock.js';

// Dönen değer: { key, text, intent } ya da null
// key: aynı öneriyi "Hayır" dendikten sonra tekrar göstermemek için
export function suggestFor(tarif, nowMs) {
  for (const b of tarif.blocks) {
    if (b.type === 'daily') {
      const s = deckState(b, todayStr(nowMs));
      if (s.finished) {
        const answered = s.known + s.fresh;
        const level = answered === 0 ? 'aynı seviyede' : s.known / answered >= 0.6 ? 'daha zor' : s.known / answered <= 0.3 ? 'biraz daha kolay' : 'aynı seviyede';
        return {
          key: `daily:${b.id}:${b.start}`,
          text: answered ? `Deste bitti: ${s.known} biliyordun, ${s.fresh} yeni öğrendin. Yenisini ${level} kurayım mı?` : 'Deste bitti. Yenisini kurayım mı?',
          intent: `“${b.topic}” destesi bitti. Aynı daily id ve konu ile ${s.total} YENİ kart yaz, ${level} olsun. mark değeri "yeni" olan kartlardan en çok 2 tanesini farklı bir soruyla tekrar sor; diğer eski kartları tekrarlama. Başlığı, görünümü ve diğer yapı taşlarını koru.`,
        };
      }
    }
    if (b.type === 'countdown') {
      const t = new Date(b.target).getTime();
      if (!Number.isNaN(t) && t <= nowMs) {
        return {
          key: `countdown:${b.target}`,
          text: `“${b.label}” zamanı geldi. Bu kutuyu sıradaki adıma göre dönüştüreyim mi?`,
          intent: `“${b.label}” için geri sayım bitti. Geri sayımı kaldır; yerine bunun ardından takip edilecek şeyi koy (örneğin sonucu not etmek için bir not ve kısa bir kontrol listesi). Başlığı ve rengi koru.`,
        };
      }
    }
    if (b.type === 'checklist' && b.items.length > 0 && b.items.every((it) => it.done)) {
      return {
        key: `checklist:${b.id}:${b.items.length}`,
        text: 'Listedeki her şey bitti. Yeni tur için listeyi sıfırlayayım mı?',
        intent: 'Listedeki tüm maddeler tamamlandı. Aynı maddeleri işaretsiz (done:false) olarak yeniden başlat; başlığı ve diğer yapı taşlarını koru.',
      };
    }
    // Her gün/hafta sıfırlanan sayaç zaten yarın yeniden başlar; öneri sadece toplam hedeflerde
    if (b.type === 'counter' && !b.reset && Number.isInteger(b.max) && b.value >= b.max) {
      return {
        key: `counter:${b.id}:${b.max}`,
        text: `Hedefe ulaştın (${b.max}${b.unit ? ' ' + b.unit : ''}). Hedefi yükseltip yeniden başlayayım mı?`,
        intent: `“${b.label}” sayacı hedefe (${b.max}) ulaştı. max değerini yaklaşık %25 artır (tam sayıya yuvarla) ve value'yu 0 yap; diğer her şeyi koru.`,
      };
    }
  }
  return null;
}
