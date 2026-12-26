import { owner, allowedOrigin } from '../../../../lib/admin-auth';
import { bucket } from '../../../../lib/content';
import { bookSchema, editSchema, postsSchema, type Hook, type Library } from '../../../../lib/posting';
import { seedHooks } from '../../../../lib/posting-seed';
import { StudioError } from '../engine';
import { makePosts } from './generate';

export const runtime = 'nodejs';
export const maxDuration = 60;
const key = 'private/prompt-studio/hooks-v1.json';
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const denied = () => reply({ error: 'Log masuk sebagai pemilik RADAS dahulu.' }, 403);
const unavailable = () =>
  reply({ error: 'Hook Library tidak dapat dibaca atau disimpan. Cuba semula.' }, 503);
async function read(): Promise<Library> {
  const file = await bucket().get(key);
  if (!file) return { hooks: seedHooks, version: 'seed-v1' };
  if (!file.etag) throw new Error('Missing version');
  return { hooks: bookSchema.parse(await file.json()), version: file.etag };
}

async function write(hooks: Hook[], version: string) {
  const file = await bucket().put(key, JSON.stringify(bookSchema.parse(hooks)), {
    onlyIf: version === 'seed-v1' ? { etagDoesNotMatch: '*' } : { etagMatches: version },
    httpMetadata: { contentType: 'application/json' },
  });
  return file?.etag;
}
export async function GET() {
  if (!(await owner())) return denied();
  try {
    return reply(await read());
  } catch {
    return unavailable();
  }
}
export async function POST(req: Request) {
  if (!allowedOrigin(req.headers.get('origin')) || !(await owner())) return denied();
  if (
    !req.headers.get('content-type')?.startsWith('application/json') ||
    Number(req.headers.get('content-length')) > 64000
  )
    return reply({ error: 'Permintaan tidak sah.' }, 400);
  const parsed = postsSchema.or(editSchema).safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return reply({ error: 'Semak maklumat, panjang teks, pautan HTTPS dan pemboleh ubah hook.' }, 400);
  const data = parsed.data;
  try {
    const { hooks, version } = await read();
    const conflict = () =>
      reply({ error: 'Koleksi berubah dalam sesi lain. Muat semula koleksi dan cuba lagi.' }, 409);
    if (version !== data.version) return conflict();
    if (data.action === 'posts') {
      let result;
      try {
        result = await makePosts(data, hooks);
      } catch (e) {
        return reply(
          { error: e instanceof StudioError ? e.message : 'Gagal menghubungi AI. Cuba lagi.' },
          422,
        );
      }
      const last = Math.max(Date.now(), ...hooks.map((h) => h.last + 1));
      const updated = hooks.map((h) => (h.id === result.used ? { ...h, uses: h.uses + 1, last } : h));
      // A storage conflict must never trigger another billable AI request.
      const next = await write(updated, version).catch(() => null);
      if (!next)
        return reply({
          posts: result.posts,
          warning: 'Draf siap tetapi kiraan penggunaan gagal disimpan. Muat semula koleksi.',
        });
      return reply({ posts: result.posts, hooks: updated, version: next });
    }
    if (data.id && !hooks.some((h) => h.id === data.id)) return conflict();
    let updated: Hook[];
    if (data.action === 'delete') updated = hooks.filter((h) => h.id !== data.id);
    else if (data.id) updated = hooks.map((h) => (h.id === data.id ? { ...h, ...data.values } : h));
    else {
      if (hooks.length >= 1500) return reply({ error: 'Koleksi penuh.' }, 400);
      updated = [{ id: 'U-' + crypto.randomUUID(), uses: 0, last: 0, ...data.values }, ...hooks];
    }
    const next = await write(updated, version);
    if (!next) return conflict();
    return reply({ hooks: updated, version: next });
  } catch {
    return unavailable();
  }
}
