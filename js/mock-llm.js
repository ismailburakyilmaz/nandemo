// =============================================================
// mock-llm.js — DENEME MODU: yapay zekâ yerine kurallı taklit
// -------------------------------------------------------------
// Ne zaman kullanılır? Adres çubuğunda ?mock=1 varsa.
//  - Uçtan uca (Playwright) testler internete/kotaya bağlı olmasın
//  - API anahtarı yokken arayüzü denemek için
// Gerçek yapay zekâ DEĞİLDİR; ekranda "Deneme modu" yazar.
// Aynı girdi → her zaman aynı çıktı (tam deterministik).
// =============================================================

import { normalizeIntent } from './schema.js';

const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const ZONES = { tokyo: 'Asia/Tokyo', 'new york': 'America/New_York', londra: 'Europe/London', berlin: 'Europe/Berlin', istanbul: 'Europe/Istanbul' };
const pad = (n) => String(n).padStart(2, '0');
const cap = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

// "15 ocak" / "15 ocak 10:30" → "2027-01-15T10:30" (yıl verilmezse bugünden sonraki ilk tarih)
function findDate(text, today) {
  const m = text.match(new RegExp(`(\\d{1,2})\\s+(${MONTHS.join('|')})(?:\\s+(\\d{4}))?(?:\\s+(?:saat\\s+)?(\\d{1,2})[:.](\\d{2}))?`));
  if (!m) return null;
  const day = Number(m[1]);
  const month = MONTHS.indexOf(m[2]) + 1;
  const [ty, tm, td] = today.split('-').map(Number);
  let year = m[3] ? Number(m[3]) : ty;
  if (!m[3] && (month < tm || (month === tm && day < td))) year += 1;
  const hh = m[4] ? Number(m[4]) : 9;
  const mm = m[5] ? Number(m[5]) : 0;
  return `${year}-${pad(month)}-${pad(day)}T${pad(hh)}:${pad(mm)}`;
}

function countdownLabel(text) {
  const before = text.split(/geri say|kaç gün/)[0].replace(/\b(için|bana|bir)\b/g, ' ').trim().split(' ').filter(Boolean);
  if (!before.length) return 'Geri sayım';
  const last = before[before.length - 1];
  before[before.length - 1] = last.length > 5 ? last.replace(/(ma|me)$/, '') : last;
  return cap(before.join(' ')).slice(0, 60);
}

// Deneme modu desteleri elle yazıldı (gerçek modda desteyi yapay zekâ yazar)
const DECKS = {
  koken: { title: 'Kelimeler nereden geldi', topic: 'Kelime kökenleri', emoji: '🗝️', cards: [
    { q: '“Çarşamba” kelimesinin içinde hangi sayı saklı?', a: 'Dört. Farsça “çehar” (dört) ve “şenbe”den gelir: cumartesiden sonraki dördüncü gün.' },
    { q: 'Şampuan önceden bir sıvı değil, bir hareketti. Hangisi?', a: 'Masaj. Hintçe “çampo”, ovmak ve bastırmak demek; İngilizceye oradan geçti.' },
    { q: 'İngilizcedeki “kiosk” hangi Türkçe kelimeden gelir?', a: 'Köşk. Türkçeye de Farsçadan gelmişti; Fransızca üzerinden Avrupa’ya yayıldı.' },
    { q: '“Robot” ilk kullanıldığında ne anlama geliyordu?', a: 'Angarya. Çekçe “robota” zorunlu iş demek; 1920’de Karel Čapek’in bir oyununda geçti.' },
    { q: '“Algoritma” aslında kimin adı?', a: 'El-Harezmî’nin. 9. yüzyıl matematikçisinin adı Latinceye “Algoritmi” diye çevrildi.' },
    { q: 'Pantolon adını hangi tiyatro karakterinden aldı?', a: 'Pantalone’den. İtalyan halk tiyatrosunun uzun, dar paçalı giyinen Venedikli tüccarı.' },
    { q: 'Dünya “yoğurt”u hangi fiilimizden öğrendi?', a: 'Yoğurmak. Kelime birçok dile Türkçeden, neredeyse hiç değişmeden geçti.' },
  ] },
  karisik: { title: 'Bugünün bilgisi', topic: 'Karışık', emoji: '💡', cards: [
    { q: 'Bir günü bir yılından uzun olan gezegen hangisi?', a: 'Venüs. Kendi çevresinde 243, Güneş’in çevresinde 225 Dünya gününde döner.' },
    { q: 'Ahtapotun kaç kalbi var?', a: 'Üç. İkisi solungaçlara, biri vücudun geri kalanına kan pompalar.' },
    { q: 'Botanikte hangisi üzümsü meyve sayılır: çilek mi, muz mu?', a: 'Muz. Çilek ise birçok küçük meyvenin bir arada durduğu bir toplu meyve.' },
    { q: 'Güneş şu an sönse kaç dakika sonra fark ederdik?', a: 'Yaklaşık 8 dakika. Işığın Dünya’ya gelmesi 8 dakika 20 saniye kadar sürüyor.' },
    { q: 'Bal neden kolay kolay bozulmaz?', a: 'Suyu çok az, kendisi asitlidir. Bakteriler bu ortamda çoğalamaz.' },
    { q: '1947’de bir bilgisayarın içinden çıkıp deftere yapıştırılan “bug” neydi?', a: 'Bir güve. Harvard Mark II’nin rölesine sıkışmıştı.' },
    { q: 'Eyfel Kulesi yazın neden birkaç santim uzar?', a: 'Isınan demir genleşir. Kule sıcak günlerde yaklaşık 15 santime kadar uzayabilir.' },
  ] },
};

