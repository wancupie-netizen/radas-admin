import sharp from 'sharp';
import { z } from 'zod';
import { owner, allowedOrigin } from '../../../../lib/admin-auth';
import { photo, formats, size } from '../../../../lib/ads';

export const runtime = 'nodejs';
export const maxDuration = 120;
const input = z.object({
  prompt: z.string().trim().min(1).max(5200),
  format: z.enum(formats),
  reference: photo.optional(),
  confirm: z.literal(true),
});
const fail = (error: string, status = 422) => Response.json({ error }, { status });
export async function POST(req: Request) {
  if (!allowedOrigin(req.headers.get('origin')) || !(await owner()))
    return fail('Akses pemilik sahaja.', 403);
  if (
    !req.headers.get('content-type')?.startsWith('application/json') ||
    Number(req.headers.get('content-length')) > 2400000
  )
    return fail('Saiz atau format tidak sah.', 400);
  const data = input.safeParse(await req.json().catch(() => null));
  if (!data.success) return fail('Semak prompt dan gambar rujukan.', 400);
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return fail('Kunci OpenAI belum dikonfigurasi.');
  const { reference, prompt, format } = data.data;
  const sizes = { '1:1': '1024x1024', '4:5': '1024x1280', '9:16': '1008x1792' };
  try {
    const response = await fetch(
      'https://api.openai.com/v1/images/' + (reference ? 'edits' : 'generations'),
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(105000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model: process.env.OPENAI_AD_IMAGE_MODEL?.trim() || 'gpt-image-2.5-flare',
          size: sizes[format],
          output_format: 'jpeg',
          n: 1,
          prompt:
            'Create a family-friendly commercial product photo. No nudity, sexual content, medical or performance claims. Keep real product appearance and printed label intact if a reference is provided. ' +
            prompt,
          ...(reference ? { images: [{ image_url: reference }] } : {}),
        }),
      },
    );
    if (!response.ok)
      return fail(
        'OpenAI tidak menghasilkan gambar (' +
          response.status +
          '). Semak akses model, kuota dan kandungan prompt.',
      );
    const result = (await response.json()) as { data: { b64_json: string }[] };
    const output = await sharp(Buffer.from(result.data[0].b64_json, 'base64'), {
      limitInputPixels: 12000000,
    })
      .resize(size(format))
      .jpeg({ quality: 87 })
      .toBuffer();
    if (output.length > 1500000)
      return fail('Gambar terlalu besar untuk arkib. Cuba konsep yang lebih ringkas.');
    return Response.json(
      { image: 'data:image/jpeg;base64,' + output.toString('base64') },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return fail('Penjanaan terputus. Semak penggunaan API sebelum mencuba semula.', 502);
  }
}
