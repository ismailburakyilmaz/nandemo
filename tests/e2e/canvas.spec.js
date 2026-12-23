// =============================================================
// Uçtan uca test: ödevdeki demo adımlarının hepsi, otomatik.
// Deneme modu (?mock=1) + donmuş zaman (?now=...&freeze=1) ile
// tamamen deterministik: internete, kotaya, bugünün tarihine bağlı değil.
// =============================================================
import { test, expect } from '@playwright/test';

const NOW = '2026-12-21T14:00';
const URL = `/?mock=1&now=${NOW}&freeze=1`;

// Hava durumu servisini taklit et (ağ = determinizm düşmanı → yerel cevap)
async function fakeWeather(page) {
  await page.route(/open-meteo\.com/, (route) => {
    const geo = route.request().url().includes('geocoding');
    route.fulfill({ json: geo ? { results: [{ name: 'İstanbul', latitude: 41.01, longitude: 28.97 }] } : { current: { temperature_2m: 9.4, weather_code: 3 } } });
  });
}

async function login(page, name = 'deneme') {
  await page.goto(URL);
  await page.fill('#username', name);
  await page.click('#login-form button[type=submit]');
  await expect(page.locator('#app-view')).toBeVisible();
}

async function say(page, text) {
  await page.fill('#intent', text);
  await page.press('#intent', 'Enter');
}

const items = (page) => page.locator('.grid-stack-item:not([gs-id^="preview-"]):not(.grid-stack-placeholder)');
const card = (page, title) => page.locator('.grid-stack-item', { has: page.locator('.card-front .card-title', { hasText: title }) });

test.beforeEach(async ({ page }) => {
  await fakeWeather(page);
});

test('Z1+Z2: giriş yapınca bomboş tuval; her kullanıcı kendi tuvalini görür', async ({ page }) => {
  await login(page, 'ayse');
  await expect(items(page)).toHaveCount(0);
  await expect(page.locator('#empty-hint')).toBeVisible();

  await say(page, 'günde 8 bardak su');
  await page.click('.bar-yes');
  await expect(items(page)).toHaveCount(1);

  await page.click('#logout');
  await login(page, 'mehmet');
  await expect(items(page)).toHaveCount(0); // Ayşe'nin kutusu Mehmet'e görünmez
});

