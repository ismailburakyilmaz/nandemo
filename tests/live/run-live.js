// =============================================================
// CANLI DEĞERLENDİRME (eval) — gerçek Gemini'ye karşı
//   1) .env dosyasına GEMINI_API_KEY yaz
//   2) npm run test:live
// Ne ölçer?
//   • Golden set: 10 niyetin her biri beklenen kutuya dönüşüyor mu?
//   • Determinizm: aynı istek 2 kez → aynı çıktı hash'i mi? (dersteki temel kural)
//   • Metamorfik: aynı niyetin yazım varyantları aynı kutuyu mu veriyor?
//   • Süre ve token → sorgu başına yaklaşık maliyet
// Sonuçlar: tests/live/last-run.json ve last-run.md (README'ye eklenir)
// =============================================================

import { writeFileSync } from 'node:fs';
import { askGemini, DEFAULT_MODEL } from '../../js/gemini.js';
import { PROMPT_VERSION } from '../../js/prompt.js';
import { loadGolden, judge, sha256, blockTypesOf } from '../golden-lib.js';
import { METAMORPHIC_GROUPS } from '../metamorphic-groups.js';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY yok. .env dosyası oluştur (bkz. .env.example).');
  process.exit(1);
}
const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
const PAUSE_MS = Number(process.env.LIVE_PAUSE_MS ?? 4500); // ücretsiz katman dakika sınırına takılmamak için
// Ücretli olsaydı (USD / 1M token). Ücretsiz katmanda gerçek maliyet 0.
const PRICE_IN = Number(process.env.PRICE_IN ?? 0.3);
const PRICE_OUT = Number(process.env.PRICE_OUT ?? 2.5);

const golden = loadGolden();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calls = [];

async function call(intent, widget) {
  const t0 = performance.now();
  try {
    const { envelope, usage } = await askGemini({ apiKey, model, intent, widget, today: golden.today, timezone: golden.timezone });
    calls.push({ ms: performance.now() - t0, usage });
    return { envelope };
  } catch (e) {
    calls.push({ ms: performance.now() - t0, error: e.code });
    return { error: `${e.code}: ${e.message}` };
  } finally {
    await sleep(PAUSE_MS);
  }
}

console.log(`Model: ${model} · istem: ${PROMPT_VERSION} · temperature 0 · bugün: ${golden.today}\n`);

// ---------- 1) Golden set + determinizm ----------
const goldenRows = [];
for (const c of golden.cases) {
  const a = await call(c.intent, c.widget);
  const b = await call(c.intent, c.widget);
  const row = { id: c.id, intent: c.intent };
  if (a.error) {
    Object.assign(row, { pass: false, reasons: [a.error], deterministic: false });
  } else {
    const j = judge(a.envelope, c.expect);
    Object.assign(row, {
      pass: j.pass,
      reasons: j.reasons,
      got: a.envelope.action + (a.envelope.widget ? ` [${blockTypesOf(a.envelope.widget)}]` : ''),
      deterministic: !b.error && sha256(a.envelope) === sha256(b.envelope),
      output: a.envelope,
    });
  }
  goldenRows.push(row);
  console.log(`${row.pass ? '✅' : '❌'} ${row.deterministic ? '🔁' : '≠ '} ${c.id.padEnd(18)} ${row.got ?? ''} ${row.reasons.join('; ')}`);
}

// ---------- 2) Metamorfik ----------
console.log('\nMetamorfik gruplar:');
const metaRows = [];
for (const group of METAMORPHIC_GROUPS) {
  const outs = [];
  for (const v of group) outs.push(await call(v));
  const hashes = new Set(outs.map((o) => (o.error ? `HATA ${o.error}` : sha256(o.envelope))));
  const types = new Set(outs.map((o) => (o.error ? 'HATA' : `${o.envelope.action}:${o.envelope.widget ? blockTypesOf(o.envelope.widget) : ''}`)));
  const row = { base: group[0], variants: group.length, sameOutput: hashes.size === 1, sameKind: types.size === 1, kinds: [...types] };
  metaRows.push(row);
  console.log(`${row.sameKind ? '✅' : '❌'} "${group[0]}" · ${group.length} varyant · aynı tür: ${row.sameKind} · birebir aynı: ${row.sameOutput}`);
}

// ---------- 3) Özet + maliyet ----------
const okCalls = calls.filter((c) => !c.error);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const inTok = avg(okCalls.map((c) => c.usage?.promptTokenCount ?? 0));
const outTok = avg(okCalls.map((c) => (c.usage?.candidatesTokenCount ?? 0) + (c.usage?.thoughtsTokenCount ?? 0)));
const costPerQuery = (inTok * PRICE_IN + outTok * PRICE_OUT) / 1e6;
const summary = {
  date: new Date().toISOString(),
  model,
  prompt: PROMPT_VERSION,
  golden: { pass: goldenRows.filter((r) => r.pass).length, total: goldenRows.length },
  determinism: { same: goldenRows.filter((r) => r.deterministic).length, total: goldenRows.length },
  metamorphic: { sameKind: metaRows.filter((r) => r.sameKind).length, sameOutput: metaRows.filter((r) => r.sameOutput).length, total: metaRows.length },
  calls: calls.length,
  errors: calls.filter((c) => c.error).length,
  avgLatencyMs: Math.round(avg(okCalls.map((c) => c.ms))),
  avgTokens: { input: Math.round(inTok), output: Math.round(outTok) },
  costPerQueryUsdIfPaid: Number(costPerQuery.toFixed(6)),
};

writeFileSync(new URL('./last-run.json', import.meta.url), JSON.stringify({ summary, golden: goldenRows, metamorphic: metaRows }, null, 2));

const md = [
  `**Canlı değerlendirme** — ${summary.date.slice(0, 10)} · model \`${model}\` · istem \`${PROMPT_VERSION}\` · temperature 0`,
  '',
  '| Ölçüm | Sonuç |',
  '|---|---|',
  `| Golden set (niyet → doğru kutu) | **${summary.golden.pass}/${summary.golden.total}** |`,
  `| Determinizm (aynı istek 2 kez → aynı hash) | **${summary.determinism.same}/${summary.determinism.total}** |`,
  `| Metamorfik (varyantlar → aynı tür kutu) | **${summary.metamorphic.sameKind}/${summary.metamorphic.total}** grup |`,
  `| Metamorfik (varyantlar → birebir aynı çıktı) | ${summary.metamorphic.sameOutput}/${summary.metamorphic.total} grup |`,
  `| Ortalama yanıt süresi | ${(summary.avgLatencyMs / 1000).toFixed(1)} sn |`,
  `| Ortalama token (girdi / çıktı) | ${summary.avgTokens.input} / ${summary.avgTokens.output} |`,
  `| Sorgu başına maliyet | Ücretsiz katmanda 0 · ücretli olsaydı ≈ $${summary.costPerQueryUsdIfPaid} |`,
  '',
  '| Niyet | Sonuç | Deterministik | Not |',
  '|---|---|---|---|',
  ...goldenRows.map((r) => `| ${r.intent} | ${r.pass ? '✅' : '❌'} ${r.got ?? ''} | ${r.deterministic ? '✅' : '❌'} | ${r.reasons.join('; ')} |`),
].join('\n');
writeFileSync(new URL('./last-run.md', import.meta.url), md + '\n');

console.log('\n' + md);
