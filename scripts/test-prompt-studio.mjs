import { filterRows, mutationSchema, snapshotSchema, toSummary } from '../lib/product-log.ts';
import { LogConflict, mutateLog, readEntry, readIndex } from '../app/api/prompt/logs/archive.ts';
import { buildSummary } from '../lib/prompt-summary.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkURL, publicAddress, extractProductText } from '../app/api/prompt/product-link.ts';
import { defaults, renderPrompt, requestSchema, timeRange } from '../lib/prompt-studio.ts';
import {
  initialOptions,
  postsSchema,
  bookSchema,
  hookFields,
  shortlist,
  fillHook,
  platforms,
  guessNiche,
} from '../lib/posting.ts';
import { seedHooks } from '../lib/posting-seed.ts';
import { makePosts } from '../app/api/prompt/posts/generate.ts';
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
  for (const s of ['Kipas & lampu', 'USB-C', '45', 'MYR', 'Boleh lipat'])
    assert.ok(text.includes(s));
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

test('posting library validates all six groups, filters niche and rotates active hooks', () => {
  const rows = bookSchema.parse(seedHooks);
  assert.equal(new Set(rows.map((h) => h.id)).size, 162);
  assert.equal(rows.length, 162);
  assert.deepEqual(
    ['A', 'R', 'B', 'M', 'G', 'J'].map(
      (prefix) => rows.filter((h) => h.id.startsWith(prefix)).length,
    ),
    [30, 25, 20, 50, 12, 25],
  );
  assert.equal(new Set(rows.map((h) => h.technique)).size, 11);
  assert.equal(guessNiche({ ...product, name: 'Sambal ikan bilis' }), 'Makanan & minuman');
  const limited = [
    rows[0],
    { ...rows[1], active: false },
    { ...rows[2], last: 1 },
    rows.find((h) => h.id === 'R01'),
  ];
  for (const mode of ['Auto Smart', 'Random']) {
    assert.deepEqual(shortlist(limited, product, { ...initialOptions, mode }), [rows[0]]);
  }
  assert.equal(hookFields.safeParse({ ...rows[0], text: 'Lihat [url]' }).success, false);
  assert.equal(
    hookFields.safeParse({ ...rows[0], text: 'Lihat https://example.org' }).success,
    false,
  );
});

test('strict openings require resolved fields and confirmation for flagged claims', () => {
  const o = { ...initialOptions, mode: 'Manual', manual: 'A06', format: 'Strict' };
  assert.equal(shortlist(seedHooks, product, o).length, 0);
  o.verified = true;
  assert.equal(shortlist(seedHooks, { ...product, price: '' }, o).length, 0);
  const [selected] = shortlist(seedHooks, product, o);
  assert.match(fillHook(selected, product, o.niche), /RM45/);
  assert.equal(shortlist(seedHooks, product, { ...o, manual: 'B20' }).length, 0);
  assert.equal(shortlist(seedHooks, product, { ...o, manual: 'M01' }).length, 0);
  assert.ok(shortlist(seedHooks, product, { ...o, mode: 'Auto Smart' }).every((h) => !h.proof));
});

