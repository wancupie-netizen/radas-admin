import { Calculator, ChartNoAxesCombined } from 'lucide-react';
import { economics, evaluate, metricsLabels, type Config, type Metrics } from '../../../lib/ads';

const fmt = (v: number | null, unit = 'RM') =>
  v === null || !Number.isFinite(v) ? '—' : unit === 'RM' ? 'RM' + v.toFixed(2) : v.toFixed(2) + unit;
function Stats({ items }: { items: Record<string, string> }) {
  return (
    <div className="ad-stats">
      {Object.entries(items).map(([key, value]) => (
        <div key={key}>
          <small>{key}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
export function CalculatorPanel({ c, change }: { c: Config; change?: (v: Partial<Config>) => void }) {
  const affiliate = c.destination === 'Affiliate';
  const e = economics(c);
  const field = (key: 'price' | 'cost' | 'commission' | 'profit', label: string) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        min={0}
        value={c[key]}
        placeholder="RM"
        onChange={(ev) => change?.({ [key]: ev.target.value })}
      />
    </label>
  );
  return (
    <section>
      <h2>
        <Calculator />
        Ads Calculator
      </h2>
      {change && (
        <div className="ps-fields">
          {affiliate ? (
            field('commission', 'Komisen bersih / jualan')
          ) : (
            <>
              {field('price', 'Harga jualan (RM)')}
              {field('cost', 'Kos sebelum iklan (RM)')}
            </>
          )}
          {field('profit', 'Sasaran untung / jualan')}
        </div>
      )}
      <p>
        {affiliate
          ? 'Gunakan komisen bersih yang layak diterima sebagai hasil.'
          : 'Masukkan kos seunit termasuk produk, fi, penghantaran dan kos lain yang ditanggung.'}
      </p>
      <Stats
        items={{
          'Bajet keseluruhan': fmt(e.total),
          'Margin / jualan': fmt(e.margin),
          'CPA pulang modal': fmt(e.margin !== null && e.margin > 0 ? e.margin : null),
          'ROAS pulang modal': fmt(e.breakEven, '×'),
          'Had CPA sasaran': fmt(e.target !== null && e.target > 0 ? e.target : null),
          'ROAS sasaran': fmt(e.targetRoas, '×'),
        }}
      />
      {e.margin !== null && e.margin <= 0 ? (
        <p className="ps-alert">Tiada margin untuk belanja iklan. Semak harga dan kos.</p>
      ) : e.target !== null && e.target <= 0 ? (
        <p className="ps-alert">Sasaran untung menggunakan seluruh margin atau lebih.</p>
      ) : e.margin === null ? (
        <p>Lengkapkan angka untuk mengira had iklan. Gunakan 0 jika kos sifar.</p>
      ) : (
        <p>
          Jika 5 jualan disahkan dengan bajet penuh, anggaran untung selepas iklan ialah{' '}
          {fmt(e.margin * 5 - e.total)}. Ini simulasi.
        </p>
      )}
    </section>
  );
}
export function Performance({
  config,
  metrics,
  set,
  save,
}: {
  config: Config;
  metrics: Metrics;
  set: (m: Metrics) => void;
  save: () => void;
}) {
  const r = evaluate(config, metrics);
  return (
    <section>
      <h2>
        <ChartNoAxesCombined />
        Prestasi sebenar
      </h2>
      <p>
        Masukkan jumlah bagi tempoh yang sama daripada Ads Manager dan rekod jualan. Angka ini dikemas
        kini secara manual.
      </p>
      <div className="ps-fields">
        {(Object.keys(metricsLabels) as (keyof Metrics)[]).map((k) => (
          <label key={k}>
            {k === 'income' && config.destination === 'Affiliate'
              ? 'Komisen disahkan (RM)'
              : metricsLabels[k]}
            <input
              type="number"
              min={0}
              placeholder="Belum diisi"
              value={metrics[k]}
              step={k === 'income' || k === 'spend' ? '0.01' : '1'}
              onChange={(e) => set({ ...metrics, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <Stats
        items={{
          CPM: fmt(r.cpm),
          CTR: fmt(r.ctr, '%'),
          CPC: fmt(r.cpc),
          CPA: fmt(r.cpa),
          ROAS: fmt(r.roas, '×'),
          'Untung anggaran': fmt(r.net),
        }}
      />
      <p>{r.advice}</p>
      <button className="ps-primary" onClick={save}>
        Simpan prestasi
      </button>
    </section>
  );
}
