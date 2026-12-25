// Plain file server for the built app. Usage: node tests/e2e/serve.mjs <folder> <port>
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
const root = resolve(process.argv[2] ?? 'out');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
createServer(async (q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const file = resolve(join(root, path === '/' ? 'index.html' : path));
  if (!file.startsWith(root + sep)) { r.writeHead(403).end(); return; }
  try { const b = await readFile(file); r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(b); }
  catch { r.writeHead(404).end('Not found'); }
}).listen(Number(process.argv[3] ?? 4310), '127.0.0.1');
