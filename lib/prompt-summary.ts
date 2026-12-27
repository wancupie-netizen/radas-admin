import { timeRange, type Product, type Script, type Settings } from './prompt-studio';
import { platforms, type Drafts } from './posting';

export const labels = {
  concept: 'Konsep',
  model: 'Model sasaran',
  character: 'Watak',
  audio: 'Audio',
  language: 'Bahasa',
  camera: 'Kamera',
  style: 'Gaya visual',
  ratio: 'Nisbah',
  duration: 'Durasi',
};

export const fields = {
  name: 'Nama produk',
  price: 'Harga',
  appearance: 'Rupa dan pembungkusan',
  facts: 'Ciri dan kelebihan',
  audience: 'Sasaran penonton',
  problem: 'Masalah pelanggan',
  angle: 'Sudut jualan',
  demo: 'Cara demonstrasi',
};

export type SummaryInput = {
  product: Product;
  source: string;
  affiliate: string;
  video?: { settings: Settings; script: Script; selected: number; prompt: string };
  drafts: Drafts;
};

type Part = {
  title: string;
  text: string;
  step: 1 | 2 | 3 | 4;
  target: string;
  copy?: string;
};

function describe<T extends string>(names: Record<T, string>, values: Record<T, string>) {
  return (Object.keys(names) as T[])
    .filter((k) => values[k].trim())
    .map((k) => names[k] + ': ' + values[k].trim());
}

export function buildSummary({ product, source, affiliate, video, drafts }: SummaryInput) {
  const info = describe(fields, product);
  if (source && source !== affiliate)
    info.push((affiliate ? 'Link sumber: ' : 'Link produk / affiliate: ') + source);
  if (affiliate) info.push('Link affiliate: ' + affiliate);
  const parts: Part[] = [
    { title: 'Maklumat produk', text: info.join('\n'), step: 1, target: 'ps-product' },
  ];
  if (video) {
    const { settings, script, selected, prompt } = video;
    const silent = settings.audio === 'Senyap';
    const { notes, ...choices } = settings;
    const details = describe(labels, { ...choices, duration: settings.duration + 's' });
    if (notes.trim()) details.push('Arahan tambahan: ' + notes.trim());
    const hook = script.hooks[selected] || '';
    const shots = script.shots
      .map((shot, i) =>
        shot.trim() ? timeRange(settings.duration, i, script.shots.length) + ' · ' + shot : '',
      )
      .filter(Boolean);
    parts.push(
      { title: 'Tetapan video', text: details.join('\n'), step: 1, target: 'ps-settings' },
      {
        title: silent ? 'Pembukaan visual' : 'Hook video',
        text: hook,
        step: 2,
        target: 'ps-script',
      },
      // Individual script copies include the opening. Bulk copies already have it above.
      {
        title: silent ? 'Aksi seterusnya' : 'Sambungan skrip',
        text: script.body,
        copy: [hook, script.body].filter(Boolean).join('\n'),
        step: 2,
        target: 'ps-script',
      },
      { title: 'Storyboard', text: shots.join('\n\n'), step: 2, target: 'ps-shots' },
      { title: 'Prompt video', text: prompt, step: 3, target: 'ps-prompt' },
    );
  }
  for (const platform of platforms) {
    parts.push({
      title: platform,
      text: drafts[platform]?.text || '',
      step: 4,
      target: 'post-' + platform,
    });
  }
  const sections = parts.filter((part) => part.text.trim());
  return { sections, all: sections.map((part) => part.title + '\n' + part.text).join('\n\n') };
}
