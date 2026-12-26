import { z } from 'zod';
import { confirmed, type Product } from './prompt-studio';

export const techniques = [
  'Semua teknik',
  'Rasa ingin tahu',
  'Masalah & penyelesaian',
  'Fungsi & manfaat',
  'Harga & nilai',
  'Pengalaman peribadi',
  'Bukti sosial',
  'Sasaran pembeli',
  'FOMO & segera',
  'Selera & deria',
  'Ajakan membeli',
  'Pendek & Gen-Z',
];
export const niches = [
  'Umum',
  'Barang rumah',
  'Makanan & minuman',
  'Fesyen wanita',
  'Fesyen lelaki',
  'Kecantikan & skincare',
  'Kesihatan & penjagaan diri',
  'Produk lelaki',
  'Gadget & elektronik',
  'Automotif',
  'Ibu & anak',
  'Buku & pendidikan',
  'Produk digital',
] as const;
export const platforms = ['Facebook', 'Instagram', 'Threads'] as const;
export type Platform = (typeof platforms)[number];
export const choices = {
  mode: ['Auto Smart', 'Random', 'Manual'],
  format: ['Flexible', 'Strict'],
  style: ['Santai', 'Storytelling', 'Profesional', 'Soft sell', 'Hard sell'],
  length: ['Pendek', 'Sederhana', 'Panjang'],
  language: ['Melayu Malaysia', 'English'],
} as const;
const id = z.string().regex(/^[A-Za-z0-9-]{1,50}$/);
export const hookFields = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(320)
    .refine(
      (s) =>
        !/[#[\]]/.test(
          s.replace(/\[(produk|harga|masalah|kategori|sasaran|makanan|jenis makanan)\]/gi, ''),
        ) && !/https?:\/\/|www\./i.test(s),
    ),
  niche: z.enum(niches),
  technique: z
    .number()
    .int()
    .min(1)
    .max(techniques.length - 1),
  proof: z.boolean(),
  active: z.boolean(),
});
export const bookSchema = z
  .array(
    hookFields.extend({
      id,
      uses: z.number().int().nonnegative(),
      last: z.number().int().nonnegative(),
    }),
  )
  .max(1500);
export type Hook = z.infer<typeof bookSchema>[number];
export type HookFields = z.infer<typeof hookFields>;
export const editSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), id: id.optional(), values: hookFields, version: z.string() }),
  z.object({ action: z.literal('delete'), id, version: z.string() }),
]);
export type Edit = z.infer<typeof editSchema>;
export const optionsSchema = z.object({
  niche: z.enum(niches),
  technique: z
    .number()
    .int()
    .min(0)
    .max(techniques.length - 1),
  mode: z.enum(choices.mode),
  format: z.enum(choices.format),
  style: z.enum(choices.style),
  length: z.enum(choices.length),
  language: z.enum(choices.language),
  manual: z.string().max(50),
  verified: z.boolean(),
  emoji: z.boolean(),
  tags: z.boolean(),
  cta: z.string().trim().max(200),
  notes: z.string().trim().max(800),
  link: z
    .string()
    .trim()
    .max(3000)
    .refine((s) => {
      if (!s) return true;
      try {
        const u = new URL(s);
        return /^https:\/\/\S+$/i.test(s) && !u.username && !u.password;
      } catch {
        return false;
      }
    }),
});
export type Options = z.infer<typeof optionsSchema>;
export const initialOptions: Options = {
  niche: 'Umum',
  technique: 0,
  mode: 'Auto Smart',
  format: 'Flexible',
  style: 'Santai',
  length: 'Pendek',
  language: 'Melayu Malaysia',
  manual: '',
  verified: false,
  emoji: false,
  tags: false,
  cta: '',
  notes: '',
  link: '',
};
export const postsSchema = z.object({
  action: z.literal('posts'),
  product: confirmed,
  script: z.string().max(3000),
  options: optionsSchema,
  platforms: z
    .array(z.enum(platforms))
    .min(1)
    .max(3)
    .refine((a) => new Set(a).size === a.length),
  version: z.string(),
});
export type PostInput = z.infer<typeof postsSchema>;
export type Library = { hooks: Hook[]; version: string };
export type Draft = { text: string; hookId: string; template: string };
export type Drafts = Partial<Record<Platform, Draft>>;

export function guessNiche(product: Product): Options['niche'] {
  const name = product.name.toLowerCase();
  if (
    /kek|cake|kopi|tiramisu|coklat|makanan|sambal|biskut|snek|nasi|minuman|kuih|roti|keropok/.test(name)
  )
    return 'Makanan & minuman';
  if (/rumah|rak |dapur|almari|pinggan|penyapu|vakum|mop |langsir|tilam|bantal/.test(name))
    return 'Barang rumah';
  if (/kipas|telefon|earbud|usb|charger|gadget/.test(name)) return 'Gadget & elektronik';
  if (/buku|ebook/.test(name)) return 'Buku & pendidikan';
  if (/minyak urut|dhab gold/.test(name)) return 'Kesihatan & penjagaan diri';
  if (/tudung|jubah|kurung/.test(name)) return 'Fesyen wanita';
  if (/kereta|motor/.test(name)) return 'Automotif';
  return 'Umum';
}
export function fillHook(h: Hook, p: Product, niche: string) {
  const vars: Record<string, string> = {
    produk: p.name,
    harga: p.price,
    masalah: p.problem,
    kategori: niche === 'Umum' ? p.name : niche.toLowerCase(),
    sasaran: p.audience,
    makanan: p.name,
    'jenis makanan': p.name,
  };
  return h.text.replace(/\[([^\]]+)\]/g, (match, k: string) => vars[k.toLowerCase()]?.trim() || match);
}

export function matching(hooks: Hook[], o: Options) {
  return hooks.filter(
    (h) =>
      h.active &&
      (h.niche === 'Umum' || h.niche === o.niche) &&
      (!o.technique || h.technique === o.technique),
  );
}
export function strictIssue(h: Hook, p: Product, o: Options) {
  if (o.format !== 'Strict') return '';
  const text = fillHook(h, p, o.niche);
  if (/\[[^\]]+\]/.test(text)) return 'Lengkapkan ruang dalam kurungan atau pilih hook lain.';
  if (/beg kuning|tiktok shop/i.test(text)) return 'Gunakan Flexible untuk sesuaikan CTA TikTok.';
  if (/link dekat bawah/i.test(text) && !o.link) return 'Masukkan link atau pilih hook lain.';
  if (h.proof && !(o.mode === 'Manual' && o.verified))
    return 'Sahkan dakwaan hook atau gunakan Flexible.';
  return '';
}

// A batch counts as one use. Avoid the most recent template when alternatives exist.
export function shortlist(hooks: Hook[], p: Product, o: Options) {
  const valid = matching(hooks, o).filter((h) => !strictIssue(h, p, o));
  if (o.mode === 'Manual') return valid.filter((h) => h.id === o.manual);
  const last = Math.max(0, ...valid.map((h) => h.last));
  const pool = valid.length > 1 && last ? valid.filter((h) => h.last !== last) : valid;
  const shuffled = pool.length ? pool : valid;
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (o.mode === 'Random') return shuffled.slice(0, 1);
  return shuffled
    .sort((a, b) => a.uses - b.uses || Number(a.niche === 'Umum') - Number(b.niche === 'Umum'))
    .slice(0, 12);
}
