import { z } from 'zod';
import { confirmed } from './prompt-studio';
import { niches, optionsSchema } from './posting';

export const destinations = ['Website', 'WhatsApp', 'Shopee', 'Affiliate', 'Facebook Page'] as const;
export const formats = ['4:5', '1:1', '9:16'] as const;
export const concepts = [
  'Product Hero',
  'Lifestyle',
  'Problem Solution',
  'UGC',
  'Infografik',
  'Promosi',
  'Premium',
] as const;
export const techniques = [
  'Masalah & penyelesaian',
  'Storytelling',
  'Manfaat',
  'Jualan langsung',
  'Rasa ingin tahu',
] as const;
export const groups = ['Broad', 'Minat', 'Retargeting'] as const;
export const audiences = [
  'Siapa dan mengapa',
  'Masalah & halangan',
  'Cadangan sasaran',
  'Sudut jualan',
] as const;
export const parts = ['Hook', 'Primary Text', 'Headline', 'Description', 'CTA', 'Idea visual'] as const;
export const strategyLabels = [
  'Strategi',
  'Struktur kempen',
  'Penempatan',
  'Pelan ujian',
  'Perkara untuk disahkan',
] as const;
export const metricsLabels = {
  spend: 'Belanja (RM)',
  impressions: 'Paparan',
  clicks: 'Klik pautan',
  orders: 'Jualan disahkan',
  income: 'Hasil sebenar (RM)',
};
export const defaultMetrics = { spend: '', impressions: '', clicks: '', orders: '', income: '' };
export const defaults = {
  destination: 'Website' as (typeof destinations)[number],
  region: 'Malaysia',
  purchase: false,
  goal: 'Engagement' as 'Engagement' | 'Awareness',
  budget: '20',
  days: '5',
  price: '',
  cost: '',
  commission: '',
  profit: '',
  target: '',
  offer: '',
  niche: 'Umum' as (typeof niches)[number],
  tone: 'Santai',
  hook: '',
  language: 'Melayu Malaysia',
};
const amount = z
  .string()
  .max(15)
  .regex(/^(?:\d{1,9}(?:\.\d{1,2})?)?$/);
const count = z.string().regex(/^\d{0,12}$/);
export const link = optionsSchema.shape.link;
export const configSchema = z.object({
  destination: z.enum(destinations),
  region: z.string().trim().min(1).max(160),
  purchase: z.boolean(),
  goal: z.enum(['Engagement', 'Awareness']),
  budget: amount.refine((v) => Number(v) > 0),
  days: count.refine((v) => Number(v) > 0 && Number(v) <= 365),
  price: amount,
  cost: amount,
  commission: amount,
  profit: amount,
  target: link,
  offer: z.string().max(650),
  niche: z.enum(niches),
  tone: z.string().max(60),
  hook: z.string().max(320),
  language: z.string().max(40),
});
export type Config = z.infer<typeof configSchema>;
export const photo = z
  .string()
  .max(2100000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/);
