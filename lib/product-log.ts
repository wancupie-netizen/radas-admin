import { z } from 'zod';
import { productSchema, settingsSchema } from './prompt-studio';
import { niches, optionsSchema, platforms } from './posting';
import type { SummaryInput } from './prompt-summary';

const draft = z.object({
  text: z.string().max(40000),
  hookId: z.string().max(50),
  template: z.string().max(8000),
});
const line = z.string().max(800);
// Accept edits such as an intentionally cleared shot, without accepting image payloads.
export const snapshotSchema = z
  .object({
    product: productSchema.extend({ name: z.string().trim().min(1).max(800) }),
    source: optionsSchema.shape.link,
    settings: settingsSchema.innerType(),
    script: z
      .object({
        hooks: z.array(line).length(3),
        body: z.string().max(2000),
        shots: z.array(line).min(2).max(10),
      })
      .optional(),
    selected: z.number().int().min(0).max(2),
    prompt: z.string().max(80000),
    drafts: z.record(z.enum(platforms), draft),
    posting: optionsSchema.transform((o) => ({ ...o, verified: false })),
    postFrom: z.union([z.literal(1), z.literal(3)]),
  })
  .strict()
  .refine((s) => s.postFrom === 1 || !!s.script);
export type Snapshot = z.infer<typeof snapshotSchema>;

export function toSummary({
  product,
  source,
  settings,
  script,
  selected,
  prompt,
  drafts,
  posting,
}: Snapshot): SummaryInput {
  return {
    product,
    source,
    affiliate: posting.link,
    drafts,
    video: script ? { settings, script, selected, prompt } : undefined,
  };
}

export const logId = z.string().uuid();
export const logRowSchema = z.object({
  id: logId,
  version: logId,
  name: z.string().min(1).max(800),
  niche: z.enum(niches),
  created: z.number().int(),
  updated: z.number().int(),
});
export type LogRow = z.infer<typeof logRowSchema>;
export type LogEntry = { row: LogRow; data: Snapshot };
export const mutationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    id: logId,
    version: logId.nullable(),
    data: snapshotSchema,
  }),
  z.object({ action: z.literal('delete'), id: logId, version: logId }),
]);
export type Mutation = z.infer<typeof mutationSchema>;

export const logQuery = z.object({
  q: z.string().max(800).default(''),
  category: z.union([z.enum(niches), z.literal('')]).default(''),
  sort: z.enum(['new', 'old']).default('new'),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
});
export type Query = z.infer<typeof logQuery>;
export const pageSize = 20;
export function filterRows(rows: LogRow[], { q, category, sort, page }: Query) {
  const term = q.trim().toLowerCase();
  const matches = rows.filter(
    (r) => (!category || r.niche === category) && r.name.toLowerCase().includes(term),
  );
  matches.sort((a, b) => (sort === 'old' ? a.created - b.created : b.created - a.created));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(page, pages);
  return {
    total: rows.length,
    matched: matches.length,
    page: current,
    pages,
    rows: matches.slice((current - 1) * pageSize, current * pageSize),
  };
}
export type LogList = ReturnType<typeof filterRows>;
