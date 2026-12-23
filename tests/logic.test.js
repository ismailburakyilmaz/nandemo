// Saf mantık testleri: olgunlaşma kuralları, ilerleme/geri sayım hesabı,
// tarif açıklaması (snapshot), deneme modu ve Gemini istemcisinin hata yolları.
// "Şu an" hep PARAMETRE olarak verilir → yarın da aynı sonuç (Date.now yok).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestFor } from '../js/maturity.js';
import { describeTarif } from '../js/describe.js';
import { mockAsk } from '../js/mock-llm.js';
import { askGemini, extractJson, LlmError } from '../js/gemini.js';
import { validateEnvelope } from '../js/schema.js';

// render.js DOM'a dokunmadan önce saf hesapları dışa açıyor
const { progressRatio, countdownParts } = await import('../js/render.js');

const T = (s) => new Date(s).getTime();
const cd = { title: 'Final', w: 4, h: 2, blocks: [{ type: 'countdown', label: 'Final', target: '2027-01-15T09:00' }] };

test('geri sayım: önce öneri yok, zamanı gelince öneri var', () => {
  assert.equal(suggestFor(cd, T('2027-01-15T08:59')), null);
  const s = suggestFor(cd, T('2027-01-15T09:00'));
  assert.equal(s.key, 'countdown:2027-01-15T09:00');
  assert.match(s.text, /zamanı geldi/);
});

test('liste: hepsi işaretlenince öneri; boş liste öneri üretmez', () => {
  const t = { title: 'L', w: 4, h: 3, blocks: [{ type: 'checklist', id: 'l', items: [{ text: 'a', done: true }, { text: 'b', done: false }] }] };
  assert.equal(suggestFor(t, 0), null);
  t.blocks[0].items[1].done = true;
  assert.equal(suggestFor(t, 0).key, 'checklist:l:2');
  t.blocks[0].items = [];
  assert.equal(suggestFor(t, 0), null);
});

test('sayaç: hedefe ulaşınca öneri', () => {
  const t = { title: 'S', w: 3, h: 2, blocks: [{ type: 'counter', id: 's', label: 'S', value: 7, step: 1, max: 8 }] };
  assert.equal(suggestFor(t, 0), null);
  t.blocks[0].value = 8;
  assert.equal(suggestFor(t, 0).key, 'counter:s:8');
});

test('ilerleme oranı: sayaç, liste ve zaman aralığı; sınırların dışına taşmaz', () => {
  const blocks = [
    { type: 'counter', id: 'c', label: 'C', value: 2, step: 1, min: 0, max: 8 },
    { type: 'checklist', id: 'l', items: [{ text: 'a', done: true }, { text: 'b', done: false }, { text: 'c', done: false }, { text: 'd', done: true }] },
  ];
  assert.equal(progressRatio({ type: 'progress', of: 'c' }, blocks, 0), 0.25);
  assert.equal(progressRatio({ type: 'progress', of: 'l' }, blocks, 0), 0.5);
  const time = { type: 'progress', from: '2026-01-01T00:00', to: '2026-01-11T00:00' };
  assert.equal(progressRatio(time, [], T('2026-01-06T00:00')), 0.5);
  assert.equal(progressRatio(time, [], T('2025-01-01T00:00')), 0);
  assert.equal(progressRatio(time, [], T('2030-01-01T00:00')), 1);
});

test('geri sayım parçaları', () => {
  assert.deepEqual(countdownParts('2027-01-15T09:00', T('2027-01-13T07:58:30')), { d: 2, hh: 1, mm: 1, ss: 30 });
  assert.equal(countdownParts('2027-01-15T09:00', T('2027-01-15T09:00')), null);
});

