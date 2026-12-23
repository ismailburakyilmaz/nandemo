// =============================================================
// tools/dev-server.js — Yerelde çalıştırmak için küçük sunucu
// -------------------------------------------------------------
//   npm run dev        → http://localhost:3000
// Statik dosyaları sunar ve /api/intent isteğini Vercel'deki
// fonksiyonun aynısına yönlendirir. .env dosyası varsa okunur.
// Anahtar yoksa adrese ?mock=1 ekleyerek deneme modunda dene.
// =============================================================

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

const { default: intentHandler } = await import('../api/intent.js');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};

// Vercel'in req/res yardımcılarının (res.status().json()) küçük taklidi
function wrapRes(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); return res; };
  return res;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/intent') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    req.body = raw;
    return intentHandler(req, wrapRes(res));
  }
  let file = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.setHeader('content-type', TYPES[path.extname(file)] ?? 'application/octet-stream');
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end('Bulunamadı');
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`Nandemo: http://localhost:${port}  (anahtarsız denemek için: /?mock=1)`));
