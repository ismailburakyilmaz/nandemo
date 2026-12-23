// Katman 2 — golden set (TÜRETİLMİŞ KAHİN), çevrimdışı.
// Canlı model karşılaştırması için: npm run test:live
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateTarif, validateEnvelope } from '../js/schema.js';
import { loadGolden, sha256, judge, GOLDEN_HASH_PATH } from './golden-lib.js';

const golden = loadGolden();

test('golden dosyaya bilinçsizce dokunulmamış (hash eşleşiyor)', () => {
  const saved = readFileSync(GOLDEN_HASH_PATH, 'utf8').trim();
  assert.equal(sha256(golden), saved, 'golden.json değişmiş! Bilinçli bir değişiklikse: npm run golden:hash');
});

test('golden set 11 niyet içeriyor ve id\'ler tekil', () => {
  assert.equal(golden.cases.length, 11);
  assert.equal(new Set(golden.cases.map((c) => c.id)).size, 11);
});

for (const c of golden.cases) {
  test(`${c.id}: beklenen kutu şemaya uyuyor ve beklentiyi karşılıyor`, () => {
    if (c.widget) assert.equal(validateTarif(c.widget).ok, true, 'düzenlenecek kutu geçerli olmalı');
    if (!c.example) {
      assert.ok(['clarify', 'reject'].includes(c.expect.action));
      return;
    }
    const v = validateTarif(c.example);
    assert.equal(v.ok, true, JSON.stringify(v.errors));
    const env = { action: c.expect.action, widget: c.example };
    assert.equal(validateEnvelope(env).ok, true);
    const j = judge(env, c.expect);
    assert.equal(j.pass, true, j.reasons.join('; '));
  });
}

test('hakem (judge) yanlış yapı taşını gerçekten yakalıyor (bilinen kötü)', () => {
  const c = golden.cases.find((x) => x.id === 'g02-geri-sayim');
  const wrong = structuredClone(c.example);
  wrong.blocks[0].target = '2026-01-15T09:00'; // yıl hatası: geçmiş tarih
  assert.equal(judge({ action: 'create', widget: wrong }, c.expect).pass, false);
  const wrongType = { title: 'X', w: 3, h: 2, blocks: [{ type: 'text', text: '15 Ocak' }] };
  assert.equal(judge({ action: 'create', widget: wrongType }, c.expect).pass, false);
});
