// README ekran görüntülerini üretir (deneme modu + donmuş zaman → her seferinde aynı)
//   CHROME_PATH=/usr/bin/google-chrome node tools/screenshots.js   (sunucu: PORT=3123 npm run dev)
import { chromium } from '@playwright/test';
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const out = (n) => `docs/screenshots/${n}.png`;
const url = (now) => `http://localhost:3123/?mock=1&now=${now}&freeze=1`;

async function open(viewport, name, now) {
  const ctx = await b.newContext({ viewport, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', deviceScaleFactor: viewport.width < 600 ? 2 : 1 });
  const p = await ctx.newPage();
  await p.route(/open-meteo\.com/, (r) => r.fulfill({ json: r.request().url().includes('geocoding') ? { results: [{ name: 'Samsun', latitude: 41.3, longitude: 36.3 }] } : { current: { temperature_2m: 7.6, weather_code: 61 } } }));
  await p.goto(url(now));
  await p.fill('#username', name);
  await p.click('#login-form button[type=submit]');
  await p.waitForTimeout(300);
  const say = async (t) => { await p.fill('#intent', t); await p.press('#intent', 'Enter'); await p.waitForSelector('.card.is-preview, .status-question', { timeout: 5000 }); await p.waitForTimeout(400); };
  const yes = async () => { await p.click('.is-preview .bar-yes'); await p.waitForTimeout(200); };
  const card = (t) => p.locator('.grid-stack-item', { has: p.locator('.card-front .card-title', { hasText: t }) });
  const calm = async () => { await p.evaluate(() => { document.querySelector('#status').hidden = true; document.activeElement?.blur(); }); await p.mouse.move(2, 2); await p.waitForTimeout(500); };
  return { p, say, yes, card, calm };
}

const { p, say, yes, card, calm } = await open({ width: 1280, height: 800 }, 'burak', '2026-12-23T14:00');
await p.screenshot({ path: out('1-bos-tuval') });
await say('her gün bana bir kelimenin nereden geldiğini öğret');
await p.screenshot({ path: out('2-onizleme-saklayayim-mi') });
await yes();
await say('yola çıkmama kaç gün var');
await p.screenshot({ path: out('3-netlestirme-sorusu') });
await say('30 ocak 08:00'); await yes();
await say('annemi haftada 2 kez arayayım, unutuyorum'); await yes();
await say('samsun hava durumu'); await yes();
await say('tokyo saati'); await yes();
await card('Yola çıkış').locator('button[title="Bu kutuyu iyileştir"]').click();
await say('altına bavul listesi ekle: şarj aleti, kulaklık, kalın mont');
await p.screenshot({ path: out('5-iyilestirme-onizleme') });
await yes();
const deck = card('Kelimeler nereden geldi');
await deck.getByRole('button', { name: 'Cevabı gör' }).click();
await card('Annemi ara').locator('button[aria-label="Bu hafta artır"]').click();
await card('Yola çıkış').locator('input[type=checkbox]').first().check();
await calm();
await p.screenshot({ path: out('4-dolu-tuval') });
await deck.locator('button[title="Kutuyu çevir: tarifi göster"]').click(); await calm();
await p.screenshot({ path: out('6-kutunun-arkasi-tarif') });
await p.fill('#intent', 'arkaplanda dağlar olsun, önünde bir ev, yağmur yağsın'); await p.press('#intent', 'Enter');
await p.waitForSelector('.status.has-actions'); await p.waitForTimeout(1600);
await p.screenshot({ path: out('8-tuval-temasi') });
await p.click('#status .bar-yes');
for (let d = 23; d < 30; d++) {
  await p.goto(url(`2026-12-${d}T09:00`)); await p.waitForTimeout(150);
  const show = deck.getByRole('button', { name: 'Cevabı gör' });
  if (await show.count()) await show.click();
  await deck.getByRole('button', { name: d % 3 ? 'Biliyordum' : 'Yeni öğrendim' }).click();
}
await p.goto(url('2026-12-30T09:00')); await p.waitForSelector('.bar-suggest'); await calm();
await p.screenshot({ path: out('7-olgunlasma-onerisi') });

const m = await open({ width: 390, height: 844 }, 'telefon', '2026-12-23T14:00');
await m.say('her gün bana bir kelimenin nereden geldiğini öğret'); await m.yes();
await m.say('annemi haftada 2 kez arayayım'); await m.yes();
await m.calm();
await m.p.screenshot({ path: out('9-telefon') });
await b.close();
console.log('ekran görüntüleri: docs/screenshots/');