// SNAPSHOT: kutunun arkasında yazan açıklama. Değişirse bilinçli değişiklik mi diye bakılır.
test('tarif açıklaması (snapshot)', () => {
  const t = { title: 'Su takibi', w: 3, h: 2, blocks: [
    { type: 'counter', id: 'su', label: 'Bugün', value: 3, step: 1, min: 0, max: 8, unit: 'bardak' },
    { type: 'progress', label: 'Günlük hedef', of: 'su' },
    { type: 'countdown', label: 'Final', target: '2027-01-15T09:00' },
  ] };
  assert.deepEqual(describeTarif(t), [
    'Bu kutu 3 yapı taşından kuruldu (3×2 hücre):',
    '1. Sayaç “Bugün”: şu an 3, her basışta 1 değişir, hedef 8 bardak',
    '2. İlerleme çubuğu “Günlük hedef”: sayaç “Bugün” ile bağlı',
    '3. Geri sayım “Final”: hedef 15 Ocak 2027 09:00',
  ]);
});

test('deneme modu: her çıktısı şemaya uyar ve deterministiktir', async () => {
  const intents = ['günde 8 bardak su', 'final sınavıma geri sayım', '15 ocak final sınavıma geri sayım', 'yapılacaklar: a, b ve c',
    'ankara hava durumu', 'tokyo saati', 'not: kombiyi kapat', 'ayda 4 kitap', 'https://github.com kısayolu', 'anlamsız istek'];
  for (const intent of intents) {
    const a = await mockAsk({ intent, today: '2026-12-21' });
    const b = await mockAsk({ intent, today: '2026-12-21' });
    assert.equal(validateEnvelope(a).ok, true, `${intent}: ${JSON.stringify(validateEnvelope(a).errors)}`);
    assert.deepEqual(a, b);
  }
});

test('deneme modu: yıl verilmezse bugünden sonraki ilk tarih seçilir', async () => {
  const r = await mockAsk({ intent: '15 ocak final sınavıma geri sayım', today: '2026-12-21' });
  assert.equal(r.widget.blocks[0].target, '2027-01-15T09:00');
});

// ---------- Gemini istemcisi: hata yolları (ağ yok, sahte fetch) ----------
const okWidget = { title: 'X', w: 3, h: 2, blocks: [{ type: 'text', text: 'merhaba' }] };
const fakeFetch = (status, text) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
  text: async () => text,
});
const base = { apiKey: 'test', intent: 'x', today: '2026-12-21', timezone: 'Europe/Istanbul' };

test('gemini: başarılı yanıt', async () => {
  const r = await askGemini({ ...base, fetchImpl: fakeFetch(200, JSON.stringify({ action: 'create', widget: okWidget })) });
  assert.equal(r.envelope.action, 'create');
});

test('gemini: ```json çitli yanıt da okunur', () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
});

test('gemini: mevcut kutu verildiyse create → update sayılır', async () => {
  const r = await askGemini({ ...base, widget: okWidget, fetchImpl: fakeFetch(200, JSON.stringify({ action: 'create', widget: okWidget })) });
  assert.equal(r.envelope.action, 'update');
});

const expectCode = async (code, opts) => {
  await assert.rejects(askGemini({ ...base, ...opts }), (e) => e instanceof LlmError && e.code === code);
};

test('gemini: anahtar yok → config', () => expectCode('config', { apiKey: '' }));
test('gemini: 429 → quota', () => expectCode('quota', { fetchImpl: fakeFetch(429, '') }));
test('gemini: 500 → upstream', () => expectCode('upstream', { fetchImpl: fakeFetch(500, 'patladı') }));
test('gemini: JSON olmayan çıktı → bad_output', () => expectCode('bad_output', { fetchImpl: fakeFetch(200, 'Tabii! İşte kutunuz:') }));
test('gemini: şemaya uymayan kutu → bad_output', () => expectCode('bad_output', { fetchImpl: fakeFetch(200, JSON.stringify({ action: 'create', widget: { title: 'X', w: 3, h: 2, blocks: [{ type: 'iframe', src: 'x' }] } })) }));
test('gemini: zaman aşımı → timeout', () => expectCode('timeout', {
  timeoutMs: 30,
  fetchImpl: (_u, { signal }) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' })))),
}));

