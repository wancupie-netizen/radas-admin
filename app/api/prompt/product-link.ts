import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { Parser } from 'htmlparser2';

export function checkURL(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    isIP(url.hostname) ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)
  ) {
    throw new Error('Invalid product link');
  }
  return url;
}

export function publicAddress(address: string) {
  const ip = ipaddr.process(address);
  return ip.kind() === 'ipv4' && ip.range() === 'unicast';
}

// Read text only. Connect to the vetted public address, keeping the original TLS name.
// Redirects repeat the DNS check. Never forward cookies or request headers.
async function readPage(url: URL, signal: AbortSignal) {
  const ips = await lookup(url.hostname, { all: true, family: 4 });
  if (!ips.length || !ips.every((ip) => publicAddress(ip.address))) throw new Error('Blocked');
  signal.throwIfAborted();
  const res = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
    get(
      {
        hostname: ips[0].address,
        servername: url.hostname,
        path: url.pathname + url.search,
        agent: false,
        signal,
        headers: { Host: url.hostname, Accept: 'text/html', 'Accept-Encoding': 'identity' },
      },
      resolve,
    ).on('error', reject);
  });
  try {
    if (res.statusCode && [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location)
      return { redirect: new URL(res.headers.location, url).href };
    if (res.statusCode !== 200 || !/^text\/html\b/i.test(res.headers['content-type'] || ''))
      throw new Error('Not HTML');
    const chunks: Buffer[] = [];
    let remaining = 1024 * 1024;
    for await (const chunk of res) {
      chunks.push(chunk.subarray(0, remaining));
      remaining -= chunk.length;
      if (remaining <= 0) break;
    }
    return { text: extractProductText(Buffer.concat(chunks).toString('utf8')) };
  } finally {
    res.destroy();
  }
}

export async function productLink(raw: string) {
  const signal = AbortSignal.timeout(8000);
  let url = checkURL(raw);
  for (let i = 0; i <= 4; i++) {
    const result = await readPage(url, signal);
    if (result.redirect) url = checkURL(result.redirect);
    else return result.text || '';
  }
  return '';
}

export function extractProductText(html: string) {
  const metadata = new Set<string>();
  const prose: string[] = [];
  let ignore = 0,
    title = false,
    heading = '',
    ld = false,
    json = '',
    used = 0;
  const skip = new Set(['script', 'style', 'svg', 'noscript', 'footer', 'nav', 'template']);
  function collect(data: unknown, depth = 0) {
    if (depth > 5 || !data || typeof data !== 'object') return;
    if (Array.isArray(data)) {
      data.slice(0, 5).forEach((d) => collect(d, depth + 1));
      return;
    }
    const obj = data as Record<string, unknown>;
    if (obj['@type'] === 'Product') {
      for (const k of ['name', 'description', 'brand', 'offers', 'color', 'size']) {
        if (obj[k] == null) continue;
        const text = JSON.stringify(obj[k], [
          '',
          'name',
          'price',
          'priceCurrency',
          'lowPrice',
          'highPrice',
          'availability',
        ]);
        metadata.add(k + ': ' + text.slice(0, 1000));
      }
    }
    collect(obj['@graph'], depth + 1);
    collect(obj.mainEntity, depth + 1);
  }
  new Parser({
    onopentag(tag, attrs) {
      if (skip.has(tag)) ignore++;
      if (tag === 'title') title = true;
      if (tag === 'script' && attrs.type === 'application/ld+json') ld = true;
      const key = attrs.property || attrs.name || '';
      if (
        tag === 'meta' &&
        /^(og:title|og:description|description|product:price:(amount|currency))$/i.test(key) &&
        attrs.content &&
        metadata.size < 25
      )
        metadata.add(key + ': ' + attrs.content.slice(0, 1000));
    },
    ontext(raw) {
      if (ld) json += raw;
      if (ignore) return;
      const text = raw.replace(/\s+/g, ' ').trim();
      if (title) heading += raw;
      else if (text && used < 5000) {
        prose.push(text);
        used += text.length;
      }
    },
    onclosetag(tag) {
      if (tag === 'script' && ld) {
        try {
          collect(JSON.parse(json));
        } catch {
          /* Optional metadata. */
        }
        json = '';
        ld = false;
      }
      if (tag === 'title') {
        metadata.add(heading.trim().slice(0, 300));
        heading = '';
        title = false;
      }
      if (skip.has(tag)) ignore--;
    },
  }).end(html);
  return [...metadata, prose.join(' ')]
    .join('\n')
    .replace(/https?:\/\/[^\s"]+/g, '')
    .trim()
    .slice(0, 7500);
}
