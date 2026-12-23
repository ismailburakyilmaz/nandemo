// Katman 1 — birim testleri (en ucuz, en sık): şema = BELİRTİLMİŞ KAHİN
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTarif, validateEnvelope, isSafeUrl } from '../js/schema.js';

const ok = { title: 'Su', w: 3, h: 2, blocks: [{ type: 'counter', id: 'su', label: 'Bugün', value: 0, step: 1, max: 8 }, { type: 'progress', of: 'su' }] };

test('geçerli tarif kabul edilir', () => {
  assert.deepEqual(validateTarif(ok), { ok: true });
});

// BİLİNEN KÖTÜ testler: bilerek bozuk girdi ver, testin gerçekten reddettiğini gör
const bad = {
  'bilinmeyen yapı taşı (LLM kod sokmaya çalışırsa)': { ...ok, blocks: [{ type: 'script', src: 'x.js' }] },
  'javascript: bağlantısı (XSS)': { ...ok, blocks: [{ type: 'link', label: 'tıkla', url: 'javascript:alert(1)' }] },
  'data: bağlantısı': { ...ok, blocks: [{ type: 'link', label: 'tıkla', url: 'data:text/html,<b>x</b>' }] },
  'uydurma alan (html)': { ...ok, html: '<img onerror=alert(1)>' },
  'yapı taşında uydurma alan': { ...ok, blocks: [{ type: 'text', text: 'a', onclick: 'x' }] },
  'boş başlık': { ...ok, title: '  ' },
  'çok uzun başlık': { ...ok, title: 'x'.repeat(41) },
  'tuvalden geniş': { ...ok, w: 13 },
  'sıfır yapı taşı': { ...ok, blocks: [] },
  '7 yapı taşı': { ...ok, blocks: Array(7).fill({ type: 'text', text: 'a' }) },
  'olmayan sayaca bağlı ilerleme': { ...ok, blocks: [{ type: 'progress', of: 'yok' }] },
  'max değeri olmayan sayaca bağlı ilerleme': { ...ok, blocks: [{ type: 'counter', id: 'a', label: 'A', value: 0, step: 1 }, { type: 'progress', of: 'a' }] },
  'hem of hem from/to': { ...ok, blocks: [{ type: 'counter', id: 'a', label: 'A', value: 0, step: 1, max: 2 }, { type: 'progress', of: 'a', from: '2026-01-01T00:00', to: '2026-02-01T00:00' }] },
  'ters zaman aralığı': { ...ok, blocks: [{ type: 'progress', from: '2027-01-01T00:00', to: '2026-01-01T00:00' }] },
  'geçersiz tarih': { ...ok, blocks: [{ type: 'countdown', label: 'X', target: '15 Ocak' }] },
  'saat dilimli tarih': { ...ok, blocks: [{ type: 'countdown', label: 'X', target: '2027-01-15T09:00Z' }] },
  'geçersiz saat dilimi': { ...ok, blocks: [{ type: 'clock', timezone: 'Mars/Olympus' }] },
  'max aşan sayaç': { ...ok, blocks: [{ type: 'counter', id: 'a', label: 'A', value: 9, step: 1, max: 8 }] },
  'sıfır adımlı sayaç': { ...ok, blocks: [{ type: 'counter', id: 'a', label: 'A', value: 0, step: 0 }] },
  'tekrarlanan id': { ...ok, blocks: [{ type: 'checklist', id: 'a', items: [] }, { type: 'checklist', id: 'a', items: [] }] },
  'büyük harfli id': { ...ok, blocks: [{ type: 'checklist', id: 'Liste', items: [] }] },
  'bozuk madde': { ...ok, blocks: [{ type: 'checklist', id: 'a', items: [{ text: 'x' }] }] },
  'tarif değil dizi': [ok],
  'null': null,
};

for (const [name, tarif] of Object.entries(bad)) {
  test(`bilinen kötü reddedilir: ${name}`, () => {
    const r = validateTarif(tarif);
    assert.equal(r.ok, false);
    assert.ok(r.errors.length > 0);
  });
}

test('zarf (envelope) doğrulaması', () => {
  assert.equal(validateEnvelope({ action: 'create', widget: ok }).ok, true);
  assert.equal(validateEnvelope({ action: 'clarify', question: 'Hangi tarih?' }).ok, true);
  assert.equal(validateEnvelope({ action: 'reject', message: 'Olmaz.' }).ok, true);
  assert.equal(validateEnvelope({ action: 'delete' }).ok, false);
  assert.equal(validateEnvelope({ action: 'create' }).ok, false);
  assert.equal(validateEnvelope({ action: 'clarify', question: '' }).ok, false);
  assert.equal(validateEnvelope('{"action":"create"}').ok, false);
});

test('güvenli bağlantı', () => {
  assert.equal(isSafeUrl('https://github.com'), true);
  assert.equal(isSafeUrl('http://example.com/a?b=1'), true);
  for (const u of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'github.com', '']) {
    assert.equal(isSafeUrl(u), false, u);
  }
});

import { isSticker } from '../js/schema.js';
test('çıkartma yalnızca emoji olabilir', () => {
  for (const s of ['🐈', '🐾', '☀️', '👩‍🚀', '🇹🇷', '❤️']) assert.equal(isSticker(s), true, s);
  for (const s of ['kedi', '12', '', '<b>', '🐈 a', 'https://x.y', 5, null]) assert.equal(isSticker(s), false, String(s));
  const t = (stickers) => ({ title: 'X', w: 3, h: 2, style: { stickers }, blocks: [{ type: 'text', text: 'a' }] });
  assert.equal(validateTarif(t(['🐈', '🧶'])).ok, true);
  assert.equal(validateTarif(t(['🐈', '🐈', '🐈', '🐈', '🐈', '🐈'])).ok, false);
  assert.equal(validateTarif(t(['<img>'])).ok, false);
});

