import { z } from 'zod';

export const options = {
  duration: ['15', '10', '30', '60'],
  ratio: ['9:16', '16:9', '1:1'],
  language: ['Melayu Malaysia', 'English'],
  audio: ['Dialog', 'Voiceover', 'Senyap'],
  concept: [
    'UGC Review',
    'First Person POV',
    'Problem Solution',
    'Storytelling',
    'Husband & Wife',
    'Product Demo',
    'Faceless',
    'Soft Selling',
    'Hard Selling',
    'Cinematic Ads',
    'Unboxing',
    'Custom',
  ],
  character: ['Wanita', 'Lelaki', 'Tanpa wajah', 'Pasangan', 'Custom'],
  camera: ['Handheld', 'POV', 'Cinematic', 'Static'],
  style: ['Natural UGC', 'Professional', 'Cinematic'],
  model: ['Omni Flash', 'Seedance', 'Custom'],
} as const;

export const settingsSchema = z
  .object({
    duration: z.enum(options.duration),
    ratio: z.enum(options.ratio),
    language: z.enum(options.language),
    audio: z.enum(options.audio),
    concept: z.enum(options.concept),
    character: z.enum(options.character),
    camera: z.enum(options.camera),
    style: z.enum(options.style),
    model: z.enum(options.model),
    notes: z.string().trim().max(1000),
  })
  .refine((s) => ![s.model, s.concept, s.character].some((v) => v === 'Custom') || !!s.notes);
export type Settings = z.infer<typeof settingsSchema>;
export const defaults = Object.fromEntries([
  ...Object.entries(options).map(([k, v]) => [k, v[0]]),
  ['notes', ''],
]) as Settings;

const field = z.string().trim().max(800);
const line = field.min(1);
export const productSchema = z.object({
  name: field,
  price: field,
  appearance: field,
  facts: field,
  audience: field,
  problem: field,
  angle: field,
  demo: field,
});
export type Product = z.infer<typeof productSchema>;
export const confirmed = productSchema.refine((p) => !!p.name && !!(p.facts || p.appearance));
export const hooksSchema = z.object({ hooks: z.array(line).length(3) });
export const scriptSchema = hooksSchema.extend({
  body: z.string().trim().min(1).max(2000),
  shots: z.array(line).min(2).max(10),
});
export type Script = z.infer<typeof scriptSchema>;
export const visualsSchema = z.object({ direction: line, scenes: z.array(line).min(2).max(10) });
const input = z.object({ product: confirmed, settings: settingsSchema });
export const requestSchema = z.discriminatedUnion('task', [
  z.object({
    task: z.literal('analyze'),
    url: z.string().trim().max(3000),
    notes: z.string().trim().max(4000),
    images: z
      .array(
        z
          .string()
          .max(1500000)
          .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/),
      )
      .max(2),
  }),
  input.extend({ task: z.literal('script') }),
  input.extend({ task: z.literal('hooks'), body: z.string().trim().min(1).max(2000) }),
  input.extend({
    task: z.literal('prompt'),
    hook: line,
    body: z.string().trim().min(1).max(2000),
    shots: scriptSchema.shape.shots,
  }),
]);
export type StudioRequest = z.infer<typeof requestSchema>;
export type PromptInput = Extract<StudioRequest, { task: 'prompt' }>;

export function timeRange(duration: string, i: number, n: number) {
  const at = (index: number) => Math.round((Number(duration) * index) / n);
  return at(i) + '–' + at(i + 1) + 's';
}

export function renderPrompt(data: PromptInput, visuals: z.infer<typeof visualsSchema>) {
  const { product: p, settings: s, hook, body } = data;
  const silent = s.audio === 'Senyap';
  const faceless = s.character === 'Tanpa wajah' || s.concept === 'Faceless';
  return [
    'Create a ' +
      s.duration +
      '-second ' +
      s.ratio +
      ' ' +
      s.style +
      ' product video. ' +
      'Concept: ' +
      s.concept +
      '. Camera: ' +
      s.camera +
      '.',
    'PRODUCT\n' +
      [p.name, p.appearance].filter(Boolean).join(' — ') +
      '\nMatch the product reference exactly if attached. Preserve shape, scale, label, spelling, colours and packaging throughout. Do not invent details.',
    'DIRECTION\n' + visuals.direction + (faceless ? ' Keep all faces out of frame.' : ''),
    'SHOT LIST\n' +
      visuals.scenes
        .map((scene, i, arr) => timeRange(s.duration, i, arr.length) + '  ' + scene)
        .join('\n'),
    silent
      ? 'VISUAL BEATS ONLY\n' + hook + '\n' + body + '\nSilent video. No speech, narration or sound.'
      : 'AUDIO\n' +
        (s.audio === 'Voiceover' || faceless
          ? 'Off-camera voiceover, no lip movement'
          : 'On-camera dialogue, precise natural lip sync') +
        ' in ' +
        (s.language === 'English'
          ? 'English'
          : 'conversational Malaysian Malay, local Malaysian accent') +
        '. Use exactly these words:\n' +
        hook +
        '\n' +
        body,
    'Natural motion and anatomically correct hands. Maintain character, lighting and object continuity. No subtitles, text overlays, watermarks or background music.',
  ].join('\n\n');
}
