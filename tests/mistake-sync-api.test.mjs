import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import handler from '../api/mistakes.mjs';

const oldFetch = globalThis.fetch;
const oldUrl = process.env.SUPABASE_URL;
const oldService = process.env.SUPABASE_SERVICE_ROLE_KEY;
afterEach(() => {
  globalThis.fetch = oldFetch;
  if (oldUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = oldUrl;
  if (oldService === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = oldService;
});
function res() {
  return {
    statusCode: 200, body: undefined, headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(n) { this.statusCode = n; return this; },
    json(v) { this.body = v; return this; },
  };
}
const key = 'A'.repeat(43);
const profileKey = '123_abc';
function setup() {
  process.env.SUPABASE_URL = 'https://test.supabase.co/';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'private-test-key';
}

test('never accepts reads without valid high entropy link code', async () => {
  setup();
  let called = false;
  globalThis.fetch = async () => { called = true; throw Error('unexpected'); };
  const r = res();
  await handler({ method:'POST', body:{ action:'list', profileKey, syncKey:'1234' } }, r);
  assert.equal(r.statusCode, 400);
  assert.equal(called, false);
});

test('server refuses requests before private Supabase configuration exists', async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  const r = res();
  await handler({ method:'POST', body:{action:'list', profileKey, syncKey:key} }, r);
  assert.equal(r.statusCode, 503);
});

test('vault listing uses hashed key, private service role and paginated reads', async () => {
  setup();
  const seen = [];
  globalThis.fetch = async (url, options) => {
    seen.push({ url:String(url), options });
    const offset = Number(new URL(url).searchParams.get('offset'));
    const count = offset === 0 ? 200 : 3;
    return { ok:true, json:async()=>Array.from({length:count},(_,i)=>({event_id:'fake-'+(offset+i),ciphertext:'cipher',iv:'nonce'})) };
  };
  const first = res();
  await handler({ method:'POST', body:{action:'list',profileKey,syncKey:key,offset:0} },first);
  assert.equal(first.body.events.length, 200);
  assert.equal(first.body.nextOffset, 200);
  const second = res();
  await handler({method:'POST',body:{action:'list',profileKey,syncKey:key,offset:200}},second);
  assert.equal(second.body.events.length, 3);
  assert.equal(second.body.nextOffset, null);
  const expected = createHash('sha256').update('mistake-vault-v1:'+profileKey+':'+key).digest('hex');
  assert.ok(seen.every(x=>x.url.includes('vault_id=eq.'+expected)));
  assert.ok(seen.every(x=>!x.url.includes(key)));
  assert.ok(seen.every(x=>x.options.headers.apikey === 'private-test-key'));
});

test('event uploads never overwrite an existing event ID', async () => {
  setup();
  let seen;
  globalThis.fetch = async (url, options) => { seen={url,options}; return {ok:true}; };
  const id='3e374d4a-6824-4fa7-b3c7-286a89308d26';
  const r=res();
  await handler({method:'POST',body:{action:'append',profileKey,syncKey:key,events:[{
    eventId:id,ciphertext:'A'.repeat(32),iv:'B'.repeat(16)
  }]}},r);
  assert.equal(r.statusCode,200);
  assert.match(seen.options.headers.Prefer,/ignore-duplicates/);
  assert.ok(!JSON.stringify(seen.options.body).includes(key));
});
