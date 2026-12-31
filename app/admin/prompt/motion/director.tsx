'use client';
import { quality, terms, assetIssue } from './checks';
import { looks } from './plan';
import { useRef, useState } from 'react';
import {
  brief,
  assetMap,
  displayLimit,
  notesLimit,
  writing,
  normal,
  count,
  splitNarration,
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
  const [look, style] = useState<string>(
    p.outline?.direction?.look ?? looks[0],
  );
  const scenes = slots(p.template);
  const [narration, write] = useState(
    p.outline ? scriptText(p.template, p.edits) : '',
  );
  const [review, reviewed] = useState('');
  const [original, remember] = useState('');
  const [changed, modify] = useState(false);
  const [phase, setPhase] = useState('');
  const size = count(narration);
  const min = p.template === 'T01' ? 125 : 90,
    max = p.template === 'T01' ? 145 : 105;
  const plan = preview?.plan ?? (!changed ? p.outline : undefined);
  const assessment = [
    review && original !== narration
      ? 'Ulasan ini merujuk kepada skrip sebelum pindaan.'
      : '',
    review,
    plan?.review,
  ]
    .filter(Boolean)
    .join('\n\n');
  const map = assetMap(p.template);
  const dir = plan?.direction;
  const check = plan
    ? quality(p.template, plan, preview?.edits ?? p.edits)
    : { errors: [], notes: [] };
  const prompts =
    dir?.assets.map((v, i) =>
      [
        dir.look || look,
        dir.reference,
        p.template === 'T01'
          ? 'A single square illustration, center-safe portrait crop.'
          : i === 0
            ? 'Vertical 9:16, 11-second clip.'
            : i === 1
              ? 'Preserve the supplied cover artwork exactly.'
              : 'Vertical 9:16 still.',
        v,
      ]
        .filter(Boolean)
        .join(' '),
    ) ?? [];
  const assets = dir
    ? [
        'Gaya · ' + (dir.look || look),
        'Kesinambungan · ' + dir.continuity,
        'Motif · ' + dir.motif,
        ...prompts.map((v, i) => map.names[i] + ' · ' + v),
      ].join('\n')
    : '';
  function adjust(change: Partial<NonNullable<Outline['direction']>>) {
    if (preview && dir)
      show({
        ...preview,
        plan: { ...preview.plan, direction: { ...dir, ...change } },
      });
  }
  const warnings = scenes.map((s) =>
    s.fields
      .filter((f) => {
        const cap = displayLimit(f.key),
          value = (preview?.edits ?? p.edits)[f.key] ?? f.initial;
        return cap && (count(value) > cap.words || value.length > cap.chars);
      })
      .map((f) => f.key),
  );
  const board = plan
    ? [
        plan.topic,
        plan.angle,
        assets,
        ...scenes.map((s, i) =>
          [
            'Babak ' + (i + 1) + ' · ' + s.start + '–' + s.end + 's',
            'Visual · ' + plan.visuals[i],
            ...(dir?.shots[i]
              ? [
                  'Peranan · ' + map.beats[i],
                  'Aset · ' + map.uses[i],
                  'Kamera · ' + dir.shots[i].camera,
                  'Emosi · ' + dir.shots[i].emotion,
                ]
              : []),
            ...s.fields.map(
              (f) =>
                f.label +
                ' · ' +
                ((preview?.edits ?? p.edits)[f.key] ?? f.initial),
            ),
          ].join('\n'),
        ),
      ].join('\n\n')
    : '';
  function txt(name: string, value: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([value], { type: 'text/plain;charset=utf-8' }),
    );
    link.download = 'RADAS-' + p.template + '-' + name + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      report('Disalin. Boleh tampal dalam chat.');
    } catch {
      report('Pelayar menyekat salinan. Gunakan eksport TXT.');
    }
  }
  async function generate(
    mode: 'script' | 'board' | 'scene' | 'asset',
    index = 0,
  ) {
    if (working || locked) return;
    const details = brief.safeParse({
      topic,
      audience,
      objective,
      look,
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
    const partial = mode === 'scene' || mode === 'asset';
    if (partial) {
      if (
        !plan ||
        !dir ||
        !confirm(
          'Gunakan satu permintaan AI berbayar untuk menggantikan ' +
            (mode === 'scene' ? 'babak ' + (index + 1) : map.names[index]) +
            ' sahaja?',
        )
      )
        return;
    } else if (mode === 'board') {
      try {
        splitNarration(p.template, narration);
      } catch (e) {
        return report(e instanceof Error ? e.message : 'Semak skrip.');
      }
      if (
        !confirm(
          'Luluskan narasi ini dan gunakan satu permintaan AI untuk storyboard?',
        )
      )
        return;
    } else if (
      narration.trim() &&
      !confirm(
        'Jana semula skrip sahaja? Skrip baharu akan menggantikan cadangan sementara.',
      )
    )
      return;
    setPhase(mode);
    busy(true);
    report('');
    try {
      const res = await fetch('/admin/api/motion/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: partial
            ? { ...p, outline: plan, edits: { ...p.edits, ...preview?.edits } }
            : p,
          index,
          brief: details.data,
          mode,
          narration,
        }),
        signal: AbortSignal.timeout(55000),
      });
      const data = (await res.json()) as Preview & {
        error?: string;
        prompt: string;
        visual: string;
        camera: string;
        emotion: string;
      };
      if (!res.ok) return report(data.error || 'Penjanaan gagal.');
      if (partial && plan && dir) {
        const next = structuredClone({
          plan,
          edits: { ...p.edits, ...preview?.edits },
        });
        const d = next.plan.direction!;
        if (mode === 'asset') d.assets[index] = data.prompt;
        else {
          next.plan.visuals[index] = data.visual;
          d.shots[index] = { camera: data.camera, emotion: data.emotion };
          for (const f of scenes[index].fields)
            if (!f.words) next.edits[f.key] = data.edits[f.key];
        }
        if (normal(scriptText(p.template, next.edits)) !== normal(narration))
          return report('Perubahan narasi disekat.');
        draft.parse({ ...p, outline: next.plan, edits: next.edits });
        show(next);
        report('Pindaan siap. Semak sebelum simpan sebagai projek baharu.');
        return;
      }
      if (mode === 'script') {
        const result = writing.parse(data);
        write(result.narration);
        remember(result.narration);
        reviewed(result.angle + '\n\n' + result.review);
        show(null);
        modify(true);
        report('Baca dan pinda narasi dahulu. Storyboard belum dijana.');
        return;
      }
      if (normal(scriptText(p.template, data.edits)) !== normal(narration))
        return report('Narasi berbeza. Storyboard ditolak.');
      const parsedPlan = outline.parse(data.plan);
      draft.parse({ ...p, edits: data.edits, outline: parsedPlan });
      show({ edits: data.edits, plan: parsedPlan });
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
          {working ? (
            <span role="status">Menjana…</span>
          ) : (phase === 'scene' || phase === 'asset') && message ? (
            <span style={{ maxWidth: '55%', fontSize: 12 }}>{message}</span>
          ) : null}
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
            Gaya visual untuk storyboard baharu
            <select value={look} onChange={(e) => style(e.target.value)}>
              {looks.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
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
              rows={7}
              aria-invalid={notes.length > notesLimit}
              aria-describedby="motion-notes-counter"
              onChange={(e) => direct(e.target.value)}
              placeholder="Contoh: Mulakan dengan dialog. Beri contoh yang boleh dicuba malam ini."
            />
          </label>
          <small id="motion-notes-counter">
            {notes.length} / {notesLimit} aksara
          </small>
          {notes.length > notesLimit && (
            <p role="alert">
              Arahan terlalu panjang. Pendekkan sebanyak{' '}
              {notes.length - notesLimit} aksara untuk menjana. Teks asal
              dikekalkan.
            </p>
          )}
          <p>
            Setiap penjanaan menggunakan satu permintaan API berbayar. Satu
            untuk skrip dan satu lagi selepas kelulusan untuk storyboard. Teks,
            arahan dan bahan rujukan dihantar kepada penyedia AI. Semak fakta
            secara manual. Menjana semula satu aset atau babak menggunakan satu
            permintaan tambahan.
          </p>
          <button
            className="rms-launch"
            disabled={locked || notes.length > notesLimit}
            onClick={() => generate('script')}
          >
            {working && phase === 'script'
              ? 'Menulis dan menyemak…'
              : narration
                ? 'Jana semula skrip sahaja'
                : 'Jana skrip sahaja'}
          </button>
          <h2>1 · Semak narasi</h2>
          <label>
            Narasi penuh · {size} perkataan
            <textarea
              placeholder="Tampal skrip sendiri atau jana dengan AI"
              rows={10}
              maxLength={3500}
              value={narration}
              onChange={(e) => {
                write(e.target.value);
                modify(true);
                show(null);
                report('');
              }}
            />
          </label>
          <p>
            Sasaran {min}–{max} perkataan.{' '}
            {size > max
              ? 'Cuba pendekkan supaya suara tidak tergesa-gesa.'
              : size && size < min
                ? 'Semak ruang senyap dan isi yang boleh diperincikan.'
                : ''}{' '}
            Pindaan narasi akan membuang cadangan storyboard sementara.
          </p>
          {terms(narration).length > 0 && (
            <p>Semak bahasa narasi · {terms(narration).join(' / ')}</p>
          )}
          {assessment && (
            <div className="rms-audit">
              <b>Ulasan editorial AI</b>
              <p style={{ whiteSpace: 'pre-line' }}>{assessment}</p>
              <button onClick={() => txt('semakan', assessment)}>
                Eksport laporan semakan AI
              </button>
            </div>
          )}
          <div className="rms-copy">
            <button disabled={!size} onClick={() => copy(narration)}>
              Salin narasi penuh
            </button>
            <button disabled={!size} onClick={() => txt('narasi', narration)}>
              Eksport narasi TXT
            </button>
          </div>
          <p>
            Simpan TXT sebelum keluar atau refresh. Narasi sementara belum
            disimpan ke awan.
          </p>
          <h2>2 · Storyboard</h2>
          <button
            disabled={locked || !size || notes.length > notesLimit}
            className="rms-launch"
            onClick={() => generate('board')}
          >
            {working && phase === 'board'
              ? 'Menyusun babak…'
              : 'Lulus skrip & jana storyboard'}
          </button>
          <p role="status">{message}</p>
          {plan && (
            <>
              <h2>
                {preview ? 'Cadangan untuk semakan' : 'Pelan tersimpan'} ·{' '}
                {plan.topic}
              </h2>
              <p>{plan.angle}</p>
              {dir && !preview && (
                <button
                  onClick={() =>
                    show({ plan: structuredClone(plan), edits: { ...p.edits } })
                  }
                >
                  Sunting salinan pelan
                </button>
              )}
              {dir && (
                <div className="rms-audit">
                  <h2>Semakan produksi</h2>
                  <p>
                    {dir.look || 'Pelan terdahulu'} · {check.errors.length}{' '}
                    perlu dibaiki · {check.notes.length} cadangan
                  </p>
                  {check.errors.map((x, i) => (
                    <p role="alert" key={i}>
                      {x}
                    </p>
                  ))}
                  {check.notes.length > 0 && (
                    <details>
                      <summary>
                        Bahasa, pengulangan dan kesesuaian visual
                      </summary>
                      {check.notes.map((x, i) => (
                        <p key={i}>{x}</p>
                      ))}
                    </details>
                  )}
                  <p>
                    Semakan berdasarkan perkataan dan pola. Sahkan sendiri
                    konteks, fakta serta rupa watak.
                  </p>
                </div>
              )}
              {dir && (
                <div className="rms-audit">
                  <h2>Kesinambungan & aset</h2>
                  <p>
                    Arahan produksi untuk rujukan. Editor PC masih menggunakan
                    aset dan animasi template sehingga aset diganti.
                  </p>
                  <label>
                    Watak dan latar
                    <textarea
                      rows={3}
                      readOnly={!preview}
                      maxLength={300}
                      value={dir.continuity}
                      onChange={(e) => adjust({ continuity: e.target.value })}
                    />
                  </label>
                  <label>
                    Motif pembuka dan penutup
                    <textarea
                      readOnly={!preview}
                      maxLength={300}
                      value={dir.motif}
                      onChange={(e) => adjust({ motif: e.target.value })}
                    />
                  </label>
                  <label>
                    Rujukan bersama · English
                    <textarea
                      readOnly={!preview}
                      rows={4}
                      maxLength={450}
                      value={dir.reference ?? ''}
                      onChange={(e) => adjust({ reference: e.target.value })}
                    />
                  </label>
                  <details open={check.errors.length > 0}>
                    <summary>Senarai aset · {dir.assets.length}</summary>
                    {dir.assets.map((v, i) => (
                      <div key={i}>
                        <label>
                          {map.names[i]} · English
                          <textarea
                            readOnly={!preview}
                            maxLength={800}
                            rows={5}
                            value={v}
                            onChange={(e) =>
                              adjust({
                                assets: dir.assets.map((x, j) =>
                                  i === j ? e.target.value : x,
                                ),
                              })
                            }
                          />
                        </label>
                        <div className="rms-copy">
                          <button
                            disabled={
                              !!assetIssue(v) ||
                              !!assetIssue(dir.reference ?? '')
                            }
                            onClick={() => copy(prompts[i])}
                          >
                            Salin prompt {map.names[i]}
                          </button>
                          <button
                            disabled={locked}
                            onClick={() => generate('asset', i)}
                          >
                            Jana semula {map.names[i]}
                          </button>
                        </div>
                      </div>
                    ))}
                  </details>
                  <button onClick={() => copy(assets)}>
                    Salin senarai aset
                  </button>
                </div>
              )}
              {warnings.some((x) => x.length > 0) && (
                <p role="alert">
                  Teks panjang pada babak{' '}
                  {warnings
                    .flatMap((x, i) => (x.length ? [i + 1] : []))
                    .join(', ')}
                  . Semak medan bertanda sebelum lulus.
                </p>
              )}
              <div className="rms-copy">
                <button onClick={() => copy(board)}>
                  Salin keseluruhan storyboard
                </button>
                <button
                  onClick={() =>
                    txt(
                      'storyboard',
                      [narration, board, assessment].join('\n\n'),
                    )
                  }
                >
                  Eksport storyboard TXT
                </button>
              </div>
              {scenes.map((s, i) => (
                <details className="rms-scene" key={i} open={i === 0}>
                  <summary>
                    Babak {i + 1} · {s.start}–{s.end}s · {map.beats[i]}{' '}
                    {warnings[i].length > 0 ? ' · Semak teks' : ''}
                  </summary>
                  <label>
                    {dir ? 'Visual · ' + map.uses[i] : 'Visual dan gerakan'}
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
                  {dir?.shots[i] &&
                    (['camera', 'emotion'] as const).map((key) => (
                      <label key={key}>
                        {key === 'camera'
                          ? 'Kamera dan peralihan'
                          : 'Perubahan emosi'}
                        <textarea
                          readOnly={!preview}
                          maxLength={key === 'camera' ? 200 : 120}
                          value={dir.shots[i][key]}
                          onChange={(e) =>
                            adjust({
                              shots: dir.shots.map((x, j) =>
                                i === j ? { ...x, [key]: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                  {dir && (
                    <button
                      disabled={locked}
                      onClick={() => generate('scene', i)}
                    >
                      Jana semula babak {i + 1} sahaja
                    </button>
                  )}
                  {s.fields.map((f) => {
                    const v = (preview?.edits ?? p.edits)[f.key] ?? f.initial;
                    return (
                      <label key={f.key}>
                        {f.label}
                        {warnings[i].includes(f.key) && (
                          <em>
                            {' '}
                            · Sasaran {
                              displayLimit(f.key)?.words
                            } perkataan, {displayLimit(f.key)?.chars} aksara
                          </em>
                        )}
                        {f.words > 0 &&
                          v.trim().split(/\s+/).length > f.words + 1 && (
                            <em> · Cadangan maksimum {f.words} perkataan</em>
                          )}
                        <textarea
                          rows={f.words ? 2 : 1}
                          readOnly={!preview || !!f.words}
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
                  {check.errors.length > 0 && (
                    <p role="alert">
                      Betulkan {check.errors.length} isu dalam Semakan produksi
                      sebelum lulus.
                    </p>
                  )}
                  <button
                    className="rms-launch"
                    disabled={locked || check.errors.length > 0}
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