const THEMES = [
  [/karadeniz/, { hue: 175, mood: 'koyu', pattern: 'dalga' }],
  [/otomati|eski haline|kutulara göre/, { auto: true }],
  [/gece|gökyüzü|uzay|yıldız/, { hue: 262, mood: 'koyu', pattern: 'yildiz' }],
  [/deniz|okyanus|mavi/, { hue: 205, mood: 'sakin', pattern: 'dalga' }],
  [/orman|doğa|yeşil/, { hue: 145, mood: 'pastel', pattern: 'nokta' }],
  [/defter|kâğıt|kağıt/, { hue: 75, mood: 'sakin', pattern: 'kagit' }],
  [/gün batımı|sıcak|turuncu/, { hue: 35, mood: 'pastel', pattern: 'yok' }],
];

function create(text, today) {
  // Netleştirme cevabı eklenmişse ("... Cevap: 15 ocak") tarihi oradan da bulabiliriz
  let m;

  if (/tuval|arkaplan|arka plan|sayfa/.test(text)) {
    const hit = THEMES.find(([re]) => re.test(text));
    return hit ? { action: 'theme', theme: hit[1] } : { action: 'theme', theme: { hue: 300, mood: 'pastel', pattern: 'nokta' } };
  }

  if (/her gün/.test(text) && /öğret|bilgi|göster|sor/.test(text)) {
    const d = /kelime|köken/.test(text) ? DECKS.koken : DECKS.karisik;
    return { action: 'create', widget: { title: d.title, emoji: d.emoji, style: { hue: 285, mood: 'koyu', surface: 'gradyan', shape: 'yaprak', font: 'serif', decor: 'yonca' }, w: 4, h: 4, blocks: [
      { type: 'daily', id: 'gunluk', topic: d.topic, cards: d.cards },
    ] } };
  }

  if ((m = text.match(/(\S+)\s+haftada\s+(\d+)\s*(?:kez|kere|defa)/))) {
    return { action: 'create', widget: { title: `${cap(m[1])} ara`, emoji: '☎️', style: { hue: 28, mood: 'pastel', surface: 'nokta', shape: 'hap', font: 'yuvarlak', decor: 'cicek' }, w: 3, h: 3, blocks: [
      { type: 'counter', id: 'arama', label: 'Bu hafta', value: 0, step: 1, min: 0, max: Number(m[2]), unit: 'arama', reset: 'hafta' },
      { type: 'progress', label: 'Haftalık söz', of: 'arama' },
    ] } };
  }

  if ((m = text.match(/(\d+)\s*bardak/)) || /su iç/.test(text)) {
    const max = m ? Number(m[1]) : 8;
    return { action: 'create', widget: { title: 'Su takibi', emoji: '💧', style: { hue: 205, mood: 'sakin', surface: 'dalga', shape: 'hap', font: 'yuvarlak', decor: 'yok' }, w: 3, h: 3, blocks: [
      { type: 'counter', id: 'su', label: 'Bugün', value: 0, step: 1, min: 0, max, unit: 'bardak', reset: 'gun' },
      { type: 'progress', label: 'Günlük hedef', of: 'su' },
    ] } };
  }

  if (/geri say|kaç gün|yola çık/.test(text)) {
    const target = findDate(text, today);
    if (!target) return { action: 'clarify', question: /yola çık/.test(text) ? 'Ne zaman yola çıkıyorsun?' : 'Hangi tarih ve saate geri sayayım? (örn. 15 Ocak 09:00)' };
    const label = /yola çık/.test(text) ? 'Yola çıkış' : countdownLabel(text);
    return { action: 'create', widget: { title: label.slice(0, 40), emoji: '⏳', style: { hue: 18, mood: 'canli', surface: 'cizgi', shape: 'bilet', font: 'sans', decor: 'emoji' }, w: 4, h: 2, blocks: [
      { type: 'countdown', label, target },
    ] } };
  }

  if ((m = text.match(/(\d+)\s*kitap/))) {
    return { action: 'create', widget: { title: 'Okuma hedefi', emoji: '📚', style: { hue: 30, mood: 'pastel', surface: 'duz', shape: 'yaprak', font: 'serif', decor: 'kemer' }, w: 3, h: 3, blocks: [
      { type: 'counter', id: 'kitap', label: 'Okunan', value: 0, step: 1, min: 0, max: Number(m[1]), unit: 'kitap' },
      { type: 'progress', label: 'Hedef', of: 'kitap' },
    ] } };
  }

  if (/yapılacak|liste/.test(text)) {
    const after = text.includes(':') ? text.split(':').slice(1).join(':') : '';
    const items = after.split(/,| ve /).map((s) => s.trim()).filter(Boolean).slice(0, 20).map((s) => ({ text: cap(s).slice(0, 120), done: false }));
    if (!items.length) return { action: 'clarify', question: 'Listeye neler yazayım? Virgülle ayırarak söyleyebilirsin.' };
    return { action: 'create', widget: { title: 'Yapılacaklar', emoji: '✅', style: { hue: 145, mood: 'sakin', surface: 'kagit', shape: 'keskin', font: 'serif', decor: 'yok' }, w: 4, h: 3, blocks: [
      { type: 'checklist', id: 'liste', items },
      { type: 'progress', label: 'Tamamlanan', of: 'liste' },
    ] } };
  }

  if ((m = text.match(/([a-zçğıöşü ]+?)\s+hava/))) {
    const city = cap(m[1].trim().split(' ').pop());
    return { action: 'create', widget: { title: `${city} hava durumu`, emoji: '🌤️', style: { hue: 75, mood: 'pastel', surface: 'gradyan', shape: 'yumusak', font: 'yuvarlak', decor: 'patlama' }, w: 3, h: 2, blocks: [
      { type: 'weather', city },
    ] } };
  }

  if (/saat/.test(text)) {
    const key = Object.keys(ZONES).find((k) => text.includes(k.toLocaleLowerCase('tr-TR')));
    if (key) {
      return { action: 'create', widget: { title: `${cap(key)} saati`, emoji: '🕒', style: { hue: 265, mood: 'koyu', surface: 'izgara', shape: 'kesik', font: 'mono', decor: 'yok' }, w: 3, h: 2, blocks: [
        { type: 'clock', label: cap(key), timezone: ZONES[key] },
      ] } };
    }
  }

  if ((m = text.match(/https?:\/\/\S+/))) {
    return { action: 'create', widget: { title: 'Bağlantı', emoji: '🔗', style: { hue: 190, mood: 'sakin', surface: 'nokta', shape: 'hap', font: 'sans', decor: 'yok' }, w: 3, h: 1, blocks: [
      { type: 'link', label: new URL(m[0]).hostname, url: m[0] },
    ] } };
  }

  if (/^not|hatırlat/.test(text)) {
    const body = text.includes(':') ? text.split(':').slice(1).join(':').trim() : text;
    return { action: 'create', widget: { title: 'Not', emoji: '📝', style: { hue: 95, mood: 'pastel', surface: 'kagit', shape: 'yaprak', font: 'serif', decor: 'cicek' }, w: 3, h: 2, blocks: [
      { type: 'text', text: cap(body).slice(0, 280), size: 'm' },
    ] } };
  }

  return { action: 'reject', message: 'Deneme modunda bunu anlayamadım. Örneğin “her gün bana bir bilgi öğret” ya da “Samsun hava durumu” yaz.' };
}

