// =============================================================
// describe.js — Kutunun "arkası": tarifi insan diliyle anlatır
// -------------------------------------------------------------
// Kullanıcı kutuyu çevirince yapay zekânın neyi, hangi yapı
// taşlarıyla kurduğunu görür (tersine mühendislik).
// Saf fonksiyon: aynı tarif → aynı cümleler (snapshot testi var).
// =============================================================

const NAMES = {
  text: 'Metin',
  counter: 'Sayaç',
  countdown: 'Geri sayım',
  progress: 'İlerleme çubuğu',
  checklist: 'Kontrol listesi',
  link: 'Bağlantı',
  clock: 'Saat',
  weather: 'Hava durumu',
  daily: 'Günlük kart destesi',
};

function fmtDate(s) {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  // Sabit biçim (tarayıcı diline göre değişmesin diye elle kuruyoruz)
  const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} ${hh}:${mm}`;
}

export function blockName(type) {
  return NAMES[type] ?? type;
}

export function describeBlock(b, all) {
  switch (b.type) {
    case 'text':
      return `Metin: “${b.text.length > 50 ? b.text.slice(0, 50) + '…' : b.text}”`;
    case 'counter': {
      const parts = [`Sayaç “${b.label}”: şu an ${b.value}`];
      parts.push(`her basışta ${b.step} değişir`);
      if (Number.isInteger(b.max)) parts.push(`hedef ${b.max}${b.unit ? ' ' + b.unit : ''}`);
      if (b.reset) parts.push(b.reset === 'gun' ? 'her gün sıfırlanır' : 'her pazartesi sıfırlanır');
      return parts.join(', ');
    }
    case 'countdown':
      return `Geri sayım “${b.label}”: hedef ${fmtDate(b.target)}`;
    case 'progress':
      if (b.of !== undefined) {
        const ref = all.find((x) => x.id === b.of);
        return `İlerleme çubuğu${b.label ? ` “${b.label}”` : ''}: ${ref ? blockName(ref.type).toLocaleLowerCase('tr-TR') : 'yapı taşı'} “${ref?.label ?? b.of}” ile bağlı`;
      }
      return `İlerleme çubuğu${b.label ? ` “${b.label}”` : ''}: ${fmtDate(b.from)} → ${fmtDate(b.to)} arası zaman`;
    case 'checklist': {
      const done = b.items.filter((i) => i.done).length;
      return `Kontrol listesi: ${b.items.length} madde, ${done} tanesi işaretli`;
    }
    case 'link':
      return `Bağlantı “${b.label}”: ${b.url}`;
    case 'clock':
      return `Saat${b.label ? ` “${b.label}”` : ''}: ${b.timezone} saat dilimi`;
    case 'weather':
      return `Hava durumu: ${b.city} (Open-Meteo'dan canlı)`;
    case 'daily': {
      const known = b.cards.filter((c) => c.mark === 'biliyordum').length;
      const fresh = b.cards.filter((c) => c.mark === 'yeni').length;
      return `Günlük kart destesi “${b.topic}”: ${b.cards.length} kart, her gün biri açılır${known + fresh ? ` (${known} biliyordun, ${fresh} yeni öğrendin)` : ''}`;
    }
    default:
      return blockName(b.type);
  }
}

const HUE_NAMES = [[15, 'kırmızı'], [45, 'turuncu'], [75, 'kehribar'], [110, 'sarı-yeşil'], [165, 'yeşil'], [200, 'turkuaz'], [245, 'mavi'], [285, 'mor'], [320, 'eflatun'], [352, 'pembe'], [360, 'kırmızı']];
const MOOD = { sakin: 'sakin', canli: 'canlı', pastel: 'pastel', koyu: 'koyu' };
const SURFACE = { duz: 'düz', gradyan: 'geçişli', nokta: 'noktalı', cizgi: 'çizgili', izgara: 'ızgaralı', dalga: 'dalgalı', kagit: 'defter kâğıdı', cam: 'buzlu cam' };
const SHAPE = { yumusak: 'yumuşak köşe', hap: 'hap', keskin: 'keskin köşe', kesik: 'kesik köşe', bilet: 'bilet', yaprak: 'yaprak' };
const FONT = { sans: 'sade yazı', serif: 'tırnaklı yazı', mono: 'daktilo yazı', yuvarlak: 'yuvarlak yazı' };
const DECOR = { kurabiye: 'kurabiye', cicek: 'çiçek', patlama: 'güneş patlaması', yonca: 'yonca', kemer: 'kemer', emoji: 'dev emoji' };

export const hueName = (h) => HUE_NAMES.find(([max]) => h < max)[1];

// Dosyadaki kısa adlar → okunur Türkçe (yazılmayanlar zaten doğru: kedi, roket, valiz...)
const FIGURE_NAMES = {
  dag: 'dağ', fuji: 'Fuji Dağı', agac: 'ağaç', cam: 'çam', cicek: 'çiçek', kaktus: 'kaktüs', gunes: 'güneş', yildiz: 'yıldız', kopru: 'köprü', fener: 'deniz feneri', cadir: 'çadır',
  ucak: 'uçak', kopek: 'köpek', kus: 'kuş', balik: 'balık', semsiye: 'şemsiye', kardanadam: 'kardan adam', lamba: 'kâğıt fener', torii: 'torii kapısı', top: 'futbol topu',
  kutu: 'serbest çizim', daire: 'serbest çizim', cokgen: 'serbest çizim', cizgi: 'serbest çizim',
};

export function describeStyle(st) {
  const parts = [`${hueName(st.hue)} tonlu (${st.hue}°)`, MOOD[st.mood], SURFACE[st.surface] + ' yüzey', SHAPE[st.shape] + ' şekli', FONT[st.font]];
  if (st.art?.length) parts.push(`resminde ${[...new Set(st.art.map((i) => FIGURE_NAMES[i.k] ?? i.k))].join(', ')}`);
  else if (st.decor && st.decor !== 'yok') parts.push(`köşede ${DECOR[st.decor]} süsü`);
  if (st.stickers?.length) parts.push(`çıkartmalar ${st.stickers.join(' ')}`);
  return `Görünüm: ${parts.join(', ')}`;
}

export function describeTarif(t, style) {
  const n = t.blocks.length;
  const head = `Bu kutu ${n} yapı taşından kuruldu (${t.w}×${t.h} hücre):`;
  const lines = [head, ...t.blocks.map((b, i) => `${i + 1}. ${describeBlock(b, t.blocks)}`)];
  if (style) lines.push(describeStyle(style));
  return lines;
}
