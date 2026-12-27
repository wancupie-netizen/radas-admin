import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { owner, allowedOrigin } from '../../../../lib/admin-auth';
import { storageBucket, storageClient, storageConfig } from '../../../../lib/storage';
import { logId, logQuery, filterRows } from '../../../../lib/product-log';
import { createArchive, LogConflict } from '../../prompt/logs/archive';
import { campaignSchema } from '../../../../lib/ads';
import { z } from 'zod';
const { readEntry, readIndex, mutateLog } = createArchive(
  'private/ads-studio/campaigns/v1/',
  campaignSchema,
  (data) => ({ name: data.product.name, niche: data.config.niche }),
);
const mutationSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), id: logId, version: logId.nullable(), data: campaignSchema }),
  z.object({ action: z.literal('delete'), id: logId, version: logId }),
]);

export const runtime = 'nodejs';
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const denied = () => reply({ error: 'Log masuk sebagai pemilik RADAS dahulu.' }, 403);
const invalid = () => reply({ error: 'Semak nama produk, pautan HTTPS dan panjang teks.' }, 400);
const failure = (e: unknown) =>
  e instanceof LogConflict
    ? reply({ error: e.message }, 409)
    : reply({ error: 'Storan Ads Library tidak dapat diakses. Cuba semula.' }, 503);

export async function GET(req: Request) {
  if (!(await owner())) return denied();
  const params = new URL(req.url).searchParams;
  const id = params.get('id');
  const query = logQuery.safeParse(Object.fromEntries(params));
  if (!query.success || (id !== null && !logId.safeParse(id).success)) return invalid();
  try {
    const storage = storageBucket();
    const { rows } = await readIndex(storage);
    if (!id) return reply(filterRows(rows, query.data));
    const row = rows.find((r) => r.id === id);
    if (!row) return reply({ error: 'Rekod tidak ditemui. Muat semula senarai.' }, 404);
    return reply(await readEntry(storage, row));
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  if (!allowedOrigin(req.headers.get('origin')) || !(await owner())) return denied();
  if (
    !req.headers.get('content-type')?.startsWith('application/json') ||
    Number(req.headers.get('content-length')) > 3200000
  )
    return invalid();
  const parsed = mutationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalid();
  const storage = storageBucket();
  async function remove(key: string) {
    try {
      await storageClient().send(new DeleteObjectCommand({ Bucket: storageConfig().bucket, Key: key }));
    } catch {
      // Some R2 tokens permit writes but not deletes. Erase the unreferenced payload.
      if (!(await storage.put(key, '{}', { httpMetadata: { contentType: 'application/json' } })))
        throw new Error('Cannot clear old log');
    }
  }
  try {
    return reply(await mutateLog(storage, remove, parsed.data));
  } catch (e) {
    return failure(e);
  }
}