function update(text, w, today) {
  const t = structuredClone(w);
  let changed = false;
  let m;

  if (/geri sayım bitti/.test(text)) {
    t.blocks = [
      { type: 'text', text: 'Sonucu buraya not et.', size: 'm' },
      { type: 'checklist', id: 'sonra', items: [{ text: 'Sonucu öğren', done: false }, { text: 'Bir sonraki adımı planla', done: false }] },
    ];
    return { action: 'update', widget: t };
  }
  if (/tüm maddeler tamamlandı/.test(text)) {
    t.blocks.forEach((b) => { if (b.type === 'checklist') b.items.forEach((i) => { i.done = false; }); });
    return { action: 'update', widget: t };
  }
  if (/hedefe .*ulaştı/.test(text)) {
    t.blocks.forEach((b) => { if (b.type === 'counter' && Number.isInteger(b.max)) { b.max = Math.round(b.max * 1.25); b.value = 0; } });
    return { action: 'update', widget: t };
  }

  const cd = t.blocks.find((b) => b.type === 'countdown');
  if (/ilerleme/.test(text) && cd && t.blocks.length < 6) {
    t.blocks.push({ type: 'progress', label: 'Geçen süre', from: `${today}T00:00`, to: cd.target });
    changed = true;
  }
  if ((m = text.match(/listesi ekle:\s*(.+)$/)) && !t.blocks.some((b) => b.type === 'checklist') && t.blocks.length < 6) {
    t.blocks.push({ type: 'checklist', id: 'liste', items: m[1].split(/,| ve /).map((x) => x.trim()).filter(Boolean).slice(0, 20).map((x) => ({ text: cap(x).slice(0, 120), done: false })) });
    changed = true;
  }
  if (/destesi bitti/.test(text)) {
    // Taklit yeni soru yazamaz; diğer elle yazılmış desteye geçer
    const b = t.blocks.find((x) => x.type === 'daily');
    if (b) b.cards = b.cards[0].q === DECKS.koken.cards[0].q ? DECKS.karisik.cards : DECKS.koken.cards;
    return { action: 'update', widget: t };
  }
  if (/büyüt/.test(text)) { t.w = Math.min(12, t.w + 2); t.h = Math.min(6, t.h + 1); changed = true; }
  if (/küçült/.test(text)) { t.w = Math.max(2, t.w - 1); t.h = Math.max(1, t.h - 1); changed = true; }
  const cl = t.blocks.find((b) => b.type === 'checklist');
  if (cl && !changed && (m = text.match(/ekle:\s*(.+)$/)) && cl.items.length < 20) {
    cl.items.push({ text: cap(m[1].trim()).slice(0, 120), done: false });
    changed = true;
  }
  const hues = { kırmızı: 5, turuncu: 40, sarı: 90, yeşil: 145, turkuaz: 190, mavi: 225, mor: 300, pembe: 340 };
  const col = Object.keys(hues).find((c) => text.includes(c));
  t.style = { ...(t.style ?? {}) };
  if (col && /renk|yap/.test(text)) { t.style.hue = hues[col]; delete t.color; changed = true; }
  if (/sade/.test(text)) { Object.assign(t.style, { mood: 'sakin', surface: 'duz', decor: 'yok' }); changed = true; }
  if (/eğlenceli|neşeli/.test(text)) { Object.assign(t.style, { mood: 'canli', font: 'yuvarlak', decor: 'cicek', shape: 'hap' }); changed = true; }
  if (/çizim|çıkartma|resim/.test(text)) {
    t.style.stickers = /kedi/.test(text) ? ['🐈', '🐾', '🧶'] : [t.emoji ?? '✨', '✨', '🌿'];
    changed = true;
  }
  if (/karanlık|koyu/.test(text)) { t.style.mood = 'koyu'; changed = true; }

  return changed
    ? { action: 'update', widget: t }
    : { action: 'reject', message: 'Deneme modunda bu değişikliği anlayamadım. Örneğin “ilerleme çubuğu ekle”, “büyüt”, “eğlenceli yap” ya da “ekle: süt al”.' };
}

export async function mockAsk({ intent, today, widget }) {
  await new Promise((r) => setTimeout(r, 250)); // gerçek çağrı hissi
  const text = normalizeIntent(intent);
  return widget ? update(text, widget, today) : create(text, today);
}
