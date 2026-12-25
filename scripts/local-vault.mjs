// Runs the vault of the installed @cavos/kit on this machine, against the live
// Cavos backend, to try a kit that vault.cavos.xyz does not serve yet.
//
//   npm run vault          then NEXT_PUBLIC_CAVOS_VAULT_URL=http://localhost:3003/vault
//
// Google, Apple, GitHub and Telegram also need this callback URL on the app, in
// the dashboard: http://localhost:3003/vault/login/callback
//
// Listens on this machine only. Not for production.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

const PORT = 3003;
const BACKEND = process.env.CAVOS_VAULT_BACKEND ?? 'https://vault.cavos.xyz';
const CALLBACK = '/vault/login/callback';
const scripts = path.join(path.dirname(createRequire(import.meta.url).resolve('@cavos/kit')), 'vault-browser');

const page = (script) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cavos</title></head><body><script src="/vault/${script}.js"></script></body></html>`;
const PAGES = { '/vault': 'host', '/vault/confirm': 'confirm', '/vault/login': 'login', [CALLBACK]: 'login' };

// The backend names the app only when it returns to its own vault, so remember it here.
let signingInTo = '';

async function forward(req, res, url) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const headers = {};
  for (const name of ['content-type', 'authorization', 'accept', 'origin']) if (req.headers[name]) headers[name] = req.headers[name];
  // The sign-in mailbox answers only the vault, which is what this server stands in for.
  if (url.pathname.startsWith('/api/vault/mailbox')) headers.origin = BACKEND;
  if (url.pathname.startsWith('/api/oauth/v2/')) signingInTo = url.searchParams.get('app_id') ?? '';
  const answer = await fetch(BACKEND + url.pathname + url.search, {
    method: req.method,
    headers,
    redirect: 'manual',
    ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
  });
  console.log(answer.status, req.method, url.pathname);
  res.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' });
  res.end(Buffer.from(await answer.arrayBuffer()));
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname.startsWith('/api/')) return await forward(req, res, url);
    if (url.pathname === CALLBACK && url.searchParams.has('cavos_auth_code') && !url.searchParams.has('app_id')) {
      url.searchParams.set('app_id', signingInTo);
      res.writeHead(303, { location: url.pathname + url.search });
      return res.end();
    }
    const script = /^\/vault\/(host|confirm|login)\.js$/.exec(url.pathname)?.[1];
    if (script) {
      const code = await readFile(path.join(scripts, `vault-${script}.global.js`));
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(code);
    }
    const name = PAGES[url.pathname];
    res.writeHead(name ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    res.end(name ? page(name) : '');
  } catch (error) {
    console.error(req.method, url.pathname, error);
    if (!res.headersSent) res.writeHead(502);
    res.end();
  }
}).listen(PORT, 'localhost', () => console.log(`Vault on http://localhost:${PORT}/vault, backend ${BACKEND}`));
