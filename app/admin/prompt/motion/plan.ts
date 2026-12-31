import { z } from 'zod';
import { storyboard, type Style } from './project';
export const objectives = [
  'Pendidikan dan hiburan',
  'Galakkan perkongsian',
  'Kesedaran produk',
  'Jualan lembut',
] as const;
export const brief = z.object({
  topic: z.string().trim().min(3).max(140),
  audience: z.string().trim().min(2).max(120),
  objective: z.enum(objectives),
  source: z.string().max(4500),
  notes: z.string().max(700),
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
