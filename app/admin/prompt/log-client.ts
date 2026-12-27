import { useRef, useState } from 'react';
import {
  snapshotSchema,
  type Mutation,
  type Snapshot,
  type LogRow,
} from '../../../lib/product-log';

class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function logRequest<T>(
  query: string,
  body?: Mutation,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch('/admin/api/prompt/logs' + query, {
    cache: 'no-store',
    signal: signal ?? AbortSignal.timeout(25000),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  }).catch(() => null);
  const result = (await response?.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response?.ok || !result)
    throw new RequestError(
      result?.error || 'Semak sambungan dan sesi log masuk.',
      response?.status ?? 0,
    );
  return result;
}

export function useLogSave(initial?: Snapshot) {
  const session = useRef<{ id: string; version: string | null; last?: string }>({
    id: '',
    version: null,
    last: initial && JSON.stringify(initial),
  });
  const [status, setStatus] = useState<'copy' | 'saving' | 'saved' | 'failed' | 'conflict'>(
    initial ? 'copy' : 'saved',
  );
  const [message, setMessage] = useState('');
  function clear() {
    session.current = { id: '', version: null };
    setStatus('saved');
  }
  async function save(snapshot: Snapshot, asNew = false) {
    if (asNew) clear();
    const state = session.current;
    const parsed = snapshotSchema.safeParse(snapshot);
    if (!parsed.success) {
      setStatus('failed');
      setMessage('Semak nama produk, pautan dan panjang teks.');
      return;
    }
    const text = JSON.stringify(parsed.data);
    if (state.last === text) {
      setStatus(state.version ? 'saved' : 'copy');
      return;
    }
    setStatus('saving');
    try {
      if (!state.id) state.id = crypto.randomUUID();
      const { row } = await logRequest<{ row: LogRow }>('', {
        action: 'save',
        id: state.id,
        version: state.version,
        data: parsed.data,
      });
      state.last = text;
      state.version = row.version;
      setStatus('saved');
    } catch (e) {
      setMessage((e as Error).message);
      setStatus(e instanceof RequestError && e.status === 409 ? 'conflict' : 'failed');
    }
  }
  return { status, message, save, clear };
}