test('demo akışı: 4+ kutu, Hayır, netleştirme, iyileştir, çevir, taşı, boyutlandır, sil, yenile', async ({ page }) => {
  await login(page);
  await expect(page).toHaveScreenshot('bos-tuval.png');

  // Z3 + Z4: niyetten önizleme, Evet ile sabitle
  await say(page, 'günde 8 bardak su içmeyi takip et');
  await expect(page.locator('.card.is-preview')).toBeVisible();
  await page.click('.bar-yes');

  // Netleştirme (FDE gibi): tarih yoksa tek soru sorar
  await say(page, 'final sınavıma geri sayım');
  await expect(page.locator('#status')).toHaveClass(/status-question/);
  await say(page, '15 ocak 09:00');
  await page.click('.bar-yes');

  await say(page, 'yapılacaklar: süt al, ödev teslim, fde başvurusu');
  await page.click('.bar-yes');

  // Z4: Hayır denirse kutu kaybolur
  await say(page, 'tokyo saati');
  await expect(page.locator('.card.is-preview')).toBeVisible();
  await page.click('.bar-no');
  await expect(page.locator('.card.is-preview')).toHaveCount(0);
  await expect(items(page)).toHaveCount(3);

  await say(page, 'istanbul hava durumu');
  await page.click('.bar-yes');
  await expect(card(page, 'İstanbul hava durumu')).toContainText('9°C');
  await expect(items(page)).toHaveCount(4);
  await expect(page).toHaveScreenshot('dolu-tuval.png');

  // Z6: iyileştir — geri sayıma ilerleme çubuğu
  const cd = card(page, 'Final sınavı');
  await cd.locator('button[title="Bu kutuyu iyileştir"]').click();
  await expect(page.locator('#target-chip')).toBeVisible();
  await say(page, 'ilerleme çubuğu ekle');
  await page.click('.bar-yes');
  await expect(cd.locator('.blk-progress')).toBeVisible();

  // İmza A: kutuyu çevir, tarifi gör
  await cd.locator('button[title="Kutuyu çevir: tarifi göster"]').click();
  await expect(cd).toHaveClass(/flipped/);
  await expect(cd.locator('.card-back')).toContainText('2 yapı taşından kuruldu');
  await cd.locator('button[title="Ön yüze dön"]').click();

  // Z5: taşı (sürükle) ve boyutlandır
  const water = card(page, 'Su takibi');
  const before = await water.getAttribute('gs-x');
  const head = await water.locator('.card-front .card-head').boundingBox();
  await page.mouse.move(head.x + 40, head.y + 10);
  await page.mouse.down();
  await page.mouse.move(head.x + 40, head.y + 500, { steps: 12 });
  await page.mouse.up();
  const movedY = await water.getAttribute('gs-y');
  expect(Number(movedY)).toBeGreaterThan(0);

  const wBefore = Number(await water.getAttribute('gs-w'));
  await water.evaluate((e) => e.scrollIntoView({ block: 'center' })); // yazma alanının altında kalmasın
  await water.hover();
  const handle = water.locator('.ui-resizable-se');
  await handle.hover(); // kutu yerine otururken (animasyon) tutmaya çalışma: hover durmasını bekler
  const hb = await handle.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + 220, hb.y + 90, { steps: 12 });
  await page.mouse.up();
  const wAfter = Number(await water.getAttribute('gs-w'));
  expect(wAfter).toBeGreaterThan(wBefore);

  // Z6: sil (ve geri al butonu çıkar)
  await card(page, 'İstanbul hava durumu').locator('button[title="Kutuyu sil"]').click();
  await expect(page.locator('.toast')).toContainText('silindi');
  await expect(items(page)).toHaveCount(3);

  // Z7: yenile — kutular aynı yerde, aynı boyutta
  const layout = async () => (await items(page).evaluateAll((els) => els.map((e) => [e.querySelector('.card-front .card-title').textContent, e.getAttribute('gs-x'), e.getAttribute('gs-y'), e.getAttribute('gs-w'), e.getAttribute('gs-h')]))).sort();
  const beforeReload = await layout();
  await page.reload();
  await expect(items(page)).toHaveCount(3);
  expect(await layout()).toEqual(beforeReload);
  expect(before).not.toBeNull();
});

test('İmza B: sayaç hedefe ulaşınca tuval kendiliğinden öneri getirir', async ({ page }) => {
  await login(page);
  await say(page, '2 kitap okuma hedefim');
  await page.click('.bar-yes');
  await page.waitForTimeout(400); // saklanan kutu ~0,3 sn yerine oturur; insan da o sürede başka yere basamaz
  const water = card(page, 'Okuma hedefi');
  await water.locator('button[aria-label="Okunan artır"]').click();
  await water.locator('button[aria-label="Okunan artır"]').click();
  await expect(water.locator('.bar-suggest')).toContainText('Hedefe ulaştın');
  await water.locator('.bar-yes').click();
  await expect(water.locator('.card.is-preview')).toBeVisible();
  await water.locator('.bar-yes').click();
  await expect(water).toContainText('0 / 3 kitap'); // 2 × 1.25 ≈ 3

  // "Şimdilik hayır" denen öneri yenilemeden sonra tekrar gelmez
  await water.locator('button[aria-label="Okunan artır"]').click({ clickCount: 3 });
  await expect(water.locator('.bar-suggest')).toBeVisible();
  await water.locator('.bar-no').click();
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(card(page, 'Okuma hedefi').locator('.bar-suggest')).toHaveCount(0);
});

