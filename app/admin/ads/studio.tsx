'use client';
import { useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Target,
  Store,
  Users,
  SlidersHorizontal,
  LoaderCircle,
  Sparkles,
  RotateCcw,
  Check,
  MousePointerClick,
  ImagePlus,
  Megaphone,
} from 'lucide-react';
import {
  adTask,
  defaults,
  defaultMetrics,
  configSchema,
  campaignSchema,
  objective,
  techniques,
  groups,
  audiences,
  parts,
  strategyLabels,
  destinations,
  copyText,
  type Plan,
  type Config,
  type Campaign,
} from '../../../lib/ads';
import { fields } from '../../../lib/prompt-summary';
import type { Product } from '../../../lib/prompt-studio';
import type { Snapshot, LogRow } from '../../../lib/product-log';
import { guessNiche, niches } from '../../../lib/posting';
import { prepareImage } from '../prompt/image';
import { LogLibrary } from '../prompt/log-library';
import { LibraryButton, Toggle } from '../prompt/hook-library';
import { CopyButton } from '../prompt/copy-button';
import { CalculatorPanel } from './numbers';
import { AdsLibrary, type Stored } from './library';
import { CreativePanel } from './creative';
import { Report } from './report';
import { request } from './client';

const steps = ['Sumber', 'Analisis', 'Strategi', 'Audience', 'Teks iklan', 'Visual', 'Rumusan'];
const blank: Product = {
  name: '',
  price: '',
  appearance: '',
  facts: '',
  audience: '',
  problem: '',
  angle: '',
  demo: '',
};
type Start = { data?: Campaign; row?: LogRow; log?: Snapshot };
function setup(source: string, product: Product): Config {
  const price = product.price.trim().match(/^(?:RM\s*)?(\d+(?:\.\d{1,2})?)$/i)?.[1] || '';
  return { ...defaults, price, niche: guessNiche(product), target: source };
}
function artwork(ad: string[]) {
  return {
    format: '4:5' as const,
    concept: 'Product Hero' as const,
    headline: ad[2].slice(0, 120),
    caption: ad[3].slice(0, 180),
    cta: ad[4].slice(0, 45),
    brand: '',
    color: '#164637',
    prompt: ad[5],
  };
}
function gotoTop() {
  window.scrollTo({ top: 0 });
}
export default function Studio() {
  const [session, start] = useState<Start & { key: number }>({ key: 0 });
  return (
    <Editor
      key={session.key}
      {...{ data: session.data, row: session.row, log: session.log }}
      reset={(next = {}) => {
        start((prev) => ({ ...next, key: prev.key + 1 }));
        gotoTop();
      }}
    />
  );
}

