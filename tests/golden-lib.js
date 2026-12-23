// Golden set yardımcıları: hem çevrimdışı testlerde hem canlı koşuda kullanılır.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { stableStringify } from '../js/schema.js';

export const GOLDEN_PATH = new URL('./golden.json', import.meta.url);
export const GOLDEN_HASH_PATH = new URL('./golden.sha256', import.meta.url);

export const loadGolden = () => JSON.parse(readFileSync(GOLDEN_PATH, 'utf8'));

// Anahtar sırası ve boşluklar hash'i etkilemesin diye kararlı JSON'dan hash
export const sha256 = (obj) => createHash('sha256').update(stableStringify(obj)).digest('hex');

export const blockTypesOf = (tarif) => [...new Set(tarif.blocks.map((b) => b.type))].sort();

// "countdown.target", "checklist.items.length" gibi yolları ilk eşleşen yapı taşında oku
export function readCheck(tarif, path) {
  const [type, ...rest] = path.split('.');
  let v = tarif.blocks.find((b) => b.type === type);
  for (const k of rest) v = v?.[k];
  return v;
}

// Bir yanıtı beklenene göre değerlendir → { pass, reasons[] }
export function judge(envelope, expect) {
  const reasons = [];
  if (envelope.action !== expect.action) reasons.push(`action: beklenen ${expect.action}, gelen ${envelope.action}`);
  if (expect.blockTypes && envelope.widget) {
    const got = blockTypesOf(envelope.widget);
    const want = [...expect.blockTypes].sort();
    if (got.join() !== want.join()) reasons.push(`yapı taşları: beklenen [${want}], gelen [${got}]`);
  }
  for (const [path, want] of Object.entries(expect.checks ?? {})) {
    const got = envelope.widget ? readCheck(envelope.widget, path) : undefined;
    if (got !== want) reasons.push(`${path}: beklenen ${JSON.stringify(want)}, gelen ${JSON.stringify(got)}`);
  }
  return { pass: reasons.length === 0, reasons };
}
