'use client';
import { responsiveSources } from '../../lib/responsive-images';
import { useState } from 'react';
import { mediaURL } from '../../lib/client-upload';
import type { Block } from '../../lib/page-model';

type Result = { original: string; src: string; before: number; after: number };
const size = (n: number) => (n / 1000).toFixed(1) + ' KB';

export default function ImageOptimizer({
  blocks,
  busy,
  apply,
}: {
  blocks: Block[];
  busy: boolean;
  apply: (changes: Map<string, string>) => void;
}) {
  const sources = [
    ...new Set(
      blocks
        .filter((b) => b.type === 'image' || b.type === 'offer')
        .map((b) => b.src)
        .filter(
          (s) =>
            /^\/media\/[a-z0-9-]+\.(png|jpg|webp)$/.test(s) &&
            !/-(?:v2-|small2-)/.test(s),
        ),
    ),
  ];
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Result[]>([]);
  const [failed, setFailed] = useState<number[]>([]);
  async function run() {
    setRunning(true);
    setResults([]);
    setFailed([]);
    for (const [i, original] of sources.entries()) {
      try {
        const res = await fetch('/admin/api/upload/optimize', {
          method: 'POST',
          body: original,
        });
        if (!res.ok) throw Error();
        const data: unknown = await res.json();
        if (
          !data ||
          typeof data !== 'object' ||
          !('src' in data) ||
          typeof data.src !== 'string' ||
          !('before' in data) ||
          typeof data.before !== 'number' ||
          !('after' in data) ||
          typeof data.after !== 'number'
        )
          throw Error();
        const { src, before, after } = data;
        setResults((prev) => [...prev, { original, src, before, after }]);
      } catch {
        setFailed((prev) => [...prev, i + 1]);
      }
    }
    setRunning(false);
  }
  if (!sources.length) return null;
  const changes = new Map(
    results.filter((r) => r.original !== r.src).map((r) => [r.original, r.src]),
  );
  return (
    <details
      style={{
        margin: '12px 0',
        padding: 12,
        border: '1px solid #ccd5df',
        borderRadius: 10,
      }}
    >
      <summary style={{ cursor: 'pointer' }}>
        Optimumkan gambar sedia ada ({sources.length})
      </summary>
      <p>
        Versi 480px dan 832px disimpan berasingan jika lebih kecil. Semak
        sebelum guna dalam draf. Halaman live kekal sehingga diterbitkan.
      </p>
      <button type="button" disabled={busy || running} onClick={run}>
        {running ? 'Memproses…' : 'Proses gambar'}
      </button>
      <p role="status">
        {results.length + failed.length} / {sources.length} siap.{' '}
        {failed.length > 0 &&
          'Gagal diproses, gambar asal dikekalkan untuk nombor ' +
            failed.join(', ')}
      </p>
      {results.map((r) => (
        <div key={r.original} style={{ marginBlock: 8 }}>
          Gambar {sources.indexOf(r.original) + 1} ·{' '}
          <a href={mediaURL(r.original)} target="_blank" rel="noopener">
            Asal {size(r.before)}
          </a>{' '}
          →{' '}
          <a href={mediaURL(r.src)} target="_blank" rel="noopener">
            {r.src === r.original ? 'Kekal' : 'Semak'} {size(r.after)}
          </a>
          {responsiveSources(mediaURL(r.src))
            .slice(0, -1)
            .map((v) => (
              <a key={v.width} href={v.src} target="_blank" rel="noopener">
                {' '}
                · {v.width}px
              </a>
            ))}
        </div>
      ))}
      {changes.size > 0 && (
        <>
          <p>
            Jumlah saiz fail utama{' '}
            {size(results.reduce((sum, r) => sum + r.before, 0))} →{' '}
            {size(results.reduce((sum, r) => sum + r.after, 0))}
          </p>
          <button
            type="button"
            disabled={busy || running}
            onClick={() => apply(changes)}
          >
            Guna {changes.size} gambar dalam draf
          </button>
          <p>
            Semak pratonton dan tekan Undo untuk membatalkan sebelum simpan.
          </p>
        </>
      )}
    </details>
  );
}
