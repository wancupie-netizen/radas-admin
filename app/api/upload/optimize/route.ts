import { bucket, owner, sameOrigin } from '../../../../lib/content';
import { optimizeImage } from '../../../../lib/optimize-image';

export async function POST(request: Request) {
  if (!(await owner()) || !sameOrigin(request))
    return new Response(null, { status: 403 });
  const src = await request.text();
  if (
    !/^\/media\/[a-z0-9-]+\.(png|jpg|webp)$/.test(src) ||
    src.length > 150 ||
    /-(?:v2-|small2-)/.test(src)
  )
    return new Response(null, { status: 400 });
  const store = bucket();
  const key = src.slice(1);
  const file = await store.get(key);
  if (!file) return new Response(null, { status: 404 });
  if (file.size > 5 * 1024 * 1024) {
    await file.body.cancel();
    return new Response(null, { status: 413 });
  }
  try {
    return Response.json(
      await optimizeImage(store, key, new Uint8Array(await file.arrayBuffer())),
    );
  } catch {
    return new Response(null, { status: 422 });
  }
}
