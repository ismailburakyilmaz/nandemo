// Demo videosunun provası: çekim planındaki sahneler aynı sırayla.
import { test, expect } from '@playwright/test';

const at = (now) => `/?mock=1&now=${now}&freeze=1`;
const items = (page) => page.locator('.grid-stack-item:not([gs-id^="preview-"]):not(.grid-stack-placeholder)');
const card = (page, title) => page.locator('.grid-stack-item', { has: page.locator('.card-front .card-title', { hasText: title }) });
const say = async (page, text) => { await page.fill('#intent', text); await page.press('#intent', 'Enter'); };
// Kutu saklandıktan sonra ~0,3 sn yerine oturur; insan da o sürede başka yere basamaz
const yes = async (page) => { await page.locator('.is-preview .bar-yes').click(); await page.waitForTimeout(400); };

test.beforeEach(async ({ page }) => {
  await page.route(/open-meteo\.com/, (r) => r.fulfill({ json: r.request().url().includes('geocoding') ? { results: [{ name: 'Samsun', latitude: 41.3, longitude: 36.3 }] } : { current: { temperature_2m: 7.6, weather_code: 61 } } }));
});

async function login(page, url, name) {
  await page.goto(url);
  await page.fill('#username', name);
  await page.click('#login-form button[type=submit]');
}

test('hikâye: boş sayfa → günlük kart → bir hafta sonra tuval yeni deste önerir', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'hikaye');
  await say(page, 'her gün bana bir kelimenin nereden geldiğini öğret');
  await yes(page);
  const deck = card(page, 'Kelimeler nereden geldi');
  await expect(deck).toContainText('Çarşamba');
  await expect(deck.locator('.daily-a')).toHaveCount(0); // önce soru, cevap gizli
  await deck.getByRole('button', { name: 'Cevabı gör' }).click();
  await expect(deck.locator('.daily-a')).toContainText('Dört');
  await expect(deck.locator('.daily-verify')).toHaveAttribute('href', /^https:\/\/www\.google\.com\/search\?q=/);
  await deck.getByRole('button', { name: 'Yeni öğrendim' }).click();
  await expect(deck.locator('.dot.is-yeni')).toHaveCount(1);
  await expect(deck.locator('.dot').nth(1)).toBeDisabled(); // yarının kartına bakılamaz

  await say(page, 'annemi haftada 2 kez arayayım, unutuyorum');
  await yes(page);
  await expect(card(page, 'Annemi ara')).toContainText('0 / 2 arama');
  await card(page, 'Annemi ara').getByRole('button', { name: 'Bu hafta artır' }).click();
  await expect(card(page, 'Annemi ara')).toContainText('1 / 2 arama');

  await say(page, 'seul’de saat kaç? tokyo da olur');
  await page.locator('.is-preview .bar-no').click();
  await expect(items(page)).toHaveCount(2);

  await say(page, 'yola çıkmama kaç gün var');
  await expect(page.locator('#status')).toContainText('Ne zaman yola çıkıyorsun?');
  await say(page, '30 ocak 08:00');
  await yes(page);
  const trip = card(page, 'Yola çıkış');
  await trip.locator('button[title="Bu kutuyu iyileştir"]').click();
  await say(page, 'altına bavul listesi ekle: şarj aleti, kulaklık, kalın mont');
  await yes(page);
  await expect(trip).toContainText('Kalın mont');
  await expect(trip).toContainText('37 gün');

  // Ertesi gün sıradaki kart; geçmiş karta dönülebilir
  await page.goto(at('2026-12-24T09:00'));
  await expect(deck).toContainText('Şampuan');
  await expect(card(page, 'Annemi ara')).toContainText('1 / 2 arama'); // aynı hafta
  await deck.locator('.dot').first().click();
  await expect(deck).toContainText('Çarşamba');

  // Bir hafta sonra
  await page.goto(at('2026-12-30T09:00'));
  await expect(items(page)).toHaveCount(3);
  await expect(card(page, 'Annemi ara')).toContainText('0 / 2 arama'); // yeni hafta
  await expect(deck.locator('.bar-suggest')).toContainText('Deste bitti');
  await deck.locator('.bar-yes').click();
  await yes(page);
  await expect(deck).toContainText('1. gün');
  await expect(deck).toContainText('gezegen');
});