test('Z9: API hatası, zaman aşımı ve bozuk çıktıda sayfa çökmez, anlaşılır mesaj verir', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e));
  // Gerçek mod (mock yok) ama /api/intent'i biz taklit ediyoruz
  await page.goto(`/?now=${NOW}&freeze=1`);
  await page.fill('#username', 'hata');
  await page.click('#login-form button[type=submit]');

  await page.route('**/api/intent', (r) => r.fulfill({ status: 429, json: { error: { code: 'quota', message: 'Ücretsiz kota doldu, biraz sonra tekrar dene.' } } }));
  await say(page, 'bir şey 1');
  await expect(page.locator('#status')).toHaveClass(/status-error/);
  await expect(page.locator('#status')).toContainText('kota');

  await page.unroute('**/api/intent');
  await page.route('**/api/intent', (r) => r.fulfill({ json: { action: 'create', widget: { title: 'X', w: 3, h: 2, blocks: [{ type: 'script', src: 'kotu.js' }] } } }));
  await say(page, 'bir şey 2');
  await expect(page.locator('#status')).toContainText('kurallara uymayan');

  await page.unroute('**/api/intent');
  await page.route('**/api/intent', (r) => r.fulfill({ status: 200, body: 'bu json değil' }));
  await say(page, 'bir şey 3');
  await expect(page.locator('#status')).toHaveClass(/status-error/);

  await page.unroute('**/api/intent');
  await page.route('**/api/intent', (r) => r.abort('failed'));
  await say(page, 'bir şey 4');
  await expect(page.locator('#status')).toContainText('Sunucuya ulaşılamadı');

  await expect(items(page)).toHaveCount(0);
  await expect(page.locator('#composer')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Z9: kayıtlı tuval bozulmuşsa sayfa çökmez, boş tuvalle açılır', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => {
    localStorage.setItem('nt:session', 'bozuk');
    localStorage.setItem('nt:canvas:bozuk', '{bu yarım kaldı');
  });
  await page.reload();
  await expect(page.locator('.toast')).toContainText('okunamadı');
  await expect(items(page)).toHaveCount(0);
});

test('Görünüm: her kutu kendi kişiliğini taşır, tuval kutulardan renk alır, arkaplan isteğe göre değişir ve kalır', async ({ page }) => {
  await login(page, 'gorunum');
  await expect(page.locator('#theme-chip')).toContainText('boş');

  await say(page, 'günde 8 bardak su');
  await page.click('.bar-yes');
  await say(page, 'tokyo saati');
  await page.click('.bar-yes');

  const water = card(page, 'Su takibi').locator('.card');
  const tokyo = card(page, 'Tokyo saati').locator('.card');
  await expect(water).toHaveClass(/shape-hap/);
  await expect(tokyo).toHaveClass(/shape-kesik/);
  await expect(tokyo).toHaveClass(/mood-koyu/);
  const bg = (loc) => loc.evaluate((e) => e.style.getPropertyValue('--bg'));
  expect(await bg(water)).not.toEqual(await bg(tokyo));
  await expect(page.locator('#theme-chip')).toContainText('2 kutudan renk aldı');

  // Kutunun yalnızca görünümünü değiştir
  await card(page, 'Su takibi').locator('button[title="Bu kutuyu iyileştir"]').click();
  await say(page, 'daha eğlenceli yap');
  await page.click('.bar-yes');
  await expect(water).toHaveClass(/mood-canli/);
  await expect(card(page, 'Su takibi')).toContainText('0 / 8 bardak'); // işlev korunur

  // Tuvalin arkaplanı: önizle → Evet → yenilemeden sonra da kalır
  await say(page, 'tuvali gece gökyüzü gibi yap');
  await expect(page.locator('#status.has-actions')).toBeVisible();
  await page.locator('#status .bar-yes').click();
  await expect(page.locator('#theme-chip')).toContainText('sen seçtin');
  await page.reload();
  await expect(page.locator('#theme-chip')).toContainText('sen seçtin');

  await say(page, 'arkaplanı otomatiğe al');
  await page.locator('#status .bar-yes').click();
  await expect(page.locator('#theme-chip')).toContainText('kutudan renk aldı');
});
