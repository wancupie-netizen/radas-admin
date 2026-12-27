'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clapperboard,
  ImagePlus,
  Link2,
  LoaderCircle,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  defaults,
  options,
  settingsSchema,
  timeRange,
  type Product,
  type Script,
  type Settings,
  type StudioRequest,
} from '../../../lib/prompt-studio';
import type { Drafts, Options } from '../../../lib/posting';
import { toSummary, type Snapshot } from '../../../lib/product-log';
import { LogLibrary } from './log-library';
import { useLogSave } from './log-client';
import { fields, labels } from '../../../lib/prompt-summary';
import { Summary } from './summary';
import { CopyButton } from './copy-button';
import { LibraryButton } from './hook-library';
import { PostPanel } from './post-panel';
import { prepareImage } from './image';

const steps = ['Sumber', 'Semakan', 'Skrip', 'Prompt', 'Posting', 'Rumusan'];
const keys = <T extends object>(obj: T) => Object.keys(obj) as Array<keyof T>;
const replaceLine = (lines: string[], i: number, value: string) =>
  lines.map((x, j) => (i === j ? value : x));

export default function Studio() {
  const [session, start] = useState<{ version: number; initial?: Snapshot }>({ version: 0 });
  function reset(initial?: Snapshot) {
    start((prev) => ({ version: prev.version + 1, initial }));
    window.scrollTo({ top: 0 });
  }
  return <Editor key={session.version} initial={session.initial} reset={reset} />;
}