test('sayaç: klavyeyle art arda basılır, odak kaybolmaz, ilerleme çubuğu birlikte ilerler', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'klavye');
  await say(page, 'günde 8 bardak su');
  await yes(page);
  await page.getByRole('button', { name: 'Bugün artır' }).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Enter');
  await expect(card(page, 'Su takibi')).toContainText('4 / 8 bardak');
  await expect(card(page, 'Su takibi')).toContainText('%50');
  await page.reload();
  await expect(card(page, 'Su takibi')).toContainText('4 / 8 bardak');
});

test('“küçült” gerçekten küçültür, elle yapılan boyut esas alınır', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'boy');
  await say(page, 'yapılacaklar: a, b');
  await yes(page);
  const c = card(page, 'Yapılacaklar');
  const w0 = Number(await c.getAttribute('gs-w'));
  for (const word of ['büyüt', 'küçült']) {
    const before = Number(await c.getAttribute('gs-w'));
    await c.locator('button[title="Bu kutuyu iyileştir"]').click();
    await say(page, word);
    await yes(page);
    const after = Number(await c.getAttribute('gs-w'));
    word === 'büyüt' ? expect(after).toBeGreaterThan(before) : expect(after).toBeLessThan(before);
  }
  expect(w0).toBe(4);
});

test('telefonda eklenen kutular bilgisayarda düzgün genişlikte ve üst üste binmeden açılır', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, at('2026-12-23T14:00'), 'telefon');
  for (const t of ['her gün bana bir bilgi öğret', 'annemi haftada 2 kez arayayım', 'samsun hava durumu']) { await say(page, t); await yes(page); }
  await expect(items(page)).toHaveCount(3);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload();
  await expect(items(page)).toHaveCount(3);
  const boxes = await items(page).evaluateAll((els) => els.map((e) => ['x', 'y', 'w', 'h'].map((k) => Number(e.getAttribute(`gs-${k}`) ?? (k === 'w' || k === 'h' ? 1 : 0)))));
  boxes.forEach(([, , w]) => expect(w).toBeGreaterThanOrEqual(3));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    expect(a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1]).toBe(false);
  }));
});

test('hava durumu: ana servis çökerse yedeği devreye girer, ikisi de çökerse Tekrar dene çıkar', async ({ page }) => {
  let metUp = false;
  await page.route('https://api.open-meteo.com/**', (r) => r.abort('failed'));
  await page.route('https://api.met.no/**', (r) => (metUp ? r.fulfill({ json: { properties: { timeseries: [{ data: { instant: { details: { air_temperature: 4.2 } }, next_1_hours: { summary: { symbol_code: 'cloudy' } } } }] } } }) : r.abort('failed')));
  await login(page, at('2026-12-23T14:00'), 'hava');
  await say(page, 'samsun hava durumu');
  await yes(page);
  const c = card(page, 'Samsun hava durumu');
  await expect(c).toContainText('alınamadı');
  metUp = true;
  await c.getByRole('button', { name: 'Tekrar dene' }).click();
  await expect(c).toContainText('4°C');
});

