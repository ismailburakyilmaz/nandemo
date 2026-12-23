// Golden dosyayı BİLİNÇLİ olarak değiştirdiysen hash'i güncelle:
//   npm run golden:hash
// (Dersten: golden dosya ancak bilinçli değişiklikte güncellenir;
//  aksi halde fark = regresyon. Bu adım bilinçli olmayı zorunlu kılar.)
import { writeFileSync } from 'node:fs';
import { loadGolden, sha256, GOLDEN_HASH_PATH } from './golden-lib.js';

const h = sha256(loadGolden());
writeFileSync(GOLDEN_HASH_PATH, h + '\n');
console.log('golden.sha256 güncellendi:', h);