// Örtük kahin: içerik kutudan taşmasın → boy, yapı taşlarına göre yeterli olmalı
import { fitHeight, neededRows } from '../js/layout.js';
test('kutu boyu içeriğe göre büyür, gereğinden fazla küçülmez, 6 satırı aşmaz', () => {
  const cdOnly = { title: 'F', w: 4, h: 2, blocks: [{ type: 'countdown', label: 'F', target: '2027-01-15T09:00' }] };
  assert.equal(fitHeight(cdOnly), cdOnly); // zaten sığıyor → aynı nesne
  const withBar = { ...cdOnly, blocks: [...cdOnly.blocks, { type: 'progress', label: 'G', from: '2026-12-21T00:00', to: '2027-01-15T09:00' }] };
  assert.equal(fitHeight(withBar).h, 3);
  const big = { ...cdOnly, h: 5 };
  assert.equal(fitHeight(big).h, 5); // kullanıcının/LLM'in büyük seçimi korunur
  const huge = { title: 'L', w: 4, h: 1, blocks: [{ type: 'checklist', id: 'l', items: Array.from({ length: 20 }, (_, i) => ({ text: `m${i}`, done: false })) }] };
  assert.equal(neededRows(huge) > 6, true);
  assert.equal(fitHeight(huge).h, 6);
});

// ---------- Görünüm dili ve tuval teması ----------
import { tones, surfaceCss, decorPath, canvasTheme, circularMeanHue, resolveStyle, SURFACES, DECORS } from '../js/style.js';
import { validateTarif as vt, validateTheme } from '../js/schema.js';
import { describeStyle } from '../js/describe.js';

test('görünüm: listedeki her değer kabul, liste dışı her şey ret (LLM serbest CSS yazamaz)', () => {
  const base = { title: 'X', w: 3, h: 2, blocks: [{ type: 'text', text: 'a' }] };
  assert.equal(vt({ ...base, style: { hue: 205, mood: 'koyu', surface: 'dalga', shape: 'bilet', font: 'mono', decor: 'cicek' } }).ok, true);
  for (const bad of [{ hue: 400 }, { hue: -1 }, { hue: 12.5 }, { mood: 'neon' }, { surface: 'url(javascript:alert(1))' },
    { shape: 'circle' }, { font: 'Comic Sans' }, { decor: '<svg onload=x>' }, { css: 'color:red' }]) {
    assert.equal(vt({ ...base, style: bad }).ok, false, JSON.stringify(bad));
  }
});

test('tema doğrulama', () => {
  assert.equal(validateTheme({ hue: 260, mood: 'koyu', pattern: 'yildiz' }).ok, true);
  assert.equal(validateTheme({ auto: true }).ok, true);
  assert.equal(validateTheme({ auto: true, hue: 3 }).ok, false);
  assert.equal(validateTheme({ hue: 260, mood: 'koyu', pattern: 'resim.png' }).ok, false);
});

