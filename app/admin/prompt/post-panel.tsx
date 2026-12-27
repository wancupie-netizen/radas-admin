import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MessagesSquare,
  RefreshCw,
  Sparkles,
  LoaderCircle,
  PenLine,
} from 'lucide-react';
import {
  choices,
  fillHook,
  guessNiche,
  initialOptions,
  matching,
  platforms,
  postsSchema,
  strictIssue,
  type Library,
  type Options,
  type Drafts,
  type Platform,
} from '../../../lib/posting';
import type { Product } from '../../../lib/prompt-studio';
import { CopyButton } from './copy-button';
import { LibraryButton, requestBook, Toggle, Filters } from './hook-library';

const titles = {
  mode: 'Pilihan hook',
  format: 'Penggunaan hook',
  language: 'Bahasa',
  style: 'Gaya penulisan',
  length: 'Panjang ayat',
};
type Props = {
  product: Product;
  script: string;
  url: string;
  language: Options['language'];
  busy: string;
  wait: (s: string) => void;
  drafts: Drafts;
  setDrafts: React.Dispatch<React.SetStateAction<Drafts>>;
  initial?: Options;
  leave: (summary: boolean, options: Options) => void;
};

export function PostPanel({
  product,
  script,
  url,
  language,
  busy,
  wait,
  drafts,
  setDrafts,
  leave,
  initial,
}: Props) {
  const [book, setBook] = useState<Library>();
  const [error, fail] = useState('');
  const [o, set] = useState<Options>(
    () =>
      initial ?? {
        ...initialOptions,
        language,
        niche: guessNiche(product),
      },
  );
  const [link, include] = useState(!!initial?.link);
  const [affiliate, setAffiliate] = useState(initial?.link || url);
  const [dirty, setDirty] = useState<Platform[]>([]);
  const [verifiedFor, verify] = useState('');
  const [reload, refresh] = useState(0);
  useEffect(() => {
    let ready = true;
    requestBook()
      .then((l) => {
        if (ready) setBook(l);
      })
      .catch((e) => {
        if (ready) fail(e.message);
      });
    return () => {
      ready = false;
    };
  }, [reload]);
  const hooks = matching(book?.hooks || [], o);
  const manual = o.mode === 'Manual';
  const current = manual ? hooks.find((h) => h.id === o.manual) : undefined;
  const opening = current ? fillHook(current, product, o.niche) : '';
  const identity = JSON.stringify([product, current?.id, opening]);
  const options = { ...o, verified: identity === verifiedFor, link: link ? affiliate.trim() : '' };
  const eligible = hooks.filter((h) => !strictIssue(h, product, options)).length;
  const issue =
    book && !manual && !eligible
      ? 'Tiada hook sesuai. Tukar teknik, kategori atau guna Flexible.'
      : manual && !current
        ? 'Pilih satu hook daripada koleksi.'
        : current
          ? strictIssue(current, product, options)
          : '';
  function change(partial: Partial<Options>) {
    if (
      'mode' in partial ||
      'format' in partial ||
      'manual' in partial ||
      'technique' in partial ||
      'niche' in partial
    )
      verify('');
    set({ ...o, ...partial });
  }
  function field(k: keyof typeof titles) {
    return (
      <label>
        {titles[k]}
        <select value={o[k]} onChange={(e) => change({ [k]: e.target.value })}>
          {choices[k].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
    );
  }
  async function generate(selected: Platform[]) {
    if (!book || busy) return;
    fail('');
    if (issue) return fail(issue);
    if (link && !options.link) return fail('Isi link affiliate atau matikan pilihan link.');
    const parsed = postsSchema.safeParse({
      action: 'posts',
      product,
      script,
      options,
      platforms: selected,
      version: book.version,
    });
    if (!parsed.success) return fail('Semak maklumat produk dan link HTTPS.');
    if (
      selected.some((p) => dirty.includes(p)) &&
      !window.confirm('Gantikan suntingan untuk ' + selected.join(', ') + '?')
    )
      return;
    wait(selected.length === 1 ? selected[0] : 'semua');
    try {
      const result = await requestBook(parsed.data);
      if (!result.posts) throw new Error('Tiada ayat diterima.');
      setDrafts((prev) => ({ ...prev, ...result.posts }));
      setDirty((prev) => prev.filter((x) => !selected.includes(x)));
      if (result.warning) fail(result.warning);
      else setBook({ version: result.version, hooks: result.hooks });
      requestAnimationFrame(() =>
        document.getElementById('post-' + selected[0])?.scrollIntoView({ block: 'nearest' }),
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait('');
    }
  }
  return (
    <fieldset disabled={!!busy} aria-busy={!!busy}>
      <div className="ps-grid">
        <section>
          <div className="ps-head">
            <h2>
              <PenLine />
              Ayat posting
            </h2>
            <LibraryButton
              update={(l) => {
                setBook(l);
                fail('');
              }}
              choose={(h) =>
                change({
                  mode: 'Manual',
                  manual: h.id,
                  niche: h.niche === 'Umum' ? o.niche : h.niche,
                  technique: h.technique,
                })
              }
            />
          </div>
          <p>
            {product.name} · {script ? 'Berdasarkan produk dan skrip video' : 'Berdasarkan fakta produk'}
          </p>
          <div className="ps-fields">
            <Filters value={o} change={(v) => change({ ...v, manual: '' })} />
            {field('mode')}
            {field('format')}
          </div>
          {manual ? (
            <label>
              Hook pilihan
              <select value={current?.id || ''} onChange={(e) => change({ manual: e.target.value })}>
                <option value="">Pilih hook…</option>
                {hooks.map((h) => (
                  <option value={h.id} key={h.id}>
                    {h.id.startsWith('U-') ? 'Sendiri' : h.id} · {h.text.slice(0, 64)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>
              {o.mode === 'Auto Smart'
                ? 'AI pilih hook yang sesuai, mengutamakan ayat yang jarang digunakan.'
                : 'Pilih satu hook secara rawak.'}{' '}
              {book ? eligible + ' hook boleh dipilih.' : 'Memuatkan koleksi…'}
            </p>
          )}
          {opening && <div className="post-preview">{opening}</div>}
          <p>
            {o.format === 'Strict'
              ? 'Kekalkan ayat dan emoji asal selepas ruang diisi. Bahasa pilihan digunakan untuk sambungan.'
              : 'AI sesuaikan pembukaan dengan produk dan platform tanpa menganggap dakwaan dalam hook sebagai fakta.'}
          </p>
          {current?.proof && o.format === 'Strict' && (
            <div className="ps-row">
              <Toggle
                label="Saya sahkan dakwaan dalam hook ini benar untuk produk ini."
                value={options.verified}
                change={(v) => verify(v ? identity : '')}
              />
            </div>
          )}
          {issue && <p className="ps-alert">{issue}</p>}
          <h3>Tetapan penulisan</h3>
          <div className="ps-fields">
            {field('style')}
            {field('length')}
            {field('language')}
            <div className="ps-row post-extras">
              <Toggle label="Emoji" value={o.emoji} change={(emoji) => change({ emoji })} />
              <Toggle label="Hashtag" value={o.tags} change={(tags) => change({ tags })} />
            </div>
          </div>
          <label>
            Ajakan bertindak (CTA)
            <input
              value={o.cta}
              maxLength={200}
              onChange={(e) => change({ cta: e.target.value })}
              placeholder="Biarkan kosong untuk cadangan AI"
            />
          </label>
          <Toggle label="Sertakan link affiliate" value={link} change={include} />
          {link && (
            <label>
              Link affiliate
              <input
                type="url"
                placeholder="https://…"
                value={affiliate}
                maxLength={3000}
                onChange={(e) => setAffiliate(e.target.value)}
              />
            </label>
          )}
          <label>
            Arahan tambahan
            <textarea
              rows={2}
              value={o.notes}
              maxLength={800}
              onChange={(e) => change({ notes: e.target.value })}
              placeholder="Contoh: Guna bahasa abang, fokus pada ruang dapur kecil."
            />
          </label>
          <div className="ps-row">
            <button
              className="ps-primary"
              disabled={!book || !!issue}
              onClick={() => generate([...platforms])}
            >
              {busy ? (
                <>
                  <LoaderCircle className="ps-spin" />
                  Menjana {busy}…
                </>
              ) : (
                <>
                  <Sparkles />
                  {Object.keys(drafts).length ? 'Jana semula semua' : 'Jana 3 posting'}
                </>
              )}
            </button>
            <button onClick={() => leave(false, options)}>
              <ArrowLeft />
              Kembali
            </button>
          </div>
          {error && (
            <div role="alert" className="ps-alert">
              {error}{' '}
              <button
                onClick={() => {
                  fail('');
                  refresh((n) => n + 1);
                }}
              >
                Muat semula koleksi
              </button>
            </div>
          )}
        </section>
        <section>
          <h2>
            <MessagesSquare />
            Draf posting
          </h2>
          <p>Buka Rumusan untuk menyimpan draf ke Log Produk. Semak dan salin sendiri.</p>
          {platforms.map((platform, i) => {
            const draft = drafts[platform];
            return (
              <div className="post-draft" key={platform} id={'post-' + platform}>
                <h3>{platform}</h3>
                {draft ? (
                  <>
                    <details>
                      <summary>Hook {draft.hookId.startsWith('U-') ? 'sendiri' : draft.hookId}</summary>
                      <p>{draft.template}</p>
                    </details>
                    <textarea
                      aria-label={'Draf ' + platform}
                      value={draft.text}
                      rows={6}
                      onChange={(e) => {
                        setDrafts({ ...drafts, [platform]: { ...draft, text: e.target.value } });
                        if (!dirty.includes(platform)) setDirty([...dirty, platform]);
                      }}
                    />
                    <small>{Array.from(draft.text).length} aksara</small>
                    <div className="ps-row">
                      <CopyButton label={'Salin ' + platform} text={draft.text} />
                      <button
                        disabled={!book || !!issue}
                        aria-label={'Jana semula ' + platform}
                        onClick={() => generate([platform])}
                      >
                        <RefreshCw />
                        {busy === platform ? 'Menjana…' : 'Jana semula'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p>
                    {
                      [
                        'Situasi harian dan manfaat produk dalam perenggan pendek.',
                        'Kapsyen ringkas yang sesuai dengan visual.',
                        'Gaya sembang dengan soalan untuk pembaca.',
                      ][i]
                    }
                  </p>
                )}
              </div>
            );
          })}
          <div className="ps-bottom">
            <button type="button" className="ps-primary" onClick={() => leave(true, options)}>
              Lihat rumusan <ArrowRight />
            </button>
          </div>
        </section>
      </div>
    </fieldset>
  );
}
