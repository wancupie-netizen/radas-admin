import { posterWidths } from './responsive-images';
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
  const migrated = /-v1-\d+x\d+\.(webp|jpg|png)$/.test(key);
  const base = key.replace(/\.[^.]+$/, '');
  const full = migrated
    ? null
    : await input
        .clone()
        .rotate()
        .resize({ width: 1080, withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer({ resolveWithObject: true });
  const smaller = full && full.data.length < bytes.length ? full : null;
  const width = smaller?.info.width ?? meta.autoOrient.width;
  const height = smaller?.info.height ?? meta.autoOrient.height;
  const ext = smaller ? 'webp' : key.split('.').pop()!;
  const body = smaller?.data ?? bytes;
  const variants: number[] = [];
  for (const w of posterWidths) {
    if (width <= w) continue;
    const resized = await input
      .clone()
      .rotate()
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    if (resized.length >= body.length) continue;
    await save(base + '-small2-' + w + '.webp', resized, 'webp');
    variants.push(w);
  }
  if (migrated && !variants.length) return original;
  const dest =
    base + '-v2-' + [...variants, width + 'x' + height].join('-') + '.' + ext;
  const after = await save(dest, body, ext);
  return { ...original, src: '/' + dest, after };

  async function save(dest: string, body: Uint8Array, ext: string) {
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
      return existing.size;
    }
    return body.length;
  }
}
