'use client';
import { useRef, useState } from 'react';
import {
  brief,
  objectives,
  outline,
  scriptText,
  slots,
  type Outline,
} from './plan';
import { draft, type Project } from './library';
import { makeProject } from './project';
type Preview = { plan: Outline; edits: Record<string, string> };
export default function Director({
  project: p,
  locked,
  apply,
}: {
  project: Project;
  locked: boolean;
  apply: (d: Project) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [topic, title] = useState(
      p.outline?.topic || (/^Projek T0/.test(p.name) ? '' : p.name),
    ),
    [audience, target] = useState(
      p.outline?.audience || 'Penonton dewasa Malaysia',
    ),
    [objective, choose] = useState<string>(
      p.outline?.objective || objectives[0],
    ),
    [source, supply] = useState(''),
    [notes, direct] = useState('');
  const [preview, show] = useState<Preview | null>(null),
    [working, busy] = useState(false),
    [message, report] = useState('');
  const scenes = slots(p.template);
  async function generate() {
    if (working || locked) return;
    const details = brief.safeParse({
      topic,
      audience,
      objective,
      source,
      notes,
    });
    if (!details.success)
      return report(
        'Masukkan tajuk sekurang-kurangnya tiga aksara dan nyatakan audiens.',
      );
    try {
      makeProject(p);
    } catch (e) {
      return report(String(e));
    }
    if (
      preview &&
      !confirm('Gantikan cadangan semasa dengan penjanaan AI berbayar baharu?')
    )
      return;
    busy(true);
    report('');
    try {
      const res = await fetch('/admin/api/motion/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: p, brief: details.data }),
        signal: AbortSignal.timeout(55000),
      });
      const data = (await res.json()) as Preview & { error?: string };
      if (!res.ok) return report(data.error || 'Penjanaan gagal.');
      const plan = outline.parse(data.plan);
      draft.parse({ ...p, edits: data.edits, outline: plan });
      show({ edits: data.edits, plan });
      report('Cadangan siap. Semak semua babak sebelum meluluskan.');
    } catch {
      report(
        'Respons tidak diterima. Semak penggunaan API sebelum mencuba semula.',
      );
    } finally {
      busy(false);
    }
  }
  function approve(v: Preview) {
    const next: Project = {
      ...p,
      id: crypto.randomUUID(),
      name: v.plan.topic.slice(0, 80),
      stage: 'Lulus',
      edits: { ...p.edits, ...v.edits },
      outline: v.plan,
    };
    try {
      makeProject(next);
      draft.parse(next);
    } catch {
      return report('Semak panjang teks dan nilai angka.');
    }
    modal.current?.close();
    apply(next);
  }
  const narration = scriptText(p.template, preview?.edits ?? p.edits);
  const plan = preview?.plan ?? p.outline;
  return (
    <div className="rms-ai">
      <button
        className="rms-launch"
        disabled={locked}
        onClick={() => modal.current?.showModal()}
      >
        Skrip & storyboard AI ↗
      </button>
      {p.outline && <small>Pelan diluluskan · {p.outline.topic}</small>}
      <dialog
        ref={modal}
        aria-label="Skrip dan storyboard AI"
        onCancel={(e) => {
          if (working) e.preventDefault();
        }}
      >
        <header>
          <b>
            {p.template} · {p.brand}
          </b>
          <button disabled={working} onClick={() => modal.current?.close()}>
            Tutup ×
          </button>
        </header>
        <h2>Skrip & storyboard AI</h2>
        <p>
          {p.template === 'T01'
            ? '60 saat · 10 babak. Carta babak 7 menunjukkan dua tindakan.'
            : '45 saat · 8 babak. Semak angka Belanja dahulu. Klip 13–24s perlu diganti di PC jika cerita berubah. Sari kata klip perlu dimasukkan dalam klip itu sendiri.'}
        </p>
        <fieldset disabled={working}>
          <label>
            Tajuk video
            <input
              value={topic}
              maxLength={140}
              onChange={(e) => title(e.target.value)}
              placeholder="Kenapa suami duduk lama dalam kereta?"
            />
          </label>
          <label>
            Audiens
            <input
              value={audience}
              maxLength={120}
              onChange={(e) => target(e.target.value)}
            />
          </label>
          <label>
            Objektif
            <select value={objective} onChange={(e) => choose(e.target.value)}>
              {objectives.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Petikan sumber atau fakta produk
            <textarea
              rows={3}
              value={source}
              maxLength={4500}
              onChange={(e) => supply(e.target.value)}
              placeholder="Tampal isi sumber. Pautan tidak dibuka secara automatik."
            />
          </label>
          <label>
            Arahan gaya atau pindaan
            <textarea
              value={notes}
              maxLength={700}
              onChange={(e) => direct(e.target.value)}
              placeholder="Contoh: Mulakan dengan dialog. Beri contoh yang boleh dicuba malam ini."
            />
          </label>
          <p>
            Satu permintaan API berbayar setiap kali jana. Tajuk, jenama,
            arahan, bahan rujukan dan angka berkaitan dihantar kepada penyedia
            AI Prompt Studio. Semak fakta sendiri.
          </p>
          <button className="rms-launch" disabled={locked} onClick={generate}>
            {working
              ? 'Sedang menjana…'
              : preview
                ? 'Jana semula'
                : 'Jana skrip & storyboard'}
          </button>
          <p role="status">{message}</p>
          {plan && (
            <>
              <h2>
                {preview ? 'Cadangan untuk semakan' : 'Pelan tersimpan'} ·{' '}
                {plan.topic}
              </h2>
              <p>{plan.angle}</p>
              <p>
                <b>Semakan fakta</b> · {plan.review}
              </p>
              <label>
                Narasi penuh · {narration.trim().split(/\s+/).length} perkataan
                <textarea
                  readOnly
                  rows={7}
                  value={narration}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              {scenes.map((s, i) => (
                <details key={i} open={i === 0}>
                  <summary>
                    Babak {i + 1} · {s.start}–{s.end}s
                  </summary>
                  <label>
                    Visual dan gerakan
                    <textarea
                      readOnly={!preview}
                      maxLength={300}
                      value={plan.visuals[i]}
                      onChange={(e) =>
                        preview &&
                        show({
                          ...preview,
                          plan: {
                            ...plan,
                            visuals: plan.visuals.map((x, k) =>
                              k === i ? e.target.value : x,
                            ),
                          },
                        })
                      }
                    />
                  </label>
                  {s.fields.map((f) => {
                    const v = (preview?.edits ?? p.edits)[f.key] ?? f.initial;
                    return (
                      <label key={f.key}>
                        {f.label}
                        {f.words > 0 &&
                          v.trim().split(/\s+/).length > f.words + 1 && (
                            <em> · Cadangan maksimum {f.words} perkataan</em>
                          )}
                        <textarea
                          rows={f.words ? 2 : 1}
                          readOnly={!preview}
                          maxLength={300}
                          value={v}
                          onChange={(e) =>
                            preview &&
                            show({
                              ...preview,
                              edits: {
                                ...preview.edits,
                                [f.key]: e.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    );
                  })}
                </details>
              ))}
              {preview && (
                <>
                  <p>
                    Cadangan sementara hilang apabila keluar dari projek atau
                    refresh. Kelulusan mencipta projek baharu dengan teks dan
                    arahan visual. Audio dan gambar contoh kekal sehingga
                    diganti di PC.
                  </p>
                  <button
                    className="rms-launch"
                    disabled={locked}
                    onClick={() => approve(preview)}
                  >
                    Lulus & simpan sebagai projek baharu
                  </button>
                </>
              )}
            </>
          )}
        </fieldset>
      </dialog>
    </div>
  );
}
