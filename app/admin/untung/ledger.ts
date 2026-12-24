import 'server-only';
import { bucket, owner } from '../../../lib/content';

export const unitCost = 620; // sen
const key = 'private/shopee/dhab-gold-v1.json';
export type Entry = { id: string; date: string; income: number; qty: number; cost: number };

function valid(row: Entry) {
  return row && typeof row.id === 'string' && /^[a-f0-9-]{36}$/i.test(row.id)
    && typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
    && Number.isFinite(Date.parse(row.date)) && new Date(row.date).toISOString().slice(0,10) === row.date
    && Number.isSafeInteger(row.qty) && row.qty > 0 && row.qty <= 9999999
    && Number.isSafeInteger(row.income) && row.income >= 0 && row.income <= 99999999999
    && Number.isSafeInteger(row.cost) && row.cost >= 0;
}

async function read() {
  const file = await bucket().get(key);
  if (!file) return { rows: [] as Entry[], etag: null };
  const rows = await file.json<Entry[]>();
  if (!file.etag || !Array.isArray(rows) || !rows.every(valid)) throw new Error('Rekod tidak sah');
  return { rows, etag: file.etag };
}

export async function history() {
  if (!await owner()) return null;
  try { return (await read()).rows; } catch { return null; }
}

export async function save(id: string, date: string, income: number, qty: number): Promise<Entry[]> {
  'use server';
  if (!await owner() || typeof qty !== 'number') throw new Error('Akses ditolak');
  const entry = { id, date, income, qty, cost: qty * unitCost };
  if (!valid(entry)) throw new Error('Input tidak sah');
  // Retry conflicting writes without duplicating a submission after a lost response.
  for (let attempt = 0; attempt < 4; attempt++) {
    const { rows, etag } = await read();
    const previous = rows.find(row => row.id === id);
    if (previous) {
      if (previous.income !== income || previous.date !== date || previous.qty !== qty) throw new Error('Konflik');
      return rows;
    }
    rows.unshift(entry);
    rows.sort((a,b) => b.date.localeCompare(a.date));
    const written = await bucket().put(key, JSON.stringify(rows), {
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' },
      httpMetadata: { contentType: 'application/json' }
    });
    if (written) return rows;
  }
  throw new Error('Cuba lagi');
}
