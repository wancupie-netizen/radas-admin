import { useState } from 'react';
import { ImagePlus, Download, ShieldCheck, Clapperboard, Palette } from 'lucide-react';
import {
  concepts,
  formats,
  size,
  warnings,
  reviewLabels,
  type Creative,
  type Campaign,
} from '../../../lib/ads';
import { CopyButton } from '../prompt/copy-button';
import { poster } from './poster';
import { request } from './client';

type Props = {
  data: Campaign;
  photo: string;
  upload: (f: File) => void;
  change: (p: Partial<Campaign>) => void;
  run: (title: string, fn: () => Promise<void>) => void;
};

export function Artwork({ image }: { image: string }) {
  return (
    <>
      <div
        className="ad-art"
        role="img"
        aria-label="Visual iklan pilihan"
        style={{ backgroundImage: 'url(' + image + ')' }}
      />
      <a className="ad-download" download="radas-ads.jpg" href={image}>
        <Download />
        Muat turun JPG
      </a>
    </>
  );
}

export function Review({ data }: { data: Campaign }) {
  const issues = warnings(data);
  return (
    <>
      <h2>
        <ShieldCheck />
        Semakan polisi
      </h2>
      {issues.length ? (
        issues.map((s) => (
          <p className="ps-alert" key={s}>
            {s}
          </p>
        ))
      ) : (
        <p>Tiada amaran kata kunci. Semakan ini tidak menjamin kelulusan Meta.</p>
      )}
      {data.review?.map((s, i) => (
        <div key={i} className="ad-review">
          <strong>{reviewLabels[i]}</strong>
          <p>{s}</p>
        </div>
      ))}
    </>
  );
}

