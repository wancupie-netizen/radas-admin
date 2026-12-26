import assert from 'node:assert/strict';
import test from 'node:test';
import { checkURL, publicAddress, extractProductText } from '../app/api/prompt/product-link.ts';
import { defaults, renderPrompt, requestSchema, timeRange } from '../lib/prompt-studio.ts';
import { generate } from '../app/api/prompt/engine.ts';

// Avoid inheriting real credentials from the shell running this suite.
for (const name of [
  'OPENAI_API_KEY',
  'OPENAI_PROMPT_MODEL',
  'AI_GATEWAY_API_KEY',
  'PROMPT_STUDIO_PROVIDER',
])
  delete process.env[name];

const product = {
  name: 'Kipas',
  price: 'RM45',
  facts: 'Boleh lipat',
  appearance: 'Putih',
  audience: 'Pelajar',
  problem: 'Ruang sempit',
  angle: 'Jimat ruang',
  demo: 'Lipat kipas',
};
const input = {
  task: 'prompt',
  product,
  settings: defaults,
  hook: 'Bilik kecil?',
  body: 'Lipat terus.',
  shots: ['Buka', 'Lipat'],
};
const visuals = { direction: 'Room', scenes: ['Show fan', 'Fold fan'] };

test('only public HTTPS product links on standard ports', () => {
  for (const url of [
    'http://example.com',
    'https://a:b@shop.example',
    'https://127.1',
    'https://[::1]',
    'https://shop.example:8080',
    'file:///tmp/file',
    'https://localhost',
  ])
    assert.throws(() => checkURL(url));
  for (const ip of [
    '127.0.0.1',
    '10.1.2.3',
    '169.254.169.254',
    '192.168.1.3',
    '100.64.0.1',
    '::1',
    '::ffff:127.0.0.1',
  ])
    assert.equal(publicAddress(ip), false);
  assert.equal(publicAddress('1.1.1.1'), true);
  assert.equal(checkURL('https://s.shopee.com.my/abc').pathname, '/abc');
});

test('metadata, visible text and product offers remain, scripts and trackers are omitted', () => {
  const text = extractProductText(
    '<title>Kipas &amp; lampu</title><meta property="og:description" content="USB-C">' +
      '<script type="application/ld+json">{"@graph":[{"@type":"Product","offers":{"price":45,"priceCurrency":"MYR"}}]}</script>' +
      '<nav>SKIP</nav><script>SKIP</script><h1>Boleh lipat</h1>https://example.org/tracking',
  );
  for (const s of ['Kipas & lampu', 'USB-C', '45', 'MYR', 'Boleh lipat']) assert.ok(text.includes(s));
  assert.doesNotMatch(text, /SKIP|tracking/);
});

test('requests require reviewed facts and custom instructions', () => {
  assert.ok(requestSchema.safeParse(input).success);
  for (const x of [
    { product: { ...product, name: '' } },
    { settings: { ...defaults, model: 'Custom' } },
    { settings: { ...defaults, duration: '1000' } },
    { shots: [] },
    { hook: ' ' },
  ])
    assert.equal(requestSchema.safeParse({ ...input, ...x }).success, false);
  assert.equal(
    requestSchema.safeParse({
      task: 'analyze',
      url: '',
      notes: '',
      images: ['data:text/plain;base64,1234'],
    }).success,
    false,
  );
});

test('exact spoken text, audio choices, and continuous timing', () => {
  assert.ok(renderPrompt(input, visuals).includes('Bilik kecil?\nLipat terus.'));
  for (const [audio, expected] of [
    ['Senyap', /Silent video/],
    ['Voiceover', /Off-camera/],
    ['Dialog', /lip sync/],
  ])
    assert.match(renderPrompt({ ...input, settings: { ...defaults, audio } }, visuals), expected);
  assert.match(
    renderPrompt({ ...input, settings: { ...defaults, character: 'Tanpa wajah' } }, visuals),
    /faces out of frame/,
  );
  assert.deepEqual(
    [0, 1, 2].map((i) => timeRange('10', i, 3)),
    ['0–3s', '3–7s', '7–10s'],
  );
});

