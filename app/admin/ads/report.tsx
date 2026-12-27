import { ArrowLeft, CopyPlus } from 'lucide-react';
import {
  objective,
  techniques,
  groups,
  parts,
  audiences,
  strategyLabels,
  reviewLabels,
  copyText,
  type Campaign,
  type Metrics,
} from '../../../lib/ads';
import { fields } from '../../../lib/prompt-summary';
import { CopyButton } from '../prompt/copy-button';
import { Artwork, Review } from './creative';
import { CalculatorPanel, Performance } from './numbers';

export function Report({
  d,
  edit,
  save,
  status,
  setMetrics,
  clone,
}: {
  d: Campaign;
  edit: (s: number) => void;
  save: () => void;
  status: string;
  setMetrics: (m: Metrics) => void;
  clone: () => void;
}) {
  const cfg = d.config;
  const list = (labels: readonly string[], values: string[]) =>
    labels
      .map((s, i) => (values[i] ? s + ' — ' + values[i] : ''))
      .filter(Boolean)
      .join('\n');
  const sections = [
    [
      'Maklumat produk',
      list(
        Object.values(fields),
        (Object.keys(fields) as (keyof typeof fields)[]).map((k) => d.product[k]),
      ) +
        '\n' +
        d.source,
      1,
    ],
    [
      'Campaign',
      [
        ...objective(cfg),
        cfg.destination + ' · ' + cfg.region + ' · RM' + cfg.budget + ' sehari × ' + cfg.days + ' hari',
        cfg.target,
        cfg.offer,
        list(strategyLabels, d.plan.strategy),
      ]
        .filter(Boolean)
        .join('\n'),
      2,
    ],
    ...d.plan.audience.map((a, i) => ['Ad Set · ' + groups[i], list(audiences, a), 3]),
    ...d.plan.ads.map((ad, i) => [
      'Ad ' + (i + 1) + ' · ' + techniques[i] + (i === d.chosen ? ' · Pilihan' : ''),
      list(parts, ad),
      4,
    ]),
    ['Prompt NexaBot', d.plan.video, 5],
    ['Arahan visual', d.creative.concept + ' · ' + d.creative.format + '\n' + d.creative.prompt, 5],
    ...(d.review ? [['Semakan AI', list(reviewLabels, d.review), 5]] : []),
  ] as [string, string, number][];
  const all = sections.map(([title, body]) => title + '\n' + body).join('\n\n');
  return (
    <div className="ps-summary">
      <div className="ps-head">
        <div>
          <h2>Rumusan kempen</h2>
          <p role="status">{status}</p>
        </div>
        <CopyButton primary text={all} label="Salin pelan iklan" />
      </div>
      <div className="ps-row">
        <button onClick={save}>Simpan kempen</button>
        <button onClick={clone}>
          <CopyPlus />
          Salin sebagai kempen baharu
        </button>
      </div>
      <section>
        <h2>Iklan pilihan · {d.chosen + 1}</h2>
        {d.image && <Artwork image={d.image} />}
        <div className="ps-summary-text">{copyText(d.plan.ads[d.chosen])}</div>
        <div className="ps-row">
          <CopyButton label="Salin teks iklan" text={copyText(d.plan.ads[d.chosen])} />
          <button onClick={() => edit(4)}>Edit iklan</button>
        </div>
      </section>
      <CalculatorPanel c={cfg} />
      <Performance config={cfg} metrics={d.metrics} set={setMetrics} save={save} />
      <section>
        <Review data={d} />
        <p>
          Semak tawaran, pautan, CTA, akaun, hak visual dan event sebelum terbit secara manual dalam Meta
          Ads Manager.
        </p>
      </section>
      {sections.map(([title, body, step]) => (
        <section key={title}>
          <div className="ps-head">
            <h2>{title}</h2>
            <div className="ps-row">
              <button onClick={() => edit(step)}>Edit</button>
              <CopyButton label="Salin" text={body} />
            </div>
          </div>
          <div className="ps-summary-text">{body}</div>
        </section>
      ))}
      <button onClick={() => edit(5)}>
        <ArrowLeft />
        Kembali ke visual
      </button>
    </div>
  );
}