export function CreativePanel({ data, photo, upload, change, run }: Props) {
  const [logo, setLogo] = useState('');
  const [mode, setMode] = useState<'Template poster' | 'Gambar AI'>('Template poster');
  const c = data.creative;
  function patch(values: Partial<Creative>) {
    change({ creative: { ...c, ...values }, image: undefined });
  }
  const dim = size(c.format);
  const prompt = [
    c.concept + ' · ' + c.format,
    data.product.name,
    data.product.appearance,
    c.prompt,
    'Photorealistic advertising shot. No added text or watermarks.',
  ]
    .join('\n')
    .slice(0, 5200);
  const field = (k: 'headline' | 'caption' | 'cta' | 'brand', label: string, maxLength: number) => (
    <label>
      {label}
      <input value={c[k]} maxLength={maxLength} onChange={(e) => patch({ [k]: e.target.value })} />
    </label>
  );
  function generate() {
    if (
      !window.confirm(
        'Jana satu gambar menggunakan kredit OpenAI API? Kos gambar berasingan. Visual pilihan akan diganti.',
      )
    )
      return;
    run('Menjana gambar AI', async () => {
      const result = await request<{ image: string }>('ads/image', {
        prompt,
        format: c.format,
        reference: photo || undefined,
        confirm: true,
      });
      change({ image: result.image });
    });
  }
  return (
    <>
      <div className="ps-grid">
        <section>
          <h2>
            <Palette />
            Reka visual
          </h2>
          <div className="ps-choices">
            {(['Template poster', 'Gambar AI'] as const).map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                {m}
              </button>
            ))}
          </div>
          <div className="ps-fields">
            <label>
              Saiz akhir
              <select
                value={c.format}
                onChange={(e) => patch({ format: e.target.value as Creative['format'] })}
              >
                {formats.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Foto produk
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) upload(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {photo && (
            <div
              role="img"
              aria-label="Foto rujukan"
              className="ad-thumb"
              style={{ backgroundImage: 'url(' + photo + ')' }}
            />
          )}
          {mode === 'Template poster' ? (
            <>
              <p>Foto asal dikekalkan dalam bingkai. Muat naik foto bersih tanpa tangkap layar kedai.</p>
              {field('headline', 'Tajuk poster', 120)}
              {field('caption', 'Manfaat atau harga', 180)}
              <div className="ps-fields">
                {field('brand', 'Nama jenama', 60)}
                {field('cta', 'Teks butang', 45)}
                <label>
                  Warna latar gelap
                  <input
                    type="color"
                    value={c.color}
                    onChange={(e) => patch({ color: e.target.value })}
                  />
                </label>
                <label>
                  Logo pilihan
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      e.target.value = '';
                      run('Memproses logo', async () => {
                        if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 4000000)
                          throw new Error('Pilih logo PNG, JPG atau WebP di bawah 4 MB.');
                        const encoded = await new Promise<string>((resolve, reject) => {
                          const reader = new FileReader();
                          reader.onload = () => resolve(String(reader.result));
                          reader.onerror = reject;
                          reader.readAsDataURL(f);
                        });
                        setLogo(encoded);
                        change({ image: undefined });
                      });
                    }}
                  />
                </label>
              </div>
              {logo && (
                <button
                  onClick={() => {
                    setLogo('');
                    change({ image: undefined });
                  }}
                >
                  Buang logo
                </button>
              )}
              {!photo && <p>Tambah foto produk untuk membina poster.</p>}
              <button
                className="ps-primary"
                disabled={!photo}
                onClick={() =>
                  run('Menyusun poster', async () => change({ image: await poster(c, photo, logo) }))
                }
              >
                Bina poster
              </button>
            </>
          ) : (
            <>
              <label>
                Konsep visual
                <select
                  value={c.concept}
                  onChange={(e) => patch({ concept: e.target.value as Creative['concept'] })}
                >
                  {concepts.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Arahan gambar
                <textarea
                  rows={5}
                  maxLength={3600}
                  value={c.prompt}
                  onChange={(e) => patch({ prompt: e.target.value })}
                />
              </label>
              <p>
                {photo
                  ? 'Foto rujukan akan dihantar kepada OpenAI.'
                  : 'Tanpa foto, rupa produk mungkin berbeza.'}{' '}
                Semak label sebelum guna. Caj API berasingan.
              </p>
              <div className="ps-row">
                <button className="ps-primary" onClick={generate}>
                  <ImagePlus />
                  Jana gambar AI
                </button>
                <CopyButton text={prompt} label="Salin prompt gambar" />
              </div>
            </>
          )}
        </section>
        <section>
          <h2>Visual pilihan</h2>
          <p>
            {dim.width} × {dim.height} px ·{' '}
            {c.format === '9:16'
              ? 'Stories dan Reels'
              : c.format === '1:1'
                ? 'Feed dan carousel'
                : 'Feed'}
          </p>
          {data.image ? (
            <>
              <Artwork image={data.image} />
              <button onClick={() => change({ image: undefined })}>Buang visual</button>
            </>
          ) : (
            <div className="ad-placeholder">
              <ImagePlus />
              <span>Visual akhir akan dipaparkan di sini.</span>
            </div>
          )}
          <p>
            Hanya visual akhir disimpan apabila membuka Rumusan. Foto sumber dan logo asal kekal dalam
            sesi ini.
          </p>
        </section>
        <section>
          <h2>
            <Clapperboard />
            Prompt NexaBot
          </h2>
          <textarea
            aria-label="Prompt NexaBot"
            rows={9}
            maxLength={3600}
            value={data.plan.video}
            onChange={(e) => change({ plan: { ...data.plan, video: e.target.value } })}
          />
          <CopyButton label="Salin prompt video" text={data.plan.video} />
        </section>
        <section>
          <Review data={data} />
          <p>
            AI menyemak lima teks, visual pilihan dan teks halaman jika boleh dicapai. Klik untuk semakan
            berbayar melalui API.
          </p>
          <button
            onClick={() =>
              run('Menyemak iklan', async () =>
                change(await request<{ review: string[] }>('ads', { task: 'review', ...data })),
              )
            }
          >
            Semak dengan AI
          </button>
        </section>
      </div>
    </>
  );
}
