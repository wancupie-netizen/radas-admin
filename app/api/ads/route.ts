import { allowedOrigin, owner } from '../../../lib/admin-auth';
import { adTask } from '../../../lib/ads';
import { StudioError } from '../prompt/engine';
import { generateAds } from './engine';

export const runtime = 'nodejs';
export const maxDuration = 60;
export async function POST(req: Request) {
  if (!allowedOrigin(req.headers.get('origin')) || !(await owner()))
    return Response.json({ error: 'Akses pemilik sahaja.' }, { status: 403 });
  if (
    !req.headers.get('content-type')?.startsWith('application/json') ||
    Number(req.headers.get('content-length')) > 3200000
  )
    return Response.json({ error: 'Permintaan tidak sah.' }, { status: 400 });
  const data = adTask.safeParse(await req.json().catch(() => null));
  if (!data.success)
    return Response.json({ error: 'Semak butiran produk, pautan HTTPS dan bajet.' }, { status: 400 });
  try {
    return Response.json(await generateAds(data.data), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    return Response.json(
      {
        error:
          err instanceof StudioError
            ? err.message
            : 'Cadangan AI tidak lengkap atau sambungan terganggu. Cuba semula.',
      },
      { status: 422 },
    );
  }
}
