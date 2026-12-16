import { revalidateTag, unstable_cache } from 'next/cache';
import { BOOK, getPage } from './pages';
import { validSlug } from './page-model';
import { productHTML } from './product-render';

const ttl = 30;
const tagFor = (slug: string) => 'sales-html:' + slug;
const version = process.env.VERCEL_DEPLOYMENT_ID || process.env.VERCEL_GIT_COMMIT_SHA || 'local-v1';

export function expireSalesPage(slug: string) {
  revalidateTag(tagFor(slug), { expire: 0 });
}

// Do not cache unpublished documents, missing slugs, drafts or failed reads.
class NotPublished extends Error {}

export async function serveSalesPage(slug: string) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  const missing = () => new Response('Halaman tidak ditemui.', { status: 404, headers });
  if (!validSlug(slug)) return missing();
  const start = performance.now();
  let readMs = 0, renderMs = 0;
  let status = 'HIT';
  async function render() {
    const created = Date.now();
    const before = performance.now();
    const page = await getPage(slug);
    const loaded = performance.now();
    readMs = loaded - before;
    if (!page?.published) throw new NotPublished();
    const html = productHTML(page.published, { proxy: true, slug });
    renderMs = performance.now() - loaded;
    return { html, created };
  }
  try {
    let entry;
    // The legacy book also has a separate publishing endpoint.
    if (slug === BOOK || process.env.RADAS_DISABLE_SALES_CACHE === '1') {
      status = 'BYPASS';
      entry = await render();
    } else {
      // Share a single read with a background refresh in this request.
      let pending: ReturnType<typeof render> | undefined;
      const load = () => (pending ??= render());
      const cached = unstable_cache(async () => {
        if (status === 'HIT') status = 'MISS';
        return load();
      }, [version, tagFor(slug)], { tags: [tagFor(slug)], revalidate: ttl });
      entry = await cached();
      // Never return an old stale-while-revalidate value, even if refresh fails.
      if (Date.now() - entry.created >= ttl * 1000) {
        status = 'REFRESH';
        entry = await load();
      }
    }
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('X-Radas-Cache', status);
    headers.set('Server-Timing', [
      'sales;dur=' + (performance.now() - start).toFixed(1),
      'storage;dur=' + readMs.toFixed(1),
      'render;dur=' + renderMs.toFixed(1)
    ].join(', '));
    return new Response(entry.html, { headers });
  } catch (error) {
    if (error instanceof NotPublished) return missing();
    console.error('Sales page read failed', slug);
    return new Response('Halaman tidak dapat dimuatkan. Cuba lagi.', { status: 503, headers });
  }
}
