import { z } from 'zod';
import { storyboard, type Style } from './project';
export const objectives = [
  'Pendidikan dan hiburan',
  'Galakkan perkongsian',
  'Kesedaran produk',
  'Jualan lembut',
] as const;
export const notesLimit = 5000;
export const looks = [
  'Mixed Media + Mini Documentary',
  'Cinematic Storytelling',
  'Educational Motion Graphics',
  'Mini Documentary',
  'Mixed Media',
  'Premium Product Explainer',
] as const;
export const brief = z.object({
  look: z.enum(looks).default(looks[0]),
  topic: z.string().trim().min(3).max(140),
  audience: z.string().trim().min(2).max(120),
  objective: z.enum(objectives),
  source: z.string().max(4500),
  notes: z.string().max(notesLimit),
});
export const direction = z.object({
  look: z.enum(looks).optional(),
  reference: z.string().max(450).optional(),
  continuity: z.string().max(300),
  motif: z.string().max(300),
  assets: z.array(z.string().max(800)).max(4),
  shots: z
    .array(
      z.object({ camera: z.string().max(200), emotion: z.string().max(120) }),
    )
    .min(8)
    .max(10),
});
export function assetMap(style: Style) {
  if (style === 'T01')
    return {
      names: ['Ilustrasi A', 'Ilustrasi B', 'Ilustrasi C', 'Ilustrasi D'],
      uses: [
        'Ilustrasi A',
        'Ilustrasi B',
        'Ilustrasi C',
        'Ilustrasi B',
        'Ilustrasi A + C',
        'Animasi peralihan',
        'Grafik dua tindakan',
        'Ilustrasi B',
        'Ilustrasi D',
        'Ilustrasi D',
      ],
      beats: [
        'Pembuka',
        'Latar',
        'Perincian',
        'Konflik',
        'Perbandingan',
        'Metafora',
        'Dua tindakan',
        'Contoh',
        'Reaksi',
        'Penutup',
      ],
    };
  return {
    names: ['Klip 11 saat', 'Kulit produk', 'Foto akhir'],
    uses: [
      'Animasi telefon',
      'Tipografi',
      'Grafik belanja',
      'Klip 11 saat',
      'Kulit produk',
      'Ikon senarai',
      'Ikon senarai',
      'Foto akhir',
    ],
    beats: [
      'Pembuka',
      'Persoalan',
      'Contoh',
      'Cerita',
      'Produk',
      'Langkah awal',
      'Langkah susulan',
      'Penutup',
    ],
  };
}
export function displayLimit(key: string) {
  if (key.startsWith('captions.')) return null;
  if (key.startsWith('scenes.') || /^(intro|ending|question)\./.test(key))
    return { words: 5, chars: 36 };
  if (key.endsWith('.from') || key.endsWith('.to'))
    return { words: 2, chars: 14 };
  return { words: 7, chars: 55 };
}
export const outline = z
  .object({
    topic: z.string().max(140),
    audience: z.string().max(120),
    objective: z.enum(objectives),
    angle: z.string().max(300),
    review: z.string().max(500),
    direction: direction.optional(),
    visuals: z.array(z.string().max(300)).min(8).max(10),
  })
  .strict();
export type Outline = z.infer<typeof outline>;
export function slots(style: Style) {
  const scenes = storyboard(style);
  const captions = scenes.flatMap((s) =>
    s.fields.filter((f) => f.key.startsWith('captions.')),
  );
  const end = style === 'T01' ? 60 : 45;
  return scenes.map((scene, i) => ({
    start: scene.start,
    end: scenes[i + 1]?.start ?? end,
    fields: scene.fields
      .filter(
        (f) =>
          ![
            'brand',
            'episode',
            'amount',
            'details.6.units',
            'details.6.count',
            'details.6.source',
          ].includes(f.key) && !/^expenses\.[0-9]+\.1$/.test(f.key),
      )
      .map((f) => {
        const pos = captions.indexOf(f);
        const sec = (n: number) =>
          parseFloat(captions[n]?.label.split('· ')[1] ?? String(end));
        return {
          ...f,
          words:
            pos < 0
              ? 0
              : Math.max(2, Math.round((sec(pos + 1) - sec(pos)) * 2.45)),
        };
      }),
  }));
}
export function scriptText(template: Style, edits: Record<string, string>) {
  return slots(template)
    .map((s) =>
      s.fields
        .filter((f) => f.words)
        .map((f) => edits[f.key] ?? f.initial)
        .join(' '),
    )
    .join('\n');
}

