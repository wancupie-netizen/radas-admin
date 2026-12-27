import { size, type Creative } from '../../../lib/ads';

async function decode(src: string) {
  const im = new Image();
  im.src = src;
  await im.decode();
  return im;
}

export async function poster(c: Creative, source: string, logo: string) {
  const canvas = document.createElement('canvas');
  const { width: w, height: h } = size(c.format);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Pelayar tidak menyokong poster.');
  const image = await decode(source);
  const mark = logo ? await decode(logo) : undefined;
  const tall = c.format === '9:16';
  const pad = 68;
  const start = tall ? 178 : 58;
  const bottom = h - (tall ? 265 : 60);
  function textBlock(value: string, y: number, limit: number, max: number, bold: boolean) {
    let lines: string[] = [];
    let font = max;
    while (font > 10) {
      ctx!.font = (bold ? 'bold ' : '') + font + 'px Arial, sans-serif';
      lines = [''];
      for (const word of value.trim().split(/\s+/)) {
        const line = (lines[lines.length - 1] + ' ' + word).trim();
        if (lines[lines.length - 1] && ctx!.measureText(line).width > w - 2 * pad) lines.push(word);
        else lines[lines.length - 1] = line;
      }
      if (lines.length * font * 1.16 <= limit) break;
      font -= 2;
    }
    for (const line of lines) {
      ctx!.fillText(line, pad, y, w - 2 * pad);
      y += font * 1.16;
    }
    return y;
  }
  function contain(img: HTMLImageElement, x: number, y: number, width: number, height: number) {
    const scale = Math.min(width / img.width, height / img.height);
    const dw = img.width * scale,
      dh = img.height * scale;
    ctx!.drawImage(img, x + (width - dw) / 2, y + (height - dh) / 2, dw, dh);
  }
  ctx.fillStyle = c.color;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  if (mark) contain(mark, w - pad - 154, start - 8, 154, 70);
  if (c.brand) {
    ctx.font = 'bold 34px Arial';
    ctx.fillText(c.brand, pad, start + 9, w - 2 * pad - (mark ? 190 : 0));
  }
  const next = textBlock(c.headline, start + (mark || c.brand ? 86 : 0), h * 0.17, 78, true);
  const base = bottom - 104;
  const foot = c.caption ? Math.floor(h * 0.093) : 0;
  const picTop = next + 26;
  const picHeight = base - foot - 62 - picTop;
  ctx.beginPath();
  ctx.roundRect(pad, picTop, w - pad * 2, picHeight, 34);
  ctx.fill();
  contain(image, pad + 14, picTop + 14, w - pad * 2 - 28, picHeight - 28);
  if (c.caption) textBlock(c.caption, base - foot - 28, foot, 40, false);
  ctx.beginPath();
  ctx.roundRect(pad, base, w - 2 * pad, 104, 52);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.color;
  ctx.font = 'bold 42px Arial';
  ctx.fillText(c.cta || 'Ketahui lebih lanjut', w / 2, base + 53, w - 2 * pad - 88);
  for (const q of [0.94, 0.84, 0.7]) {
    const data = canvas.toDataURL('image/jpeg', q);
    if (data.length < 2000000) return data;
  }
  throw new Error('Saiz poster terlalu besar. Cuba gambar lain.');
}
