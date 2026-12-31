import { z } from 'zod';
import { storyboard, type Style } from './project';
export const objectives = [
  'Pendidikan dan hiburan',
  'Galakkan perkongsian',
  'Kesedaran produk',
  'Jualan lembut',
] as const;
export const notesLimit = 5000;
export const brief = z.object({
  topic: z.string().trim().min(3).max(140),
  audience: z.string().trim().min(2).max(120),
  objective: z.enum(objectives),
  source: z.string().max(4500),
  notes: z.string().max(notesLimit),
});
export const outline = z
  .object({
    topic: z.string().max(140),
    audience: z.string().max(120),
    objective: z.enum(objectives),
    angle: z.string().max(300),
    review: z.string().max(500),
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
        const penalty = /[.!?…][”"’]?$/u.test(line)
          ? 0
          : /[,;:][”"’]?$/u.test(line)
            ? 0.45
            : /\b(dan|yang|di|ke|daripada|untuk|dengan|sebab|atau|pada|dalam)$/i.test(
                  line,
                )
              ? 3
              : 1.4;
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
