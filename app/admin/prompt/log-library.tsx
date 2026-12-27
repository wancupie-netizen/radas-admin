import { useEffect, useRef, useState } from 'react';
import { Archive, ArrowLeft, ChevronLeft, ChevronRight, CopyPlus, X } from 'lucide-react';
import { niches } from '../../../lib/posting';
import {
  toSummary,
  type LogList,
  type LogEntry,
  type LogRow,
  type Query,
  type Snapshot,
} from '../../../lib/product-log';
import { logRequest } from './log-client';
import { Summary } from './summary';

const date = new Intl.DateTimeFormat('ms-MY', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kuala_Lumpur',
});
const empty: Query = { q: '', category: '', sort: 'new', page: 1 };
export function LogLibrary({
  disabled,
  reuse,
}: {
  disabled: boolean;
  reuse: (data: Snapshot) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const [filters, set] = useState<Query>(empty);
  const [list, show] = useState<LogList>();
  const [entry, view] = useState<LogEntry>();
  const [error, fail] = useState('');
  const [busy, wait] = useState(false);
  const [loading, load] = useState(false);
  function filter(changes: Partial<Query>) {
    set((current) => ({ ...current, page: 1, ...changes }));
    load(true);
    fail('');
  }
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        const params = new URLSearchParams({ ...filters, page: String(filters.page) });
        try {
          const data = await logRequest<LogList>(
            '?' + params,
            undefined,
            AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
          );
          if (!controller.signal.aborted) show(data);
        } catch (e) {
          if (!controller.signal.aborted) fail((e as Error).message);
        } finally {
          if (!controller.signal.aborted) load(false);
        }
      },
      filters.q ? 220 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, open]);
  async function handle(row: LogRow, remove = false) {
    if (
      remove &&
      !window.confirm(
        'Padam log “' +
          row.name +
          '” bertarikh ' +
          date.format(row.created) +
          '? Tindakan ini tidak boleh dibatalkan.',
      )
    )
      return;
    wait(true);
    fail('');
    try {
      if (remove) {
        await logRequest('', { action: 'delete', id: row.id, version: row.version });
        view(undefined);
        filter({ page: list?.page || 1 });
      } else {
        const data = await logRequest<LogEntry>('?id=' + row.id);
        view(data);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
      ref.current?.scrollTo({ top: 0 });
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen(true);
          view(undefined);
          show(undefined);
          filter(empty);
          ref.current?.showModal();
        }}
      >
        <Archive />
        Log Produk
      </button>
      <dialog
        className="post-dialog ps-log"
        aria-label="Log Produk"
        ref={ref}
        onClose={() => setOpen(false)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <fieldset disabled={busy}>
          <div className="ps-head">
            <h2>
              <Archive />
              Log Produk
            </h2>
            <button type="button" aria-label="Tutup log" onClick={() => ref.current?.close()}>
              <X />
            </button>
          </div>
          {error && (
            <div role="alert" className="ps-alert">
              {error}{' '}
              <button
                onClick={() => {
                  view(undefined);
                  filter({ page: filters.page });
                }}
              >
                Muat semula
              </button>
            </div>
          )}
          {busy && <p role="status">Memproses rekod…</p>}
          {entry ? (
            <div>
              <div className="ps-head ps-log-actions">
                <button
                  onClick={() => {
                    view(undefined);
                    fail('');
                  }}
                >
                  <ArrowLeft />
                  Senarai
                </button>
                <button
                  className="ps-primary"
                  onClick={() => {
                    ref.current?.close();
                    reuse(entry.data);
                  }}
                >
                  <CopyPlus />
                  Guna semula produk
                </button>
              </div>
              <Summary data={toSummary(entry.data)}>
                <p>
                  {entry.row.niche} · {date.format(entry.row.created)}
                </p>
                <p>Guna semula untuk menyunting salinan. Rekod asal kekal.</p>
              </Summary>
              <div className="ps-bottom">
                <button className="post-delete" onClick={() => handle(entry.row, true)}>
                  Padam log
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="ps-fields">
                <label className="ps-wide">
                  Cari produk
                  <input
                    type="search"
                    maxLength={800}
                    placeholder="Taip nama produk…"
                    value={filters.q}
                    onChange={(e) => filter({ q: e.target.value })}
                  />
                </label>
                <label>
                  Kategori produk
                  <select
                    value={filters.category}
                    onChange={(e) => filter({ category: e.target.value as Query['category'] })}
                  >
                    <option value="">Semua kategori</option>
                    {niches.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Susunan
                  <select
                    value={filters.sort}
                    onChange={(e) => filter({ sort: e.target.value as Query['sort'] })}
                  >
                    <option value="new">Terbaru dahulu</option>
                    <option value="old">Terlama dahulu</option>
                  </select>
                </label>
              </div>
              {loading ? (
                <p role="status">Memuatkan log…</p>
              ) : (
                list &&
                !error && (
                  <>
                    <p role="status">
                      {list.matched} daripada {list.total} rekod
                    </p>
                    {list.total === 0 ? (
                      <p>Belum ada log. Buka Rumusan untuk menyimpan hasil pertama.</p>
                    ) : (
                      !list.matched && <p>Tiada padanan. Cuba nama atau kategori lain.</p>
                    )}
                    {list.rows.map((row) => (
                      <article className="post-entry ps-log-row" key={row.id}>
                        <div>
                          <strong>{row.name}</strong>
                          <p>
                            {row.niche} · {date.format(row.created)}
                          </p>
                          {row.updated !== row.created && (
                            <small>Dikemas kini {date.format(row.updated)}</small>
                          )}
                        </div>
                        <div className="ps-row">
                          <button onClick={() => handle(row)}>Lihat</button>
                          <button className="post-delete" onClick={() => handle(row, true)}>
                            Padam
                          </button>
                        </div>
                      </article>
                    ))}
                    {list.pages > 1 && (
                      <div className="ps-head">
                        <button
                          aria-label="Halaman sebelum"
                          disabled={list.page === 1}
                          onClick={() => filter({ page: list.page - 1 })}
                        >
                          <ChevronLeft />
                        </button>
                        <small>
                          {list.page} / {list.pages}
                        </small>
                        <button
                          aria-label="Halaman selepas"
                          disabled={list.page === list.pages}
                          onClick={() => filter({ page: list.page + 1 })}
                        >
                          <ChevronRight />
                        </button>
                      </div>
                    )}
                  </>
                )
              )}
            </>
          )}
        </fieldset>
      </dialog>
    </>
  );
}