export const writing = z.object({
  angle: z.string().trim().min(1).max(300),
  narration: z.string().trim().min(1).max(3500),
  review: z.string().trim().min(1).max(1500),
});
export const normal = (s: string) => s.trim().replace(/\s+/g, ' ');
export const count = (s: string) =>
  normal(s) ? normal(s).split(' ').length : 0;
// Dynamic programming keeps word order, balancing reading speed and natural breaks.
export function splitNarration(style: Style, text: string) {
  const words = normal(text).split(' ');
  const fields = slots(style).flatMap((s) => s.fields.filter((f) => f.words));
  const n = words.length;
  if (n < fields.length || n > (style === 'T01' ? 180 : 135))
    throw Error('Panjang narasi tidak sesuai untuk durasi ini.');
  const total = fields.reduce((a, f) => a + f.words, 0);
  let quoted = false;
  const inQuote = words.map((w) => {
    if ((w.match(/[“”"]/g)?.length ?? 0) % 2) quoted = !quoted;
    return quoted;
  });
  const costs = Array.from({ length: fields.length + 1 }, () =>
    Array<number>(n + 1).fill(Infinity),
  );
  const prev = costs.map((a) => a.map(() => -1));
  costs[0][0] = 0;
  fields.forEach((f, i) => {
    const ideal = (f.words * n) / total;
    for (let j = i; j < n; j++) {
      if (!Number.isFinite(costs[i][j])) continue;
      for (
        let k = j + 1;
        k <= Math.min(n, j + Math.ceil(f.words * 1.5) + 1);
        k++
      ) {
        const line = words.slice(j, k).join(' ');
        if (line.length > 300) break;
        // Prefer whole clauses. Do not strand a discourse marker on the previous cue.
        const ending = /[.!?…][”"’)]*$/u;
        const comma = /[,;:][”"’)]*$/u;
        const lead =
          /^(pertama|kedua|ketiga|keempat|akhirnya|kadang-kadang|lama-kelamaan|sebaliknya|contohnya|sebenarnya|namun|kemudian|jadi|sebab itu|selepas itu|dalam diam),$/i;
        const dangling =
          /\b(dan|yang|di|ke|daripada|untuk|dengan|sebab|atau|pada|dalam|tetapi|apabila|kalau|bila|setiap|seperti|kerana|semasa|supaya|tak|akan|masih|sudah|mula|terlalu|tentang|sejak|lebih|dari|ada)$/i;
        const tail = words.slice(Math.max(j, k - 2), k).join(' ');
        const marker = lead.test(words[k - 1]) || lead.test(tail);
        const nextLead =
          lead.test(words[k] || '') ||
          lead.test(words.slice(k, k + 2).join(' '));
        const isolated =
          k - j > 1 && ending.test(words[k - 2]) && !ending.test(words[k - 1]);
        const insideQuote = inQuote[k - 1];
        const penalty =
          k === n
            ? 0
            : insideQuote
              ? 12
              : marker
                ? 100
                : isolated
                  ? 12
                  : nextLead
                    ? 0
                    : ending.test(line)
                      ? 0
                      : comma.test(line)
                        ? 1.2
                        : dangling.test(line)
                          ? 9
                          : 3.5;
        const score =
          costs[i][j] +
          (k - j - ideal) ** 2 / Math.max(1, ideal * 0.55) +
          penalty +
          Math.max(0, line.length - 78) * 0.12;
        if (score < costs[i + 1][k]) {
          costs[i + 1][k] = score;
          prev[i + 1][k] = j;
        }
      }
    }
  });
  const edits: Record<string, string> = {};
  let at = n;
  for (let i = fields.length - 1; i >= 0; i--) {
    const start = prev[i + 1][at];
    if (start < 0) throw Error('Semak panjang perkataan dalam skrip.');
    edits[fields[i].key] = words.slice(start, at).join(' ');
    at = start;
  }
  if (normal(scriptText(style, edits)) !== normal(text))
    throw Error('Narasi tidak lengkap.');
  return edits;
}
