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