test('one call covers three platforms, preserves custom CTA and keeps links local', async (t) => {
  process.env.OPENAI_API_KEY = 'test-only';
  t.after(() => {
    delete process.env.OPENAI_API_KEY;
  });
  const options = {
    ...initialOptions,
    mode: 'Manual',
    manual: 'A07',
    format: 'Strict',
    cta: 'Tengok di sini',
    link: 'https://example.org/affiliate?ref=abc',
  };
  const request = postsSchema.parse({
    action: 'posts',
    product,
    script: '',
    options,
    platforms,
    version: 'seed-v1',
  });
  const send = t.mock.method(globalThis, 'fetch', async (_url, { body }) => {
    assert.ok(!body.includes(options.link));
    const data = JSON.parse(JSON.parse(body).messages[1].content[0].text);
    const content = { hookId: data.candidates[0].id };
    for (const p of data.platforms) content[p] = p + ' 🔥 #promo https://fake.invalid';
    return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
  });
  const { posts, used } = await makePosts(request, seedHooks);
  assert.equal(send.mock.callCount(), 1);
  assert.equal(used, options.manual);
  for (const p of platforms) {
    assert.match(posts[p].template, /Kipas/);
    assert.equal(posts[p].text, [posts[p].template, p, options.cta, options.link].join('\n\n'));
  }
  const single = await makePosts({ ...request, platforms: ['Threads'] }, seedHooks);
  assert.deepEqual(Object.keys(single.posts), ['Threads']);
  assert.equal(
    postsSchema.safeParse({ ...request, platforms: ['Threads', 'Threads'] }).success,
    false,
  );
  assert.equal(
    postsSchema.safeParse({ ...request, options: { ...options, link: 'javascript:alert(1)' } })
      .success,
    false,
  );
  send.mock.mockImplementationOnce(async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({ hookId: 'bad', Threads: 'Text' }) } }],
    }),
  );
  await assert.rejects(makePosts({ ...request, platforms: ['Threads'] }, seedHooks), /ID hook/);
});

test('summary reflects the selected hook, edited script, timed shots and current posts', () => {
  const video = {
    settings: { ...defaults, duration: '10', notes: 'Cahaya pagi' },
    script: { hooks: ['Lama', 'Baru', 'Lain'], body: 'Lipat dulu.', shots: ['Buka', 'Simpan'] },
    selected: 1,
    prompt: 'Prompt suntingan\nBabak kedua',
  };
  const data = {
    video,
    product,
    source: 'https://example.org/item',
    affiliate: 'https://example.org/link',
    drafts: Object.fromEntries(platforms.map((p) => [p, { text: 'Draf ' + p }])),
  };
  const { sections, all } = buildSummary(data);
  assert.equal(sections.length, 9);
  assert.equal(sections.find((part) => part.copy)?.copy, 'Baru\nLipat dulu.');
  assert.equal(all.split('Baru').length, 2);
  assert.doesNotMatch(all, /Lama|Lain/);
  assert.match(all, /0–5s · Buka\n\n5–10s · Simpan/);
  assert.ok(all.includes(video.prompt));
  assert.ok(
    all.includes('Cahaya pagi') && all.includes(data.source) && all.includes(data.affiliate),
  );
  video.settings.audio = 'Senyap';
  data.drafts.Threads.text = 'Suntingan terkini';
  const revised = buildSummary(data).all;
  assert.match(revised, /Pembukaan visual/);
  assert.match(revised, /Threads\nSuntingan terkini/);
  assert.doesNotMatch(revised, /Hook video|Draf Threads/);
});

test('direct posting excludes video, blank values and duplicate product links', () => {
  const link = 'https://example.org/item';
  const { sections, all } = buildSummary({
    product: { ...product, price: '' },
    source: link,
    affiliate: link,
    drafts: { Facebook: { text: 'Teks pilihan' }, Instagram: { text: '   ' } },
  });
  assert.deepEqual(
    sections.map((s) => s.title),
    ['Maklumat produk', 'Facebook'],
  );
  assert.equal(all.split(link).length, 2);
  assert.doesNotMatch(all, /Harga|Storyboard|undefined/);
});

function mockLogs() {
  const files = new Map();
  let count = 0;
  const storage = {
    async get(key) {
      return files.get(key);
    },
    async put(key, content, { onlyIf }) {
      const before = files.get(key);
      if (before ? before.etag !== onlyIf.etagMatches : onlyIf.etagDoesNotMatch !== '*')
        return null;
      const file = { etag: String(++count), json: async () => JSON.parse(content) };
      files.set(key, file);
      return file;
    },
  };
  return {
    files,
    storage,
    change: (op) => mutateLog(storage, async (key) => files.delete(key), mutationSchema.parse(op)),
    rows: async () => (await readIndex(storage)).rows,
  };
}

const savedProduct = {
  product,
  source: 'https://example.org/item',
  settings: defaults,
  script: { hooks: ['Pertama', 'Kedua', 'Ketiga'], body: 'Baris 1\nBaris 2', shots: input.shots },
  selected: 1,
  prompt: 'Arahan video',
  drafts: { Threads: { text: 'Draf saya', hookId: 'A07', template: 'Contoh' } },
  posting: {
    ...initialOptions,
    verified: true,
    niche: 'Gadget & elektronik',
    link: 'https://example.org/ref',
  },
  postFrom: 3,
};