function Editor({ reset, initial }: { reset: (data?: Snapshot) => void; initial?: Snapshot }) {
  const log = useLogSave(initial);
  const [url, setUrl] = useState(initial?.source ?? '');
  const [images, setImages] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [settings, setSettings] = useState<Settings>(initial?.settings ?? defaults);
  const [product, setProduct] = useState<Product | undefined>(initial?.product);
  const [script, setScript] = useState<Script | undefined>(initial?.script);
  const [selected, select] = useState(initial?.selected ?? 0);
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  const [warning, warn] = useState('');
  const [error, setError] = useState('');
  const [setup, setSetup] = useState<string>();
  function fail(message: string, code?: string) {
    setError(message);
    setSetup(code);
  }
  const [busy, wait] = useState('');
  const [step, setStep] = useState(initial ? 5 : 0);
  const [postFrom, setPostFrom] = useState<1 | 3 | undefined>(initial?.postFrom);
  const [drafts, setDrafts] = useState<Drafts>(initial?.drafts ?? {});
  const [posting, setPosting] = useState<Options | undefined>(initial?.posting);
  const [reviewing, setReviewing] = useState(!!initial);
  const done = (i: number) => {
    if (i >= step) return false;
    if (i === 2) return !!script;
    if (i === 3) return !!prompt.trim();
    if (i === 4) return Object.values(drafts).some((draft) => draft.text.trim());
    return true;
  };
  const silent = settings.audio === 'Senyap';
  const hook = script?.hooks[selected] || '';
  const spoken = script ? [hook, script.body].join('\n') : '';
  const words = spoken.trim().split(/\s+/).length;
  const source = url.trim() || notes.trim() || images.length;
  const actions = ['Analisis produk', 'Jana skrip', 'Bina prompt', 'Jana semula prompt'];

  function restart() {
    if (window.confirm('Kosongkan semua input dan hasil sesi ini?')) {
      reset();
      window.scrollTo({ top: 0 });
    }
  }

  function snapshot(options = posting): Snapshot | undefined {
    if (!product || !postFrom || !options) return;
    return {
      product,
      source: url.trim(),
      settings,
      script,
      selected,
      prompt,
      drafts,
      posting: { ...options, verified: false },
      postFrom,
    };
  }
  const summary = step === 5 ? snapshot() : undefined;
  function go(n: number, target?: string, nextOptions?: Options) {
    if (n === 5) {
      const result = snapshot(nextOptions);
      if (!result) return;
      setReviewing(true);
      void log.save(result);
    }
    setStep(n);
    if (target)
      requestAnimationFrame(() => {
        document.getElementById(target)?.scrollIntoView({ block: 'start' });
      });
    fail('');
    window.scrollTo({ top: 0 });
  }

  async function upload(files: File[]) {
    if (!files.length) return;
    if (images.length + files.length > 2)
      return fail('Maksimum dua gambar. Buang satu untuk menggantikannya.');
    wait('Memproses gambar');
    fail('');
    try {
      const next = await Promise.all(files.map(prepareImage));
      setImages([...images, ...next]);
    } catch (e) {
      fail(
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : 'Gambar tidak dapat dibaca.',
      );
    } finally {
      wait('');
    }
  }

  async function run(input: StudioRequest) {
    fail('');
    wait(
      input.task === 'hooks'
        ? 'Menjana hook'
        : ['Menganalisis produk', 'Menulis skrip', 'Membina prompt', 'Membina prompt'][step],
    );
    try {
      const res = await fetch('/admin/api/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(65000),
      });
      const data = (await res.json()) as {
        error?: string;
        code?: string;
        product: Product;
        warning: string;
        hooks: string[];
        body: string;
        shots: string[];
        prompt: string;
      };
      if (!res.ok || data.error)
        return fail(data.error || 'Permintaan gagal. Cuba lagi.', data.code);
      switch (input.task) {
        case 'analyze':
          setPostFrom(undefined);
          setReviewing(false);
          setDrafts({});
          setPosting(undefined);
          log.clear();
          setScript(undefined);
          setPrompt('');
          select(0);
          setProduct(data.product);
          warn(data.warning);
          go(1);
          break;
        case 'script':
          setScript({ hooks: data.hooks, body: data.body, shots: data.shots });
          select(0);
          go(2);
          break;
        case 'hooks':
          if (script) setScript({ ...script, hooks: data.hooks });
          select(0);
          break;
        case 'prompt':
          setPrompt(data.prompt);
          go(3);
          break;
      }
    } catch {
      fail('Sambungan terganggu. Cuba lagi atau semak sesi log masuk.');
    } finally {
      wait('');
    }
  }

  function openPosts(from: 1 | 3) {
    if (!product?.name.trim() || !(product.facts.trim() || product.appearance.trim()))
      return fail('Isi nama produk dan sekurang-kurangnya satu ciri atau rupa produk.');
    setPostFrom(from);
    go(4);
  }

  function advance() {
    if (step === 0) {
      if (!source) return fail('Masukkan link, gambar atau butiran produk.');
      if (url.trim() && !/^https:\/\/\S+$/i.test(url.trim()))
        return fail('Gunakan link penuh bermula dengan https://');
      return run({ task: 'analyze', url, notes, images });
    }
    if (!product) return;
    if (!product.name.trim() || !(product.facts.trim() || product.appearance.trim()))
      return fail('Isi nama produk dan sekurang-kurangnya satu ciri atau rupa produk.');
    if (!settingsSchema.safeParse(settings).success)
      return fail('Terangkan pilihan Custom dalam arahan tambahan.');
    if (step === 1) return run({ task: 'script', product, settings });
    if (!script || !hook.trim() || !script.body.trim() || script.shots.some((x) => !x.trim()))
      return fail('Lengkapkan hook, skrip dan setiap babak dahulu.');
    return run({ task: 'prompt', product, settings, hook, body: script.body, shots: script.shots });
  }

  const settingsPanel = (
    <section id="ps-settings">
      <h2>
        <SlidersHorizontal />
        Tetapan video
      </h2>
      <div className="ps-fields">
        {keys(labels).map((k) =>
          k === 'duration' ? (
            <div className="ps-wide" key={k}>
              <span>Durasi</span>
              <div className="ps-choices">
                {['10', '15', '30', '60'].map((v) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={settings.duration === v}
                    onClick={() =>
                      setSettings({ ...settings, duration: v as Settings['duration'] })
                    }
                  >
                    {v}s
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <label key={k}>
              {labels[k]}
              <select
                value={settings[k]}
                onChange={(e) => setSettings({ ...settings, [k]: e.target.value })}
              >
                {options[k].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          ),
        )}
        <label className="ps-wide">
          Arahan tambahan
          <textarea
            rows={2}
            placeholder="Contoh: Dalam dapur putih, cahaya pagi. Fokus pada tangan dan produk."
            value={settings.notes}
            maxLength={1000}
            onChange={(e) => setSettings({ ...settings, notes: e.target.value })}
          />
        </label>
      </div>
    </section>
  );

  function productField(k: keyof Product) {
    if (!product) return null;
    const props = {
      value: product[k],
      maxLength: 800,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setProduct({ ...product, [k]: e.target.value }),
    };
    return (
      <label key={k}>
        {fields[k]}
        {k === 'name' || k === 'price' ? <input {...props} /> : <textarea rows={2} {...props} />}
      </label>
    );
  }

  return (
    <main className="ps">
      <div className="ps-wrap">
        <div className="ps-head">
          <div>
            <h1>AI Prompt Studio</h1>
            <p>Sediakan skrip, prompt NexaBot dan ayat posting.</p>
          </div>
          <div className="ps-row">
            {step === 0 && (
              <>
                <LibraryButton disabled={!!busy} />
                <LogLibrary
                  disabled={!!busy}
                  reuse={(data) => {
                    if (
                      !source ||
                      window.confirm('Ganti input semasa dengan salinan daripada log?')
                    )
                      reset(data);
                  }}
                />
              </>
            )}
            {reviewing && step > 0 && step < 4 && (
              <button type="button" className="ps-primary" disabled={!!busy} onClick={() => go(5)}>
                Kembali ke rumusan <ArrowRight />
              </button>
            )}
            {step !== 5 && Boolean(source || step) && (
              <button type="button" disabled={!!busy} onClick={restart}>
                <RotateCcw />
                Mula semula
              </button>
            )}
          </div>
        </div>
        <ol>
          {steps.map((s, i) => (
            <li
              key={s}
              aria-current={i === step ? 'step' : undefined}
              className={done(i) ? 'done' : ''}
            >
              <b>{done(i) ? <Check /> : i + 1}</b>
              {s}
            </li>
          ))}
        </ol>
        <fieldset hidden={step >= 4} disabled={!!busy} aria-busy={!!busy}>
          <div className="ps-grid">
            {step === 0 && (
              <section>
                <h2>
                  <PackageOpen />
                  Sumber produk
                </h2>
                <label>
                  Link affiliate atau laman produk
                  <div className="ps-url">
                    <Link2 />
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://s.shopee.com.my/…"
                      maxLength={3000}
                    />
                  </div>
                </label>
                <p>
                  Jika kedai menyembunyikan harga atau ciri produk, tambah tangkap layar atau nota
                  di bawah.
                </p>
                <div className="ps-images">
                  {images.map((src, i) => (
                    <div className="ps-image" key={i}>
                      <div
                        role="img"
                        aria-label={'Gambar ' + (i + 1)}
                        style={{ backgroundImage: 'url(' + src + ')' }}
                      />
                      <button
                        type="button"
                        aria-label={'Buang gambar ' + (i + 1)}
                        onClick={() => setImages(images.filter((_, j) => j !== i))}
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                  {images.length < 2 && (
                    <label className="ps-upload">
                      <ImagePlus />
                      <strong>
                        {images.length ? 'Tambah gambar' : 'Gambar produk atau tangkap layar'}
                      </strong>
                      <small>JPG, PNG, WebP · Maks. 2 × 12 MB</small>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) => {
                          upload(Array.from(e.target.files || []));
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <label>
                  Butiran produk
                  <textarea
                    rows={5}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={4000}
                    placeholder="Contoh: Kipas meja RM45, boleh dilipat rata, tiga kelajuan dan cas USB-C."
                  />
                </label>
                <p>
                  Mana-mana satu sumber memadai. Kandungan dihantar kepada AI untuk dianalisis.
                  Elakkan data peribadi.
                </p>
              </section>
            )}
            {step === 1 && product && (
              <section id="ps-product">
                <h2>
                  <PackageOpen />
                  Semak fakta produk
                </h2>
                {warning && <p className="ps-alert">{warning}</p>}
                <p>Betulkan harga, varian dan ciri sebelum menjana skrip.</p>
                <div className="ps-fields">{keys(fields).slice(0, 2).map(productField)}</div>
                {productField('appearance')}
                {productField('facts')}
                <h3>Cadangan AI</h3>
                <div className="ps-fields">{keys(fields).slice(4).map(productField)}</div>
              </section>
            )}
            {step < 2 && settingsPanel}
            {step === 2 && product && script && (
              <>
                <section id="ps-script">
                  <h2>
                    <Sparkles />
                    {silent ? 'Pembukaan visual' : 'Pilih hook'}
                  </h2>
                  {script.hooks.map((v, i) => (
                    <label className="ps-hook" key={i}>
                      <input
                        type="radio"
                        name="hook"
                        aria-label={'Pilih hook ' + (i + 1)}
                        checked={i === selected}
                        onChange={() => select(i)}
                      />
                      <textarea
                        rows={2}
                        aria-label={'Hook ' + (i + 1)}
                        maxLength={800}
                        value={v}
                        onFocus={() => select(i)}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            hooks: replaceLine(script.hooks, i, e.target.value),
                          })
                        }
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() => run({ task: 'hooks', product, settings, body: script.body })}
                  >
                    <RefreshCw />
                    Jana semula hook
                  </button>
                  <label>
                    {silent ? 'Aksi seterusnya' : 'Sambungan skrip'}
                    <textarea
                      rows={6}
                      value={script.body}
                      maxLength={2000}
                      onChange={(e) => setScript({ ...script, body: e.target.value })}
                    />
                  </label>
                  {!silent && (
                    <p className={words > Number(settings.duration) * 2.4 ? 'ps-alert' : ''}>
                      {words} perkataan termasuk hook · {settings.duration}s
                      {words > Number(settings.duration) * 2.4 &&
                        ' · Cuba pendekkan skrip untuk sebutan natural.'}
                    </p>
                  )}
                  <CopyButton text={spoken} label="Salin skrip" />
                </section>
                <section id="ps-shots">
                  <h2>
                    <Clapperboard />
                    Storyboard
                  </h2>
                  <p>
                    {product.name} · {settings.model} · {settings.ratio} · {settings.audio}
                  </p>
                  {script.shots.map((v, i) => (
                    <label key={i}>
                      {timeRange(settings.duration, i, script.shots.length)}
                      <textarea
                        rows={3}
                        value={v}
                        maxLength={800}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            shots: replaceLine(script.shots, i, e.target.value),
                          })
                        }
                      />
                    </label>
                  ))}
                  <button type="button" onClick={() => run({ task: 'script', product, settings })}>
                    <RefreshCw />
                    Jana semula skrip dan babak
                  </button>
                </section>
              </>
            )}
            {step === 3 && (
              <section className="ps-wide" id="ps-prompt">
                <div className="ps-head">
                  <h2>
                    <Clapperboard />
                    Prompt untuk {settings.model}
                  </h2>
                  <CopyButton text={prompt} label="Salin prompt" />
                </div>
                <p>
                  {product?.name} · {settings.duration}s · {settings.ratio} · {settings.audio}
                </p>
                <textarea
                  aria-label="Prompt video"
                  className="ps-output"
                  rows={20}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
                <p>
                  Salin prompt ke NexaBot dan lampirkan gambar rujukan produk di sana. Jana semula
                  prompt akan menggantikan suntingan prompt sahaja.
                </p>
                <div className="ps-row">
                  <CopyButton text={spoken} label="Salin skrip" />
                  <CopyButton text={prompt} label="Salin prompt" />
                </div>
              </section>
            )}
          </div>
          {error && (
            <p className="ps-alert" role="alert">
              {error}
              {setup === 'openai_setup' && (
                <>
                  {' '}
                  <a
                    href="https://vercel.com/biscotto-malaysia/radas-admin/settings/environment-variables?create=1&key=OPENAI_API_KEY&envs=preview&type=secret"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Tetapkan Secret di Vercel ↗
                  </a>
                </>
              )}
              {setup === 'gateway_verification' && (
                <>
                  {' '}
                  <a
                    href="https://vercel.com/biscotto-malaysia/~/ai-gateway"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Semak AI Gateway di Vercel ↗
                  </a>
                </>
              )}
            </p>
          )}
          <div className="ps-bottom">
            {step > 0 && (
              <button type="button" onClick={() => go(step - 1)}>
                <ArrowLeft />
                Kembali
              </button>
            )}
            <small>
              Buka Rumusan untuk simpan teks dan pautan ke Log Produk. Gambar tidak disimpan.
            </small>
            {step === 1 && (
              <button type="button" onClick={() => openPosts(1)}>
                Terus ke posting
              </button>
            )}
            <button
              type="button"
              className={step === 3 ? '' : 'ps-primary'}
              onClick={advance}
              aria-live="polite"
            >
              {busy ? (
                <>
                  <LoaderCircle className="ps-spin" />
                  {busy}…
                </>
              ) : (
                <>
                  {step === 3 ? <RefreshCw /> : <Sparkles />}
                  {actions[step]}
                  {step < 3 && <ArrowRight />}
                </>
              )}
            </button>
            {step === 3 && (
              <button type="button" className="ps-primary" onClick={() => openPosts(3)}>
                Ayat posting <ArrowRight />
              </button>
            )}
          </div>
        </fieldset>
        {summary && (
          <Summary
            data={toSummary(summary)}
            edit={go}
            restart={restart}
            saving={log.status === 'saving'}
          >
            {log.status === 'failed' || log.status === 'conflict' ? (
              <div className="ps-alert" role="alert">
                Belum disimpan. {log.message}
                <button onClick={() => void log.save(summary, log.status === 'conflict')}>
                  {log.status === 'conflict' ? 'Simpan sebagai log baharu' : 'Cuba simpan semula'}
                </button>
              </div>
            ) : (
              <p role="status" className="ps-log-status">
                {log.status === 'copy'
                  ? 'Salinan daripada log. Sunting dan kembali ke Rumusan untuk simpan rekod baharu.'
                  : log.status === 'saving'
                    ? 'Menyimpan ke Log Produk…'
                    : 'Disimpan dalam Log Produk'}
              </p>
            )}
          </Summary>
        )}
        {product && postFrom && (
          <div hidden={step !== 4}>
            <PostPanel
              product={product}
              url={url.trim()}
              language={settings.language}
              script={postFrom === 3 ? spoken : ''}
              drafts={drafts}
              setDrafts={setDrafts}
              initial={posting}
              leave={(review, options) => {
                setPosting(options);
                go(review ? 5 : postFrom, undefined, options);
              }}
              busy={busy}
              wait={wait}
            />
          </div>
        )}
      </div>
    </main>
  );
}
