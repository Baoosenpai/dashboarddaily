import assert from 'node:assert/strict';
import { load } from 'cheerio';

const base = new URL(process.argv[2] ?? 'http://localhost:3000');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Use a local production server.');

async function verify(path) {
  const response = await fetch(new URL(path, base), {
    headers: { Accept: 'text/html' },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/i, path);
  const directives = (response.headers.get('content-security-policy') ?? '').split(';');
  const scriptSrc = directives.map(directive => directive.trim()).find(directive => directive.startsWith('script-src '));
  assert.ok(scriptSrc, `${path}: missing script-src`);
  assert.ok(scriptSrc.includes("'strict-dynamic'"), `${path}: missing strict-dynamic`);
  assert.ok(!scriptSrc.includes("'unsafe-inline'"), `${path}: unsafe-inline scripts`);
  const nonce = scriptSrc.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce, `${path}: missing CSP nonce`);

  const $ = load(await response.text());
  const scripts = $('script').toArray().filter(script => {
    const type = ($(script).attr('type') ?? '').split(';', 1)[0].trim().toLowerCase();
    return !type || type === 'module' || /^(application|text)\/(x-)?(java|ecma)script$/.test(type);
  });
  assert.ok(scripts.length, `${path}: no executable scripts to verify`);
  const matching = scripts.filter(script => $(script).attr('nonce') === nonce).length;
  assert.equal(matching, scripts.length, `${path}: ${matching}/${scripts.length} scripts match response CSP`);
  console.log(`${path}: ${matching}/${scripts.length} executable scripts match response CSP`);
  return nonce;
}

const first = await verify('/privacy');
assert.notEqual(await verify('/privacy'), first, '/privacy: nonce reused across requests');
await verify('/');
await verify('/embed');
