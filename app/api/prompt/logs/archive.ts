import type { StorageBucket } from '../../../../lib/storage';
import { logRowSchema, snapshotSchema, type LogRow } from '../../../../lib/product-log';

const json = { contentType: 'application/json' };
const indexSchema = logRowSchema.array();
type Store = Pick<StorageBucket, 'get' | 'put'>;

export class LogConflict extends Error {
  constructor() {
    super('Rekod telah berubah. Buka semula rekod atau simpan sebagai rekod baharu.');
  }
}

export function createArchive<T>(
  prefix: string,
  schema: { parse: (value: unknown) => T },
  describe: (data: T) => Pick<LogRow, 'name' | 'niche'>,
) {
  const indexKey = prefix + 'index.json';
  const objectKey = (r: LogRow) => prefix + r.id + '/' + r.version + '.json';
  type Mutation =
    | { action: 'save'; id: string; version: string | null; data: T }
    | { action: 'delete'; id: string; version: string };
  async function readIndex(storage: Store) {
    const index = await storage.get(indexKey);
    if (!index) return { rows: [] as LogRow[], etag: '' };
    if (!index.etag) throw new Error('Missing index etag');
    return { rows: indexSchema.parse(await index.json()), etag: index.etag };
  }
  async function readEntry(storage: Store, row: LogRow) {
    const file = await storage.get(objectKey(row));
    if (!file) throw new LogConflict();
    return { row, data: schema.parse(await file.json()) };
  }

  // A new immutable object is written before publishing its pointer. A failed index
  // update must not overwrite the last readable summary, including in another tab.
  async function mutateLog(storage: Store, remove: (key: string) => Promise<void>, op: Mutation) {
    const { rows, etag } = await readIndex(storage);
    const previous = rows.find((r) => r.id === op.id);
    if (op.action === 'delete' && !previous) return { deleted: true };
    if ((previous?.version ?? null) !== op.version) {
      // The server may have committed a save whose response never reached the client.
      if (previous && op.action === 'save') {
        const existing = await readEntry(storage, previous);
        if (JSON.stringify(existing.data) === JSON.stringify(op.data)) return { row: previous };
      }
      throw new LogConflict();
    }
    let next: LogRow | undefined;
    if (op.action === 'save') {
      const now = Date.now();
      next = {
        id: op.id,
        version: crypto.randomUUID(),
        created: previous?.created ?? now,
        updated: now,
        ...describe(op.data),
      };
      const result = await storage.put(objectKey(next), JSON.stringify(op.data), {
        onlyIf: { etagDoesNotMatch: '*' },
        httpMetadata: json,
      });
      if (!result) throw new LogConflict();
    }
    const updated = rows.filter((r) => r.id !== op.id);
    if (next) updated.unshift(next);
    const result = await storage.put(indexKey, JSON.stringify(updated), {
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' },
      httpMetadata: json,
    });
    if (!result) {
      // After a retry the first write may already have succeeded. Only discard
      // the candidate if the current index does not reference it.
      const latest = (await readIndex(storage)).rows.find((r) => r.id === op.id);
      if (next && latest?.version === next.version) return { row: next };
      if (next) await remove(objectKey(next));
      if (!next && !latest) return { deleted: true };
      throw new LogConflict();
    }
    if (previous) await remove(objectKey(previous));
    return next ? { row: next } : { deleted: true };
  }

  return { readIndex, readEntry, mutateLog };
}
export const { readIndex, readEntry, mutateLog } = createArchive(
  'private/prompt-studio/product-logs/v1/',
  snapshotSchema,
  (data) => ({ name: data.product.name, niche: data.posting.niche }),
);
