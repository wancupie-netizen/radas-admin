'use client';

import { useState } from 'react';

function money(sen: number) {
  return (sen < 0 ? '−' : '') + 'RM' + (Math.abs(sen) / 100).toFixed(2);
}

function parseIncome(raw: string) {
  const value = raw.trim().replace(/^RM\s*/i, '');
  if (!/^(?:\d{1,9}(?:[.,]\d{1,2})?|\d{1,3}(?:,\d{3}){1,2}\.\d{2})$/.test(value)) return null;
  const [ringgit, cents = ''] = (value.includes('.') ? value.replaceAll(',', '') : value.replace(',', '.')).split('.');
  return Number(ringgit) * 100 + Number(cents.padEnd(2, '0'));
}

export default function Calculator({ unitCost }: { unitCost: number }) {
  const [raw, setRaw] = useState('');
  const [qty, setQty] = useState('1');
  const income = parseIncome(raw);
  const cost = /^[1-9]\d{0,6}$/.test(qty) ? Number(qty) * unitCost : null;
  const profit = income === null || cost === null ? null : income - cost;

  return <>
    <label>Estimated Order Income (RM)
      <input inputMode="decimal" placeholder="Contoh 10.10" value={raw}
        onChange={e => setRaw(e.target.value)} />
    </label>
    {raw && income === null && <em>Masukkan jumlah seperti 10.10 atau 10,10.</em>}
    <label>Jumlah botol
      <input inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} />
    </label>
    {cost === null && <em>Masukkan bilangan botol dari 1 hingga 9999999.</em>}
    <div className="profit-total" aria-live="polite">
      <div>Modal sebotol <b>{money(unitCost)}</b></div>
      <div>Jumlah modal <b>{cost === null ? '—' : money(cost)}</b></div>
      <hr />
      {profit !== null && profit < 0 ? 'Jumlah rugi' : 'Jumlah untung'}
      <strong>{profit === null ? '—' : money(profit)}</strong>
    </div>
    <button type="button" onClick={() => { setRaw(''); setQty('1'); }}>Set semula</button>
  </>;
}
