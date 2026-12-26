import { useRef, useState } from 'react';
import { LibraryBig, X, Plus } from 'lucide-react';
import {
  hookFields,
  niches,
  techniques,
  type Library,
  type Edit,
  type Hook,
  type HookFields,
  type PostInput,
  type Drafts,
} from '../../../lib/posting';

export async function requestBook(body?: Edit | PostInput) {
  const res = await fetch('/admin/api/prompt/posts', {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    signal: AbortSignal.timeout(65000),
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  }).catch(() => null);
  const data = (await res?.json().catch(() => null)) as
    (Library & { error?: string; posts?: Drafts; warning?: string }) | null;
  if (!res?.ok || !data)
    throw new Error(data?.error || 'Sambungan terganggu. Semak sesi log masuk dan muat semula koleksi.');
  return data;
}

export function Toggle({
  label,
  value,
  change,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="post-check">
      <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  );
}
export function Filters({
  value,
  change,
}: {
  value: Pick<HookFields, 'niche' | 'technique'>;
  change: (v: Partial<HookFields>) => void;
}) {
  return (
    <>
      <label>
        Kategori produk
        <select
          value={value.niche}
          onChange={(e) => change({ niche: e.target.value as HookFields['niche'] })}
        >
          {niches.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label>
        Teknik hook
        <select value={value.technique} onChange={(e) => change({ technique: Number(e.target.value) })}>
          {techniques.map((n, i) => (
            <option value={i} key={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

const empty: HookFields = { text: '', active: true, proof: false, technique: 1, niche: 'Umum' };
const dateFormat = new Intl.DateTimeFormat('ms-MY', {
  dateStyle: 'medium',
  timeZone: 'Asia/Kuala_Lumpur',
});
export function LibraryButton({
  disabled,
  choose,
  update,
}: {
  disabled?: boolean;
  choose?: (h: Hook) => void;
  update?: (l: Library) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [lib, setLib] = useState<Library>();
  const [query, search] = useState('');
  const [category, filter] = useState('');
  const [tech, technique] = useState(0);
  const [item, edit] = useState<HookFields & { id?: string }>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const shown =
    lib?.hooks.filter(
      (h) =>
        (!tech || tech === h.technique) &&
        (!category || category === h.niche) &&
        (h.id + ' ' + h.text).toLowerCase().includes(query.toLowerCase().trim()),
    ) || [];
  async function load(data?: Edit) {
    wait(true);
    fail('');
    try {
      const result = await requestBook(data);
      setLib(result);
      update?.(result);
      edit(undefined);
      if (data?.action === 'save' && !data.id) {
        search('');
        filter('');
        technique(0);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function start(h?: Hook) {
    fail('');
    edit(h || empty);
    if (ref.current) ref.current.scrollTop = 0;
  }
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          ref.current?.showModal();
          edit(undefined);
          setLib(undefined);
          void load();
        }}
      >
        <LibraryBig />
        Hook Library
      </button>
      <dialog
        className="post-dialog"
        ref={ref}
        aria-label="Hook Library"
        onClose={() => setLib(undefined)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <fieldset disabled={busy}>
          <div className="ps-head">
            <h2>
              <LibraryBig />
              {item ? (item.id ? 'Edit hook' : 'Tambah hook') : 'Hook Library'}
            </h2>
            <button aria-label="Tutup koleksi" onClick={() => ref.current?.close()}>
              <X />
            </button>
          </div>
          {busy && <p role="status">Memproses koleksi…</p>}
          {error && (
            <div className="ps-alert" role="alert">
              {error} <button onClick={() => void load()}>Muat semula</button>
            </div>
          )}
          {lib &&
            (item ? (
              <div className="ps-fields">
                <label className="ps-wide">
                  Ayat hook
                  <textarea
                    rows={4}
                    maxLength={320}
                    value={item.text}
                    onChange={(e) => edit({ ...item, text: e.target.value })}
                  />
                  <small>
                    Ruang automatik [produk], [harga], [masalah], [kategori], [sasaran], [makanan] atau
                    [jenis makanan].
                  </small>
                </label>
                <Filters value={item} change={(v) => edit({ ...item, ...v })} />
                <Toggle
                  label="Aktif"
                  value={item.active}
                  change={(active) => edit({ ...item, active })}
                />
                <Toggle
                  label="Perlu sahkan dakwaan"
                  value={item.proof}
                  change={(proof) => edit({ ...item, proof })}
                />
                <small className="ps-wide">
                  Tandakan jika ayat menyebut pengalaman sendiri, hasil, harga promosi, populariti atau
                  stok.
                </small>
                <div className="ps-row ps-wide">
                  <button
                    onClick={() => {
                      edit(undefined);
                      fail('');
                    }}
                  >
                    Batal
                  </button>
                  <button
                    className="ps-primary"
                    onClick={() => {
                      const parsed = hookFields.safeParse(item);
                      if (!parsed.success)
                        return fail(
                          'Isi ayat tanpa link atau hashtag, semak ruang automatik dan pilih satu teknik.',
                        );
                      void load({
                        action: 'save',
                        values: parsed.data,
                        id: item.id,
                        version: lib.version,
                      });
                    }}
                  >
                    Simpan hook
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="ps-fields">
                  <label className="ps-wide">
                    Cari hook
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                      placeholder="Cari ayat atau ID…"
                    />
                  </label>
                  <label>
                    Kategori
                    <select value={category} onChange={(e) => filter(e.target.value)}>
                      <option value="">Semua kategori</option>
                      {niches.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Teknik
                    <select value={tech} onChange={(e) => technique(Number(e.target.value))}>
                      {techniques.map((n, i) => (
                        <option key={n} value={i}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="ps-head">
                  <small>
                    {shown.length} daripada {lib.hooks.length} hook
                  </small>
                  <button onClick={() => start()} className="ps-primary">
                    <Plus />
                    Tambah hook
                  </button>
                </div>
                {shown.map((h) => (
                  <article className="post-entry" key={h.id}>
                    <small>
                      {h.id.startsWith('U-') ? 'Sendiri' : h.id} · {h.niche} · {techniques[h.technique]}
                      {h.proof ? ' · Perlu pengesahan' : ''}
                      {!h.active ? ' · Tidak aktif' : ''}
                    </small>
                    <div>{h.text}</div>
                    <small>
                      {h.uses} kali digunakan
                      {h.last ? ' · Terakhir ' + dateFormat.format(h.last) : ''}
                    </small>
                    <div className="ps-row">
                      {choose && h.active && (
                        <button
                          className="ps-primary"
                          onClick={() => {
                            choose(h);
                            ref.current?.close();
                          }}
                        >
                          Pilih
                        </button>
                      )}
                      <button onClick={() => start(h)}>Edit</button>
                      <button
                        onClick={() =>
                          void load({
                            action: 'save',
                            version: lib.version,
                            id: h.id,
                            values: hookFields.parse({ ...h, active: !h.active }),
                          })
                        }
                      >
                        {h.active ? 'Nyahaktif' : 'Aktifkan'}
                      </button>
                      <button
                        className="post-delete"
                        onClick={() => {
                          if (window.confirm('Padam hook ini daripada koleksi?'))
                            void load({ action: 'delete', id: h.id, version: lib.version });
                        }}
                      >
                        Padam
                      </button>
                    </div>
                  </article>
                ))}
              </>
            ))}
        </fieldset>
      </dialog>
    </>
  );
}
