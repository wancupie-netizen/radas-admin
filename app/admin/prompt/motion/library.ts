import { outline } from './plan';
import { z } from 'zod';
import { storyboard } from './project';
export const stages = [
  'Draf',
  'Semakan',
  'Lulus',
  'Render',
  'Selesai',
] as const;
export const brands = [
  'Teratak Isteri Malam',
  'Buku Rezeki',
  'Dhab Gold',
  'RADAS',
  'Biscotto Malaysia',
  'Affiliate',
  'YouTube Faceless',
];
export const draft = z
  .object({
    id: z.string().uuid(),
    template: z.enum(['T01', 'T09']),
    name: z.string().max(80),
    edits: z.record(z.string().max(60), z.string().max(300)),
    brand: z.string().min(1).max(60),
    stage: z.enum(stages),
    outline: outline.optional(),
  })
  .strict()
  .refine((d) => {
    const keys = new Set(
      storyboard(d.template).flatMap((s) => s.fields.map((f) => f.key)),
    );
    return Object.keys(d.edits).every((k) => keys.has(k));
  });
export type Project = z.infer<typeof draft>;
export type Revision = { version: string; time: number };
export type Entry = {
  data: Project;
  version: string | null;
  time: number;
  history: Revision[];
};
export type Library = { rows: Entry[]; categories: string[] };
export const mutation = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    data: draft,
    version: z.string().uuid().nullable(),
  }),
  z.object({
    action: z.literal('delete'),
    id: z.string().uuid(),
    version: z.string().uuid(),
  }),
  z.object({
    action: z.literal('brand'),
    name: z.string().trim().min(1).max(60),
  }),
]);