import { cleanScene, itemShapes, FIGURES, FREE, SCENE_LIMITS } from '../js/scene.js';
import { validateTheme as vTheme } from '../js/schema.js';
test('çizilen arkaplan: bilinen iyi geçer, sayı dışında bir şey giremez', () => {
  const th = (scene) => ({ hue: 250, mood: 'koyu', pattern: 'yok', scene });
  const good = { effects: ['yagmur'], items: [{ k: 'dag', x: 0, y: 20, w: 80, h: 60 }, { k: 'cokgen', pts: [[10, 70], [50, 70], [40, 80]], hue: 20, l: 40 }, { k: 'cizgi', pts: [[1, 1], [9, 9]], t: 1 }] };
  assert.equal(vTheme(th(good)).ok, true);
  for (const bad of [
    { items: [{ k: 'ejderha', x: 0, y: 0, w: 5, h: 5 }] },
    { items: [{ k: 'dag', x: '0"><script>', y: 0, w: 5, h: 5 }] },
    { items: [{ k: 'dag', x: 0, y: 0, w: 5, h: 5, onclick: 'x' }] },
    { items: [{ k: 'cokgen', pts: [[1, 2], ['url(#a)', 3], [4, 5]] }] },
    { effects: ['patlat'] }, { svg: '<svg/>' },
    { items: Array(SCENE_LIMITS.items + 1).fill({ k: 'dag', x: 0, y: 0, w: 5, h: 5 }) },
  ]) assert.equal(vTheme(th(bad)).ok, false, JSON.stringify(bad).slice(0, 80));
});
test('çizilen arkaplan: tek bozuk parça resmi düşürmez, onarılan sahne geçerlidir', () => {
  const sc = cleanScene({ effects: 'kar', not: 'x', items: [{ k: 'dag', x: -500, y: 20, w: '80', h: 60, hue: 400, renk: 'mavi' }, { k: 'uçan balon' }, null, { k: 'ev', x: 1, y: 2, w: 3 }] });
  assert.deepEqual(sc, { effects: ['kar'], items: [{ k: 'dag', x: -80, y: 20, w: 80, h: 60, hue: 40 }] });
  assert.equal(vTheme({ hue: 1, mood: 'koyu', pattern: 'yok', scene: sc }).ok, true);
  assert.equal(cleanScene({ items: [{ k: '?' }] }), null);
});
test('çizilen arkaplan: her parça çizilebilir ve aynı girdi aynı resmi verir', () => {
  for (const k of [...FIGURES, ...FREE]) {
    const it = ['cokgen', 'cizgi'].includes(k) ? { k, pts: [[0, 0], [10, 0], [5, 8]] } : { k, x: 10, y: 20, w: 30, h: 25 };
    const a = itemShapes(it);
    assert.ok(a.length > 0, k);
    assert.deepEqual(a, itemShapes(it));
    assert.doesNotMatch(JSON.stringify(a), /NaN|undefined|null/, k);
  }
});

import { settle } from '../js/scene.js';
test('çizilen arkaplan: havada kalan ev tepeye iner, yere basan ve tepesi olmayan yerinde kalır', () => {
  const hills = [{ k: 'tepe', x: -40, y: 66, w: 150, h: 40 }, { k: 'tepe', x: 50, y: 70, w: 160, h: 40 }];
  const house = { k: 'ev', x: 86, y: 40, w: 22, h: 22 };
  const [, , down] = settle([...hills, house]);
  assert.ok(down.y > 40 && down.y + 22 > 74 && down.y + 22 < 88, String(down.y));
  const front = { ...house, y: 66 };
  assert.equal(settle([...hills, front])[2], front);
  assert.equal(settle([house])[0], house);
});

import { cleanArt } from '../js/scene.js';
test('kutunun resmi: geçerli figürler geçer, bozuklar atılır, metin/kod giremez', () => {
  const t = (art) => ({ title: 'X', w: 3, h: 2, style: { art }, blocks: [{ type: 'text', text: 'a' }] });
  assert.equal(validateTarif(t([{ k: 'torii', x: 10, y: 10, w: 60, h: 80 }])).ok, true);
  for (const bad of [[], [{ k: 'torii', x: 1, y: 1 }], [{ k: 'x', x: 1, y: 1, w: 1, h: 1 }], '<svg>', Array(13).fill({ k: 'kedi', x: 0, y: 0, w: 9, h: 9 })]) assert.equal(validateTarif(t(bad)).ok, false);
  assert.deepEqual(cleanArt([{ k: 'kedi', x: '5', y: 0, w: 50, h: 50, not: 1 }, { k: 'ejderha' }]), [{ k: 'kedi', x: 5, y: 0, w: 50, h: 50 }]);
  assert.equal(cleanArt('abc'), null);
});
test('figür kütüphanesi: yanlış oran verilse de figür ezilmez, yere basan figür kutunun tabanına oturur', () => {
  for (const [w, h] of [[80, 20], [20, 80]]) {
    const top = itemShapes({ k: 'top', x: 0, y: 0, w, h })[0].c;
    assert.equal(top[2], top[3]); // top hep yuvarlak
    assert.equal(top[1] + top[3], h);
  }
});
