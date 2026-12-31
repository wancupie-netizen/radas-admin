'use client';
import { useEffect, useState } from 'react';
import {
  styles,
  storyboard,
  makeProject,
  type Draft,
  type Style,
} from './project';

const key = 'radas.admin.motion.12a';
export default function Workspace() {
  const [all, set] = useState<Draft[]>([]),
    [id, pick] = useState(''),
    [index, go] = useState(0);
  const [status, report] = useState('Memuatkan…'),
    [error, warn] = useState(''),
    [ready, enable] = useState(false);
  useEffect(() => {
    try {
      const rows: Draft[] = JSON.parse(localStorage.getItem(key) || '[]');
      if (
        !Array.isArray(rows) ||
        !rows.every(
          (x) =>
            x &&
            typeof x.id === 'string' &&
            typeof x.name === 'string' &&
            (x.template === 'T01' || x.template === 'T09') &&
            x.edits &&
            Object.values(x.edits).every((v) => typeof v === 'string'),
        )
      )
        throw Error();
      set(rows);
      pick(rows[0]?.id || '');
      report('Draf dalam pelayar ini');
      enable(true);
    } catch {
      report('Storan gagal dibaca. Semak tetapan pelayar.');
    }
  }, []);
  const current = all.find((x) => x.id === id);
  function save(rows: Draft[]) {
    set(rows);
    try {
      localStorage.setItem(key, JSON.stringify(rows));
      report('Disimpan dalam pelayar ini');
    } catch {
      report('Gagal simpan. Eksport JSON sebelum keluar.');
    }
  }
  function open(value: string) {
    pick(value);
    go(0);
    warn('');
  }
  function add(template: Style) {
    const item = {
      template,
      id: crypto.randomUUID(),
      name: 'Projek ' + template + ' · ' + (all.length + 1),
      edits: {},
    };
    save([item, ...all]);
    open(item.id);
  }
  function update(d: Draft) {
    warn('');
    save(all.map((x) => (x.id === d.id ? d : x)));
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
  return (
    <main className="rms">
      <div>
        <header>
          <div>
            <small>RADAS / V1.2A</small>
            <h1>Motion Studio</h1>
          </div>
          <span role="status">{status}</span>
        </header>
        <div className="rms-grid">
          <aside>
            <h2>Projek baharu</h2>
            {(['T01', 'T09'] as const).map((t) => (
              <button
                key={t}
                disabled={!ready}
                className={'rms-card ' + t}
                onClick={() => add(t)}
              >
                <small>
                  {t}　/　{t === 'T01' ? '60s' : '45s'}　＋
                </small>
                <strong>{styles[t]}</strong>
              </button>
            ))}
            <h2>Draf saya · {all.length}</h2>
            {all.map((x) => (
              <button
                key={x.id}
                aria-pressed={x.id === id}
                onClick={() => open(x.id)}
              >
                {x.name || 'Tanpa tajuk'}
              </button>
            ))}
          </aside>
          <section>
            {!current ? (
              <>
                <h2>Pilih gaya untuk mula</h2>
                <p>
                  T01 untuk cerita dan penerangan. T09 untuk pecahan belanja dan
                  promosi buku. Setiap pilihan membuka salinan contoh yang boleh
                  disunting.
                </p>
              </>
            ) : (
              <>
                <small>{styles[current.template]}　/　9:16　/　30 FPS</small>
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
              </>
            )}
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
            {error && <p role="alert">{error}</p>}
            <ol>
              <li>Buka Motion Studio V1.1 di PC.</li>
              <li>
                Pilih <b>Import JSON</b> dan buka fail tadi.
              </li>
              <li>
                Padankan suara dan aset dengan teks baharu sebelum pratonton dan
                render.
              </li>
            </ol>
            {current && (
              <button
                onClick={() => {
                  if (confirm('Padam draf ini daripada pelayar?')) {
                    const rows = all.filter((x) => x.id !== id);
                    save(rows);
                    open(rows[0]?.id || '');
                  }
                }}
              >
                Padam draf
              </button>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
