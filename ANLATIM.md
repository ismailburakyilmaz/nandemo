# Kodu anlatmak için kısa rehber

Bu dosya, “bu nasıl çalışıyor?” sorusuna kendi cümlelerinle cevap verebilmen için yazıldı. Önce tek cümlelik özet, sonra adım adım akış, en sonda da sorulabilecek sorular var.

## Tek cümlede

> LLM bir **tarif** (JSON) yazar, **şema** kontrol eder, **benim yapı taşlarım** çizer. LLM hiçbir zaman sayfaya doğrudan HTML ya da kod koymaz.

## Bir niyetin yolculuğu

Örnek: kullanıcı **“günde 8 bardak su içmeyi takip et”** yazıyor.

1. **`app.js` → `submit()`**: Yazılan metin alınır. Bir kutu ✎ ile seçiliyse, o kutunun tarifi de isteğe eklenir (düzenleme).
2. **`llm.js` → `askForBox()`**: Tarayıcı, sunucuya `{ intent, today, timezone, widget? }` gönderir. Aynı istek daha önce sorulduysa önbellekten döner, çağrı yapılmaz.
   - “Bugün” bilgisini tarayıcı veriyor (`clock.js`). Yapay zekâ kendi saatine bakmıyor. Sebebi determinizm: zamanı dışarıdan verirsek test edebiliriz.
3. **`api/intent.js`**: Vercel'deki sunucu fonksiyonu girdiyi kontrol eder, sonra `gemini.js`'i çağırır. **API anahtarı sadece burada.** Tarayıcı anahtarı hiç görmez.
4. **`gemini.js` → `askGemini()`**:
   - Niyeti normalize eder (`normalizeIntent`): boşlukları toplar, Türkçe kurala göre küçük harfe çevirir (İ→i, I→ı), sondaki !!! ve ?'leri atar.
   - Gemini'ye **sabit istem** (`prompt.js`) + `temperature: 0` ile sorar.
   - Gelen metni JSON'a çevirir, **`validateEnvelope`** ile şemaya uyuyor mu bakar. Uymuyorsa hata fırlatır, sunucu da anlaşılır bir hata mesajı döner.
5. Gemini şuna benzer bir şey döner:
   ```json
   { "action": "create", "widget": { "title": "Su takibi", "w": 3, "h": 2, "blocks": [
       { "type": "counter", "id": "su", "label": "Bugün", "value": 0, "step": 1, "max": 8, "unit": "bardak" },
       { "type": "progress", "label": "Günlük hedef", "of": "su" } ] } }
   ```
   Dikkat: `progress` bloğu `"of": "su"` ile sayaca **bağlanmış**. Kutuyu kuran şey bu birleştirme.
6. **Tarayıcı tekrar doğrular** (savunma derinliği), sonra **`layout.js` → `fitHeight()`** içerik sığsın diye kutunun boyunu ayarlar.
7. **`app.js` → `showCreatePreview()`**: Kutu kesik çizgili **önizleme** olarak tuvale gelir ve “**Saklayayım mı?**” diye sorar. Öbür kutular soluklaşır, altta Evet/Hayır şeridi durur.
   - **Değiştirmek istersen** → yazdığın istek önizlemedeki tarifle birlikte Gemini'ye gider (`refinePreview()`), yeni hali yine önizleme olarak gelir. “Başka renk” ve “Sadeleştir” yapay zekâya sormadan anında olur (`tweakPreview()`), kota harcamaz.
   - **Evet** → `data.items`'a eklenir, `store.js` localStorage'a yazar.
   - **Hayır** → gridstack'ten kaldırılır, hiçbir yere yazılmaz.
8. **`render.js` → `renderBlocks()`**: Her yapı taşı için hazır bir çizim fonksiyonu var (`BUILDERS.counter`, `BUILDERS.progress`…). Metinler hep `textContent` ile basılır, `innerHTML` hiç kullanılmaz. Bu yüzden LLM “<script>” yazsa bile ekranda sadece düz yazı olarak görünür.
9. Saniyede bir `tickAll()` çalışır: geri sayımlar ve saatler güncellenir, **`maturity.js` → `suggestFor()`** ile bir öneri gerekiyor mu bakılır.

## Diğer akışlar