test('önizleme: karar şeridi öne çıkar; saklamadan önce yazarak ya da tek dokunuşla değiştirilir', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'onizleme');
  await say(page, 'günde 8 bardak su');
  await yes(page);
  await say(page, 'her gün bana bir bilgi öğret');
  const p = page.locator('.is-previewing');
  const hue = () => p.locator('.card').evaluate((e) => e.style.getPropertyValue('--bg'));

  // Çalışmayan "Cevabı gör" yok; kutunun içine basınca karar şeridi kendini gösterir
  await expect(p.getByRole('button', { name: 'Cevabı gör' })).toHaveCount(0);
  await expect(p.locator('.bar-preview')).toContainText('Saklayayım mı?');
  await p.locator('.daily-q').click({ force: true });
  await expect(p.locator('.bar-preview')).toHaveClass(/nudge/);

  // Tek dokunuş: renk (yapay zekâya gitmez), geri dönüş
  const h0 = await hue();
  const art0 = await p.locator('.card-art svg').evaluate((e) => e.innerHTML);
  await page.getByRole('button', { name: 'Başka renk' }).click();
  expect(await hue()).not.toBe(h0);
  await page.getByRole('button', { name: 'Öncekine dön' }).click();
  expect(await hue()).toBe(h0);

  // Yazarak: çizim ekle, sonra anlaşılmayan bir istek önizlemeyi bozmaz
  await say(page, 'kedi çizimleri ekle');
  const drawing = () => p.locator('.card-art svg').evaluate((e) => e.innerHTML);
  await expect.poll(drawing).not.toBe(art0);
  await say(page, 'bilinmeyen bir şey');
  await expect(page.locator('#status')).toContainText('anlayamadım');
  await expect(p.locator('.bar-preview')).toBeVisible();
  await expect(items(page)).toHaveCount(1); // hâlâ hiçbir şey saklanmadı

  // Karar yazıyla da verilebilir; değişiklikler yenilemeden sonra da kalır
  await say(page, 'evet');
  await expect(items(page)).toHaveCount(2);
  await page.reload();
  expect(await card(page, 'Bugünün bilgisi').locator('.card-art svg').evaluate((e) => e.innerHTML)).not.toBe(art0);

  // Var olan kutuyu düzenlerken Hayır: art arda değişikliklerden sonra ilk haline döner
  const water = card(page, 'Su takibi');
  const w0 = await water.locator('.card').evaluate((e) => e.style.getPropertyValue('--bg'));
  await water.locator('button[title="Bu kutuyu iyileştir"]').click();
  await say(page, 'rengini kırmızı yap');
  await page.getByRole('button', { name: 'Başka renk' }).click();
  await say(page, 'hayır');
  expect(await water.locator('.card').evaluate((e) => e.style.getPropertyValue('--bg'))).toBe(w0);
  await expect(page.locator('.has-preview')).toHaveCount(0);
});

test('önizleme düzeltilirken yapay zekâ hata verirse kutu ve karar şeridi yerinde kalır', async ({ page }) => {
  await login(page, at('2026-12-23T14:00').replace('mock=1&', ''), 'kota');
  await page.route('**/api/intent', (r) => r.fulfill({ json: { action: 'create', widget: { title: 'Not', emoji: '📝', w: 3, h: 2, blocks: [{ type: 'text', text: 'Süt al' }] } } }));
  await say(page, 'not: süt al');
  await expect(page.locator('.is-previewing')).toBeVisible();
  await page.unroute('**/api/intent');
  await page.route('**/api/intent', (r) => r.fulfill({ status: 429, json: { error: { code: 'quota', message: 'Ücretsiz kota doldu.' } } }));
  await say(page, 'mavi yap');
  await expect(page.locator('#status')).toContainText('kota');
  await expect(page.locator('#intent')).toHaveValue('mavi yap'); // yazdığı kaybolmaz
  await yes(page);
  await expect(items(page)).toHaveCount(1);
});

test('telefonda Evet/Hayır hiçbir zaman alttaki yazma alanının arkasında kalmaz', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await login(page, at('2026-12-23T14:00'), 'kucuk');
  const visible = () => page.locator('.bar-preview .bar-yes').evaluate((e) => {
    const r = e.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.bottom - 2) === e;
  });
  for (const t of ['annemi haftada 2 kez arayayım', 'her gün bana bir bilgi öğret', 'samsun hava durumu', 'yapılacaklar: a, b, c, d, e, f']) {
    await say(page, t);
    await expect(page.locator('.bar-preview')).toBeVisible();
    await expect.poll(visible, { message: t }).toBe(true);
    await say(page, 'kedi çizimleri ekle'); // "Öncekine dön" de gelir, panel büyür
    await expect(page.getByRole('button', { name: 'Öncekine dön' })).toBeVisible();
    await page.waitForTimeout(700);
    expect(await visible(), `${t} + düzeltme`).toBe(true);
    await yes(page);
  }
  await expect(items(page)).toHaveCount(4);
});