function Editor({ data, row, log, reset }: Start & { reset: (next?: Start) => void }) {
  const [step, setStep] = useState(data ? 6 : log ? 1 : 0);
  const initialProduct = data?.product || log?.product || blank;
  const [product, setProduct] = useState(initialProduct);
  const [source, setSource] = useState(data?.source || log?.source || '');
  const [notes, setNotes] = useState('');
  const [photo, setPhoto] = useState('');
  const [cfg, setCfg] = useState<Config>(
    data?.config || setup(log?.posting.link || log?.source || '', initialProduct),
  );
  const [campaign, setCampaign] = useState(data);
  const [saved, setSaved] = useState(row);
  const [id, setId] = useState(row?.id || '');
  const [dirty, mark] = useState(!row);
  const [warning, warn] = useState('');
  const [error, fail] = useState('');
  const [busy, wait] = useState('');
  const [group, selectGroup] = useState(0);
  const [manual, showManual] = useState(false);
  const [title, destination, goal] = objective(cfg);
  const current = campaign ? { ...campaign, product, source, config: cfg } : undefined;
  function go(n: number) {
    setStep(n);
    gotoTop();
    fail('');
  }
  function patch(values: Partial<Campaign>) {
    mark(true);
    setCampaign((prev) =>
      prev ? { ...prev, ...(!('metrics' in values) ? { review: undefined } : {}), ...values } : prev,
    );
  }
  function changedBrief() {
    if (current && step === 1)
      warn('Maklumat kempen berubah. Semak semula strategi, teks dan visual atau jana pelan baharu.');
    patch({});
  }
  function config(v: Partial<Config>) {
    setCfg({ ...cfg, ...v });
    changedBrief();
  }
  function updateProduct(k: keyof Product, v: string) {
    const next = { ...product, [k]: v };
    setProduct(next);
    if (k === 'price') setCfg({ ...cfg, price: setup('', next).price });
    changedBrief();
  }
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return;
    wait(label);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Permintaan gagal. Cuba lagi.');
      gotoTop();
    } finally {
      wait('');
    }
  }
  function upload(f: File) {
    void run('Memproses foto', async () => {
      setPhoto(await prepareImage(f));
      if (step === 5) patch({ image: undefined });
    });
  }
  function discard() {
    return (
      !(source || notes || photo || product.name || current) ||
      window.confirm('Tinggalkan sesi ini? Perubahan yang belum disimpan akan hilang.')
    );
  }
  function load(value: Stored, copy: boolean) {
    if (!discard()) return false;
    reset(copy ? { data: { ...value.data, metrics: defaultMetrics } } : value);
    return true;
  }
  function analyze() {
    if (!source.trim() && !photo && !notes.trim())
      return fail('Masukkan pautan, foto atau nota produk.');
    if (source.trim() && !/^https:\/\/\S+$/i.test(source.trim())) return fail('Masukkan pautan HTTPS.');
    void run('Menganalisis produk', async () => {
      const result = await request<{ product: Product; warning: string }>('prompt', {
        task: 'analyze',
        url: source.trim(),
        notes,
        images: photo ? [photo] : [],
      });
      setProduct(result.product);
      setSource(source.trim());
      setCfg(setup(source.trim(), result.product));
      warn(result.warning);
      go(1);
    });
  }
  function plan() {
    const req = adTask.safeParse({ task: 'plan', product, config: cfg });
    if (!req.success) {
      fail(
        'Isi nama, ciri atau rupa produk, kawasan, bajet harian dan tempoh 1–365 hari. Semak angka dan pautan HTTPS.',
      );
      gotoTop();
      return;
    }
    if (
      current &&
      !window.confirm('Jana pelan baharu? Teks, visual dan semakan akan diganti dalam draf ini.')
    )
      return;
    void run('Menyediakan strategi dan lima iklan', async () => {
      const { plan } = await request<{ plan: Plan }>('ads', req.data);
      setCampaign({
        source,
        product,
        config: cfg,
        plan,
        chosen: 0,
        creative: artwork(plan.ads[0]),
        metrics: current?.metrics || defaultMetrics,
      });
      warn('');
      mark(true);
      go(2);
    });
  }
  function save() {
    if (!current || (!dirty && saved)) return;
    const parsed = campaignSchema.safeParse(current);
    if (!parsed.success) {
      fail(
        'Semak ' +
          parsed.error.issues[0].path.join(' / ') +
          '. Pastikan nilai dan pautan sah sebelum menyimpan.',
      );
      gotoTop();
      return;
    }
    const key = id || crypto.randomUUID();
    setId(key);
    void run('Menyimpan kempen', async () => {
      const result = await request<{ row: LogRow }>('ads/library', {
        action: 'save',
        id: key,
        version: saved?.version ?? null,
        data: parsed.data,
      });
      setSaved(result.row);
      mark(false);
    });
  }
  function navigate(n: number) {
    if (n === 0 && current) {
      if (discard()) reset();
      return;
    }
    if (n > 1 && !current) return;
    if (n === 6) {
      go(n);
      save();
      return;
    }
    go(n);
  }
  function choose(i: number) {
    if (!current || i === current.chosen) return;
    if (current.image && !window.confirm('Tukar variasi dan kosongkan visual pilihan?')) return;
    patch({
      chosen: i,
      image: undefined,
      creative: {
        ...artwork(current.plan.ads[i]),
        brand: current.creative.brand,
        color: current.creative.color,
        format: current.creative.format,
      },
    });
  }
  function productField(k: keyof Product) {
    return (
      <label key={k}>
        {fields[k]}
        {k === 'price' || k === 'name' ? (
          <input maxLength={800} value={product[k]} onChange={(e) => updateProduct(k, e.target.value)} />
        ) : (
          <textarea
            rows={2}
            maxLength={800}
            value={product[k]}
            onChange={(e) => updateProduct(k, e.target.value)}
          />
        )}
      </label>
    );
  }
  function choices(k: 'language' | 'tone' | 'goal' | 'niche', label: string, items: readonly string[]) {
    return (
      <label>
        {label}
        <select value={cfg[k]} onChange={(e) => config({ [k]: e.target.value })}>
          {items.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
    );
  }
  function modify(key: 'strategy' | 'audience' | 'ads', index: number, value: string) {
    if (!current) return;
    const p = current.plan;
    if (key === 'strategy')
      patch({ plan: { ...p, strategy: p.strategy.map((s, j) => (j === index ? value : s)) } });
    else {
      const selected = key === 'ads' ? current.chosen : group;
      const entries = p[key].map((line, i) =>
        i !== selected ? line : line.map((s, j) => (j === index ? value : s)),
      );
      patch({ plan: { ...p, [key]: entries } });
    }
  }
  function editable(key: 'strategy' | 'audience' | 'ads', labels: readonly string[], values: string[]) {
    return labels.map((label, i) => (
      <label key={label}>
        {label}
        <textarea
          aria-label={label}
          value={values[i]}
          rows={key === 'ads' && i === 1 ? 4 : 2}
          maxLength={3600}
          onChange={(e) => modify(key, i, e.target.value)}
        />
      </label>
    ));
  }
  const ad = current?.plan.ads[current.chosen];
  return (
    <main className="ps ads">
      <div className="ps-wrap">
        <div className="ps-head">
          <div>
            <div className="ad-kicker">META · FACEBOOK & INSTAGRAM</div>
            <h1>AI Ads Studio</h1>
            <p>Rancang, semak dan salin iklan untuk Meta Ads Manager.</p>
          </div>
          <fieldset disabled={!!busy}>
            <div className="ps-row">
              {step === 0 && (
                <>
                  <LogLibrary
                    disabled={!!busy}
                    reuse={(log) => {
                      if (discard()) reset({ log });
                    }}
                  />
                  <AdsLibrary open={load} />
                </>
              )}
              {step > 0 && (
                <button
                  onClick={() => {
                    if (discard()) reset();
                  }}
                >
                  <RotateCcw />
                  Kempen baharu
                </button>
              )}
            </div>
          </fieldset>
        </div>
        <fieldset disabled={!!busy} aria-busy={!!busy}>
          <nav className="ad-steps" aria-label="Langkah iklan">
            {steps.map((s, i) => (
              <button
                key={s}
                aria-current={step === i ? 'step' : undefined}
                disabled={(i > 1 && !current) || (i === 1 && step === 0) || (i === 0 && !!current)}
                onClick={() => navigate(i)}
              >
                <b>{i < step ? <Check /> : i + 1}</b>
                {s}
              </button>
            ))}
          </nav>
          {busy && (
            <div role="status" className="ad-busy">
              <LoaderCircle className="ps-spin" />
              {busy}…
            </div>
          )}
          {error && (
            <div role="alert" className="ps-alert">
              {error}
            </div>
          )}
          {warning && <p className="ps-alert">{warning}</p>}
          {step === 0 && (
            <div className="ps-grid">
              <section>
                <h2>
                  <Store />
                  Sumber produk
                </h2>
                <label>
                  Pautan produk
                  <input
                    type="url"
                    maxLength={3000}
                    placeholder="https://radas.my/p/…"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  />
                </label>
                <p>
                  Gunakan link jualan, Shopee atau affiliate. Tambah foto atau nota jika maklumat kedai
                  terlindung.
                </p>
                <div className="ps-images">
                  <label className="ps-upload">
                    <ImagePlus />
                    <strong>{photo ? 'Ganti foto' : 'Pilih foto atau tangkap layar'}</strong>
                    <small>JPG, PNG, WebP · Maksimum 12 MB</small>
                    <input
                      aria-label="Foto sumber"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) upload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {photo && (
                    <div className="ps-image">
                      <div
                        role="img"
                        aria-label="Rujukan"
                        style={{ backgroundImage: 'url(' + photo + ')' }}
                      />
                      <button onClick={() => setPhoto('')}>Buang</button>
                    </div>
                  )}
                </div>
                <label>
                  Nota produk
                  <textarea
                    rows={4}
                    maxLength={4000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Kipas lipat RM39, cas USB-C dan tiga kelajuan."
                  />
                </label>
                <p>Analisis menghantar maklumat kepada AI. Elakkan data peribadi.</p>
                <div className="ps-row">
                  <button className="ps-primary" onClick={analyze}>
                    <Sparkles />
                    Analisis produk
                  </button>
                  <button onClick={() => showManual(!manual)}>Isi manual</button>
                </div>
                {manual && (
                  <>
                    <div className="ps-fields">
                      {productField('name')}
                      {productField('price')}
                    </div>
                    {productField('facts')}
                    <button
                      onClick={() => {
                        if (!product.name.trim() || !product.facts.trim())
                          return fail('Isi nama dan ciri produk.');
                        if (!configSchema.shape.target.safeParse(source).success)
                          return fail('Semak pautan HTTPS.');
                        setSource(source.trim());
                        setCfg(setup(source.trim(), product));
                        warn('');
                        go(1);
                      }}
                    >
                      Semak produk <ArrowRight />
                    </button>
                  </>
                )}
              </section>
              <section className="ad-intro">
                <div className="ad-kicker">PELAN KEMPEN</div>
                <h2>Satu produk, lima sudut iklan</h2>
                {[
                  [
                    Target,
                    'Strategi dan kos',
                    'Pilih destinasi, semak event dan kira had kos setiap jualan.',
                  ],
                  [Users, 'Tiga kumpulan sasaran', 'Bandingkan Broad, minat dan retargeting.'],
                  [Megaphone, 'Lima variasi teks', 'Semak hook, tajuk, penerangan dan CTA.'],
                  [
                    ImagePlus,
                    'Visual dan semakan',
                    'Bina poster atau jana gambar AI. Simpan pelan dalam Ads Library.',
                  ],
                ].map(([Icon, name, desc]) => {
                  const Glyph = Icon as typeof Target;
                  return (
                    <div key={String(name)} className="ad-benefit">
                      <Glyph />
                      <div>
                        <strong>{String(name)}</strong>
                        <p>{String(desc)}</p>
                      </div>
                    </div>
                  );
                })}
                <p>Tiada iklan diterbitkan atau bajet Meta dibelanjakan di sini.</p>
              </section>
            </div>
          )}
          {step === 1 && (
            <div className="ps-grid">
              <section>
                <h2>
                  <Store />
                  Semak produk
                </h2>
                <div className="ps-fields">
                  {productField('name')}
                  {productField('price')}
                </div>
                {productField('facts')}
                {productField('appearance')}
                <h3>Pembeli dan kegunaan</h3>
                <div className="ps-fields">
                  {productField('audience')}
                  {productField('problem')}
                  {productField('demo')}
                  {productField('angle')}
                </div>
                <h3>Corak pembukaan</h3>
                <LibraryButton choose={(h) => config({ hook: h.text })} />
                <label>
                  Inspirasi hook
                  <textarea
                    rows={2}
                    maxLength={320}
                    value={cfg.hook}
                    onChange={(e) => config({ hook: e.target.value })}
                    placeholder="Kosongkan untuk pilihan AI"
                  />
                </label>
                <p>AI hanya menggunakan gaya ayat. Sahkan bukti untuk sebarang dakwaan.</p>
              </section>
              <section>
                <h2>
                  <SlidersHorizontal />
                  Tetapan kempen
                </h2>
                <div className="ps-fields">
                  <label>
                    Destinasi
                    <select
                      value={cfg.destination}
                      onChange={(e) => {
                        const destination = e.target.value as Config['destination'];
                        config({
                          destination,
                          purchase: false,
                          target: ['WhatsApp', 'Facebook Page'].includes(destination) ? '' : source,
                        });
                      }}
                    >
                      {destinations.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  {choices('niche', 'Kategori', niches)}
                </div>
                <label>
                  Link destinasi sebenar
                  <input
                    type="url"
                    maxLength={3000}
                    value={cfg.target}
                    onChange={(e) => config({ target: e.target.value })}
                    placeholder="https://…"
                  />
                </label>
                {cfg.destination === 'Website' && (
                  <Toggle
                    label="Event Purchase telah diuji dan merekod pembelian sebenar"
                    value={cfg.purchase}
                    change={(purchase) => config({ purchase })}
                  />
                )}
                {cfg.destination === 'Facebook Page' &&
                  choices('goal', 'Matlamat', ['Engagement', 'Awareness'])}
                <p className="ad-note">
                  <strong>{title}</strong> · {goal}
                </p>
                <label>
                  Kawasan jualan
                  <input
                    maxLength={160}
                    value={cfg.region}
                    onChange={(e) => config({ region: e.target.value })}
                  />
                </label>
                <div className="ps-fields">
                  <label>
                    Bajet harian (RM)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={cfg.budget}
                      onChange={(e) => config({ budget: e.target.value })}
                    />
                  </label>
                  <label>
                    Tempoh ujian (hari)
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={cfg.days}
                      onChange={(e) => config({ days: e.target.value })}
                    />
                  </label>
                  {choices('tone', 'Nada', [
                    'Santai',
                    'Profesional',
                    'Bahasa abang',
                    'Soft sell',
                    'Hard sell',
                  ])}
                  {choices('language', 'Bahasa', ['Melayu Malaysia', 'English'])}
                </div>
                <label>
                  Tawaran dan arahan
                  <textarea
                    rows={3}
                    maxLength={650}
                    value={cfg.offer}
                    onChange={(e) => config({ offer: e.target.value })}
                    placeholder="Harga promosi, syarat COD atau arahan tambahan"
                  />
                </label>
                <p>Bajet contoh boleh diubah. Semak had sebenar dalam akaun Meta.</p>
              </section>
            </div>
          )}
          {step === 2 && current && (
            <div className="ps-grid">
              <section>
                <h2>
                  <Target />
                  {title} · {cfg.destination}
                </h2>
                <strong>{destination}</strong>
                <p>{goal}</p>
                <p className="ad-note">
                  Cadangan bidaan awal · Highest volume jika tersedia. RM{cfg.budget} sehari untuk
                  keseluruhan kempen.
                </p>
                {editable('strategy', strategyLabels, current.plan.strategy)}
              </section>
              <CalculatorPanel c={cfg} change={config} />
            </div>
          )}
          {step === 3 && current && (
            <div className="ps-grid">
              <section>
                <h2>
                  <Users />
                  Target audience
                </h2>
                <div className="ps-choices">
                  {groups.map((s, i) => (
                    <button key={s} aria-pressed={group === i} onClick={() => selectGroup(i)}>
                      {s}
                    </button>
                  ))}
                </div>
                {editable('audience', audiences, current.plan.audience[group])}
                <CopyButton label="Salin audience" text={current.plan.audience[group].join('\n\n')} />
              </section>
              <section>
                <h2>Kawalan audience</h2>
                <strong>{cfg.region}</strong>
                <p>
                  Gunakan lokasi jualan sebenar. Sahkan umur minimum, kategori khas dan pilihan yang
                  tersedia dalam akaun.
                </p>
                <h3>Advantage+ Audience</h3>
                <p>
                  Minat, umur cadangan dan jantina boleh menjadi isyarat kepada Meta. Semak tetapan yang
                  dikunci pada peringkat Ad Set.
                </p>
                <h3>Ujian pertama</h3>
                <p>
                  Mulakan dengan satu kumpulan dan dua iklan jika bajet kecil. Ubah satu pemboleh ubah
                  setiap ujian. Saiz audience dan minat perlu disahkan sendiri.
                </p>
                <h3>Retargeting</h3>
                <p>Gunakan hanya apabila ada sumber data yang layak dan kebenaran yang sesuai.</p>
              </section>
            </div>
          )}
          {step === 4 && current && ad && (
            <div className="ps-grid">
              <section>
                <h2>
                  <Megaphone />
                  Variasi iklan
                </h2>
                {techniques.map((t, i) => (
                  <button
                    className="ad-variation"
                    key={t}
                    aria-pressed={current.chosen === i}
                    onClick={() => choose(i)}
                  >
                    <b>{i + 1}</b>
                    <span>
                      {t}
                      <small>{current.plan.ads[i][2]}</small>
                    </span>
                  </button>
                ))}
                <h3>Pratonton teks</h3>
                <div className="ad-sample">{copyText(ad)}</div>
                <p>{cfg.target}</p>
                <CopyButton label="Salin teks iklan" text={copyText(ad)} />
              </section>
              <section>
                <h2>
                  <MousePointerClick />
                  {techniques[current.chosen]}
                </h2>
                {editable('ads', parts, ad)}
                <p>Gabungkan Hook dan Primary Text dalam Ads Manager. Semak butang CTA yang tersedia.</p>
                <CopyButton label="Salin Primary Text" text={ad.slice(0, 2).join('\n\n')} />
                <button
                  onClick={() => {
                    if (!current.image || window.confirm('Gantikan tetapan visual dengan teks terkini?'))
                      patch({ creative: artwork(ad), image: undefined });
                  }}
                >
                  Guna teks ini pada visual
                </button>
              </section>
            </div>
          )}
          {step === 5 && current && (
            <CreativePanel data={current} photo={photo} upload={upload} run={run} change={patch} />
          )}
          {step === 6 && current && (
            <Report
              d={current}
              edit={go}
              save={save}
              status={dirty ? 'Belum disimpan' : saved ? 'Disimpan dalam Ads Library' : 'Salinan baharu'}
              setMetrics={(metrics) => patch({ metrics })}
              clone={() => reset({ data: { ...current, metrics: defaultMetrics } })}
            />
          )}
          {step > 0 && step < 6 && (
            <div className="ps-bottom">
              {step > 1 || !current ? (
                <button onClick={() => go(step - 1)}>
                  <ArrowLeft />
                  Kembali
                </button>
              ) : null}
              <small>
                {step === 1 ? 'Penjanaan menggunakan kredit API.' : 'Semak cadangan sebelum digunakan.'}
              </small>
              {step === 1 && (
                <button className="ps-primary" onClick={plan}>
                  <Sparkles />
                  {current ? 'Jana semula pelan' : 'Jana pelan iklan'}
                </button>
              )}
              {current && (
                <button className="ps-primary" onClick={() => navigate(step + 1)}>
                  {steps[step + 1]}
                  <ArrowRight />
                </button>
              )}
            </div>
          )}
        </fieldset>
      </div>
    </main>
  );
}
