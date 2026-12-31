import { assetMap, slots, normal, type Outline } from './plan';
import type { Style } from './project';

const language: Record<string, string> = {
  telepon: 'telefon',
  berdampak: 'memberi kesan',
  episode: 'episod',
  mode: 'cara',
  terhubung: 'kembali rapat',
  klaim: 'dakwaan',
  dishowkan: 'ditunjukkan',
  'rendah perhatian': 'rasa diabaikan',
  'jalin mahligai bahagia': 'kembali mesra',
  momen: 'detik',
  karena: 'kerana',
  respon: 'respons',
};
export function terms(s: string) {
  const lower = ' ' + clean(s) + ' ';
  return Object.entries(language)
    .filter(([k]) => lower.includes(' ' + k + ' '))
    .map(([k, v]) => k + ' → ' + v);
}
const clean = (v: string) =>
  normal(v.toLowerCase().replace(/[^a-z0-9]+/g, ' '));
const empty = (v: string) =>
  !clean(v) ||
  /^(?:ilustrasi|illustration|asset|aset|visual|scene|babak|placeholder|prompt|tbd|n a|none|null|image|foto|gambar|kamera|shot)(?: [a-z0-9])?$/i.test(
    clean(v),
  );
export function assetIssue(v: string) {
  if (
    empty(v) ||
    /\b(placeholder|lorem ipsum|insert here|tbd)\b/i.test(v) ||
    new Set(clean(v).split(' ')).size < 12
  )
    return 'Lengkapkan subjek, aksi, latar, komposisi dan cahaya dalam bahasa Inggeris.';
  if (
    !/\b(the|with|in|a|an|of|and|from|at|on|by|under|lit|light|shot|frame|lighting|portrait|camera)\b/i.test(
      v,
    )
  )
    return 'Semak bahasa prompt Inggeris.';
  return '';
}
const overlap = (a: string, b: string) => {
  const words = (s: string) =>
    new Set(
      clean(s)
        .split(' ')
        .filter(
          (w) =>
            w.length > 2 &&
            ![
              'dan',
              'yang',
              'dengan',
              'pada',
              'dari',
              'itu',
              'untuk',
              'dalam',
            ].includes(w),
        ),
    );
  const x = words(a),
    y = words(b);
  return (
    [...x].filter((w) => y.has(w)).length /
    Math.max(1, new Set([...x, ...y]).size)
  );
};
export function quality(
  t: Style,
  plan: Outline,
  edits: Record<string, string>,
) {
  const d = plan.direction,
    map = assetMap(t),
    errors: string[] = [],
    notes: string[] = [];
  if (!d)
    return {
      errors,
      notes: [
        'Pelan lama. Jana storyboard baharu untuk arahan produksi lengkap.',
      ],
    };
  if (empty(d.continuity) || empty(d.motif))
    errors.push('Lengkapkan kesinambungan dan motif.');
  if (!d.reference || assetIssue(d.reference))
    errors.push(
      'Lengkapkan rujukan visual Inggeris dengan sekurang-kurangnya 12 perkataan berbeza.',
    );
  map.names.forEach((label, i) => {
    const a = d.assets[i] || '',
      problem = assetIssue(a);
    if (problem) errors.push(label + ' · ' + problem);
    else if (d.assets.slice(0, i).some((b) => clean(b) === clean(a)))
      errors.push(label + ' · Prompt seiras dengan aset lain.');
  });
  const seen = new Map<string, number[]>();
  slots(t).forEach((s, i) => {
    const v = plan.visuals[i] || '',
      shot = d.shots[i],
      camera = shot?.camera || '',
      em = shot?.emotion || '',
      prefix = 'Babak ' + (i + 1) + ' · ';
    if ([v, camera, em].some(empty))
      errors.push(prefix + 'Lengkapkan visual, kamera dan emosi.');
    const values = s.fields.map((f) => edits[f.key] ?? f.initial);
    const malay = terms([v, camera, em, ...values].join(' '));
    if (malay.length) notes.push(prefix + malay.join(', '));
    const spoken = s.fields
      .filter((f) => f.words)
      .map((f) => edits[f.key] ?? f.initial)
      .join(' ');
    if (
      spoken &&
      overlap(
        spoken,
        v + ' ' + values.filter((_, k) => !s.fields[k].words).join(' '),
      ) === 0
    )
      notes.push(
        prefix +
          'Semak kaitan visual dengan narasi. Tiada kata utama yang sama.',
      );
    if (s.fields.some((f, j) => !f.words && empty(values[j])))
      notes.push(prefix + 'Semak teks paparan kosong atau sementara.');
    for (const [key, line, prior] of [
      ['Visual', v, plan.visuals],
      ['Kamera', camera, d.shots.map((x) => x.camera)],
    ] as const) {
      const j = prior
        .slice(0, i)
        .findIndex((x) => overlap(x, line) >= 0.68 || clean(x) === clean(line));
      if (j >= 0)
        notes.push(prefix + key + ' hampir sama dengan babak ' + (j + 1) + '.');
    }
    const moves =
      camera
        .toLowerCase()
        .match(
          /zoom|zum|dolly|pan\b|rack focus|alih fokus|paralla?x|tracking|tilt|match cut|macro|makro/g,
        ) || [];
    for (const move of new Set(moves)) {
      const k = move === 'zum' ? 'zoom' : move;
      seen.set(k, [...(seen.get(k) || []), i + 1]);
    }
  });
  for (const [k, ids] of seen)
    if (ids.length > 2)
      notes.push(
        'Teknik ' + k + ' berulang pada babak ' + ids.join(', ') + '.',
      );
  const global = terms(
    [d.continuity, d.motif, plan.angle, plan.review].join(' '),
  );
  if (global.length) notes.push('Pelan · ' + global.join(', '));
  return { errors, notes };
}