test('ton ailesi: aynı tohum → aynı renkler; koyu modda yazı açık', () => {
  assert.deepEqual(tones(205, 'sakin'), tones(205, 'sakin'));
  assert.equal(tones(205, 'koyu').dark, true);
  assert.match(tones(205, 'koyu').ink, /^oklch\(0\.9/);
  for (const sf of SURFACES) assert.ok(surfaceCss(sf, tones(10, 'canli')).length > 5, sf);
});

test('süs şekilleri deterministik (Material 3 Expressive esinli)', () => {
  for (const d of DECORS) {
    const p = decorPath(d);
    if (d === 'yok' || d === 'emoji') assert.equal(p, null);
    else { assert.equal(p, decorPath(d)); assert.match(p, /^M/); }
  }
});

test('dairesel ortalama: 350° ile 10°\'nin ortalaması 0°, 180° değil', () => {
  assert.equal(circularMeanHue([{ hue: 350, weight: 1 }, { hue: 10, weight: 1 }]), 0);
  assert.equal(circularMeanHue([{ hue: 90, weight: 3 }, { hue: 180, weight: 0 }]), 90);
});

test('tuval teması kullanıcıyla gelişir: 0 → 1 → 2-3 → 4+ kutu, akşam tonu, kullanıcının seçimi', () => {
  const noon = T('2026-12-21T13:00');
  const item = (hue, w = 3, h = 2) => ({ w, h, tarif: { title: 'x', w, h, style: { hue }, blocks: [{ type: 'text', text: 'a' }] } });
  assert.equal(canvasTheme([], noon).stage, 0);
  assert.equal(canvasTheme([item(200)], noon).stage, 1);
  assert.equal(canvasTheme([item(200), item(30)], noon).stage, 2);
  const four = [item(200, 6, 3), item(210), item(30), item(140)];
  const th = canvasTheme(four, noon);
  assert.equal(th.stage, 3);
  assert.ok(th.dominant > 150 && th.dominant < 220, String(th.dominant)); // büyük mavi kutu baskın
  assert.deepEqual(canvasTheme(four, noon), th); // deterministik
  assert.equal(canvasTheme(four, T('2026-12-21T22:30')).dark, true);
  assert.equal(canvasTheme(four, noon).dark, false);
  const mine = canvasTheme(four, noon, { hue: 260, mood: 'koyu', pattern: 'yildiz' });
  assert.equal(mine.stage, 'ozel');
  assert.equal(canvasTheme(four, noon, { auto: true }).stage, 3);
});

test('eski tarifler (color alanı) yeni görünüme çevrilir; görünüm açıklaması', () => {
  assert.equal(resolveStyle({ color: 'yesil' }).hue, 145);
  assert.equal(resolveStyle({}).surface, 'duz');
  assert.equal(describeStyle(resolveStyle({ style: { hue: 205, mood: 'sakin', surface: 'dalga', shape: 'hap', font: 'yuvarlak', decor: 'yok' } })),
    'Görünüm: mavi tonlu (205°), sakin, dalgalı yüzey, hap şekli, yuvarlak yazı');
});

// ---------- Günlük kart ----------
import { deckState, stampDaily, daysBetween } from '../js/daily.js';
import { normalizeIntent } from '../js/schema.js';
import { askWithFallback } from '../js/gemini.js';

const deckOf = async () => stampDaily((await mockAsk({ intent: 'her gün bana bir kelimenin nereden geldiğini öğret', today: '2026-12-23' })).widget, null, '2026-12-23');

test('günlük kart: aynı gün aynı kart, ertesi gün sıradaki, 7. gün deste biter', async () => {
  const b = (await deckOf()).blocks[0];
  assert.equal(b.start, '2026-12-23');
  assert.equal(deckState(b, '2026-12-23').index, 0);
  assert.equal(deckState(b, '2026-12-24').index, 1);
  assert.deepEqual([deckState(b, '2026-12-29').index, deckState(b, '2026-12-29').finished], [6, false]);
  assert.deepEqual([deckState(b, '2026-12-30').index, deckState(b, '2026-12-30').finished], [6, true]);
  assert.equal(deckState(b, '2026-12-20').index, 0); // saat geri alınsa da çökmez
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
});

test('günlük kart: deste bitince öneri, zorluk işaretlere göre; istek 500 karakteri aşmaz', async () => {
  const t = await deckOf();
  assert.equal(suggestFor(t, T('2026-12-29T23:59')), null);
  const at = T('2026-12-30T08:00');
  assert.match(suggestFor(t, at).text, /Deste bitti/);
  t.blocks[0].cards.forEach((c, i) => { c.mark = i < 5 ? 'biliyordum' : 'yeni'; });
  assert.match(suggestFor(t, at).text, /5 biliyordun, 2 yeni öğrendin.*daha zor/);
  t.blocks[0].cards.forEach((c, i) => { c.mark = i < 1 ? 'biliyordum' : 'yeni'; });
  assert.match(suggestFor(t, at).text, /daha kolay/);
  t.blocks[0].topic = 'x'.repeat(60);
  assert.ok(suggestFor(t, at).intent.length <= 500, String(suggestFor(t, at).intent.length));
});

test('günlük kart: görünüm değişince gün ve işaretler korunur, yeni destede sıfırlanır', async () => {
  const t = await deckOf();
  t.blocks[0].cards[0].mark = 'yeni';
  const strip = structuredClone(t);
  delete strip.blocks[0].start; delete strip.blocks[0].cards[0].mark;
  const same = stampDaily(strip, t, '2026-12-25');
  assert.equal(same.blocks[0].start, '2026-12-23');
  assert.equal(same.blocks[0].cards[0].mark, 'yeni');
  const fresh = structuredClone(t);
  fresh.blocks[0].cards[0].q = 'Bambaşka bir soru?';
  const next = stampDaily(fresh, t, '2026-12-30');
  assert.equal(next.blocks[0].start, '2026-12-30');
  assert.ok(next.blocks[0].cards.every((c) => !c.mark));
});

test('günlük kart: bozuk desteler reddedilir (bilinen kötü)', async () => {
  const good = await deckOf();
  assert.equal(vt(good).ok, true, JSON.stringify(vt(good).errors));
  const breakIt = (fn) => { const t = structuredClone(good); fn(t.blocks[0]); return vt(t).ok; };
  assert.equal(breakIt((b) => { b.cards = b.cards.slice(0, 2); }), false);
  assert.equal(breakIt((b) => { b.cards[1].q = b.cards[0].q; }), false);
  assert.equal(breakIt((b) => { b.cards[0].a = ''; }), false);
  assert.equal(breakIt((b) => { b.cards[0].html = '<b>'; }), false);
  assert.equal(breakIt((b) => { b.cards[0].mark = 'belki'; }), false);
  assert.equal(breakIt((b) => { b.start = '2026-13-45'; }), false);
});

test('bağlantıların büyük/küçük harfi korunur', () => {
  assert.equal(normalizeIntent('Şu videoya KISAYOL https://youtu.be/AbCdEf'), 'şu videoya kısayol https://youtu.be/AbCdEf');
});

test('kota dolunca sıradaki model denenir; hepsi dolarsa ilk hata döner', async () => {
  const tried = [];
  const f = (okModel) => async (url) => {
    const m = url.match(/models\/([^:]+)/)[1];
    tried.push(m);
    return fakeFetch(m === okModel ? 200 : 429, JSON.stringify({ action: 'create', widget: okWidget }))();
  };
  const r = await askWithFallback({ ...base, models: ['a', 'b', 'c'], fetchImpl: f('b') });
  assert.equal(r.model, 'b');
  assert.deepEqual(tried, ['a', 'b']);
  await assert.rejects(askWithFallback({ ...base, models: ['a', 'b'], fetchImpl: f('yok') }), (e) => e.code === 'quota');
});

import { rollCounters, periodKey } from '../js/period.js';
test('sayaç dönemi: günlük her gün, haftalık her pazartesi sıfırlanır; ilk açılışta değer korunur', () => {
  assert.equal(periodKey('hafta', '2026-12-27'), '2026-12-21'); // pazar → aynı hafta
  assert.equal(periodKey('hafta', '2026-12-28'), '2026-12-28'); // pazartesi → yeni hafta
  assert.equal(periodKey('hafta', '2027-01-01'), '2026-12-28'); // yıl geçişi
  const t = (reset) => ({ title: 'x', w: 3, h: 2, blocks: [{ type: 'counter', id: 'a', label: 'A', value: 3, step: 1, max: 8, reset }] });
  const first = rollCounters(t('gun'), '2026-12-23');
  assert.equal(first.blocks[0].value, 3);
  assert.equal(rollCounters(first, '2026-12-23'), first); // değişiklik yok → aynı nesne
  assert.equal(rollCounters(first, '2026-12-24').blocks[0].value, 0);
  const week = rollCounters(t('hafta'), '2026-12-23');
  assert.equal(rollCounters(week, '2026-12-27'), week);
  assert.equal(rollCounters(week, '2026-12-28').blocks[0].value, 0);
  assert.equal(rollCounters(t(undefined), '2026-12-24').blocks[0].value, 3);
  assert.equal(vt(first).ok, true);
});

import { modelsFor, isKnowledgeIntent, DEFAULT_MODEL } from '../js/gemini.js';
const { parseMet } = await import('../js/render.js');
test('bilgi desteleri güçlü modele, diğer istekler günlük kotası yüksek modele gider', () => {
  for (const s of ['Her gün bana bir kelimenin nereden geldiğini öğret', 'her sabah bana uzaydan bir bilgi ver', '“Uzay” destesi bitti. Aynı daily id…']) assert.equal(isKnowledgeIntent(s), true, s);
  for (const s of ['günde 8 bardak su', 'annemi haftada 2 kez arayayım', 'samsun hava durumu', 'her gün ilacımı içtim mi işaretleyeyim']) assert.equal(isKnowledgeIntent(s), false, s);
  assert.equal(modelsFor('samsun hava durumu')[0].model, DEFAULT_MODEL);
  const deck = { blocks: [{ type: 'daily' }] };
  assert.equal(isKnowledgeIntent('sorular daha zor olsun', deck), true);
  assert.equal(isKnowledgeIntent('mavi yap', deck), false);
  const m = modelsFor('her gün bana bir şey öğret');
  assert.ok(!m[0].weak && m[0].model !== DEFAULT_MODEL);
  assert.ok(m.some((x) => x.model === DEFAULT_MODEL && x.weak)); // güçlüler doluysa Lite yazar, kartlar denetlenir
});
test('yedek hava durumu servisi (MET Norway) doğru okunur', () => {
  const mk = (c) => ({ properties: { timeseries: [{ data: { instant: { details: { air_temperature: 7.6 } }, next_1_hours: { summary: { symbol_code: c } } } }] } });
  assert.deepEqual(parseMet(mk('lightrain')), { temp: 8, icon: '🌧️', desc: 'Yağmurlu' });
  assert.equal(parseMet(mk('partlycloudy_day')).desc, 'Az bulutlu');
  assert.equal(parseMet(mk('cloudy')).desc, 'Bulutlu');
});

// ---------- yoğunluk (503), geciken model, kart denetimi ----------
import { answerIntent } from '../js/gemini.js';
const ok = (text) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'düşünüyorum', thought: true }, { text }] } }] }), text: async () => text });
const fail = (status) => ({ ok: false, status, json: async () => ({}), text: async () => '' });
const modelOf = (url) => url.match(/models\/([^:]+)/)[1];
const boxJson = JSON.stringify({ action: 'create', widget: okWidget });

