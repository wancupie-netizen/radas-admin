import sharp from 'sharp';
import type { StorageBucket } from './storage';

// Versioned, immutable derivatives. Never overwrite the source used by older revisions.
export async function optimizeImage(
  store: Pick<StorageBucket, 'put' | 'get'>,
  key: string,
  bytes: Uint8Array,
) {
  const original = {
    src: '/' + key,
    before: bytes.length,
    after: bytes.length,
  };
  const input = sharp(bytes, { limitInputPixels: 32_000_000, failOn: 'error' });
  const meta = await input.metadata();
  if (!['png', 'jpeg', 'webp'].includes(meta.format))
    throw Error('Invalid format');
  if ((meta.pages ?? 1) > 1) return original;
  const { data, info } = await input
    .rotate()
    .resize({ width: 1080, withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  const smaller = data.length < bytes.length;
  const width = smaller ? info.width : meta.autoOrient.width;
  const height = smaller ? info.height : meta.autoOrient.height;
  const ext = smaller ? 'webp' : key.split('.').pop()!;
  const dest = key.replace(
    /\.[^.]+$/,
    '-v1-' + width + 'x' + height + '.' + ext,
  );
  const body = smaller ? data : bytes;
  const stored = await store.put(dest, body, {
    onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: {
      contentType: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext,
    },
    customMetadata: { original: key },
  });
  // A previous run may already have saved this exact variant.
  if (!stored) {
    const existing = await store.get(dest);
    if (!existing) throw Error('Variant not saved');
    await existing.body.cancel();
    if (existing.customMetadata.original !== key || !existing.size)
      throw Error('Unexpected variant');
    return { ...original, src: '/' + dest, after: existing.size };
  }
  return { ...original, src: '/' + dest, after: body.length };
}