test('gateway response contract, fallback, regeneration and invalid replies', async (t) => {
  const prev = process.env.AI_GATEWAY_API_KEY;
  process.env.AI_GATEWAY_API_KEY = 'test-only';
  t.after(() => {
    if (prev === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = prev;
  });
  let result = product,
    calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://ai-gateway.vercel.sh/v1/chat/completions');
    const request = JSON.parse(opts.body);
    assert.equal(request.response_format.json_schema.strict, true);
    assert.ok(!opts.body.includes('private-link'));
    calls++;
    return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
  });
  const src = { task: 'analyze', url: 'https://localhost/private-link', images: [], notes: '' };
  await assert.rejects(generate(src), /screenshot/);
  assert.equal(calls, 0);
  assert.deepEqual((await generate({ ...src, notes: 'Kipas' })).product, product);
  result = { hooks: ['A', 'B', 'C'], body: input.body, shots: input.shots };
  assert.deepEqual(await generate({ ...input, task: 'script' }), result);
  assert.deepEqual(await generate({ ...input, task: 'hooks' }), { hooks: result.hooks });
  result = visuals;
  assert.equal((await generate(input)).prompt, renderPrompt(input, visuals));
  result = { direction: 'test', scenes: ['a', 'b', 'c'] };
  await assert.rejects(generate(input), /Bilangan babak/);
  result = {};
  await assert.rejects(generate(input), /tidak lengkap/);
});

test('Gateway auth, card verification and plan errors stay distinct and private', async (t) => {
  const previous = process.env.AI_GATEWAY_API_KEY;
  process.env.AI_GATEWAY_API_KEY = 'mock-auth';
  t.after(() => {
    if (previous === undefined) delete process.env.AI_GATEWAY_API_KEY;
    else process.env.AI_GATEWAY_API_KEY = previous;
  });
  const gateway = t.mock.method(globalThis, 'fetch');
  for (const [status, reason, message, verification] of [
    [401, 'invalid token', /token projek/, false],
    [403, 'credit_card_verification_required', /pengesahan kad/, true],
    [403, 'A valid payment method is required for free tier', /pengesahan kad/, true],
    [403, 'Model not included on the free tier', /kelayakan model/, false],
    [403, 'Team model allowlist', /peraturan/, false],
    [403, 'Forbidden', /menolak akses/, false],
    [402, 'Insufficient funds', /tidak mencukupi/, false],
    [429, 'Busy', /Had AI/, false],
  ]) {
    gateway.mock.mockImplementationOnce(async () =>
      Response.json({ error: { message: reason + ' REDACT-THIS' } }, { status }),
    );
    await assert.rejects(generate(input), (err) => {
      assert.match(err.message, message);
      assert.doesNotMatch(err.message, /REDACT-THIS|mock-auth/);
      assert.equal(err.code === 'gateway_verification', verification);
      return true;
    });
  }
});

test('OpenAI setup, direct text and vision, no provider fallback or secret exposure', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected fetch');
  });
  await assert.rejects(generate(input), { code: 'openai_setup' });
  assert.equal(send.mock.callCount(), 0);
  process.env.OPENAI_API_KEY = '  mock-openai-only  ';
  process.env.AI_GATEWAY_API_KEY = 'mock-gateway-only';
  t.after(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_GATEWAY_API_KEY;
  });
  const image = 'data:image/jpeg;base64,/9j/AA==';
  const mockSuccess = (content) =>
    send.mock.mockImplementationOnce(async () =>
      Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] }),
    );
  mockSuccess(product);
  assert.deepEqual(
    (await generate({ task: 'analyze', url: '', notes: 'Kipas', images: [image] })).product,
    product,
  );
  const first = JSON.parse(send.mock.calls[0].arguments[1].body);
  assert.equal(first.messages[1].content[1].image_url.url, image);
  mockSuccess({ hooks: ['A', 'B', 'C'], body: input.body, shots: input.shots });
  assert.equal((await generate({ ...input, task: 'script' })).body, input.body);
  mockSuccess(visuals);
  assert.equal((await generate(input)).prompt, renderPrompt(input, visuals));
  for (const [status, code, expected] of [
    [401, 'invalid_api_key', /API key/],
    [403, 'forbidden', /akses projek/],
    [429, 'insufficient_quota', /Kuota/],
    [429, 'rate_limit_exceeded', /Had permintaan/],
    [500, 'internal_error', /OpenAI gagal/],
  ]) {
    const before = send.mock.callCount();
    send.mock.mockImplementationOnce(async () =>
      Response.json({ error: { code, message: 'mock-openai-only' } }, { status }),
    );
    await assert.rejects(generate(input), (e) => {
      assert.match(e.message, expected);
      assert.doesNotMatch(e.message, /mock-openai-only|Gateway/);
      return true;
    });
    assert.equal(send.mock.callCount(), before + 1);
  }
  for (const {
    arguments: [url, opts],
  } of send.mock.calls) {
    assert.equal(url, 'https://api.openai.com/v1/chat/completions');
    assert.equal(opts.headers.Authorization, 'Bearer mock-openai-only');
    assert.equal(opts.redirect, 'error');
    assert.doesNotMatch(opts.body, /mock-openai-only/);
    const body = JSON.parse(opts.body);
    assert.equal(body.model, 'gpt-4.1-mini');
    assert.equal(body.store, false);
    assert.equal(body.response_format.json_schema.strict, true);
  }
});
