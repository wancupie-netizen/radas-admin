// The versioned filename lists only the derivatives that were smaller and saved.
export const posterWidths = [480, 832] as const;

export function responsiveSources(src: string) {
  const match =
    /^(\/(?:sales-)?media\/[a-z0-9-]+)-v2(-480)?(-832)?-(\d{1,6})x\d{1,6}\.(?:jpg|png|webp)$/.exec(
      src,
    );
  if (!match) return [];
  const width = Number(match[4]);
  const variants = posterWidths
    .filter((w, i) => match[2 + i] && w < width)
    .map((w) => ({ src: match[1] + '-small2-' + w + '.webp', width: w }));
  return variants.length ? [...variants, { src, width }] : [];
}

export function responsiveAttributes(src: string, offer: boolean) {
  const candidates = responsiveSources(src);
  if (!candidates.length) return '';
  const sizes = offer ? '260px' : '(max-width: 780px) 100vw, 780px';
  const set = candidates.map((c) => c.src + ' ' + c.width + 'w').join(', ');
  return 'srcset="' + set + '" sizes="' + sizes + '"';
}