test('503 → busy; yoğunluk geçince ikinci turda kutu kurulur, denenenler raporlanır', async () => {
  await expectCode('busy', { fetchImpl: async () => fail(503) });
  let n = 0;
  const r = await askWithFallback({ ...base, models: ['a', 'b', { model: 'a', delayMs: 20 }], fetchImpl: async () => (++n < 3 ? fail(503) : ok(boxJson)) });
  assert.equal(r.model, 'a');
  assert.deepEqual(r.tried, ['a: busy', 'b: busy']);
  // Biri kota, biri yoğun: kullanıcıya "birkaç saniye sonra dene" demek daha doğru
  await assert.rejects(askWithFallback({ ...base, models: ['a', 'b'], fetchImpl: async (u) => fail(modelOf(u) === 'a' ? 429 : 503) }), (e) => e.code === 'busy');
});

test('model gecikirse sıradaki yanına başlatılır, ilk gelen kazanır', async () => {
  const slow = (ms) => new Promise((res) => { setTimeout(() => res(ok(boxJson)), ms); });
  const t0 = performance.now();
  const r = await askWithFallback({ ...base, models: ['yavas', 'hizli'], hedgeMs: 30, fetchImpl: (u) => slow(modelOf(u) === 'yavas' ? 600 : 5) });
  assert.equal(r.model, 'hizli');
  assert.ok(performance.now() - t0 < 400);
});