test('log preserves the complete summary without images or inherited claim confirmation', () => {
  const entry = snapshotSchema.parse(savedProduct);
  assert.equal(entry.posting.verified, false);
  const summary = buildSummary(toSummary(entry));
  for (const text of [
    'Kedua',
    'Baris 1\nBaris 2',
    'Arahan video',
    'Draf saya',
    'https://example.org/ref',
  ])
    assert.ok(summary.all.includes(text));
  assert.equal(snapshotSchema.safeParse({ ...entry, images: ['data:image/'] }).success, false);
  assert.equal(snapshotSchema.safeParse({ ...entry, selected: 9 }).success, false);
  const direct = snapshotSchema.parse({ ...entry, postFrom: 1, script: undefined, prompt: '' });
  assert.deepEqual(
    buildSummary(toSummary(direct)).sections.map((s) => s.title),
    ['Maklumat produk', 'Threads'],
  );
});

test('one log per session, idempotent retries, versioned edits and independent copies', async () => {
  const db = mockLogs();
  const create = { action: 'save', id: crypto.randomUUID(), version: null, data: savedProduct };
  const { row } = await db.change(create);
  assert.deepEqual((await db.change(create)).row, row);
  const update = {
    ...create,
    version: row.version,
    data: { ...savedProduct, prompt: 'Suntingan' },
  };
  const latest = (await db.change(update)).row;
  assert.equal(latest.created, row.created);
  assert.notEqual(latest.version, row.version);
  assert.equal((await db.rows()).length, 1);
  assert.equal(db.files.size, 2);
  assert.equal((await readEntry(db.storage, latest)).data.prompt, 'Suntingan');
  await assert.rejects(db.change({ ...update, data: savedProduct }), LogConflict);
  await assert.rejects(
    db.change({ action: 'delete', id: row.id, version: row.version }),
    LogConflict,
  );
  const copy = (await db.change({ ...create, id: crypto.randomUUID() })).row;
  assert.equal((await db.rows()).length, 2);
  await db.change({ action: 'delete', id: latest.id, version: latest.version });
  assert.deepEqual(await db.rows(), [copy]);
  assert.equal(db.files.size, 2);
  assert.equal((await readEntry(db.storage, copy)).data.prompt, 'Arahan video');
  await assert.rejects(db.change({ ...update, version: latest.version }), LogConflict);
});

test('conflicting writers cannot overwrite a different saved summary', async () => {
  const db = mockLogs();
  const op = { action: 'save', id: crypto.randomUUID(), version: null, data: savedProduct };
  const { row } = await db.change(op);
  const writes = await Promise.allSettled(
    ['Satu', 'Dua'].map((prompt) =>
      db.change({ ...op, version: row.version, data: { ...savedProduct, prompt } }),
    ),
  );
  assert.equal(writes.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal((await db.rows()).length, 1);
  assert.equal(db.files.size, 2);
  const current = await readEntry(db.storage, (await db.rows())[0]);
  assert.ok(['Satu', 'Dua'].includes(current.data.prompt));
});

test('log search combines case-insensitive names, exact categories, date order and paging', () => {
  const rows = Array.from({ length: 23 }, (_, i) => ({
    name: i === 0 ? 'Rak' : 'Kipas',
    niche: i === 1 ? 'Umum' : 'Gadget & elektronik',
    created: i,
  }));
  const query = { q: ' KiPas ', sort: 'old', category: 'Gadget & elektronik', page: 1 };
  const first = filterRows(rows, query);
  assert.deepEqual([first.total, first.matched, first.pages, first.rows.length], [23, 21, 2, 20]);
  assert.equal(first.rows[0].created, 2);
  assert.equal(filterRows(rows, { ...query, sort: 'new' }).rows[0].created, 22);
  assert.equal(filterRows(rows, { ...query, page: 2 }).rows.length, 1);
});
