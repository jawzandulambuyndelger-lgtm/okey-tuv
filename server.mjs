import { createServer } from 'node:http';
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { products, units } from './catalog.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = join(root, 'dist');
const manifest = JSON.parse(readFileSync(join(output, 'manifest.json'), 'utf8'));
const routes = new Set(manifest.routes);
const assets = new Set(manifest.assets);
const onVercel = process.env.VERCEL === '1' || root.startsWith('/var/task/');
const databasePath = onVercel
  ? join(mkdtempSync('/tmp/okey-tuv-'), 'quotations.sqlite')
  : resolve(process.env.OKEY_DATABASE || join(root, 'data', 'quotations.sqlite'));
if (!onVercel) mkdirSync(dirname(databasePath), { recursive: true, mode: 0o700 });
const database = new DatabaseSync(databasePath);
database.exec(`
  PRAGMA busy_timeout = 5000;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS quotations (
    id INTEGER PRIMARY KEY,
    request_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    product TEXT NOT NULL,
    quantity REAL NOT NULL,
    unit TEXT NOT NULL,
    notes TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ) STRICT;
`);
const insert = database.prepare(`
  INSERT INTO quotations (request_key, name, phone, email, product, quantity, unit, notes)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(request_key) DO NOTHING
  RETURNING id
`);
const find = database.prepare('SELECT * FROM quotations WHERE request_key = ?');
const productIds = new Set(['other', ...products.map(product => product.id)]);
const unitNames = new Set(units);
const requestKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const bodyLimit = 12 * 1024;
const mediaTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.svg': 'image/svg+xml',
};

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

function validate(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const names = ['name', 'phone', 'email', 'product', 'quantity', 'unit', 'notes'];
  if (names.some(key => typeof body[key] !== 'string')) return null;
  const { name, phone, email, product, quantity, unit, notes } = Object.fromEntries(names.map(key => [key, body[key].trim()]));
  const normalizedPhone = phone.replace(/[\s()-]/g, '').replace(/^\+976/, '');
  const amount = Number(quantity);
  if (name.length < 2 || name.length > 100 || !/\p{L}/u.test(name)
    || phone.length > 20 || !/^[1-9]\d{7}$/.test(normalizedPhone)
    || (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    || !productIds.has(product) || !unitNames.has(unit)
    || !/^\d{1,7}(?:\.\d{1,3})?$/.test(quantity) || amount <= 0 || amount > 1000000
    || notes.length > 2000 || (product === 'other' && !notes)) return null;
  let savedNotes = notes;
  if (body.kind === 'project') {
    const projectKeys = ['company', 'position', 'deadline'];
    if (projectKeys.some(key => typeof body[key] !== 'string')) return null;
    const [company, position, deadline] = projectKeys.map(key => body[key].trim());
    if (!company || company.length > 160 || !position || position.length > 120
      || !/^\d{4}-\d{2}-\d{2}$/.test(deadline) || !['м²', 'контейнер'].includes(unit)) return null;
    const date = new Date(deadline);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== deadline) return null;
    savedNotes = `Төслийн захиалга\nКомпани / төсөл: ${company}\nАлбан тушаал: ${position}\nШаардлагатай огноо: ${deadline}${notes ? '\nТайлбар: ' + notes : ''}`;
  } else if (body.kind != null) {
    return null;
  }
  return { name, phone: '+976' + normalizedPhone, email: email || null, product, quantity: amount, unit, notes: savedNotes };
}

async function quotation(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return json(response, 405, { message: 'Хүсэлт илгээх аргыг шалгана уу.' });
  }
  const key = request.headers['idempotency-key']?.toLowerCase();
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '') || !requestKeyPattern.test(key ?? '')) {
    return json(response, 400, { message: 'Хүсэлтийн формат буруу байна. Хуудсаа шинэчлээд дахин оролдоно уу.' });
  }
  if (Number(request.headers['content-length']) > bodyLimit) {
    return json(response, 413, { message: 'Хүсэлт хэт урт байна.' });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length <= bodyLimit) chunks.push(chunk);
  }
  if (length > bodyLimit) return json(response, 413, { message: 'Хүсэлт хэт урт байна.' });

  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return json(response, 400, { message: 'Хүсэлтийн мэдээллийг уншиж чадсангүй.' });
  }
  const fields = validate(payload);
  if (!fields) return json(response, 422, {
    message: 'Нэр, утас, и-мэйл, бүтээгдэхүүн болон тоо хэмжээг шалгана уу. Бусад бүтээгдэхүүн сонгосон бол тайлбарт нэрийг нь бичнэ үү.',
  });
  const inserted = insert.get(key, ...Object.values(fields));
  const saved = inserted ?? find.get(key);
  if (!inserted && !Object.entries(fields).every(([field, value]) => saved[field] === value)) {
    return json(response, 409, { message: 'Хүсэлтийн мэдээлэл өөрчлөгдсөн байна. Хуудсаа шинэчлээд дахин оролдоно уу.' });
  }
  return json(response, inserted ? 201 : 200, { reference: `OK-${saved.id}` });
}

function file(request, response, path, status, cache) {
  const size = statSync(path).size;
  response.writeHead(status, {
    'Content-Type': mediaTypes[extname(path)],
    'Content-Length': size,
    'Cache-Control': cache,
  });
  if (request.method === 'HEAD') return response.end();
  const stream = createReadStream(path);
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

const server = createServer({ requestTimeout: 20000 }, async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Content-Security-Policy', "default-src 'self'; frame-src https://maps.google.com https://www.google.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname;
    if (path === '/api/quotations') return await quotation(request, response);
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.setHeader('Allow', 'GET, HEAD');
      return json(response, 405, { message: 'Энэ үйлдлийг хийх боломжгүй.' });
    }
    if (routes.has(path + '/')) {
      response.writeHead(308, { Location: path + '/' + url.search });
      return response.end();
    }
    if (assets.has(path)) {
      const cache = /\.(?:css|js)$/.test(path) && !url.searchParams.has('v') ? 'no-cache' : 'public, max-age=3600';
      return file(request, response, join(output, path.slice(1)), 200, cache);
    }
    if (routes.has(path) && path !== '/404/') {
      return file(request, response, join(output, path.slice(1), 'index.html'), 200, 'no-cache');
    }
    return file(request, response, join(output, '404', 'index.html'), 404, 'no-cache');
  } catch (error) {
    console.error('Request failed:', error.code ?? error.name);
    if (response.headersSent) return response.destroy();
    return json(response, 503, { message: 'Үйлчилгээ түр боломжгүй байна. Дахин оролдоно уу.' });
  }
});

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT ?? 48371);
server.listen(port, host, () => console.log(`ОКЕЙ Төв · http://${host}:${server.address().port}/`));
