import { useRef, useState } from 'react';
import { Archive, X, Search } from 'lucide-react';
import { niches } from '../../../lib/posting';
import type { LogList, LogRow } from '../../../lib/product-log';
import type { Campaign } from '../../../lib/ads';
import { request } from './client';

export type Stored = { row: LogRow; data: Campaign };
const date = new Intl.DateTimeFormat('ms-MY', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kuala_Lumpur',
});
export function AdsLibrary({ open }: { open: (value: Stored, copy: boolean) => boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<LogList>();
  const [q, search] = useState('');
  const [category, filter] = useState('');
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function load(page = 1) {
    const params = new URLSearchParams({ q, category, page: String(page) });
    setList(await request<LogList>('ads/library?' + params));
  }
  function get(row: LogRow, copy: boolean) {
    void run(async () => {
      const value = await request<Stored>('ads/library?id=' + row.id);
      if (open(value, copy)) dialog.current?.close();
    });
  }
  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialog.current?.showModal();
          void run(() => load());
        }}
      >
        <Archive />
        Ads Library
      </button>
      <dialog ref={dialog} className="post-dialog ps-log" aria-label="Ads Library">
        <fieldset disabled={busy}>
          <div className="ps-head">
            <h2>
              <Archive />
              Ads Library
            </h2>
            <button aria-label="Tutup arkib" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => load());
            }}
          >
            <div className="ps-fields">
              <label>
                Cari produk
                <input value={q} maxLength={800} onChange={(e) => search(e.target.value)} />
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
            </div>
            <button>
              <Search />
              Cari
            </button>
          </form>
          <p role="status">
            {busy ? 'Memuatkan…' : list ? list.matched + ' daripada ' + list.total + ' kempen' : ''}
          </p>
          {error && (
            <p role="alert" className="ps-alert">
              {error}
            </p>
          )}
          {list?.rows.map((r) => (
            <article key={r.id} className="post-entry ps-log-row">
              <div>
                <strong>{r.name}</strong>
                <p>
                  {r.niche} · {date.format(r.updated)}
                </p>
              </div>
              <div className="ps-row">
                <button onClick={() => get(r, false)}>Buka</button>
                <button onClick={() => get(r, true)}>Salin kempen</button>
                <button
                  className="post-delete"
                  onClick={() => {
                    if (
                      window.confirm('Padam kempen ' + r.name + ' bersama visual dan rekod prestasinya?')
                    )
                      void run(async () => {
                        await request('ads/library', { action: 'delete', id: r.id, version: r.version });
                        await load(list.page);
                      });
                  }}
                >
                  Padam
                </button>
              </div>
            </article>
          ))}
          {list && list.pages > 1 && (
            <div className="ps-head">
              <button disabled={list.page === 1} onClick={() => run(() => load(list.page - 1))}>
                Sebelum
              </button>
              <small>
                {list.page} / {list.pages}
              </small>
              <button disabled={list.page === list.pages} onClick={() => run(() => load(list.page + 1))}>
                Seterusnya
              </button>
            </div>
          )}
        </fieldset>
      </dialog>
    </>
  );
}