| Ne oluyor | Nerede |
|---|---|
| Netleştirme sorusu (tarih eksik) | Gemini `{"action":"clarify","question":"..."}` döner. `app.js` soruyu gösterir, kullanıcının cevabını ilk niyete ekleyip tekrar gönderir |
| Düzenleme | ✎ → `setTarget()`. Sonraki istekte kutunun mevcut tarifi de gider. Gemini tarifin yeni tam halini döner, önizlemede gösterilir |
| Silme | `deleteItem()`. 7 saniye “Geri al” butonu çıkar |
| Taşıma / boyutlandırma | gridstack'in `change` olayı → yeni x, y, w, h kaydedilir |
| Kutunun arkası | ⟲ → kartın `flipped` sınıfı. Arkadaki metni `describe.js` üretir |
| Olgunlaşma | `maturity.js`: geri sayım bittiyse, liste tamamlandıysa ya da sayaç hedefe ulaştıysa öneri. Evet → hazır bir düzenleme isteği gönderilir |
| Hata | Her hata `UserFacingError`'a çevrilir ve durum satırında gösterilir. Sayfa hiçbir durumda çökmez |

## Görünüm nasıl seçiliyor?

Tarifte bir `style` alanı var: `{ "hue": 205, "mood": "sakin", "surface": "dalga", "shape": "hap", "font": "yuvarlak", "decor": "yok" }`.

- Yapay zekâ sadece **ton** (0-359) ve listelerden seçim yapar. Renkleri `style.js` → `tones()` hesaplar. Material You'daki gibi tek tohum renkten bütün aile (arkaplan, yazı, vurgu, çizgi) türetilir.
- `cardVars()` bunları kartın CSS değişkenlerine (`--bg`, `--ink`, `--accent`, `--surface`, `--font`) çevirir. Kartın bütün CSS'i bu değişkenleri kullanır, bu yüzden her kart kendi kişiliğini taşır.
- Yeni kutu istenirken tuvaldeki kutuların kısa bir özeti (başlık, ton, yüzey, şekil) de gider. Böylece yapay zekâ “aynısını yapma” kuralını uygulayabilir.
- **Tuval teması:** `canvasTheme(kutular, şuAn, kullanıcınınSeçimi)` saf bir fonksiyon. Kutuların tonlarının **dairesel ortalamasını** alır (350° ile 10°'nin ortalaması 0°'dir, düz ortalama 180° yanlış sonucunu verirdi), büyük kutulara daha çok ağırlık verir, kutu sayısına göre evre seçer, saat 20:00'den sonra koyu tona geçer.
- Her kutunun `style.art` alanında resmi durur: `[{"k":"fuji",...},{"k":"torii",...}]`. Hangi figürün nereye geleceğini Gemini seçer, figürlerin kendisi `figures.js`'te hazırdır, `app.js` içindeki `fitArt()` resmi kutudaki boş yere sığdırır.
- Kullanıcı “arkaplanda dağ ve ev olsun, yağmur yağsın” derse Gemini `theme` içine bir `scene` yazar: her parça için tür, yer, boy ve renk. `scene.js` sayıları doğrular (`sceneErrors`), bozuk parçayı atar (`cleanScene`), evi tepeye oturtur (`settle`) ve SVG olarak çizer (`renderScene`). Gemini SVG ya da kod yazmaz, sadece sayı verir.
- Kullanıcı “tuvali gece gökyüzü gibi yap” derse Gemini `{"action":"theme", ...}` döner. Arkaplan önce önizlenir, “Saklayayım mı?” diye sorulur.

## “Her gün bana bir şey öğret” nasıl çalışıyor?

- Yapay zekâ her gün yeniden çağrılmıyor. Bir kerede 7 soru-cevaplık bir **deste** yazıyor (`daily` yapı taşı).
- Hangi kartın açık olduğunu **takvim** belirliyor: `daily.js` → `deckState(deste, bugün)`. Başlangıçtan 3 gün geçtiyse 4. kart açık. Aynı gün hep aynı kart, yani deterministik.
- Destenin başlangıç gününü yapay zekâ değil **kod** basıyor (`stampDaily`). Yapay zekâ tarihi yanlış yazarsa bütün deste kayardı.
- “Biliyordum / Yeni öğrendim” işaretleri tarifin içinde duruyor. Deste bitince `maturity.js` bunları sayıyor: %60 ve üstünü biliyorsan “daha zor”, %30 ve altıysa “biraz daha kolay” deste öneriyor.
- Cevaplar yanlış olabilir. Otomatik doğrulama yok, onun yerine her kartta aramaya götüren “Doğrula” bağlantısı var.

