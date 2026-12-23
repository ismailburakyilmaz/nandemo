# Nandemo

*何でも (nandemo): Japonca “ne olursa, her şey”.*

**Boş bir tuval ve birkaç yapı taşı. Söylediğin her niyet, yapay zekânın bu taşlardan senin için o anda kurduğu küçük bir uygulamaya dönüşür. Tuval zamanla senin kişisel süper uygulaman olur. Her kutunun tarifi açıktır ve test edilir.**

| | |
|---|---|
| 🌐 Canlı | **https://nandemo-snowy.vercel.app** |
| 🎬 Demo videosu | **https://youtu.be/3ye5HMVW91c** |
| 🧪 Denemek için anahtarsız mod | canlı linkin sonuna `?mock=1` ekle (kurallı taklit, ekranda “Deneme modu” yazar) |

<p align="center"><img src="docs/screenshots/1-bos-tuval.png" width="49%" alt="Boş tuval"> <img src="docs/screenshots/4-dolu-tuval.png" width="49%" alt="5 kutulu dolu tuval"></p>

---

## Fikir: neden “yapı taşı”?

Derste hoca şunu sordu: *Claude widget'ları hazır mı geliyor, yoksa istek anında mı üretiliyor? İkisi arasında büyük fark var.*

| Yaklaşım | Sorun |
|---|---|
| Hazır kutular (geri sayım, yapılacaklar, hava…) | “Fabrika ayarları” gibi: herkese aynı, kişiye özel değil |
| LLM'e serbest HTML/JS yazdırmak | Güvenlik açığı (XSS), test edilemez, her seferinde farklı |
| **Nandemo: yapı taşları** | LLM, 9 küçük yapı taşını **birleştirerek** niyete özel yeni bir kutu tarif eder. Tarif bir JSON'dur, şemayla doğrulanır, hazır bileşenlerim çizer. |

Minecraft'ta birkaç blok türüyle sonsuz yapı kurulur. Burada da öyle: *“annemi haftada 2 kez arayayım, unutuyorum”* dediğinde kimse “anne arama kutusu” tanımlamadı. Yapay zekâ bir **sayaç** ile bir **ilerleme çubuğunu** birbirine bağlayıp o kutuyu o anda kurdu. *“ayda 4 kitap”* diyen başka biri aynı taşlardan bambaşka bir kutu alır.

**Yapı taşları:** `text` · `counter` · `countdown` · `progress` (bir sayaca, listeye ya da zaman aralığına bağlanır) · `checklist` · `link` · `clock` · `weather` · `daily` (her gün bir kart açan deste)

İlham zinciri: Claude Home Screen widget'ları → hocanın “The Primer” metaforu (okuruyla olgunlaşan kitap) → WeChat'in *Mini Programs*'ı (tek uygulama içinde yaşayan küçük uygulamalar; burada her kutu bir mini program, tuval kişisel süper uygulama) → Minecraft'ın blokları.

## Ne yapabiliyor?

| | Özellik | Nasıl |
|---|---|---|
| Z1 | Giriş | Kullanıcı adıyla yerel oturum; her ad yalnızca kendi tuvalini görür |
| Z2 | Boş tuval | İlk girişte hiçbir hazır kutu yok |
| Z3 | Niyetten kutu | Yazarak ya da 🎤 ile sesle (Web Speech API, tr-TR) |
| Z4 | “Saklayayım mı?” | Kutu önce önizleme olarak gelir: öbür kutular soluklaşır, altında büyük bir Evet/Hayır şeridi durur. Evet → sabitlenir, Hayır → kaybolur. Saklamadan önce “mavi yap”, “kedi çizimleri ekle” diye yazarak ya da tek dokunuşla (başka renk, çıkartma, sadeleştir, öncekine dön) değiştirilebilir. Karar yazıyla ya da sesle de verilebilir (“evet”) |
| Z5 | Pin, taşı, boyutlandır | Başlıktan sürükle, sağ alt köşeden boyutlandır (gridstack.js) |
| Z6 | Düzenle ve sil | ✎ ile kutuyu seç, yeni isteğini yaz (“ilerleme çubuğu ekle”, “büyüt”). 🗑 ile sil, 7 sn içinde “Geri al” |
| Z7 | Kalıcılık | Yer, boyut, tarif ve sayaç/liste durumu localStorage'da; yenileyince aynen geri gelir |
| Z8 | Canlı yayın | Vercel (statik site + `/api/intent` sunucu fonksiyonu) |
| Z9 | Güvenli hata yönetimi | Zaman aşımı, kota, bozuk JSON, şemaya uymayan kutu, ağ hatası, bozuk kayıt → sayfa çökmez, anlaşılır mesaj |

