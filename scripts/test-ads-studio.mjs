import test from 'node:test';
import assert from 'node:assert/strict';
import {
  campaignSchema,
  defaults,
  defaultMetrics,
  metricSchema,
  economics,
  evaluate,
  objective,
  adTask,
  copyText,
  warnings,
  size,
} from '../lib/ads.ts';
import { generateAds } from '../app/api/ads/engine.ts';
import { createArchive } from '../app/api/prompt/logs/archive.ts';

const product = {
  name: 'Kipas',
  price: 'RM39.90',
  facts: 'Tiga kelajuan',
  appearance: 'Putih',
  audience: 'Pelajar',
  problem: 'Cuaca panas',
  demo: 'Lipat',
  angle: 'Kecil',
};
const config = {
  ...defaults,
  price: '39.90',
  cost: '13.70',
  profit: '10',
  target: 'https://example.org?affiliate=private',
};
const creative = {
  format: '4:5',
  concept: 'Product Hero',
  headline: 'Kipas',
  caption: 'Tiga kelajuan',
  brand: '',
  cta: 'Shop Now',
  color: '#174433',
  prompt: 'Demo',
};
const image = 'data:image/jpeg;base64,/9j/AAAA';

test('website defaults to traffic and requires confirmed purchase tracking before Sales', () => {
  assert.equal(objective(config)[0], 'Traffic');
  assert.equal(objective({ ...config, purchase: true })[0], 'Sales');
  for (const destination of ['Shopee', 'Affiliate'])
    assert.equal(objective({ ...config, purchase: true, destination })[0], 'Traffic');
  assert.match(objective({ ...config, destination: 'WhatsApp' })[1], /WhatsApp/);
  assert.equal(
    objective({ ...config, destination: 'Facebook Page', goal: 'Awareness' })[0],
    'Awareness',
  );
});

test('break-even, target CPA and budget simulation for own products and affiliate orders', () => {
  const calc = economics(config);
  assert.equal(calc.margin, 26.2);
  assert.equal(calc.breakEven.toFixed(2), '1.52');
  assert.equal(calc.target, 16.2);
  assert.equal(calc.targetRoas.toFixed(2), '2.46');
  assert.equal(calc.total, 100);
  const aff = { ...config, destination: 'Affiliate', commission: '4.50', profit: '1' };
  assert.equal(economics(aff).margin, 4.5);
  assert.equal(economics(aff).target, 3.5);
  assert.equal(economics({ ...config, cost: '' }).margin, null);
  assert.equal(economics({ ...config, cost: '40' }).breakEven, null);
  assert.equal(economics({ ...config, profit: '26.2' }).targetRoas, null);
});

test('performance distinguishes missing data from zero sales and calculates profit after ad spend', () => {
  const m = { spend: '40', impressions: '5000', clicks: '100', orders: '4', income: '159.60' };
  const r = evaluate(config, m);
  assert.deepEqual(
    [r.cpm, r.ctr, r.cpc, r.cpa, Number(r.roas.toFixed(2)), r.net],
    [8, 2, 0.4, 10, 3.99, 64.8],
  );
  assert.equal(evaluate(config, defaultMetrics).cpa, null);
  assert.equal(evaluate({ ...config, destination: 'Affiliate' }, { ...m, income: '47' }).net, 7);
  assert.match(evaluate(config, { ...m, orders: '0' }).advice, /Belum ada jualan/);
  assert.equal(metricSchema.safeParse({ ...m, clicks: '-1' }).success, false);
});

test('brief rejects unsupported destinations, unsafe URLs, invalid budgets or missing facts', () => {
  const base = { task: 'plan', config, product };
  for (const edit of [
    { target: 'javascript:alert(1)' },
    { budget: '0' },
    { budget: '-1' },
    { days: '0' },
    { destination: 'other' },
  ])
    assert.equal(adTask.safeParse({ ...base, config: { ...config, ...edit } }).success, false);
  assert.equal(
    adTask.safeParse({ ...base, product: { ...product, facts: '', appearance: '' } }).success,
    false,
  );
  assert.deepEqual(
    ['1:1', '4:5', '9:16'].map((v) => size(v).height),
    [1080, 1350, 1920],
  );
});

test('single planning request yields editable fields, policy review separates missing evidence, archive isolates ads', async (t) => {
  process.env.OPENAI_API_KEY = 'mock-only';
  t.after(() => {
    delete process.env.OPENAI_API_KEY;
  });
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/chat/completions');
    const input = JSON.parse(options.body);
    assert.equal(input.store, false);
    assert.doesNotMatch(options.body, /affiliate=private|mock-only/);
    const keys = input.response_format.json_schema.schema.required;
    const content = Object.fromEntries(keys.map((k) => [k, 'Text ' + k]));
    return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
  });
  const { plan } = await generateAds({ task: 'plan', config, product });
  assert.equal(mock.mock.callCount(), 1);
  assert.equal(plan.strategy.length, 5);
  assert.deepEqual(
    plan.audience.map((g) => g.length),
    [4, 4, 4],
  );
  assert.deepEqual(
    plan.ads.map((a) => a.length),
    [6, 6, 6, 6, 6],
  );
  assert.match(copyText(plan.ads[4]), /Text ad4_0/);
  const data = campaignSchema.parse({
    product,
    config: { ...config, destination: 'WhatsApp' },
    creative,
    plan,
    source: '',
    chosen: 4,
    metrics: defaultMetrics,
  });
  assert.ok(
    warnings({ ...data, product: { ...product, facts: '100% jamin sembuh' } }).some((v) =>
      v.includes('bukti'),
    ),
  );
  const { review } = await generateAds({ ...data, task: 'review' });
  assert.match(review[2], /Tidak dinilai/);
  assert.match(review[3], /Tidak dinilai/);
  const file = new Map();
  const storage = {
    get: (key) => file.get(key),
    put(key, text) {
      assert.ok(key.startsWith('private/ads-studio/'));
      const value = { etag: crypto.randomUUID(), json: () => JSON.parse(text) };
      file.set(key, value);
      return value;
    },
  };
  const archive = createArchive('private/ads-studio/campaigns/v1/', campaignSchema, (d) => ({
    name: d.product.name,
    niche: d.config.niche,
  }));
  const id = crypto.randomUUID();
  const { row } = await archive.mutateLog(storage, (k) => file.delete(k), {
    action: 'save',
    id,
    version: null,
    data: { ...data, image },
  });
  assert.equal((await archive.readEntry(storage, row)).data.image, image);
  assert.equal((await archive.readIndex(storage)).rows[0].name, product.name);
  assert.equal(mock.mock.callCount(), 2);
});