test('kart denetimi: hafif modelin destesinden şüpheliler elenir, güçlü modelinki denetlenmez, denetim çökerse deste geçer', async () => {
  const cards = Array.from({ length: 9 }, (_, i) => ({ q: `Soru ${i + 1}?`, a: `Cevap ${i + 1}.` }));
  const deck = JSON.stringify({ action: 'create', widget: { title: 'Uzay', w: 4, h: 4, blocks: [{ type: 'daily', id: 'd', topic: 'Uzay', cards }] } });
  const run = (weak, audit, extra = {}) => {
    let calls = 0;
    return answerIntent({ ...base, ...extra, models: [{ model: 'm', weak }], fetchImpl: async () => (++calls === 1 ? ok(deck) : audit()) }).then((r) => ({ ...r, calls }));
  };
  const qs = (r) => r.envelope.widget.blocks[0].cards.map((c) => Number(c.q.match(/\d+/)[0]));

  let r = await run(true, () => ok('Buyrun: {"keep":[1,3,5,6,9]}'));
  assert.deepEqual(qs(r), [1, 3, 5, 6, 9]);
  assert.match(r.audited, /9 karttan 5/);
  r = await run(false, () => { throw new Error('çağrılmamalıydı'); });
  assert.deepEqual([qs(r), r.calls], [[1, 2, 3, 4, 5, 6, 7], 1]);
  r = await run(true, () => fail(503));
  assert.equal(qs(r).length, 7);
  assert.match(r.audited, /denetlenemedi/);
  r = await run(true, () => ok('{"keep":[2]}'));
  assert.equal(r.envelope.action, 'reject'); // emin değilse uydurmaz
  // Sadece görünüm değiştiyse kartlara dokunulmaz
  r = await run(true, () => { throw new Error('çağrılmamalıydı'); }, { widget: JSON.parse(deck).widget });
  assert.deepEqual([qs(r).length, r.calls], [9, 1]);
});

