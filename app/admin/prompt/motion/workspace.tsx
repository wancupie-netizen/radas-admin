'use client';
import Director from './director';
import { useEffect, useState, useRef } from 'react';
import {
  styles,
  storyboard,
  makeProject,
  type Draft,
  type Style,
} from './project';
import {
  brands,
  stages,
  draft,
  type Project,
  type Entry,
  type Library,
} from './library';
const pendingKey = 'radas.motion.recovery12b';
async function request<T>(body?: unknown, query = ''): Promise<T> {
  const response = await fetch('/admin/api/motion' + query, {
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw Error(data.error || 'Gagal menyimpan.');
  return data;
}
const date = (ms: number) =>
  new Date(ms).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur' });
export default function Workspace() {
  const changeId = useRef(0);
  const [rows, setRows] = useState<Entry[]>([]),
    [categories, setCategories] = useState<string[]>([]),
    [id, pick] = useState(''),
    [index, go] = useState(0);
  const [dirty, mark] = useState(''),
    [saving, busy] = useState(false),
    [ready, enable] = useState(false),
    [error, warn] = useState(''),
    [problem, stop] = useState('');
  const [query, search] = useState(''),
    [brand, filter] = useState(''),
    [stage, limit] = useState(''),
    [legacy, old] = useState<Project[]>([]);
  const entry = rows.find((x) => x.data.id === id),
    current = entry?.data;
  const choices = Array.from(
    new Set([...brands, ...categories, ...rows.map((x) => x.data.brand)]),
  );
  const visible = rows.filter(
    ({ data: d }) =>
      (!brand || d.brand === brand) &&
      (!stage || stage === d.stage) &&
      [d.name, d.template, d.brand]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const locked = !!dirty || saving;
  useEffect(() => {
    let active = true;
    request<Library>()
      .then((data) => {
        if (!active) return;
        const view = new URLSearchParams(window.location.hash.slice(1));
        const selected = data.rows.find(
          (row) => row.data.id === view.get('projek'),
        );
        if (selected) {
          pick(selected.data.id);
          const n = Number(view.get('babak')) - 1;
          go(
            Number.isInteger(n) &&
              n >= 0 &&
              n < storyboard(selected.data.template).length
              ? n
              : 0,
          );
        }
        setRows(data.rows);
        setCategories(data.categories);
        enable(true);
        try {
          const originals: Draft[] = JSON.parse(
            localStorage.getItem('radas.admin.motion.12a') || '[]',
          );
          const items = originals
            .map((x) =>
              draft.parse({
                ...x,
                stage: 'Draf',
                brand: x.template === 'T01' ? brands[0] : brands[1],
              }),
            )
            .filter((x) => !data.rows.some((r) => r.data.id === x.id));
          const temp = sessionStorage.getItem(pendingKey);
          if (temp) {
            const d = draft.parse(JSON.parse(temp));
            if (
              !data.rows.some(
                (r) => JSON.stringify(r.data) === JSON.stringify(d),
              )
            )
              items.unshift({
                ...d,
                id: crypto.randomUUID(),
                name: ('Pulih · ' + d.name).slice(0, 80),
              });
          }
          old(items);
        } catch {
          warn('Draf lama tidak dapat dibaca. Salinan asal dikekalkan.');
        }
      })
      .catch(() => {
        if (active)
          stop('Storan awan tidak dapat dibuka. Semak sesi dan muat semula.');
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    function guard(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  useEffect(() => {
    const row = rows.find((x) => x.data.id === dirty);
    if (!row || saving || problem) return;
    const serial = changeId.current;
    const timer = setTimeout(async () => {
      busy(true);
      try {
        const { saved } = await request<{ saved: Entry }>({
          action: 'save',
          data: row.data,
          version: row.version,
        });
        setRows((prev) =>
          prev.map((x) =>
            x.data.id === dirty ? { ...saved, data: x.data } : x,
          ),
        );
        if (serial === changeId.current) {
          mark('');
          try {
            sessionStorage.removeItem(pendingKey);
          } catch {}
        }
        old((prev) => prev.filter((x) => x.id !== dirty));
      } catch (e) {
        stop(e instanceof Error ? e.message : 'Simpanan gagal.');
      } finally {
        busy(false);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [dirty, rows, saving, problem]);
  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    url.hash = id ? 'projek=' + id + '&babak=' + (index + 1) : '';
    if (url.href !== window.location.href)
      window.history.replaceState(window.history.state, '', url.href);
  }, [ready, id, index]);
  function open(value: string) {
    pick(value);
    go(0);
    warn('');
  }
  function save(data: Project, base?: Entry) {
    changeId.current++;
    setRows((prev) => [
      {
        version: base?.version ?? null,
        history: base?.history ?? [],
        data,
        time: Date.now(),
      },
      ...prev.filter(
        (x) => x.data.id !== data.id && (!problem || x.data.id !== dirty),
      ),
    ]);
    mark(data.id);
    warn('');
    stop('');
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify(data));
    } catch {
      warn('Salinan pemulihan sesi tidak tersedia.');
    }
  }
  function start(d: Project) {
    save(d);
    open(d.id);
    search('');
    filter('');
    limit('');
  }
  function add(template: Style) {
    start({
      template,
      id: crypto.randomUUID(),
      name: 'Projek ' + template + ' · ' + (rows.length + 1),
      edits: {},
      stage: 'Draf',
      brand: brand || brands[template === 'T01' ? 0 : 1],
    });
  }
  function duplicate(d: Project) {
    start({
      ...d,
      id: crypto.randomUUID(),
      stage: 'Draf',
      name: ('Salinan · ' + d.name).slice(0, 80),
    });
  }
  function update(d: Project) {
    save(d, entry);
  }
  async function action(run: () => Promise<void>) {
    busy(true);
    warn('');
    try {
      await run();
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Operasi gagal.');
    } finally {
      busy(false);
    }
  }
  function newBrand() {
    const name = prompt('Nama kategori baharu')?.trim();
    if (!name || choices.includes(name)) return;
    void action(async () => {
      await request({ action: 'brand', name });
      setCategories([...categories, name]);
      if (current) update({ ...current, brand: name });
    });
  }
  function download(d: Draft) {
    try {
      const project = makeProject(d),
        a = document.createElement('a');
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(project, null, 2)], {
          type: 'application/json',
        }),
      );
      a.download =
        project.template +
        '-' +
        project.name.replace(/[^a-zA-Z0-9 _-]/g, '_') +
        '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      warn('');
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Eksport gagal');
    }
  }
  const list = current ? storyboard(current.template) : [],
    scene = list[index];
  const cards = (['T01', 'T09'] as const).map((t) => (
    <button
      key={t}
      disabled={!ready || locked}
      className={'rms-card ' + t}
      onClick={() => add(t)}
    >
      <small>
        {t}　/　{t === 'T01' ? '60s' : '45s'}　＋
      </small>
      <strong>{styles[t]}</strong>
    </button>
  ));
  return (
    <main className="rms">
      <div>
        <header>
          <div>
            <small>RADAS / V1.2C.3</small>
            <h1>Motion Studio</h1>
          </div>
          <span role="status">
            {problem
              ? 'Belum disimpan'
              : saving
                ? 'Memproses…'
                : dirty
                  ? 'Menunggu simpanan…'
                  : ready
                    ? 'Awan · Terkini'
                    : 'Memuatkan…'}
          </span>
        </header>
        {(problem || error) && (
          <p role="alert">
            {problem || error}{' '}
            {problem && (
              <button onClick={() => (ready ? stop('') : location.reload())}>
                Cuba lagi
              </button>
            )}
          </p>
        )}
        {!current || !entry ? (
          <div className="rms-home">
            <aside>
              <h2>Projek baharu</h2>
              <p>
                Pilih template untuk mencipta projek baharu. Untuk menyambung
                suntingan, buka tajuk dalam “Projek saya”.
              </p>
              {cards}
              <button disabled={!ready || locked} onClick={newBrand}>
                ＋ Kategori jenama
              </button>
              {legacy.length > 0 && (
                <>
                  <h2>Draf pelayar</h2>
                  <p>Salin ke awan</p>
                  {legacy.map((x) => (
                    <button
                      key={x.id}
                      disabled={locked}
                      onClick={() => start(x)}
                    >
                      {x.name}
                    </button>
                  ))}
                </>
              )}
            </aside>
            <section>
              <h2>Projek saya · {rows.length}</h2>
              <div className="rms-stats">
                {stages.map((s) => (
                  <button
                    key={s}
                    aria-pressed={stage === s}
                    onClick={() => limit(stage === s ? '' : s)}
                  >
                    {s}
                    <strong>
                      {rows.filter((x) => x.data.stage === s).length}
                    </strong>
                  </button>
                ))}
              </div>
              <div className="rms-filter">
                <input
                  type="search"
                  placeholder="Cari nama, jenama atau template"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <select
                  aria-label="Jenama"
                  value={brand}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">Semua jenama</option>
                  {choices.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              {ready && !visible.length && (
                <p>
                  {rows.length
                    ? 'Tiada projek sepadan.'
                    : 'Pilih T01 atau T09 untuk memulakan projek.'}
                </p>
              )}
              {visible.map(({ data: d, time }) => (
                <div className="rms-row" key={d.id}>
                  <button disabled={locked} onClick={() => open(d.id)}>
                    <b>{d.name || 'Tanpa tajuk'}</b> · Buka projek →
                    <span>
                      {d.template} · {d.brand} · {date(time)}
                    </span>
                  </button>
                  <em>{d.stage}</em>
                  <button disabled={locked} onClick={() => duplicate(d)}>
                    Gandakan
                  </button>
                </div>
              ))}
            </section>
          </div>
        ) : (
          <div className="rms-grid">
            <aside>
              <button disabled={locked} onClick={() => open('')}>
                ← Semua projek
              </button>
              <h2>Pengurusan</h2>
              <fieldset disabled={saving}>
                <label>
                  Jenama
                  <select
                    value={current.brand}
                    onChange={(e) =>
                      update({ ...current, brand: e.target.value })
                    }
                  >
                    {choices.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <button disabled={locked} onClick={newBrand}>
                  ＋ Kategori jenama
                </button>
                <label>
                  Status manual
                  <select
                    value={current.stage}
                    onChange={(e) =>
                      update({
                        ...current,
                        stage: e.target.value as Project['stage'],
                      })
                    }
                  >
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={locked && !problem}
                  onClick={() => duplicate(current)}
                >
                  Gandakan
                </button>
              </fieldset>
              <h2>Sejarah versi</h2>
              {!entry.history.length && <p>Belum ada versi terdahulu.</p>}
              {entry.history.map((h) => (
                <button
                  key={h.version}
                  disabled={locked}
                  onClick={() => {
                    if (
                      confirm('Pulihkan versi ini sebagai suntingan terkini?')
                    )
                      void action(async () =>
                        update(
                          await request<Project>(
                            undefined,
                            '?id=' + id + '&version=' + h.version,
                          ),
                        ),
                      );
                  }}
                >
                  Pulihkan · {date(h.time)}
                </button>
              ))}
            </aside>
            <section>
              <fieldset>
                <small>{styles[current.template]}　/　9:16　/　30 FPS</small>
                <Director
                  key={current.id}
                  project={current}
                  locked={locked}
                  apply={start}
                />
                <label>
                  Nama projek
                  <input
                    maxLength={80}
                    value={current.name}
                    onChange={(e) =>
                      update({ ...current, name: e.target.value })
                    }
                  />
                </label>
                <h2>
                  Babak {index + 1} daripada {list.length}
                </h2>
                <div className="rms-time">
                  {list.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => go(i)}
                      aria-pressed={i === index}
                    >
                      {i + 1}
                      <span>{s.start}s</span>
                    </button>
                  ))}
                </div>
                {current.template === 'T09' && index === 3 && (
                  <p>
                    Klip asal sudah mengandungi sari kata. Tukar klip melalui
                    tab Aset di PC.
                  </p>
                )}
                {scene.fields.map((f) => (
                  <label key={f.key}>
                    {f.label}
                    <textarea
                      rows={f.key.startsWith('captions') ? 2 : 1}
                      maxLength={300}
                      value={current.edits[f.key] ?? f.initial}
                      onChange={(e) =>
                        update({
                          ...current,
                          edits: { ...current.edits, [f.key]: e.target.value },
                        })
                      }
                    />
                  </label>
                ))}
                <footer>
                  <button disabled={!index} onClick={() => go(index - 1)}>
                    Sebelum
                  </button>
                  <button
                    disabled={index === list.length - 1}
                    onClick={() => go(index + 1)}
                  >
                    Seterusnya →
                  </button>
                </footer>
              </fieldset>
            </section>
            <aside>
              <h2>Ke editor PC</h2>
              <p>
                JSON membawa teks dan tetapan. Audio, gambar dan klip kekal pada
                PC.
              </p>
              <button
                className="rms-export"
                disabled={!current}
                onClick={() => current && download(current)}
              >
                Eksport JSON ↓
              </button>
              <ol>
                <li>Buka Motion Studio V1.1 di PC.</li>
                <li>
                  Pilih <b>Import JSON</b> dan buka fail tadi.
                </li>
                <li>
                  Padankan suara dan aset dengan teks baharu sebelum pratonton
                  dan render.
                </li>
              </ol>
              <button
                disabled={locked}
                onClick={() => {
                  if (
                    confirm('Buang projek dan sejarah daripada senarai awan?')
                  )
                    void action(async () => {
                      await request({
                        action: 'delete',
                        id,
                        version: entry.version,
                      });
                      setRows(rows.filter((x) => x.data.id !== id));
                      open('');
                    });
                }}
              >
                Buang projek
              </button>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