## Sorulabilecek sorular

**Görünümü neden yapay zekâya serbest CSS olarak yazdırmadın?**
Aynı sebepler: güvenlik (CSS'e `url(javascript:...)` sokulabilir), test edilebilirlik ve hız. Bir de tutarlılık: listelerden seçim yapınca bütün kutular aynı tasarım dilini konuşuyor ama her biri farklı. Liste dışı bir değer gelirse şema reddediyor.


**Neden LLM'e doğrudan HTML yazdırmadın?**
Üç sebep: (1) güvenlik: LLM sayfaya script sokabilir (XSS); (2) test: serbest HTML'in “doğru” olduğunu kontrol edemezsin, JSON'u şemayla kontrol edersin; (3) tutarlılık: her kutu aynı görünür, aynı davranır.

**O zaman kutular hazır değil mi?**
Hayır. Hazır olan **yapı taşları**, kutular değil. “Su takibi” diye bir kutu kodda tanımlı değil. LLM bir sayaç ile bir ilerleme çubuğunu birleştirip onu o anda kurdu. Harfler hazır ama cümleyi her seferinde LLM kuruyor.

**Determinizmi nasıl sağladın?**
`temperature: 0`, sabit model, sabit ve sürümlü istem, “bugün” bilgisi parametre olarak veriliyor, niyet normalize ediliyor, aynı istek için önbellek var. Canlı eval her niyeti iki kez çağırıp çıktı hash'lerini karşılaştırıyor.

**Golden set nedir, nasıl koruyorsun?**
`tests/golden.json`'da 11 niyet ve her biri için onaylanmış beklenen kutu var. Dosyanın SHA-256 hash'i `golden.sha256`'da duruyor. Biri (ya da bir yapay zekâ ajanı) testi geçirmek için golden dosyayı değiştirirse hash tutmaz ve test kırmızı yanar. Bilinçli bir değişiklikse `npm run golden:hash` ile güncellenir.

**Metamorfik test nedir?**
Girdi değişince çıktı ilişkisi korunmalı. “İstanbul hava durumu”, “İSTANBUL HAVA DURUMU” ve “istanbul   hava durumu!!!” aynı kutuyu vermeli. Ama “8 bardak” ile “6 bardak” farklı kalmalı. Türkçe'de `"I".toLowerCase()` “i” verir, oysa doğrusu “ı”. Bu yüzden `toLocaleLowerCase('tr-TR')` kullanılıyor ve test de bunu kontrol ediyor.

**Deneme modu (`?mock=1`) hile değil mi?**
Değil, ve ekranda “Deneme modu” yazıyor. Uçtan uca testler internete, API kotasına ve bugünün tarihine bağlı olmasın diye var (dersteki “ağ determinizmi bozar”). Gerçek yapay zekânın kalitesi ayrıca canlı eval ile (`npm run test:live`) ölçülüyor.

**API anahtarı nerede?**
Sadece Vercel'in ortam değişkeninde. Tarayıcı `/api/intent`'e istek atar, anahtarı sunucu fonksiyonu ekler. Repoda da tarayıcıda da yok.

**Neden localStorage, neden Supabase değil?**
Ödev yerel oturumu kabul ediyor ve 3 günlük sürede güvenilir bir sonuç istedim. Eksiği: veriler o tarayıcıda kalıyor. README'de sınırlama olarak yazdım.

**Kota dolarsa ne oluyor?**
Ücretsiz katmanda günlük sınır model başına sayılıyor. Ayrıca Google'ın modelleri yoğun saatlerde “503” dönebiliyor; canlı denemede başımıza geldi. `askWithFallback()` iki hızlı modele (`gemini-3.5-flash-lite` ve `gemini-3.1-flash-lite`) aynı anda sorar, ilk geçerli cevap kazanır. İkisi de olmazsa sıradaki modellere geçer. Hiçbiri olmazsa kullanıcı anlaşılır bir mesaj ve “Tekrar dene” düğmesi görür.

**Kartlardaki bilgi doğru mu, kim kontrol ediyor?**
Bilgi destelerini önce güçlü modeller yazar. Onlar doluysa hafif model yazar ve `auditDeck()` ikinci bir çağrıyla şüpheli kartları eler. Bu da garanti değil, o yüzden her cevapta “Doğrula ↗” var. Hangi modelin yazdığı kutunun arkasında görünür.
