import warm from './T01.json';
import blue from './T09.json';

export const styles = { T01: 'Warm Storytelling', T09: 'Soft Blue Lifestyle' };
export type Style = keyof typeof styles;
export type Draft = {
  id: string;
  name: string;
  template: Style;
  edits: Record<string, string>;
};
type Field = { key: string; label: string; initial: string };
type Scene = { title: string; start: number; fields: Field[] };
const field = (key: string, label: string, value: string | number): Field => ({
  key,
  label,
  initial: String(value),
});
const pair = (key: string, values: string[]) =>
  values.map((v, i) => field(key + '.' + i, i ? 'Penekanan' : 'Tajuk', v));
const book = [
  pair('intro', blue.intro).concat(
    field('credit', 'Notifikasi', blue.credit),
    field('balance', 'Label baki', blue.balance),
  ),
  pair('question', blue.question),
  [
    field('statement', 'Tajuk', blue.statement),
    field('amount', 'Jumlah awal (RM)', blue.amount),
    ...blue.expenses.flatMap(([label, n], i) => [
      field('expenses.' + i + '.0', 'Perkara ' + (i + 1), label),
      field('expenses.' + i + '.1', 'Potongan (RM)', n),
    ]),
  ],
  [],
  pair('title', blue.title).concat(field('author', 'Penulis', blue.author)),
  ...[0, 3].map((start) =>
    blue.items
      .slice(start, start === 0 ? 3 : 7)
      .map(([v], i) =>
        field('items.' + (i + start) + '.0', 'Item ' + (i + start + 1), v),
      ),
  ),
  pair('ending', blue.ending).concat(field('cta', 'Ajakan', blue.cta)),
];
const scenes: Record<Style, Scene[]> = {
  T01: warm.scenes.map(([start, , a, b], i) => ({
    start: Number(start),
    title: String(a),
    fields: [
      field('scenes.' + i + '.2', 'Tajuk', a),
      field('scenes.' + i + '.3', 'Penekanan', b),
      ...(i === 0
        ? [
            field('brand', 'Jenama', warm.brand),
            field('episode', 'Episod', warm.episode),
          ]
        : []),
      ...Object.entries(warm.details[i])
        .filter(([k]) => k !== 'layout')
        .map(([k, v]) =>
          field(
            'details.' + i + '.' + k,
            (
              {
                line: 'Teks',
                line2: 'Teks kedua',
                from: 'Dari',
                to: 'Ke',
                source: 'Sumber',
                units: 'Titik carta',
                label: 'Label',
                description: 'Huraian',
                count: 'Angka',
              } as Record<string, string>
            )[k] || k,
            v,
          ),
        ),
    ],
  })),
  T09: [
    'Pembukaan',
    'Soalan',
    'Belanja',
    'Klip cerita',
    'Produk',
    'Senarai I',
    'Senarai II',
    'Penutup',
  ].map((title, i) => ({ title, start: blue.beats[i], fields: book[i] })),
};
for (const style of ['T01', 'T09'] as const) {
  const list = scenes[style];
  (style === 'T01' ? warm : blue).captions.forEach(([s, v], i) => {
    const scene = list.filter((x) => x.start <= Number(s)).pop()!;
    scene.fields.push(
      field('captions.' + i + '.1', 'Sari kata · ' + s + 's', v),
    );
  });
}
export function storyboard(style: Style) {
  return scenes[style];
}
export function makeProject(d: Draft) {
  if (!d.name.trim()) throw Error('Masukkan nama projek.');
  const props = structuredClone(d.template === 'T01' ? warm : blue);
  // Apply only template-defined paths. Timing and layout remain owned by the desktop engine.
  for (const scene of scenes[d.template])
    for (const f of scene.fields) {
      const value = d.edits[f.key] ?? f.initial;
      if (value.length > 300) throw Error('Had 300 aksara setiap medan.');
      const path = f.key.split('.'),
        key = path.pop()!;
      let node = props as unknown as Record<string, unknown>;
      for (const part of path) node = node[part] as Record<string, unknown>;
      if (typeof node[key] === 'number') {
        if (!value.trim() || !Number.isFinite(Number(value)))
          throw Error('Semak angka di ' + scene.title);
        node[key] = Number(value);
      } else node[key] = value;
    }
  if ('amount' in props) {
    if (
      props.amount <= 0 ||
      props.expenses.some((x) => Number(x[1]) < 0) ||
      props.expenses.reduce((n, x) => n + Number(x[1]), 0) > props.amount
    )
      throw Error('Semak jumlah dan potongan dalam babak Belanja.');
  } else {
    const units = Number(props.details[6].units);
    if (!Number.isInteger(units) || units < 1 || units > 91)
      throw Error('Carta babak 7 memerlukan 1–91 titik.');
  }
  return { id: d.id, name: d.name.trim(), template: d.template, props };
}
