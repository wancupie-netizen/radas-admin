import { optimizeImage } from '../../../lib/optimize-image';
import { owner, bucket, sameOrigin } from '../../../lib/content';
export async function POST(req: Request) {
  if (!(await owner()) || !sameOrigin(req))
    return new Response('Forbidden', { status: 403 });
  if (Number(req.headers.get('content-length') || 0) > 6000000)
    return new Response('Maksimum 5 MB', { status: 413 });
  const form = await req.formData();
  const file = form.get('image');
  if (!(file instanceof File) || file.size > 5 * 1024 * 1024 || file.size < 12)
    return new Response('Pilih gambar JPG, PNG atau WebP sehingga 5 MB.', {
      status: 400,
    });
  const bytes = new Uint8Array(await file.arrayBuffer());
  let ext = '';
  if (bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71)
    ext = 'png';
  else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    ext = 'jpg';
  else if (
    new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' &&
    new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP'
  )
    ext = 'webp';
  if (!ext)
    return new Response('Format gambar tidak disokong.', { status: 400 });
  const name = crypto.randomUUID() + '.' + ext;
  await bucket().put('media/' + name, bytes, {
    httpMetadata: {
      contentType: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext,
    },
  });
  try {
    return Response.json(await optimizeImage(bucket(), 'media/' + name, bytes));
  } catch {
    return Response.json({ src: '/media/' + name, optimizationFailed: true });
  }
}
