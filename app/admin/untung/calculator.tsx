'use client';

import type { Entry } from './ledger';
import { useRef, useState } from 'react';

function money(sen: number) {
  return (sen < 0 ? '−' : '') + 'RM' + (Math.abs(sen) / 100).toFixed(2);
}

function parseIncome(raw: string) {
  const value = raw.trim().replace(/^RM\s*/i, '');
  if (!/^(?:\d{1,9}(?:[.,]\d{1,2})?|\d{1,3}(?:,\d{3}){1,2}\.\d{2})$/.test(value)) return null;
  const [ringgit, cents = ''] = (value.includes('.') ? value.replaceAll(',', '') : value.replace(',', '.')).split('.');
  return Number(ringgit) * 100 + Number(cents.padEnd(2, '0'));
}

type Props = {
  unitCost: number;
  today: string;
  initial: Entry[] | null;
  saveAction: (id: string, date: string, income: number, qty: number) => Promise<Entry[]>;
};

export default function Calculator({ unitCost, today, initial, saveAction }: Props) {
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState(initial);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef({ input: '', id: '' });
  const [limit, setLimit] = useState(10);
  const [raw, setRaw] = useState('');
  const [qty, setQty] = useState('1');
  const income = parseIncome(raw);
  const cost = /^[1-9]\d{0,6}$/.test(qty) ? Number(qty) * unitCost : null;
  const profit = income === null || cost === null ? null : income - cost;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !date || income === null || cost === null || !rows) return;
    setPending(true);
    setMessage('');
    try {
      const input = JSON.stringify([date, income, qty]);
      if (request.current.input !== input) request.current = { input, id: crypto.randomUUID() };
      const saved = await saveAction(request.current.id, date, income, Number(qty));
      setRows(saved);
      request.current = { input: '', id: '' };
      setMessage('Rekod disimpan untuk ' + date.split('-').reverse().join('/') + '.');
      setRaw('');
      setQty('1');
    } catch {
      setMessage('Simpanan belum disahkan. Cuba semula dengan input yang sama atau muat semula untuk semak.');
    } finally {
      setPending(false);
    }
  }

  const total = rows?.reduce((sum, row) => sum + row.income - row.cost, 0) ?? 0;
  return <>
    <form onSubmit={submit} onChange={() => setMessage('')}>
      <fieldset disabled={pending}>
        <label>Tarikh pesanan
          <input type="date" required value={date} onChange={e => setDate(e.target.value)} />
        </label>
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
        <button type="submit" disabled={!rows || !date || profit === null || pending}>
          {pending ? 'Menyimpan…' : 'Simpan rekod'}
        </button>
        <button type="button" onClick={() => {
          setRaw(''); setQty('1'); setDate(today); setMessage('');
        }}>Set semula</button>
      </fieldset>
    <div role="status">{message}</div>
    </form>
    <h2>Rekod jualan</h2>
    {rows === null ? <em>Rekod gagal dimuatkan. Muat semula halaman.</em> :
      rows.length === 0 ? <p>Belum ada rekod.</p> : <>
        <div className="profit-summary">{rows.length} rekod · {rows.reduce((sum, row) => sum + row.qty, 0)} botol
          <b>{total < 0 ? 'Rugi' : 'Untung'} terkumpul {money(total)}</b>
        </div>
        {rows.slice(0, limit).map(row => <article key={row.id}>
          <div>{row.date.split('-').reverse().join('/')} · {row.qty} botol
            <p>Terima {money(row.income)} · Modal {money(row.cost)}</p>
          </div>
          <b>{money(row.income - row.cost)}</b>
        </article>)}
        {rows.length > limit && <button type="button" onClick={() => setLimit(limit + 10)}>Lihat lagi</button>}
      </>}
  </>;
}
