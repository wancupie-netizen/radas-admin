import { owner, allowedOrigin } from '../../../lib/admin-auth';
import { requestSchema } from '../../../lib/prompt-studio';
import { generate, StudioError } from './engine';

export const runtime = 'nodejs';
export const maxDuration = 60;

function reply(payload: unknown, status = 200) {
  return Response.json(payload, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: Request) {
  if (!allowedOrigin(request.headers.get('origin')) || !(await owner()))
    return reply({ error: 'Sesi tamat atau akses ditolak. Log masuk semula.' }, 403);
  if (
    !request.headers.get('content-type')?.startsWith('application/json') ||
    Number(request.headers.get('content-length')) > 3200000
  )
    return reply({ error: 'Format atau saiz permintaan tidak sah.' }, 400);
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Semak maklumat produk, pilihan dan panjang teks.' }, 400);
  try {
    return reply(await generate(parsed.data));
  } catch (e) {
    if (e instanceof StudioError) return reply({ error: e.message, code: e.code }, 422);
    return reply({ error: 'AI tidak dapat dihubungi. Cuba lagi sebentar nanti.' }, 502);
  }
}