test('yoğunlukta: anlaşılır mesaj, istek kaybolmaz, Tekrar dene çalışır, arkada yazan model görünür', async ({ page }) => {
  await login(page, at('2026-12-23T14:00').replace('mock=1&', ''), 'yogun');
  let up = false;
  await page.route('**/api/intent', (r) => (up
    ? r.fulfill({ json: { action: 'create', widget: { title: 'Not', emoji: '📝', w: 3, h: 3, blocks: [{ type: 'text', text: 'Süt al' }] }, meta: { model: 'gemini-3.5-flash-lite', tried: ['gemini-3.8-flash: busy'] } } })
    : r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'Yapay zekâ şu an çok yoğun. Birkaç saniye sonra tekrar dene.' } } })));
  await say(page, 'not: süt al');
  await expect(page.locator('#status')).toContainText('çok yoğun');
  await expect(page.locator('#intent')).toHaveValue('not: süt al');
  up = true;
  await page.getByRole('button', { name: 'Tekrar dene' }).click();
  await yes(page);
  await page.reload();
  const c = card(page, 'Not');
  await c.locator('button[title="Kutuyu çevir: tarifi göster"]').click();
  await c.locator('summary').click();
  await expect(c.locator('.back-by')).toContainText('gemini-3.5-flash-lite');
});

test('kutu kurulurken tuvalde iskelet görünür; cevap da gelse hata da olsa kalkar', async ({ page }) => {
  await login(page, at('2026-12-23T14:00').replace('mock=1&', ''), 'iskelet');
  let go; let status = 503;
  await page.route('**/api/intent', async (r) => {
    await new Promise((res) => { go = res; });
    return r.fulfill(status === 200 ? { json: { action: 'create', widget: { title: 'Not', w: 3, h: 2, blocks: [{ type: 'text', text: 'Süt al' }] } } } : { status, json: { error: { code: 'busy', message: 'Yapay zekâ şu an çok yoğun.' } } });
  });
  await say(page, 'not: süt al');
  await expect(page.locator('.is-building')).toBeVisible();
  await expect(page.locator('#empty-hint')).toBeHidden();
  go();
  await expect(page.locator('.is-building')).toHaveCount(0);
  await expect(page.locator('#empty-hint')).toBeVisible();
  status = 200;
  await page.getByRole('button', { name: 'Tekrar dene' }).click();
  await expect(page.locator('.is-building')).toBeVisible();
  go();
  await yes(page);
  await expect(page.locator('.is-building')).toHaveCount(0);
  await expect(items(page)).toHaveCount(1);
});

test('arkaplan çizimi: dağ + yağmur, önizlemede ev eklenir, saklanır, yenileyince ve sonradan ekleyince korunur', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'manzara');
  const shapes = () => page.locator('#scene svg > *').count();
  await say(page, 'arkaplanda dağlar olsun, yağmur yağsın');
  await expect(page.locator('#status')).toContainText('Saklayayım mı?');
  await expect(page.locator('.fx-yagmur i').first()).toBeAttached();
  const n1 = await shapes();
  await say(page, 'bir de ev ekle');
  await expect.poll(shapes).toBeGreaterThan(n1);
  await page.locator('#status .bar-yes').click();
  const n2 = await shapes();
  await page.reload();
  expect(await shapes()).toBe(n2);
  await say(page, 'arkaplanda kar yağsın');
  await expect(page.locator('.fx-kar')).toBeAttached();
  await page.locator('#status .bar-no').click(); // Hayır → eski çizim
  await expect(page.locator('.fx-kar')).toHaveCount(0);
  expect(await shapes()).toBe(n2);
  // Çizim kutuların üstüne binmez, tıklamayı engellemez
  await say(page, 'günde 8 bardak su');
  await yes(page);
  await page.getByRole('button', { name: 'Bugün artır' }).click();
  await expect(card(page, 'Su takibi')).toContainText('1 / 8 bardak');
  await say(page, 'arkaplanı otomatiğe al');
  await page.locator('#status .bar-yes').click();
  await expect(page.locator('#scene > *')).toHaveCount(0);
});

