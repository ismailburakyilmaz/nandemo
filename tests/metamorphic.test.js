// METAMORFİK TEST: girdi değişince çıktı ilişkisi korunmalı.
// Kullanıcı aynı niyeti boşluklu, büyük harfli, ünlemli yazabilir;
// hepsi modele AYNI girdi olarak gitmeli. (Türkçe İ/ı tuzağı dahil.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIntent, stableStringify } from '../js/schema.js';
import { mockAsk } from '../js/mock-llm.js';
import { METAMORPHIC_GROUPS } from './metamorphic-groups.js';



for (const group of METAMORPHIC_GROUPS) {
  test(`aynı niyetin varyantları aynı girdiye dönüşür: "${group[0]}"`, () => {
    const set = new Set(group.map(normalizeIntent));
    assert.equal(set.size, 1, [...set].join(' | '));
  });
}

test('Türkçe büyük/küçük harf: İ→i ve I→ı (İngilizce kurala düşmez)', () => {
  assert.equal(normalizeIntent('İSTANBUL'), 'istanbul');
  assert.equal(normalizeIntent('ISPARTA'), 'ısparta');
  assert.notEqual(normalizeIntent('ISPARTA'), 'isparta');
});

test('anlamı değiştiren farklar KORUNUR (yanlış pozitif yok)', () => {
  assert.notEqual(normalizeIntent('günde 8 bardak su'), normalizeIntent('günde 6 bardak su'));
  assert.notEqual(normalizeIntent('istanbul hava durumu'), normalizeIntent('ankara hava durumu'));
});

test('uçtan uca (deneme modu): varyantlar birebir aynı kutuyu üretir', async () => {
  for (const group of METAMORPHIC_GROUPS) {
    const outs = await Promise.all(group.map((intent) => mockAsk({ intent, today: '2026-12-21' })));
    const unique = new Set(outs.map(stableStringify));
    assert.equal(unique.size, 1, group[0]);
  }
});