const line = z.string().max(3600);
export const reviewLabels = [
  'Kategori produk',
  'Teks & dakwaan',
  'Visual',
  'Halaman destinasi',
  'Langkah pembetulan',
];
export const briefSchema = z.object({ product: confirmed, config: configSchema });
export const planSchema = z.object({
  strategy: z.array(line).length(strategyLabels.length),
  audience: z.array(z.array(line).length(audiences.length)).length(groups.length),
  ads: z.array(z.array(line).length(parts.length)).length(techniques.length),
  video: line,
});
export type Plan = z.infer<typeof planSchema>;
export const metricSchema = z.object({
  spend: amount,
  impressions: count,
  clicks: count,
  orders: count,
  income: amount,
});
export type Metrics = z.infer<typeof metricSchema>;
export const creativeSchema = z.object({
  concept: z.enum(concepts),
  format: z.enum(formats),
  headline: z.string().max(120),
  caption: z.string().max(180),
  cta: z.string().max(45),
  brand: z.string().max(60),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  prompt: line,
});
export type Creative = z.infer<typeof creativeSchema>;
export const campaignSchema = briefSchema.extend({
  source: link,
  plan: planSchema,
  chosen: z.number().int().min(0).max(4),
  creative: creativeSchema,
  image: photo.optional(),
  review: z.array(line).length(5).optional(),
  metrics: metricSchema,
});
export type Campaign = z.infer<typeof campaignSchema>;
export const adTask = z.discriminatedUnion('task', [
  briefSchema.extend({ task: z.literal('plan') }),
  campaignSchema.extend({ task: z.literal('review') }),
]);
export function objective(c: Config) {
  switch (c.destination) {
    case 'Website':
      return c.purchase
        ? [
            'Sales',
            'Website · Purchase',
            'Maksimumkan pembelian yang direkodkan. Uji event Purchase di Events Manager dahulu.',
          ]
        : [
            'Traffic',
            'Website · Landing page views',
            'Ukur lawatan halaman jika tersedia. Klik tempahan belum membuktikan pembelian.',
          ];
    case 'WhatsApp':
      return [
        'Engagement',
        'Messaging apps · WhatsApp',
        'Maksimumkan perbualan. Sambungkan nombor WhatsApp dan rekod tempahan sebenar.',
      ];
    case 'Facebook Page':
      return c.goal === 'Awareness'
        ? ['Awareness', 'Facebook · Reach', 'Maksimumkan capaian dalam kawasan sasaran.']
        : ['Engagement', 'On your ad · Post engagement', 'Uji interaksi dengan posting Page.'];
    default:
      return [
        'Traffic',
        'Website · Link clicks',
        'Semak klik keluar dan padankan dengan laporan jualan atau komisen. Pastikan pautan dan iklan berbayar dibenarkan.',
      ];
  }
}
export function economics(c: Config) {
  const affiliate = c.destination === 'Affiliate';
  const revenue = affiliate ? c.commission : c.price;
  const cost = affiliate ? '0' : c.cost;
  const cents = (v: string) => Math.round(Number(v) * 100);
  const margin = revenue !== '' && cost !== '' ? (cents(revenue) - cents(cost)) / 100 : null;
  const target =
    margin !== null && c.profit !== '' ? (Math.round(margin * 100) - cents(c.profit)) / 100 : null;
  const roas = (v: number | null) => (v !== null && v > 0 ? Number(revenue) / v : null);
  return {
    margin,
    target,
    breakEven: roas(margin),
    targetRoas: roas(target),
    total: (cents(c.budget) * Number(c.days)) / 100,
  };
}
export function evaluate(c: Config, m: Metrics) {
  const { target, margin } = economics(c);
  const ratio = (a: string, b: string, factor = 1) =>
    a !== '' && Number(b) > 0 ? (Number(a) * factor) / Number(b) : null;
  const cpa = ratio(m.spend, m.orders);
  const net =
    m.income !== '' &&
    m.spend !== '' &&
    m.orders !== '' &&
    (c.destination === 'Affiliate' || c.cost !== '')
      ? Number(m.income) -
        Number(m.spend) -
        (c.destination === 'Affiliate' ? 0 : Number(c.cost) * Number(m.orders))
      : null;
  let advice = 'Masukkan belanja dan jumlah jualan yang disahkan untuk menilai kos setiap jualan.';
  if (m.orders !== '' && m.spend !== '' && Number(m.spend) > 0) {
    if (!Number(m.orders))
      advice =
        'Belum ada jualan disahkan. Semak penjejakan, tempahan tertunda dan halaman jualan sebelum tambah bajet.';
    else if (net !== null && net < 0)
      advice =
        'Hasil selepas kos dan iklan negatif. Semak margin dan pertimbangkan jeda sebelum uji semula.';
    else if (margin === null)
      advice = 'Lengkapkan kos dan hasil setiap jualan untuk membandingkan CPA dengan margin.';
    else if (cpa !== null && cpa >= margin)
      advice =
        'CPA mencapai atau melebihi margin anggaran. Semak kos dan uji satu perubahan pada tawaran atau visual.';
    else if (cpa !== null && target !== null && cpa > target)
      advice =
        'CPA di bawah had pulang modal tetapi melebihi sasaran. Uji satu variasi baharu dengan bajet terkawal.';
    else
      advice =
        'CPA di bawah had pulang modal anggaran. Kekalkan ujian dan semak lebih banyak jualan sebelum menaikkan bajet.';
  }
  return {
    cpa,
    net,
    ctr: ratio(m.clicks, m.impressions, 100),
    cpc: ratio(m.spend, m.clicks),
    cpm: ratio(m.spend, m.impressions, 1000),
    roas: ratio(m.income, m.spend),
    advice,
  };
}
export function copyText(ad: string[]) {
  return [ad.slice(0, 2).filter(Boolean).join('\n\n'), ...ad.slice(2, 5)].join('\n\n');
}
export function warnings(d: Campaign) {
  const s = [
    d.config.offer,
    d.product.name,
    d.product.facts,
    ...d.plan.ads.flat(),
    d.creative.headline,
    d.creative.caption,
  ].join(' ');
  const out: string[] = [];
  if (/100\s*%|jamin|confirm |terbukti|pasti |sembuh|guarantee|cure\b/i.test(s))
    out.push('Semak bukti setiap jaminan dan dakwaan hasil.');
  if (/seks|kelakian|ereksi|libido|tenaga batin|penis|sexual|pelangsing|turun berat/i.test(s))
    out.push('Kategori sensitif. Semak kelayakan produk dengan Meta sebelum beriklan.');
  if (
    /anda (?:ada|alami|menghidap|gemuk)|awak (?:ada|alami)|adakah (anda|kau)|your (?:illness|diabetes)/i.test(
      s,
    )
  )
    out.push('Elakkan andaian tentang keadaan peribadi pembaca.');
  if (/stok terhad|sold out|testimoni|saya dah|aku dah|ramai dah/i.test(s))
    out.push('Sahkan stok, pengalaman dan testimoni sebelum digunakan.');
  if (!d.config.target)
    out.push('Destinasi akhir belum diisi. Sahkan pautan atau akaun sebelum terbit.');
  if (!d.image) out.push('Visual akhir belum dipilih.');
  return out;
}
export const size = (ratio: Creative['format']) => ({
  width: 1080,
  height: ratio === '4:5' ? 1350 : ratio === '1:1' ? 1080 : 1920,
});