**Benim eklediklerim:**

- **🗝️ Her gün bana bir şey öğret:** *“Her gün bana bir kelimenin nereden geldiğini öğret”* deyince yapay zekâ 7 kartlık bir deste yazar, her gün biri açılır. Önce soru görünür, cevap dokununca gelir (hatırlamaya çalışmak, tekrar okumaktan daha kalıcı öğretir: [testing effect](https://pmc.ncbi.nlm.nih.gov/articles/PMC10409703)). “Biliyordum / Yeni öğrendim” işaretleri saklanır; deste bitince tuval, bu işaretlere göre daha zor ya da daha kolay bir deste önerir. Derste anlatılan *The Primer* fikrinin en doğrudan karşılığı bu kutu. Cevabı yapay zekâ yazdığı için her kartta **Doğrula ↗** bağlantısı var.
- **📅 Takvimi bilen sayaçlar:** “günde 8 bardak” her gün, “haftada 2 arama” her pazartesi kendiliğinden sıfırlanır.

- **🎨 Her kutunun kendi kişiliği:** Yapay zekâ kutuya sadece işlev değil, görünüm de seçer: renk tonu, ruh hali (sakin/canlı/pastel/koyu), yüzey (dalgalı, defter kâğıdı, ızgara, buzlu cam…), kenar şekli (hap, bilet, kesik köşe, yaprak…), yazı tipi. Ayrıca her kutuya konusunun resmini çizer: Tokyo saatinde Fuji ve torii, yolculukta uçak ve valiz. Resmin boyu kutuda kalan boş yere göre ölçülür, yazının üstüne binmez. Su takibi dalgalı ve hap şeklinde, sınav geri sayımı çizgili bir bilet, Tokyo saati koyu ve daktilo yazılı olur. Yeni kutu tuvaldeki kutuların aynısı olmasın diye yapay zekâya tuvalin kısa bir özeti de gider. “Daha eğlenceli yap” ya da “sade yap” deyince sadece görünüm değişir, işlev korunur.
- **🌗 Kullanıcıyla gelişen tuval:** Arkaplan, Material You'nun duvar kâğıdından renk çıkarması gibi kullanıcının kutularından renk alır. Boşken sade bir kâğıt; ilk kutuyla hafif bir ışık; 2-3 kutuda baskın renklerden bir karışım; 4+ kutuda desen ekler. Akşam 20:00'den sonra aynı renkler koyu tona geçer. Kullanıcı “tuvali gece gökyüzü gibi yap” derse kendi arkaplanını seçer, “arkaplanı otomatiğe al” deyince yine kutulardan türetilir.

- **Kutunun arkası (tarifi göster):** Her kutu ⟲ ile çevrilir. Arkasında, yapay zekânın onu hangi yapı taşlarıyla kurduğu insan diliyle ve ham JSON olarak yazar. Bu sayede kara kutu yok. Kullanıcıya gösterilen bu tarif, testlerin kontrol ettiği nesnenin ta kendisi.
- **💡 Olgunlaşma önerileri:** Tuval sadece söyleneni yapmaz. Geri sayım bitince, liste tamamlanınca ya da sayaç hedefe ulaşınca bir sonraki adımı kendisi önerir. Kullanıcı yine Evet/Hayır der, reddedilen öneri bir daha gelmez.
- **⛰️ Arkaplanı yapay zekâ çizer:** “Arkaplanda dağlar olsun, önünde bir ev, yağmur yağsın” deyince yapay zekâ 160×90'lık bir kâğıda neyi, nereye, hangi boyda ve renkte koyacağını yazar (`js/scene.js`). Kütüphanede 48 figür var (`js/figures.js`: torii, cami, köprü, uçak, kedi, roket…); listede olmayanları çokgen, daire ve çizgilerle kendisi kurar. Kutuların resimleri de aynı dille çizilir. Sadece sayı yazabildiği için sayfaya kod giremez. Havada kalan evi zemine kod indirir. “Bir de ev ekle” deyince mevcut çizim korunur.
- **❓ Netleştirme (FDE gibi):** Niyet eksikse (*“yola çıkmama kaç gün var”* ama tarih yok) körlemesine kutu uydurmaz, tek bir soru sorar.

<p align="center"><img src="docs/screenshots/2-onizleme-saklayayim-mi.png" width="32%" alt="Önizleme"> <img src="docs/screenshots/6-kutunun-arkasi-tarif.png" width="32%" alt="Kutunun arkası"> <img src="docs/screenshots/7-olgunlasma-onerisi.png" width="32%" alt="Olgunlaşma önerisi"></p>
<p align="center"><img src="docs/screenshots/8-tuval-temasi.png" width="64%" alt="Kullanıcının seçtiği Karadeniz arkaplanı"></p>

## Görünüm dili: neden serbest CSS değil?

Google'ın üretken arayüz (generative UI) çalışmasında model her istek için HTML/CSS/JS'i baştan yazıyor. Etkileyici ama bir dakikayı bulabilen üretim süresi ve ara sıra hatalı çıktı, çalışmanın kendi belirttiği sınırlar. Burada iki tasarım sisteminden ödünç alınan fikirlerle aradaki yol seçildi:

| İlham | Bu projede |
|---|---|
| **Material You — dinamik renk:** tek bir tohum renkten bütün renk ailesi algoritmayla türetilir, tohum kullanıcının duvar kâğıdından çıkarılır | Yapay zekâ kutu için sadece bir **ton** (0-359) ve **ruh hali** seçer, renk ailesini `style.js` hesaplar (OKLCH). Tuvalin arkaplanı da kutuların tonlarından türetilir |
| **Material 3 Expressive — şekil kütüphanesi:** 35 şekil, şekil bir ifade aracı | 6 kenar şekli + 5 köşe süsü (kurabiye, çiçek, patlama, yonca, kemer). Süsler kutupsal bir fonksiyondan deterministik olarak çiziliyor |
| Widget kişiselleştirme uygulamaları (font, renk, arkaplan, ortak tema) | Aynı özgürlük, ama kullanıcı menüden seçmiyor. Yapay zekâ niyetin ruhuna göre seçiyor, kullanıcı konuşarak değiştiriyor |

Sonuç: Görünüm gerçekten kişisel ama yapay zekâ sadece listelerden seçiyor. Liste dışı her değer (`url(javascript:…)`, `Comic Sans`, `<svg onload>`…) şema tarafından reddediliyor. Bu yüzden görünüm de güvenli, hızlı ve test edilebilir.

Kaynaklar: [Google Research — Generative UI](https://research.google/blog/generative-ui-a-rich-custom-visual-interactive-user-experience-for-any-prompt/) · [Material — The science of color & design](https://material.io/blog/science-of-color-design) · [Android — Dynamic color](https://source.android.com/docs/core/display/material) · [Material 3 Expressive](https://developer.android.com/design/ui/wear/guides/get-started/apply)

## Mimari

```mermaid
flowchart LR
  U[Kullanıcı: niyet] --> N[normalizeIntent<br/>boşluk, büyük harf, İ/ı]
  N --> C{Önbellekte var mı?}
  C -- evet --> V
  C -- hayır --> A["/api/intent<br/>(Vercel fonksiyonu,<br/>API anahtarı burada)"]
  A --> G[Gemini<br/>temperature 0, sabit istem,<br/>bugün parametre]
  G --> A
  A -- şema kontrolü --> V[validateEnvelope<br/>tarayıcıda tekrar]
  V -- geçersiz --> E[Anlaşılır hata mesajı]
  V -- clarify --> Q[Tek netleştirme sorusu]
  V -- create/update --> F[fitHeight] --> P[Önizleme kutusu<br/>“Saklayayım mı?”]
  P -- Evet --> S[(localStorage)]
  P -- Hayır --> X[Kutu kaybolur]
  S --> R[render.js: hazır yapı taşları<br/>textContent, innerHTML yok]
  R --> M[maturity.js: olgunlaşma önerisi]
```

| Dosya | Görevi |
|---|---|
| `js/schema.js` | Yapı taşları, tarif şeması, doğrulayıcı, niyet normalizasyonu. **Tarayıcı, sunucu ve testler aynı dosyayı kullanır** |
| `js/prompt.js` | Sabit, sürümlü sistem istemi (`PROMPT_VERSION`) |
| `js/gemini.js` · `api/intent.js` | Sunucu tarafı Gemini çağrısı, zaman aşımı, hata kodları |
| `js/llm.js` | Tarayıcı → `/api/intent`, önbellek, kullanıcıya dönük hata mesajları |
| `js/render.js` | Tarifi DOM'a çizen hazır yapı taşları |
| `js/app.js` | Giriş, tuval, önizleme/onay, düzenle/sil, kalıcılık |
| `js/figures.js` | 48 figürlük çizim kütüphanesi (oranı korunan, rengi değişebilen SVG parçaları) |
| `js/scene.js` | Yapay zekânın çizdiği arkaplan: parça doğrulama, onarma, SVG'ye çevirme, yağmur/kar/yıldız efektleri |
| `js/style.js` | Görünüm dili: tondan renk ailesi, yüzeyler, şekiller, süsler, kullanıcıyla gelişen tuval teması |
| `js/daily.js` · `js/period.js` | Günlük kart destesi · günlük/haftalık sıfırlanan sayaçlar |
| `js/maturity.js` · `js/describe.js` · `js/layout.js` | Olgunlaşma kuralları · kutunun arkası · içeriğe göre boy |
| `js/clock.js` | Tek “şu an” kaynağı (`?now=` ile sabitlenebilir) |
| `js/mock-llm.js` | Deneme modu: anahtarsız ve deterministik kurallı taklit |

**Teknolojiler:** Düz JavaScript (ES modülleri, derleme adımı yok) · gridstack.js 14 (repoya dahil, CDN'e bağımlı değil) · Google Gemini API (`gemini-3.5-flash-lite`; `gemini-3.1-flash-lite` ile aynı anda sorulur, ilk geçerli cevap kullanılır; ikisi de doluysa sıradaki modeller devreye girer; bilgi destelerinde önce `gemini-4-hydrogen` ve `gemini-3.8-flash`; hepsi ücretsiz katman) · Vercel · Open-Meteo, yedeği MET Norway (anahtarsız hava durumu) · Node test runner · Playwright

## Güvenlik

- **API anahtarı repoda yok.** Sadece Vercel'in ortam değişkeninde (`GEMINI_API_KEY`) duruyor, tarayıcıya hiç gitmiyor. `.env` dosyası `.gitignore`'da.
- **LLM sayfaya kod sokamaz.** LLM sadece JSON tarif yazar. Bilinmeyen yapı taşı, fazladan alan, `javascript:`/`data:` bağlantısı reddedilir. Çizimde `innerHTML` kullanılmaz, her metin `textContent` ile basılır.
- Sunucu girdiyi de doğrular (uzunluk, tarih, saat dilimi, düzenlenecek kutunun tarifi).

## Kurulum

```bash
git clone https://github.com/ismailburakyilmaz/nandemo && cd nandemo
npm install
cp .env.example .env        # içine kendi GEMINI_API_KEY'ini yaz
npm run dev                 # http://localhost:3000  (anahtarsız: /?mock=1)
```

**Vercel'e yayınlama:** Vercel'de “Add New → Project” ile bu repoyu içe aktar. Framework: *Other*, build komutu yok. *Environment Variables* bölümüne `GEMINI_API_KEY` ekle, *Deploy*'a bas.

## Testler

18 Aralık dersindeki dört katmanı uyguladım. Ucuz testler sık, pahalı testler seyrek çalışır:

| Katman | Ne | Komut | Sonuç |
|---|---|---|---|
| 1. Birim (belirtilmiş kahin) | Şema: geçerli tarif kabul, **24 bilinen kötü** tarif ve **9 bilinen kötü görünüm** ret (XSS, uydurma alan, kopuk bağlantı, ters tarih, liste dışı CSS…) | `npm test` | ✅ |
| 1. Birim — görünüm | Aynı ton → aynı renkler, dairesel ton ortalaması (350° ile 10° → 0°), tuvalin 0→1→2-3→4+ kutu evreleri, akşam tonu | `npm test` | ✅ |
| 2. Golden set (türetilmiş kahin) | 11 niyet + insan onaylı beklenen kutu. Dosya **SHA-256 ile korunuyor**: bilinçsizce değişirse test kırmızı yanar | `npm test` | ✅ |
| 2. Metamorfik | “İstanbul hava durumu” = “İSTANBUL HAVA DURUMU” = “  istanbul   hava durumu!!!” aynı girdiye dönüşmeli. Türkçe İ→i, I→ı tuzağı dahil. Anlam değiştiren fark (8 → 6 bardak) korunmalı | `npm test` | ✅ |
| 2. Snapshot | Kutunun arkasındaki açıklama metni | `npm test` | ✅ |
| 2. Örtük kahin | Kutu içeriği taşmasın (`fitHeight`), sayfa çökmesin | `npm test` · e2e | ✅ |
| 3. Uçtan uca + görsel regresyon | Demo adımlarının hepsi otomatik (giriş, 4+ kutu, Hayır, netleştirme, önizlemeyi değiştirme, iyileştir, çevir, taşı, boyutlandır, sil, yenile, öneri, görünüm değiştirme, tuval teması, 4 tür API hatası, bozuk kayıt) + boş/dolu tuval `toHaveScreenshot` | `npm run test:e2e` | ✅ 20/20 |
| 4. Canlı eval (gerçek Gemini) | Golden set, aynı istek 2 kez → aynı hash mi, metamorfik gruplar, süre, token, maliyet | `npm run test:live` | komut hazır, otomatik koşu yapılmadı; elle denemeler aşağıda |

**Son çalıştırma:** `npm test` → **93/93**, `npm run test:e2e` → **20/20**

### Determinizm nasıl sağlandı?

| Determinizmin düşmanı (ders) | Bu projede |
|---|---|
| Rastgelelik | `temperature: 0`, sabit ve sürümlü istem, sabit model sırası. Yoğunlukta başka model cevap verebilir; hangisinin yazdığı kutunun arkasında görünür |
| Saat / `Date.now()` | Tek kaynak `clock.js`. LLM'e “bugün” parametre olarak gidiyor. Tuvalin akşam tonu da aynı saatten. Testlerde ve demoda `?now=2026-12-21T14:00&freeze=1` |
| Ağ, canlı API | Uçtan uca testte Gemini yerine deterministik deneme modu, Open-Meteo yerine sahte yanıt. Uygulamada aynı niyet + gün + kutu için önbellek |
| Font düşmesi | Sadece sistem yazı tipleri, dışarıdan font yüklenmiyor |
| Anahtar sırası | Hash'ten önce `stableStringify` (sıralı JSON) |
| “2-3 kez çalıştır” kuralı | Canlı eval her niyeti 2 kez çağırıp hash'leri karşılaştırıyor. Görsel test iki ardışık çalıştırmada birebir aynı |

> Not: Ekran görüntüsü referansları Linux + Chrome'da alındı (`*-linux.png`). Farklı işletim sisteminde fontlar farklı çizildiği için yeniden alınması gerekir. Bu da dersteki “aynı ortam” şartının canlı bir örneği.

Testler gerçek bir hata da yakaladı: kart çevrildiğinde görünmeyen ön yüz tıklamaları yakalıyordu, arkadaki “geri dön” düğmesine basılamıyordu. Uçtan uca test kırmızı yandı, CSS düzeltildi.

Bir hatayı da testler değil, demo videosunu çekerken ben buldum: içeriği değişen kutu bir daha sürüklenemiyordu, çünkü başlığı yeniden çiziliyor ama sürükleme eski başlığa bağlı kalıyordu. Düzeltildi ve aynı hata geri gelmesin diye uçtan uca teste eklendi.

### Canlı sitede, gerçek Gemini ile elle denemeler

23 Aralık 2026'da canlı sitede yazdığım istekler ve gelenler. Hepsi [demo videosunda](https://youtu.be/3ye5HMVW91c) görünüyor.

| İstek | Gelen | Sonuç |
|---|---|---|
| arkaya yağmurlu bir gece şehri çiz | Pencereleri yanan binalar ve yağan yağmur (arkaplan) | ✅ |
| tokyoda saat kaç | `clock`, Tokyo saat dilimi | ✅ |
| her gün bana uzaydan bir bilgi öğret | `daily`, 7 kartlık deste | ✅ |
| annemi haftada 2 kere arayayım unutuyorum | `counter` + ona bağlı `progress` | ✅ |
| samsun hava durumu | `weather`, 13°C (videoda “Hayır” dediğim kutu) | ✅ |
| yola çıkmama kaç gün var | Tarihi uydurmadı, sordu; “30 Ocak 08:00” deyince `countdown`, 37 gün | ✅ |
| altına bavul listesi ekle… | Yeni kutu açmadı, aynı kutuya `checklist` ekledi | ✅ |
| Deste bitince gelen öneriye “Evet” | Yeni 7 kartlık deste; ilk sorusu eskisine çok benziyordu | ⚠️ |

### Sorgu başına maliyet

Gemini'nin ücretsiz katmanında **0 TL**. Ücretli katmanda kutu başına kabaca **0,3 sent** ederdi. Bu bir tahmin: istek başına yaklaşık 4.000 girdi ve 400 çıktı token'ı, `gemini-3.1-flash-lite` [fiyatı](https://ai.google.dev/gemini-api/docs/pricing) (1M token başına girdi $0.25, çıktı $1.50) ve hız için aynı anda iki modele sorulması. Aynı niyet aynı gün tekrar sorulursa önbellekten gelir, hiç çağrı yapılmaz.

## Sınırlamalar (dürüstçe)

- Giriş gerçek bir kimlik doğrulama değil. Kullanıcı adıyla yerel oturum açılıyor, veriler o tarayıcıda kalıyor. Ödev bunu kabul ediyor, ama çok cihazlı kullanım için Supabase Auth + veritabanı gerekir.
- `/api/intent` için istek sınırlaması (rate limit) yok. Ücretsiz kota model başına sayıldığı için beş farklı model denenir; hepsi doluysa kullanıcı anlaşılır bir mesaj ve “Tekrar dene” görür.
- Günlük kartları yapay zekâ yazar, yanlış olabilir. Hafif model yazdıysa ikinci bir çağrı şüpheli kartları eler; her cevabın yanında yine de “Doğrula ↗” bağlantısı var.
- Deste bitince önerilen yeni deste, eski sorulardan birini benzer sözlerle tekrar edebiliyor.
- Yazılan istekler Gemini'ye gider. Ücretsiz katmanda Google bunları ürünlerini geliştirmek için kullanabilir; giriş ekranında özel bilgi yazılmaması söylenir.
- Telefonda tuval tek sütuna iner. Bu görünümde yapılan taşımalar masaüstü düzenini bozmasın diye kaydedilmez.

## Yapay zekâ kullanımı

Bu proje, Claude (Anthropic) ile birlikte geliştirildi. Ürün fikri; ders transkripti, ödev metni ve kendi araştırma notlarım üzerinden yürüttüğüm bir tartışmayla şekillendi. Tuvalin herkese hitap etmesi, her kutunun ve arkaplanın kendi görünümünün olması ve “her gün bana bir şey öğret” kutusu benim isteklerimdi. Yapı taşı yaklaşımını, tarifi göstermeyi ve olgunlaşma önerilerini Claude önerdi, ben seçtim. Kodu Claude yazdı. Akışın dosya dosya açıklaması [ANLATIM.md](ANLATIM.md)'de.

## Vizyon (kodlanmadı)

- **Tarif paylaşımı:** Bir kutunun tarifi birkaç yüz baytlık bir JSON. Kullanıcılar beğendikleri tarifleri paylaşabilir, başkaları tek tıkla kendi tuvaline sabitleyebilir (Minecraft'taki yapı şemaları gibi). Çok kullanılan tarifler, Million Dollar Homepage'deki piksel mantığıyla öne çıkarılan bir vitrine dönüşebilir.
- **Kendi ağırlığının katlarını kaldırmak:** Birkaç yüz baytlık bir tarif, tam bir arayüzü ayağa kaldırıyor. Yeni yapı taşları (takvim, harita, grafik, başka servislere bağlanan taşlar) eklendikçe aynı tuval çok daha büyük işleri taşıyabilir.

## Lisans

MIT. gridstack.js kendi MIT lisansıyla `vendor/gridstack/` altında.
