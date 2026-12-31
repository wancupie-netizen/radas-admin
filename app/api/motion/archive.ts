import {
  draft,
  type Entry,
  type Library,
  type mutation,
} from '../../admin/prompt/motion/library';
import type { z } from 'zod';
type Store = {
  get: (
    key: string,
  ) => Promise<null | { etag: string; json(): Promise<unknown> }>;
  put: (
    key: string,
    value: string,
    options: {
      onlyIf: { etagMatches?: string; etagDoesNotMatch?: string };
      httpMetadata: { contentType: string };
    },
  ) => Promise<unknown>;
};
export class Conflict extends Error {}
export function archive(storage: Store, prefix: string) {
  const index = prefix + 'library.json';
  const opts = { httpMetadata: { contentType: 'application/json' } };
  async function read() {
    const file = await storage.get(index);
    if (file && !file.etag) throw Error('ETag missing');
    const library: Library = file
      ? ((await file.json()) as Library)
      : { rows: [], categories: [] };
    if (!Array.isArray(library.rows) || !Array.isArray(library.categories))
      throw Error('Invalid index');
    return { library, etag: file?.etag };
  }
  async function previous(id: string, v: string) {
    const { library } = await read();
    if (
      !library.rows
        .find((r) => r.data.id === id)
        ?.history.some((h) => h.version === v)
    )
      throw new Conflict();
    const data = draft.parse(
      await (await storage.get(prefix + id + '/' + v + '.json'))?.json(),
    );
    if (data.id !== id) throw new Conflict();
    return data;
  }
  async function change(op: z.infer<typeof mutation>) {
    const { library, etag } = await read();
    let saved: Entry | undefined;
    if (op.action === 'brand') {
      if (!library.categories.includes(op.name))
        library.categories.push(op.name);
    } else {
      const id = op.action === 'save' ? op.data.id : op.id;
      const old = library.rows.find((x) => x.data.id === id);
      if ((old?.version ?? null) !== op.version) {
        if (
          op.action === 'save' &&
          old &&
          JSON.stringify(old.data) === JSON.stringify(op.data)
        )
          return { saved: old };
        throw new Conflict();
      }
      library.rows = library.rows.filter((x) => x.data.id !== id);
      if (op.action === 'save') {
        const history = old?.history.slice(0, 9) ?? [];
        if (old?.version) {
          // A concurrent writer archives the same immutable version. Publish only by conditional index write.
          const key = prefix + id + '/' + old.version + '.json';
          const created = await storage.put(key, JSON.stringify(old.data), {
            ...opts,
            onlyIf: { etagDoesNotMatch: '*' },
          });
          if (!created && !(await storage.get(key))) throw new Conflict();
          history.unshift({ version: old.version, time: old.time });
        }
        saved = {
          data: op.data,
          version: crypto.randomUUID(),
          time: Date.now(),
          history,
        };
        library.rows.unshift(saved);
      }
    }
    const body = JSON.stringify(library);
    if (new TextEncoder().encode(body).length > 3000000) throw new RangeError();
    if (
      !(await storage.put(index, body, {
        ...opts,
        onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: '*' },
      }))
    )
      throw new Conflict();
    return { saved };
  }
  return { read, change, previous };
}
