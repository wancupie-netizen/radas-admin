// Keep uploads in memory. Re-encoding removes metadata and caps the JSON body.
export async function prepareImage(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error('Pilih JPG, PNG atau WebP sehingga 12 MB setiap satu.');
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error();
    for (const size of [1800, 1400, 1000]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.86);
      if (data.length < 1500000) return data;
    }
    throw new Error('Gambar terlalu besar. Cuba gambar lain.');
  } finally {
    image.close();
  }
}