test('kart denetimi: ilk denetçi yoğunsa ikincisine sorulur', async () => {
  const cards = Array.from({ length: 9 }, (_, i) => ({ q: `Soru ${i + 1}?`, a: `Cevap ${i + 1}.` }));
  const deck = JSON.stringify({ action: 'create', widget: { title: 'Uzay', w: 4, h: 4, blocks: [{ type: 'daily', id: 'd', topic: 'Uzay', cards }] } });
  const replies = [ok(deck), fail(503), ok('{"keep":[1,2,3,4]}')];
  const r = await answerIntent({ ...base, models: [{ model: 'm', weak: true }], fetchImpl: async () => replies.shift() });
  assert.equal(r.envelope.widget.blocks[0].cards.length, 4);
});

test('hız: iki hafif model birlikte başlar; biri yoğunsa öbürünün cevabı beklemeden gelir', async () => {
  const started = [];
  const t0 = performance.now();
  const r = await askWithFallback({ ...base, models: modelsFor('samsun hava durumu'), fetchImpl: async (u) => {
    started.push([modelOf(u), performance.now() - t0]);
    if (modelOf(u) === DEFAULT_MODEL) { await new Promise((x) => { setTimeout(x, 800); }); return fail(503); } // geç gelen "yoğunum"
    return ok(boxJson);
  } });
  assert.equal(started.length, 2);
  assert.notEqual(r.model, DEFAULT_MODEL);
  assert.ok(performance.now() - t0 < 500);
});
