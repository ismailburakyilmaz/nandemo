// Demo videosunun provası: çekim planındaki sahneler aynı sırayla.
import { test, expect } from '@playwright/test';

const at = (now) => `/?mock=1&now=${now}&freeze=1`;
const items = (page) => page.locator('.grid-stack-item:not([gs-id^="preview-"]):not(.grid-stack-placeholder)');
const card = (page, title) => page.locator('.grid-stack-item', { has: page.locator('.card-front .card-title', { hasText: title }) });
const say = async (page, text) => { await page.fill('#intent', text); await page.press('#intent', 'Enter'); };
const yes = (page) => page.locator('.is-preview .bar-yes').click();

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
