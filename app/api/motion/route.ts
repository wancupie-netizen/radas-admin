import { quality } from '../../admin/prompt/motion/checks';
import { owner, allowedOrigin } from '../../../lib/admin-auth';
import { storageBucket } from '../../../lib/storage';
import { mutation } from '../../admin/prompt/motion/library';
import { archive, Conflict } from './archive';
export const runtime = 'nodejs';
const reply = (x: unknown, status = 200) =>
  Response.json(x, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
const db = () =>
  archive(
    storageBucket(),
    'private/motion-studio/' +
      (process.env.VERCEL_ENV === 'production' ? 'production' : 'preview') +
      '/v1/',
  );
function fail(e: unknown) {
  if (e instanceof Conflict)
    return reply(
      {
        error:
          'Versi berubah. Gandakan draf untuk simpan salinan, kemudian muat semula.',
      },
      409,
    );
  if (e instanceof RangeError)
    return reply({ error: 'Ruang indeks projek penuh.' }, 413);
  return reply({ error: 'Storan awan tidak tersedia.' }, 503);
}
export async function GET(req: Request) {
  if (!(await owner())) return reply({ error: 'Log masuk semula.' }, 403);
  try {
    const q = new URL(req.url).searchParams;
    if (q.has('version'))
      return reply(
        await db().previous(q.get('id') || '', q.get('version') || ''),
      );
    return reply((await db().read()).library);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  const branch = process.env.VERCEL_BRANCH_URL;
  const valid =
    allowedOrigin(origin) || (branch && origin === 'https://' + branch);
  if (!valid || origin !== new URL(req.url).origin || !(await owner()))
    return reply({ error: 'Semak sesi dan alamat RADAS.' }, 403);
  if (
    !req.headers.get('content-type')?.startsWith('application/json') ||
    Number(req.headers.get('content-length')) > 120000
  )
    return reply({ error: 'Permintaan tidak sah.' }, 400);
  const parsed = mutation.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Semak medan projek.' }, 400);
  if (parsed.data.action === 'save') {
    const project = parsed.data.data;
    if (project.stage === 'Lulus' && project.outline?.direction?.look) {
      const issues = quality(
        project.template,
        project.outline,
        project.edits,
      ).errors;
      if (issues.length) return reply({ error: issues[0] }, 422);
    }
  }
  try {
    return reply(await db().change(parsed.data));
  } catch (e) {
    return fail(e);
  }
}
