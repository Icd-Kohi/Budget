// Rasterize via an isolated image element. No uploaded markup enters the DOM or PDF.
export async function prepareLogo(file) {
  if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
    throw new Error('Escolha uma imagem PNG, JPG ou SVG.');
  }
  if (file.size > 2 * 1024 * 1024) throw new Error('Escolha um arquivo de até 2 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    if (!w || !h || w * h > 32000000) throw new Error();
    const ratio = Math.min(600 / w, 400 / h, file.type === 'image/svg+xml' ? Infinity : 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  } catch {
    throw new Error('Não foi possível ler o logotipo. Tente outra imagem de até 32 megapixels.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