test('kutunun resmi: konusuna özgü, yazının üstüne binmez, kutu daralınca küçülür', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'resim');
  for (const t of ['tokyo saati', 'günde 8 bardak su', 'her gün bana bir bilgi öğret']) { await say(page, t); await yes(page); }
  const art = (t) => card(page, t).locator('.card-art');
  await expect(art('Su takibi')).toBeVisible();
  const [a, b] = await Promise.all(['Tokyo saati', 'Su takibi'].map((t) => art(t).locator('svg').evaluate((e) => e.innerHTML)));
  expect(a).not.toBe(b);
  const overlap = (t, sel) => card(page, t).evaluate((c, s) => {
    const r = c.querySelector('.card-art').getBoundingClientRect();
    return Math.max(...[...c.querySelectorAll(s)].map((e) => e.getBoundingClientRect().bottom)) - r.top;
  }, sel);
  expect(await overlap('Su takibi', '.blk-progress')).toBeLessThanOrEqual(1);
  // Cevap açılınca yazı uzar, resim kendini küçültür
  await expect(art('Bugünün bilgisi')).toBeVisible();
  const before = (await art('Bugünün bilgisi').boundingBox()).height;
  await card(page, 'Bugünün bilgisi').getByRole('button', { name: 'Cevabı gör' }).click();
  await expect.poll(async () => (await art('Bugünün bilgisi').boundingBox())?.height ?? 0).toBeLessThan(before);
  expect(await overlap('Bugünün bilgisi', '.blk-daily')).toBeLessThanOrEqual(1);
});

test('“arkaya ... çiz” kutu değil arkaplan isteğidir', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'sehir');
  await say(page, 'arkaya yağmurlu gece şehri çiz');
  await expect(page.locator('.is-building')).toHaveCount(0); // kutu iskeleti çıkmaz
  await expect(page.locator('#status')).toContainText('Saklayayım mı?');
  await expect(page.locator('.fx-yagmur')).toBeAttached();
  await page.locator('#status .bar-yes').click();
  await expect(items(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.fx-yagmur')).toBeAttached();
});

test('içeriği değişen kutu da sürüklenir ve boyutlanır (başlık yeniden çizilince sürükleme kopmasın)', async ({ page }) => {
  await login(page, at('2026-12-23T14:00'), 'surukle');
  const dragOk = async (c) => {
    await c.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400);
    const pos = async () => [await c.getAttribute('gs-x'), await c.getAttribute('gs-y')].join();
    const before = await pos();
    const h = await c.locator('.card-front .card-head').boundingBox();
    const dx = h.x > 500 ? -260 : 260;
    await page.mouse.move(h.x + 60, h.y + 18);
    await page.mouse.down();
    await page.mouse.move(h.x + 60 + dx, h.y + 120, { steps: 15 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    expect(await pos()).not.toBe(before);
  };
  await say(page, 'her gün bana bir kelimenin nereden geldiğini öğret');
  await yes(page);
  const deck = card(page, 'Kelimeler nereden geldi');
  await deck.getByRole('button', { name: 'Cevabı gör' }).click();
  await deck.getByRole('button', { name: 'Yeni öğrendim' }).click();
  await dragOk(deck);

  await say(page, 'yola çıkmama kaç gün var');
  await expect(page.locator('#status')).toContainText('Ne zaman yola çıkıyorsun?');
  await say(page, '30 ocak 08:00');
  await yes(page);
  const trip = card(page, 'Yola çıkış');
  await trip.locator('button[title="Bu kutuyu iyileştir"]').click();
  await say(page, 'altına bavul listesi ekle: şarj aleti, kulaklık, kalın mont');
  await yes(page);
  await dragOk(trip);
  await trip.locator('input[type=checkbox]').first().click();
  await dragOk(trip);

  const w0 = Number(await deck.getAttribute('gs-w'));
  await deck.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await deck.hover();
  const handle = deck.locator('.ui-resizable-se');
  await handle.hover();
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x - 130, hb.y + 90, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => Number(await deck.getAttribute('gs-w'))).not.toBe(w0);
});
